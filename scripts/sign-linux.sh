#!/usr/bin/env bash
# NexusTV Linux Cryptographic Self-Signing & Verification Script
# Self-signs .deb (embedded _gpgorigin + .asc), .rpm (embedded rpmsign + .asc),
# and .AppImage (detached GPG .asc + OpenSSL CMS .sig), plus SHA256SUMS.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BUNDLE_DIR="${1:-$ROOT_DIR/src-tauri/target/release/bundle}"
OUT_DIR="${2:-$ROOT_DIR/release-artifacts/linux}"
KEY_WORK_DIR="$(mktemp -d)"
export GNUPGHOME="$KEY_WORK_DIR/gnupg"
mkdir -p "$GNUPGHOME" "$OUT_DIR"
chmod 700 "$GNUPGHOME"
trap 'rm -rf "$KEY_WORK_DIR"' EXIT

KEY_EMAIL="${NEXUSTV_SIGN_EMAIL:-release@nexustv.app}"
KEY_NAME="${NEXUSTV_SIGN_NAME:-NexusTV Self-Signed Release Authority}"

if [[ -n "${LINUX_GPG_PRIVATE_KEY:-}" ]]; then
  echo "[sign-linux] Importing provided GPG signing key..."
  printf '%s\n' "$LINUX_GPG_PRIVATE_KEY" | gpg --batch --yes --import
  FPR="$(gpg --list-secret-keys --with-colons | awk -F: '/^fpr:/ {print $10; exit}')"
else
  echo "[sign-linux] Generating RSA-4096 self-signed GPG code-signing keypair..."
  cat >"$KEY_WORK_DIR/gpg-batch.conf" <<EOF
%no-protection
Key-Type: RSA
Key-Length: 4096
Subkey-Type: RSA
Subkey-Length: 4096
Name-Real: $KEY_NAME
Name-Email: $KEY_EMAIL
Expire-Date: 10y
%commit
EOF
  gpg --batch --generate-key "$KEY_WORK_DIR/gpg-batch.conf"
  FPR="$(gpg --list-secret-keys --with-colons "$KEY_EMAIL" | awk -F: '/^fpr:/ {print $10; exit}')"
fi

echo "[sign-linux] Generating X.509 RSA-4096 self-signed code-signing certificate..."
openssl req -x509 -newkey rsa:4096 -sha256 -days 3650 -nodes \
  -keyout "$KEY_WORK_DIR/nexustv-codesign.key" \
  -out "$OUT_DIR/nexustv-linux-selfsign-cert.pem" \
  -subj "/CN=$KEY_NAME/O=NexusTV/C=CN" \
  -addext "keyUsage=digitalSignature" \
  -addext "extendedKeyUsage=codeSigning" 2>/dev/null

gpg --armor --export "$FPR" >"$OUT_DIR/nexustv-linux-selfsign-pubkey.asc"
echo "[sign-linux] Active GPG Fingerprint: $FPR"

PASSPHRASE_ARGS=()
if [[ -n "${LINUX_GPG_PASSPHRASE:-}" ]]; then
  PASSPHRASE_ARGS=(--pinentry-mode loopback --passphrase "$LINUX_GPG_PASSPHRASE")
fi

# 1. Self-sign .deb package (embedded _gpgorigin ar member + detached .asc)
DEB_SRC="$(find "$BUNDLE_DIR/deb" -maxdepth 2 -type f -name '*.deb' 2>/dev/null | head -n 1 || true)"
if [[ -n "$DEB_SRC" ]]; then
  DEB_OUT="$OUT_DIR/NexusTV-Linux-x64-SelfSigned.deb"
  cp -f "$DEB_SRC" "$DEB_OUT"
  DEB_TMP="$KEY_WORK_DIR/deb-unpack"
  mkdir -p "$DEB_TMP"
  (
    cd "$DEB_TMP"
    ar x "$DEB_OUT"
    ar -d "$DEB_OUT" _gpgorigin 2>/dev/null || true
    MEMBERS=()
    for m in debian-binary control.tar.gz control.tar.xz control.tar.zst data.tar.gz data.tar.xz data.tar.zst; do
      [[ -f "$m" ]] && MEMBERS+=("$m")
    done
    cat "${MEMBERS[@]}" | gpg --batch --yes "${PASSPHRASE_ARGS[@]}" --armor --detach-sign -u "$FPR" -o _gpgorigin
    ar r "$DEB_OUT" _gpgorigin
    cat "${MEMBERS[@]}" | gpg --batch --verify _gpgorigin -
  )
  gpg --batch --yes "${PASSPHRASE_ARGS[@]}" --armor --detach-sign -u "$FPR" -o "$DEB_OUT.asc" "$DEB_OUT"
  gpg --batch --verify "$DEB_OUT.asc" "$DEB_OUT"
  echo "[sign-linux] Verified self-signed DEB: $DEB_OUT"
