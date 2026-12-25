import { Link, useParams } from 'react-router'
import { errorMessage } from '../api/errorMessage.ts'
import { useTopics } from '../api/useTopics.ts'
import { EmptyState, ErrorState, Loading } from '../components/States.tsx'

/** Only the topic's name for now. Its threads are added in F3. */
export function TopicPage() {
  const { slug } = useParams()
  const { state, retry } = useTopics()

  if (state.status === 'loading') return <Loading />
  if (state.status === 'error') return <ErrorState message={errorMessage(state.error)} onRetry={retry} />

  const topic = state.data.find((item) => item.slug === slug)
  if (!topic) {
    return (
      <EmptyState title="هذا القسم غير موجود">
        <Link to="/">العودة إلى الصفحة الرئيسية</Link>
      </EmptyState>
    )
  }

  return (
    <div className="topic-title">
      <p dir="ltr">/{topic.slug}</p>
      <h1>{topic.name}</h1>
      <p>{topic.description}</p>
    </div>
  )
}
