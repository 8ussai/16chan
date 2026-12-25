export type Topic = {
  slug: string
  name: string
  description: string
}

/**
 * A failed API call. `code` is the `error` value sent by the server,
 * or `network` when the server could not be reached.
 */
export class ApiError extends Error {
  code: string
  status: number

  constructor(code: string, status: number) {
    super(code)
    this.name = 'ApiError'
    this.code = code
    this.status = status
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response
  let body: unknown
  try {
    response = await fetch(path, init)
    body = await readJson(response)
  } catch (error) {
    if (init?.signal?.aborted) throw error
    throw new ApiError('network', 0)
  }

  if (!response.ok) throw new ApiError(errorCode(body), response.status)
  if (body === undefined) throw new ApiError('internal', response.status)
  return body as T
}

/** Returns undefined when the answer is not JSON, such as a proxy error page. */
async function readJson(response: Response): Promise<unknown> {
  const text = await response.text()
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

function errorCode(body: unknown): string {
  if (typeof body === 'object' && body !== null && 'error' in body && typeof body.error === 'string') {
    return body.error
  }
  return 'internal'
}

export async function getTopics(signal?: AbortSignal): Promise<Topic[]> {
  const body = await request<{ topics: Topic[] }>('/api/topics', { signal })
  return body.topics
}
