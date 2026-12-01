#!/usr/bin/env node
/**
 * 仓库源持续自动化脚本：
 * 读取 index_pages.txt -> 提取网页中的 .m3u/.m3u8/.txt 链接 -> 去重与 2-hop HLS 测活 ->
 * 输出精选可用源至 public/sources/live.m3u 与 public/sources/manifest.json
 */
import fs from 'node:fs/promises';
import path from 'node:path';

const ROOT = process.cwd();
const INDEX_FILE = path.join(ROOT, 'index_pages.txt');
const OUT_DIR = path.join(ROOT, 'public', 'sources');
const OUT_M3U = path.join(OUT_DIR, 'live.m3u');
const OUT_MANIFEST = path.join(OUT_DIR, 'manifest.json');

const DEFAULT_SEEDS = [
  'https://gcore.jsdelivr.net/gh/QingYan1012/streamtv-sources@main/playlists/cn_cctv.m3u',
  'https://iptv-org.github.io/iptv/countries/cn.m3u',
  'https://iptv-org.github.io/iptv/countries/hk.m3u',
  'https://epg.51zmt.top:8001/',
  'https://lqtv.github.io/',
];

async function fetchText(url, timeoutMs = 6000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'NexusTV-Bot/0.3.0' },
      signal: ctrl.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

function extractHtmlLinks(html, baseUrl) {
  const found = new Set();
  const re = /(?:href|src)=["']([^"']+\.(?:m3u8?|txt)(?:\?[^"']*)?)["']/gi;
  let m;
  while ((m = re.exec(html)) !== null) {
    try {
      const abs = new URL(m[1], baseUrl).toString();
      if (/^https?:\/\//i.test(abs)) found.add(abs);
    } catch {}
  }
  return Array.from(found).slice(0, 5);
}

function parseChannels(text) {
  const lines = text.split(/\r?\n/);
  const items = [];
  let meta = '#EXTINF:-1,未命名频道';
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith('#EXTINF:')) {
      meta = line;
      continue;
    }
    if (!line.startsWith('#') && /^https?:\/\//i.test(line)) {
      items.push({ meta, url: line });
      meta = '#EXTINF:-1,未命名频道';
    }
  }
  return items;
}

async function probe2Hop(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 3500);
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'NexusTV-Bot/0.3.0' },
      signal: ctrl.signal,
    });
    if (!res.ok) return false;
    if (url.toLowerCase().includes('.m3u8')) {
      const text = await res.text();
      if (!text.includes('#EXTM3U')) return false;
      const next = text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .find((l) => l && !l.startsWith('#'));
      if (next) {
        const hop2 = new URL(next, res.url || url).toString();
        const r2 = await fetch(hop2, { signal: ctrl.signal });
        return r2.ok;
      }
    }
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

async function main() {
  let seeds = DEFAULT_SEEDS;
  try {
    const raw = await fs.readFile(INDEX_FILE, 'utf8');
    const parsed = raw
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('#') && /^https?:\/\//i.test(l));
    if (parsed.length > 0) seeds = parsed;
  } catch {}

  const seenUrls = new Set();
  const candidates = [];

  await Promise.allSettled(
    seeds.map(async (seed) => {
      try {
        const text = await fetchText(seed);
        const isHtml = text.trimStart().startsWith('<');
        const targets = isHtml ? extractHtmlLinks(text, seed) : [seed];
        await Promise.allSettled(
          targets.map(async (t) => {
            try {
              const body = t === seed ? text : await fetchText(t);
              for (const ch of parseChannels(body)) {
                if (seenUrls.has(ch.url)) continue;
                seenUrls.add(ch.url);
                candidates.push(ch);
              }
            } catch {}
          }),
        );
      } catch {}
    }),
  );

  const probeSlice = candidates.slice(0, 120);
  const alive = [];
  for (let i = 0; i < probeSlice.length; i += 12) {
    const batch = probeSlice.slice(i, i + 12);
    const flags = await Promise.all(batch.map((c) => probe2Hop(c.url)));
    batch.forEach((c, idx) => {
      if (flags[idx]) alive.push(c);
    });
  }

  await fs.mkdir(OUT_DIR, { recursive: true });
  const m3uOut = [
    '#EXTM3U x-tvg-url="https://epg.51zmt.top:8000/e.xml"',
    ...alive.flatMap((c) => [c.meta, c.url]),
  ].join('\n');
  await fs.writeFile(OUT_M3U, m3uOut, 'utf8');
  await fs.writeFile(
    OUT_MANIFEST,
    JSON.stringify(
      {
        updatedAt: new Date().toISOString(),
        seedsCount: seeds.length,
        scannedCount: probeSlice.length,
        aliveCount: alive.length,
      },
      null,
      2,
    ),
    'utf8',
  );
  console.log(`Synced ${alive.length}/${probeSlice.length} alive channels -> ${OUT_M3U}`);
}

main();
