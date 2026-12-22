import { test, expect } from '@playwright/test'

async function checkTheme(page) {
  const issues = await page.evaluate(() => {
    const errors = []
    for (const element of document.querySelectorAll('html,body,body *')) {
      const style = getComputedStyle(element)
      if (style.fontFamily !== 'system-ui') errors.push([element.tagName, style.fontFamily])
      for (const pseudo of [null, '::before', '::after']) {
        const { backgroundColor } = getComputedStyle(element, pseudo)
        const [r, g, b] = backgroundColor.match(/\d+/g)
        if (r !== g || g !== b) errors.push([element.tagName, backgroundColor])
      }
    }
    return errors
  })
  expect(issues).toEqual([])
}

test('system font and neutral surfaces on both color schemes', async ({ page }) => {
  await page.goto('/')
  const tabs = page.locator('.catalog-tabs')
  await expect(page.locator('.entry').first()).toBeVisible()
  await expect(tabs).toHaveCSS('position', 'static')
  await expect(page.locator('.tools h1')).toHaveText('Lietuvių dainų archyvas')
  expect((await page.locator('.tools h1').boundingBox()).height).toBeGreaterThan(30)
  for (const colorScheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme })
    await page.getByRole('button', { name: 'Filtrai' }).click()
    await expect(page.getByRole('listbox')).toBeVisible()
    await page.getByRole('option').first().hover()
    await checkTheme(page)
    await page.keyboard.press('Escape')
  }
  await page.locator('.entry.songs').first().click()
  await expect(page.locator('.lyrics')).toBeVisible()
  await expect(tabs).toBeHidden()
  await checkTheme(page)
})

test.describe('mobile catalog', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } })

  test('compact search and reachable tabs, including at the end of the list', async ({ page }) => {
    await page.goto('/')
    const tabs = page.getByRole('navigation', { name: 'Katalogas' })
    const links = tabs.getByRole('link')
    await expect(links).toHaveText(['Dainos', 'Pateikėjai', 'Albumai'])
    for (const width of [320, 390, 660]) {
      await page.setViewportSize({ width, height: 640 })
      await page.evaluate(() => window.scrollTo(0, 0))
      const search = await page.locator('.searchbox').boundingBox()
      expect(search.y + search.height).toBeLessThanOrEqual(100)
      expect((await page.locator('.tools h1').boundingBox()).height).toBeLessThanOrEqual(1)
      await expect(tabs).toHaveCSS('position', 'fixed')
      const box = await tabs.boundingBox()
      expect(box.y + box.height).toBe(640)
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
      expect(await tabs.boundingBox()).toEqual(box)
      const last = await page.locator('.entry').last().boundingBox()
      expect(last.y + last.height).toBeLessThanOrEqual(box.y)
      await expect(page.locator('body')).toHaveJSProperty('scrollWidth', width)
    }
    await page.setViewportSize({ width: 390, height: 844 })
    for (const [index, path] of [[1, '/pateikejai'], [2, '/albumai'], [0, '/dainos']]) {
      await links.nth(index).tap()
      await expect(page).toHaveURL(path)
      await expect(links.nth(index)).toHaveAttribute('aria-current', 'page')
    }
    await page.locator('#query').fill('metai:1965')
    await expect(page.locator('.entry.songs')).toHaveCount(3)
    await page.locator('.entry').first().tap()
    await expect(links.first()).toHaveAttribute('aria-current', 'location')
    await links.first().tap()
    await expect(page.locator('#query')).toHaveValue('metai:1965')
    await checkTheme(page)
  })
})

test('tab fade and forward/back detail slides start with content and respect reduced motion', async ({ page }) => {
  await page.addInitScript(() => {
    window.motion = []
    document.addEventListener('animationstart', e => {
      if (!e.animationName.startsWith('catalog-')) return
      window.motion.push([e.animationName, e.pseudoElement.split('(')[0], !!document.querySelector('.lyrics, .entry')])
    })
  })
  await page.goto('/albumai')
  await page.locator('.catalog-tabs a').first().click()
  await expect.poll(() => page.evaluate(() => window.motion)).toContainEqual(['catalog-list-enter', '::view-transition-new', true])
  await page.locator('.entry').first().click()
  await expect(page.locator('.lyrics')).toBeVisible()
  await expect.poll(() => page.evaluate(() => window.motion)).toContainEqual(['catalog-detail-slide', '::view-transition-new', true])
  await page.goBack()
  await expect.poll(() => page.evaluate(() => window.motion)).toContainEqual(['catalog-detail-slide', '::view-transition-old', true])
  await expect(page.locator('main')).toBeFocused()
  // The list fade starts after the outgoing detail slide. Finish both before measuring reduced motion.
  await page.evaluate(async () => { await document.activeViewTransition?.finished })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.evaluate(() => { window.motion = [] })
  await page.locator('.entry').first().click()
  await expect(page.locator('.lyrics')).toBeVisible()
  await page.locator('.back').first().click()
  await expect(page.locator('.entry').first()).toBeVisible()
  expect(await page.evaluate(() => window.motion)).toEqual([])
})
