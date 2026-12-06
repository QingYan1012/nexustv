import { createStringInterner, sanitizeMediaUrl } from '../contracts.ts';
import type { ChannelRoute } from '../types/iptv.ts';
import { fetchNativeOrWeb } from './tauriBridge.ts';

export interface ParsedPlaylist {
  channels: ChannelRoute[];
  epgUrl?: string;
}

const VOD_GROUP_RE = /电影点播|剧集|电视剧|综艺点播|动漫点播|vod|movie|series/i;
const VOD_EXT_RE = /\.(mp4|mkv|avi|mov)(\?|$)/i;
const STREAM_PROTO_RE = /^(https?|rtmp|rtsp):\/\//i;

function inferQuality(text: string, res?: string, kbps?: number): string | undefined {
  const s = res ? `${text} ${res}` : text;
  if (/4k|2160p|uhd|3840x/i.test(s) || (kbps && kbps >= 12000)) return '4K';
  if (/1080p|fhd|超清|1920x/i.test(s) || (kbps && kbps >= 4500)) return '1080P';
  if (/720p|\bhd\b|高清|1280x/i.test(s) || (kbps && kbps >= 1800)) return 'HD';
  if (/480p|576p|\bsd\b|标清/i.test(s)) return 'SD';
  return undefined;
}

function splitDollarLabel(raw: string): [url: string, label: string] {
  const idx = raw.indexOf('$');
  return idx > 8 ? [raw.slice(0, idx).trim(), raw.slice(idx + 1).trim()] : [raw, ''];
}

function scanAttrs(header: string): Record<string, string> {
  const out: Record<string, string> = {};
  const len = header.length;
  let i = 0;
  while (i < len) {
    while (i < len && header.charCodeAt(i) <= 32) i++;
    const eq = header.indexOf('=', i);
    if (eq === -1) break;
    const key = header.slice(i, eq).trim().toLowerCase();
    i = eq + 1;
    const q = header.charCodeAt(i);
    if (q === 34 || q === 39) {
      const end = header.indexOf(q === 34 ? '"' : "'", i + 1);
      if (end === -1) break;
      if (key) out[key] = header.slice(i + 1, end);
      i = end + 1;
    } else {
      let end = i;
      while (end < len && header.charCodeAt(end) > 32) end++;
      if (key) out[key] = header.slice(i, end);
      i = end;
    }
  }
  return out;
}

