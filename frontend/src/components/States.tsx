import type { ReactNode } from 'react'
import { Button } from './Button.tsx'
import { Logo } from './Logo.tsx'

export function Loading({ label = 'جارٍ التحميل…' }: { label?: string }) {
  return (
    <div className="state" role="status">
      <Logo className="loading-logo" />
      <p>{label}</p>
    </div>
  )
}

type EmptyStateProps = {
  title: string
  children?: ReactNode
}

export function EmptyState({ title, children }: EmptyStateProps) {
  return (
    <div className="state">
      <h2>{title}</h2>
      {children}
    </div>
  )
}

type ErrorStateProps = {
  message: string
  onRetry?: () => void
}

export function ErrorState({ message, onRetry }: ErrorStateProps) {
  return (
    <div className="state" role="alert">
      <h2>حدث خطأ</h2>
      <p>{message}</p>
      {onRetry && (
        <Button variant="secondary" onClick={onRetry}>
          حاول مرة أخرى
        </Button>
      )}
    </div>
  )
}
