import { test, expect } from '@playwright/test'
import { catalog, serve } from './fixture.mjs'

test('warm local search on a 10,000-song archive', async ({ context, page }) => {
  test.setTimeout(60_000)
  const data = catalog(10_000)
  const server = await serve(context, data)
  await page.setViewportSize({ width: 390, height: 844 })
  const cdp = await context.newCDPSession(page)
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
  await page.goto('/dainos')
  await expect(page.locator('.songs.entry')).toHaveCount(20, { timeout: 20_000 })
  const samples = await page.evaluate(async () => {
    const input = document.getElementById('query')
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
    const timings = []
    for (let n = 0; n < 55; n++) {
      const expected = 'Rūta ' + (9020 + n)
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
      set.call(input, n % 2 ? 'ruta ' + (9020 + n) : 'žodžiai:"paukštis ' + (9020 + n) + '"')
      input.dispatchEvent(new Event('input', { bubbles: true }))
      const end = await updated
      if (n >= 5) timings.push(end - start)
    }
    return timings.sort((a, b) => a - b)
  })
  const p95 = samples[Math.ceil(samples.length * .95) - 1]
  console.log('Warm input to results frame, 4x slowdown, 50 queries, p95 ' + p95.toFixed(1) + ' ms')
  expect(server.requests).toHaveLength(2)
  expect(p95).toBeLessThan(100)
})
