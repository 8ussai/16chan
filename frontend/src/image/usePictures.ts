import { useEffect, useRef, useState } from 'react'
import { ApiError, uploadImage, type ImagePosition, type NewImages } from '../api/client.ts'
import { preparePicture } from './prepare.ts'

/** The server's wait after a blocked picture, and after a refused post. */
const REFUSED_WAIT = 10_000

export type Picture = {
  key: number
  status: 'waiting' | 'checking' | 'ready' | 'blocked' | 'failed'
  /** The small JPEG. The visitor sees the same file that is sent. */
  file?: Blob
  preview?: string
  /** The id on the server, when the picture is ready. */
  id?: string
  error?: unknown
}

export type Pictures = ReturnType<typeof usePictures>

const sleep = (time: number) => new Promise((resolve) => setTimeout(resolve, time))

/** The pictures of a form. They are uploaded and checked one at a time, as soon as they are added. */
export function usePictures(limit: number) {
  const [pictures, setPictures] = useState<Picture[]>([])
  const [tooMany, setTooMany] = useState(false)
  // Uploading takes many renders, so it reads the latest pictures from here.
  const latest = useRef<Picture[]>([])
  const lastKey = useRef(0)
  const working = useRef(false)
  const closed = useRef(false)
  const pauseEnd = useRef(0)
  const upload = useRef<{ key: number; controller: AbortController }>(null)

  useEffect(() => {
    closed.current = false
    return () => {
      closed.current = true
      upload.current?.controller.abort()
      latest.current.forEach(forgetPreview)
    }
  }, [])

  function update(next: Picture[]) {
    latest.current = next
    setPictures(next)
  }

  function change(key: number, changes: Partial<Picture>) {
    update(latest.current.map((picture) => (picture.key === key ? { ...picture, ...changes } : picture)))
  }

  async function add(files: File[]) {
    const free = limit - latest.current.length
    setTooMany(files.length > free)
    const added = files.slice(0, free).map((file) => ({ file, key: ++lastKey.current }))
    update([...latest.current, ...added.map(({ key }): Picture => ({ key, status: 'waiting' }))])

    for (const { file, key } of added) {
      const isGone = () => closed.current || !latest.current.some((picture) => picture.key === key)
      if (isGone()) continue
      try {
        const small = await preparePicture(file)
        if (isGone()) continue
        change(key, { file: small, preview: URL.createObjectURL(small) })
        work()
      } catch (error) {
        change(key, { status: 'failed', error })
      }
    }
  }

  /** Checks the waiting pictures, one after the other. */
  async function work() {
    if (working.current) return
    working.current = true
    while (!closed.current) {
      const next = latest.current.find(({ status, file }) => status === 'waiting' && file)
      if (!next?.file) break
      const pause = pauseEnd.current - Date.now()
      // The visitor can remove a picture during the pause, so look for the next one again.
      if (pause > 0) await sleep(pause)
      else await check(next.key, next.file)
    }
    working.current = false
  }

  async function check(key: number, file: Blob) {
    const controller = new AbortController()
    upload.current = { key, controller }
    change(key, { status: 'checking', error: undefined })
    try {
      change(key, { status: 'ready', id: await uploadImage(file, controller.signal) })
    } catch (error) {
      if (controller.signal.aborted) return
      const { code, retryAfter = 0 } = error instanceof ApiError ? error : new ApiError('internal', 0)

      if (code === 'image_rejected') {
        pauseEnd.current = Date.now() + REFUSED_WAIT
        change(key, { status: 'blocked', error })
      } else if (code === 'rate_limited' && retryAfter > 0 && retryAfter * 1000 <= REFUSED_WAIT) {
        pauseEnd.current = Date.now() + retryAfter * 1000
        change(key, { status: 'waiting' })
      } else {
        change(key, { status: 'failed', error })
      }
    }
  }

  function remove(key: number) {
    if (upload.current?.key === key) upload.current.controller.abort()
    latest.current.filter((picture) => picture.key === key).forEach(forgetPreview)
    update(latest.current.filter((picture) => picture.key !== key))
    setTooMany(false)
  }

  function move(key: number, place: number) {
    const moved = latest.current.find((picture) => picture.key === key)
    if (!moved) return
    const others = latest.current.filter((picture) => picture !== moved)
    update(others.toSpliced(place, 0, moved))
  }

  function retry(key: number) {
    change(key, { status: 'waiting', error: undefined })
    work()
  }

  function clear() {
    latest.current.forEach(forgetPreview)
    update([])
    setTooMany(false)
  }

  /** Sends a post with its pictures. If the server deleted them, it uploads them again and tries once more. */
  async function publish<T>(position: ImagePosition | undefined, send: (images: NewImages) => Promise<T>): Promise<T> {
    const images = (): NewImages => {
      if (latest.current.length === 0) return {}
      return { image_ids: latest.current.map(({ id }) => id ?? ''), image_position: position }
    }

    try {
      return await send(images())
    } catch (error) {
      if (!(error instanceof ApiError) || error.code !== 'image_expired') throw error
      await Promise.all([uploadAgain(), sleep(REFUSED_WAIT)])
      // The visitor left the page while waiting.
      if (closed.current) throw error
      return send(images())
    }
  }

  async function uploadAgain() {
    update(latest.current.map((picture) => ({ ...picture, status: 'waiting', id: undefined })))
    await work()
    const problem = latest.current.find(({ status }) => status !== 'ready')
    if (problem) throw problem.error ?? new ApiError('image_expired', 0)
  }

  return {
    pictures,
    tooMany,
    /** True when every picture is fine, so the post can be sent. */
    ready: pictures.every(({ status }) => status === 'ready'),
    add,
    remove,
    move,
    retry,
    clear,
    publish,
  }
}

function forgetPreview({ preview }: Picture) {
  if (preview) URL.revokeObjectURL(preview)
}
