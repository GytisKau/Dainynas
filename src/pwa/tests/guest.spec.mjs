import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

async function loaded(page) {
  await page.getByRole('button', { name: 'Meniu', exact: true }).click()
  await expect(page.getByText('Pasiekiama be interneto')).toBeVisible()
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
  const data = await request.get(url)
  expect(data.headers()['cache-control']).toContain('immutable')
  expect((await data.json()).schemaVersion).toBe(1)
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
