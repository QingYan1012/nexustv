import type { ChannelRoute, EpgProgram } from '../types/iptv.ts';
import { channelMergeKey } from './channelMerge.ts';

export interface EpgIndex {
  byId: Map<string, EpgProgram[]>;
  size: number;
}

const EMPTY: EpgProgram[] = [];
const TWO_DIGIT = Array.from({ length: 60 }, (_, i) => (i < 10 ? `0${i}` : `${i}`));
let tzBucket = -1;
let tzOffsetMs = 0;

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
  const y = digits(raw, i, 4), mo = digits(raw, i + 4, 2), d = digits(raw, i + 6, 2);
  const h = digits(raw, i + 8, 2), mi = digits(raw, i + 10, 2), se = digits(raw, i + 12, 2);
  if (Number.isNaN(y + mo + d + h + mi + se)) return Date.now();

  let utc = Date.UTC(y, mo - 1, d, h, mi, se);
  let tz = i + 14;
  while (tz < raw.length && raw.charCodeAt(tz) <= 32) tz++;
  const sign = raw.charCodeAt(tz);
  if ((sign === 43 || sign === 45) && raw.length - tz >= 5) {
    const tzh = digits(raw, tz + 1, 2), tzm = digits(raw, tz + 3, 2);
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
  const out: EpgProgram[] = [];
  const now = Date.now();
  let cur = 0, idx = 0;
  while (true) {
    const ps = xmlText.indexOf('<programme', cur);
    if (ps === -1) break;
    const te = xmlText.indexOf('>', ps + 10);
    if (te === -1) break;
    const pc = xmlText.indexOf('</programme>', te + 1);
    if (pc === -1) break;
    cur = pc + 12;

    const openTag = xmlText.slice(ps + 10, te);
    const channelId = unescapeXml(attrOf(openTag, 'channel'));
    const sRaw = attrOf(openTag, 'start'), eRaw = attrOf(openTag, 'stop');
    if (!channelId || !sRaw || !eRaw) continue;
    const start = parseXmltvTime(sRaw), end = parseXmltvTime(eRaw);
    if (end <= start) continue;
    const body = xmlText.slice(te + 1, pc);
    out.push({
      id: `epg-${++idx}-${channelId}-${start}`,
      channelId,
      title: tagText(body, 'title') || '未知节目',
      description: tagText(body, 'desc'),
      category: tagText(body, 'category'),
      start,
      end,
      hasCatchup: end < now,
    });
  }
  return out;
}

export function buildEpgIndex(programs: EpgProgram[]): EpgIndex {
  const byId = new Map<string, EpgProgram[]>();
  const keyCache = new Map<string, [string, string]>();
  for (let i = 0; i < programs.length; i++) {
    const p = programs[i];
    let pair = keyCache.get(p.channelId);
    if (!pair) {
      const pid = p.channelId.toLowerCase();
      pair = [pid, channelMergeKey(pid)];
      keyCache.set(p.channelId, pair);
    }
    const [pid, mk] = pair;
    const a1 = byId.get(pid);
    if (a1) a1.push(p);
    else byId.set(pid, [p]);
    if (mk && mk !== pid) {
      const a2 = byId.get(mk);
      if (a2) a2.push(p);
      else byId.set(mk, [p]);
    }
  }
  for (const arr of byId.values()) if (arr.length > 1) arr.sort((a, b) => a.start - b.start);
  return { byId, size: programs.length };
}

export function lookupChannelPrograms(index: EpgIndex, ch: Pick<ChannelRoute, 'tvgId' | 'name'>): EpgProgram[] {
  if (index.size === 0) return EMPTY;
  if (ch.tvgId) {
    const id = ch.tvgId.toLowerCase();
    const hit = index.byId.get(id) ?? index.byId.get(channelMergeKey(id));
    if (hit?.length) return hit;
  }
  return index.byId.get(channelMergeKey(ch.name)) ?? EMPTY;
}

export function findActiveProgram(index: EpgIndex, ch: Pick<ChannelRoute, 'tvgId' | 'name'>, now = Date.now()): EpgProgram | undefined {
  const arr = lookupChannelPrograms(index, ch);
  let lo = 0, hi = arr.length - 1, cand = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >>> 1;
    if (arr[mid].start <= now) { cand = mid; lo = mid + 1; } else hi = mid - 1;
  }
  return cand !== -1 && arr[cand].end > now ? arr[cand] : undefined;
}

export function formatTimeHM(epochMs: number): string {
  const b = Math.floor(epochMs / 3600_000);
  if (b !== tzBucket) { tzBucket = b; tzOffsetMs = new Date(epochMs).getTimezoneOffset() * 60_000; }
  const mins = ((Math.floor((epochMs - tzOffsetMs) / 60_000) % 1440) + 1440) % 1440;
  return `${TWO_DIGIT[Math.floor(mins / 60)]}:${TWO_DIGIT[mins % 60]}`;
}

export function buildCatchupUrl(route: ChannelRoute, program: EpgProgram): string {
  const s = Math.floor(program.start / 1000), e = Math.floor(program.end / 1000);
  const dur = Math.max(60, e - s), nowSec = Math.floor(Date.now() / 1000);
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
  if (route.catchup === 'shift') return `${route.url}${sep}utc=${s}&lutc=${nowSec}`;
  return `${route.url}${sep}playseek=${s}-${e}`;
}
