import { useEffect } from 'react'

const SITE = '16تشان'

/** Sets the title of the browser tab, such as "كرة القدم - 16تشان". */
export function useTitle(title: string) {
  useEffect(() => {
    document.title = `${title} - ${SITE}`
    return () => {
      document.title = SITE
    }
  }, [title])
}
