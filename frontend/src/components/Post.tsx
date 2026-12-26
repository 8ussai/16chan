import type { ReactNode } from 'react'
import { timeAgo } from '../text/time.ts'

type PostProps = {
  body: string
  createdAt: string
  now: number
  /** Shown next to the author, such as the number of the reply. */
  children?: ReactNode
}

/**
 * The author line and text of a thread or a reply.
 * React shows `body` as plain text, so HTML written by a visitor never runs.
 */
export function Post({ body, createdAt, now, children }: PostProps) {
  return (
    <>
      <p className="meta">
        <strong>مجهول</strong>
        <time dateTime={createdAt}>{timeAgo(createdAt, now)}</time>
        {children}
      </p>
      <p className="post-body" dir="auto">
        {body}
      </p>
    </>
  )
}
