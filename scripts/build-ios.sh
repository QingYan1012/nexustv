#!/usr/bin/env bash
# NexusTV iOS arm64 Builder + Native WKWebView Bridge Injector + Self-Signer
# Compiles Tauri v2 iOS app for physical arm64 iPhone/iPad without requiring a paid Apple Developer account,
# injects NexusIOSBridge.m, opaque AppIcons, and ATS/DLNA Info.plist keys, and produces self-signed .ipa & .tipa.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"
export PATH="$HOME/.cargo/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"

# Ensure Xcode Run Script phases (which sanitize PATH to /usr/local/bin:/usr/bin:/bin) can locate node/npm/cargo/rustc
if [[ -n "${CI:-}" ]]; then
  sudo mkdir -p /usr/local/bin
  for tool in node npm npx cargo rustc rustup; do
    if bin_path="$(command -v "$tool" 2>/dev/null)" && [[ -n "$bin_path" ]] && [[ ! -e "/usr/local/bin/$tool" ]]; then
      sudo ln -sf "$bin_path" "/usr/local/bin/$tool" || true
    fi
  done
fi

echo "[build-ios] Ensuring Rust aarch64-apple-ios target is installed..."
rustup target add aarch64-apple-ios

echo "[build-ios] Building frontend dist..."
npm run build

if [[ ! -d "$ROOT_DIR/src-tauri/gen/apple" ]]; then
  echo "[build-ios] Initializing Tauri v2 iOS Xcode project..."
  npx tauri ios init --ci
fi

APPLE_DIR="$ROOT_DIR/src-tauri/gen/apple"

# 1. Sync opaque iOS AppIcon PNGs into Assets.xcassets
APPICON_DIR="$(find "$APPLE_DIR" -type d -name 'AppIcon.appiconset' | head -n 1 || true)"
if [[ -n "$APPICON_DIR" ]] && [[ -d "$ROOT_DIR/src-tauri/icons/ios" ]]; then
  cp -f "$ROOT_DIR/src-tauri/icons/ios/"*.png "$APPICON_DIR/"
  echo "[build-ios] Synced opaque iOS AppIcons into $APPICON_DIR"
fi

# 2. Inject NexusIOSBridge.m into Tauri's Objective-C++ main.mm entry unit (prevents ld64 staticlib +load stripping)
MAIN_MM="$(find "$APPLE_DIR/Sources" -type f \( -name 'main.mm' -o -name 'main.m' \) | head -n 1 || true)"
if [[ -n "$MAIN_MM" ]]; then
  MAIN_DIR="$(dirname "$MAIN_MM")"
  cp -f "$ROOT_DIR/src-tauri/ios/NexusIOSBridge.m" "$MAIN_DIR/NexusIOSBridge.m"
  if ! grep -q 'NexusIOSBridge.m' "$MAIN_MM"; then
    printf '\n#import "NexusIOSBridge.m"\n' >>"$MAIN_MM"
    echo "[build-ios] Linked NexusIOSBridge.m into $MAIN_MM"
  fi
fi

# 3. Ensure ATS HTTP IPTV streaming, Local Network DLNA, Background Audio & Full Orientations in Info.plist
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

# 4. Discover Xcode project & iOS scheme and compile unsigned Release arm64 .app
XCODEPROJ="$(find "$APPLE_DIR" -maxdepth 1 -name '*.xcodeproj' | head -n 1)"
SCHEME="$(xcodebuild -list -json -project "$XCODEPROJ" | python3 -c "import json,sys; s=json.load(sys.stdin)['project']['schemes']; print(next((x for x in s if 'iOS' in x), s[0]))")"
DERIVED_DIR="$ROOT_DIR/src-tauri/target/ios-derived"

echo "[build-ios] Compiling iOS arm64 Release via Xcode ($XCODEPROJ / scheme=$SCHEME)..."
xcodebuild \
  -project "$XCODEPROJ" \
  -scheme "$SCHEME" \
  -sdk iphoneos \
  -configuration Release \
  -arch arm64 \
  -derivedDataPath "$DERIVED_DIR" \
  CODE_SIGN_IDENTITY="" \
  CODE_SIGNING_REQUIRED=NO \
  CODE_SIGNING_ALLOWED=NO \
  DEVELOPMENT_TEAM="" \
  COMPILER_INDEX_STORE_ENABLE=NO \
  build

APP_PATH="$(find "$DERIVED_DIR/Build/Products/Release-iphoneos" -maxdepth 1 -name '*.app' | head -n 1)"
if [[ -z "$APP_PATH" ]]; then
  echo "[build-ios] ERROR: Compiled .app not found in $DERIVED_DIR/Build/Products/Release-iphoneos" >&2
  exit 1
fi

echo "[build-ios] Running iOS self-signing & IPA/TIPA packaging on $APP_PATH..."
bash "$ROOT_DIR/scripts/sign-ios.sh" "$APP_PATH" "$ROOT_DIR/release-artifacts/ios"
