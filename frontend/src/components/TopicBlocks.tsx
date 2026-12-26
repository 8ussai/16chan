import { Link } from 'react-router'
import { errorMessage } from '../api/errorMessage.ts'
import { ErrorState, Loading } from './States.tsx'
import { TopicIcon } from './TopicIcon.tsx'
import { useTopics } from './topics.ts'

/** The big blocks of the home page, one for each topic. */
export function TopicBlocks() {
  const { state, retry } = useTopics()

  if (state.status === 'loading') return <Loading />
  if (state.status === 'error') return <ErrorState message={errorMessage(state.error)} onRetry={retry} />

  return (
    <ul className="blocks">
      {state.data.map((topic) => (
        <li key={topic.slug}>
          <Link to={`/${encodeURIComponent(topic.slug)}`} className="block">
            <TopicIcon slug={topic.slug} />
            <strong>{topic.name}</strong> <span>{topic.description}</span>
          </Link>
        </li>
      ))}
    </ul>
  )
}
