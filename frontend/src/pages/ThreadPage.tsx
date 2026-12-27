import { useCallback, useRef } from 'react'
import { Link, useParams } from 'react-router'
import { getThread, type ThreadWithReplies } from '../api/client.ts'
import { errorMessage, isNotFound } from '../api/errorMessage.ts'
import { useLoad } from '../api/useLoad.ts'
import { useThread } from '../api/useThread.ts'
import { Button } from '../components/Button.tsx'
import { Card } from '../components/Card.tsx'
import { Countdown } from '../components/Countdown.tsx'
import { NotFound } from '../components/NotFound.tsx'
import { Post } from '../components/Post.tsx'
import { ReplyForm } from '../components/ReplyForm.tsx'
import { ErrorState, Loading } from '../components/States.tsx'
import { useTopics } from '../components/topics.ts'
import { replyCount } from '../text/count.ts'
import { useNow } from '../text/useNow.ts'
import { useTitle } from '../text/useTitle.ts'

export function ThreadPage() {
  const { slug = '', id = '' } = useParams()
  // The key starts from zero when the visitor moves to another thread.
  return <Thread key={id} slug={slug} id={id} />
}

function Thread({ slug, id }: { slug: string; id: string }) {
  const load = useCallback((signal: AbortSignal) => getThread(id, signal), [id])
  const { state, retry } = useLoad(load)

  if (state.status === 'loading') return <Loading />
  if (state.status === 'error') {
    if (!isNotFound(state.error)) return <ErrorState message={errorMessage(state.error)} onRetry={retry} />
    return (
      <NotFound title="هذا الموضوع اختفى أو غير موجود">
        <p>تختفي المواضيع بعد 48 ساعة من آخر رد.</p>
        <Link to={`/${encodeURIComponent(slug)}`}>العودة إلى القسم</Link>
      </NotFound>
    )
  }

  return <ThreadContent {...state.data} />
}

function ThreadContent(first: ThreadWithReplies) {
  const now = useNow()
  const { thread, replies, gone, addReply } = useThread(first)
  useTitle(thread.title)
  const form = useRef<HTMLDivElement>(null)
  const { state } = useTopics()
  const topic = state.status === 'ready' ? state.data.find(({ slug }) => slug === thread.topic_slug) : undefined

  return (
    <div className="thread">
      <Link to={`/${encodeURIComponent(thread.topic_slug)}`} className="thread-topic">
        {topic?.name ?? thread.topic_slug}
      </Link>

      <article className="thread-main glass">
        <h1 dir="auto">{thread.title}</h1>
        <Post
          body={thread.body}
          images={thread.images}
          position={thread.image_position}
          createdAt={thread.created_at}
          now={now}
        />
        <div className="thread-actions">
          <Button onClick={() => form.current?.querySelector('textarea')?.focus()}>أضف ردًا</Button>
          <Countdown expiresAt={thread.expires_at} now={now} />
        </div>
      </article>

      <section aria-labelledby="replies-title">
        {/* Screen readers say the new number when a reply arrives. */}
        <h2 id="replies-title" aria-live="polite">
          {replyCount(replies.length)}
        </h2>
        <ol className="replies">
          {replies.map((reply, index) => (
            <li key={reply.id}>
              <Card className="reply">
                <Post
                  body={reply.body}
                  images={reply.images}
                  position={reply.image_position}
                  createdAt={reply.created_at}
                  now={now}
                >
                  <span dir="ltr">#{index + 1}</span>
                </Post>
              </Card>
            </li>
          ))}
        </ol>
      </section>

      {gone && (
        <p className="field-error" role="alert">
          اختفى هذا الموضوع، ولا يمكن الرد عليه.
        </p>
      )}
      <div ref={form} className="reply-panel glass">
        <ReplyForm threadId={thread.id} onCreated={addReply} />
      </div>
    </div>
  )
}
