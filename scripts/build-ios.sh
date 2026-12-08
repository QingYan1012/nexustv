#!/usr/bin/env bash
# NexusTV iOS arm64 Builder + Native WKWebView Bridge Injector + Self-Signer
# Prebuilds Rust aarch64-apple-ios staticlib directly via Cargo (no cli-options-server daemon required),
# compiles the Xcode arm64 iOS .app bundle unsigned (no paid Apple Developer account required),
# and runs cryptographic ldid + X.509 self-signing to produce .ipa and TrollStore .tipa bundles.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"
export PATH="$HOME/.cargo/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"

echo "[build-ios] Ensuring Rust aarch64-apple-ios target is installed..."
rustup target add aarch64-apple-ios

echo "[build-ios] Building frontend dist..."
npm run build

if [[ ! -d "$ROOT_DIR/src-tauri/gen/apple" ]]; then
  echo "[build-ios] Initializing Tauri v2 iOS Xcode project..."
  npx tauri ios init --ci
fi

APPLE_DIR="$ROOT_DIR/src-tauri/gen/apple"

# 1. Prebuild Rust staticlib for physical arm64 iOS devices
export SDKROOT="$(xcrun --sdk iphoneos --show-sdk-path)"
export IPHONEOS_DEPLOYMENT_TARGET="14.0"
echo "[build-ios] Compiling Rust staticlib (aarch64-apple-ios --release) with SDKROOT=$SDKROOT..."
cargo build --manifest-path "$ROOT_DIR/src-tauri/Cargo.toml" --target aarch64-apple-ios --release --lib

STATIC_LIB="$ROOT_DIR/src-tauri/target/aarch64-apple-ios/release/libnexustv_lib.a"
if [[ ! -f "$STATIC_LIB" ]]; then
  echo "[build-ios] ERROR: Rust staticlib not found at $STATIC_LIB" >&2
  exit 1
fi

# Stage staticlib into all Externals/<arch>/<config>/libapp.a paths expected by Tauri Xcode project
for cfg_dir in release Release debug Debug; do
  mkdir -p "$APPLE_DIR/Externals/arm64/$cfg_dir"
  cp -f "$STATIC_LIB" "$APPLE_DIR/Externals/arm64/$cfg_dir/libapp.a"
done

# Also inspect project.pbxproj for any custom lib*.a filename and neutralize tauri ios xcode-script IPC check
XCODEPROJ="$(find "$APPLE_DIR" -maxdepth 1 -name '*.xcodeproj' | head -n 1)"
python3 - "$XCODEPROJ/project.pbxproj" "$APPLE_DIR" "$STATIC_LIB" <<'PY'
import pathlib, re, shutil, sys
pbx_path = pathlib.Path(sys.argv[1])
apple_dir = pathlib.Path(sys.argv[2])
static_lib = pathlib.Path(sys.argv[3])
txt = pbx_path.read_text(encoding="utf-8")

# Copy staticlib to any lib*.a name referenced inside Externals/
for lib_name in set(re.findall(r"lib[A-Za-z0-9_]+\.a", txt)):
    for cfg in ("release", "Release", "debug", "Debug"):
        dst = apple_dir / "Externals" / "arm64" / cfg / lib_name
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(static_lib, dst)

# Replace `npm run -- tauri ios xcode-script ...` in Run Script phase with prebuilt verification
patched = re.sub(
    r"npm run -- tauri ios xcode-script[^\"]*",
    "echo '[NexusTV] Using prebuilt Rust aarch64-apple-ios staticlib'",
    txt,
)
pbx_path.write_text(patched, encoding="utf-8")
print(f"[build-ios] Patched {pbx_path} Run Script phase for prebuilt staticlib")
PY

# 2. Sync opaque 24-bit RGB iOS AppIcon PNGs into Assets.xcassets
APPICON_DIR="$(find "$APPLE_DIR" -type d -name 'AppIcon.appiconset' | head -n 1 || true)"
if [[ -n "$APPICON_DIR" ]] && [[ -d "$ROOT_DIR/src-tauri/icons/ios" ]]; then
  cp -f "$ROOT_DIR/src-tauri/icons/ios/"*.png "$APPICON_DIR/"
  echo "[build-ios] Synced opaque iOS AppIcons into $APPICON_DIR"
fi

# 3. Inject NexusIOSBridge.m into Tauri's Objective-C++ main.mm entry unit
MAIN_MM="$(find "$APPLE_DIR/Sources" -type f \( -name 'main.mm' -o -name 'main.m' \) | head -n 1 || true)"
if [[ -n "$MAIN_MM" ]]; then
  MAIN_DIR="$(dirname "$MAIN_MM")"
  cp -f "$ROOT_DIR/src-tauri/ios/NexusIOSBridge.m" "$MAIN_DIR/NexusIOSBridge.m"
  if ! grep -q 'NexusIOSBridge.m' "$MAIN_MM"; then
    printf '\n#import "NexusIOSBridge.m"\n' >>"$MAIN_MM"
    echo "[build-ios] Linked NexusIOSBridge.m into $MAIN_MM"
  fi
