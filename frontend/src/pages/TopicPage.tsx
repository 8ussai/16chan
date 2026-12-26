import { useCallback, useState, type ToggleEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { getTopicThreads, type Thread, type ThreadPage } from '../api/client.ts'
import { errorMessage, isNotFound } from '../api/errorMessage.ts'
import { useLoad } from '../api/useLoad.ts'
import { Button } from '../components/Button.tsx'
import { NotFound } from '../components/NotFound.tsx'
import { EmptyState, ErrorState, Loading } from '../components/States.tsx'
import { ThreadForm } from '../components/ThreadForm.tsx'
import { ThreadRow } from '../components/ThreadRow.tsx'
import { TopicIcon } from '../components/TopicIcon.tsx'
import { useNow } from '../text/useNow.ts'
import { useTitle } from '../text/useTitle.ts'

export function TopicPage() {
  const { slug = '' } = useParams()
  // The key starts from zero when the visitor moves to another topic.
  return <Topic key={slug} slug={slug} />
}

function Topic({ slug }: { slug: string }) {
  const navigate = useNavigate()
  const loadFirstPage = useCallback((signal: AbortSignal) => getTopicThreads(slug, 1, signal), [slug])
  const { state, retry } = useLoad(loadFirstPage)

  if (state.status === 'loading') return <Loading />
  if (state.status === 'error') {
    if (!isNotFound(state.error)) return <ErrorState message={errorMessage(state.error)} onRetry={retry} />
    return (
      <NotFound title="هذا القسم غير موجود">
        <Link to="/">العودة إلى الصفحة الرئيسية</Link>
      </NotFound>
    )
  }

  const { topic } = state.data
  return (
    <>
      <div className="topic-title">
        <TopicIcon slug={topic.slug} />
        <h1>{topic.name}</h1>
        <p>{topic.description}</p>
      </div>
      <details className="new-thread" onToggle={focusFirstField}>
        <summary>موضوع جديد</summary>
        <ThreadForm
          slug={topic.slug}
          onCreated={(thread) => navigate(`/${encodeURIComponent(thread.topic_slug)}/${thread.id}`)}
        />
      </details>
      <Feed firstPage={state.data} />
    </>
  )
}

/** Opening the form is enough to start writing. */
function focusFirstField(event: ToggleEvent<HTMLDetailsElement>) {
  if (event.currentTarget.open) event.currentTarget.querySelector('input')?.focus()
}

function Feed({ firstPage }: { firstPage: ThreadPage }) {
  useTitle(firstPage.topic.name)
  const now = useNow()
  const [threads, setThreads] = useState(firstPage.threads)
  const [page, setPage] = useState(firstPage.page)
  const [hasMore, setHasMore] = useState(firstPage.has_more)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<unknown>(null)

  async function loadMore() {
    setLoading(true)
    setError(null)
    try {
      const next = await getTopicThreads(firstPage.topic.slug, page + 1)
      setThreads((current) => addNewThreads(current, next.threads))
      setPage(next.page)
      setHasMore(next.has_more)
    } catch (problem) {
      setError(problem)
    } finally {
      setLoading(false)
    }
  }

  if (threads.length === 0) {
    return (
      <EmptyState title="لا توجد مواضيع الآن">
        <p>كن أول من يكتب هنا.</p>
      </EmptyState>
    )
  }

  return (
    <>
      <ul className="feed">
        {threads.map((thread) => (
          <ThreadRow key={thread.id} thread={thread} now={now} />
        ))}
      </ul>
      {error !== null && (
        <p className="field-error feed-end" role="alert">
          {errorMessage(error)}
        </p>
      )}
      {hasMore && (
        <Button variant="secondary" className="feed-end" onClick={loadMore} disabled={loading}>
          {loading ? 'جارٍ التحميل…' : 'عرض المزيد'}
        </Button>
      )}
    </>
  )
}

/** A new reply can push a thread to the next page while reading, so it could arrive twice. */
function addNewThreads(current: Thread[], next: Thread[]): Thread[] {
  const known = new Set(current.map((thread) => thread.id))
  return [...current, ...next.filter((thread) => !known.has(thread.id))]
}
