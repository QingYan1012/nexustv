import assert from 'node:assert/strict';
import test from 'node:test';
import { applyNameCleaner, channelMergeKey, mergeChannels } from '../channelMerge.ts';
import { buildCatchupUrl } from '../epgParser.ts';
import { extractPlaylistLinksFromHtml } from '../indexExtractor.ts';
import { buildMirrorCandidates, parseM3U } from '../m3uParser.ts';
import { buildRegionMirrors, isRouteCompatibleWithRegion } from '../networkEnv.ts';
import type { ChannelRoute, EpgProgram } from '../../types/iptv.ts';

test('channelMergeKey collapses CCTV variants into a single key', () => {
  assert.equal(channelMergeKey('[FHD] CCTV-1 综合 1080P'), 'cctv-1');
  assert.equal(channelMergeKey('cctv1 4K'), 'cctv-1');
  assert.equal(channelMergeKey('CCTV-5+ 体育赛事'), 'cctv-5+');
});

test('applyNameCleaner strips configured prefixes and tags', () => {
  const cleaned = applyNameCleaner('US | [FHD] NHK World', [
    { id: '1', pattern: '^US\\s*\\|\\s*', replacement: '', isRegex: true, enabled: true },
    { id: '2', pattern: '\\[(FHD|HD)\\]\\s*', replacement: '', isRegex: true, enabled: true },
  ]);
  assert.equal(cleaned, 'NHK World');
});

test('mergeChannels aggregates multi-route backup streams and caps at 12', () => {
  const routes: ChannelRoute[] = Array.from({ length: 15 }, (_, i) => ({
    id: `r-${i}`,
    sourceId: 's1',
    sourceName: 'S1',
    name: `CCTV-1 线路${i}`,
    url: `https://example.com/${i}.m3u8`,
    group: '央视',
    health: i === 2 ? 'healthy' : 'unknown',
  }));
  const merged = mergeChannels(routes, new Set(['cctv-1']), {}, []);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].routes.length, 12);
  assert.equal(merged[0].isFavorite, true);
  assert.equal(merged[0].primary.id, 'r-2');
});

test('parseM3U extracts channels, tvg attrs, catchup, and EXTVLCOPT headers', () => {
  const sample = `#EXTM3U url-tvg="https://epg.example.com/e.xml"
#EXTINF:-1 tvg-id="CCTV1" tvg-logo="https://logo.png" group-title="央视" catchup="default" catchup-days="7",CCTV-1 综合 1080P
#EXTVLCOPT:http-user-agent=CustomUA/1.0
#EXTVLCOPT:http-referrer=https://ref.example.com
https://stream.example.com/cctv1.m3u8`;

  const parsed = parseM3U(sample, 'src-1', '测试源');
  assert.equal(parsed.epgUrl, 'https://epg.example.com/e.xml');
  assert.equal(parsed.channels.length, 1);
  assert.equal(parsed.channels[0].tvgId, 'CCTV1');
  assert.equal(parsed.channels[0].userAgent, 'CustomUA/1.0');
  assert.equal(parsed.channels[0].referrer, 'https://ref.example.com');
  assert.equal(parsed.channels[0].catchup, 'default');
  assert.equal(parsed.channels[0].quality, '1080P');
});

test('buildMirrorCandidates adds jsDelivr mirrors for raw.githubusercontent.com', () => {
  const mirrors = buildMirrorCandidates(
    'https://raw.githubusercontent.com/QingYan1012/streamtv-sources/main/live.m3u',
  );
  assert.equal(mirrors.length, 4);
  assert.ok(mirrors[0].includes('gcore.jsdelivr.net'));
  assert.ok(mirrors[1].includes('fastly.jsdelivr.net'));
  assert.ok(mirrors[2].includes('cdn.jsdelivr.net'));
  assert.ok(mirrors[3].includes('raw.githubusercontent.com'));
});

