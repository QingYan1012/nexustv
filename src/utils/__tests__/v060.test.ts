import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { sanitizeMediaUrl } from '../../contracts.ts';
import { decodeYspProtobufPrograms, findOfficialChannel, officialBackupUrl } from '../../data/officialLive.ts';
import { STREAMTV_SOURCE_PRESETS } from '../../data/presets.ts';
import type { ChannelRoute } from '../../types/iptv.ts';
import { channelBadgeMeta, channelMergeKey, classifyLogoPixels, inferInitialLogoInk, isAdChannel, isAudioCompanion, isMergedAudioChannel, isMismatchedChannelRoute, mergeChannels, resolveChannelLogos, rewriteLogoMirror } from '../channelMerge.ts';
import { packChannelsCompact, unpackChannelsCompact } from '../idbStorage.ts';
import { parseM3U } from '../m3uParser.ts';
import { buildPlayableUrl, rewriteMulticastUrl } from '../tauriBridge.ts';

const REPO_ROOT = path.resolve(import.meta.dirname, '../../..');

test('3-Tier Source Architecture pins Tier-1 LAN whitelist routes first and fails over to Tier-2/Tier-3 when offline', () => {
  const routes: ChannelRoute[] = [
    { id: 't3', sourceId: 's3', sourceName: '兜底源', sourceTier: 3, name: 'CCTV-5 4K', url: 'https://fallback.example.com/c5.m3u8', group: '体育赛事', quality: '4K', health: 'healthy', latencyMs: 40 },
    { id: 't2', sourceId: 's2', sourceName: '主力源', sourceTier: 2, name: 'CCTV-5 4K', url: 'https://main.example.com/c5.m3u8', group: '体育赛事', quality: '4K', health: 'healthy', latencyMs: 80 },
    { id: 't1', sourceId: 's1', sourceName: '家庭光猫组播', sourceTier: 1, name: 'CCTV-5 HD', url: 'rtp://239.10.0.5:5000', group: '体育赛事', quality: '1080P', health: 'unknown' },
  ];
  const mergedHome = mergeChannels(routes, new Set(), {}, []);
  assert.equal(mergedHome.length, 1);
  assert.deepEqual(mergedHome[0].routes.map((r) => r.id), ['t1', 't2', 't3']);
  assert.equal(mergedHome[0].primary.id, 't1');

  // When away from home and Tier-1 LAN route is marked offline, Tier-2 public route takes #1 seamlessly!
  const awayRoutes = routes.map((r) => (r.id === 't1' ? { ...r, health: 'offline' as const } : r));
  const mergedAway = mergeChannels(awayRoutes, new Set(), {}, []);
  assert.equal(mergedAway[0].primary.id, 't2');
});

