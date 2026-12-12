import { invoke } from '@tauri-apps/api/core';

export interface DlnaDeviceInfo { id: string; location: string; friendly_name: string; host: string; control_url: string; }
export interface ProbeOutcome { ok: boolean; latencyMs: number; skipped?: boolean; }
export interface GatewayInfo { port: number; lan_ip: string; base_url: string; lan_url: string; }
export interface LanPushItem { kind: string; name: string; url: string; }
export interface DvrRecordInfo { id: string; title: string; path: string; size_bytes: number; active: boolean; started_at: number; }
export type RuntimePlatform = 'ios' | 'android' | 'linux' | 'windows' | 'macos' | 'web';
export interface NexusMobileApi {
  openOfficialLive: (url: string, title: string) => void;
  controlOfficialEmbed?: (action: string, url: string, x: number, y: number, width: number, height: number, pureMode: boolean) => void;
  setOrientation?: (mode: 'landscape' | 'portrait' | 'auto') => void;
  setImmersive?: (fullscreen: boolean) => void;
  isTvDevice?: () => boolean;
}
declare global { interface Window { NexusAndroid?: NexusMobileApi; NexusIOS?: NexusMobileApi; } }

let cachedGateway: GatewayInfo | null = null;
const mobileBridge = (): NexusMobileApi | undefined => (typeof window !== 'undefined' ? (window.NexusAndroid ?? window.NexusIOS) : undefined);
export const isTauriRuntime = (): boolean => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
export function detectPlatform(ua = typeof navigator !== 'undefined' ? navigator.userAgent : '', touchPoints = typeof navigator !== 'undefined' ? navigator.maxTouchPoints : 0): RuntimePlatform {
  if (typeof window !== 'undefined' && window.NexusIOS) return 'ios';
  if (typeof window !== 'undefined' && window.NexusAndroid) return 'android';
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && touchPoints > 1)) return 'ios';
  if (/Android/i.test(ua)) return 'android';
  if (!isTauriRuntime()) return 'web';
  return /Linux|X11|Wayland/i.test(ua) ? 'linux' : /Windows/i.test(ua) ? 'windows' : /Mac OS X|Macintosh/i.test(ua) ? 'macos' : 'web';
}
export const isMobileRuntime = (): boolean => { const p = detectPlatform(); return p === 'ios' || p === 'android'; };
export const isDesktopTauriRuntime = (): boolean => isTauriRuntime() && !isMobileRuntime();
export const isDevServerProxyAvailable = (): boolean => typeof window !== 'undefined' && !isTauriRuntime() && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

export function rewriteMulticastUrl(url: string, udpxyBase?: string): string {
  const m = url.match(/^(udp|rtp):\/\/@?([0-9.]+:\d+)/i);
  if (!m) return url;
  const gw = (udpxyBase?.trim().replace(/\/+$/, '')) || cachedGateway?.base_url;
  return gw ? `${gw}/${m[1].toLowerCase()}/${m[2]}` : url;
}

export function buildPlayableUrl(url: string, userAgent?: string, referrer?: string, udpxyBase?: string, gatewayBase?: string): string {
  const resolved = rewriteMulticastUrl(url, udpxyBase);
  if (!resolved || !/^https?:\/\//i.test(resolved)) return resolved;
  const gw = (gatewayBase || cachedGateway?.base_url)?.replace(/\/+$/, '');
  const q = new URLSearchParams({ url: resolved, ...(userAgent ? { ua: userAgent } : {}), ...(referrer ? { ref: referrer } : {}) });
  if (gw && !resolved.startsWith(gw)) return `${gw}/proxy?${q.toString()}`;
  return isDevServerProxyAvailable() ? `/api/proxy?${q.toString()}` : resolved;
}

export async function getGatewayInfoUnified(): Promise<GatewayInfo | null> {
  if (cachedGateway) return cachedGateway;
  if (!isTauriRuntime()) return null;
  try { cachedGateway = await invoke<GatewayInfo>('get_gateway_info'); return cachedGateway; } catch { return null; }
}

export async function pollLanPushesUnified(): Promise<LanPushItem[]> {
  if (!isTauriRuntime()) return [];
  try { return await invoke<LanPushItem[]>('poll_lan_pushes'); } catch { return []; }
}

export async function startDvrUnified(id: string, title: string, url: string): Promise<DvrRecordInfo> {
  const target = rewriteMulticastUrl(url);
  if (isTauriRuntime()) return invoke<DvrRecordInfo>('start_dvr_recording', { id, title, url: target });
  return { id, title, path: `browser-download://${title}.ts`, size_bytes: 0, active: true, started_at: Math.floor(Date.now() / 1000) };
}

export async function stopDvrUnified(id: string): Promise<DvrRecordInfo | null> {
  if (isTauriRuntime()) return invoke<DvrRecordInfo | null>('stop_dvr_recording', { id });
  return null;
}

export async function probeUrlsBatchUnified(urls: string[], ua = 'NexusTV/0.6.0', concurrency = 64): Promise<ProbeOutcome[]> {
  if (urls.length === 0) return [];
  if (isTauriRuntime()) return (await invoke<Array<{ ok: boolean; latency_ms: number }>>('probe_urls_batch_native', { urls, ua, concurrency })).map((r) => ({ ok: r.ok, latencyMs: r.latency_ms }));
  if (isDevServerProxyAvailable()) {
    const res = await fetch('/api/probe-batch', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ urls, ua, concurrency }) });
    if (res.ok) return (await res.json()) as ProbeOutcome[];
  }
  return urls.map(() => ({ ok: true, latencyMs: 0, skipped: true }));
}

