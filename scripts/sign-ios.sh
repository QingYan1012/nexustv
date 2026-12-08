#!/usr/bin/env bash
# NexusTV iOS Self-Signing & IPA/TIPA Packager
# Supports:
#   1. Zero-account self-signing via ldid + Entitlements.plist + X.509 RSA-2048 self-signed cert
#      (compatible with TrollStore 2 direct install, AltStore / SideStore / Sideloadly, & jailbroken iOS)
#   2. Optional Apple Developer .p12 + .mobileprovision code signing when IOS_P12_BASE64 is set.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
INPUT_PATH="${1:?Usage: sign-ios.sh <path/to/NexusTV.app or .ipa> [output_dir]}"
OUT_DIR="${2:-$ROOT_DIR/release-artifacts/ios}"
ENTITLEMENTS="${NEXUSTV_IOS_ENTITLEMENTS:-$ROOT_DIR/src-tauri/ios/Entitlements.plist}"
WORK_DIR="$(mktemp -d)"
mkdir -p "$OUT_DIR" "$WORK_DIR/Payload"
trap 'rm -rf "$WORK_DIR"' EXIT

if [[ "$INPUT_PATH" == *.ipa ]] || [[ "$INPUT_PATH" == *.tipa ]]; then
  unzip -q "$INPUT_PATH" -d "$WORK_DIR/extracted"
  SRC_APP="$(find "$WORK_DIR/extracted/Payload" -maxdepth 1 -name '*.app' | head -n 1)"
else
  SRC_APP="$INPUT_PATH"
fi

if [[ ! -d "$SRC_APP" ]]; then
  echo "[sign-ios] ERROR: .app bundle not found at $INPUT_PATH" >&2
  exit 1
fi

APP_DIR="$WORK_DIR/Payload/NexusTV.app"
cp -R "$SRC_APP" "$APP_DIR"
rm -rf "$APP_DIR/_CodeSignature"

# Ensure executable permission on CFBundleExecutable
EXEC_NAME="$(/usr/libexec/PlistBuddy -c 'Print :CFBundleExecutable' "$APP_DIR/Info.plist" 2>/dev/null || echo 'nexustv')"
chmod +x "$APP_DIR/$EXEC_NAME"

# Generate X.509 RSA-2048 Apple Code-Signing Self-Signed Certificate & .p12 bundle
CERT_PASS="${IOS_SELFSIGN_PASS:-nexustv}"
openssl req -x509 -newkey rsa:2048 -sha256 -days 3650 -nodes \
  -keyout "$WORK_DIR/ios-selfsign.key" \
  -out "$OUT_DIR/nexustv-ios-selfsign.crt" \
  -subj "/CN=Apple Development: NexusTV Self-Signed (NexusTV)/OU=NexusTV/O=NexusTV/C=CN" \
  -addext "basicConstraints=critical,CA:FALSE" \
  -addext "keyUsage=critical,digitalSignature" \
  -addext "extendedKeyUsage=critical,codeSigning" 2>/dev/null

openssl pkcs12 -export -legacy \
  -inkey "$WORK_DIR/ios-selfsign.key" \
  -in "$OUT_DIR/nexustv-ios-selfsign.crt" \
  -password "pass:$CERT_PASS" \
  -out "$WORK_DIR/nexustv-ios-selfsign.p12" 2>/dev/null || \
openssl pkcs12 -export \
  -inkey "$WORK_DIR/ios-selfsign.key" \
  -in "$OUT_DIR/nexustv-ios-selfsign.crt" \
  -password "pass:$CERT_PASS" \
  -out "$WORK_DIR/nexustv-ios-selfsign.p12"

