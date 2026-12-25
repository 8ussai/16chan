import { useOutletContext } from 'react-router'
import { getTopics } from './client.ts'
import { useLoad } from './useLoad.ts'

export type Topics = ReturnType<typeof useLoadTopics>

/** Used once, in Layout, so the topics are loaded a single time for the whole site. */
export function useLoadTopics() {
  return useLoad(getTopics)
}

/** Gives any page the topics that Layout loaded. */
export function useTopics() {
  return useOutletContext<Topics>()
}
