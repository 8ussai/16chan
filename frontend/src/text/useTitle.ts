import { useEffect } from 'react'

const SITE = '16chan'

/** Sets the title of the browser tab, such as "كرة القدم - 16chan". */
export function useTitle(title: string) {
  useEffect(() => {
    document.title = `${title} - ${SITE}`
    return () => {
      document.title = SITE
    }
  }, [title])
}
