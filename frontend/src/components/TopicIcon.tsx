import type { ReactNode } from 'react'

const ICONS: Record<string, ReactNode> = {
  politics: <path d="M3 21h18M5 21V10m4.5 11V10m5 11V10M19 21V10M2.5 10 12 3l9.5 7z" />,
  sports: (
    <>
      <circle cx="12" cy="12" r="9.5" />
      <path d="m12 7.5 4.3 3.1-1.6 5H9.3l-1.6-5zM12 7.5v-5m4.3 8.1 4.9-1.5m-6.5 6.5 3 4.1m-8.4-4.1-3 4.1m1.4-9.1L2.8 9.1" />
    </>
  ),
  religion: <path d="M19.5 15.5A9 9 0 1 1 12.5 3a7.3 7.3 0 0 0 7 12.5zM18 4l.9 2.1L21 7l-2.1.9L18 10l-.9-2.1L15 7l2.1-.9z" />,
  series: (
    <>
      <rect x="2.5" y="7" width="19" height="13" rx="3" />
      <path d="m8 2.5 4 4.5 4-4.5M17.5 11.5v.1m0 3.9v.1M6 17h7.5" />
    </>
  ),
  movies: (
    <>
      <path d="M3 10.5h18V18a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3zM3 10.5 2.3 6.7 19.8 3l.8 3.8zM7.7 5.6l2.7 3.3m3.2-4.6 2.7 3.3" />
      <path d="m10.5 13.5 4 2.3-4 2.3z" />
    </>
  ),
  anime: (
    <>
      <path d="M2 13.5C4.5 8.3 8 6 12 6s7.5 2.3 10 7.5M4 9.5 2.5 7M8 6.5 7 3.8m9 2.7 1-2.7m3 5.7L21.5 7" />
      <path d="M7.5 12.5a4.5 5.5 0 0 0 9 0c0-2-.7-3.5-1.7-4.5" />
      <circle cx="12" cy="12.5" r="1.5" />
    </>
  ),
  relationships: <path d="M12 20.5C5.5 16 2.5 12.5 2.5 8.6a5 5 0 0 1 9.5-2 5 5 0 0 1 9.5 2c0 3.9-3 7.4-9.5 11.9z" />,
}

/** A topic without an icon here gets a speech bubble. */
const OTHER = <path d="M4 4h16a1.5 1.5 0 0 1 1.5 1.5v10A1.5 1.5 0 0 1 20 17h-8l-5 4v-4H4a1.5 1.5 0 0 1-1.5-1.5v-10A1.5 1.5 0 0 1 4 4z" />

export function TopicIcon({ slug }: { slug: string }) {
  return (
    <svg className="topic-icon" viewBox="0 0 24 24" aria-hidden="true">
      {ICONS[slug] ?? OTHER}
    </svg>
  )
}
