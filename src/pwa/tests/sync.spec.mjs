import { test, expect } from '@playwright/test'
import { catalog, snapshot, serve } from './fixture.mjs'

async function openMenu(page) {
  const button = page.getByRole('button', { name: 'Atnaujinti katalogą' })
  if (!await button.isVisible()) await page.getByRole('button', { name: 'Meniu' }).click()
  return button
}
async function ready(page) {
  await expect(await openMenu(page)).toHaveAccessibleDescription(/Pasiekiama be interneto/)
}
const refresh = async page => (await openMenu(page)).click()
const titles = page => page.locator('.songs.entry strong')

test('concurrent tabs share downloads and observe removals, additions and edits', async ({ context, page }) => {
  const server = await serve(context, catalog())
  const other = await context.newPage()
  await Promise.all([page.goto('/'), other.goto('/')])
  await Promise.all([ready(page), ready(other)])
  expect(server.requests).toHaveLength(2)
  await refresh(page)
  await expect.poll(() => server.requests.length).toBe(3)
  await ready(page)
  expect(server.requests.at(-1)).toBe('/catalog/latest.json')
  const changed = catalog(3)
  changed.albums = []
  changed.songs.shift()
  changed.songs[0].title = 'Pakeista'
  server.data = snapshot(changed)
  await refresh(page)
  for (const tab of [page, other]) {
    await expect(titles(tab)).toHaveText(['Pakeista', 'Rūta 2'])
    await tab.getByRole('button', { name: 'Meniu', exact: true }).click()
    await tab.getByRole('link', { name: 'Albumai', exact: true }).click()
    await expect(tab.getByText('Nieko nerasta')).toBeVisible()
    await tab.getByRole('link', { name: 'Dainos', exact: true }).click()
  }
  expect(server.requests).toHaveLength(5)
  await context.setOffline(true)
  await other.reload()
  await expect(titles(other)).toHaveText(['Pakeista', 'Rūta 2'])
})

test('failed first request, interrupted or invalid refresh, retry and offline recovery', async ({ page, context }) => {
  const server = await serve(context, catalog())
  server.interrupt = true
  await page.goto('/')
  const retry = page.getByRole('button', { name: 'Bandyti dar kartą' })
  await expect(page.getByRole('alert')).toContainText('Nepavyko atsisiųsti katalogo')
  await expect(page.locator('.toast')).toHaveCount(0)
  await expect(retry).toBeVisible()
  server.interrupt = false
  await retry.click()
  await ready(page)
  await expect(page.getByRole('alert')).toHaveCount(0)
  const broken = catalog(3)
  broken.songs[0].performerId = 9999
  const incompatible = snapshot(catalog(3))
  incompatible.manifest.schemaVersion++
  const incorrectSize = snapshot(catalog())
  incorrectSize.manifest.size++
  for (const [data, interrupt] of [
    [incompatible, false],
    [incorrectSize, false],
    [snapshot({ ...catalog(3), schemaVersion: 2 }), false],
    [snapshot('{'), false],
    [snapshot(broken), false],
    [{ ...snapshot(catalog(3)), body: '{' }, false],
    [snapshot(catalog(4)), true],
  ]) {
    server.data = data
    server.interrupt = interrupt
    await refresh(page)
    await expect(page.locator('.toast')).toContainText('Nepavyko atnaujinti katalogo')
    await expect(retry).toBeVisible()
    await expect(titles(page)).toHaveText(['Rūta 0', 'Rūta 1'])
    await page.getByRole('button', { name: 'Užverti pranešimą' }).click()
    await expect(page.locator('.toast')).toHaveCount(0)
  }
  await context.setOffline(true)
  await page.reload()
  await expect(titles(page)).toHaveText(['Rūta 0', 'Rūta 1'])
})

test('storage write abort keeps the committed offline copy', async ({ page, context }) => {
  const server = await serve(context, catalog())
  await page.goto('/')
  await ready(page)
  // Abort the real transaction after its first write. Chrome may cache a quota
  // allowance, so changing the quota through DevTools is not deterministic.
  await page.workers()[0].evaluate(() => {
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (...args) {
      const request = put.apply(this, args)
      if (this.name === 'snapshots') {
        request.addEventListener('success', () => this.transaction.abort())
      }
      return request
    }
  })
  server.data = snapshot(catalog(500))
  await refresh(page)
  await expect(page.locator('.toast')).toContainText('Nepavyko išsaugoti atnaujinimo')
  await expect(page.locator('.toast')).toContainText('Rodoma anksčiau išsaugota versija')
  await expect(titles(page)).toHaveCount(2)
  await context.setOffline(true)
  await page.reload()
  await expect(titles(page)).toHaveCount(2)
})

