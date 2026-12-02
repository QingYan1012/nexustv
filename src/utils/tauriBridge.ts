import { invoke } from '@tauri-apps/api/core';

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

export interface DlnaDeviceInfo {
  id: string;
  location: string;
  friendly_name: string;
  host: string;
  control_url: string;
}

export function isDevServerProxyAvailable(): boolean {
  return (
    typeof window !== 'undefined' &&
    !isTauriRuntime() &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
  );
}

export function buildPlayableUrl(
  url: string,
  userAgent?: string,
  referrer?: string,
): string {
  if (!url || !/^https?:\/\//i.test(url)) return url;
  if (!isDevServerProxyAvailable()) return url;
  const q = new URLSearchParams({ url });
  if (userAgent) q.set('ua', userAgent);
  if (referrer) q.set('ref', referrer);
  return `/api/proxy?${q.toString()}`;
}

export async function probeUrlUnified(
  url: string,
  ua = 'NexusTV/0.3.0',
): Promise<{ ok: boolean; latencyMs: number; skipped?: boolean }> {
  if (isTauriRuntime()) {
    const res = await invoke<{ ok: boolean; status: number; latency_ms: number }>(
      'probe_url_native',
      { url, ua },
    );
    return { ok: res.ok, latencyMs: res.latency_ms };
  }
  if (isDevServerProxyAvailable()) {
    const q = new URLSearchParams({ url, ua });
    const res = await fetch(`/api/probe?${q.toString()}`);
    const data = (await res.json()) as { ok: boolean; latencyMs: number };
    return { ok: data.ok, latencyMs: data.latencyMs };
  }
  return { ok: true, latencyMs: 0, skipped: true };
}

export async function fetchNativeOrWeb(url: string): Promise<string> {
  if (isTauriRuntime()) {
    return invoke<string>('fetch_url_native', { url });
  }
  const target = isDevServerProxyAvailable() ? buildPlayableUrl(url) : url;
  const res = await fetch(target, { cache: 'no-store' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

export async function launchMpvExternal(params: {
  url: string;
  title: string;
  userAgent?: string;
  referrer?: string;
}): Promise<void> {
  if (!isTauriRuntime()) {
    throw new Error('外部 libmpv 联动仅在 Tauri 桌面端可用（当前为浏览器预览模式）');
  }
  return invoke('launch_mpv_player', {
    url: params.url,
    title: params.title,
    userAgent: params.userAgent ?? null,
    referrer: params.referrer ?? null,
  });
}

export async function discoverDlnaDevices(): Promise<DlnaDeviceInfo[]> {
  if (!isTauriRuntime()) {
    return [
      {
        id: 'demo-tv-1',
        location: 'http://192.168.1.88:49152/description.xml',
        friendly_name: '客厅电视 (Web 预览模拟设备)',
        host: '192.168.1.88',
        control_url: 'http://192.168.1.88:49152/upnp/control/AVTransport1',
      },
    ];
  }
  return invoke<DlnaDeviceInfo[]>('discover_dlna_devices');
}

export async function castDlnaStream(params: {
  controlUrl: string;
  streamUrl: string;
  title: string;
}): Promise<void> {
  if (!isTauriRuntime()) return;
  return invoke('cast_dlna_stream', {
    controlUrl: params.controlUrl,
    streamUrl: params.streamUrl,
    title: params.title,
  });
}

export async function startScriptServiceNative(params: {
  id: string;
  command: string;
  args: string[];
}): Promise<void> {
  if (!isTauriRuntime()) return;
  return invoke('start_script_service', params);
}

export async function stopScriptServiceNative(id: string): Promise<void> {
  if (!isTauriRuntime()) return;
  return invoke('stop_script_service', { id });
}

export async function openOfficialWebviewNative(url: string, title: string): Promise<void> {
  if (isTauriRuntime()) {
    return invoke('open_official_webview', { url, title });
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}
