import type { ComponentProps } from 'react'

export function Card({ className = '', ...props }: ComponentProps<'article'>) {
  return <article className={`card glass ${className}`.trim()} {...props} />
}