export function parseM3U(content: string, sourceId: string, sourceName: string): ParsedPlaylist {
  const intern = createStringInterner(8192);
  const sId = intern(sourceId);
  const sName = intern(sourceName);
  let pos = content.charCodeAt(0) === 0xfeff ? 1 : 0;
  const len = content.length;
  const channels: ChannelRoute[] = [];
  let epgUrl: string | undefined;

  const head = content.slice(pos, Math.min(len, pos + 1024));
  if (!head.includes('#EXTM3U') && !head.includes('#EXTINF:') && (head.includes(',http') || head.includes('#genre#'))) {
    let group = '默认分组';
    let idx = 0;
    while (pos < len) {
      let nl = content.indexOf('\n', pos);
      if (nl === -1) nl = len;
      const line = content.slice(pos, nl).trim();
      pos = nl + 1;
      if (!line || line.startsWith('#') || line.startsWith('//')) continue;
      const comma = line.indexOf(',');
      if (comma <= 0) continue;
      const left = line.slice(0, comma).trim();
      const right = line.slice(comma + 1).trim();
      if (right.toLowerCase() === '#genre#') {
        group = intern(left || '默认分组');
        continue;
      }
      for (const part of right.includes('#http') ? right.split('#') : [right]) {
        const [rawUrl, label] = splitDollarLabel(part.trim());
        const url = sanitizeMediaUrl(rawUrl);
        if (!url || !STREAM_PROTO_RE.test(url)) continue;
        const name = intern(label && !left.includes(label) ? `${left} (${label})` : left);
        channels.push({
          id: `${sId}-txt-${++idx}`, sourceId: sId, sourceName: sName, name, url, group,
          quality: inferQuality(name), isVod: VOD_EXT_RE.test(url) || VOD_GROUP_RE.test(group), health: 'unknown',
        });
      }
    }
    return { channels };
  }

  let extinf = '';
  let extgrp = '';
  let vlcUa: string | undefined;
  let vlcRef: string | undefined;
  let idx = 0;

  while (pos < len) {
    let nl = content.indexOf('\n', pos);
    if (nl === -1) nl = len;
    const line = content.slice(pos, nl).trim();
    pos = nl + 1;
    if (!line) continue;

    if (line.charCodeAt(0) === 35) {
      if (line.startsWith('#EXTINF:')) extinf = line.slice(8);
      else if (line.startsWith('#EXTGRP:')) extgrp = line.slice(8).trim();
      else if (line.startsWith('#EXTM3U')) {
        const a = scanAttrs(line.slice(7));
        const tvg = a['x-tvg-url'] || a['url-tvg'];
        if (tvg) epgUrl = tvg.split(',')[0].trim();
      } else if (line.startsWith('#EXTVLCOPT:')) {
        const eq = line.indexOf('=');
        if (eq > 0) {
          const k = line.slice(11, eq).trim().toLowerCase();
          const v = line.slice(eq + 1).trim();
          if (k === 'http-user-agent') vlcUa = v;
          else if (k === 'http-referrer' || k === 'http-referer') vlcRef = v;
        }
      } else if (line.startsWith('#KODIPROP:inputstream.adaptive.stream_headers=')) {
        for (const pair of line.slice(46).split('&')) {
          const eq = pair.indexOf('=');
          if (eq <= 0) continue;
          const k = pair.slice(0, eq).trim().toLowerCase();
          const v = decodeURIComponent(pair.slice(eq + 1).trim());
          if (k === 'user-agent') vlcUa = v;
          else if (k === 'referer' || k === 'referrer') vlcRef = v;
        }
      }
      continue;
    }

    const [rawUrl, label] = splitDollarLabel(line);
    const url = sanitizeMediaUrl(rawUrl);
    if (!url || !STREAM_PROTO_RE.test(url)) continue;
    idx++;

    let name = `频道 ${idx}`;
    let attrs: Record<string, string> = {};
    if (extinf) {
      let comma = -1;
      let q = 0;
      for (let i = 0; i < extinf.length; i++) {
        const c = extinf.charCodeAt(i);
        if (c === 34 || c === 39) q = q === c ? 0 : q || c;
        else if (c === 44 && !q) comma = i;
      }
      attrs = scanAttrs(comma === -1 ? extinf : extinf.slice(0, comma));
      if (comma !== -1 && extinf.slice(comma + 1).trim()) name = extinf.slice(comma + 1).trim();
    }
    if (label && !name.includes(label)) name = `${name} (${label})`;

    const group = intern(attrs['group-title'] || extgrp || '未分组');
    const chNo = parseInt(attrs['tvg-chno'] || attrs['channel-id'] || '', 10);
    const cu = (attrs['catchup'] || attrs['catchup-type'] || '').toLowerCase();
    const days = parseInt(attrs['catchup-days'] || attrs['tvg-rec'] || '', 10);
    const kbps = parseInt(attrs['x-bitrate'] || '', 10);
    const qual = inferQuality(name, attrs['x-resolution'], Number.isFinite(kbps) ? kbps : undefined);

    channels.push({
      id: `${sId}-ch-${idx}`,
      sourceId: sId,
      sourceName: sName,
      name: intern(name),
      url,
      tvgId: attrs['tvg-id'] ? intern(attrs['tvg-id']) : undefined,
      tvgName: attrs['tvg-name'] ? intern(attrs['tvg-name']) : undefined,
      logo: attrs['tvg-logo'] ? intern(attrs['tvg-logo']) : undefined,
      group,
      channelNumber: Number.isFinite(chNo) ? chNo : undefined,
      userAgent: vlcUa || attrs['http-user-agent'] ? intern((vlcUa || attrs['http-user-agent'])!) : undefined,
      referrer: vlcRef || attrs['http-referrer'] ? intern((vlcRef || attrs['http-referrer'])!) : undefined,
      catchup: cu === 'default' || cu === 'append' || cu === 'shift' || cu === 'flussonic' ? cu : undefined,
      catchupSource: attrs['catchup-source'] || undefined,
      catchupDays: Number.isFinite(days) ? days : undefined,
      bitrateKbps: Number.isFinite(kbps) && kbps > 0 ? kbps : undefined,
      quality: qual,
      isVod: VOD_EXT_RE.test(url) || VOD_GROUP_RE.test(group),
      health: 'unknown',
    });
    extinf = ''; extgrp = ''; vlcUa = undefined; vlcRef = undefined;
  }
  return { channels, epgUrl };
}

export function buildMirrorCandidates(url: string): string[] {
  const m =
    url.match(/^https?:\/\/raw\.githubusercontent\.com\/([^/]+)\/([^/]+)\/([^/]+)\/(.+)$/i) ??
    url.match(/^https?:\/\/(?:gcore|fastly|cdn)\.jsdelivr\.net\/gh\/([^/]+)\/([^@]+)@([^/]+)\/(.+)$/i);
  if (!m) return [url];
  const [, owner, repo, branch, p] = m;
  return Array.from(
    new Set([
      `https://gcore.jsdelivr.net/gh/${owner}/${repo}@${branch}/${p}`,
      `https://fastly.jsdelivr.net/gh/${owner}/${repo}@${branch}/${p}`,
      `https://cdn.jsdelivr.net/gh/${owner}/${repo}@${branch}/${p}`,
      `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${p}`,
    ]),
  );
}

export async function fetchTextWithMirrors(url: string): Promise<string> {
  let lastErr: unknown;
  for (const c of buildMirrorCandidates(url)) {
    try { return await fetchNativeOrWeb(c); } catch (e) { lastErr = e; }
  }
  throw lastErr ?? new Error('拉取失败');
}
