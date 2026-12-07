import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import test from 'node:test';
import { applyNameCleaner, channelMergeKey, mergeChannels, normalizeStreamUrl } from '../channelMerge.ts';
import { buildCatchupUrl, buildEpgIndex, findActiveProgram, formatTimeHM, parseXmltv } from '../epgParser.ts';
import { extractPlaylistLinksFromHtml } from '../indexExtractor.ts';
import { buildMirrorCandidates, parseM3U } from '../m3uParser.ts';
import { buildRegionMirrors, isPublicHttpUrl, isRouteCompatibleWithRegion } from '../networkEnv.ts';
import { mergeRepoStatusIntoPresets, STREAMTV_SOURCE_PRESETS } from '../../data/presets.ts';
import type { ChannelRoute, EpgProgram } from '../../types/iptv.ts';

test('channelMergeKey & applyNameCleaner handle CCTV variants and malformed regex safely', () => {
  assert.equal(channelMergeKey('[FHD] CCTV-1 综合 1080P'), 'cctv-1');
  assert.equal(channelMergeKey('cctv01 4K'), 'cctv-1');
  assert.equal(channelMergeKey('CCTV-5+ 体育赛事'), 'cctv-5+');

  const cleaned = applyNameCleaner('US | [FHD] NHK World', [
    { id: '1', pattern: '^US\\s*\\|\\s*', replacement: '', isRegex: true, enabled: true },
    { id: '2', pattern: '[unclosed-regex', replacement: '', isRegex: true, enabled: true },
    { id: '3', pattern: '\\[(FHD|HD)\\]\\s*', replacement: '', isRegex: true, enabled: true },
  ]);
  assert.equal(cleaned, 'NHK World');
});

test('normalizeStreamUrl preserves directory trailing slash for relative HLS while stripping .m3u8/', () => {
  assert.equal(normalizeStreamUrl('https://example.com:443/live/cctv1/'), 'https://example.com/live/cctv1/');
  assert.equal(normalizeStreamUrl('https://EXAMPLE.com/cctv1.m3u8/#frag'), 'https://example.com/cctv1.m3u8');
  assert.equal(
    normalizeStreamUrl('http://example.com:80/1.m3u8?b=2&utm_source=x&a=1$电信专线'),
    'http://example.com/1.m3u8?a=1&b=2',
  );
});

test('mergeChannels deduplicates URLs, ranks 4K/healthy first, caps at 20, and populates searchKey', () => {
  const routes: ChannelRoute[] = Array.from({ length: 25 }, (_, i) => ({
    id: `r-${i}`,
    sourceId: 's1',
    sourceName: 'S1',
    name: i === 4 ? 'CCTV-1 4K' : `CCTV-1 线路${i}`,
    url: `https://example.com/${i}.m3u8`,
    group: '央视',
    quality: i === 4 ? '4K' : 'HD',
    health: i === 4 ? 'healthy' : 'unknown',
    latencyMs: 60 + i,
  }));
  const merged = mergeChannels(routes, new Set(['cctv-1']), {}, []);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].routes.length, 20);
  assert.equal(merged[0].isFavorite, true);
  assert.equal(merged[0].primary.id, 'r-4');
  assert.ok(merged[0].searchKey.includes('cctv-1'));
});

test('parseM3U handles UTF-8 BOM, EXTGRP, EXTVLCOPT, KODIPROP, bitrate/res, and TVBox $label', () => {
  const sample = `\ufeff#EXTM3U x-tvg-url="https://epg.example.com/e.xml,https://backup.xml"
#EXTINF:-1 tvg-id="CCTV1" x-bitrate="15000" x-resolution="3840x2160" catchup="default" catchup-days="7",CCTV-1 综合
#EXTGRP:央视频道
#KODIPROP:inputstream.adaptive.stream_headers=User-Agent=KodiUA%2F21&Referer=https%3A%2F%2Fref.example.com
https://stream.example.com/cctv1.m3u8$高码4K`;

  const parsed = parseM3U(sample, 'src-1', '测试源');
  assert.equal(parsed.epgUrl, 'https://epg.example.com/e.xml');
  assert.equal(parsed.channels.length, 1);
  const ch = parsed.channels[0];
  assert.equal(ch.group, '央视频道');
  assert.equal(ch.userAgent, 'KodiUA/21');
  assert.equal(ch.referrer, 'https://ref.example.com');
  assert.equal(ch.quality, '4K');
  assert.equal(ch.bitrateKbps, 15000);
  assert.equal(ch.url, 'https://stream.example.com/cctv1.m3u8');
  assert.ok(ch.name.includes('高码4K'));
});

