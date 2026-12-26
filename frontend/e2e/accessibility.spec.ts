import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { TEST_TOPIC } from './database.ts'

/** Checks contrast, labels, headings and more, and that the page never scrolls sideways. */
async function checkPage(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze()
  const problems = violations.map(({ id, nodes }) => `${id}: ${nodes.map((node) => node.target).join(', ')}`)
  expect.soft(problems).toEqual([])

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect.soft(overflow).toBe(0)
}

test('every page is accessible', async ({ page }) => {
  const title = page.getByRole('heading', { level: 1 })

  await page.goto('/')
  await expect(page.getByRole('main').getByRole('link', { name: 'قسم الفحص' })).toBeVisible()
  await checkPage(page)

  await page.goto(`/${TEST_TOPIC}`)
  await expect(title).toHaveText('قسم الفحص')
  await checkPage(page)

  // The form, with both errors.
  await page.getByText('موضوع جديد').click()
  await page.getByRole('button', { name: 'انشر الموضوع' }).click()
  await expect(page.getByRole('alert')).toHaveCount(2)
  await checkPage(page)

  await page.getByRole('link', { name: 'الموضوع الأحدث' }).click()
  await expect(title).toHaveText('الموضوع الأحدث')
  await checkPage(page)

  await page.goto('/a/b/c')
  await expect(title).toHaveText('هذه الصفحة غير موجودة')
  await checkPage(page)
})

test('every page fits the smallest phones', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('/')
  await expect(page.getByRole('main').getByRole('link', { name: 'قسم الفحص' })).toBeVisible()
  await checkPage(page)

  await page.goto(`/${TEST_TOPIC}`)
  await page.getByText('موضوع جديد').click()
  await checkPage(page)

  await page.getByRole('link', { name: 'الموضوع الأحدث' }).click()
  await expect(page.getByRole('form')).toBeVisible()
  await checkPage(page)
})

test('a thread can be opened and answered with only the keyboard', async ({ page }) => {
  await page.goto(`/${TEST_TOPIC}`)
  const thread = page.getByRole('link', { name: 'الموضوع الأحدث' })
  await expect(thread).toBeVisible()

  await page.keyboard.press('Tab')
  await expect(page.getByRole('link', { name: 'انتقل إلى المحتوى' })).toBeFocused()
  await page.keyboard.press('Enter')

  // Tab passes the new thread button, then reaches the first thread.
  await page.keyboard.press('Tab')
  await expect(page.locator('summary')).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(thread).toBeFocused()
  await page.keyboard.press('Enter')

  await expect(page.getByRole('heading', { level: 1, name: 'الموضوع الأحدث' })).toBeVisible()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('main').getByRole('link', { name: 'قسم الفحص' })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: 'أضف ردًا' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByLabel('اكتب ردًا')).toBeFocused()
})
