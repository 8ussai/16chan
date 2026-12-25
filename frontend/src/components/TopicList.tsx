import { Link } from 'react-router'
import { getTopics } from '../api/client.ts'
import { errorMessage } from '../api/errorMessage.ts'
import { useLoad } from '../api/useLoad.ts'
import { EmptyState, ErrorState, Loading } from './States.tsx'

export function TopicList() {
  const { state, retry } = useLoad(getTopics)

  if (state.status === 'loading') return <Loading label="جارٍ تحميل الأقسام…" />
  if (state.status === 'error') return <ErrorState message={errorMessage(state.error)} onRetry={retry} />
  if (state.data.length === 0) return <EmptyState title="لا توجد أقسام بعد" />

  return (
    <ul className="topic-list">
      {state.data.map((topic) => (
        <li key={topic.slug}>
          <Link to={`/${encodeURIComponent(topic.slug)}`} className="card topic-card">
            <h3>{topic.name}</h3>
            <p>{topic.description}</p>
          </Link>
        </li>
      ))}
    </ul>
  )
}
