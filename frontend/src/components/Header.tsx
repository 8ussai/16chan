import { Link } from 'react-router'
import type { Topics } from '../api/useTopics.ts'
import { TopicBar } from './TopicBar.tsx'

export function Header({ topics }: { topics: Topics }) {
  return (
    <header className="header">
      <div className="header-inner">
        <Link to="/" className="logo" dir="ltr" aria-label="16chan، الصفحة الرئيسية">
          16<span>chan</span>
        </Link>
        <TopicBar topics={topics} />
      </div>
    </header>
  )
}