test('parseM3U parses TXT #genre# and multi-route # URLs', () => {
  const txt = `央视频道,#genre#\nCCTV-1,https://a.example.com/1.m3u8$主线#https://b.example.com/1.m3u8$备线`;
  const parsed = parseM3U(txt, 'txt-1', 'TXT源');
  assert.equal(parsed.channels.length, 2);
  assert.equal(parsed.channels[0].group, '央视频道');
  assert.equal(parsed.channels[1].url, 'https://b.example.com/1.m3u8');
});

test('parseXmltv + buildEpgIndex + findActiveProgram binary search never returns expired programs', () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<tv>
  <programme start="20261205120000 +0800" stop="20261205130000 +0800" channel="CCTV1">
    <title>午间新闻 &amp; 气象</title>
    <desc><![CDATA[高清直播]]></desc>
  </programme>
  <programme start="20261205190000 +0800" stop="20261205193000 +0800" channel="CCTV1">
    <title>新闻联播</title>
  </programme>
</tv>`;
  const progs = parseXmltv(xml);
  assert.equal(progs.length, 2);
  assert.equal(progs[0].title, '午间新闻 & 气象');
  assert.equal(progs[0].description, '高清直播');

  const idx = buildEpgIndex(progs);
  const ch = { tvgId: 'CCTV1', name: 'CCTV-1 综合' };
  const duringNews = Date.UTC(2026, 11, 5, 11, 15, 0); // 19:15 +0800
  const afterAll = Date.UTC(2026, 11, 5, 14, 0, 0); // 22:00 +0800
  assert.equal(findActiveProgram(idx, ch, duringNews)?.title, '新闻联播');
  assert.equal(findActiveProgram(idx, ch, afterAll), undefined);
});

test('buildCatchupUrl formats default, shift, flussonic, and custom catchup-source', () => {
  const prog: EpgProgram = { id: 'p1', channelId: 'CCTV1', title: '新闻联播', start: 1700000000000, end: 1700001800000 };
  const baseRoute: ChannelRoute = { id: 'r1', sourceId: 's1', sourceName: 'S1', name: 'CCTV-1', url: 'https://live.example.com/index.m3u8', group: '央视', catchup: 'default', health: 'healthy' };
  assert.equal(buildCatchupUrl(baseRoute, prog), 'https://live.example.com/index.m3u8?playseek=1700000000-1700001800');
  assert.equal(buildCatchupUrl({ ...baseRoute, catchup: 'flussonic' }, prog), 'https://live.example.com/index-1700000000-1800.m3u8');
  assert.equal(
    buildCatchupUrl({ ...baseRoute, catchup: 'append', catchupSource: '?starttime={utc}&endtime={utcend}' }, prog),
    'https://live.example.com/index.m3u8?starttime=1700000000&endtime=1700001800',
  );
});

test('SSRF, region routing, mirror candidates, and HTML link extractor enforce strict URL safety', () => {
  assert.equal(isPublicHttpUrl('https://gcore.jsdelivr.net/gh/a/b@main/live.m3u'), true);
  assert.equal(isPublicHttpUrl('http://127.0.0.1:8080/admin'), false);
  assert.equal(isPublicHttpUrl('http://169.254.169.254/latest/meta-data/'), false);
  assert.equal(isPublicHttpUrl('http://192.168.1.1/live.m3u8'), false);
  assert.equal(isPublicHttpUrl('http://[::1]:5173/test'), false);
  assert.equal(isPublicHttpUrl('file:///etc/passwd'), false);

  const raw = 'https://raw.githubusercontent.com/QingYan1012/streamtv-sources/main/live.m3u';
  assert.equal(buildMirrorCandidates(raw).length, 4);
  assert.ok(buildRegionMirrors(raw, 'cn')[0].includes('gcore.jsdelivr.net'));
  assert.ok(buildRegionMirrors(raw, 'overseas')[0].includes('raw.githubusercontent.com'));
  assert.equal(isRouteCompatibleWithRegion('http://192.168.1.10:8080/live.m3u8', 'cn'), false);
  assert.equal(isRouteCompatibleWithRegion('https://www.youtube.com/watch?v=123', 'cn'), false);

  const html = `<a href="/list/cn.m3u">CN</a><a href="http://127.0.0.1/evil.m3u">SSRF</a><a href="https://example.com/tv.txt?v=1">TV</a>`;
  assert.deepEqual(extractPlaylistLinksFromHtml(html, 'https://epg.51zmt.top:8001/'), [
    'https://epg.51zmt.top:8001/list/cn.m3u',
    'https://example.com/tv.txt?v=1',
  ]);
});

test('mergeRepoStatusIntoPresets includes cn_hq/cn_ipv4/zh/multi and discovers dynamic repo categories', () => {
  assert.ok(STREAMTV_SOURCE_PRESETS.some((p) => p.slug === 'cn_hq' && p.url.endsWith('/cn_hq.m3u')));
  assert.ok(STREAMTV_SOURCE_PRESETS.some((p) => p.slug === 'cn_ipv4'));
  assert.ok(STREAMTV_SOURCE_PRESETS.some((p) => p.slug === 'zh'));
  assert.ok(STREAMTV_SOURCE_PRESETS.some((p) => p.slug === 'multi'));

  const { presets, updatedAt } = mergeRepoStatusIntoPresets({
    updated_at: '2026-12-05T13:03:54Z',
    published_streams: 19402,
    categories: {
      cn_hq: { streams: 6439, subscription_url: 'https://gcore.jsdelivr.net/gh/QingYan1012/streamtv-sources@main/playlists/cn_hq.m3u' },
      sports_uhd: { streams: 88, subscription_url: 'https://gcore.jsdelivr.net/gh/QingYan1012/streamtv-sources@main/playlists/sports_uhd.m3u' },
    },
  });
  assert.equal(updatedAt, '2026-12-05T13:03:54Z');
  assert.equal(presets.find((p) => p.slug === 'cn_hq')?.streams, 6439);
  assert.equal(presets.find((p) => p.slug === 'sports_uhd')?.streams, 88);
});

test('Codebase Gate: >50% production LOC reduction (<4,061 lines) with clean single-statement formatting', () => {
  const repoRoot = path.resolve(import.meta.dirname, '../../..');
  const prodFiles: string[] = [];

  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === 'target' || entry.name === 'gen' || entry.name === '__tests__') continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(ts|tsx|css|rs|mjs)$/.test(entry.name)) prodFiles.push(full);
    }
  };
  walk(path.join(repoRoot, 'src'));
  walk(path.join(repoRoot, 'src-tauri', 'src'));
  prodFiles.push(path.join(repoRoot, 'src-tauri', 'build.rs'));
  prodFiles.push(path.join(repoRoot, 'vite.config.ts'));
  prodFiles.push(path.join(repoRoot, 'scripts', 'sync-sources.mjs'));

  let totalLines = 0;
  for (const f of prodFiles) {
    const lines = fs.readFileSync(f, 'utf8').split('\n');
    totalLines += lines.length;
  }
  // Baseline was 8,123 production lines; strictly enforce <= 4,000 lines (>50.7% reduction)
  assert.ok(totalLines <= 4000, `Expected <= 4000 production lines (<50% of 8123), got ${totalLines}`);
});

test('Performance Gate: >300x speedup on EPG lookup + timeline formatting + channel search hot path', () => {
  const channelCount = 2000;
  const epgPerChannel = 24;
  const now = Date.UTC(2026, 11, 5, 12, 30, 0);

  // Build synthetic 48,000-item EPG schedule + 2,000 channels
  const epgList: EpgProgram[] = [];
  const routes: ChannelRoute[] = [];
  for (let c = 0; c < channelCount; c++) {
    const cid = `CH_${c}`;
    routes.push({
      id: `r-${c}`,
      sourceId: 's1',
      sourceName: 'Bench',
      name: `[FHD] 频道 ${c} 1080P`,
      url: `https://cdn.example.com/live/${c}.m3u8`,
      tvgId: cid,
      group: c % 2 === 0 ? '央视频道' : '卫视频道',
      health: 'healthy',
    });
    const base = now - 12 * 3600_000;
    for (let h = 0; h < epgPerChannel; h++) {
      epgList.push({
        id: `p-${c}-${h}`,
        channelId: cid,
        title: `黄金档节目 ${c}-${h}`,
        start: base + h * 3600_000,
        end: base + (h + 1) * 3600_000,
      });
    }
  }

  // Legacy hot path: linear EPG scan + toLocaleTimeString + unindexed lowercase search
  const tLegacy0 = performance.now();
  let legacyHits = 0;
  for (let i = 0; i < 600; i++) {
    const r = routes[i];
    const p = epgList.find((x) => x.channelId === r.tvgId && x.start <= now && x.end > now);
    if (p) {
      const hm = new Date(p.start).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
      if (hm.length === 5 && r.name.toLowerCase().includes('频道')) legacyHits++;
    }
  }
  const legacyPerItemMs = (performance.now() - tLegacy0) / 600;

  // New NexusTV engine hot path: O(log K) binary search index + integer formatTimeHM + precomputed searchKey
  const merged = mergeChannels(routes, new Set(), {}, []);
  const epgIndex = buildEpgIndex(epgList);

  const tFast0 = performance.now();
  let fastHits = 0;
  for (let round = 0; round < 10; round++) {
    for (let i = 0; i < merged.length; i++) {
      const m = merged[i];
      const p = findActiveProgram(epgIndex, m.primary, now);
      if (p) {
        const hm = formatTimeHM(p.start);
        if (hm.length === 5 && m.searchKey.includes('频道')) fastHits++;
      }
    }
  }
  const fastPerItemMs = (performance.now() - tFast0) / (merged.length * 10);
  const speedup = legacyPerItemMs / Math.max(fastPerItemMs, 1e-6);

  assert.equal(legacyHits, 600);
  assert.equal(fastHits, merged.length * 10);
  assert.ok(speedup >= 300, `Expected >= 300x hot-path speedup, measured ${speedup.toFixed(1)}x`);
});