test('buildCatchupUrl formats default playseek window', () => {
  const route: ChannelRoute = {
    id: 'r1',
    sourceId: 's1',
    sourceName: 'S1',
    name: 'CCTV-1',
    url: 'https://live.example.com/1.m3u8',
    group: '央视',
    catchup: 'default',
    health: 'healthy',
  };
  const prog: EpgProgram = {
    id: 'p1',
    channelId: 'CCTV1',
    title: '新闻联播',
    start: 1700000000000,
    end: 1700001800000,
  };
  assert.equal(
    buildCatchupUrl(route, prog),
    'https://live.example.com/1.m3u8?playseek=1700000000-1700001800',
  );
});

test('mergeChannels deduplicates identical stream URLs and ranks 4K/healthy first', () => {
  const routes: ChannelRoute[] = [
    {
      id: 'r-sd',
      sourceId: 's1',
      sourceName: 'S1',
      name: 'CCTV-1 720P',
      url: 'https://example.com/cctv1.m3u8/',
      group: '央视',
      health: 'healthy',
      latencyMs: 120,
    },
    {
      id: 'r-dup',
      sourceId: 's2',
      sourceName: 'S2',
      name: 'CCTV-01',
      url: 'https://example.com/cctv1.m3u8#frag',
      group: '央视',
      health: 'healthy',
    },
    {
      id: 'r-4k',
      sourceId: 's3',
      sourceName: 'S3',
      name: 'CCTV-1 4K',
      url: 'https://example.com/cctv1_4k.m3u8',
      group: '央视',
      health: 'healthy',
      latencyMs: 80,
    },
  ];
  const merged = mergeChannels(routes, new Set(), {}, []);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].routes.length, 2);
  assert.equal(merged[0].primary.id, 'r-4k');
});

test('parseM3U parses txt genre playlist format', () => {
  const txt = `央视频道,#genre#\nCCTV-1 综合,https://example.com/1.m3u8\n地方台,#genre#\n北京卫视,https://example.com/bj.m3u8`;
  const parsed = parseM3U(txt, 'txt-1', 'TXT源');
  assert.equal(parsed.channels.length, 2);
  assert.equal(parsed.channels[0].group, '央视频道');
  assert.equal(parsed.channels[1].group, '地方台');
});

test('extractPlaylistLinksFromHtml extracts .m3u/.m3u8/.txt links from index HTML', () => {
  const html = `<a href="/list/cn.m3u">CN</a><a href="https://example.com/tv.txt?v=1">TV</a>`;
  const links = extractPlaylistLinksFromHtml(html, 'https://epg.51zmt.top:8001/');
  assert.deepEqual(links, [
    'https://epg.51zmt.top:8001/list/cn.m3u',
    'https://example.com/tv.txt?v=1',
  ]);
});

test('buildRegionMirrors orders jsDelivr first for CN and raw first for overseas', () => {
  const raw = 'https://raw.githubusercontent.com/QingYan1012/streamtv-sources/main/live.m3u';
  const cnMirrors = buildRegionMirrors(raw, 'cn');
  const overseasMirrors = buildRegionMirrors(raw, 'overseas');
  assert.ok(cnMirrors[0].includes('gcore.jsdelivr.net'));
  assert.ok(overseasMirrors[0].includes('raw.githubusercontent.com'));
});

test('isRouteCompatibleWithRegion filters LAN IPs and region-blocked hosts', () => {
  assert.equal(isRouteCompatibleWithRegion('http://192.168.1.10:8080/live.m3u8', 'cn'), false);
  assert.equal(isRouteCompatibleWithRegion('https://www.youtube.com/watch?v=123', 'cn'), false);
  assert.equal(isRouteCompatibleWithRegion('https://www.youtube.com/watch?v=123', 'overseas'), true);
  assert.equal(isRouteCompatibleWithRegion('http://ott.fj.chinamobile.com/1.m3u8', 'overseas'), false);
});
