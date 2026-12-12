import type { EpgProgram } from '../types/iptv.ts';
import { buildPlayableUrl, getGatewayInfoUnified } from '../utils/tauriBridge.ts';

export type OfficialQuality = 'fhd' | 'hd' | 'sd';
export interface OfficialLiveChannel { label: string; pid: string; category: '央视' | 'CGTN' | '卫视' | '其他'; }

const RAW_OFFICIAL: Record<OfficialLiveChannel['category'], string> = {
  央视: 'CCTV-1 综合:600001859|CCTV-2 财经:600001800|CCTV-3 综艺:600001801|CCTV-4 中文国际（亚洲）:600001814|CCTV-5 体育:600001818|CCTV-5+ 体育赛事:600001817|CCTV-6 电影:600108442|CCTV-7 国防军事:600004092|CCTV-8 电视剧:600001803|CCTV-9 纪录:600004078|CCTV-10 科教:600001805|CCTV-11 戏曲:600001806|CCTV-12 社会与法:600001807|CCTV-13 新闻:600001811|CCTV-14 少儿:600001809|CCTV-15 音乐:600001815|CCTV-16 奥林匹克:600098637|CCTV-17 农业农村:600001810|CCTV-4K 超高清:600002264|CCTV-8K 超高清:600156816',
  CGTN: 'CGTN:600014550|CGTN 法语频道:600084704|CGTN 俄语频道:600084758|CGTN 阿拉伯语频道:600084782|CGTN 西班牙语频道:600084744|CGTN 外语纪录频道:600084781',
  卫视: '北京卫视:600002309|江苏卫视:600002521|东方卫视:600002483|浙江卫视:600002520|湖南卫视:600002475|湖北卫视:600002508|广东卫视:600002485|广西卫视:600002509|黑龙江卫视:600002498|海南卫视:600002506|重庆卫视:600002531|深圳卫视:600002481|四川卫视:600002516|河南卫视:600002525|福建东南卫视:600002484|贵州卫视:600002490|江西卫视:600002503|辽宁卫视:600002505|安徽卫视:600002532|河北卫视:600002493|山东卫视:600002513|天津卫视:600152137|吉林卫视:600190405|陕西卫视:600190400|甘肃卫视:600190408|宁夏卫视:600190737|内蒙古卫视:600190401|云南卫视:600190402|山西卫视:600190407|青海卫视:600190406|西藏卫视:600190403|新疆卫视:600152138',
  其他: '中国教育电视台1频道:600171827',
};

export const OFFICIAL_LIVE_CATALOG: OfficialLiveChannel[] = (Object.entries(RAW_OFFICIAL) as Array<[OfficialLiveChannel['category'], string]>)
  .flatMap(([category, row]) => row.split('|').map((item) => { const [label, pid] = item.split(':'); return { label, pid, category }; }));

const normOfficialKey = (s: string): string => s.toUpperCase().replace(/\s+/g, '').replace(/^CCTV-(\d+\+?|[48]K).*$/, 'CCTV$1').replace(/^CCTV(\d+\+?|[48]K).*$/, 'CCTV$1').replace(/卫视.*$/, '卫视').replace(/^东南卫视$/, '福建东南卫视');
const OFFICIAL_BY_KEY = new Map(OFFICIAL_LIVE_CATALOG.map((c) => [normOfficialKey(c.label), c]));
export const findOfficialChannel = (name: string): OfficialLiveChannel | undefined => OFFICIAL_BY_KEY.get(normOfficialKey(name));
export const officialLiveUrl = (pid: string): string => `https://www.yangshipin.cn/tv/home?pid=${encodeURIComponent(pid)}`;
export function officialBackupUrl(ch: OfficialLiveChannel): string | undefined {
  const m = ch.label.match(/^CCTV-(\d+)(\+?)(?![0-9a-z])/i);
  return m ? `https://tv.cctv.com/live/cctv${m[1]}${m[2] ? 'plus' : ''}/` : undefined;
}
function readVarint(b: Uint8Array, p: number, end: number): [number, number] {
  let [v, mul] = [0, 1];
  while (p < end) { const x = b[p++]; v += (x & 127) * mul; if (x < 128) return [v, p]; mul *= 128; }
  return [v, end + 1];
}
export function decodeYspProtobufPrograms(b: Uint8Array, channelId: string): EpgProgram[] {
  const [out, dec]: [EpgProgram[], TextDecoder] = [[], new TextDecoder()];
  for (let p = 0; p < b.length;) {
    const [key, p1] = readVarint(b, p, b.length); p = p1;
    const [field, wire] = [Math.floor(key / 8), key & 7];
    if (wire === 0) p = readVarint(b, p, b.length)[1];
    else if (wire === 1 || wire === 5) p += wire === 1 ? 8 : 4;
    else if (wire === 2) {
      const [len, p2] = readVarint(b, p, b.length); p = p2;
      const subEnd = p + len; if (subEnd > b.length) break;
      if (field === 2) {
        let [sp, title, st, et] = [p, '', 0, 0];
        while (sp < subEnd) {
          const [sk, sp1] = readVarint(b, sp, subEnd); sp = sp1;
          const [sf, sw] = [Math.floor(sk / 8), sk & 7];
          if (sw === 0) { const [sv, sp2] = readVarint(b, sp, subEnd); sp = sp2; if (sf === 3) st = sv; else if (sf === 4) et = sv; }
          else if (sw === 2) { const [sl, sp2] = readVarint(b, sp, subEnd); sp = sp2; if (sp + sl <= subEnd && sf === 2) title = dec.decode(b.subarray(sp, sp + sl)).trim(); sp += sl; }
          else if (sw === 1 || sw === 5) sp += sw === 1 ? 8 : 4; else break;
        }
        if (title && st > 0 && et > st) out.push({ id: `ysp-${channelId}-${st}`, channelId, title, start: st * 1000, end: et * 1000 });
      }
      p = subEnd;
    } else break;
  }
  return out;
}
export async function fetchOfficialBatchEpg(list: OfficialLiveChannel[] = OFFICIAL_LIVE_CATALOG): Promise<EpgProgram[]> {
  const [gw, cst, out] = [await getGatewayInfoUnified(), new Date(Date.now() + 8 * 3600_000), [] as EpgProgram[]];
  const ymd = `${cst.getUTCFullYear()}${String(cst.getUTCMonth() + 1).padStart(2, '0')}${String(cst.getUTCDate()).padStart(2, '0')}`;
  let cur = 0;
  await Promise.all(Array.from({ length: Math.min(6, list.length) }, async () => {
    while (cur < list.length) {
      const ch = list[cur++];
      const api = `https://capi.yangshipin.cn/api/yspepg/program/${ch.pid}/${ymd}`;
      const url = buildPlayableUrl(api, undefined, 'https://www.yangshipin.cn/', undefined, gw?.base_url);
      if (url !== api) { try { const r = await fetch(url, { signal: AbortSignal.timeout(4000) }); if (r.ok) out.push(...decodeYspProtobufPrograms(new Uint8Array(await r.arrayBuffer()), ch.label.split(' ')[0])); } catch { /* ignore */ } }
    }
  }));
  return out;
}