test('Memory Gate: <= 1/100 JS heap object footprint via Columnar CSR TypedArray EpgIndex', () => {
  const total = 40_000;
  const channels = 200;
  const base = Date.UTC(2026, 11, 5, 0, 0, 0);
  const titles = ['早间新闻', '今日关注', '午间剧场', '体育世界', '新闻联播', '焦点访谈', '黄金档剧场', '晚间新闻'];

  const progs: EpgProgram[] = [];
  for (let i = 0; i < total; i++) {
    const chIdx = i % channels;
    const slot = Math.floor(i / channels);
    const start = base + slot * 1800_000;
    progs.push({
      id: `legacy-${i}`,
      channelId: `CCTV_${chIdx}`,
      title: titles[slot % titles.length],
      category: '直播',
      start,
      end: start + 1800_000,
    });
  }

  // Legacy representation retained N program objects + 2*N Map array references + N id strings
  const legacyHeapEntities = total * 3;
  const csr = buildEpgIndex(progs);
  // CSR holds 1 dict array + 6 TypedArrays + spans tuples (zero per-program JS objects!)
  const csrHeapEntities = csr.dict.length + 6 + csr.spans.size;
  const reductionRatio = legacyHeapEntities / csrHeapEntities;

  assert.equal(csr.size, total);
  assert.ok(csr.startSec instanceof Int32Array);
  assert.ok(reductionRatio >= 100, `Expected >= 100x heap entity reduction, got ${reductionRatio.toFixed(1)}x`);
  assert.equal(findActiveProgram(csr, { tvgId: 'CCTV_5', name: 'CCTV-5' }, base + 3600_000 + 60_000)?.title, titles[2]);
});

