import { Link } from 'react-router'
import type { Thread } from '../api/client.ts'
import { replyCount } from '../text/count.ts'
import { timeAgo } from '../text/time.ts'
import { Countdown } from './Countdown.tsx'

/** One thread in the list of a topic. */
export function ThreadRow({ thread, now }: { thread: Thread; now: number }) {
  return (
    <li className="thread-row glass">
      <div>
        <h2 dir="auto">
          <Link to={`/${encodeURIComponent(thread.topic_slug)}/${thread.id}`}>{thread.title}</Link>
        </h2>
        <p className="thread-preview" dir="auto">
          {thread.body}
        </p>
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
