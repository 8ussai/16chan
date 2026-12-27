import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { answerApi } from '../test/fetch.ts'
import type { Reply, Thread } from './client.ts'
import { useThread } from './useThread.ts'

const thread: Thread = {
  id: 7,
  topic_slug: 'football',
  title: 'عنوان',
  body: 'نص',
  reply_count: 1,
  created_at: '2026-12-25T10:00:00Z',
  last_activity_at: '2026-12-25T10:00:00Z',
  expires_at: '2026-12-27T10:00:00Z',
  images: [],
  image_position: null,
}
const later = { ...thread, expires_at: '2026-12-27T15:00:00Z' }
const reply = (id: number): Reply => ({
  id,
  thread_id: 7,
  body: `رد ${id}`,
  created_at: '2026-12-25T10:00:00Z',
  images: [],
  image_position: null,
})
const ids = (replies: Reply[]) => replies.map(({ id }) => id)

const answerThread = (replies: Reply[]) => answerApi({ '/api/threads/7': [200, { thread: later, replies }] })
const wait = (seconds: number) => act(() => vi.advanceTimersByTimeAsync(seconds * 1000))

function setHidden(hidden: boolean) {
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(hidden)
}

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

test('shows new replies and the new expiry time after 15 seconds', async () => {
  const fetch = answerThread([reply(1), reply(2)])
  const { result } = renderHook(() => useThread({ thread, replies: [reply(1)] }))

  await wait(14)
  expect(fetch).not.toHaveBeenCalled()
  await wait(1)
  expect(ids(result.current.replies)).toEqual([1, 2])
  expect(result.current.thread.expires_at).toBe(later.expires_at)
})

test('shows my reply at once, and an old answer does not remove it', async () => {
  answerThread([reply(1), reply(2)])
  const { result } = renderHook(() => useThread({ thread, replies: [reply(1)] }))

  act(() => result.current.addReply(reply(3)))
  expect(ids(result.current.replies)).toEqual([1, 3])
  await wait(0)
  expect(ids(result.current.replies)).toEqual([1, 2, 3])
})

test('a hidden tab waits, then refreshes when the visitor comes back', async () => {
  const fetch = answerThread([reply(1), reply(2)])
  const { result } = renderHook(() => useThread({ thread, replies: [reply(1)] }))

  setHidden(true)
  await wait(60)
  expect(fetch).not.toHaveBeenCalled()

  setHidden(false)
  document.dispatchEvent(new Event('visibilitychange'))
  await wait(0)
  expect(ids(result.current.replies)).toEqual([1, 2])
})

test('a lost connection changes nothing, and the next refresh works', async () => {
  answerApi({})
  const { result } = renderHook(() => useThread({ thread, replies: [reply(1)] }))
  await wait(15)
  expect(ids(result.current.replies)).toEqual([1])
  expect(result.current.gone).toBe(false)

  answerThread([reply(1), reply(2)])
  await wait(15)
  expect(ids(result.current.replies)).toEqual([1, 2])
})

test('says when the thread is gone, keeps its text, and stops asking', async () => {
  const fetch = answerApi({ '/api/threads/7': [404, { error: 'not_found' }] })
  const { result } = renderHook(() => useThread({ thread, replies: [reply(1)] }))

  await wait(15)
  expect(result.current.gone).toBe(true)
  expect(ids(result.current.replies)).toEqual([1])

  await wait(60)
  expect(fetch).toHaveBeenCalledOnce()
})

test('stops asking after leaving the page', async () => {
  const fetch = answerThread([])
  const { unmount } = renderHook(() => useThread({ thread, replies: [] }))
  unmount()
  await wait(60)
  expect(fetch).not.toHaveBeenCalled()
})
