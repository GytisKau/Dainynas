import { generateSW } from 'workbox-build'
import { readFile, readdir } from 'node:fs/promises'
import { gunzipSync } from 'node:zlib'
import { parseManifest, decodeCatalog } from './src/catalog.ts'

// The data worker owns the catalog. Only a complete, matching app shell is precached.
const manifest = parseManifest(JSON.parse(await readFile('dist/catalog/latest.json', 'utf8')))
const bytes = await readFile('dist' + manifest.url)
await decodeCatalog(manifest, bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length))
if (!gunzipSync(await readFile('dist' + manifest.url + '.gz')).equals(bytes)) {
  throw new Error('Compressed and uncompressed catalog snapshots differ')
}
const allowed = new Set(['latest.json', manifest.revision + '.json', manifest.revision + '.json.gz'])
for (const name of await readdir('dist/catalog')) {
  if (!allowed.has(name)) throw new Error('Unexpected public catalog file: ' + name)
}
const { warnings } = await generateSW({
  globDirectory: 'dist',
  globPatterns: ['index.html', 'manifest.json', 'favicon-32.png', 'icons/*.png', 'assets/*.{js,css,svg,woff2}'],
  swDest: 'dist/sw.js',
  navigateFallback: '/index.html',
  navigateFallbackDenylist: [/^\/(?:catalog|api|assets)\//],
  cleanupOutdatedCaches: true,
  sourcemap: false,
})
if (warnings.length) throw new Error(warnings.join('\n'))
