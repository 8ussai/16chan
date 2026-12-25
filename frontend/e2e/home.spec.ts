import { expect, test } from '@playwright/test'

type Topic = { slug: string; name: string; description: string }

test('shows the real topics and opens one', async ({ page, request }) => {
  const response = await request.get('/api/topics')
  expect(response.ok()).toBe(true)
  const { topics } = (await response.json()) as { topics: Topic[] }
  expect(topics.length).toBeGreaterThan(0)

  await page.goto('/')
  const links = page.getByRole('navigation', { name: 'الأقسام' }).getByRole('link')
  await expect(links).toHaveCount(topics.length)

  await links.first().click()
  await expect(page).toHaveURL(`/${topics[0].slug}`)
  await expect(page.getByRole('heading', { level: 1, name: topics[0].name })).toBeVisible()
})
