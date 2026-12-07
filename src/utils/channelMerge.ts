import { LIMITS } from '../contracts.ts';
import type { ChannelRoute, MergedChannel, NameCleanerRule } from '../types/iptv.ts';

interface CompiledRule {
  re?: RegExp;
  lit?: string;
  rep: string;
}

const NOISE_RE =
  /(\[[^\]]*\]|\([^)]*\)|【[^】]*】|\b(?:4k|8k|uhd|fhd|hd|sd|1080p|720p|50fps|60fps|hevc|h265|ipv6|ipv4)\b|高清|超清|标清|蓝光|备用\d*|线路\d*|频道|综合)/gi;
const CCTV_RE = /^cctv[\s\-_]*0*(\d+\+?)/;
const COMPACT_RE = /[\s\-_|·•:：]+/g;

function compileRules(rules: NameCleanerRule[]): CompiledRule[] {
  const out: CompiledRule[] = [];
  for (const r of rules) {
    if (!r.enabled || !r.pattern) continue;
    if (!r.isRegex) out.push({ lit: r.pattern, rep: r.replacement });
    else if (r.pattern.length <= LIMITS.MAX_CLEANER_REGEX_LEN) {
      try { out.push({ re: new RegExp(r.pattern, 'gi'), rep: r.replacement }); } catch { /* invalid regex */ }
    }
  }
  return out;
}

function cleanWith(name: string, compiled: CompiledRule[]): string {
  let s = name;
  for (let i = 0; i < compiled.length; i++) {
    const c = compiled[i];
    s = c.re ? s.replace(c.re, c.rep) : s.split(c.lit!).join(c.rep);
  }
  return s.trim() || name.trim();
}

export function sanitizeGroupName(raw: string, fallback = '其他频道'): string {
  const t = raw.trim();
  if (!t || t.includes('://') || /^(undefined|null|general|http)$/i.test(t)) return fallback;
  return t.length > 26 ? `${t.slice(0, 24)}…` : t;
}

export function applyNameCleaner(name: string, rules: NameCleanerRule[]): string {
  return cleanWith(name, compileRules(rules));
}

export function normalizeStreamUrl(raw: string): string {
  let s = raw.trim();
  const hash = s.indexOf('#');
  if (hash !== -1) s = s.slice(0, hash);
  const dollar = s.indexOf('$');
  if (dollar > 8) s = s.slice(0, dollar).trim();

  const p = s.indexOf('://');
  if (p === -1) return s;
  const proto = s.slice(0, p).toLowerCase();
  const rest = s.slice(p + 3);
  const slash = rest.indexOf('/');
  const qm = rest.indexOf('?');
  const hostEnd = slash === -1 ? (qm === -1 ? rest.length : qm) : qm !== -1 && qm < slash ? qm : slash;

  let host = rest.slice(0, hostEnd).toLowerCase();
  if ((proto === 'http' && host.endsWith(':80')) || (proto === 'https' && host.endsWith(':443'))) {
    host = host.slice(0, host.lastIndexOf(':'));
  }

  const tail = rest.slice(hostEnd) || '/';
  const qi = tail.indexOf('?');
  let pathname = qi === -1 ? tail : tail.slice(0, qi);
  const query = qi === -1 ? '' : tail.slice(qi + 1);
  if (pathname.length > 1 && pathname.endsWith('/') && /\.[a-z0-9]{2,5}\/$/i.test(pathname)) {
    pathname = pathname.slice(0, -1);
  }
  if (!query) return `${proto}://${host}${pathname}`;
  const kept = query.split('&').filter((x) => x && !/^utm_|^spm=/i.test(x)).sort();
  return kept.length > 0 ? `${proto}://${host}${pathname}?${kept.join('&')}` : `${proto}://${host}${pathname}`;
}

function keyFromCleaned(cleaned: string, fallback: string): string {
  const s = cleaned.toLowerCase().replace(NOISE_RE, '').trim();
  const cctv = s.match(CCTV_RE);
  if (cctv) return `cctv-${cctv[1]}`;
  return s.replace(COMPACT_RE, '') || fallback.trim().toLowerCase();
}

export function channelMergeKey(rawName: string, rules: NameCleanerRule[] = []): string {
  return keyFromCleaned(cleanWith(rawName, compileRules(rules)), rawName);
}

function routeRank(r: ChannelRoute): number {
  const h = r.health === 'healthy' ? 0 : r.health === 'unknown' ? 1000 : r.health === 'degraded' ? 2000 : 9000;
  const q = r.quality === '4K' ? 0 : r.quality === '1080P' ? 100 : r.quality === 'HD' ? 200 : r.quality === 'SD' ? 300 : 250;
  const br = r.bitrateKbps ? -Math.min(90, Math.floor(r.bitrateKbps / 200)) : 0;
  return h + q + br + Math.min(r.latencyMs ?? 500, 999) * 0.1;
}

export function mergeChannels(routes: ChannelRoute[], favoriteKeys: Set<string>, preferredRouteByKey: Record<string, string>, cleanerRules: NameCleanerRule[], maxRoutes = LIMITS.MAX_ROUTES_PER_CHANNEL): MergedChannel[] {
  const compiled = compileRules(cleanerRules);
  const nameCache = new Map<string, [string, string]>();
  const buckets = new Map<string, { cleaned: string; list: ChannelRoute[]; urls: Set<string> }>();

  for (let i = 0; i < routes.length; i++) {
    const r = routes[i];
    let pair = nameCache.get(r.name);
    if (!pair) {
      const c = cleanWith(r.name, compiled);
      pair = [c, keyFromCleaned(c, r.name)];
      nameCache.set(r.name, pair);
    }
    const [cleaned, key] = pair;
    const norm = normalizeStreamUrl(r.url);
    const b = buckets.get(key);
    if (!b) buckets.set(key, { cleaned, list: [r], urls: new Set([norm]) });
    else if (!b.urls.has(norm)) { b.urls.add(norm); b.list.push(r); }
  }

  const out: MergedChannel[] = [];
  for (const [key, { cleaned, list }] of buckets) {
    if (list.length > 1) list.sort((a, b) => routeRank(a) - routeRank(b));
    const capped = list.length > maxRoutes ? list.slice(0, maxRoutes) : list;
    const prefId = preferredRouteByKey[key];
    let primary = capped[0];
    const [qualities, logoCandidates]: [string[], string[]] = [[], []];
    for (const r of capped) {
      if (prefId && r.id === prefId) primary = r;
      if (r.quality && !qualities.includes(r.quality)) qualities.push(r.quality);
      if (r.logo && !logoCandidates.includes(r.logo)) logoCandidates.push(r.logo);
    }
    const displayName = (nameCache.get(primary.name)?.[0] ?? cleanWith(primary.name, compiled)) || cleaned;
    const grp = sanitizeGroupName(primary.group);
    out.push({
      key, displayName, primary, routes: capped, qualities, logoCandidates, group: grp,
      isFavorite: favoriteKeys.has(key), searchKey: `${displayName}\0${grp}\0${primary.tvgId ?? ''}\0${primary.name}`.toLowerCase(),
    });
  }
  return out.sort((a, b) => a.isFavorite !== b.isFavorite ? (a.isFavorite ? -1 : 1) : (a.primary.channelNumber ?? 9999) - (b.primary.channelNumber ?? 9999));
}
