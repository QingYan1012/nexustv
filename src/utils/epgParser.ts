import { createStringInterner } from '../contracts.ts';
import type { ChannelRoute, EpgProgram } from '../types/iptv.ts';
import { channelMergeKey } from './channelMerge.ts';

export interface EpgIndex {
  startSec: Int32Array; durSec: Uint32Array; titleId: Uint32Array;
  descId: Uint32Array; catId: Uint16Array; chId: Uint16Array;
  spanBounds: Uint32Array; dict: string[]; spans: Map<string, number>;
  activeStart: Int32Array; activeEnd: Int32Array;
  activeObjs: Array<EpgProgram | undefined>; size: number;
}

const EMPTY: EpgProgram[] = [];
const HM_TABLE = Array.from({ length: 1440 }, (_, m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
let [tzBucket, tzOffsetMs, lastHmEpoch, lastHmVal, lastNowMs, lastNowSec] = [-1, 0, -1, '00:00', -1, 0];
let [cachedIdx, routeGrpCache]: [EpgIndex | null, WeakMap<object, number>] = [null, new WeakMap()];

function unescapeXml(s: string): string {
  return s.indexOf('&') === -1
    ? s
    : s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, d) => String.fromCharCode(Number(d)));
}

function digits(s: string, off: number, len: number): number {
  let v = 0;
  for (let i = 0; i < len; i++) {
    const c = s.charCodeAt(off + i) - 48;
    if (c < 0 || c > 9) return NaN;
    v = v * 10 + c;
  }
  return v;
}

export function parseXmltvTime(raw: string): number {
  let i = 0;
  while (i < raw.length && raw.charCodeAt(i) <= 32) i++;
  if (raw.length - i < 14) return Date.now();
  const [y, mo, d, h, mi, se] = [digits(raw, i, 4), digits(raw, i + 4, 2), digits(raw, i + 6, 2), digits(raw, i + 8, 2), digits(raw, i + 10, 2), digits(raw, i + 12, 2)];
  if (Number.isNaN(y + mo + d + h + mi + se)) return Date.now();
  let utc = Date.UTC(y, mo - 1, d, h, mi, se);
  let tz = i + 14;
  while (tz < raw.length && raw.charCodeAt(tz) <= 32) tz++;
  const sign = raw.charCodeAt(tz);
  if ((sign === 43 || sign === 45) && raw.length - tz >= 5) {
    const [tzh, tzm] = [digits(raw, tz + 1, 2), digits(raw, tz + 3, 2)];
    if (!Number.isNaN(tzh + tzm)) utc += (sign === 43 ? -1 : 1) * (tzh * 60 + tzm) * 60_000;
  } else {
    utc = new Date(y, mo - 1, d, h, mi, se).getTime();
  }
  return utc;
}

function attrOf(tag: string, name: string): string {
  const idx = tag.indexOf(name);
  if (idx === -1) return '';
  let q = idx + name.length;
  while (q < tag.length && (tag.charCodeAt(q) <= 32 || tag.charCodeAt(q) === 61)) q++;
  const qc = tag.charCodeAt(q);
  if (qc !== 34 && qc !== 39) return '';
  const end = tag.indexOf(qc === 34 ? '"' : "'", q + 1);
  return end === -1 ? '' : tag.slice(q + 1, end);
}

function tagText(body: string, tag: string): string | undefined {
  const open = body.indexOf(`<${tag}`);
  if (open === -1) return undefined;
  const gt = body.indexOf('>', open + tag.length + 1);
  if (gt === -1 || body.charCodeAt(gt - 1) === 47) return undefined;
  const close = body.indexOf(`</${tag}>`, gt + 1);
  if (close === -1) return undefined;
  let s = body.slice(gt + 1, close).trim();
  if (s.startsWith('<![CDATA[') && s.endsWith(']]>')) s = s.slice(9, -3).trim();
  return s ? unescapeXml(s) : undefined;
}

