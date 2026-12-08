#!/usr/bin/env bash
# NexusTV Linux Desktop Builder (.deb + .rpm + .AppImage + Self-Signing)
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

if [[ "${1:-}" == "--install-deps" ]] && command -v apt-get >/dev/null 2>&1; then
  sudo apt-get update
  sudo apt-get install -y \
    libwebkit2gtk-4.1-dev libgtk-3-dev libayatana-appindicator3-dev \
    librsvg2-dev patchelf build-essential curl wget file libssl-dev \
    libfuse2 rpm gnupg binutils openssl
fi

echo "[build-linux] Building Tauri v2 Linux bundles (.deb, .rpm, .AppImage)..."
export NO_STRIP=false
npx tauri build --config src-tauri/tauri.linux.conf.json --ci

echo "[build-linux] Running cryptographic self-signing & verification..."
bash "$ROOT_DIR/scripts/sign-linux.sh" \
  "$ROOT_DIR/src-tauri/target/release/bundle" \
  "$ROOT_DIR/release-artifacts/linux"