if [[ -n "${IOS_P12_BASE64:-}" ]] && [[ -n "${IOS_MOBILEPROVISION_BASE64:-}" ]]; then
  echo "[sign-ios] Signing with provided Apple .p12 certificate & provisioning profile..."
  KC_PATH="$WORK_DIR/nexustv-build.keychain-db"
  KC_PASS="nexustv-ci-kc"
  echo "$IOS_P12_BASE64" | base64 --decode >"$WORK_DIR/cert.p12"
  echo "$IOS_MOBILEPROVISION_BASE64" | base64 --decode >"$APP_DIR/embedded.mobileprovision"
  security create-keychain -p "$KC_PASS" "$KC_PATH"
  security set-keychain-settings -lut 21600 "$KC_PATH"
  security unlock-keychain -p "$KC_PASS" "$KC_PATH"
  security import "$WORK_DIR/cert.p12" -P "${IOS_P12_PASSWORD:-}" -A -t cert -f pkcs12 -k "$KC_PATH"
  security set-key-partition-list -S apple-tool:,apple:,codesign: -s -k "$KC_PASS" "$KC_PATH"
  security list-keychains -d user -s "$KC_PATH" login.keychain-db || true
  security cms -D -i "$APP_DIR/embedded.mobileprovision" >"$WORK_DIR/profile.plist"
  /usr/libexec/PlistBuddy -x -c 'Print :Entitlements' "$WORK_DIR/profile.plist" >"$WORK_DIR/prov.entitlements"
  SIGN_ID="$(security find-identity -v -p codesigning "$KC_PATH" | awk -F'"' '/"/ {print $2; exit}')"
  if [[ -d "$APP_DIR/Frameworks" ]]; then
    find "$APP_DIR/Frameworks" \( -name '*.framework' -o -name '*.dylib' \) -print0 | xargs -0 -I{} /usr/bin/codesign --force --sign "$SIGN_ID" --timestamp=none "{}"
  fi
  /usr/bin/codesign --force --sign "$SIGN_ID" --entitlements "$WORK_DIR/prov.entitlements" --generate-entitlement-der --timestamp=none "$APP_DIR"
  /usr/bin/codesign --verify --deep --strict --verbose=2 "$APP_DIR"
else
  echo "[sign-ios] Applying zero-account self-signature (Mach-O CodeDirectory SHA-1/SHA-256 + Entitlements)..."
  # First apply ad-hoc Apple codesign with DER entitlements so _CodeSignature/CodeResources & DER slot exist
  if command -v codesign >/dev/null 2>&1; then
    if [[ -d "$APP_DIR/Frameworks" ]]; then
      find "$APP_DIR/Frameworks" \( -name '*.framework' -o -name '*.dylib' \) -print0 | xargs -0 -I{} /usr/bin/codesign --force --sign - --timestamp=none "{}"
    fi
    /usr/bin/codesign --force --sign - --entitlements "$ENTITLEMENTS" --generate-entitlement-der --timestamp=none "$APP_DIR"
  fi
  # Upgrade signature with ldid + X.509 RSA-2048 self-signed certificate if ldid is installed
  if command -v ldid >/dev/null 2>&1; then
    if ldid -S"$ENTITLEMENTS" -M -K"$WORK_DIR/nexustv-ios-selfsign.p12" -U"$CERT_PASS" "$APP_DIR" 2>/dev/null; then
      echo "[sign-ios] Signed Mach-O with ldid + RSA-2048 self-signed certificate (.p12) + Entitlements"
    else
      ldid -S"$ENTITLEMENTS" -M "$APP_DIR"
      echo "[sign-ios] Signed Mach-O with ldid pseudo-adhoc + Entitlements"
    fi
    ENT_DUMP="$(ldid -e "$APP_DIR/$EXEC_NAME")"
    grep -q "get-task-allow" <<<"$ENT_DUMP"
  elif command -v codesign >/dev/null 2>&1; then
    /usr/bin/codesign --verify --deep --verbose=2 "$APP_DIR"
    /usr/bin/codesign -d --entitlements :- "$APP_DIR" | grep -q "get-task-allow"
  fi
fi

IPA_OUT="$OUT_DIR/NexusTV-iOS-arm64-SelfSigned.ipa"
TIPA_OUT="$OUT_DIR/NexusTV-iOS-TrollStore-SelfSigned.tipa"
rm -f "$IPA_OUT" "$TIPA_OUT"
(
  cd "$WORK_DIR"
  zip -qry -9 "$IPA_OUT" Payload
)
cp -f "$IPA_OUT" "$TIPA_OUT"

(
  cd "$OUT_DIR"
  shasum -a 256 NexusTV-iOS-* nexustv-ios-selfsign.crt >SHA256SUMS-iOS.txt
)
echo "[sign-ios] Packaged & verified self-signed iOS bundles:"
ls -lh "$IPA_OUT" "$TIPA_OUT" "$OUT_DIR/SHA256SUMS-iOS.txt"
