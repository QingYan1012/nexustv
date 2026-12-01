import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { gunzipSync } from 'node:zlib'
import { defineConfig, type Plugin } from 'vite'

function nexusDevProxyPlugin(): Plugin {
  return {
    name: 'nexustv-dev-proxy',
    configureServer(server) {
      server.middlewares.use('/api/net-env', async (_req, res) => {
        const probe = async (url: string) => {
          const t0 = Date.now()
          const ctrl = new AbortController()
          const timer = setTimeout(() => ctrl.abort(), 2000)
          try {
            const r = await fetch(url, { method: 'HEAD', signal: ctrl.signal })
            return r.ok ? Date.now() - t0 : 9999
          } catch {
            return 9999
          } finally {
            clearTimeout(timer)
          }
        }
        const [rawMs, gcoreMs] = await Promise.all([
          probe('https://raw.githubusercontent.com/QingYan1012/streamtv-sources/main/README.md'),
          probe('https://gcore.jsdelivr.net/gh/QingYan1012/streamtv-sources@main/README.md'),
        ])
        const region = rawMs < 900 && rawMs <= gcoreMs * 1.2 ? 'overseas' : 'cn'
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify({ region, rawMs, gcoreMs }))
      })

      server.middlewares.use('/api/probe', async (req, res) => {
        try {
          const reqUrl = new URL(req.url || '', 'http://localhost')
          const target = reqUrl.searchParams.get('url')
          const ua = reqUrl.searchParams.get('ua') || 'NexusTV/0.3.0'
          if (!target) {
            res.statusCode = 400
            res.end(JSON.stringify({ ok: false, error: 'missing url' }))
            return
          }
          const t0 = Date.now()
          const controller = new AbortController()
          const timer = setTimeout(() => controller.abort(), 3500)
          let upstream: Response
          let validStream = false
          try {
            upstream = await fetch(target, {
              method: 'GET',
              headers: { 'User-Agent': ua },
              signal: controller.signal,
            })
            validStream = upstream.ok
            if (upstream.ok && target.toLowerCase().includes('.m3u8')) {
              const text = await upstream.text()
              const snippet = text.trimStart()
              validStream = snippet.includes('#EXTM3U') || snippet.includes('#EXT-X-')
              // 2-hop HLS media check: follow first child playlist or first media segment
              if (validStream) {
                const lines = text
                  .split(/\r?\n/)
                  .map((l) => l.trim())
                  .filter((l) => l && !l.startsWith('#'))
                if (lines.length > 0) {
                  try {
                    const hop2Url = new URL(lines[0], upstream.url || target).toString()
                    const hop2Res = await fetch(hop2Url, {
                      method: 'GET',
                      headers: { 'User-Agent': ua },
                      signal: controller.signal,
                    })
                    validStream = hop2Res.ok
                  } catch {
                    validStream = false
                  }
                }
              }
            }
            controller.abort()
          } finally {
            clearTimeout(timer)
          }
          const latencyMs = Date.now() - t0
          res.setHeader('Content-Type', 'application/json')
          res.end(
            JSON.stringify({
              ok: validStream,
              status: upstream.status,
              latencyMs,
            }),
          )
        } catch {
          res.setHeader('Content-Type', 'application/json')
          res.end(JSON.stringify({ ok: false, status: 0, latencyMs: 3500 }))
        }
      })

      server.middlewares.use('/api/proxy', async (req, res) => {
        try {
          const reqUrl = new URL(req.url || '', 'http://localhost')
          const target = reqUrl.searchParams.get('url')
          const ua = reqUrl.searchParams.get('ua') || 'NexusTV/0.3.0'
          const ref = reqUrl.searchParams.get('ref') || ''
          if (!target) {
            res.statusCode = 400
            res.end('Missing url')
            return
          }

          const headers: Record<string, string> = { 'User-Agent': ua }
          if (ref) headers['Referer'] = ref

          const upstream = await fetch(target, { headers, redirect: 'follow' })
          res.setHeader('Access-Control-Allow-Origin', '*')
          res.setHeader('Access-Control-Allow-Headers', '*')

          const contentType = upstream.headers.get('content-type') || ''
          res.statusCode = upstream.status

          const targetPath = (() => {
            try {
              return new URL(target).pathname.toLowerCase()
            } catch {
              return target.toLowerCase()
            }
          })()

          // 仅对 HLS 流媒体分片列表 (.m3u8) 重写分片地址；绝不重写 .m3u 订阅源列表
          const isHlsPlaylist =
            targetPath.endsWith('.m3u8') ||
            contentType.toLowerCase().includes('vnd.apple.mpegurl')

          if (isHlsPlaylist && upstream.ok) {
            if (contentType) res.setHeader('Content-Type', contentType)
            const text = await upstream.text()
            const base = upstream.url || target
            const rewritten = text
              .split(/\r?\n/)
              .map((line) => {
                const trimmed = line.trim()
                if (!trimmed || trimmed.startsWith('#')) {
                  return line.replace(/URI="([^"]+)"/g, (_m, uri) => {
                    try {
                      const abs = new URL(uri, base).toString()
                      const q = new URLSearchParams({ url: abs, ua })
                      if (ref) q.set('ref', ref)
                      return `URI="/api/proxy?${q.toString()}"`
                    } catch {
                      return `URI="${uri}"`
                    }
                  })
                }
                try {
                  const abs = new URL(trimmed, base).toString()
                  const q = new URLSearchParams({ url: abs, ua })
                  if (ref) q.set('ref', ref)
                  return `/api/proxy?${q.toString()}`
                } catch {
                  return line
                }
              })
              .join('\n')
            res.end(rewritten)
            return
          }

          const rawBuf = Buffer.from(await upstream.arrayBuffer())
          // 自动解压 .xml.gz 等 gzip 节目单
          if (targetPath.endsWith('.gz')) {
            try {
              const unzipped = gunzipSync(rawBuf)
              res.setHeader('Content-Type', 'application/xml; charset=utf-8')
              res.end(unzipped)
              return
            } catch {
              // fallback to raw buffer if not gzipped
            }
          }
          if (contentType) res.setHeader('Content-Type', contentType)
          res.end(rawBuf)
        } catch (err) {
          res.statusCode = 502
          res.setHeader('Access-Control-Allow-Origin', '*')
          res.end(err instanceof Error ? err.message : 'Proxy error')
        }
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), nexusDevProxyPlugin()],
  server: {
    port: 5173,
    strictPort: true,
  },
})
