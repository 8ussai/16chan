import { expect, test } from '@playwright/test'
import { sql, POSTING_TOPIC } from './database.ts'

const INSULT = 'يا ابن الكلب يا شرموط'

test('posts a thread, replies to it, and is stopped by the rules', async ({ page }) => {
  test.setTimeout(60_000)

  await page.goto('/')
  await page.getByRole('main').getByRole('link', { name: 'قسم النشر' }).click()

  // A new thread opens after posting.
  await page.getByText('موضوع جديد').click()
  await page.getByLabel('العنوان').fill('من سيفوز اليوم؟')
  await page.getByLabel('النص').fill('السطر الأول\nالسطر الثاني')
  await page.getByRole('button', { name: 'انشر الموضوع' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'من سيفوز اليوم؟' })).toBeVisible({ timeout: 15_000 }) // the model can be slow
  await expect(page).toHaveURL(new RegExp(`/${POSTING_TOPIC}/\\d+$`))
  const id = page.url().split('/').at(-1)

  // A reply appears under the thread, and the form is empty again.
  const form = page.getByRole('form', { name: 'رد جديد' })
  const text = form.getByLabel('اكتب ردًا')
  const send = form.getByRole('button', { name: 'انشر الرد' })
  const replies = page.getByRole('main').getByRole('listitem')
  await text.fill('أتوقع مباراة رائعة')
  await send.click()
  await expect(replies).toHaveText([/أتوقع مباراة رائعة/])
  await expect(text).toHaveValue('')

  // Posting again right away is too fast, and the text stays.
  await text.fill(INSULT)
  await send.click()
  await expect(form.getByRole('alert')).toHaveText(/أنت تنشر بسرعة\. حاول بعد .+/)
  await expect(text).toHaveValue(INSULT)

  // A reply from another visitor appears without reloading the page.
  sql(`INSERT INTO replies (thread_id, body) VALUES (${id}, 'رد من زائر آخر')`)
  await expect(replies).toHaveText([/أتوقع مباراة رائعة/, /رد من زائر آخر/], { timeout: 20_000 })

  // RaqeebNet rejects the insult, and it is not saved.
  await expect(async () => {
    await send.click()
    await expect(form.getByRole('alert')).toHaveText(/سبّ وشتم/, { timeout: 2_000 })
  }).toPass({ timeout: 20_000, intervals: [3_000] })
  await expect(text).toHaveValue(INSULT)

  await page.reload()
  await expect(replies).toHaveText([/أتوقع مباراة رائعة/, /رد من زائر آخر/])
})
