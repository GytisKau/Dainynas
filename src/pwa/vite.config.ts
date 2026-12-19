import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss(), {
    name: 'catalog-headers',
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = req.url?.split('?')[0] ?? ''
        if (/^\/catalog\/[a-f0-9]{64}\.json$/.test(path)) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable')
        } else if (path === '/catalog/latest.json' || path === '/sw.js') {
          res.setHeader('Cache-Control', 'no-cache')
        }
        next()
      })
    },
  }],
})
