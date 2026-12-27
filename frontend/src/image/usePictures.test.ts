import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { ApiError, type NewImages } from '../api/client.ts'
import { answerFetch, breakFetch } from '../test/fetch.ts'
import { usePictures } from './usePictures.ts'

vi.mock('./prepare.ts', () => ({
  preparePicture: async (file: File) => {
    if (file.name === 'broken') throw new ApiError('invalid_image', 0)
    return file
  },
}))

const files = (count: number) => Array.from({ length: count }, (_, index) => new File([], `${index + 1}`))
const accept = (...ids: string[]) => ids.map((id) => answerFetch(201, { id })).at(-1)!
const block = () => answerFetch(422, { error: 'image_rejected' })
const wait = (seconds: number) => act(() => vi.advanceTimersByTimeAsync(seconds * 1000))

function open(limit = 7) {
  const { result, unmount } = renderHook(() => usePictures(limit))
  return {
    unmount,
    now: () => result.current,
    states: () => result.current.pictures.map(({ status }) => status),
    ids: () => result.current.pictures.map(({ id }) => id),
    async add(list: File[]) {
      act(() => void result.current.add(list))
      await wait(0)
    },
  }
}

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

test('uploads the pictures one at a time', async () => {
  const answers: ((response: Response) => void)[] = []
  const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(() => new Promise((resolve) => answers.push(resolve)))
  const form = open()

  await form.add(files(2))
  expect(form.states()).toEqual(['checking', 'waiting'])
  expect(form.now().ready).toBe(false)
  expect(fetch).toHaveBeenCalledOnce()
  expect(fetch.mock.calls[0]).toMatchObject(['/api/images', { headers: { 'Content-Type': 'image/jpeg' } }])

  answers[0](new Response('{"id":"a"}', { status: 201 }))
  await wait(0)
  expect(form.states()).toEqual(['ready', 'checking'])
  answers[1](new Response('{"id":"b"}', { status: 201 }))
  await wait(0)
  expect(form.ids()).toEqual(['a', 'b'])
  expect(form.now().ready).toBe(true)
})

test('waits 10 seconds after a blocked picture, then continues', async () => {
  accept('a')
  block()
  const fetch = accept('c')
  const form = open()

  await form.add(files(3))
  expect(form.states()).toEqual(['ready', 'blocked', 'waiting'])
  await wait(9.9)
  expect(fetch).toHaveBeenCalledTimes(2)
  await wait(0.1)
  expect(form.states()).toEqual(['ready', 'blocked', 'ready'])
  expect(form.now().ready).toBe(false)

  act(() => form.now().remove(form.now().pictures[1].key))
  expect(form.now().ready).toBe(true)
  expect(form.ids()).toEqual(['a', 'c'])
})

test('a short wait from the server is automatic, and a long one is shown', async () => {
  answerFetch(429, { error: 'rate_limited' }, { 'Retry-After': '4' })
  accept('a')
  const form = open()
  await form.add(files(1))
  expect(form.states()).toEqual(['waiting'])
  await wait(4)
  expect(form.states()).toEqual(['ready'])

  answerFetch(429, { error: 'rate_limited' }, { 'Retry-After': '300' })
  await form.add(files(1))
  expect(form.states()).toEqual(['ready', 'failed'])
})

test('a lost connection can be tried again, and the others continue', async () => {
  breakFetch()
  accept('b')
  const form = open()
  await form.add(files(2))
  expect(form.states()).toEqual(['failed', 'ready'])

  accept('a')
  act(() => form.now().retry(form.now().pictures[0].key))
  await wait(0)
  expect(form.ids()).toEqual(['a', 'b'])
  expect(form.now().pictures[0].error).toBeUndefined()
})

test('a broken file is never sent', async () => {
  const fetch = accept('b')
  const form = open()
  await form.add([new File([], 'broken'), ...files(1)])
  expect(form.states()).toEqual(['failed', 'ready'])
  expect(form.now().pictures[0].error).toMatchObject({ code: 'invalid_image' })
  expect(fetch).toHaveBeenCalledOnce()
})

test('takes only as many pictures as allowed, and says so', async () => {
  accept('1', '2', '3', '4', '5', '6', '7')
  const form = open()
  await form.add(files(8))
  expect(form.ids()).toEqual(['1', '2', '3', '4', '5', '6', '7'])
  expect(form.now().tooMany).toBe(true)

  act(() => form.now().remove(form.now().pictures[0].key))
  expect(form.now().tooMany).toBe(false)
})

test.each(['removing the picture', 'leaving the page'])('%s stops its upload', async (way) => {
  const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(() => new Promise(() => {}))
  const form = open()
  await form.add(files(1))
  const signal = fetch.mock.calls[0][1]?.signal
  expect(signal?.aborted).toBe(false)

  if (way === 'leaving the page') form.unmount()
  else act(() => form.now().remove(form.now().pictures[0].key))
  expect(signal?.aborted).toBe(true)
})

test('sends the ids in the new order, with the place', async () => {
  accept('a', 'b', 'c')
  const form = open()
  await form.add(files(3))
  act(() => form.now().move(form.now().pictures[0].key, 2))
  expect(form.ids()).toEqual(['b', 'c', 'a'])

  const send = vi.fn(async (images: NewImages) => images)
  await expect(form.now().publish('left', send)).resolves.toEqual({ image_ids: ['b', 'c', 'a'], image_position: 'left' })
})

test('sends no picture fields when there are no pictures', async () => {
  await expect(open().now().publish('top', async (images) => images)).resolves.toEqual({})
})

/** The server deleted the pictures: the first try fails, and later ones answer with what was sent. */
function expiredOnce() {
  return vi
    .fn(async (images: NewImages) => images)
    .mockRejectedValueOnce(new ApiError('image_expired', 400, { field: 'image_ids' }))
}

test('uploads expired pictures again, waits 10 seconds, then posts', async () => {
  accept('old')
  const form = open()
  await form.add(files(1))

  accept('new')
  const send = expiredOnce()
  const done = form.now().publish(undefined, send)
  await wait(9.9)
  expect(form.ids()).toEqual(['new'])
  expect(send).toHaveBeenCalledOnce()
  await wait(0.1)
  await expect(done).resolves.toEqual({ image_ids: ['new'], image_position: undefined })
})

test('does not post when the pictures can not be uploaded again', async () => {
  accept('old')
  const form = open()
  await form.add(files(1))

  breakFetch()
  const send = expiredOnce()
  const failed = expect(form.now().publish(undefined, send)).rejects.toMatchObject({ code: 'network' })
  await wait(20)
  await failed
  expect(send).toHaveBeenCalledOnce()
  expect(form.states()).toEqual(['failed'])
})

test('does not post after the visitor left the page', async () => {
  accept('old')
  const form = open()
  await form.add(files(1))

  accept('new')
  const send = expiredOnce()
  const failed = expect(form.now().publish(undefined, send)).rejects.toMatchObject({ code: 'image_expired' })
  await wait(1)
  form.unmount()
  await wait(20)
  await failed
  expect(send).toHaveBeenCalledOnce()
})
