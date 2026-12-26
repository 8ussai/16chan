import { vi } from 'vitest'

function answer(status: number, body: unknown, headers?: Record<string, string>) {
  return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers })
}

/** Test only: the next API call gets this answer. */
export function answerFetch(status: number, body: unknown, headers?: Record<string, string>) {
  return vi.spyOn(globalThis, 'fetch').mockImplementationOnce(async () => answer(status, body, headers))
}

/** Test only: the next API call fails as if the connection was lost. */
export function breakFetch() {
  return vi.spyOn(globalThis, 'fetch').mockImplementationOnce(async () => {
    throw new TypeError('Failed to fetch')
  })
}

/** Test only: every address gets its own [status, body]. Other addresses lose the connection. */
export function answerApi(answers: Record<string, [status: number, body: unknown]>) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (address) => {
    const found = answers[String(address)]
    if (!found) throw new TypeError('Failed to fetch')
    return answer(...found)
  })
}