test('UDP/RTP multicast parsing, udpxy rewriting, V4 presets, and sourceTier compact persistence', async () => {
  assert.equal(sanitizeMediaUrl('rtp://239.1.1.1:5000'), 'rtp://239.1.1.1:5000');
  assert.equal(sanitizeMediaUrl('udp://@239.2.2.2:1234'), 'udp://@239.2.2.2:1234');
  assert.equal(sanitizeMediaUrl('--evil-flag'), null);
  assert.equal(rewriteMulticastUrl('udp://@239.2.2.2:1234', 'http://192.168.1.1:4022/'), 'http://192.168.1.1:4022/udp/239.2.2.2:1234');
  assert.equal(rewriteMulticastUrl('rtp://239.9.9.9:8000', 'http://127.0.0.1:19880'), 'http://127.0.0.1:19880/rtp/239.9.9.9:8000');

  const parsed = parseM3U('央视频道,#genre#\nCCTV-1,rtp://239.1.1.1:5000$电信内网#http://example.com/c1.m3u8$公网备线\n', 'lan-1', '内网组播', 1);
  assert.equal(parsed.channels.length, 2);
  assert.equal(parsed.channels[0].url, 'rtp://239.1.1.1:5000');
  assert.equal(parsed.channels[0].sourceTier, 1);

  assert.ok(STREAMTV_SOURCE_PRESETS.some((p) => p.slug === 'cn_lite'));
  assert.ok(STREAMTV_SOURCE_PRESETS.some((p) => p.slug === 'cn_ipv6'));

  const blob = await packChannelsCompact(parsed.channels);
  const unpacked = await unpackChannelsCompact(blob);
  assert.equal(unpacked?.[0].sourceTier, 1);
  assert.equal(unpacked?.[0].url, 'rtp://239.1.1.1:5000');

  const libRs = fs.readFileSync(path.join(REPO_ROOT, 'src-tauri', 'src', 'lib.rs'), 'utf8');
  for (const sym of ['strip_rtp_payload', 'get_gateway_info', 'poll_lan_pushes', 'start_dvr_recording', 'stop_dvr_recording', 'list_dvr_recordings', 'is_allowed_proxy_url', 'wrap_proxy_url']) {
    assert.ok(libRs.includes(sym), `Rust backend missing v0.6.0 symbol: ${sym}`);
  }

  // Verify Tauri production loopback CORS HLS proxy rewriting without double-proxying local multicast gateway URLs
  const proxied = buildPlayableUrl('http://221.221.137.78:8000/tsfile/live/0001_1.m3u8?key=txiptv', 'AptvPlayer/1.4', 'http://ref.tv', undefined, 'http://127.0.0.1:19880/');
  assert.ok(proxied.startsWith('http://127.0.0.1:19880/proxy?'));
  assert.ok(proxied.includes(encodeURIComponent('http://221.221.137.78:8000/tsfile/live/0001_1.m3u8?key=txiptv')));
  assert.ok(proxied.includes('ua=AptvPlayer'));
  assert.equal(buildPlayableUrl('rtp://239.9.9.9:8000', undefined, undefined, 'http://127.0.0.1:19880', 'http://127.0.0.1:19880'), 'http://127.0.0.1:19880/rtp/239.9.9.9:8000');
});

test('Automatic ad/shopping channel filter and high-latency route pruning & ranking', () => {
  for (const ad of ['快乐购', '浙江好易购', '家有购物', '可可昕 - 【购买入口】', '免费订阅：请勿贩卖', '更新日期', '加群防失联']) {
    assert.equal(isAdChannel(ad, '其他频道', 'http://example.com/1.m3u8'), true, `Should block ad channel: ${ad}`);
  }
  for (const ok of ['CCTV-1', 'CCTV-2 财经', '东方卫视', '商丘1新闻综合', '第一财经', '意大利 · TG Norba 24']) {
    assert.equal(isAdChannel(ok, '卫视频道', 'http://example.com/2.m3u8'), false, `Should keep legit channel: ${ok}`);
  }
  assert.equal(isAdChannel('CCTV-1', '央视频道', 'http://example.com/live/placard.ts'), true);

  const mixedLatency: ChannelRoute[] = [
    { id: 'slow-4k', sourceId: 's1', sourceName: 'S1', name: 'CCTV-1 4K', url: 'http://example.com/slow4k.m3u8', group: '央视频道', quality: '4K', health: 'degraded', latencyMs: 2650 },
    { id: 'mid-1080', sourceId: 's1', sourceName: 'S1', name: 'CCTV-1 1080P', url: 'http://example.com/mid.m3u8', group: '央视频道', quality: '1080P', health: 'degraded', latencyMs: 1350 },
    { id: 'fast-720', sourceId: 's1', sourceName: 'S1', name: 'CCTV-1 HD', url: 'http://example.com/fast720.m3u8', group: '央视频道', quality: 'HD', bitrateKbps: 2000, health: 'healthy', latencyMs: 180 },
    { id: 'fast-1080', sourceId: 's1', sourceName: 'S1', name: 'CCTV-1 1080P', url: 'http://example.com/fast.m3u8', group: '央视频道', quality: '1080P', bitrateKbps: 10500, health: 'healthy', latencyMs: 420 },
  ];
  const merged = mergeChannels(mixedLatency, new Set(), {}, [], 20, 2000);
  assert.equal(merged[0].primary.id, 'fast-1080');
  assert.deepEqual(merged[0].routes.map((r) => r.id), ['fast-1080', 'fast-720', 'mid-1080', 'slow-4k']);

  // Ensure full 20 backup routes are always preserved (never truncated below 20), with playable HQ ranked at the front
  const pool24: ChannelRoute[] = Array.from({ length: 24 }, (_, i) => ({
    id: `p-${i}`, sourceId: 's1', sourceName: 'S1', name: 'CCTV-5', url: `http://example.com/c5_${i}.m3u8`, group: '央视频道',
    quality: i >= 18 ? '1080P' : 'HD', bitrateKbps: i >= 18 ? 9500 : 2500,
    health: i < 10 ? 'offline' : i < 14 ? 'degraded' : 'healthy', latencyMs: i < 14 ? 2800 : 300 + i * 10,
  }));
  const m20 = mergeChannels(pool24, new Set(), {}, [], 20, 2000);
  assert.equal(m20[0].routes.length, 20);
  assert.deepEqual(m20[0].routes.slice(0, 6).map((r) => r.id), ['p-18', 'p-19', 'p-20', 'p-21', 'p-22', 'p-23']);
});

