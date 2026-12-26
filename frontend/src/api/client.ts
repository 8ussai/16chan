export type Topic = {
  slug: string
  name: string
  description: string
}

/** All times are UTC, such as 2026-12-25T10:00:00Z. */
export type Thread = {
  id: number
  topic_slug: string
  title: string
  body: string
  reply_count: number
  created_at: string
  last_activity_at: string
  expires_at: string
}

export type Reply = {
  id: number
  thread_id: number
  body: string
  created_at: string
}

export type ThreadPage = {
  topic: Topic
  threads: Thread[]
  page: number
  has_more: boolean
}

export type ThreadWithReplies = {
  thread: Thread
  replies: Reply[]
}

type ErrorDetails = {
  field?: string
  labels?: string[]
  retryAfter?: number
}

/**
 * A failed API call. `code` is the `error` value sent by the server,
 * or `network` when the server could not be reached.
 */
export class ApiError extends Error {
  code: string
  status: number
  /** Which field was wrong: `title` or `body`. */
  field?: string
  /** Why RaqeebNet rejected the text, such as `insult`. */
  labels: string[]
  /** How many seconds to wait when posting too fast. */
  retryAfter?: number

  constructor(code: string, status: number, details: ErrorDetails = {}) {
    super(code)
    this.name = 'ApiError'
    this.code = code
    this.status = status
    this.field = details.field
    this.labels = details.labels ?? []
    this.retryAfter = details.retryAfter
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

  if (!response.ok) throw readError(response, body)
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

function readError(response: Response, body: unknown): ApiError {
  const answer = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>
  const { error, field, labels } = answer
  const seconds = Number(response.headers.get('Retry-After'))

  return new ApiError(typeof error === 'string' ? error : 'internal', response.status, {
    field: typeof field === 'string' ? field : undefined,
    labels: Array.isArray(labels) ? labels : [],
    retryAfter: seconds > 0 ? seconds : undefined,
  })
}

function post<T>(path: string, data: object): Promise<T> {
  return request(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
}

export async function getTopics(signal?: AbortSignal): Promise<Topic[]> {
  const body = await request<{ topics: Topic[] }>('/api/topics', { signal })
  return body.topics
}

/** One page of the active threads in a topic, latest activity first. */
export function getTopicThreads(slug: string, page: number, signal?: AbortSignal): Promise<ThreadPage> {
  return request(`/api/topics/${encodeURIComponent(slug)}/threads?page=${page}`, { signal })
}

/** `id` comes from the address bar, so it can be any text. */
export function getThread(id: string, signal?: AbortSignal): Promise<ThreadWithReplies> {
  return request(`/api/threads/${encodeURIComponent(id)}`, { signal })
}

export async function getTotalPosts(signal?: AbortSignal): Promise<number> {
  const body = await request<{ total_posts: number }>('/api/stats', { signal })
  return body.total_posts
}

export function createThread(slug: string, title: string, body: string): Promise<Thread> {
  return post(`/api/topics/${encodeURIComponent(slug)}/threads`, { title, body })
}

export function createReply(threadId: number, body: string): Promise<Reply> {
  return post(`/api/threads/${threadId}/replies`, { body })
}