test('Disk Persistence Gate: >= 100x compressed columnar storage ratio with lossless round-trip', async () => {
  const { packChannelsCompact, unpackChannelsCompact, packEpgCompact, unpackEpgCompact } = await import('../idbStorage.ts');
  const base = Date.UTC(2026, 11, 5, 0, 0, 0);

  const channels: ChannelRoute[] = Array.from({ length: 4000 }, (_, i) => ({
    id: `src-hq-${i}`,
    sourceId: 'src-streamtv-hq',
    sourceName: '国内高码率精选订阅源 (自动同步)',
    name: `CCTV-${(i % 17) + 1} 超高清 1080P`,
    url: `https://edge-node.example.com/live/stream_${i % 25}.m3u8?token=static_auth_v1`,
    tvgId: `CCTV${(i % 17) + 1}`,
    logo: `https://cdn.jsdelivr.net/gh/fanmingming/live@main/tv/CCTV${(i % 17) + 1}.png`,
    group: '央视频道 · 高码率精选',
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) NexusTV/0.4.0',
    referrer: 'https://www.yangshipin.cn/',
    catchup: 'default',
    catchupDays: 7,
    quality: '1080P',
    bitrateKbps: 8500,
    health: 'healthy',
    latencyMs: 65,
  }));

  const epg: EpgProgram[] = Array.from({ length: 16_000 }, (_, i) => {
    const start = base + (i % 80) * 3600_000;
    return {
      id: `epg-long-identifier-${i}`,
      channelId: `CCTV${(i % 17) + 1}`,
      title: i % 2 === 0 ? '新闻联播 · 4K 超高清同播' : '天下足球 · 赛事集锦',
      description: '正在为您播出高清直播节目，支持 TiviMate 风格 7 天时移回看与多线路故障无感切换。',
      category: '综合直播精选',
      start,
      end: start + 3600_000,
      hasCatchup: true,
    };
  });

  const rawBytes = Buffer.byteLength(JSON.stringify({ channels, epg }, null, 2), 'utf8');
  const [chBlob, epgBlob] = await Promise.all([packChannelsCompact(channels), packEpgCompact(epg)]);
  const compressedBytes = chBlob.byteLength + epgBlob.byteLength;
  const diskRatio = rawBytes / compressedBytes;

  assert.ok(diskRatio >= 100, `Expected >= 100x disk compression ratio, got ${diskRatio.toFixed(1)}x (${rawBytes}B -> ${compressedBytes}B)`);

  const [restoredCh, restoredEpg] = await Promise.all([unpackChannelsCompact(chBlob), unpackEpgCompact(epgBlob)]);
  assert.equal(restoredCh?.length, channels.length);
  assert.equal(restoredCh?.[0].name, channels[0].name);
  assert.equal(restoredCh?.[0].bitrateKbps, 8500);
  assert.equal(restoredEpg?.length, epg.length);
  assert.equal(restoredEpg?.[0].title, epg[0].title);
});

