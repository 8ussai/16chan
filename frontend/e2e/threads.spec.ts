import { expect, test } from '@playwright/test'
import { sql, TEST_TOPIC } from './database.ts'

test('reads a topic: feed, load more, then a thread', async ({ page }) => {
  await page.goto(`/${TEST_TOPIC}`)
  await expect(page.getByRole('heading', { level: 1, name: 'قسم الفحص' })).toBeVisible()

  const titles = page.getByRole('main').getByRole('heading', { level: 2 })
  await expect(titles).toHaveCount(20)
  await expect(titles.first()).toHaveText('الموضوع الأحدث')

  await page.getByRole('button', { name: 'عرض المزيد' }).click()
  await expect(titles).toHaveCount(22)
  await expect(titles.last()).toHaveText('موضوع رقم 22')
  await expect(page.getByRole('button', { name: 'عرض المزيد' })).toHaveCount(0)
  await expect(page.getByText('موضوع منتهٍ')).toHaveCount(0)

  await page.getByRole('link', { name: 'الموضوع الأحدث' }).click()
  await expect(page).toHaveURL(new RegExp(`/${TEST_TOPIC}/\\d+$`))
  await expect(page.getByRole('heading', { level: 1, name: 'الموضوع الأحدث' })).toBeVisible()
  await expect(page.getByText('<b>السطر الثاني</b>')).toBeVisible()

  const replies = page.getByRole('region', { name: 'ردان' }).getByRole('article')
  await expect(replies).toHaveCount(2)
  await expect(replies.first()).toContainText('الرد رقم 1')

  // Long text without spaces must not make the page scroll sideways.
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(overflow).toBe(0)
})

test('an expired thread does not open, even with its direct link', async ({ page }) => {
  const id = sql(`
    SELECT th.id FROM threads th JOIN topics t ON t.id = th.topic_id
    WHERE t.slug = '${TEST_TOPIC}' AND th.title = 'موضوع منتهٍ'`)
  expect(id).toMatch(/^\d+$/)

  await page.goto(`/${TEST_TOPIC}/${id}`)
  await expect(page.getByText('هذا الموضوع اختفى أو غير موجود')).toBeVisible()

  await page.getByRole('link', { name: 'العودة إلى القسم' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'قسم الفحص' })).toBeVisible()
})

test('the footer shows the total number of posts', async ({ page }) => {
  // The answer the page itself got, because other tests add posts at the same time.
  const answer = page.waitForResponse('**/api/stats')
  await page.goto('/')
  const { total_posts } = (await (await answer).json()) as { total_posts: number }

  expect(total_posts).toBeGreaterThanOrEqual(25)
  await expect(page.getByRole('contentinfo')).toContainText(`إجمالي المنشورات: ${total_posts.toLocaleString('en')}`)
})
