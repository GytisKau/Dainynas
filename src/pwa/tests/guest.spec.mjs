import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

async function loaded(page) {
  await page.getByRole('button', { name: 'Meniu', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Atnaujinti katalogą' }))
    .toHaveAccessibleDescription(/Pasiekiama be interneto/)
  await page.keyboard.press('Escape')
  await expect(page.getByText('Pasiekiama be interneto')).toBeHidden()
}
const query = page => page.getByRole('combobox', { name: 'Paieška kataloge' })

test('static catalog supports conditional checks and long-lived snapshots', async ({ request }) => {
  const pointer = await request.get('/catalog/latest.json')
  expect(pointer.headers()['cache-control']).toContain('no-cache')
  const etag = pointer.headers().etag
  expect(etag).toBeTruthy()
  const check = await request.get('/catalog/latest.json', { headers: { 'If-None-Match': etag } })
  expect(check.status()).toBe(304)
  const { url } = await pointer.json()
  const data = await request.get(url, { headers: { 'Accept-Encoding': 'gzip' } })
  expect(data.headers()['cache-control']).toContain('immutable')
  expect(data.headers()['content-encoding']).toBe('gzip')
  expect((await data.json()).schemaVersion).toBe(1)
  const absent = await request.get('/catalog/' + '0'.repeat(64) + '.json', { headers: { Accept: 'text/html' } })
  expect(absent.status()).toBe(404)
})

test('offline searches stay separate and copied detail links preserve the original section', async ({ context, page }) => {
  const requests = []
  context.on('request', request => {
    if (/\/(catalog|api)\//.test(request.url())) requests.push(request.url())
  })
  await page.goto('/albumai')
  await loaded(page)
  await context.setOffline(true)
  const tab = name => page.getByRole('link', { name, exact: true })
  for (const [name, placeholder, labels] of [
    ['Albumai', 'Ieškoti albumų…', ['albumas:']],
    ['Pateikėjai', 'Ieškoti pateikėjų…', ['pateikėjas:', 'metai:', 'vieta:']],
    ['Dainos', 'Ieškoti dainų…', ['pateikėjas:', 'metai:', 'vieta:', 'albumas:', 'žodžiai:']],
  ]) {
    await tab(name).click()
    await expect(query(page)).toHaveAttribute('placeholder', placeholder)
    await expect(query(page)).toHaveValue('')
    await page.getByRole('button', { name: 'Filtrai' }).click()
    await expect(page.locator('#choices li strong')).toHaveText(labels)
    await page.keyboard.press('Escape')
    await query(page).fill('Grigaliuniene')
    await expect(tab(name)).toHaveAttribute('aria-current', 'page')
    if (name === 'Albumai') await expect(page.getByText('Nieko nerasta')).toBeVisible()
    else await expect(page.locator('.group-heading')).toHaveText([name + (name === 'Dainos' ? ' 3' : ' 1')])
  }
  await query(page).fill('vieta:Slabada')
  await expect(page.getByRole('listbox')).toBeVisible()
  await query(page).press('Escape')
  await page.locator('select').selectOption('name')
  await expect(page).toHaveURL(/sort=name/)
  const resultsUrl = page.url()
  await page.locator('.entry').first().click()
  await expect(page.locator('.lyrics')).toBeVisible()
  await page.locator('.facts a').click()
  await expect(page.locator('.detail h1')).toHaveText('Ona Grigaliūnienė')
  const copied = await context.newPage()
  await copied.goto(page.url())
  await copied.locator('.back').first().click()
  await expect(copied).toHaveURL(resultsUrl)
  await expect(query(copied)).toHaveValue('vieta:Slabada')
  await expect(copied.locator('select')).toHaveValue('name')
  await expect(copied.locator('.entry')).toHaveCount(3)
  expect(requests).toHaveLength(2)
})

test('installed app searches and opens deep links offline', async ({ context, page }, info) => {
  const requests = []
  context.on('request', r => {
    if (/\/(catalog|api)\//.test(r.url())) requests.push(r.url())
  })
  page.on('pageerror', e => { throw e })
  await page.goto('/')
  await loaded(page)
  await expect(page).toHaveURL('/dainos')
  await expect(page.locator('.entry.songs')).toHaveCount(7)
  await page.screenshot({ path: info.outputPath('desktop.png'), fullPage: true })
  expect(requests).toHaveLength(2)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.screenshot({ path: info.outputPath('mobile.png') })
  await expect(page.locator('body')).toHaveJSProperty('scrollWidth', 390)
  const audit = await new AxeBuilder({ page }).analyze()
  expect.soft(audit.violations.map(v => [v.id, v.nodes.map(n => n.target)])).toEqual([])

  await page.emulateMedia({ colorScheme: 'dark' })
  await page.setViewportSize({ width: 320, height: 640 })
  await page.reload()
  await loaded(page)
  await expect(page.locator('body')).toHaveJSProperty('scrollWidth', 320)
  await page.screenshot({ path: info.outputPath('compact-dark.png') })
  await page.getByRole('button', { name: 'Filtrai' }).click()
  await query(page).press('ArrowDown')
  await query(page).press('Enter')
  await expect(query(page)).toHaveValue('pateikėjas:')
  await page.getByRole('option', { name: /Ona Grigaliūnienė/ }).click()
  await expect(page.locator('.entry.songs')).toHaveCount(3)
  await page.getByRole('button', { name: /Pašalinti filtrą/ }).click()
  await query(page).pressSequentially('pateikejas:"Ona Grigaliuniene" metai:1965')
  await expect(query(page)).toHaveValue('pateikejas:"Ona Grigaliuniene" metai:1965')
  await expect(page.locator('.entry.songs')).toHaveCount(3)
  await page.getByText('Oi, aš pavirsiu', { exact: true }).click()
  await expect(page.locator('.lyrics')).toContainText('gegute raibąja')
  await page.getByText('Grįžti į katalogą').click()
  await expect(query(page)).toHaveValue('pateikejas:"Ona Grigaliuniene" metai:1965')
  expect(requests).toHaveLength(2)

  await context.setOffline(true)
  await page.close()
  const offline = await context.newPage()
  await offline.goto('/albumai/1')
  await expect(offline.locator('.entry strong')).toHaveText([
    'Oi, aš pavirsiu', 'Siuntė mani motinėla', 'Ty ant kalna, ant kranta', 'Vai tu rugeli',
  ])
  await offline.goto('/pateikejai/1')
  await expect(offline.locator('.entry.songs')).toHaveCount(3)
  await offline.goto('/')
  await expect(offline).toHaveURL('/dainos')
  await query(offline).fill('zodziai:"gegute raibaja"')
  await expect(offline.locator('.entry strong')).toHaveText(['Oi, aš pavirsiu'])
  await offline.locator('.entry').click()
  await expect(offline.locator('.lyrics')).toContainText('gegute raibąja')
  expect(requests).toHaveLength(2)
})