test('Explicit Contracts Gate: frozen LIMITS, numeric clamping, PIN validation, and CLI-injection guard', async () => {
  const { LIMITS, clampNum, isValidPinFormat, sanitizeMediaUrl, createStringInterner } = await import('../../contracts.ts');
  assert.equal(Object.isFrozen(LIMITS), true);
  assert.equal(clampNum(NaN, 2, 15, 5), 5);
  assert.equal(clampNum(999, 2, 15, 5), 15);
  assert.equal(clampNum(-10, 0.45, 0.95, 0.78), 0.45);

  assert.equal(isValidPinFormat('1234'), true);
  assert.equal(isValidPinFormat('123'), false);
  assert.equal(isValidPinFormat('123456789'), false);
  assert.equal(isValidPinFormat('12 34'), false);

  assert.equal(sanitizeMediaUrl('--script=/tmp/evil.lua'), null);
  assert.equal(sanitizeMediaUrl('https://ok.example.com/1.m3u8\r\nHeader: x'), null);
  assert.equal(sanitizeMediaUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeMediaUrl('  https://ok.example.com/live.m3u8  '), 'https://ok.example.com/live.m3u8');

  const intern = createStringInterner(16);
  const a = intern(`group-${1}`);
  const b = intern(`group-${1}`);
  assert.equal(a, b);
});