fi

# 2. Self-sign .rpm package (embedded RPM header GPG signature via rpmsign + detached .asc)
RPM_SRC="$(find "$BUNDLE_DIR/rpm" -maxdepth 2 -type f -name '*.rpm' 2>/dev/null | head -n 1 || true)"
if [[ -n "$RPM_SRC" ]]; then
  RPM_OUT="$OUT_DIR/NexusTV-Linux-x64-SelfSigned.rpm"
  cp -f "$RPM_SRC" "$RPM_OUT"
  if command -v rpmsign >/dev/null 2>&1 && command -v rpm >/dev/null 2>&1; then
    RPM_DB="$KEY_WORK_DIR/rpmdb"
    mkdir -p "$RPM_DB"
    rpm --dbpath "$RPM_DB" --initdb
    rpm --dbpath "$RPM_DB" --import "$OUT_DIR/nexustv-linux-selfsign-pubkey.asc"
    GPG_BIN="$(command -v gpg)"
    rpmsign --define "_gpg_name $FPR" \
      --define "__gpg $GPG_BIN" \
      --define "_gpg_sign_cmd_extra_args --batch --pinentry-mode loopback ${LINUX_GPG_PASSPHRASE:+--passphrase $LINUX_GPG_PASSPHRASE}" \
      --addsign "$RPM_OUT"
    rpm --dbpath "$RPM_DB" -K "$RPM_OUT"
  fi
  gpg --batch --yes "${PASSPHRASE_ARGS[@]}" --armor --detach-sign -u "$FPR" -o "$RPM_OUT.asc" "$RPM_OUT"
  gpg --batch --verify "$RPM_OUT.asc" "$RPM_OUT"
  echo "[sign-linux] Verified self-signed RPM: $RPM_OUT"
fi

# 3. Self-sign .AppImage portable single-file binary (GPG .asc + X.509 CMS .sig)
APPIMG_SRC="$(find "$BUNDLE_DIR/appimage" -maxdepth 2 -type f -name '*.AppImage' 2>/dev/null | head -n 1 || true)"
if [[ -n "$APPIMG_SRC" ]]; then
  APPIMG_OUT="$OUT_DIR/NexusTV-Linux-x64-SelfSigned.AppImage"
  cp -f "$APPIMG_SRC" "$APPIMG_OUT"
  chmod +x "$APPIMG_OUT"
  gpg --batch --yes "${PASSPHRASE_ARGS[@]}" --armor --detach-sign -u "$FPR" -o "$APPIMG_OUT.asc" "$APPIMG_OUT"
  gpg --batch --verify "$APPIMG_OUT.asc" "$APPIMG_OUT"
  openssl dgst -sha256 -sign "$KEY_WORK_DIR/nexustv-codesign.key" -out "$APPIMG_OUT.sig" "$APPIMG_OUT"
  openssl dgst -sha256 -verify <(openssl x509 -in "$OUT_DIR/nexustv-linux-selfsign-cert.pem" -pubkey -noout) -signature "$APPIMG_OUT.sig" "$APPIMG_OUT"
  echo "[sign-linux] Verified self-signed AppImage: $APPIMG_OUT"
fi

# 4. Generate signed SHA-256 manifest
(
  cd "$OUT_DIR"
  sha256sum NexusTV-Linux-* nexustv-linux-selfsign-* >SHA256SUMS-Linux.txt
  gpg --batch --yes "${PASSPHRASE_ARGS[@]}" --armor --detach-sign -u "$FPR" -o SHA256SUMS-Linux.txt.asc SHA256SUMS-Linux.txt
  gpg --batch --verify SHA256SUMS-Linux.txt.asc SHA256SUMS-Linux.txt
)
echo "[sign-linux] All Linux self-signed packages verified in: $OUT_DIR"