test('Official dual-line tv.cctv.com backup mapping and Yangshipin Protobuf EPG decoder', () => {
  assert.equal(officialBackupUrl(findOfficialChannel('CCTV-1')!), 'https://tv.cctv.com/live/cctv1/');
  assert.equal(officialBackupUrl(findOfficialChannel('CCTV-5+')!), 'https://tv.cctv.com/live/cctv5plus/');
  assert.equal(officialBackupUrl(findOfficialChannel('湖南卫视')!), undefined);

  const enc = new TextEncoder().encode('新闻联播');
  const vi = (n: number): number[] => { const a: number[] = []; while (n > 127) { a.push((n & 127) | 128); n = Math.floor(n / 128); } a.push(n); return a; };
  const sub = [0x12, ...vi(enc.length), ...enc, 0x18, ...vi(1765533600), 0x20, ...vi(1765535400)];
  const pkt = new Uint8Array([0x08, 0xc8, 0x01, 0x12, ...vi(sub.length), ...sub]);
  const progs = decodeYspProtobufPrograms(pkt, 'CCTV-1');
  assert.equal(progs.length, 1);
  assert.equal(progs[0].title, '新闻联播');
  assert.equal(progs[0].start, 1765533600_000);
  assert.equal(progs[0].end, 1765535400_000);
});

