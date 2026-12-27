import { Link } from 'react-router'
import type { Thread } from '../api/client.ts'
import { pictureCount, replyCount } from '../text/count.ts'
import { timeAgo } from '../text/time.ts'
import { Countdown } from './Countdown.tsx'

/** One thread in the list of a topic. */
export function ThreadRow({ thread, now }: { thread: Thread; now: number }) {
  const [first, ...others] = thread.images

  return (
    <li className={first ? 'thread-row thread-row-picture glass' : 'thread-row glass'}>
      {first && (
        <div className="thread-picture">
          {/* Loaded only when it is near the screen. The words below describe it. */}
          <img src={first.url} alt="" loading="lazy" />
          {others.length > 0 && (
            <span dir="ltr" aria-hidden="true">
              +{others.length}
            </span>
          )}
          <span className="sr-only">{pictureCount(thread.images.length)}</span>
        </div>
      )}
      <div>
        <h2 dir="auto">
          <Link to={`/${encodeURIComponent(thread.topic_slug)}/${thread.id}`}>{thread.title}</Link>
        </h2>
        {thread.body && (
          <p className="thread-preview" dir="auto">
            {thread.body}
          </p>
        )}
        <p className="meta">
          <strong>{replyCount(thread.reply_count)}</strong>
          <span>
            آخر نشاط <time dateTime={thread.last_activity_at}>{timeAgo(thread.last_activity_at, now)}</time>
          </span>
        </p>
      </div>
      <Countdown expiresAt={thread.expires_at} now={now} />
    </li>
  )
}
