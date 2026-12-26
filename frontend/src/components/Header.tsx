import { Link } from 'react-router'
import type { Topic } from '../api/client.ts'
import type { Loaded } from '../api/useLoad.ts'
import { TopicBar } from './TopicBar.tsx'

export function Header({ topics }: { topics: Loaded<Topic[]> }) {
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
