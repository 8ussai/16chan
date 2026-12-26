import { Link } from 'react-router'
import type { Thread } from '../api/client.ts'
import { replyCount } from '../text/count.ts'
import { timeAgo, timeLeft } from '../text/time.ts'

/** One thread in the list of a topic. */
export function ThreadRow({ thread, now }: { thread: Thread; now: number }) {
  return (
    <li className="thread-row">
      <h2 dir="auto">
        <Link to={`/${encodeURIComponent(thread.topic_slug)}/${thread.id}`}>{thread.title}</Link>
      </h2>
      <p className="thread-preview" dir="auto">
        {thread.body}
      </p>
      <p className="meta">
        <span>{replyCount(thread.reply_count)}</span>
        <span>
          آخر نشاط <time dateTime={thread.last_activity_at}>{timeAgo(thread.last_activity_at, now)}</time>
        </span>
        <span>{timeLeft(thread.expires_at, now)}</span>
      </p>
    </li>
  )
}
