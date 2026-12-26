import { Link } from 'react-router'
import type { Topic } from '../api/client.ts'
import type { Loaded } from '../api/useLoad.ts'
import { Logo } from './Logo.tsx'
import { TopicBar } from './TopicBar.tsx'

export function Header({ topics }: { topics: Loaded<Topic[]> }) {
  return (
    <header className="header glass">
      <Link to="/" className="logo">
        <Logo />
        <span>
          16<em>تشان</em>
        </span>
        <span className="sr-only"> الصفحة الرئيسية</span>
      </Link>
      <TopicBar topics={topics} />
    </header>
  )
}
