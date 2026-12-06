import type { NetworkRegion } from '../types/iptv.ts';

const PRIVATE_HOST_RE =
  /^(localhost|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|169\.254\.\d+\.\d+|0\.0\.0\.0|\[?::1\]?|\[?fe80:|\[?fc00:|\[?fd[0-9a-f]{2}:)$/i;
const CN_BLOCKED = ['youtube.com', 'youtu.be', 'googlevideo.com', 'twitch.tv', 'facebook.com'];
const CN_ISP_HINTS = ['.chinamobile.', '.telecom.', '.unicom.', 'miguvideo.com', 'yangshipin.cn'];

function hostOf(url: string): string {
  const p = url.indexOf('://');
  if (p === -1 || !/^(https?|rtmp|rtsp)$/i.test(url.slice(0, p))) return '';
  let end = p + 3;
  while (end < url.length && ![47, 63, 35].includes(url.charCodeAt(end))) end++;
  const hp = url.slice(p + 3, end).toLowerCase();
  if (hp.startsWith('[')) return hp.slice(0, hp.indexOf(']') + 1 || hp.length);
  const colon = hp.indexOf(':');
  return colon === -1 ? hp : hp.slice(0, colon);
}

export const isPublicHttpUrl = (url: string): boolean =>
  /^https?:\/\//i.test(url) && Boolean(hostOf(url)) && !PRIVATE_HOST_RE.test(hostOf(url));

export const resolveEffectiveRegion = (pref: NetworkRegion, detected: 'cn' | 'overseas'): 'cn' | 'overseas' =>
  pref === 'auto' ? detected : pref;

export function buildRegionMirrors(url: string, region: 'cn' | 'overseas'): string[] {
  const m =
    url.match(/^https?:\/\/raw\.githubusercontent\.com\/([^/]+)\/([^/]+)\/([^/]+)\/(.+)$/i) ??
    url.match(/^https?:\/\/(?:gcore|fastly|cdn)\.jsdelivr\.net\/gh\/([^/]+)\/([^@]+)@([^/]+)\/(.+)$/i);
  if (!m) return [url];
  const [, o, r, b, p] = m;
  const [gcore, fastly, cdn, raw] = [
    `https://gcore.jsdelivr.net/gh/${o}/${r}@${b}/${p}`,
    `https://fastly.jsdelivr.net/gh/${o}/${r}@${b}/${p}`,
    `https://cdn.jsdelivr.net/gh/${o}/${r}@${b}/${p}`,
    `https://raw.githubusercontent.com/${o}/${r}/${b}/${p}`,
  ];
  return region === 'cn' ? [gcore, fastly, cdn, raw] : [raw, fastly, cdn, gcore];
}

export function isRouteCompatibleWithRegion(url: string, region: 'cn' | 'overseas'): boolean {
  const host = hostOf(url);
  if (!host || PRIVATE_HOST_RE.test(host)) return false;
  const blocked = region === 'cn' ? CN_BLOCKED : CN_ISP_HINTS;
  return !blocked.some((b) => host.includes(b));
}