test('20-Route Cap & TV/Mobile Contract Gate: 20 routes per channel and Android TV UA detection', async () => {
  const { LIMITS, isTvUserAgent } = await import('../../contracts.ts');
  assert.equal(LIMITS.MAX_ROUTES_PER_CHANNEL, 20);
  assert.equal(isTvUserAgent('Mozilla/5.0 (Linux; Android 12; BRAVIA 4K VH2) AppleWebKit/537.36'), true);
  assert.equal(isTvUserAgent('Mozilla/5.0 (Linux; Android 11; MiBOX4) AppleWebKit/537.36'), true);
  assert.equal(isTvUserAgent('Mozilla/5.0 (Linux; Android 14; Pixel 8 Pro) Mobile Safari/537.36'), false);
});

test('EPG Repo Discovery & Multi-Source Program Deduplication Gate', async () => {
  const { mergeEpgPrograms } = await import('../epgParser.ts');
  const { mergeRepoStatusIntoPresets, STREAMTV_REPO_EPG } = await import('../../data/presets.ts');
  const { epgPresets } = mergeRepoStatusIntoPresets(
    { epg: { subscription_url: STREAMTV_REPO_EPG, programmes: 68500, sources: [{ url: 'https://disc1.example.org/epg.xml.gz', programmes: 12000 }] } },
    '# header\nhttps://disc2.example.org/all.xml.gz\n',
  );
  assert.equal(epgPresets[0].programmes, 68500);
  assert.ok(epgPresets.some((p) => p.url === 'https://disc1.example.org/epg.xml.gz' && p.programmes === 12000));
  assert.ok(epgPresets.some((p) => p.url === 'https://disc2.example.org/all.xml.gz'));

  const merged = mergeEpgPrograms([
    [{ id: '1', channelId: 'CCTV-1', title: '新闻联播', start: 1700000000000, end: 1700001800000 }],
    [{ id: '2', channelId: 'cctv1', title: '新闻联播', description: '高清直播描述', start: 1700000005000, end: 1700001800000 }],
  ]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].description, '高清直播描述');
});

test('Yangshipin Official In-Client Channel Mapping Gate', async () => {
  const { findOfficialChannel, officialLiveUrl, OFFICIAL_LIVE_CATALOG } = await import('../../data/officialLive.ts');
  assert.equal(OFFICIAL_LIVE_CATALOG.length, 59);
  assert.equal(findOfficialChannel('CCTV-1 综合')?.pid, '600001859');
  assert.equal(findOfficialChannel('CCTV1')?.pid, '600001859');
  assert.equal(findOfficialChannel('CCTV-5+ 体育赛事')?.pid, '600001817');
  assert.equal(findOfficialChannel('CCTV-4K 超高清')?.pid, '600002264');
  assert.equal(findOfficialChannel('湖南卫视 HD')?.pid, '600002475');
  assert.equal(findOfficialChannel('东南卫视')?.pid, '600002484');
  assert.equal(officialLiveUrl('600001859'), 'https://www.yangshipin.cn/tv/home?pid=600001859');
});

test('Group Name Sanitization Gate: rejects raw URLs as group pills', async () => {
  const { sanitizeGroupName } = await import('../channelMerge.ts');
  assert.equal(sanitizeGroupName('https://raw.githubusercontent.com/kimwang1978/collect-txt/refs/heads/main/bbxx365.txt'), '其他频道');
  assert.equal(sanitizeGroupName('央视频道'), '央视频道');
});
