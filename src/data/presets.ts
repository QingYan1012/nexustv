export interface StreamTvPreset { id: string; label: string; url: string; epgUrl: string; tag: string; slug?: string; streams?: number; }
export interface EpgPreset { label: string; url: string; tag?: string; programmes?: number; }
export interface IndexPreset { label: string; url: string; kind: 'm3u' | 'html'; }

const GCORE = 'https://gcore.jsdelivr.net/gh/QingYan1012/streamtv-sources@main';
const RAW = 'https://raw.githubusercontent.com/QingYan1012/streamtv-sources/main';
export const STREAMTV_REPO_EPG = `${GCORE}/epg.xml.gz`;
export const STREAMTV_DEFAULT_EPG = `${STREAMTV_REPO_EPG},https://epg.pw/xmltv/epg_CN.xml.gz,http://epg.51zmt.top:8000/e.xml.gz,https://raw.githubusercontent.com/fanmingming/live/main/e.xml`;
export const STREAMTV_STATUS_URL = `${GCORE}/status.json`;
export const STREAMTV_EPG_UPSTREAM_URL = `${GCORE}/epg_upstream.txt`;

export const EPG_PRESETS: EpgPreset[] = [
  ['仓库全网聚合总表', STREAMTV_REPO_EPG, '推荐'], ['epg.pw 中国大陆', 'https://epg.pw/xmltv/epg_CN.xml.gz', 'CN'], ['fanmingming 央视卫视', 'https://raw.githubusercontent.com/fanmingming/live/main/e.xml', '央视'],
  ['51zmt 极速压缩源', 'http://epg.51zmt.top:8000/e.xml.gz', '国内'], ['51zmt 主节点 (.xml)', 'http://epg.51zmt.top:8000/e.xml', '国内'], ['112114 综合节点', 'https://epg.112114.xyz/pp.xml.gz', '综合'],
  ['erw 全量节目单', 'https://epg.erw.cc/all.xml.gz', '全量'], ['APTV 聚合节目单', 'https://raw.githubusercontent.com/Kimentanm/aptv/master/epg/epg.xml.gz', '聚合'], ['epg.pw 香港', 'https://epg.pw/xmltv/epg_HK.xml.gz', 'HK'],
  ['epg.pw 台湾', 'https://epg.pw/xmltv/epg_TW.xml.gz', 'TW'], ['epg.pw 日本', 'https://epg.pw/xmltv/epg_JP.xml.gz', 'JP'], ['epg.pw 韩国', 'https://epg.pw/xmltv/epg_KR.xml.gz', 'KR'], ['epg.pw 英语/国际', 'https://epg.pw/xmltv/epg_US.xml.gz', 'EN'],
].map(([label, url, tag]) => ({ label, url, tag }));

export const STREAMTV_SOURCE_PRESETS: StreamTvPreset[] = ([
  ['st-lite', 'cn_lite', '电视盒子秒开精选', `${GCORE}/playlists/cn_lite.m3u`, STREAMTV_DEFAULT_EPG, '秒开'], ['st-hq', 'cn_hq', '国内高码率精选', `${GCORE}/playlists/cn_hq.m3u`, STREAMTV_DEFAULT_EPG, '高码'],
  ['st-live', 'live', '正常频道总表', `${GCORE}/live.m3u`, STREAMTV_DEFAULT_EPG, '推荐'], ['st-ipv4', 'cn_ipv4', '国内纯 IPv4 源', `${GCORE}/playlists/cn_ipv4.m3u`, STREAMTV_DEFAULT_EPG, 'IPv4'],
  ['st-ipv6', 'cn_ipv6', '国内纯 IPv6 高速源', `${GCORE}/playlists/cn_ipv6.m3u`, STREAMTV_DEFAULT_EPG, 'IPv6'], ['st-cctv', 'cn_cctv', '国内央视频道', `${GCORE}/playlists/cn_cctv.m3u`, STREAMTV_DEFAULT_EPG, '央视'],
  ['st-zh', 'zh', '中文频道总汇', `${GCORE}/playlists/zh.m3u`, STREAMTV_DEFAULT_EPG, '中文'], ['st-cn', 'cn', '国内汇整源', `${GCORE}/playlists/cn.m3u`, STREAMTV_DEFAULT_EPG, '国内'],
  ['st-local', 'cn_local', '国内地方电视', `${GCORE}/playlists/cn_local.m3u`, STREAMTV_DEFAULT_EPG, '地方'], ['st-third', 'cn_third', '国内三方源', `${GCORE}/playlists/cn_third.m3u`, STREAMTV_DEFAULT_EPG, '三方'],
  ['st-en', 'en', '英语频道', `${RAW}/playlists/en.m3u`, 'https://epg.pw/xmltv/epg_US.xml.gz', 'EN'], ['st-ja', 'ja', '日语频道', `${RAW}/playlists/ja.m3u`, 'https://epg.pw/xmltv/epg_JP.xml.gz', 'JA'],
  ['st-ko', 'ko', '韩语频道', `${RAW}/playlists/ko.m3u`, 'https://epg.pw/xmltv/epg_KR.xml.gz', 'KO'], ['st-multi', 'multi', '多语种国际频道', `${GCORE}/playlists/multi.m3u`, STREAMTV_DEFAULT_EPG, '国际'],
] as const).map(([id, slug, label, url, epgUrl, tag]) => ({ id, slug, label, url, epgUrl, tag }));