export const probeUrlUnified = async (url: string, ua = 'NexusTV/0.6.0'): Promise<ProbeOutcome> => (await probeUrlsBatchUnified([url], ua, 1))[0] ?? { ok: false, latencyMs: 3200 };

export async function fetchNativeOrWeb(url: string, ua?: string): Promise<string> {
  if (isTauriRuntime()) return invoke<string>('fetch_url_native', { url });
  const res = await fetch(isDevServerProxyAvailable() ? buildPlayableUrl(url, ua) : url, { cache: 'no-store' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  if (!isDevServerProxyAvailable() && /\.gz(\?|$)/i.test(url) && typeof DecompressionStream !== 'undefined') {
    const raw = new Uint8Array(await res.arrayBuffer());
    if (raw.length >= 2 && raw[0] === 0x1f && raw[1] === 0x8b) return new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
    return new TextDecoder().decode(raw);
  }
  return res.text();
}

export async function launchMpvExternal(p: { url: string; title: string; userAgent?: string; referrer?: string }): Promise<void> {
  if (!isDesktopTauriRuntime()) throw new Error('外部 MPV/VLC 播放器联动仅在 Windows / Linux / macOS 桌面端可用');
  return invoke('launch_mpv_player', { url: rewriteMulticastUrl(p.url), title: p.title, userAgent: p.userAgent ?? null, referrer: p.referrer ?? null });
}

export const discoverDlnaDevices = async (): Promise<DlnaDeviceInfo[]> => !isTauriRuntime()
  ? [{ id: 'demo-tv-1', location: 'http://192.168.1.88:49152/description.xml', friendly_name: '客厅电视 (Web 预览模拟设备)', host: '192.168.1.88', control_url: 'http://192.168.1.88:49152/upnp/control/AVTransport1' }]
  : invoke<DlnaDeviceInfo[]>('discover_dlna_devices');

export const castDlnaStream = async (p: { controlUrl: string; streamUrl: string; title: string }) => { if (isTauriRuntime()) await invoke('cast_dlna_stream', p); };
export const startScriptServiceNative = async (p: { id: string; command: string; args: string[] }) => { if (isDesktopTauriRuntime()) await invoke('start_script_service', p); };
export const stopScriptServiceNative = async (id: string) => { if (isDesktopTauriRuntime()) await invoke('stop_script_service', { id }); };
export const isNativeEmbedCapable = (): boolean => Boolean(mobileBridge()?.controlOfficialEmbed) || isDesktopTauriRuntime();
export async function controlOfficialEmbedUnified(p: { action: 'mount' | 'bounds' | 'pure' | 'reload' | 'close' | 'quality'; url?: string; x?: number; y?: number; width?: number; height?: number; pureMode?: boolean }): Promise<void> {
  const mb = mobileBridge();
  if (mb?.controlOfficialEmbed) { mb.controlOfficialEmbed(p.action, p.url ?? '', p.x ?? 0, p.y ?? 0, p.width ?? 0, p.height ?? 0, p.pureMode ?? true); return; }
  if (isDesktopTauriRuntime()) await invoke('control_official_embed', { action: p.action, url: p.url ?? null, x: p.x ?? null, y: p.y ?? null, width: p.width ?? null, height: p.height ?? null, pureMode: p.pureMode ?? null });
}
export function setDeviceOrientation(mode: 'landscape' | 'portrait' | 'auto'): void {
  mobileBridge()?.setOrientation?.(mode);
  const ori = typeof screen !== 'undefined' ? (screen.orientation as ScreenOrientation & { lock?: (m: string) => Promise<void>; unlock?: () => void }) : undefined;
  if (!ori) return;
  if (mode === 'auto') ori.unlock?.(); else void ori.lock?.(mode)?.catch(() => {});
}
export const setImmersiveMode = (fullscreen: boolean): void => { mobileBridge()?.setImmersive?.(fullscreen); };
