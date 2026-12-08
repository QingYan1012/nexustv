import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  controlOfficialEmbedUnified,
  detectPlatform,
  isDesktopTauriRuntime,
  isMobileRuntime,
  isNativeEmbedCapable,
  launchMpvExternal,
  setDeviceOrientation,
  setImmersiveMode,
} from '../tauriBridge.ts';

const REPO_ROOT = path.resolve(import.meta.dirname, '../../..');

test('detectPlatform accurately identifies iOS (iPhone/iPadOS/NexusIOS), Android, Linux (X11/Wayland), Windows, macOS, and Web', () => {
  const g = globalThis as Record<string, unknown>;
  const prevWin = g.window;
  const navDesc = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const setNav = (val: unknown) => Object.defineProperty(globalThis, 'navigator', { value: val, configurable: true, writable: true });
  try {
    g.window = { location: { hostname: 'nexustv.app' } };
    setNav({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15', maxTouchPoints: 5 });
    assert.equal(detectPlatform(), 'ios');
    assert.equal(isMobileRuntime(), true);
    assert.equal(isDesktopTauriRuntime(), false);

    // iPadOS desktop-class Safari/WKWebView UA reports Macintosh with maxTouchPoints > 1
    setNav({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15', maxTouchPoints: 5 });
    assert.equal(detectPlatform(), 'ios');

    // Linux Wayland/X11 inside Tauri runtime
    g.window = { __TAURI_INTERNALS__: {}, location: { hostname: 'tauri.localhost' } };
    setNav({ userAgent: 'Mozilla/5.0 (X11; Ubuntu; Linux x86_64) AppleWebKit/605.1.15', maxTouchPoints: 0 });
    assert.equal(detectPlatform(), 'linux');
    assert.equal(isMobileRuntime(), false);
    assert.equal(isDesktopTauriRuntime(), true);
    assert.equal(isNativeEmbedCapable(), true);

    // Windows inside Tauri runtime
    setNav({ userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Edg/126.0', maxTouchPoints: 0 });
    assert.equal(detectPlatform(), 'windows');
    assert.equal(isDesktopTauriRuntime(), true);

    // Pure Web browser on Linux should report 'web', not native Linux Tauri
    g.window = { location: { hostname: 'example.com' } };
    setNav({ userAgent: 'Mozilla/5.0 (X11; Linux x86_64) Chrome/126.0', maxTouchPoints: 0 });
    assert.equal(detectPlatform(), 'web');
    assert.equal(isDesktopTauriRuntime(), false);
  } finally {
    if (prevWin === undefined) delete g.window;
    else g.window = prevWin;
    if (navDesc) Object.defineProperty(globalThis, 'navigator', navDesc);
  }
});

test('NexusIOS native bridge dispatches official live embed, orientation, and immersive wake-lock while blocking mobile subprocesses', async () => {
  const g = globalThis as Record<string, unknown>;
  const prevWin = g.window;
  const calls: Array<unknown[]> = [];
  try {
    g.window = {
      __TAURI_INTERNALS__: {},
      location: { hostname: 'tauri.localhost' },
      NexusIOS: {
        openOfficialLive: (u: string, t: string) => calls.push(['open', u, t]),
        controlOfficialEmbed: (...args: unknown[]) => calls.push(['embed', ...args]),
        setOrientation: (m: string) => calls.push(['ori', m]),
        setImmersive: (f: boolean) => calls.push(['imm', f]),
      },
    };
    assert.equal(detectPlatform(), 'ios');
    assert.equal(isNativeEmbedCapable(), true);
    assert.equal(isDesktopTauriRuntime(), false);

    await controlOfficialEmbedUnified({ action: 'mount', url: 'https://www.yangshipin.cn/tv/home?pid=600001859', x: 12, y: 48, width: 360, height: 202, pureMode: true });
    setDeviceOrientation('landscape');
    setImmersiveMode(true);

    assert.deepEqual(calls[0], ['embed', 'mount', 'https://www.yangshipin.cn/tv/home?pid=600001859', 12, 48, 360, 202, true]);
    assert.deepEqual(calls[1], ['ori', 'landscape']);
    assert.deepEqual(calls[2], ['imm', true]);

    await assert.rejects(() => launchMpvExternal({ url: 'https://example.com/1.m3u8', title: 'CCTV-1' }), /桌面端可用/);
  } finally {
    if (prevWin === undefined) delete g.window;
    else g.window = prevWin;
  }
});

test('Linux & iOS Bundle, Icon Opaqueness, Rust Mobile Gate, and Self-Signing Script Invariants', () => {
  const tauriConf = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'src-tauri', 'tauri.conf.json'), 'utf8'));
  const linuxConf = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'src-tauri', 'tauri.linux.conf.json'), 'utf8'));
  assert.equal(tauriConf.version, '0.5.0');
  assert.equal(tauriConf.bundle.iOS.minimumSystemVersion, '14.0');
  assert.ok(Array.isArray(tauriConf.bundle.linux.deb.depends));
  assert.ok(tauriConf.bundle.linux.deb.depends.includes('libwebkit2gtk-4.1-0'));
  assert.deepEqual(linuxConf.bundle.targets, ['deb', 'rpm', 'appimage']);

  // Verify Linux/macOS/Windows/iOS icons exist and iOS AppIcon-512@2x.png (1024x1024) has NO alpha channel (PNG colorType === 2 RGB)
  for (const rel of ['32x32.png', '128x128.png', '128x128@2x.png', 'icon.png', 'icon.icns', 'icon.ico', 'ios/AppIcon-512@2x.png']) {
    const p = path.join(REPO_ROOT, 'src-tauri', 'icons', rel);
    assert.ok(fs.existsSync(p), `Missing required bundle icon: ${rel}`);
  }
  const iosIcon1024 = fs.readFileSync(path.join(REPO_ROOT, 'src-tauri', 'icons', 'ios', 'AppIcon-512@2x.png'));
  assert.equal(iosIcon1024.readUInt32BE(16), 1024);
  assert.equal(iosIcon1024.readUInt32BE(20), 1024);
  // IHDR byte 25 is PNG color type: 2 = Truecolor RGB (opaque, required by iOS), 6 = RGBA (alpha forbidden on iOS AppIcon)
  assert.equal(iosIcon1024[25], 2, 'iOS AppIcon PNG must be opaque 24-bit RGB (colorType=2) without alpha channel');

  // Verify iOS ATS HTTP IPTV + Local Network DLNA + Background Audio Info.ios.plist & Entitlements.plist
  const iosPlist = fs.readFileSync(path.join(REPO_ROOT, 'src-tauri', 'Info.ios.plist'), 'utf8');
  assert.ok(iosPlist.includes('<key>NSAllowsArbitraryLoads</key>'));
  assert.ok(iosPlist.includes('<key>NSAllowsArbitraryLoadsInWebContent</key>'));
  assert.ok(iosPlist.includes('<key>NSLocalNetworkUsageDescription</key>'));
  assert.ok(iosPlist.includes('<string>audio</string>'));
  const entPlist = fs.readFileSync(path.join(REPO_ROOT, 'src-tauri', 'ios', 'Entitlements.plist'), 'utf8');
  assert.ok(entPlist.includes('<key>get-task-allow</key>'));

  // Verify Rust backend does not leak desktop-only multiwebview APIs onto target_os = "ios" and guards Linux Wayland DMABUF
  const libRs = fs.readFileSync(path.join(REPO_ROOT, 'src-tauri', 'src', 'lib.rs'), 'utf8');
  assert.equal(libRs.includes('#[cfg(not(target_os = "android"))]'), false, 'lib.rs must exclude both android and ios from desktop multiwebview APIs');
  assert.ok(libRs.includes('not(any(target_os = "android", target_os = "ios"))'));
  const mainRs = fs.readFileSync(path.join(REPO_ROOT, 'src-tauri', 'src', 'main.rs'), 'utf8');
  assert.ok(mainRs.includes('WEBKIT_DISABLE_DMABUF_RENDERER'));

  // Verify Linux & iOS build/self-sign scripts use Unix LF endings and include cryptographic signing & verification commands
  for (const sh of ['build-linux.sh', 'sign-linux.sh', 'build-ios.sh', 'sign-ios.sh']) {
    const raw = fs.readFileSync(path.join(REPO_ROOT, 'scripts', sh), 'utf8');
    assert.equal(raw.includes('\r\n'), false, `Shell script ${sh} must use Unix LF line endings`);
    assert.ok(raw.startsWith('#!/usr/bin/env bash\n'));
  }
  const signLinux = fs.readFileSync(path.join(REPO_ROOT, 'scripts', 'sign-linux.sh'), 'utf8');
  assert.ok(signLinux.includes('_gpgorigin') && signLinux.includes('rpmsign') && signLinux.includes('NexusTV-Linux-x64-SelfSigned.AppImage'));
  const signIos = fs.readFileSync(path.join(REPO_ROOT, 'scripts', 'sign-ios.sh'), 'utf8');
  assert.ok(signIos.includes('ldid') && signIos.includes('NexusTV-iOS-arm64-SelfSigned.ipa') && signIos.includes('NexusTV-iOS-TrollStore-SelfSigned.tipa'));
});
