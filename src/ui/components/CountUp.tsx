import type { ReactNode } from 'react'
import { useCountUp } from '../useCountUp'

interface CountUpProps {
  target: number
  from?: number
  durationMs?: number
  delayMs?: number
  /** How a value is shown; the default prints the number. */
  format?: (value: number) => ReactNode
  /** Class of the element that holds the final text (and of its counting twin). */
  className?: string
  testId?: string
  id?: string
  /** The final-text element's tag; the wrapper is a <div> for 'p', else a <span>. */
  as?: 'p' | 'span'
}

const plain = (value: number): ReactNode => String(value)

/**
 * A number that counts up to its final value. The element carrying `data-testid` and `id`
 * always holds the final text, from the first frame; while counting, an aria-hidden twin
 * sibling shows the eased value over it (the final element is held at opacity 0 by
 * `.count--counting`). Under reduced motion, and in jsdom, the twin never mounts.
 */
export function CountUp({ target, from, durationMs = 0, delayMs = 0, format = plain, className, testId, id, as = 'span' }: CountUpProps) {
  const { value, counting } = useCountUp(target, { from, durationMs, delayMs })
  const Wrapper = as === 'p' ? 'div' : 'span'
  const Inner = as
  return (
    <Wrapper className={counting ? 'count count--counting' : 'count'}>
      <Inner className={className} data-testid={testId} id={id}>
        {format(target)}
      </Inner>
      {counting ? (
        <Inner className={className === undefined ? 'count__twin' : `${className} count__twin`} aria-hidden="true">
          {format(value)}
        </Inner>
      ) : null}
    </Wrapper>
  )
}