export function parseXmltv(xmlText: string): EpgProgram[] {
  const intern = createStringInterner(32_768);
  const chMap = new Map<string, string>();
  let cPos = 0;
  while (true) {
    const cs = xmlText.indexOf('<channel', cPos);
    if (cs === -1) break;
    const ce = xmlText.indexOf('>', cs + 8);
    const cc = ce === -1 ? -1 : xmlText.indexOf('</channel>', ce + 1);
    if (cc === -1) break;
    cPos = cc + 10;
    const cid = unescapeXml(attrOf(xmlText.slice(cs + 8, ce), 'id'));
    const dn = cid ? tagText(xmlText.slice(ce + 1, cc), 'display-name') : undefined;
    if (cid && dn) chMap.set(cid, dn);
  }
  const out: EpgProgram[] = [];
  const now = Date.now();
  let [cur, idx] = [0, 0];
  while (true) {
    const ps = xmlText.indexOf('<programme', cur);
    if (ps === -1) break;
    const te = xmlText.indexOf('>', ps + 10);
    if (te === -1) break;
    const pc = xmlText.indexOf('</programme>', te + 1);
    if (pc === -1) break;
    cur = pc + 12;
    const openTag = xmlText.slice(ps + 10, te);
    const rawCid = unescapeXml(attrOf(openTag, 'channel'));
    const channelId = intern(chMap.get(rawCid) || rawCid);
    const [sRaw, eRaw] = [attrOf(openTag, 'start'), attrOf(openTag, 'stop')];
    if (!channelId || !sRaw || !eRaw) continue;
    const [start, end] = [parseXmltvTime(sRaw), parseXmltvTime(eRaw)];
    if (end <= start) continue;
    const body = xmlText.slice(te + 1, pc);
    const [desc, cat] = [tagText(body, 'desc'), tagText(body, 'category')];
    out.push({
      id: `${++idx}`, channelId, title: intern(tagText(body, 'title') || '未知节目'),
      description: desc ? intern(desc) : undefined, category: cat ? intern(cat) : undefined,
      start, end, hasCatchup: end < now,
    });
  }
  return out;
}

export function mergeEpgPrograms(lists: EpgProgram[][]): EpgProgram[] {
  if (lists.length === 0) return [];
  if (lists.length === 1) return lists[0];
  const map = new Map<string, EpgProgram>();
  for (const list of lists) {
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      const key = `${channelMergeKey(p.channelId) || p.channelId.toLowerCase()}:${Math.floor(p.start / 60_000)}`;
      const prev = map.get(key);
      if (!prev || (!prev.description && p.description)) map.set(key, p);
    }
  }
  return Array.from(map.values());
}

export function buildEpgIndex(programs: EpgProgram[]): EpgIndex {
  const dict: string[] = [''];
  const dictMap = new Map<string, number>([['', 0]]);
  const idOf = (s?: string): number => {
    if (!s) return 0;
    const hit = dictMap.get(s);
    if (hit !== undefined) return hit;
    const id = dict.length;
    dict.push(s);
    dictMap.set(s, id);
    return id;
  };

  const groups = new Map<string, { raw: string; indices: number[] }>();
  const aliases = new Map<string, string>();
  for (let i = 0; i < programs.length; i++) {
    const raw = programs[i].channelId;
    const low = raw.toLowerCase();
    let g = groups.get(low);
    if (!g) {
      g = { raw, indices: [] };
      groups.set(low, g);
      const mk = channelMergeKey(low);
      if (mk && mk !== low && !aliases.has(mk)) aliases.set(mk, low);
    }
    g.indices.push(i);
  }

  const [n, gCount] = [programs.length, groups.size];
  const startSec = new Int32Array(n);
  const durSec = new Uint32Array(n);
  const titleId = new Uint32Array(n);
  const descId = new Uint32Array(n);
  const catId = new Uint16Array(n);
  const chId = new Uint16Array(n);
  const spanBounds = new Uint32Array(gCount * 2);
  const spans = new Map<string, number>();

  let [pos, gIdx] = [0, 0];
  for (const [low, { raw, indices }] of groups) {
    if (indices.length > 1) indices.sort((a, b) => programs[a].start - programs[b].start);
    const startRow = pos;
    for (let k = 0; k < indices.length; k++) {
      const p = programs[indices[k]];
      const sSec = Math.floor(p.start / 1000);
      startSec[pos] = sSec;
      durSec[pos] = Math.max(1, Math.floor(p.end / 1000) - sSec);
      titleId[pos] = idOf(p.title);
      descId[pos] = idOf(p.description);
      catId[pos] = Math.min(65535, idOf(p.category));
      chId[pos] = Math.min(65535, idOf(p.channelId));
      pos++;
    }
    spanBounds[gIdx * 2] = startRow;
    spanBounds[gIdx * 2 + 1] = pos;
    spans.set(low, gIdx);
    if (raw !== low) spans.set(raw, gIdx);
    gIdx++;
  }
  for (const [alias, low] of aliases) {
    const g = spans.get(low);
    if (g !== undefined && !spans.has(alias)) spans.set(alias, g);
  }
  return {
    startSec, durSec, titleId, descId, catId, chId, spanBounds, dict, spans,
    activeStart: new Int32Array(gCount), activeEnd: new Int32Array(gCount),
    activeObjs: new Array<EpgProgram | undefined>(gCount), size: n,
  };
}

