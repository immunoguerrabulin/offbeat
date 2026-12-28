import { useEffect, useState } from 'react'
import { easeOutCubic } from './depth'
import { useReducedMotion } from './useReducedMotion'

export interface CountUpOptions {
  /** The value the count starts from (default: the target, i.e. no count). */
  from?: number
  /** Length of the count; 0 shows the target at once. */
  durationMs?: number
  /** Wait before the count starts (one setTimeout). */
  delayMs?: number
  /** Start the eased clock this many ms in, so a carried count continues its curve (3.6). */
  skipMs?: number
}

export interface CountUpState {
  value: number
  counting: boolean
}

function eased(from: number, target: number, ms: number, durationMs: number): number {
  const p = Math.min(1, Math.max(0, ms / durationMs))
  return Math.round(from + (target - from) * easeOutCubic(p))
}

/**
 * A number easing from `from` to `target` (ease-out cubic). It returns the target at once and
 * schedules nothing under reduced motion (and in jsdom), for a zero duration, when there is
 * nothing to count, or when `skipMs` is already past the end. Otherwise: one setTimeout for
 * the delay, then one requestAnimationFrame loop, both cancelled on unmount. A hidden tab is
 * read inside the frame callback (document.hidden); there is no listener and no interval.
 */
export function useCountUp(target: number, options: CountUpOptions = {}): CountUpState {
  const reduced = useReducedMotion()
  const from = options.from ?? target
  const durationMs = options.durationMs ?? 0
  const delayMs = options.delayMs ?? 0
  const skipMs = options.skipMs ?? 0
  const animate = !reduced && durationMs > 0 && from !== target && skipMs < durationMs

  // The count restarts whenever what it counts changes (derived state, keyed on the inputs).
  const key = `${from}|${target}|${durationMs}|${delayMs}|${skipMs}|${animate ? 1 : 0}`
  const initial = (): { key: string; value: number; done: boolean } => ({
    key,
    value: animate ? eased(from, target, skipMs, durationMs) : target,
    done: !animate,
  })
  const [frame, setFrame] = useState(initial)
  let current = frame
  if (frame.key !== key) {
    current = initial()
    setFrame(current)
  }

  useEffect(() => {
    if (!animate) return
    let raf = 0
    let timer: ReturnType<typeof setTimeout> | undefined
    let elapsed = skipMs
    let last: number | null = null
    // Frames advance by the real time between them, so the count keeps pace with the CSS water
    // and cable, which run on wall-clock time even through a long frame. A frame that finds the
    // tab hidden does not advance it (paused while hidden).
    const step = (now: number) => {
      if (document.hidden) {
        last = null
      } else {
        if (last !== null) elapsed += Math.max(0, now - last)
        last = now
      }
      if (elapsed >= durationMs) {
        setFrame({ key, value: target, done: true })
        return
      }
      setFrame((f) => (f.key === key ? { key, value: eased(from, target, elapsed, durationMs), done: false } : f))
      raf = requestAnimationFrame(step)
    }
    const begin = () => {
      raf = requestAnimationFrame(step)
    }
    if (delayMs > 0) timer = setTimeout(begin, delayMs)
    else begin()
    return () => {
      if (timer !== undefined) clearTimeout(timer)
      cancelAnimationFrame(raf)
    }
  }, [animate, key, from, target, durationMs, delayMs, skipMs])

  return current.done ? { value: target, counting: false } : { value: current.value, counting: true }
}
