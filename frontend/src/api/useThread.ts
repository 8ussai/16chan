import { useCallback, useEffect, useState } from 'react'
import { getThread, type Reply, type ThreadWithReplies } from './client.ts'
import { isNotFound } from './errorMessage.ts'

const REFRESH_TIME = 15_000

/** Keeps an open thread up to date: new replies, and the time it disappears. */
export function useThread(first: ThreadWithReplies) {
  const [thread, setThread] = useState(first.thread)
  const [replies, setReplies] = useState(first.replies)
  const [gone, setGone] = useState(false)
  const id = first.thread.id

  const refresh = useCallback(async () => {
    try {
      const latest = await getThread(String(id))
      setThread(latest.thread)
      setReplies((current) => mergeReplies(current, latest.replies))
    } catch (error) {
      // A lost connection is not shown: the next refresh tries again.
      if (isNotFound(error)) setGone(true)
    }
  }, [id])

  useEffect(() => {
    if (gone) return

    // A hidden tab does not ask the server. It refreshes when the visitor comes back.
    function refreshIfVisible() {
      if (!document.hidden) refresh()
    }
    const timer = setInterval(refreshIfVisible, REFRESH_TIME)
    document.addEventListener('visibilitychange', refreshIfVisible)

    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refreshIfVisible)
    }
  }, [gone, refresh])

  function addReply(reply: Reply) {
    setReplies((current) => mergeReplies(current, [reply]))
    refresh()
  }

  return { thread, replies, gone, addReply }
}

/** An answer sent before a new reply was saved does not have it, so nothing is ever removed. */
function mergeReplies(current: Reply[], latest: Reply[]): Reply[] {
  const known = new Set(current.map((reply) => reply.id))
  const added = latest.filter((reply) => !known.has(reply.id))
  if (added.length === 0) return current
  return [...current, ...added].sort((a, b) => a.id - b.id)
}
