import { STREAMTV_DEFAULT_EPG } from './presets';
import type { ChannelRoute, EpgProgram, NameCleanerRule, PlaylistSource } from '../types/iptv';

const now = Date.now();
const HOUR = 3600_000;
const HLS = [
  'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
  'https://devstreaming-cdn.apple.com/videos/streaming/examples/img_bipbop_adv_example_fmp4/master.m3u8',
  'https://bitdash-a.akamaihd.net/content/sintel/hls/playlist.m3u8',
  'https://cph-p2p-msl.akamaized.net/hls/live/2000341/test/master.m3u8',
] as const;

export const DEMO_SOURCES: PlaylistSource[] = [
  { id: 'src-demo-main', name: '国内高码率精选 (streamtv-sources)', type: 'm3u_url', url: 'https://gcore.jsdelivr.net/gh/QingYan1012/streamtv-sources@main/playlists/cn_hq.m3u', epgUrl: STREAMTV_DEFAULT_EPG, enabled: true, autoRefreshHours: 6, lastUpdated: 0, channelCount: 12, status: 'ready' },
  { id: 'src-demo-backup', name: '正常频道总表 (streamtv-sources)', type: 'm3u_url', url: 'https://gcore.jsdelivr.net/gh/QingYan1012/streamtv-sources@main/live.m3u', epgUrl: STREAMTV_DEFAULT_EPG, enabled: true, autoRefreshHours: 6, lastUpdated: 0, channelCount: 4, status: 'ready' },
];

type Row = [string, 0 | 1, string, 0 | 1 | 2 | 3, string, string, number, string, number, ChannelRoute['catchup']?, ChannelRoute['health']?, string?];
const ROWS: Row[] = [
  ['ch-cctv1-1', 0, '[FHD] CCTV-1 综合 1080P', 0, 'CCTV1', '央视频道', 1, '1080P', 68, 'default', 'healthy', '1574375927938-d5a98e8ffe85'],
  ['ch-cctv1-2', 1, 'CCTV-1 综合 4K', 1, 'CCTV1', '央视频道', 1, '4K', 92, 'append', 'healthy'],
  ['ch-cctv1-3', 1, 'CCTV1 备用线路2', 2, 'CCTV1', '央视频道', 1, 'HD', 310, undefined, 'degraded'],
  ['ch-cctv5-1', 0, 'CCTV-5 体育 1080P', 3, 'CCTV5', '央视频道', 5, '1080P', 74, 'default', 'healthy', '1461896836934-ffe607ba8211'],
  ['ch-cctv5-2', 1, 'CCTV-5 体育 4K UHD', 0, 'CCTV5', '央视频道', 5, '4K', 112],
  ['ch-cctv6-1', 0, 'CCTV-6 电影频道 1080P', 2, 'CCTV6', '央视频道', 6, '1080P', 85, 'default', 'healthy', '1489599849927-2ee91cede3ba'],
  ['ch-cctv13-1', 0, 'CCTV-13 新闻 1080P', 1, 'CCTV13', '央视频道', 13, '1080P', 55, 'default', 'healthy', '1504711434969-e33886168f5c'],
  ['ch-hunan-1', 0, '湖南卫视 HD', 0, 'HUNAN', '卫视频道', 21, 'HD', 96, 'default', 'healthy', '1514525253161-7a46d19cd819'],
  ['ch-zhejiang-1', 0, '浙江卫视 1080P', 3, 'ZHEJIANG', '卫视频道', 22, '1080P', 108, 'default', 'healthy', '1470229722913-7c0e2dbbafd3'],
  ['ch-cgtn-1', 0, 'CGTN Documentary 4K', 2, 'CGTN_DOC', '纪录片与国际', 41, '4K', 118, 'default', 'healthy', '1451187580459-43490279c0fa'],
  ['ch-nhk-1', 0, 'US | NHK World-Japan 1080P', 1, 'NHK', '纪录片与国际', 42, '1080P', 145, undefined, 'healthy', '1493976040374-85c8e12f0c0e'],
  ['ch-4k-demo', 1, '4K HDR 超高清测试台', 0, 'UHD4K', '超清专区', 88, '4K', 61, undefined, 'healthy', '1518709268805-4e9042af9f23'],
];

export const DEMO_CHANNELS: ChannelRoute[] = ROWS.map(([id, s, name, h, tvgId, group, channelNumber, quality, latencyMs, catchup, health = 'healthy', photo]) => ({
  id, sourceId: DEMO_SOURCES[s].id, sourceName: s === 0 ? '精选高清演示源' : '4K 超清备用线路库',
  name, url: HLS[h], tvgId, group, channelNumber, catchup, catchupDays: catchup ? 7 : undefined, quality, health, latencyMs,
  previewImage: photo ? `https://images.unsplash.com/photo-${photo}?auto=format&fit=crop&w=640&q=70` : undefined,
}));

const SCHEDULES: Record<string, string[]> = {
  CCTV1: ['朝闻天下精选', '今日说法', '新闻直播间', '焦点访谈', '黄金剧场：山河岁月', '晚间新闻', '经典咏流传'],
  CCTV5: ['体坛晨报', 'NBA 常规赛集锦', '冠军欧洲', '天下足球', 'CBA 焦点战现场', '体育世界', '极限时刻'],
  CCTV6: ['佳片有约前瞻', '中国电影报道', '经典院线重温', '今日影评', '周末黄金档电影', '世界电影之旅', '午夜影院'],
  CCTV13: ['新闻1+1', '共同关注', '东方时空', '新闻联播', '国际时讯', '24小时', '午夜新闻'],
  HUNAN: ['快乐大本营经典', '天天向上', '你好星期六', '歌手特别篇', '声生不息', '芒果黄金剧场', '夜色微光'],
  ZHEJIANG: ['中国新歌声', '奔跑吧精选', '王牌对王牌', '新闻深一度', '天赐的声音', '蓝莓剧场', '深夜访谈'],
  CGTN_DOC: ['Earth From Space', 'Deep Ocean Wonders', 'Silk Road Chronicles', 'Future Cities 4K', 'Arctic Frontier', 'Cosmic Dawn', 'Wild Asia'],
  NHK: ['NHK Newsline', 'Journeys in Japan', 'Design Talks+', 'Science View', 'Tokyo Eye 2026', 'Document 72 Hours', 'Asia Insight'],
  UHD4K: ['HDR10+ 色彩实验室', '阿尔卑斯山航拍 4K', '东京夜景杜比视界', '地球脉动 4K 演示', '深海珊瑚礁 60fps', '极光延时摄影', '星际漫游'],
};

const base = Math.floor(now / HOUR) * HOUR - 3 * HOUR;
export const DEMO_EPG: EpgProgram[] = Object.entries(SCHEDULES).flatMap(([channelId, titles]) =>
  titles.map((title, idx) => ({
    id: `${channelId}-epg-${idx}`, channelId, title, category: idx % 2 === 0 ? '直播精选' : '专题栏目',
    description: `正在为您播出《${title}》，支持 TiviMate 风格 7 天回看与多路清晰度无缝切换。`,
    start: base + idx * HOUR, end: base + (idx + 1) * HOUR, hasCatchup: base + (idx + 1) * HOUR < now,
  })),
);

export const DEFAULT_CLEANER_RULES: NameCleanerRule[] = [
  { id: 'rule-1', pattern: '^US\\s*\\|\\s*', replacement: '', isRegex: true, enabled: true },
  { id: 'rule-2', pattern: '\\[(FHD|HD|4K|UHD|SD)\\]\\s*', replacement: '', isRegex: true, enabled: true },
];
