import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { Readable } from 'node:stream';
import type { ReadableStream as WebReadableStream } from 'node:stream/web';
import { gunzipSync } from 'node:zlib';
import { defineConfig, type Plugin } from 'vite';

const PRIVATE_HOST_RE =
  /^(localhost|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|169\.254\.\d+\.\d+|0\.0\.0\.0|\[?::1\]?|\[?fe80:|\[?fc00:|\[?fd[0-9a-f]{2}:)$/i;

function isPublicUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return (u.protocol === 'http:' || u.protocol === 'https:') && Boolean(u.hostname) && !PRIVATE_HOST_RE.test(u.hostname);
  } catch { return false; }
}

async function probe2Hop(target: string, ua: string) {
  if (!isPublicUrl(target)) return { ok: false, status: 403, latencyMs: 0 };
  const t0 = Date.now();
  try {
    const r = await fetch(target, { headers: { 'User-Agent': ua, Range: 'bytes=0-8191' }, signal: AbortSignal.timeout(3200) });
    let ok = r.ok || r.status === 206;
    if (ok && target.toLowerCase().includes('.m3u8')) {
      const buf = Buffer.from(await r.arrayBuffer()).subarray(0, 8192).toString('utf8');
      ok = buf.includes('#EXTM3U') || buf.includes('#EXT-X-');
      const child = ok ? buf.split(/\r?\n/).map((l) => l.trim()).find((l) => l && !l.startsWith('#')) : undefined;
      if (child) {
        const hop2 = new URL(child, r.url || target).toString();
        const r2 = isPublicUrl(hop2)
          ? await fetch(hop2, { headers: { 'User-Agent': ua, Range: 'bytes=0-2047' }, signal: AbortSignal.timeout(2200) })
          : null;
        ok = Boolean(r2 && (r2.ok || r2.status === 206));
      }
    }
    return { ok, status: r.status, latencyMs: Date.now() - t0 };
  } catch {
    return { ok: false, status: 0, latencyMs: Date.now() - t0 };
  }
}

function nexusDevProxyPlugin(): Plugin {
  return {
    name: 'nexustv-dev-proxy',
    configureServer(server) {
      server.middlewares.use('/api/net-env', async (_req, res) => {
        const ping = async (u: string) => {
          const t0 = Date.now();
          try { const r = await fetch(u, { method: 'HEAD', signal: AbortSignal.timeout(2000) }); return r.ok ? Date.now() - t0 : 9999; } catch { return 9999; }
        };
        const [rawMs, gcoreMs] = await Promise.all([
          ping('https://raw.githubusercontent.com/QingYan1012/streamtv-sources/main/README.md'),
          ping('https://gcore.jsdelivr.net/gh/QingYan1012/streamtv-sources@main/README.md'),
        ]);
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ region: rawMs < 900 && rawMs <= gcoreMs * 1.2 ? 'overseas' : 'cn', rawMs, gcoreMs }));
      });

      server.middlewares.use('/api/probe-batch', async (req, res) => {
        try {
          const chunks: Buffer[] = [];
          for await (const c of req) chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c));
          const { urls = [], ua = 'NexusTV/0.3.0', concurrency = 64 } = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}') as { urls?: string[]; ua?: string; concurrency?: number };
          const list = urls.slice(0, 500);
          const out = new Array(list.length);
          let cur = 0;
          await Promise.all(Array.from({ length: Math.min(Math.max(1, concurrency), 128, list.length) }, async () => {
            while (cur < list.length) { const i = cur++; out[i] = await probe2Hop(list[i], ua); }
          }));
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(out));
        } catch { res.statusCode = 400; res.end('[]'); }
      });

      server.middlewares.use('/api/probe', async (req, res) => {
        const q = new URL(req.url || '', 'http://localhost').searchParams;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify(await probe2Hop(q.get('url') || '', q.get('ua') || 'NexusTV/0.3.0')));
      });

      server.middlewares.use('/api/proxy', async (req, res) => {
        try {
          const q = new URL(req.url || '', 'http://localhost').searchParams;
          const target = q.get('url') || '', ua = q.get('ua') || 'NexusTV/0.3.0', ref = q.get('ref') || '';
          if (!isPublicUrl(target)) { res.statusCode = 403; res.end('Blocked host'); return; }
          const headers: Record<string, string> = { 'User-Agent': ua };
          if (ref) headers['Referer'] = ref;
          if (req.headers.range) headers['Range'] = String(req.headers.range);

          const up = await fetch(target, { headers, redirect: 'follow' });
          if (up.url && !isPublicUrl(up.url)) { res.statusCode = 403; res.end('Blocked redirect'); return; }
          res.setHeader('Access-Control-Allow-Origin', '*');
          const ct = up.headers.get('content-type') || '';
          res.statusCode = up.status;
          const p = new URL(up.url || target).pathname.toLowerCase();

          const looksLikeHlsManifest =
            p.endsWith('.m3u8') || (!p.endsWith('.m3u') && !p.endsWith('.txt') && ct.toLowerCase().includes('vnd.apple.mpegurl'));

          if (looksLikeHlsManifest && up.ok) {
            if (ct) res.setHeader('Content-Type', ct);
            const rawText = await up.text();
            if (!rawText.includes('#EXT-X-TARGETDURATION') && !rawText.includes('#EXT-X-STREAM-INF')) {
              res.end(rawText);
              return;
            }
            const base = up.url || target;
            const wrap = (u: string) => {
              const abs = new URL(u, base).toString();
              if (!isPublicUrl(abs)) return u;
              const sp = new URLSearchParams({ url: abs, ua });
              if (ref) sp.set('ref', ref);
              return `/api/proxy?${sp.toString()}`;
            };
            const body = rawText.split(/\r?\n/).map((line) => {
              const t = line.trim();
              if (!t || t.startsWith('#')) return line.replace(/URI="([^"]+)"/g, (_m, u) => { try { return `URI="${wrap(u)}"`; } catch { return `URI="${u}"`; } });
              try { return wrap(t); } catch { return line; }
            }).join('\n');
            res.end(body);
            return;
          }
          if (p.endsWith('.gz')) {
            const raw = Buffer.from(await up.arrayBuffer());
            try { res.setHeader('Content-Type', 'application/xml; charset=utf-8'); res.end(gunzipSync(raw)); } catch { res.end(raw); }
            return;
          }
          if (ct) res.setHeader('Content-Type', ct);
          if (up.body) Readable.fromWeb(up.body as unknown as WebReadableStream).pipe(res);
          else res.end();
        } catch (e) { res.statusCode = 502; res.end(e instanceof Error ? e.message : 'Proxy error'); }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), nexusDevProxyPlugin()],
  server: { port: 5173, strictPort: true },
  build: { chunkSizeWarningLimit: 650 },
});
