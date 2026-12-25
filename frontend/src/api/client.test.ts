import { expect, test, vi } from 'vitest'
import { answerFetch, breakFetch } from '../test/fetch.ts'
import { ApiError, getTopics } from './client.ts'
import { errorMessage } from './errorMessage.ts'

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
