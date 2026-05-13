import { useSyncExternalStore } from 'react'
import { getSnapshot, subscribe } from '../lib/store'

export function useStore() {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}