export function mergeRepoStatusIntoPresets(raw: unknown, epgUpstreamText?: string): { presets: StreamTvPreset[]; epgPresets: EpgPreset[]; updatedAt?: string } {
  const baseEpg = EPG_PRESETS.map((e) => ({ ...e }));
  if (!raw || typeof raw !== 'object') return { presets: STREAMTV_SOURCE_PRESETS, epgPresets: baseEpg };
  const data = raw as { updated_at?: string; published_streams?: number; epg?: { subscription_url?: string; programmes?: number; sources?: Array<{ url?: string; programmes?: number }> }; categories?: Record<string, { streams?: number; subscription_url?: string }> };
  const cats = data.categories ?? {};
  const knownSlugs = new Set<string>();
  const presets = STREAMTV_SOURCE_PRESETS.map((p) => {
    if (p.slug) knownSlugs.add(p.slug);
    if (p.slug === 'live') return { ...p, streams: data.published_streams ?? p.streams };
    const hit = p.slug ? cats[p.slug] : undefined;
    return hit ? { ...p, url: hit.subscription_url || p.url, streams: hit.streams } : p;
  });
  for (const [slug, info] of Object.entries(cats)) {
    if (!knownSlugs.has(slug) && info?.subscription_url) presets.push({ id: `st-dyn-${slug}`, slug, label: `仓库新源 (${slug})`, url: info.subscription_url, epgUrl: STREAMTV_DEFAULT_EPG, tag: '新源', streams: info.streams });
  }
  const seenEpg = new Set(baseEpg.map((e) => e.url));
  if (data.epg?.programmes) baseEpg[0] = { ...baseEpg[0], url: data.epg.subscription_url || baseEpg[0].url, programmes: data.epg.programmes };
  const hostLabel = (u: string) => { try { const p = new URL(u); return `${p.hostname}${p.pathname.split('/').pop() ? `/${p.pathname.split('/').pop()}` : ''}`; } catch { return u.slice(0, 32); } };
  for (const s of data.epg?.sources ?? []) {
    if (!s?.url) continue;
    const ex = baseEpg.find((e) => e.url === s.url);
    if (ex) ex.programmes = s.programmes ?? ex.programmes;
    else if (!seenEpg.has(s.url)) { seenEpg.add(s.url); baseEpg.push({ label: hostLabel(s.url), url: s.url, tag: '全网源', programmes: s.programmes }); }
  }
  for (const ln of (epgUpstreamText || '').split(/\r?\n/)) {
    const u = ln.trim();
    if (u && !u.startsWith('#') && /^https?:\/\//i.test(u) && !seenEpg.has(u)) { seenEpg.add(u); baseEpg.push({ label: hostLabel(u), url: u, tag: '收录源' }); }
  }
  return { presets, epgPresets: baseEpg, updatedAt: data.updated_at };
}

export const PUBLIC_INDEX_PRESETS: IndexPreset[] = [
  { label: 'streamtv-sources · 高码精选', url: `${GCORE}/playlists/cn_hq.m3u`, kind: 'm3u' },
  { label: 'streamtv-sources · 正常总表', url: `${GCORE}/live.m3u`, kind: 'm3u' },
  { label: 'IPTV 频道网 · IPv4 源', url: 'https://live.hacks.tools/tv/ipv4.m3u', kind: 'm3u' },
  ...(['中国大陆:countries/cn', '香港:countries/hk', '台湾:countries/tw', '澳门:countries/mo', '新加坡:countries/sg', '日本:countries/jp', '韩国:countries/kr', '亚洲区:regions/asia', '中文频道:languages/zho']
    .map((s): IndexPreset => ({ label: `iptv-org · ${s.split(':')[0]}`, url: `https://iptv-org.github.io/iptv/${s.split(':')[1]}.m3u`, kind: 'm3u' }))),
  { label: '51zmt 网页索引 (自动抓链)', url: 'https://epg.51zmt.top:8001/', kind: 'html' },
  { label: 'LQTV 网页索引 (自动抓链)', url: 'https://lqtv.github.io/', kind: 'html' },
];

export const DEFAULT_INDEX_PAGES_TEXT = [
  '# 开放直播源与网页索引列表（每行一个 URL，自动提取并经 2-hop 测活入库）',
  `${GCORE}/playlists/cn_hq.m3u`, 'https://iptv-org.github.io/iptv/regions/asia.m3u', 'https://iptv-org.github.io/iptv/countries/hk.m3u',
  'https://iptv-org.github.io/iptv/countries/tw.m3u', 'https://epg.51zmt.top:8001/', 'https://lqtv.github.io/', 'https://live.hacks.tools/tv/ipv4.m3u',
].join('\n');
