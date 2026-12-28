import { useSyncExternalStore } from 'react'

const QUERY = '(prefers-reduced-motion: reduce)'

// window.matchMedia is read lazily, never at module load, so a test that stubs it before
// rendering gets motion (docs/UI_BRIEF.md 6.2). Its MediaQueryList is kept for as long as
// window.matchMedia is the same function: the round screen re-renders every 250 ms, and each
// hook user asking afresh would allocate a new list per render.
let cached: { fn: typeof window.matchMedia; mql: MediaQueryList } | null = null

function query(): MediaQueryList | null {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return null
  if (cached === null || cached.fn !== window.matchMedia) cached = { fn: window.matchMedia, mql: window.matchMedia(QUERY) }
  return cached.mql
}

function subscribe(onChange: () => void): () => void {
  const mql = query()
  if (mql === null) return () => {}
  if (typeof mql.addEventListener === 'function') {
    mql.addEventListener('change', onChange)
    return () => mql.removeEventListener('change', onChange)
  }
  // Safari before 14 only has the deprecated listener pair.
  mql.addListener(onChange)
  return () => mql.removeListener(onChange)
}

/** True without matchMedia (jsdom), so count-ups and motion-only children never mount in unit tests. */
function getSnapshot(): boolean {
  const mql = query()
  return mql === null ? true : mql.matches
}

const getServerSnapshot = (): boolean => true

/** Whether the player asked for reduced motion; true when the browser cannot say. */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}