test('Audio-companion channels and routes are always placed at the end of selected categories and channels', () => {
  assert.equal(isAudioCompanion('安徽卫视伴音', '卫视频道', 'http://example.com/1.m3u8'), true);
  assert.equal(isAudioCompanion('青海卫视', '卫视频道', 'https://piccpndali.v.myalicdn.com/audio/qinghai_2.m3u8'), true);
  assert.equal(isAudioCompanion('广东广播电视台珠江', '地方频道', 'http://example.com/zj.m3u8'), false);
  assert.equal(isAudioCompanion('美国之音', '国际频道', 'http://example.com/voa.m3u8'), false);

  const pool: ChannelRoute[] = [
    { id: 'c1-aud', sourceId: 's1', sourceName: 'S1', name: 'CCTV-1 伴音', url: 'http://example.com/c1_aud.m3u8', group: '央视频道', health: 'healthy', latencyMs: 40 },
    { id: 'ah-aud', sourceId: 's1', sourceName: 'S1', name: '安徽卫视伴音', url: 'https://piccpndali.v.myalicdn.com/audio/anhui_2.m3u8', group: '卫视频道', quality: '1080P', health: 'healthy', latencyMs: 35 },
    { id: 'qh-aud', sourceId: 's1', sourceName: 'S1', name: '青海卫视', url: 'https://piccpndali.v.myalicdn.com/audio/qinghai_2.m3u8', group: '卫视频道', health: 'healthy', latencyMs: 30 },
    { id: 'qh-vid', sourceId: 's1', sourceName: 'S1', name: '青海卫视', url: 'http://example.com/live/qinghai.m3u8', group: '卫视频道', quality: 'HD', health: 'degraded', latencyMs: 1300 },
    { id: 'c1-vid', sourceId: 's1', sourceName: 'S1', name: 'CCTV-1 综合', url: 'http://example.com/live/cctv1.m3u8', group: '央视频道', quality: '1080P', health: 'healthy', latencyMs: 260 },
    { id: 'yb-pure-aud', sourceId: 's1', sourceName: 'S1', name: '延边卫视', url: 'http://satellitepull.cnr.cn/live/wxybws/playlist.m3u8', group: '卫视频道', health: 'healthy', latencyMs: 45 },
  ];
  const merged = mergeChannels(pool, new Set(), {}, []);
  // 1. CCTV-1 伴音 must NOT merge into video CCTV-1, and all audio-companion channels must be at the very end!
  assert.deepEqual(merged.map((m) => m.displayName), ['青海卫视', 'CCTV-1 综合', 'CCTV-1 伴音', '安徽卫视伴音', '延边卫视']);
  assert.equal(isMergedAudioChannel(merged[0]), false);
  assert.equal(isMergedAudioChannel(merged[2]), true);
  assert.equal(isMergedAudioChannel(merged[4]), true);
  // 2. Inside mixed video+audio channel 青海卫视, video route must be primary and audio route placed at the end!
  assert.deepEqual(merged[0].routes.map((r) => r.id), ['qh-vid', 'qh-aud']);
});

test('Universal station logo resolver rewrites dead mirrors to GCore CDN and infers logos for Official/Live/Guide/Explore', () => {
  assert.equal(rewriteLogoMirror('https://cdn.jsdelivr.net/gh/fanmingming/live@main/tv/CCTV1.png'), 'https://gcore.jsdelivr.net/gh/fanmingming/live@main/tv/CCTV1.png');
  assert.equal(rewriteLogoMirror('https://epg.112114.xyz/logo/湖南卫视.png'), 'https://gcore.jsdelivr.net/gh/fanmingming/live@main/tv/湖南卫视.png');
  assert.equal(rewriteLogoMirror('https://raw.githubusercontent.com/fanmingming/live/main/tv/东方卫视.png'), 'https://gcore.jsdelivr.net/gh/fanmingming/live@main/tv/东方卫视.png');
  assert.equal(rewriteLogoMirror('./pic/logos辽宁卫视.png'), '');

  assert.equal(resolveChannelLogos('CCTV-1 综合')[0], 'https://gcore.jsdelivr.net/gh/fanmingming/live@main/tv/CCTV1.png');
  assert.equal(resolveChannelLogos('CCTV-5+ 体育赛事')[0], 'https://gcore.jsdelivr.net/gh/fanmingming/live@main/tv/CCTV5+.png');
  assert.equal(resolveChannelLogos('CCTV-4K 超高清')[0], 'https://gcore.jsdelivr.net/gh/fanmingming/live@main/tv/CCTV4K.png');
  assert.equal(resolveChannelLogos('CGTN 外语纪录频道')[0], 'https://gcore.jsdelivr.net/gh/fanmingming/live@main/tv/CGTN%E7%BA%AA%E5%BD%95.png');
  assert.equal(resolveChannelLogos('福建东南卫视')[0], 'https://gcore.jsdelivr.net/gh/fanmingming/live@main/tv/%E4%B8%9C%E5%8D%97%E5%8D%AB%E8%A7%86.png');
  assert.equal(resolveChannelLogos('中国教育电视台1频道')[0], 'https://gcore.jsdelivr.net/gh/fanmingming/live@main/tv/CETV1.png');
  assert.ok(resolveChannelLogos('华丽翡翠台').includes('https://gcore.jsdelivr.net/gh/fanmingming/live@main/tv/%E7%BF%A1%E7%BF%A0%E5%8F%B0.png'));
  assert.deepEqual(channelBadgeMeta('CCTV-13 新闻'), { text: '13', tone: 'from-rose-600 to-red-700' });
  assert.equal(channelBadgeMeta('湖南卫视 HD').text, '湖南');

  // Theme-adaptive logo ink polarity classification (light-ink white text vs dark-ink black text vs solid opaque card)
  assert.equal(inferInitialLogoInk('https://gcore.jsdelivr.net/gh/fanmingming/live@main/tv/CCTV1.png'), 'light');
  assert.equal(inferInitialLogoInk('https://other-cdn.example.com/logo.png'), 'unknown');
  const mkImg = (fill: [number, number, number, number], cornersOpaque = false) => {
    const b = new Uint8ClampedArray(4 * 4 * 4);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      const edge = (x === 0 || x === 3) && (y === 0 || y === 3);
      const px = edge && !cornersOpaque ? [0, 0, 0, 0] : fill;
      b.set(px, (y * 4 + x) * 4);
    }
    return b;
  };
  assert.equal(classifyLogoPixels(mkImg([250, 250, 250, 255]), 4, 4), 'light');
  assert.equal(classifyLogoPixels(mkImg([15, 18, 24, 255]), 4, 4), 'dark');
  assert.equal(classifyLogoPixels(mkImg([240, 130, 20, 255]), 4, 4), 'color');
  assert.equal(classifyLogoPixels(mkImg([255, 255, 255, 255], true), 4, 4), 'solid');
});

