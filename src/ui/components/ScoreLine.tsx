import type { ReactNode } from 'react'
import { CountUp } from './CountUp'

interface ScoreLineProps {
  /** The engine's totalPoints(attempt). */
  total: number
  /** Points this round added, counted on a landing; 0 shows the total at once. */
  delta: number
  durationMs: number
  delayMs?: number
  /** A short text note after the unit (the should-list "Last round"). */
  children?: ReactNode
}

/**
 * The HUD's running score (4.2, 6.4): "Score 140 pts" to a screen reader, plain text, no live
 * region. The `score` test-id element holds only the total's digits from the first frame; while
 * a landing counts, an aria-hidden twin shows the eased value over it.
 */
export function ScoreLine({ total, delta, durationMs, delayMs = 0, children }: ScoreLineProps) {
  return (
    <p className="score">
      <span className="visually-hidden">Score </span>
      <CountUp testId="score" target={total} from={total - delta} durationMs={durationMs} delayMs={delayMs} format={String} />{' '}
      <span className="score__unit">pts</span>
      {children}
    </p>
  )
}
