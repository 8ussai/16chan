import { useOutletContext } from 'react-router'
import type { Topic } from '../api/client.ts'
import type { Loaded } from '../api/useLoad.ts'

/** The topics that Layout already loaded, for the page inside it. */
export function useTopics(): Loaded<Topic[]> {
  return useOutletContext<Loaded<Topic[]>>()
}