test('Anti-cross-channel guards isolate CCTV-4K/8K/Europe/Pay-TV merge keys, block hijacked URLs & provincial domains, and diversify hosts', () => {
  // 1. CCTV-4K / CCTV-8K / CCTV-4欧洲 / CCTV-4美洲 / Pay-TV must never collide with CCTV-1..17
  assert.equal(channelMergeKey('CCTV-4K 超高清'), 'cctv-4k');
  assert.equal(channelMergeKey('[UHD] CCTV8K'), 'cctv-8k');
  assert.equal(channelMergeKey('CCTV-4 4K'), 'cctv-4');
  assert.equal(channelMergeKey('CCTV-4欧洲'), 'cctv-4-欧洲');
  assert.equal(channelMergeKey('CCTV-4美洲'), 'cctv-4-美洲');
  assert.notEqual(channelMergeKey('CCTV6第一剧场'), 'cctv-6');
  assert.notEqual(channelMergeKey('CCTV5+台球'), 'cctv-5+');
  assert.notEqual(channelMergeKey('CCTV5+风暴剧场'), 'cctv-5+');
  assert.notEqual(channelMergeKey('CC TV Entertainment'), 'cctv');

  // 2. Mismatched route filter blocks known hijacks, CCTV URL slug contradictions, and wrong-province official CDNs
  assert.equal(isMismatchedChannelRoute('CCTV-1', 'http://39.77.159.206:4002/rtp/239.253.254.89:8000'), true);
  assert.equal(isMismatchedChannelRoute('天津卫视', 'http://39.77.159.206:4002/rtp/239.253.254.89:8000'), false);
  assert.equal(isMismatchedChannelRoute('CCTV-1', 'http://php.jdshipin.com/TVOD/iptv.php?id=rthk33'), true);
  assert.equal(isMismatchedChannelRoute('香港电台RTHK33', 'http://php.jdshipin.com/TVOD/iptv.php?id=rthk33'), false);
  assert.equal(isMismatchedChannelRoute('CCTV-4', 'http://192.151.150.154/live/cctv4k.m3u8'), true);
  assert.equal(isMismatchedChannelRoute('CCTV-4K', 'http://192.151.150.154/live/cctv4k.m3u8'), false);
  assert.equal(isMismatchedChannelRoute('CCTV-8', 'http://192.151.150.154/live/cctv8k.m3u8'), true);
  assert.equal(isMismatchedChannelRoute('兵器科技', 'http://example.com/live/gfjs.m3u8'), true);
  assert.equal(isMismatchedChannelRoute('CCTV-7 国防军事', 'http://example.com/live/gfjs.m3u8'), false);
  assert.equal(isMismatchedChannelRoute('内蒙古卫视', 'https://ali-m-l.cztv.com/channels/lantian/channel007/1080p.m3u8'), true);
  assert.equal(isMismatchedChannelRoute('浙江卫视', 'https://ali-m-l.cztv.com/channels/lantian/channel001/1080p.m3u8'), false);
  assert.equal(isMismatchedChannelRoute('东南卫视', 'https://live.zohi.tv/video/s10001-fztv-3/index.m3u8'), true);
  assert.equal(isMismatchedChannelRoute('福州生活', 'https://live.zohi.tv/video/s10001-fztv-3/index.m3u8'), false);
  assert.equal(isMismatchedChannelRoute('2026-12-1008:42:50', 'http://120.76.248.139/live/4200000489.m3u8'), true);

  // 3. Quote-aware #EXTINF parser preserves quoted UA commas AND unquoted title commas
  const m3u = '#EXTM3U\n#EXTINF:-1 http-user-agent="Mozilla/5.0 (KHTML, like Gecko) Chrome/126.0" group-title="央视频道",CCTV-1,综合\nhttp://1.2.3.4/live/cctv1.m3u8\n';
  const parsed = parseM3U(m3u, 's1', '测试');
  assert.equal(parsed.channels[0].name, 'CCTV-1,综合');

  // 4. mergeChannels drops mismatched routes and promotes distinct hosts ahead of duplicate same-host clones
  const mixed: ChannelRoute[] = [
    { id: 'hijack-tj', sourceId: 's1', sourceName: 'S1', name: 'CCTV-1', url: 'http://39.77.159.206:4002/rtp/239.253.254.89:8000', group: '央视频道', quality: '1080P', health: 'healthy', latencyMs: 120 },
    { id: 'hostA-1', sourceId: 's1', sourceName: 'S1', name: 'CCTV-1', url: 'http://120.76.248.139:8088/live/488.m3u8', group: '央视频道', quality: '1080P', health: 'healthy', latencyMs: 150 },
    { id: 'hostA-2', sourceId: 's1', sourceName: 'S1', name: 'CCTV-1', url: 'http://120.76.248.139:8088/live/489.m3u8', group: '央视频道', quality: '1080P', health: 'healthy', latencyMs: 160 },
    { id: 'hostB-1', sourceId: 's1', sourceName: 'S1', name: 'CCTV-1', url: 'http://183.207.248.71/live/cctv1.m3u8', group: '央视频道', quality: '1080P', health: 'healthy', latencyMs: 240 },
  ];
  const merged = mergeChannels(mixed, new Set(), {}, []);
  assert.deepEqual(merged[0].routes.map((r) => r.id), ['hostA-1', 'hostB-1', 'hostA-2']);

  // 5. Fullscreen PlayerOverlay renders right-side vertical scrollable route panel (wheel + drag + touch-pan-y + active scrollIntoView)
  const overlayTsx = fs.readFileSync(path.join(REPO_ROOT, 'src', 'components', 'PlayerOverlay.tsx'), 'utf8');
  assert.ok(overlayTsx.includes('right-3') && overlayTsx.includes('overflow-y-auto') && overlayTsx.includes('touch-pan-y') && overlayTsx.includes('data-active-route'));
});
