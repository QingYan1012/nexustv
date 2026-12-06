export interface StreamTvPreset {
  id: string; label: string; url: string; epgUrl: string; tag: string;
}
export interface IndexPreset {
  label: string; url: string; kind: 'm3u' | 'html';
}

export const STREAMTV_DEFAULT_EPG = 'https://epg.51zmt.top:8000/e.xml';
const GCORE = 'https://gcore.jsdelivr.net/gh/QingYan1012/streamtv-sources@main';
const RAW = 'https://raw.githubusercontent.com/QingYan1012/streamtv-sources/main';

export const EPG_PRESETS = [
  { label: '51zmt 主节点 (国内推荐)', url: STREAMTV_DEFAULT_EPG },
  { label: '112114 备用节点', url: 'https://epg.112114.xyz/pp.xml' },
  { label: 'epg.pw 中国大陆', url: 'https://epg.pw/xmltv/epg_CN.xml' },
  { label: 'epg.pw 香港', url: 'https://epg.pw/xmltv/epg_HK.xml' },
  { label: 'epg.pw 台湾', url: 'https://epg.pw/xmltv/epg_TW.xml' },
];

export const STREAMTV_SOURCE_PRESETS: StreamTvPreset[] = (
  [
    ['st-live', '正常频道总表', `${GCORE}/live.m3u`, STREAMTV_DEFAULT_EPG, '推荐'],
    ['st-cn', '国内汇整源', `${GCORE}/playlists/cn.m3u`, STREAMTV_DEFAULT_EPG, '国内'],
    ['st-cctv', '国内央视频道', `${GCORE}/playlists/cn_cctv.m3u`, STREAMTV_DEFAULT_EPG, '央视'],
    ['st-local', '国内地方电视', `${GCORE}/playlists/cn_local.m3u`, STREAMTV_DEFAULT_EPG, '地方'],
    ['st-third', '国内三方源', `${GCORE}/playlists/cn_third.m3u`, STREAMTV_DEFAULT_EPG, '三方'],
    ['st-en', '英语频道', `${RAW}/playlists/en.m3u`, 'https://epg.pw/xmltv/epg_US.xml', 'EN'],
    ['st-ja', '日语频道', `${RAW}/playlists/ja.m3u`, 'https://epg.pw/xmltv/epg_JP.xml', 'JA'],
    ['st-ko', '韩语频道', `${RAW}/playlists/ko.m3u`, 'https://epg.pw/xmltv/epg_KR.xml', 'KO'],
  ] as const
).map(([id, label, url, epgUrl, tag]) => ({ id, label, url, epgUrl, tag }));

export const PUBLIC_INDEX_PRESETS: IndexPreset[] = [
  { label: 'streamtv-sources · 正常总表', url: `${GCORE}/live.m3u`, kind: 'm3u' },
  { label: 'IPTV 频道网 · IPv4 源', url: 'https://live.hacks.tools/tv/ipv4.m3u', kind: 'm3u' },
  ...(['中国大陆:countries/cn', '香港:countries/hk', '台湾:countries/tw', '澳门:countries/mo', '新加坡:countries/sg', '日本:countries/jp', '韩国:countries/kr', '亚洲区:regions/asia', '中文频道:languages/zho']
    .map((s): IndexPreset => {
      const [n, slug] = s.split(':');
      return { label: `iptv-org · ${n}`, url: `https://iptv-org.github.io/iptv/${slug}.m3u`, kind: 'm3u' };
    })),
  { label: '51zmt 网页索引 (自动抓链)', url: 'https://epg.51zmt.top:8001/', kind: 'html' },
  { label: 'LQTV 网页索引 (自动抓链)', url: 'https://lqtv.github.io/', kind: 'html' },
];

export const DEFAULT_INDEX_PAGES_TEXT = [
  '# 开放直播源与网页索引列表（每行一个 URL，自动提取并经 2-hop 测活入库）',
  'https://iptv-org.github.io/iptv/regions/asia.m3u',
  'https://iptv-org.github.io/iptv/countries/hk.m3u',
  'https://iptv-org.github.io/iptv/countries/tw.m3u',
  'https://iptv-org.github.io/iptv/countries/sg.m3u',
  'https://epg.51zmt.top:8001/',
  'https://lqtv.github.io/',
  'https://live.hacks.tools/tv/ipv4.m3u',
].join('\n');
