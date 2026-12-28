import { useEffect, useRef, useState } from 'react'
import { ROUND_MS } from '../../engine'

interface TimerProps {
  /** Milliseconds left, as computed by the engine from the round's absolute deadline. */
  remainingMs: number
}

/** The clock's three bands: calm above 10 s, warn from 10 to 6 s, urgent from 5 s down (4.2). */
export type TimerBand = 'calm' | 'warn' | 'urgent'

const RADIUS = 27
const CIRCUMFERENCE = 2 * Math.PI * RADIUS

/** Whole seconds shown on the dial: a partial second still counts as one. */
function secondsFor(remainingMs: number): number {
  return Math.ceil(remainingMs / 1000)
}

/** The band for the seconds the dial shows, so the colour changes on the same tick as the digits. */
export function bandFor(remainingMs: number): TimerBand {
  const seconds = secondsFor(remainingMs)
  return seconds <= 5 ? 'urgent' : seconds <= 10 ? 'warn' : 'calm'
}

/** "18 seconds left", "1 second left": the timer's accessible label and its announcements. */
export function secondsLeftLabel(seconds: number): string {
  return `${seconds} ${seconds === 1 ? 'second' : 'seconds'} left`
}

/**
 * The round's dial: a filled face (so the digits always sit on --surface, never on water),
 * the track, the draining arc and, in the urgent band, a pulsing halo. The arc is driven by the
 * clock tick (a short linear transition smooths the 250 ms steps; reduced motion removes it).
 * The band sets the ring's colour and width and the digits' colour. Screen readers hear the
 * time only twice per round, at 10 and 5 seconds left.
 */
export function Timer({ remainingMs }: TimerProps) {
  const seconds = secondsFor(remainingMs)
  const fraction = Math.min(1, Math.max(0, remainingMs / ROUND_MS))
  const band = bandFor(remainingMs)

  // Announced at most twice per round: on entering the 10 s band and the 5 s band. The
  // number spoken is the real one, which equals the threshold when the clock ticks
  // normally, and stays truthful when the timer mounts already inside a band (a round
  // resumed after a reload) or a stalled tab skips a few seconds.
  const [announcement, setAnnouncement] = useState('')
  const lastThreshold = useRef<number>(Infinity)
  useEffect(() => {
    const threshold = seconds <= 5 ? 5 : seconds <= 10 ? 10 : Infinity
    if (threshold >= lastThreshold.current) return
    lastThreshold.current = threshold
    setAnnouncement(secondsLeftLabel(seconds))
  }, [seconds])

  return (
    <>
      <div
        className={band === 'calm' ? 'timer' : `timer timer--${band}`}
        role="timer"
        aria-label={secondsLeftLabel(seconds)}
        data-testid="timer"
      >
        <svg className="timer__ring" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
          <circle className="timer__face" cx="32" cy="32" r="25" />
          <circle className="timer__track" cx="32" cy="32" r={RADIUS} />
          <circle
            className="timer__progress"
            cx="32"
            cy="32"
            r={RADIUS}
            strokeDasharray={CIRCUMFERENCE}
            strokeDashoffset={CIRCUMFERENCE * (1 - fraction)}
          />
          <circle className="timer__halo" cx="32" cy="32" r="31.5" fill="none" strokeWidth="1" />
        </svg>
        <span className="timer__digits">
          <span className="timer__number">{seconds}</span> s
        </span>
      </div>
      <div className="visually-hidden" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>
    </>
  )
}
