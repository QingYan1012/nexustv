#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, 'public', 'sources');
const DEFAULT_SEEDS = [
  'https://gcore.jsdelivr.net/gh/QingYan1012/streamtv-sources@main/playlists/cn_cctv.m3u',
  'https://iptv-org.github.io/iptv/countries/cn.m3u',
  'https://iptv-org.github.io/iptv/countries/hk.m3u',
  'https://epg.51zmt.top:8001/',
];

const fetchText = async (url) => {
  const r = await fetch(url, { headers: { 'User-Agent': 'NexusTV-Bot/0.3.0' }, signal: AbortSignal.timeout(6000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.text();
};

function parseChannels(text) {
  const items = [];
  let meta = '#EXTINF:-1,未命名频道', group = '默认分组';
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith('#EXTINF:')) { meta = line; continue; }
    if (!line.startsWith('#') && line.toLowerCase().endsWith(',#genre#')) { group = line.split(',')[0].trim() || group; continue; }
    const comma = !line.startsWith('#') ? line.indexOf(',http') : -1;
    if (comma > 0) items.push({ meta: `#EXTINF:-1 group-title="${group}",${line.slice(0, comma).trim()}`, url: line.slice(comma + 1).split('$')[0].trim() });
    else if (!line.startsWith('#') && /^https?:\/\//i.test(line)) { items.push({ meta, url: line.split('$')[0].trim() }); meta = '#EXTINF:-1,未命名频道'; }
  }
  return items;
}

async function probe2Hop(url) {
  try {
    const r = await fetch(url, { headers: { 'User-Agent': 'NexusTV-Bot/0.3.0', Range: 'bytes=0-8191' }, signal: AbortSignal.timeout(3200) });
    if (!r.ok && r.status !== 206) return false;
    if (url.toLowerCase().includes('.m3u8')) {
      const txt = Buffer.from(await r.arrayBuffer()).subarray(0, 8192).toString('utf8');
      if (!txt.includes('#EXTM3U') && !txt.includes('#EXT-X-')) return false;
      const next = txt.split(/\r?\n/).map((l) => l.trim()).find((l) => l && !l.startsWith('#'));
      if (next) {
        const r2 = await fetch(new URL(next, r.url || url).toString(), { headers: { Range: 'bytes=0-2047' }, signal: AbortSignal.timeout(2200) });
        return r2.ok || r2.status === 206;
      }
    }
    return true;
  } catch { return false; }
}

async function main() {
  const raw = await fs.readFile(path.join(ROOT, 'index_pages.txt'), 'utf8').catch(() => '');
  const parsed = raw.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#') && /^https?:\/\//i.test(l));
  const seeds = parsed.length ? parsed : DEFAULT_SEEDS;
  const seen = new Set(), candidates = [];

  await Promise.allSettled(seeds.map(async (seed) => {
    const text = await fetchText(seed);
    const links = text.trimStart().startsWith('<')
      ? Array.from(text.matchAll(/(?:href|src)=["']([^"']+\.(?:m3u8?|txt)(?:\?[^"']*)?)["']/gi), (m) => new URL(m[1], seed).toString()).slice(0, 8)
      : [seed];
    await Promise.allSettled(links.map(async (t) => {
      for (const ch of parseChannels(t === seed ? text : await fetchText(t))) {
        if (!seen.has(ch.url)) { seen.add(ch.url); candidates.push(ch); }
      }
    }));
  }));

  const slice = candidates.slice(0, 240), alive = [];
  let cur = 0;
  await Promise.all(Array.from({ length: 48 }, async () => {
    while (cur < slice.length) { const c = slice[cur++]; if (await probe2Hop(c.url)) alive.push(c); }
  }));

  await fs.mkdir(OUT_DIR, { recursive: true });
  await fs.writeFile(path.join(OUT_DIR, 'live.m3u'), ['#EXTM3U x-tvg-url="https://epg.51zmt.top:8000/e.xml"', ...alive.flatMap((c) => [c.meta, c.url])].join('\n'), 'utf8');
  await fs.writeFile(path.join(OUT_DIR, 'manifest.json'), JSON.stringify({ updatedAt: new Date().toISOString(), seedsCount: seeds.length, scannedCount: slice.length, aliveCount: alive.length }, null, 2), 'utf8');
  console.log(`Synced ${alive.length}/${slice.length} alive channels`);
}

main();
