import { expect, test } from '@playwright/test'

test('opens in Arabic, right to left', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })

  await page.goto('/')

  await expect(page).toHaveTitle('16chan')
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page.locator('body')).toHaveCSS('direction', 'rtl')
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(15, 27, 61)')

  // Right to left: the logo is on the right half of the screen.
  const logo = await page.getByRole('link', { name: /16chan/ }).boundingBox()
  expect(logo!.x).toBeGreaterThan(page.viewportSize()!.width / 2)

  expect(errors).toEqual([])
})

test('loads the Arabic font and never scrolls sideways', async ({ page }) => {
  await page.goto('/')

  const fontLoaded = await page.evaluate(async () => {
    const fonts = await document.fonts.load('16px "IBM Plex Sans Arabic"', 'مرحبا')
    return fonts.length > 0
  })
  expect(fontLoaded).toBe(true)

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(overflow).toBe(0)
})
