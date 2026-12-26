import type { ReactNode } from 'react'
import { useTitle } from '../text/useTitle.ts'

export function NotFound({ title, children }: { title: string; children: ReactNode }) {
  useTitle(title)

  return (
    <div className="state">
      <p className="state-code">404</p>
      <h1>{title}</h1>
      {children}
    </div>
  )
}
