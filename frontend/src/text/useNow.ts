import { useEffect, useState } from 'react'

/** The current time, updated every 30 seconds, so "قبل 5 دقائق" does not get old. */
export function useNow(): number {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(timer)
  }, [])

  return now
}
