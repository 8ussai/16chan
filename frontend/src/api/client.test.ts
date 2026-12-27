import { expect, test, vi } from 'vitest'
import { answerFetch, breakFetch } from '../test/fetch.ts'
import {
  ApiError,
  createReply,
  createThread,
  getThread,
  getTopics,
  getTopicThreads,
  getTotalPosts,
  uploadImage,
} from './client.ts'
import { errorMessage, isNotFound } from './errorMessage.ts'

const football = { slug: 'football', name: 'كرة القدم', description: 'رياضة' }

test('returns the topics', async () => {
  const fetch = answerFetch(200, { topics: [football] })
  await expect(getTopics()).resolves.toEqual([football])
  expect(fetch).toHaveBeenCalledWith('/api/topics', expect.anything())
})

test('uses the error code sent by the server', async () => {
  answerFetch(429, { error: 'rate_limited' })
  await expect(getTopics()).rejects.toMatchObject({ code: 'rate_limited', status: 429 })
})

test.each([
  { name: 'error page', status: 502, body: '<html>Bad gateway</html>' },
  { name: 'empty answer', status: 500, body: '' },
  { name: 'JSON without an error code', status: 500, body: {} },
  { name: 'broken JSON with status 200', status: 200, body: '{"topics":' },
])('treats a strange answer as an internal error: $name', async ({ status, body }) => {
  answerFetch(status, body)
  await expect(getTopics()).rejects.toMatchObject({ code: 'internal', status })
})

test('reports a lost connection', async () => {
  breakFetch()
  await expect(getTopics()).rejects.toMatchObject({ code: 'network' })
})

test('a cancelled request is not reported as a lost connection', async () => {
  const controller = new AbortController()
  controller.abort()
  vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(controller.signal.reason)
  await expect(getTopics(controller.signal)).rejects.toBe(controller.signal.reason)
})

test('has a different Arabic message for a lost connection', () => {
  expect(errorMessage(new ApiError('network', 0))).toContain('الاتصال')
  expect(errorMessage(new ApiError('internal', 500))).toContain('الخادم')
  expect(errorMessage(new ApiError('internal', 500))).not.toBe(errorMessage(new ApiError('network', 0)))
})

test('asks for one page of a topic', async () => {
  const page = { topic: football, threads: [], page: 2, has_more: false }
  const fetch = answerFetch(200, page)
  await expect(getTopicThreads('football', 2)).resolves.toEqual(page)
  expect(fetch).toHaveBeenCalledWith('/api/topics/football/threads?page=2', expect.anything())
})

test('text from the address bar can not change the API address', async () => {
  const fetch = answerFetch(400, { error: 'invalid_input', field: 'id' })
  await expect(getThread('../stats?x=1')).rejects.toMatchObject({ code: 'invalid_input' })
  expect(fetch).toHaveBeenCalledWith('/api/threads/..%2Fstats%3Fx%3D1', expect.anything())
})

test('returns the total number of posts', async () => {
  answerFetch(200, { total_posts: 123 })
  await expect(getTotalPosts()).resolves.toBe(123)
})

test.each([
  { code: 'not_found', status: 404, expected: true },
  { code: 'invalid_input', status: 400, expected: true },
  { code: 'internal', status: 500, expected: false },
  { code: 'network', status: 0, expected: false },
])('knows if the page does not exist: $code', ({ code, status, expected }) => {
  expect(isNotFound(new ApiError(code, status))).toBe(expected)
})

test('sends a new thread as JSON', async () => {
  const fetch = answerFetch(201, { id: 5 })
  await expect(createThread('football', 'عنوان', 'نص')).resolves.toEqual({ id: 5 })

  const [address, init] = fetch.mock.calls[0]
  expect(address).toBe('/api/topics/football/threads')
  expect(init).toMatchObject({ method: 'POST', headers: { 'Content-Type': 'application/json' } })
  expect(JSON.parse(String(init?.body))).toEqual({ title: 'عنوان', body: 'نص' })
})

test('sends a new reply as JSON', async () => {
  const fetch = answerFetch(201, { id: 9 })
  await expect(createReply(5, 'رد')).resolves.toEqual({ id: 9 })
  expect(fetch.mock.calls[0][0]).toBe('/api/threads/5/replies')
  expect(JSON.parse(String(fetch.mock.calls[0][1]?.body))).toEqual({ body: 'رد' })
})

test('uploads the file itself, and returns its id', async () => {
  const fetch = answerFetch(201, { id: 'abc', width: 40, height: 30 })
  const picture = new Blob(['jpeg'], { type: 'image/jpeg' })
  await expect(uploadImage(picture)).resolves.toBe('abc')
  expect(fetch.mock.calls[0]).toMatchObject([
    '/api/images',
    { method: 'POST', headers: { 'Content-Type': 'image/jpeg' }, body: picture },
  ])
})

test('reads the details of an error', async () => {
  answerFetch(400, { error: 'not_arabic', field: 'title' })
  await expect(createReply(5, 'x')).rejects.toMatchObject({ code: 'not_arabic', field: 'title' })

  answerFetch(422, { error: 'rejected', labels: ['insult'] })
  await expect(createReply(5, 'x')).rejects.toMatchObject({ code: 'rejected', labels: ['insult'] })

  answerFetch(429, { error: 'rate_limited' }, { 'Retry-After': '30' })
  await expect(createReply(5, 'x')).rejects.toMatchObject({ code: 'rate_limited', retryAfter: 30 })
})

test.each([
  ['invalid_input', {}, 'النص فارغ أو أطول من المسموح.'],
  ['not_arabic', {}, 'اكتب نصًا بالعربية.'],
  ['not_found', {}, 'لا يمكن النشر هنا، فقد اختفى الموضوع أو القسم.'],
  ['rejected', { labels: ['insult'] }, 'لم يُنشر النص، فقد يحتوي على: سبّ وشتم.'],
  ['rejected', { labels: ['insult', 'obscenity'] }, 'لم يُنشر النص، فقد يحتوي على: سبّ وشتم، فحش ومحتوى جنسي.'],
  ['rejected', { labels: ['new_label'] }, 'لم يُنشر النص لأنه يخالف القواعد.'],
  ['rate_limited', { retryAfter: 30 }, 'أنت تنشر بسرعة. حاول بعد 30 ثانية.'],
  ['rate_limited', {}, 'أنت تنشر بسرعة. انتظر قليلًا ثم حاول مرة أخرى.'],
  ['moderation_unavailable', {}, 'فحص النصوص والصور متوقف الآن، ولا يمكن النشر بدونه. حاول بعد قليل.'],
  ['invalid_input', { field: 'image_ids' }, 'حدثت مشكلة في الصور. احذفها ثم أضفها من جديد.'],
  ['invalid_image', {}, 'تعذر فتح هذه الصورة. اختر صورة أخرى.'],
  ['image_too_large', {}, 'هذه الصورة كبيرة جدًا. اختر صورة أصغر.'],
  ['image_rejected', {}, 'قد تخالف هذه الصورة القواعد. احذفها لتتمكن من النشر.'],
  ['image_expired', {}, 'لم تعد الصور محفوظة. احذفها ثم أضفها من جديد.'],
  ['internal', {}, 'حدثت مشكلة في الخادم. حاول بعد قليل.'],
  ['network', {}, 'تعذر الاتصال بالخادم. تحقق من اتصالك بالإنترنت.'],
])('has an Arabic message for %s %o', (code, details, expected) => {
  expect(errorMessage(new ApiError(code, 0, details))).toBe(expected)
})
