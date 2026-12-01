import type { CatchupType, ChannelRoute } from '../types/iptv';
import { extractQualityLabel } from './channelMerge.ts';
import { buildRegionMirrors } from './networkEnv.ts';
import { fetchNativeOrWeb } from './tauriBridge.ts';

export interface ParsedM3U {
  epgUrl?: string;
  channels: ChannelRoute[];
}

/**
 * 参照 StreamTV：根据网络环境（国内/海外）智能排序 GitHub 镜像回退表
 */
export function buildMirrorCandidates(
  url: string,
  region: 'cn' | 'overseas' = 'cn',
): string[] {
  return buildRegionMirrors(url, region);
}

export async function fetchTextWithMirrors(
  url: string,
  region: 'cn' | 'overseas' = 'cn',
): Promise<string> {
  const urls = buildMirrorCandidates(url, region);
  let lastError: unknown;
  for (const target of urls) {
    try {
      return await fetchNativeOrWeb(target);
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError instanceof Error ? lastError : new Error('拉取订阅源失败');
}

function parseAttr(line: string, attr: string): string | undefined {
  const re = new RegExp(`${attr}=(?:"([^"]*)"|'([^']*)'|([^\\s,]+))`, 'i');
  const m = line.match(re);
  return m ? (m[1] ?? m[2] ?? m[3])?.trim() : undefined;
}

/**
 * 解析 M3U / M3U8，同时兼容国内常见的 .txt 分组列表格式（分组名,#genre# / 台名,URL）。
 */
export function parseM3U(
  content: string,
  sourceId: string,
  sourceName: string,
): ParsedM3U {
  const trimmedHead = content.trimStart();
  if (!trimmedHead.startsWith('#EXTM3U') && !trimmedHead.includes('#EXTINF:')) {
    return parseTxtPlaylist(content, sourceId, sourceName);
  }
  const lines = content.split(/\r?\n/);
  let epgUrl: string | undefined;
  const channels: ChannelRoute[] = [];

  let pendingMeta: Partial<ChannelRoute> | null = null;
  let seq = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    if (line.startsWith('#EXTM3U')) {
      epgUrl =
        parseAttr(line, 'url-tvg') ||
        parseAttr(line, 'x-tvg-url') ||
        epgUrl;
      continue;
    }

    if (line.startsWith('#EXT-X-URLTvg:')) {
      epgUrl = line.slice('#EXT-X-URLTvg:'.length).trim();
      continue;
    }

    if (line.startsWith('#EXTINF:')) {
      const commaIdx = line.lastIndexOf(',');
      const header = commaIdx >= 0 ? line.slice(0, commaIdx) : line;
      const name = commaIdx >= 0 ? line.slice(commaIdx + 1).trim() : '未命名频道';
      const catchupRaw = parseAttr(header, 'catchup')?.toLowerCase();
      const catchup: CatchupType =
        catchupRaw === 'append' || catchupRaw === 'shift' || catchupRaw === 'default'
          ? catchupRaw
          : 'none';

      seq += 1;
      pendingMeta = {
        id: `${sourceId}-ch-${seq}`,
        sourceId,
        sourceName,
        name: name || parseAttr(header, 'tvg-name') || `频道 ${seq}`,
        tvgId: parseAttr(header, 'tvg-id'),
        tvgName: parseAttr(header, 'tvg-name'),
        logo: parseAttr(header, 'tvg-logo'),
        group: parseAttr(header, 'group-title') || '未分组',
        channelNumber: Number(parseAttr(header, 'tvg-chno')) || seq,
        catchup,
        catchupDays: Number(parseAttr(header, 'catchup-days')) || 7,
        catchupSource: parseAttr(header, 'catchup-source'),
        quality: extractQualityLabel(name),
        health: 'unknown',
      };
      continue;
    }

    if (line.startsWith('#EXTVLCOPT:') && pendingMeta) {
      const opt = line.slice('#EXTVLCOPT:'.length);
      if (opt.startsWith('http-user-agent=')) {
        pendingMeta.userAgent = opt.slice('http-user-agent='.length).trim();
      } else if (opt.startsWith('http-referrer=')) {
        pendingMeta.referrer = opt.slice('http-referrer='.length).trim();
      }
      continue;
    }

    if (line.startsWith('#')) continue;

    // Stream URL line
    if (/^(https?|rtmp|rtsp|udp|rtp):\/\//i.test(line)) {
      const route: ChannelRoute = {
        id: pendingMeta?.id || `${sourceId}-ch-${++seq}`,
        sourceId,
        sourceName,
        name: pendingMeta?.name || `频道 ${seq}`,
        url: line,
        tvgId: pendingMeta?.tvgId,
        tvgName: pendingMeta?.tvgName,
        logo: pendingMeta?.logo,
        group: pendingMeta?.group || '未分组',
        channelNumber: pendingMeta?.channelNumber ?? seq,
        userAgent: pendingMeta?.userAgent,
        referrer: pendingMeta?.referrer,
        catchup: pendingMeta?.catchup ?? 'none',
        catchupDays: pendingMeta?.catchupDays ?? 7,
        catchupSource: pendingMeta?.catchupSource,
        quality: pendingMeta?.quality,
        health: 'unknown',
      };
      channels.push(route);
      pendingMeta = null;
    }
  }

  return { epgUrl, channels };
}

function parseTxtPlaylist(
  content: string,
  sourceId: string,
  sourceName: string,
): ParsedM3U {
  const lines = content.split(/\r?\n/);
  const channels: ChannelRoute[] = [];
  let currentGroup = '默认分组';
  let seq = 0;

  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const commaIdx = line.indexOf(',');
    if (commaIdx < 0) continue;
    const left = line.slice(0, commaIdx).trim();
    const right = line.slice(commaIdx + 1).trim();
    if (right === '#genre#') {
      currentGroup = left || '默认分组';
      continue;
    }
    if (/^(https?|rtmp|rtsp|udp|rtp):\/\//i.test(right)) {
      seq += 1;
      const name = left || `频道 ${seq}`;
      channels.push({
        id: `${sourceId}-txt-${seq}`,
        sourceId,
        sourceName,
        name,
        url: right,
        group: currentGroup,
        channelNumber: seq,
        quality: extractQualityLabel(name),
        health: 'unknown',
      });
    }
  }
  return { channels };
}