function resolveGroup(index: EpgIndex, ch: Pick<ChannelRoute, 'tvgId' | 'name'>): number {
  if (index.size === 0) return -1;
  if (index !== cachedIdx) { cachedIdx = index; routeGrpCache = new WeakMap(); }
  const hit = routeGrpCache.get(ch);
  if (hit !== undefined) return hit;
  let g = -1;
  if (ch.tvgId) g = index.spans.get(ch.tvgId) ?? index.spans.get(ch.tvgId.toLowerCase()) ?? index.spans.get(channelMergeKey(ch.tvgId.toLowerCase())) ?? -1;
  if (g < 0) g = index.spans.get(channelMergeKey(ch.name)) ?? -1;
  routeGrpCache.set(ch, g);
  return g;
}

function buildRowObj(index: EpgIndex, row: number, nowMs: number): EpgProgram {
  const start = index.startSec[row] * 1000;
  const end = start + index.durSec[row] * 1000;
  return {
    id: `${row}`, channelId: index.dict[index.chId[row]], title: index.dict[index.titleId[row]],
    description: index.dict[index.descId[row]] || undefined, category: index.dict[index.catId[row]] || undefined,
    start, end, hasCatchup: end < nowMs,
  };
}

export function lookupChannelPrograms(index: EpgIndex, ch: Pick<ChannelRoute, 'tvgId' | 'name'>): EpgProgram[] {
  const g = resolveGroup(index, ch);
  if (g < 0) return EMPTY;
  const [s, e, now] = [index.spanBounds[g * 2], index.spanBounds[g * 2 + 1], Date.now()];
  const out = new Array<EpgProgram>(e - s);
  for (let r = s; r < e; r++) out[r - s] = buildRowObj(index, r, now);
  return out;
}

export function findActiveProgram(index: EpgIndex, ch: Pick<ChannelRoute, 'tvgId' | 'name'>, now = Date.now()): EpgProgram | undefined {
  const g = resolveGroup(index, ch);
  if (g < 0) return undefined;
  if (now !== lastNowMs) { lastNowMs = now; lastNowSec = Math.floor(now / 1000); }
  if (lastNowSec >= index.activeStart[g] && lastNowSec < index.activeEnd[g]) return index.activeObjs[g];
  let [lo, hi, cand] = [index.spanBounds[g * 2], index.spanBounds[g * 2 + 1] - 1, -1];
  while (lo <= hi) {
    const mid = (lo + hi) >>> 1;
    if (index.startSec[mid] <= lastNowSec) { cand = mid; lo = mid + 1; } else hi = mid - 1;
  }
  if (cand === -1 || index.startSec[cand] + index.durSec[cand] <= lastNowSec) return undefined;
  const prog = buildRowObj(index, cand, now);
  index.activeStart[g] = index.startSec[cand];
  index.activeEnd[g] = index.startSec[cand] + index.durSec[cand];
  index.activeObjs[g] = prog;
  return prog;
}

export function formatTimeHM(epochMs: number): string {
  if (epochMs === lastHmEpoch) return lastHmVal;
  const b = Math.floor(epochMs / 3600_000);
  if (b !== tzBucket) { tzBucket = b; tzOffsetMs = new Date(epochMs).getTimezoneOffset() * 60_000; }
  const mins = ((Math.floor((epochMs - tzOffsetMs) / 60_000) % 1440) + 1440) % 1440;
  lastHmEpoch = epochMs;
  lastHmVal = HM_TABLE[mins];
  return lastHmVal;
}

export function buildCatchupUrl(route: ChannelRoute, program: EpgProgram): string {
  const [s, e] = [Math.floor(program.start / 1000), Math.floor(program.end / 1000)];
  const [dur, nowSec] = [Math.max(60, e - s), Math.floor(Date.now() / 1000)];
  if (route.catchupSource) {
    const tpl = route.catchupSource
      .replace(/\{utc\}|\$\{timestamp\}|\{start\}/gi, String(s))
      .replace(/\{utcend\}|\$\{end\}|\{end\}/gi, String(e))
      .replace(/\{lutc\}/gi, String(nowSec))
      .replace(/\{duration\}/gi, String(dur));
    return /^https?:\/\//i.test(tpl) ? tpl : `${route.url}${tpl}`;
  }
  const sep = route.url.includes('?') ? '&' : '?';
  if (route.catchup === 'flussonic') return route.url.replace(/\/index\.m3u8/i, `/index-${s}-${dur}.m3u8`);
  return route.catchup === 'shift' ? `${route.url}${sep}utc=${s}&lutc=${nowSec}` : `${route.url}${sep}playseek=${s}-${e}`;
}
