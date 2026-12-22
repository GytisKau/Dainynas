import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'

const proxy = { '/api': process.env.DAINYNAS_SERVER || 'http://127.0.0.1:5180' }

export default defineConfig({
  server: { proxy },
  preview: { proxy },
  plugins: [react(), tailwindcss(), {
    name: 'catalog-headers',
    configurePreviewServer(server) {
      const directory = resolve(server.config.root, server.config.build.outDir, 'catalog')
      server.middlewares.use((req, res, next) => {
        const path = req.url?.split('?')[0] ?? ''
        const snapshot = /^\/catalog\/[a-f0-9]{64}\.json$/.test(path)
        if (path.startsWith('/catalog/') && ((!snapshot && path !== '/catalog/latest.json')
          || !existsSync(resolve(directory, path.slice('/catalog/'.length))))) {
          res.statusCode = 404
          res.end()
          return
        }
        if (snapshot) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable')
          res.setHeader('Vary', 'Accept-Encoding')
        } else if (['/catalog/latest.json', '/sw.js', '/manifest.json', '/index.html'].includes(path)) {
          res.setHeader('Cache-Control', 'no-cache')
        }
        next()
      })
    },
  }],
})