test('first download remains searchable in memory on quota error', async ({ context, page }) => {
  const server = await serve(context, catalog())
  server.beforeDownload = () => page.workers()[0].evaluate(() => {
    const transaction = IDBDatabase.prototype.transaction
    self.transactionBeforeQuota = transaction
    IDBDatabase.prototype.transaction = function (...args) {
      if (args[1] === 'readwrite') throw new DOMException('Storage full', 'QuotaExceededError')
      return transaction.apply(this, args)
    }
  })
  await page.goto('/')
  await expect(page.locator('.toast')).toContainText('Nepavyko išsaugoti katalogo')
  await expect(page.locator('.toast')).toContainText('tik šiame skirtuke')
  await page.locator('#query').fill('ruta 1')
  await expect(titles(page)).toHaveText(['Rūta 1'])
  await page.workers()[0].evaluate(() => { IDBDatabase.prototype.transaction = self.transactionBeforeQuota })
  await page.getByRole('button', { name: 'Bandyti dar kartą' }).click()
  await ready(page)
  expect(server.requests).toHaveLength(3)
  await context.setOffline(true)
  await page.reload()
  await expect(titles(page)).toHaveText(['Rūta 1'])
})

async function expire(page) {
  await page.evaluate(async () => {
    const req = indexedDB.open('dainynas-guest')
    const db = await new Promise(resolve => { req.onsuccess = () => resolve(req.result) })
    const tx = db.transaction('metadata', 'readwrite')
    const store = tx.objectStore('metadata')
    const record = store.get('public')
    record.onsuccess = () => store.put({ ...record.result, checked: Date.now() - 901_000 }, 'public')
    await new Promise(resolve => { tx.oncomplete = resolve })
    db.close()
  })
}

test('expired catalog checks on return, fresh catalog is reused', async ({ page, context }) => {
  const server = await serve(context, catalog())
  await page.goto('/')
  await ready(page)
  await expire(page)
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await expect.poll(() => server.requests.length).toBe(3)
  await ready(page)
  await page.reload()
  await ready(page)
  expect(server.requests).toHaveLength(3)
})

test('reconnection shares failed attempt time, with immediate manual retry', async ({ page, context }) => {
  const server = await serve(context, catalog())
  await page.goto('/')
  await ready(page)
  await context.setOffline(true)
  await expect(await openMenu(page)).toHaveAccessibleDescription(/Be interneto/)
  await expire(page)
  server.data = snapshot(catalog(3))
  server.interrupt = true
  await context.setOffline(false)
  await expect(await openMenu(page)).toHaveAccessibleDescription(/Atnaujinti nepavyko/)
  expect(server.requests).toHaveLength(4)
  await page.reload()
  await expect(titles(page)).toHaveCount(2)
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await expect(page.locator('.toast')).toContainText('Rodoma ankstesnė')
  server.interrupt = false
  await refresh(page)
  await expect(titles(page)).toHaveCount(3)
  expect(server.requests).toHaveLength(6)
})

test('a pending download never blocks local search, paging or another tab’s cold start', async ({ page, context }) => {
  const server = await serve(context, catalog(41))
  await page.goto('/')
  await ready(page)
  const { promise, resolve } = Promise.withResolvers()
  server.data = snapshot(catalog(3))
  server.beforeDownload = () => promise
  await refresh(page)
  try {
    await expect(await openMenu(page)).toHaveAccessibleDescription(/Atsiunčiamas/)
    await page.getByRole('button', { name: 'Meniu', exact: true }).click()
    await page.locator('#query').fill('ruta')
    await page.locator('select').selectOption('year')
    await expect(page).toHaveURL(/sort=year/)
    await page.getByRole('link', { name: 'Kitas puslapis' }).click()
    await expect(page.locator('.pages')).toHaveText('2 / 3')
    const other = await context.newPage()
    await other.goto('/dainos/41')
    await expect(other.locator('.detail h1')).toHaveText('Rūta 40')
    expect(server.requests).toHaveLength(4)
    resolve()
    await expect(other.locator('.detail h1')).toHaveText('Įrašo kataloge nėra')
    await expect(titles(page)).toHaveCount(3)
    expect(server.requests).toHaveLength(4)
  } finally {
    resolve()
  }
})
