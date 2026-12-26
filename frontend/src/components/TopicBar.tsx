import { Fragment } from 'react'
import { NavLink } from 'react-router'
import type { Topic } from '../api/client.ts'
import type { Loaded } from '../api/useLoad.ts'

/** The line of topics at the top of every page: [ /football · /movies ] */
export function TopicBar({ topics: { state, retry } }: { topics: Loaded<Topic[]> }) {
  if (state.status === 'loading') return <p className="topic-bar-note">جارٍ تحميل الأقسام…</p>

  if (state.status === 'error') {
    return (
      <p className="topic-bar-note" role="status">
        تعذر تحميل الأقسام.{' '}
        <button type="button" className="text-button" onClick={retry}>
          أعد المحاولة
        </button>
      </p>
    )
  }

  if (state.data.length === 0) return <p className="topic-bar-note">لا توجد أقسام بعد</p>

  return (
    <nav className="topic-bar" dir="ltr" aria-label="الأقسام">
      <span aria-hidden="true">[</span>
      {state.data.map((topic, index) => (
        <Fragment key={topic.slug}>
          {index > 0 && <span aria-hidden="true">·</span>}
          <NavLink to={`/${encodeURIComponent(topic.slug)}`} title={topic.name} aria-label={`/${topic.slug} ${topic.name}`}>
            /{topic.slug}
          </NavLink>
        </Fragment>
      ))}
      <span aria-hidden="true">]</span>
    </nav>
  )
}
