export interface StreamTvPreset {
  id: string;
  label: string;
  url: string;
  epgUrl: string;
  tag: string;
}

export const STREAMTV_DEFAULT_EPG = 'https://epg.51zmt.top:8000/e.xml';

export const EPG_PRESETS = [
  { label: '51zmt 主节点 (国内推荐)', url: 'https://epg.51zmt.top:8000/e.xml' },
  { label: '112114 备用节点', url: 'https://epg.112114.xyz/pp.xml' },
  { label: 'epg.pw 中国大陆', url: 'https://epg.pw/xmltv/epg_CN.xml' },
  { label: 'epg.pw 香港', url: 'https://epg.pw/xmltv/epg_HK.xml' },
  { label: 'epg.pw 台湾', url: 'https://epg.pw/xmltv/epg_TW.xml' },
];

export const STREAMTV_SOURCE_PRESETS: StreamTvPreset[] = [
  {
    id: 'st-live',
    label: '正常频道总表',
    url: 'https://gcore.jsdelivr.net/gh/QingYan1012/streamtv-sources@main/live.m3u',
    epgUrl: STREAMTV_DEFAULT_EPG,
    tag: '推荐',
  },
  {
    id: 'st-cn',
    label: '国内汇整源',
    url: 'https://gcore.jsdelivr.net/gh/QingYan1012/streamtv-sources@main/playlists/cn.m3u',
    epgUrl: STREAMTV_DEFAULT_EPG,
    tag: '国内',
  },
  {
    id: 'st-cctv',
    label: '国内央视频道',
    url: 'https://gcore.jsdelivr.net/gh/QingYan1012/streamtv-sources@main/playlists/cn_cctv.m3u',
    epgUrl: STREAMTV_DEFAULT_EPG,
    tag: '央视',
  },
  {
    id: 'st-local',
    label: '国内地方电视',
    url: 'https://gcore.jsdelivr.net/gh/QingYan1012/streamtv-sources@main/playlists/cn_local.m3u',
    epgUrl: STREAMTV_DEFAULT_EPG,
    tag: '地方',
  },
  {
    id: 'st-third',
    label: '国内三方源',
    url: 'https://gcore.jsdelivr.net/gh/QingYan1012/streamtv-sources@main/playlists/cn_third.m3u',
    epgUrl: STREAMTV_DEFAULT_EPG,
    tag: '三方',
  },
  {
    id: 'st-en',
    label: '英语频道',
    url: 'https://raw.githubusercontent.com/QingYan1012/streamtv-sources/main/playlists/en.m3u',
    epgUrl: 'https://epg.pw/xmltv/epg_US.xml',
    tag: 'EN',
  },
  {
    id: 'st-ja',
    label: '日语频道',
    url: 'https://raw.githubusercontent.com/QingYan1012/streamtv-sources/main/playlists/ja.m3u',
    epgUrl: 'https://epg.pw/xmltv/epg_JP.xml',
    tag: 'JA',
  },
  {
    id: 'st-ko',
    label: '韩语频道',
    url: 'https://raw.githubusercontent.com/QingYan1012/streamtv-sources/main/playlists/ko.m3u',
    epgUrl: 'https://epg.pw/xmltv/epg_KR.xml',
    tag: 'KO',
  },
];

export interface IndexPreset {
  label: string;
  url: string;
  kind: 'm3u' | 'html';
}

/**
 * 结合 streamtv-sources/index_pages.txt 与常用公开索引
 */
export const PUBLIC_INDEX_PRESETS: IndexPreset[] = [
  { label: 'streamtv-sources · 正常总表', url: 'https://gcore.jsdelivr.net/gh/QingYan1012/streamtv-sources@main/live.m3u', kind: 'm3u' },
  { label: 'IPTV 频道网 · IPv4 源', url: 'https://live.hacks.tools/tv/ipv4.m3u', kind: 'm3u' },
  { label: 'iptv-org · 中国大陆 (cn)', url: 'https://iptv-org.github.io/iptv/countries/cn.m3u', kind: 'm3u' },
  { label: 'iptv-org · 香港 (hk)', url: 'https://iptv-org.github.io/iptv/countries/hk.m3u', kind: 'm3u' },
  { label: 'iptv-org · 台湾 (tw)', url: 'https://iptv-org.github.io/iptv/countries/tw.m3u', kind: 'm3u' },
  { label: 'iptv-org · 澳门 (mo)', url: 'https://iptv-org.github.io/iptv/countries/mo.m3u', kind: 'm3u' },
  { label: 'iptv-org · 新加坡 (sg)', url: 'https://iptv-org.github.io/iptv/countries/sg.m3u', kind: 'm3u' },
  { label: 'iptv-org · 日本 (jp)', url: 'https://iptv-org.github.io/iptv/countries/jp.m3u', kind: 'm3u' },
  { label: 'iptv-org · 韩国 (kr)', url: 'https://iptv-org.github.io/iptv/countries/kr.m3u', kind: 'm3u' },
  { label: 'iptv-org · 亚洲区 (asia)', url: 'https://iptv-org.github.io/iptv/regions/asia.m3u', kind: 'm3u' },
  { label: 'iptv-org · 中文频道 (zho)', url: 'https://iptv-org.github.io/iptv/languages/zho.m3u', kind: 'm3u' },
  { label: '51zmt 网页索引 (自动抓链)', url: 'https://epg.51zmt.top:8001/', kind: 'html' },
  { label: 'LQTV 网页索引 (自动抓链)', url: 'https://lqtv.github.io/', kind: 'html' },
];

export const DEFAULT_INDEX_PAGES_TEXT = `# 非 GitHub 仓库的论坛、导航站或地区直播源索引页（每行一个 URL）
# 自动历寻会抓取这些页面中的 .m3u / .m3u8 / .txt 链接，经过 2-hop 测活后入库
https://iptv-org.github.io/iptv/regions/asia.m3u
https://iptv-org.github.io/iptv/countries/hk.m3u
https://iptv-org.github.io/iptv/countries/tw.m3u
https://iptv-org.github.io/iptv/countries/mo.m3u
https://iptv-org.github.io/iptv/countries/sg.m3u
https://iptv-org.github.io/iptv/countries/jp.m3u
https://iptv-org.github.io/iptv/countries/kr.m3u
https://epg.51zmt.top:8001/
https://lqtv.github.io/
https://live.hacks.tools/tv/ipv4.m3u`;
