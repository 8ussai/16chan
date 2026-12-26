import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router'

/**
 * A new page starts at its top, with the focus on its content.
 * The browser does this only when the page really reloads.
 */
export function usePageFocus() {
  const { pathname } = useLocation()
  const main = useRef<HTMLElement>(null)
  const lastPath = useRef(pathname)

  useEffect(() => {
    if (lastPath.current === pathname) return
    lastPath.current = pathname
    window.scrollTo(0, 0)
    main.current?.focus({ preventScroll: true })
  }, [pathname])

  return main
}
