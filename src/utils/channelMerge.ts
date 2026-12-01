import type { ChannelRoute, NameCleanerRule } from '../types/iptv';

const QUALITY_REGEX = /\b(8K|4K|UHD|2160P|1080P|FHD|720P|HD|SD)\b/i;

export function extractQualityLabel(name: string): string | undefined {
  const match = name.match(QUALITY_REGEX);
  return match ? match[1].toUpperCase() : undefined;
}

function qualityScore(label?: string): number {
  switch ((label || '').toUpperCase()) {
    case '8K':
      return 6;
    case '4K':
    case 'UHD':
    case '2160P':
      return 5;
    case '1080P':
    case 'FHD':
      return 4;
    case '720P':
    case 'HD':
      return 3;
    case 'SD':
      return 1;
    default:
      return 2;
  }
}

export function normalizeStreamUrl(rawUrl: string): string {
  try {
    const u = new URL(rawUrl.trim());
    u.hash = '';
    if (u.pathname.length > 1 && u.pathname.endsWith('/')) {
      u.pathname = u.pathname.slice(0, -1);
    }
    return u.toString();
  } catch {
    return rawUrl.trim().replace(/\/+$/, '');
  }
}

/**
 * 参照 StreamTV `channelMergeKey` 并升级：
 * - `CCTV-01`、`CCTV-1 综合 4K`、`[HD] CCTV1` -> `cctv-1`
 * - 剔除括号标签、清晰度后缀与线路后缀，归一化分隔符
 */
export function channelMergeKey(rawName: string): string {
  let s = rawName.toLowerCase().trim();
  s = s.replace(/\[[^\]]*\]|\([^)]*\)|【[^】]*】/g, ' ');
  s = s.replace(
    /\b(8k|4k|uhd|2160p|1080p|fhd|720p|hd|sd|hevc|h\.?265|h\.?264|avc|backup|bak|ipv6|ipv4|线路\d*|备用\d*)\b/gi,
    ' ',
  );
  s = s.replace(/(超高清|高清|标清|蓝光|备用|测试|官方)/g, ' ');

  const cctvMatch = s.match(/cctv[\s\-_]*0*(\d+\+?)/i);
  if (cctvMatch) {
    return `cctv-${cctvMatch[1].toLowerCase()}`;
  }
  return s.replace(/[\s\-_|·•.]+/g, '');
}

/**
 * 参照 TiviMate Channel Names Editor：按用户规则清洗显示台名。
 */
export function applyNameCleaner(rawName: string, rules: NameCleanerRule[]): string {
  let result = rawName;
  for (const rule of rules) {
    if (!rule.enabled || !rule.pattern) continue;
    try {
      if (rule.isRegex) {
        const re = new RegExp(rule.pattern, 'gi');
        result = result.replace(re, rule.replacement);
      } else {
        result = result.split(rule.pattern).join(rule.replacement);
      }
    } catch {
      // ignore invalid regex
    }
  }
  return result.replace(/\s{2,}/g, ' ').trim() || rawName;
}

const MAX_BACKUP_ROUTES = 12;

export function mergeChannels(
  routes: ChannelRoute[],
  favorites: Set<string>,
  preferredRouteByKey: Record<string, string>,
  cleanerRules: NameCleanerRule[],
) {
  const buckets = new Map<string, { routes: ChannelRoute[]; seenUrls: Set<string> }>();

  for (const route of routes) {
    const key = channelMergeKey(route.name) || route.id;
    const normUrl = normalizeStreamUrl(route.url);
    let entry = buckets.get(key);
    if (!entry) {
      entry = { routes: [], seenUrls: new Set<string>() };
      buckets.set(key, entry);
    }
    // 严格按归一化流地址去重，避免多源导入时重复线路占满备用位
    if (entry.seenUrls.has(normUrl)) continue;
    entry.seenUrls.add(normUrl);
    entry.routes.push(route);
  }

  const healthRank = (r: ChannelRoute) => {
    switch (r.health) {
      case 'healthy':
        return 0;
      case 'unknown':
        return 1;
      case 'degraded':
        return 2;
      case 'offline':
        return 3;
    }
  };

  return Array.from(buckets.entries()).map(([key, entry]) => {
    const sorted = [...entry.routes]
      .sort((a, b) => {
        const hr = healthRank(a) - healthRank(b);
        if (hr !== 0) return hr;
        const qs =
          qualityScore(b.quality || extractQualityLabel(b.name)) -
          qualityScore(a.quality || extractQualityLabel(a.name));
        if (qs !== 0) return qs;
        return (a.latencyMs ?? 9999) - (b.latencyMs ?? 9999);
      })
      .slice(0, MAX_BACKUP_ROUTES);

    const preferredId = preferredRouteByKey[key];
    const primary =
      (preferredId ? sorted.find((r) => r.id === preferredId && r.health !== 'offline') : undefined) ??
      sorted[0];

    const qualities: string[] = [];
    const logoCandidates: string[] = [];
    const seenLogos = new Set<string>();

    for (const r of sorted) {
      const q = r.quality || extractQualityLabel(r.name);
      if (q && !qualities.includes(q)) qualities.push(q);
      if (r.logo && !seenLogos.has(r.logo) && !r.logo.toLowerCase().includes('imgur.com')) {
        seenLogos.add(r.logo);
        logoCandidates.push(r.logo);
      }
    }

    return {
      key,
      displayName: applyNameCleaner(primary.name, cleanerRules),
      primary,
      routes: sorted,
      qualities,
      logoCandidates,
      group: primary.group || '未分组',
      isFavorite: favorites.has(key),
    };
  });
}
