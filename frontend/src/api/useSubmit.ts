import { useRef, useState } from 'react'

/** Sends a form once at a time, and keeps the error of the last try. */
export function useSubmit() {
  const busy = useRef(false)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<unknown>(null)

  async function submit(send: () => Promise<void>) {
    // `sending` changes only after the next render, so a fast double click needs the ref.
    if (busy.current) return
    busy.current = true
    setSending(true)
    setError(null)
    try {
      await send()
    } catch (problem) {
      setError(problem)
    } finally {
      busy.current = false
      setSending(false)
    }
  }

  return { sending, error, submit }
}
