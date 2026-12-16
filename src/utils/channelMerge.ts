import { LIMITS } from '../contracts.ts';
import type { ChannelRoute, MergedChannel, NameCleanerRule } from '../types/iptv.ts';
interface CompiledRule { re?: RegExp; lit?: string; rep: string; }
const NOISE_RE = /(\[[^\]]*\]|\([^)]*\)|【[^】]*】|\b(?:4k|8k|uhd|fhd|hd|sd|1080p|720p|50fps|60fps|hevc|h265|ipv6|ipv4)\b|高清|超清|标清|蓝光|备用\d*|线路\d*|频道|综合)/gi;
const CCTV_RE = /^cctv[\s\-_]*0*(\d+\+?)/;
const COMPACT_RE = /[\s\-_|·•:：]+/g;
const AD_NAME_RE = /广告|电视购物|购物频道|商城|带货|卖货|购买入口|淘宝|拼多多|京东购物|快乐购|好易购|好享购|家有购|东方购|央广购|风尚购|优购物?|聚鲨|三佳购|星空购|宜家购|环球奇观|免费订阅|请勿贩卖|严禁贩卖|倒卖|更新日期|更新时间|到期时间|防失联|防迷路|永久地址|最新地址|备用网址|微信号|微信群|公众号|qq群|加群|电报群|tg群|telegram|联系客服|扫码|刷单|兼职|博彩|棋牌|新葡京|威尼斯人|太阳城|六合彩|试看频道|测试频道|宣传片|温馨提示|频道公告|维护通知/i;
const AD_URL_RE = /\/(?:ad|ads|guanggao|placard|testcard|offline|expired|promo|banner)(?:[._/-]|$)/i;
const AUDIO_NAME_RE = /伴音|半音|广播(?!电视)|电台|纯音频|音频版|(?<!美国)(?<!德国)(?<!俄罗斯)之声|(?:^|[^a-z0-9])(?:fm|am)\s*\d{2,4}(?:\.\d)?(?:[^a-z0-9]|$)/i;
const AUDIO_URL_RE = /\/audio\/|satellitepull\.cnr\.cn|ngcdn\d*\.cnr\.cn|sk\.cri\.cn|qingting\.fm|xmcdn\.com|ajmide\.com|lizhi\.fm|radiolive|audiolive|sdradio|taiwan-radio\.tw|uforadio\.com|anison\.fm|\/fm\d{2,4}[._/]/i;
const LOGO_CDN = 'https://gcore.jsdelivr.net/gh/fanmingming/live@main/tv';
export const isAdChannel = (name: string, group = '', url = ''): boolean => AD_NAME_RE.test(name) || AD_NAME_RE.test(group) || AD_URL_RE.test(url);
export const isAudioCompanion = (name: string, group = '', url = ''): boolean => AUDIO_NAME_RE.test(name) || AUDIO_NAME_RE.test(group) || AUDIO_URL_RE.test(url);
export const isMergedAudioChannel = (m: Pick<MergedChannel, 'displayName' | 'group' | 'routes'>): boolean => AUDIO_NAME_RE.test(m.displayName) || AUDIO_NAME_RE.test(m.group) || (m.routes.length > 0 && m.routes.every((r) => isAudioCompanion(r.name, r.group, r.url)));
export function rewriteLogoMirror(raw: string): string {
  const u = raw.trim();
  if (!u || (!/^https?:\/\//i.test(u) && !u.startsWith('data:')) || /imgur\.com|gitee\.com/i.test(u)) return '';
  return u.replace(/^https?:\/\/(?:cdn|fastly)\.jsdelivr\.net\/gh\//i, 'https://gcore.jsdelivr.net/gh/').replace(/^https?:\/\/raw\.githubusercontent\.com\/([^/]+)\/([^/]+)\/(?:refs\/heads\/)?([^/]+)\/(.+)$/i, 'https://gcore.jsdelivr.net/gh/$1/$2@$3/$4').replace(/^https?:\/\/(?:live\.fanmingming\.(?:com|cn)\/tv|epg\.112114\.xyz\/logo)\/(.+)$/i, `${LOGO_CDN}/$1`);
}
export function resolveChannelLogos(name: string, logos?: readonly string[]): string[] {
  const [raw, gcoreFirst, extLater, add] = [name.trim(), [] as string[], [] as string[], (arr: string[], u: string) => { if (u && !arr.includes(u)) arr.push(u); }];
  for (const l of logos ?? []) { const rw = rewriteLogoMirror(l); if (rw) add(rw.includes('gcore.jsdelivr.net') || rw.startsWith('data:') ? gcoreFirst : extLater, rw); }
  const cctvM = !/^cc[\s\-_]+tv\b/i.test(raw) ? raw.match(/^cctv[\s\-_]*0*(\d+\+?|[48]k)(?![0-9a-z])/i) : null;
  if (cctvM) add(gcoreFirst, `${LOGO_CDN}/CCTV${cctvM[1].toUpperCase()}.png`);
  else if (/^cgtn/i.test(raw)) {
    const sub = /纪录|doc/i.test(raw) ? 'CGTN纪录' : /法语|fran/i.test(raw) ? 'CGTN法语' : /俄语|rus/i.test(raw) ? 'CGTN俄语' : /阿语|阿拉伯|arab/i.test(raw) ? 'CGTN阿语' : /西语|西班牙|esp|span/i.test(raw) ? 'CGTN西语' : '';
    if (sub) add(gcoreFirst, `${LOGO_CDN}/${encodeURIComponent(sub)}.png`);
    add(gcoreFirst, `${LOGO_CDN}/CGTN.png`);
  } else { const cetvM = raw.match(/^(?:中国教育(?:电视台)?|cetv)[\s\-_]*([1-4])/i); if (cetvM) add(gcoreFirst, `${LOGO_CDN}/CETV${cetvM[1]}.png`); }
  const satM = raw.replace('福建东南卫视', '东南卫视').match(/([\u4e00-\u9fa5]{2,5}卫视)/);
  if (satM) add(gcoreFirst, `${LOGO_CDN}/${encodeURIComponent(satM[1])}.png`);
  if (/凤凰.*(?:中文|资讯|香港)/.test(raw)) add(gcoreFirst, `${LOGO_CDN}/${encodeURIComponent(`凤凰${raw.includes('资讯') ? '资讯' : raw.includes('香港') ? '香港' : '中文'}`)}.png`);
  const base = raw.replace(NOISE_RE, '').replace(/伴音|半音/g, '').replace(COMPACT_RE, '').trim();
  const out = [...gcoreFirst, ...extLater];
  if (base.length >= 2 && base.length <= 10 && /[\u4e00-\u9fa5a-z0-9]/i.test(base)) add(out, `${LOGO_CDN}/${encodeURIComponent(base)}.png`);
  if (base.includes('翡翠台') && base !== '翡翠台') add(out, `${LOGO_CDN}/${encodeURIComponent('翡翠台')}.png`);
  return out;
}
export type LogoInkTone = 'light' | 'dark' | 'color' | 'solid' | 'unknown';
export const inferInitialLogoInk = (url: string): LogoInkTone => /fanmingming\/live[@/]main\/tv\//i.test(url) ? 'light' : 'unknown';
export function classifyLogoPixels(rgba: Uint8ClampedArray, w: number, h: number): LogoInkTone {
  const cAlpha = [0, (w - 1) * 4, (h - 1) * w * 4, (h * w - 1) * 4].map((i) => rgba[i + 3] ?? 0);
  if (cAlpha.every((a) => a > 235)) return 'solid';
  let [opaque, whites, blacks] = [0, 0, 0];
  for (let i = 0; i < rgba.length; i += 4) {
    if (rgba[i + 3] <= 64) continue;
    opaque++;
    const [r, g, b] = [rgba[i], rgba[i + 1], rgba[i + 2]];
    if (r > 205 && g > 205 && b > 205) whites++;
    else if (r < 58 && g < 58 && b < 58) blacks++;
  }
  if (!opaque) return 'unknown';
  if (whites > blacks * 1.35 && whites > opaque * 0.1) return 'light';
  return blacks > whites * 1.6 && blacks > opaque * 0.16 ? 'dark' : 'color';
}
export function channelBadgeMeta(name: string): { text: string; tone: string } {
  const s = name.trim();
  const cm = !/^cc[\s\-_]+tv\b/i.test(s) ? s.match(/^cctv[\s\-_]*0*(\d+\+?|[48]k)/i) : null;
  if (cm) return { text: cm[1].toUpperCase(), tone: 'from-rose-600 to-red-700' };
  if (/^cgtn/i.test(s)) return { text: 'CGTN', tone: 'from-blue-600 to-indigo-700' };
  const sm = s.replace('福建东南卫视', '东南卫视').match(/([\u4e00-\u9fa5]{2})[\u4e00-\u9fa5]*卫视/);
  if (sm) return { text: sm[1], tone: 'from-indigo-500 to-blue-600' };
  const clean = s.replace(NOISE_RE, '').replace(/^[\W_]+/, '').trim() || s;
  const [asc, palettes] = [clean.match(/^[A-Za-z0-9+]{2,4}/), ['from-cyan-600 to-blue-700', 'from-emerald-600 to-teal-700', 'from-violet-600 to-purple-700', 'from-amber-600 to-orange-700', 'from-sky-600 to-indigo-700']];
  let h = 0; for (let i = 0; i < clean.length; i++) h = (h * 31 + clean.charCodeAt(i)) | 0;
  return { text: (asc ? asc[0].toUpperCase() : clean.slice(0, 2)), tone: palettes[Math.abs(h) % palettes.length] };
}

function compileRules(rules: NameCleanerRule[]): CompiledRule[] {
  const out: CompiledRule[] = [];
  for (const r of rules) {
    if (!r.enabled || !r.pattern) continue;
    if (!r.isRegex) out.push({ lit: r.pattern, rep: r.replacement });
    else if (r.pattern.length <= LIMITS.MAX_CLEANER_REGEX_LEN) { try { out.push({ re: new RegExp(r.pattern, 'gi'), rep: r.replacement }); } catch { /* invalid regex */ } }
  }
  return out;
}

function cleanWith(name: string, compiled: CompiledRule[]): string {
  let s = name;
  for (let i = 0; i < compiled.length; i++) { const c = compiled[i]; s = c.re ? s.replace(c.re, c.rep) : s.split(c.lit!).join(c.rep); }
  return s.trim() || name.trim();
}

export function sanitizeGroupName(raw: string, fallback = '其他频道'): string {
  const t = raw.trim();
  if (!t || t.includes('://') || /^(undefined|null|general|http)$/i.test(t)) return fallback;
  return t.length > 26 ? `${t.slice(0, 24)}…` : t;
}

export const applyNameCleaner = (name: string, rules: NameCleanerRule[]): string => cleanWith(name, compileRules(rules));

export function normalizeStreamUrl(raw: string): string {
  let s = raw.trim();
  const hash = s.indexOf('#');
  if (hash !== -1) s = s.slice(0, hash);
  const dollar = s.indexOf('$');
  if (dollar > 8) s = s.slice(0, dollar).trim();
  const p = s.indexOf('://');
  if (p === -1) return s;
  const [proto, rest] = [s.slice(0, p).toLowerCase(), s.slice(p + 3)];
  const [slash, qm] = [rest.indexOf('/'), rest.indexOf('?')];
  const hostEnd = slash === -1 ? (qm === -1 ? rest.length : qm) : qm !== -1 && qm < slash ? qm : slash;
  let host = rest.slice(0, hostEnd).toLowerCase();
  if ((proto === 'http' && host.endsWith(':80')) || (proto === 'https' && host.endsWith(':443'))) host = host.slice(0, host.lastIndexOf(':'));
  const tail = rest.slice(hostEnd) || '/';
  const qi = tail.indexOf('?');
  let pathname = qi === -1 ? tail : tail.slice(0, qi);
  const query = qi === -1 ? '' : tail.slice(qi + 1);
  if (pathname.length > 1 && pathname.endsWith('/') && /\.[a-z0-9]{2,5}\/$/i.test(pathname)) pathname = pathname.slice(0, -1);
  if (!query) return `${proto}://${host}${pathname}`;
  const kept = query.split('&').filter((x) => x && !/^utm_|^spm=/i.test(x)).sort();
  return kept.length > 0 ? `${proto}://${host}${pathname}?${kept.join('&')}` : `${proto}://${host}${pathname}`;
}

function keyFromCleaned(cleaned: string, fallback: string): string {
  const s = cleaned.toLowerCase().replace(NOISE_RE, '').trim();
  const cctv = s.match(CCTV_RE);
  return cctv ? `cctv-${cctv[1]}${AUDIO_NAME_RE.test(s) ? '-伴音' : ''}` : (s.replace(COMPACT_RE, '') || fallback.trim().toLowerCase());
}

export const channelMergeKey = (rawName: string, rules: NameCleanerRule[] = []): string => keyFromCleaned(cleanWith(rawName, compileRules(rules)), rawName);

export function routeRank(r: ChannelRoute, maxLatencyMs: number = LIMITS.LATENCY_DEFAULT_MS): number {
  const [lat, aud] = [r.latencyMs, isAudioCompanion(r.name, r.group, r.url) ? 22_000 : 0];
  const overLat = lat !== undefined && maxLatencyMs > 0 && lat > maxLatencyMs;
  const tierBias = r.health === 'offline' ? 0 : r.sourceTier === 1 ? -20_000 : r.sourceTier === 3 ? 8000 : 0;
  const band = (r.health === 'offline' ? 45_000 : overLat ? 12_000 : r.health === 'healthy' || (r.health === 'degraded' && (lat ?? 0) <= 1200) ? 0 : r.health === 'degraded' ? 3000 : 6000) + aud;
  const q = r.quality === '4K' ? 0 : r.quality === '1080P' ? 180 : r.quality === 'HD' ? 420 : r.quality === 'SD' ? 680 : 520;
  const br = r.bitrateKbps ? -Math.min(150, Math.floor(r.bitrateKbps / 100)) : 0;
  return tierBias + band + q + br + Math.min(lat ?? 500, 4000) * 0.04;
}

export function mergeChannels(routes: ChannelRoute[], favoriteKeys: Set<string>, preferredRouteByKey: Record<string, string>, cleanerRules: NameCleanerRule[], maxRoutes = LIMITS.MAX_ROUTES_PER_CHANNEL, maxLatencyMs: number = LIMITS.LATENCY_DEFAULT_MS): MergedChannel[] {
  const compiled = compileRules(cleanerRules);
  const nameCache = new Map<string, [string, string]>();
  const buckets = new Map<string, { cleaned: string; list: ChannelRoute[]; urls: Set<string> }>();
  for (let i = 0; i < routes.length; i++) {
    const r = routes[i];
    let pair = nameCache.get(r.name);
    if (!pair) { const c = cleanWith(r.name, compiled); pair = [c, keyFromCleaned(c, r.name)]; nameCache.set(r.name, pair); }
    const [cleaned, key] = pair;
    const norm = normalizeStreamUrl(r.url);
    const b = buckets.get(key);
    if (!b) buckets.set(key, { cleaned, list: [r], urls: new Set([norm]) });
    else if (!b.urls.has(norm)) { b.urls.add(norm); b.list.push(r); }
  }
  const out: MergedChannel[] = [];
  for (const [key, { cleaned, list }] of buckets) {
    if (list.length > 1) list.sort((a, b) => routeRank(a, maxLatencyMs) - routeRank(b, maxLatencyMs));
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
    out.push({ key, displayName, primary, routes: capped, qualities, logoCandidates, group: grp, isFavorite: favoriteKeys.has(key), searchKey: `${displayName}\0${grp}\0${primary.tvgId ?? ''}\0${primary.name}`.toLowerCase() });
  }
  return out.sort((a, b) => {
    const [aa, ba] = [isMergedAudioChannel(a), isMergedAudioChannel(b)];
    if (aa !== ba) return aa ? 1 : -1;
    return a.isFavorite !== b.isFavorite ? (a.isFavorite ? -1 : 1) : (a.primary.channelNumber ?? 9999) - (b.primary.channelNumber ?? 9999);
  });
}
