import type { ReactNode } from 'react'
import type { ImagePosition, PostImage } from '../api/client.ts'
import { timeAgo } from '../text/time.ts'
import { PostPictures } from './PostPictures.tsx'

type PostProps = {
  body: string
  images: PostImage[]
  position: ImagePosition | null
  createdAt: string
  now: number
  /** Shown next to the author, such as the number of the reply. */
  children?: ReactNode
}

/**
 * The author line, text and pictures of a thread or a reply.
 * React shows `body` as plain text, so HTML written by a visitor never runs.
 */
export function Post({ body, images, position, createdAt, now, children }: PostProps) {
  const text = body && (
    <p className="post-body" dir="auto">
      {body}
    </p>
  )
  const pictures = images.length > 0 && <PostPictures images={images} />
  // On phones the content is one column in this order, so left becomes above and right becomes below.
  const picturesFirst = position !== 'bottom' && position !== 'right'

  return (
    <>
      <p className="meta">
        <strong>مجهول</strong>
        <time dateTime={createdAt}>{timeAgo(createdAt, now)}</time>
        {children}
      </p>
      <div className={position ? `post-content post-content-${position}` : 'post-content'}>
        {picturesFirst && pictures}
        {text}
        {!picturesFirst && pictures}
      </div>
    </>
  )
}
