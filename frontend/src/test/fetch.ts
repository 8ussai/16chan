import { vi } from 'vitest'

/** Test only: the next API call gets this answer. */
export function answerFetch(status: number, body: unknown) {
  const text = typeof body === 'string' ? body : JSON.stringify(body)
  return vi.spyOn(globalThis, 'fetch').mockImplementationOnce(async () => new Response(text, { status }))
}

/** Test only: the next API call fails as if the connection was lost. */
export function breakFetch() {
  return vi.spyOn(globalThis, 'fetch').mockImplementationOnce(async () => {
    throw new TypeError('Failed to fetch')
  })
}
