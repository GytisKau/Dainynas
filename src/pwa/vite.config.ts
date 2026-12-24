import { defineConfig, type Connect } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { existsSync, readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { resolve } from 'node:path'

const proxy = { '/api': process.env.DAINYNAS_SERVER || 'http://127.0.0.1:5180' }

// Serve the live catalog independently of the replaceable app build in dist.
// A standalone preview of an exported site can still use its packaged copy.
function catalog(root: string, preview = false): Connect.NextHandleFunction {
  const live = resolve(root, 'public/catalog')
  const directory = process.env.DAINYNAS_CATALOG_DIRECTORY || process.env.Catalog__Directory ||
    (preview && !existsSync(resolve(live, 'latest.json')) ? resolve(root, 'dist/catalog') : live)
  return (req, res, next) => {
    const path = req.url?.split('?')[0] ?? ''
    if (!path.startsWith('/catalog/')) {
      if (['/sw.js', '/manifest.json', '/index.html'].includes(path)) res.setHeader('Cache-Control', 'no-cache')
      return next()
    }
    const snapshot = /^\/catalog\/[a-f0-9]{64}\.json$/.test(path)
    if ((!snapshot && path !== '/catalog/latest.json') || !['HEAD', 'GET'].includes(req.method ?? '')) {
      res.statusCode = 404
      return res.end()
    }
    const file = resolve(directory, path.slice('/catalog/'.length))
    const gzip = snapshot && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '') && existsSync(file + '.gz')
    try {
      const body = readFileSync(gzip ? file + '.gz' : file)
      const etag = '"' + createHash('sha256').update(body).digest('hex') + '"'
      res.setHeader('ETag', etag)
      res.setHeader('Cache-Control', snapshot ? 'public, max-age=31536000, immutable' : 'no-cache')
      res.setHeader('Content-Type', 'application/json')
      if (snapshot) res.setHeader('Vary', 'Accept-Encoding')
      if (req.headers['if-none-match'] === etag) {
        res.statusCode = 304
        return res.end()
      }
      if (gzip) res.setHeader('Content-Encoding', 'gzip')
      res.setHeader('Content-Length', body.length)
      res.end(req.method === 'HEAD' ? undefined : body)
    } catch (error) {
      res.statusCode = (error as NodeJS.ErrnoException).code === 'ENOENT' ? 404 : 500
      res.end()
    }
  }
}

export default defineConfig({
  server: { proxy, watch: { ignored: ['**/public/catalog/**'] } },
  preview: { proxy },
  plugins: [react(), tailwindcss(), {
    name: 'live-catalog',
    configureServer(server) { server.middlewares.use(catalog(server.config.root)) },
    configurePreviewServer(server) { server.middlewares.use(catalog(server.config.root, true)) },
  }],
})
