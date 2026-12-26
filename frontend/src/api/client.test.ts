import { expect, test, vi } from 'vitest'
import { answerFetch, breakFetch } from '../test/fetch.ts'
import { ApiError, getThread, getTopics, getTopicThreads, getTotalPosts } from './client.ts'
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