fi

# 4. Patch ATS HTTP IPTV streaming, Local Network DLNA, Background Audio & Multitasking into Info.plist
while IFS= read -r -d '' PLIST; do
  /usr/libexec/PlistBuddy -c "Set :CFBundleDisplayName NexusTV" "$PLIST" 2>/dev/null || \
    /usr/libexec/PlistBuddy -c "Add :CFBundleDisplayName string NexusTV" "$PLIST"
  /usr/libexec/PlistBuddy -c "Delete :NSAppTransportSecurity" "$PLIST" 2>/dev/null || true
  /usr/libexec/PlistBuddy -c "Add :NSAppTransportSecurity dict" "$PLIST"
  /usr/libexec/PlistBuddy -c "Add :NSAppTransportSecurity:NSAllowsArbitraryLoads bool true" "$PLIST"
  /usr/libexec/PlistBuddy -c "Add :NSAppTransportSecurity:NSAllowsArbitraryLoadsInWebContent bool true" "$PLIST"
  /usr/libexec/PlistBuddy -c "Add :NSAppTransportSecurity:NSAllowsLocalNetworking bool true" "$PLIST"
  /usr/libexec/PlistBuddy -c "Set :NSLocalNetworkUsageDescription 'NexusTV 需要局域网访问权限以发现并投屏至客厅 DLNA 智能电视与机顶盒。'" "$PLIST" 2>/dev/null || \
    /usr/libexec/PlistBuddy -c "Add :NSLocalNetworkUsageDescription string 'NexusTV 需要局域网访问权限以发现并投屏至客厅 DLNA 智能电视与机顶盒。'" "$PLIST"
  /usr/libexec/PlistBuddy -c "Delete :UIBackgroundModes" "$PLIST" 2>/dev/null || true
  /usr/libexec/PlistBuddy -c "Add :UIBackgroundModes array" "$PLIST"
  /usr/libexec/PlistBuddy -c "Add :UIBackgroundModes:0 string audio" "$PLIST"
  /usr/libexec/PlistBuddy -c "Set :UIRequiresFullScreen false" "$PLIST" 2>/dev/null || \
    /usr/libexec/PlistBuddy -c "Add :UIRequiresFullScreen bool false" "$PLIST"
  echo "[build-ios] Patched ATS/DLNA/BackgroundAudio Info.plist: $PLIST"
done < <(find "$APPLE_DIR" -maxdepth 4 -name 'Info.plist' -print0)

# 5. Detect exact Xcode scheme & release configuration name (Tauri XcodeGen uses lowercase 'release')
read -r SCHEME REL_CFG < <(xcodebuild -list -json -project "$XCODEPROJ" | python3 -c "
import json, sys
p = json.load(sys.stdin)['project']
schemes = p.get('schemes', [])
cfgs = p.get('configurations', ['Release'])
sc = next((x for x in schemes if 'iOS' in x), schemes[0])
rc = next((c for c in cfgs if c.lower() == 'release'), cfgs[0])
print(sc, rc)
")
DERIVED_DIR="$ROOT_DIR/src-tauri/target/ios-derived"

echo "[build-ios] Compiling iOS arm64 app via Xcode (scheme=$SCHEME, configuration=$REL_CFG)..."
xcodebuild \
  -project "$XCODEPROJ" \
  -scheme "$SCHEME" \
  -sdk iphoneos \
  -configuration "$REL_CFG" \
  -arch arm64 \
  -derivedDataPath "$DERIVED_DIR" \
  CODE_SIGN_IDENTITY="" \
  CODE_SIGNING_REQUIRED=NO \
  CODE_SIGNING_ALLOWED=NO \
  DEVELOPMENT_TEAM="" \
  COMPILER_INDEX_STORE_ENABLE=NO \
  OTHER_LDFLAGS='$(inherited) -framework WebKit -framework UIKit -framework Foundation' \
  build

APP_PATH="$(find "$DERIVED_DIR/Build/Products" -maxdepth 2 -name '*.app' | head -n 1 || true)"
if [[ -z "$APP_PATH" ]]; then
  echo "[build-ios] ERROR: Compiled .app not found under $DERIVED_DIR/Build/Products" >&2
  exit 1
fi

echo "[build-ios] Running iOS self-signing & IPA/TIPA packaging on $APP_PATH..."
bash "$ROOT_DIR/scripts/sign-ios.sh" "$APP_PATH" "$ROOT_DIR/release-artifacts/ios"
