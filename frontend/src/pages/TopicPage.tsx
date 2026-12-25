import { Link, useParams } from 'react-router'
import { getTopics } from '../api/client.ts'
import { errorMessage } from '../api/errorMessage.ts'
import { useLoad } from '../api/useLoad.ts'
import { EmptyState, ErrorState, Loading } from '../components/States.tsx'

/** Only the topic's name for now. Its threads are added in F3. */
export function TopicPage() {
  const { slug } = useParams()
  const { state, retry } = useLoad(getTopics)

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
    <>
      <h1>{topic.name}</h1>
      <p>{topic.description}</p>
    </>
  )
}
