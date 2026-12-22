import { test, expect } from '@playwright/test'
import { gzipSync } from 'node:zlib'
import { catalog, serve } from './fixture.mjs'

function archive() {
  const data = catalog(10_000)
  const places = ['Slabada', 'Merkinė', 'Rumšiškės', 'Dusetos', 'Aukštadvaris']
  const singers = ['Ona', 'Jonas', 'Marija', 'Antanina', 'Petras']
  const titles = ['Rūta', 'Gegutė raiboji', 'Vai tu rugeli', 'Ant kalno mūrai', 'Augo girioj ąžuolėlis']
  data.performers = Array.from({ length: 500 }, (_, i) => ({
    id: i + 1, name: singers[i % singers.length] + ' ' + i,
    birthYear: 1870 + i % 60, residence: places[i % places.length], photoUrl: null,
  }))
  data.albums = Array.from({ length: 250 }, (_, i) => ({
    id: i + 1, title: 'Lietuvių dainos ' + i, description: 'Folklorinių dainų rinkinys',
    songIds: Array.from({ length: 40 }, (_, track) => i * 40 + track + 1),
  }))
  data.songs.forEach((s, i) => {
    s.performerId = i % data.performers.length + 1
    s.recordingPlace = places[(i * 3) % places.length]
    s.title = titles[i % titles.length] + ' ' + i
    s.lyrics = s.title + '\n' + Array.from({ length: 12 + i % 15 }, (_, j) =>
      titles[(i + j) % titles.length] + ', žalioj pievoj gieda paukštis ' + i).join('\n')
  })
  return data
}

test('warm local search on a 10,000-song archive', { tag: '@benchmark' }, async ({ context, page }) => {
  test.setTimeout(60_000)
  const data = archive()
  const server = await serve(context, data)
  console.log('Snapshot: ' + server.data.manifest.size + ' bytes, gzip ' + gzipSync(server.data.body).length)
  await page.setViewportSize({ width: 390, height: 844 })
  const cdp = await context.newCDPSession(page)
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
  await page.goto('/dainos')
  await expect(page.locator('.songs.entry')).toHaveCount(20, { timeout: 20_000 })
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  const worker = page.workers()[0]
  const indexing = await worker.evaluate(() => {
    const handler = self.onmessage
    self.searchTimes = []
    self.onmessage = event => {
      const start = performance.now()
      handler(event)
      if (event.data.type === 'search') self.searchTimes.push(performance.now() - start)
    }
    return performance.getEntriesByName('catalog-index')[0].duration
  })
  console.log('Indexing: ' + indexing.toFixed(1) + ' ms')
  const queries = data.songs.slice(9020, 9075).map((song, n) => ({
    expected: song.title,
    query: n % 2 ? song.title.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '') : 'žodžiai:"paukštis ' + (9020 + n) + '"',
  }))
  const samples = await page.evaluate(async queries => {
    const input = document.getElementById('query')
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
    const timings = []
    for (const [n, { expected, query }] of queries.entries()) {
      // Start each input after the previous results have actually painted.
      await new Promise(resolve => requestAnimationFrame(resolve))
      const updated = new Promise(resolve => {
        const observer = new MutationObserver(() => {
          if (document.querySelector('.songs.entry strong')?.textContent === expected) {
            observer.disconnect()
            requestAnimationFrame(() => resolve(performance.now()))
          }
        })
        observer.observe(document.querySelector('.catalog'), { childList: true, subtree: true, characterData: true })
      })
      const start = performance.now()
      set.call(input, query)
      input.dispatchEvent(new Event('input', { bubbles: true }))
      const end = await updated
      if (n >= 5) timings.push(end - start)
    }
    return timings.sort((a, b) => a - b)
  }, queries)
  const searches = await worker.evaluate(() => self.searchTimes.slice(5).sort((a, b) => a - b))
  expect(searches).toHaveLength(50)
  console.log('Worker search p95 ' + searches[Math.ceil(searches.length * .95) - 1].toFixed(1) + ' ms')
  const p95 = samples[Math.ceil(samples.length * .95) - 1]
  console.log('Warm input to results frame, 4x slowdown, 50 queries, p95 ' + p95.toFixed(1) + ' ms')
  expect(server.requests).toHaveLength(2)
})
