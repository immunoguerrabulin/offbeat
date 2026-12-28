// @vitest-environment jsdom
// Component-level tests. The v1 subjects: the error boundary (and its focus and title), the share
// button's clipboard and fallback paths, the notice's announcement and the timer's two
// announcements. The dive (docs/UI_BRIEF.md section 10 and the build's additions): the Timer bands
// and dial, CountUp and useReducedMotion, Bobbin and his poses, TierMark, TierBadge and the dive
// log, the landmarks, DiveWindow (states, the node cap, the carry), the 6.13 render counter, the
// HUD readouts, ResultCard, the round screen through App, the start screen, DiveProfile (plates,
// stop slots, the reveal, the node cap), ShareTicket and the summary through App.
import '@testing-library/jest-dom/vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { QUESTIONS_BY_ID } from '../../src/content'
import { buildShareText, totalPoints } from '../../src/engine'
import { advance as engineAdvance, skipRound as engineSkip, startRound as engineStart, submitAnswer as engineSubmit } from '../../src/engine/game'
import type { RoundState } from '../../src/engine/types'
import App, { ERROR_TITLE, ErrorBoundary } from '../../src/ui/App'
import { Bobbin } from '../../src/ui/components/Bobbin'
import { CountUp } from '../../src/ui/components/CountUp'
import { DepthReadout } from '../../src/ui/components/DepthReadout'
import { DiveLog } from '../../src/ui/components/DiveLog'
import {
  DiveProfile,
  PROFILE_SLOT_CLEAR_PX,
  PROFILE_SLOT_MAX,
  REVEAL_MS,
  profilePlacement,
  profilePlates,
  profileSlots,
  profileSpan,
} from '../../src/ui/components/dive/DiveProfile'
import { DiveWindow } from '../../src/ui/components/dive/DiveWindow'
import type { DiveWindowProps } from '../../src/ui/components/dive/DiveWindow'
import { PLACES, PROFILE_PLACES, placesInSlice } from '../../src/ui/components/dive/landmarks'
import { Notice } from '../../src/ui/components/Notice'
import { ResultCard } from '../../src/ui/components/ResultCard'
import { ScoreLine } from '../../src/ui/components/ScoreLine'
import { ShareButton } from '../../src/ui/components/ShareButton'
import { ShareTicket } from '../../src/ui/components/ShareTicket'
import { TierBadge } from '../../src/ui/components/TierBadge'
import { TierMark } from '../../src/ui/components/TierMark'
import { Timer, bandFor, secondsLeftLabel } from '../../src/ui/components/Timer'
import { SONAR_RINGS, ZONES, crossingDelayMs, describeProfile, formatMetres, goalHint, nextGoal, zoneFor } from '../../src/ui/depth'
import { recordLanding } from '../../src/ui/landing'
import { REVEALED_KEY, STORAGE_KEY } from '../../src/ui/storage'
import { TICK_MS } from '../../src/ui/useAttempt'
import { useCountUp } from '../../src/ui/useCountUp'
import { useReducedMotion } from '../../src/ui/useReducedMotion'
import { T0, answerOfTier, attemptStartingWith, completedAttempt, save } from './helpers'

/** Narrows a query result instead of asserting it non-null: a missing element fails with its name. */
function present<T>(value: T | null | undefined, what: string): T {
  if (value === null || value === undefined) throw new Error(`expected ${what} to be present`)
  return value
}

// docs/UI_BRIEF.md 6.13: wrap the real DiveWindow in a counting memo, so a test can render App
// and check that the props RoundScreen passes stay equal across clock ticks.
const diveRenders = vi.hoisted(() => ({ count: 0 }))
vi.mock('../../src/ui/components/dive/DiveWindow', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/ui/components/dive/DiveWindow')>()
  const { createElement, memo } = await import('react')
  const Real = actual.DiveWindow
  const Counted = memo((props: DiveWindowProps) => {
    diveRenders.count++
    return createElement(Real, props)
  })
  return { ...actual, DiveWindow: Counted }
})

function Boom(): never {
  throw new Error('boom')
}

describe('ErrorBoundary', () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    window.localStorage.clear()
  })

  it('renders its children while nothing fails', () => {
    render(
      <ErrorBoundary>
        <p>all good</p>
      </ErrorBoundary>,
    )
    expect(screen.getByText('all good')).toBeInTheDocument()
    expect(screen.queryByRole('heading')).not.toBeInTheDocument()
  })

  it('shows "Something went wrong"; Start over clears offbeat.attempt.v1 (and nothing else) and reloads', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    // React reports the error it hands to the boundary through reportError / the window error event too.
    const swallow = (event: Event) => event.preventDefault()
    window.addEventListener('error', swallow)
    const reportError = 'reportError' in globalThis ? vi.spyOn(globalThis, 'reportError').mockImplementation(() => {}) : null
    const original = Object.getOwnPropertyDescriptor(window, 'location')
    const reload = vi.fn()
    let stubbed = false
    try {
      Object.defineProperty(window, 'location', { configurable: true, value: { ...window.location, reload } })
      stubbed = true
    } catch {
      stubbed = false
    }
    window.localStorage.setItem(STORAGE_KEY, '{"saved":"game"}')
    window.localStorage.setItem('offbeat.unrelated', 'kept')
    try {
      render(
        <ErrorBoundary>
          <Boom />
        </ErrorBoundary>,
      )
      expect(screen.getByRole('heading', { level: 1, name: 'Something went wrong' })).toBeInTheDocument()
      expect(screen.getByRole('main')).toBeInTheDocument()
      expect(window.localStorage.getItem(STORAGE_KEY)).toBe('{"saved":"game"}')

      fireEvent.click(screen.getByRole('button', { name: 'Start over' }))
      expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull()
      expect(window.localStorage.getItem('offbeat.unrelated')).toBe('kept')
      if (stubbed) expect(reload).toHaveBeenCalledTimes(1)
    } finally {
      window.removeEventListener('error', swallow)
      reportError?.mockRestore()
      if (stubbed && original !== undefined) Object.defineProperty(window, 'location', original)
    }
  })

  it('a crash after mount: the heading takes focus and the title names the error screen', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const swallow = (event: Event) => event.preventDefault()
    window.addEventListener('error', swallow)
    const reportError = 'reportError' in globalThis ? vi.spyOn(globalThis, 'reportError').mockImplementation(() => {}) : null
    function Fragile({ broken }: { broken: boolean }) {
      if (broken) throw new Error('boom')
      return <button type="button">Play</button>
    }
    try {
      document.title = 'Round 3 of 7 - Offbeat'
      const { rerender } = render(
        <ErrorBoundary>
          <Fragile broken={false} />
        </ErrorBoundary>,
      )
      screen.getByRole('button', { name: 'Play' }).focus()
      rerender(
        <ErrorBoundary>
          <Fragile broken />
        </ErrorBoundary>,
      )
      const heading = screen.getByRole('heading', { level: 1, name: 'Something went wrong' })
      expect(heading).toHaveFocus()
      expect(heading).toHaveClass('no-ring')
      expect(document.title).toBe(ERROR_TITLE)
    } finally {
      window.removeEventListener('error', swallow)
      reportError?.mockRestore()
    }
  })
})

describe('ShareButton', () => {
  const TEXT = 'Offbeat - Practice\n265 pts\n\u{1F7E9}⭐⬛\u{1F7EA}⬛\u{1F7E7}\u{1F7E6}'
  const clipboardDescriptor = Object.getOwnPropertyDescriptor(navigator, 'clipboard')

  /** jsdom has no Clipboard API; install one (or make its absence explicit). */
  function stubClipboard(writeText: ((text: string) => Promise<void>) | undefined) {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: writeText === undefined ? undefined : { writeText },
    })
  }

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    vi.restoreAllMocks()
    if (clipboardDescriptor !== undefined) Object.defineProperty(navigator, 'clipboard', clipboardDescriptor)
    else delete (navigator as { clipboard?: unknown }).clipboard
    delete (document as { execCommand?: unknown }).execCommand
  })

  it('copies through the clipboard API, reads "Copied" for exactly two seconds and announces it', async () => {
    vi.useFakeTimers()
    const writeText = vi.fn<(text: string) => Promise<void>>().mockResolvedValue(undefined)
    stubClipboard(writeText)
    render(<ShareButton text={TEXT} />)
    const button = screen.getByTestId('copy-results')
    expect(button).toHaveTextContent('Copy results')

    await act(async () => {
      fireEvent.click(button)
    })
    expect(writeText).toHaveBeenCalledTimes(1)
    expect(writeText).toHaveBeenCalledWith(TEXT)
    expect(button).toHaveTextContent('Copied')
    expect(document.getElementById('share-status')).toHaveTextContent('Results copied to the clipboard.')
    expect(screen.queryByTestId('share-text')).not.toBeInTheDocument()

    act(() => {
      vi.advanceTimersByTime(1_999)
    })
    expect(button).toHaveTextContent('Copied')
    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(button).toHaveTextContent('Copy results')
    expect(document.getElementById('share-status')).toBeEmptyDOMElement()
  })

  it('reveals the text in a read-only, selected textarea when the clipboard API rejects', async () => {
    stubClipboard(vi.fn<(text: string) => Promise<void>>().mockRejectedValue(new Error('denied')))
    render(<ShareButton text={TEXT} />)
    await act(async () => {
      fireEvent.click(screen.getByTestId('copy-results'))
    })
    const area = screen.getByTestId<HTMLTextAreaElement>('share-text')
    expect(area).toHaveValue(TEXT)
    expect(area).toHaveAttribute('readonly')
    expect(area).toHaveFocus()
    expect([area.selectionStart, area.selectionEnd]).toEqual([0, TEXT.length])
    // jsdom has no execCommand, so nothing could copy: the button says so (same test id) and the
    // polite status region announces it; nothing claims the text was copied.
    const button = screen.getByTestId('copy-results')
    expect(button).toHaveTextContent('Copy failed. Select the text below')
    expect(button).not.toHaveTextContent('Copied')
    expect(document.getElementById('share-status')).toHaveTextContent('Copy failed. Select the text below')
    expect(document.getElementById('share-status')).toHaveAttribute('aria-live', 'polite')
  })

  it('after a failed copy the button still works: a later successful copy reads "Copied" and keeps the text revealed', async () => {
    const writeText = vi
      .fn<(text: string) => Promise<void>>()
      .mockRejectedValueOnce(new Error('denied'))
      .mockResolvedValue(undefined)
    stubClipboard(writeText)
    render(<ShareButton text={TEXT} />)
    await act(async () => {
      fireEvent.click(screen.getByTestId('copy-results'))
    })
    expect(screen.getByTestId('copy-results')).toHaveTextContent('Copy failed. Select the text below')
    await act(async () => {
      fireEvent.click(screen.getByTestId('copy-results'))
    })
    expect(writeText).toHaveBeenCalledTimes(2)
    expect(screen.getByTestId('copy-results')).toHaveTextContent('Copied')
    expect(document.getElementById('share-status')).toHaveTextContent('Results copied to the clipboard.')
    expect(screen.getByTestId('share-text')).toBeInTheDocument()
  })

  it('falls back the same way without a clipboard API, and a successful legacy copy command confirms "Copied"', async () => {
    stubClipboard(undefined)
    const execCommand = vi.fn(() => true)
    Object.defineProperty(document, 'execCommand', { configurable: true, value: execCommand })
    render(<ShareButton text={TEXT} />)
    await act(async () => {
      fireEvent.click(screen.getByTestId('copy-results'))
    })
    expect(screen.getByTestId('share-text')).toHaveValue(TEXT)
    expect(execCommand).toHaveBeenCalledWith('copy')
    expect(screen.getByTestId('copy-results')).toHaveTextContent('Copied')
  })
})

describe('Notice', () => {
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  it('shows the text at once and announces it a frame later, as a change to the live region', () => {
    vi.useFakeTimers()
    const onDismiss = vi.fn()
    render(<Notice text="Saved game cleared." onDismiss={onDismiss} />)
    expect(screen.getByTestId('notice')).toHaveTextContent('Saved game cleared.')
    const status = screen.getByRole('status')
    expect(status).toBeEmptyDOMElement()
    act(() => {
      vi.advanceTimersByTime(100) // a frame or two under the fake clock
    })
    expect(status).toHaveTextContent('Saved game cleared.')
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }))
    expect(onDismiss).toHaveBeenCalledTimes(1)
  })
})

describe('Timer', () => {
  afterEach(cleanup)

  const live = () => document.querySelector('[aria-live="polite"]')

  it('announces only on entering the 10 s and 5 s bands', () => {
    const { rerender } = render(<Timer remainingMs={25_000} />)
    expect(screen.getByTestId('timer')).toHaveTextContent('25 s')
    expect(live()).toBeEmptyDOMElement()
    rerender(<Timer remainingMs={10_250} />) // 11 s
    expect(live()).toBeEmptyDOMElement()
    rerender(<Timer remainingMs={10_000} />) // 10 s
    expect(live()).toHaveTextContent('10 seconds left')
    rerender(<Timer remainingMs={7_000} />)
    expect(live()).toHaveTextContent('10 seconds left')
    expect(screen.getByTestId('timer')).not.toHaveClass('timer--urgent')
    rerender(<Timer remainingMs={5_000} />)
    expect(live()).toHaveTextContent('5 seconds left')
    expect(screen.getByTestId('timer')).toHaveClass('timer--urgent')
    rerender(<Timer remainingMs={0} />)
    expect(live()).toHaveTextContent('5 seconds left')
    expect(screen.getByTestId('timer')).toHaveTextContent('0 s')
  })

  it('mounted inside a band (a round resumed after a reload) says the real number, once', () => {
    const { rerender } = render(<Timer remainingMs={7_600} />) // 8 s
    expect(screen.getByTestId('timer')).toHaveTextContent('8 s')
    expect(screen.getByTestId('timer')).toHaveAttribute('aria-label', '8 seconds left')
    expect(live()).toHaveTextContent('8 seconds left')
    rerender(<Timer remainingMs={6_000} />)
    expect(live()).toHaveTextContent('8 seconds left')
    rerender(<Timer remainingMs={3_000} />)
    expect(live()).toHaveTextContent('3 seconds left')
  })

  it('uses the singular at one second: "1 second left" in the label and in an announcement', () => {
    expect(secondsLeftLabel(25)).toBe('25 seconds left')
    expect(secondsLeftLabel(1)).toBe('1 second left')
    expect(secondsLeftLabel(0)).toBe('0 seconds left')

    const { rerender } = render(<Timer remainingMs={2_000} />)
    expect(screen.getByTestId('timer')).toHaveAttribute('aria-label', '2 seconds left')
    rerender(<Timer remainingMs={1_000} />)
    expect(screen.getByTestId('timer')).toHaveTextContent('1 s')
    expect(screen.getByTestId('timer')).toHaveAttribute('aria-label', '1 second left')
    rerender(<Timer remainingMs={400} />) // still rounds up to 1 s
    expect(screen.getByTestId('timer')).toHaveAttribute('aria-label', '1 second left')
    cleanup()

    // Mounted inside the last second (a reload at the very end): the one announcement is singular too.
    render(<Timer remainingMs={900} />)
    expect(live()).toHaveTextContent('1 second left')
    expect(document.body.textContent).not.toMatch(/\b1 seconds\b/)
  })
})

// ---------------------------------------------------------------------------
// The dive, step A (docs/UI_BRIEF.md 6.2, 6.3, 6.5, 6.6, 6.9 and section 10)
// ---------------------------------------------------------------------------

/** Give jsdom a matchMedia that reports `reduce` as given; returns the restore function. */
function stubMatchMedia(reduce: boolean): () => void {
  const listeners = new Set<() => void>()
  const mql = {
    matches: reduce,
    media: '(prefers-reduced-motion: reduce)',
    addEventListener: (_: string, fn: () => void) => listeners.add(fn),
    removeEventListener: (_: string, fn: () => void) => listeners.delete(fn),
  }
  Object.defineProperty(window, 'matchMedia', { configurable: true, writable: true, value: () => mql })
  return () => {
    delete (window as { matchMedia?: unknown }).matchMedia
  }
}

function ReducedProbe() {
  return <p data-testid="probe">{String(useReducedMotion())}</p>
}

describe('useReducedMotion', () => {
  afterEach(() => cleanup())

  it('is true without matchMedia (jsdom), so nothing counts or animates in unit tests', () => {
    expect(typeof (window as { matchMedia?: unknown }).matchMedia).not.toBe('function')
    render(<ReducedProbe />)
    expect(screen.getByTestId('probe')).toHaveTextContent('true')
  })

  it('reads matchMedia lazily: a stub installed before rendering is honoured', () => {
    const restore = stubMatchMedia(false)
    try {
      render(<ReducedProbe />)
      expect(screen.getByTestId('probe')).toHaveTextContent('false')
      cleanup()
      stubMatchMedia(true)
      render(<ReducedProbe />)
      expect(screen.getByTestId('probe')).toHaveTextContent('true')
    } finally {
      restore()
    }
  })
})

describe('CountUp and useCountUp', () => {
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  it('in jsdom renders the final text in the test-id element and no twin', () => {
    const { container } = render(<CountUp target={140} from={90} durationMs={500} testId="score" />)
    expect(screen.getByTestId('score')).toHaveTextContent(/^140$/)
    expect(container.querySelector('.count__twin')).toBeNull()
    expect(container.querySelector('.count--counting')).toBeNull()
  })

  it('as="p" wraps the final <p> in a div and forwards id, class and format', () => {
    const { container } = render(
      <CountUp as="p" target={50} from={0} durationMs={300} testId="pts" id="pts-id" className="result__points" format={(n) => `+${n} pts`} />,
    )
    const final = screen.getByTestId('pts')
    expect(final.tagName).toBe('P')
    expect(final).toHaveAttribute('id', 'pts-id')
    expect(final).toHaveClass('result__points')
    expect(final.textContent).toBe('+50 pts')
    expect(final.parentElement?.tagName).toBe('DIV')
    expect(container.querySelector('.count')).not.toBeNull()
  })

  it('with motion: the final text stays in the test-id element while an aria-hidden twin counts, then the twin goes', () => {
    const restore = stubMatchMedia(false)
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'] })
    try {
      const { container } = render(<CountUp target={140} from={90} durationMs={500} testId="score" />)
      expect(screen.getByTestId('score')).toHaveTextContent(/^140$/)
      const twin = container.querySelector('.count__twin')
      expect(twin).not.toBeNull()
      expect(twin).toHaveAttribute('aria-hidden', 'true')
      expect(twin).toHaveTextContent(/^90$/)
      expect(container.querySelector('.count')).toHaveClass('count--counting')

      act(() => {
        vi.advanceTimersByTime(200)
      })
      const mid = Number(container.querySelector('.count__twin')?.textContent)
      expect(mid).toBeGreaterThan(90)
      expect(mid).toBeLessThan(140)
      expect(screen.getByTestId('score')).toHaveTextContent(/^140$/)

      act(() => {
        vi.advanceTimersByTime(600)
      })
      expect(container.querySelector('.count__twin')).toBeNull()
      expect(container.querySelector('.count')).not.toHaveClass('count--counting')
    } finally {
      restore()
    }
  })

  it('schedules nothing for a zero duration, an equal start, or a skip past the end', () => {
    const restore = stubMatchMedia(false)
    try {
      function Probe(props: { from: number; durationMs: number; skipMs?: number }) {
        const { value, counting } = useCountUp(1400, props)
        return <p data-testid="probe">{`${value}:${String(counting)}`}</p>
      }
      const { rerender } = render(<Probe from={900} durationMs={0} />)
      expect(screen.getByTestId('probe')).toHaveTextContent('1400:false')
      rerender(<Probe from={1400} durationMs={1100} />)
      expect(screen.getByTestId('probe')).toHaveTextContent('1400:false')
      rerender(<Probe from={900} durationMs={1100} skipMs={1100} />)
      expect(screen.getByTestId('probe')).toHaveTextContent('1400:false')
      // skipMs starts the eased clock part-way in: 550 of 1,100 ms is 87.5 % of the way.
      rerender(<Probe from={900} durationMs={1100} skipMs={550} />)
      expect(screen.getByTestId('probe')).toHaveTextContent('1338:true')
    } finally {
      restore()
    }
  })
})

describe('TierMark, TierBadge and DiveLog', () => {
  afterEach(() => cleanup())

  it('TierMark: tanks fill by quarters, a star for Exceptional, a held bar for zero, an empty box otherwise', () => {
    const fillHeight = (kind: 'familiar' | 'less-obvious' | 'uncommon' | 'obscure') => {
      const { container } = render(<TierMark kind={kind} size={12} />)
      const h = container.querySelector('.mark__fill')?.getAttribute('height')
      cleanup()
      return Number(h)
    }
    expect([fillHeight('familiar'), fillHeight('less-obvious'), fillHeight('uncommon'), fillHeight('obscure')]).toEqual([2.75, 5.5, 8.25, 11])

    const star = render(<TierMark kind="exceptional" size={28} />).container
    expect(star.querySelector('.mark__star')).not.toBeNull()
    expect(star.querySelector('.mark__box')).toBeNull()
    expect(star.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
    cleanup()
    const zero = render(<TierMark kind="zero" size={12} />).container
    expect(zero.querySelector('.mark__fill')).toHaveAttribute('width', '10')
    cleanup()
    for (const kind of ['pending', 'current'] as const) {
      const { container } = render(<TierMark kind={kind} size={12} />)
      expect(container.querySelector(`svg.mark--${kind} .mark__box`)).not.toBeNull()
      expect(container.querySelector('.mark__fill')).toBeNull()
      cleanup()
    }
  })

  it('TierBadge: the swatch is a 14 px mark beside the name; the row variant adds a leader, points and metres', () => {
    const pill = render(<TierBadge tier="uncommon" />).container
    expect(pill.querySelector('svg.mark--uncommon')).toHaveAttribute('width', '14')
    expect(pill.textContent).toBe('Uncommon')
    cleanup()
    const row = render(<TierBadge tier="exceptional" withPoints metres variant="row" />).container
    expect(row.querySelector('.badge--row')).not.toBeNull()
    expect(row.querySelector('svg.mark--exceptional')).toHaveAttribute('width', '16')
    expect(row.querySelector('.badge__leader')).toHaveAttribute('aria-hidden', 'true')
    expect(row.textContent).toBe('Exceptional100 pts · 1,000 m')
    expect(row.querySelector('.badge__bar')).toBeNull()
    cleanup()
    const bar = render(<TierBadge tier="obscure" withPoints metres variant="row" bar />).container
    expect(bar.querySelector('.badge__leader')).toBeNull()
    expect(bar.querySelector('.badge__bar')).toHaveAttribute('aria-hidden', 'true')
    expect(bar.querySelector<HTMLElement>('.badge__bar')?.style.width).toBe('75%')
    expect(bar.textContent).toBe('Obscure75 pts · 750 m')
  })

  it('DiveLog is one labelled image: "1 of 7 rounds played", "Round 1: Familiar", a caret under the current slot', () => {
    const { container } = render(<DiveLog slots="familiar,current,pending,pending,pending,pending,pending" />)
    const img = screen.getByRole('img')
    expect(img).toHaveAttribute('aria-label', expect.stringContaining('1 of 7 rounds played'))
    expect(img).toHaveAttribute('aria-label', expect.stringContaining('Round 1: Familiar'))
    expect(container.querySelectorAll('svg.mark')).toHaveLength(7)
    expect(container.querySelector('svg.mark--current')).toHaveAttribute('x', '16')
    expect(container.querySelector('.divelog__caret')).toHaveAttribute('d', 'M18 18 L22 14 L26 18 Z')
    cleanup()
    render(<DiveLog slots="obscure,zero,exceptional,pending,pending,pending,pending" />)
    expect(screen.getByRole('img')).toHaveAttribute(
      'aria-label',
      'Dive log: 3 of 7 rounds played. Round 1: Obscure. Round 2: no points. Round 3: Exceptional.',
    )
    expect(document.querySelector('.divelog__caret')).toBeNull()
  })
})

describe('Bobbin', () => {
  afterEach(() => cleanup())

  const PARTS = [
    'lamp',
    'lamp-cone',
    'lamp-halo',
    'limbs',
    'fin-left',
    'fin-right',
    'prop',
    'prop-blades',
    'body',
    'rivets',
    'lamp-lens',
    'glass',
    'glass-lit',
    'porthole-bolts',
    'face',
    'eyes',
    'pupils',
    'cheeks',
    'mouth',
    'mouth-line',
    'mouth-lit',
  ]

  it('renders the drawing in 64 nodes with every named part and no filter', () => {
    const { container } = render(<Bobbin lit={false} pose="idle" glance={0} />)
    const svg = container.querySelector('svg.bobbin')
    expect(svg).not.toBeNull()
    expect(present(svg, 'svg.bobbin').querySelectorAll('*').length + 1).toBe(64)
    expect(container.querySelector('filter')).toBeNull()
    expect(svg).toHaveAttribute('aria-hidden', 'true')
    expect(svg).toHaveAttribute('class', 'bobbin')
    for (const part of PARTS) expect(container.querySelector(`.bobbin__${part}`), part).not.toBeNull()
  })

  it('maps lit, watch and each pose onto the state classes', () => {
    const cls = (el: Element | null) => (el?.getAttribute('class') ?? '').split(' ').sort().join(' ')
    const { container, rerender } = render(<Bobbin lit pose="idle" glance={0} watch />)
    const svg = container.querySelector('svg.bobbin')
    expect(cls(svg)).toBe('bobbin bobbin--lit bobbin--watch')
    rerender(<Bobbin lit pose="dive" glance={0} />)
    expect(cls(svg)).toBe('bobbin bobbin--dive bobbin--lit')
    rerender(<Bobbin lit={false} pose="cheer" glance={0} />)
    expect(cls(svg)).toBe('bobbin bobbin--cheer bobbin--dive')
    rerender(<Bobbin lit={false} pose="shrug" glance={0} />)
    expect(cls(svg)).toBe('bobbin bobbin--shrug')
    rerender(<Bobbin lit={false} pose="carry-dive" glance={0} />)
    expect(cls(svg)).toBe('bobbin bobbin--carry-dive')
    rerender(<Bobbin lit={false} pose="carry-cheer" glance={0} />)
    expect(cls(svg)).toBe('bobbin bobbin--carry-cheer bobbin--carry-dive')
    expect(svg).not.toHaveClass('bobbin--dive')
    // A pose change never remounts the svg (the lamp's opacity transition depends on it).
    expect(container.querySelector('svg.bobbin')).toBe(svg)
  })

  it('puts the glance class on the pupils only in the idle and carried poses', () => {
    const { container, rerender } = render(<Bobbin lit={false} pose="idle" glance={1} />)
    expect(container.querySelector('.bobbin__pupils')).toHaveClass('bobbin__pupils--glance')
    rerender(<Bobbin lit={false} pose="dive" glance={1} />)
    expect(container.querySelector('.bobbin__pupils')).not.toHaveClass('bobbin__pupils--glance')
    rerender(<Bobbin lit={false} pose="carry-dive" glance={1} />)
    expect(container.querySelector('.bobbin__pupils')).toHaveClass('bobbin__pupils--glance')
    rerender(<Bobbin lit={false} pose="idle" glance={0} />)
    expect(container.querySelector('.bobbin__pupils')).not.toHaveClass('bobbin__pupils--glance')
    // Each new hint re-keys the pupils, so the glance replays.
    rerender(<Bobbin lit={false} pose="idle" glance={1} />)
    const first = container.querySelector('.bobbin__pupils')
    rerender(<Bobbin lit={false} pose="idle" glance={2} />)
    expect(container.querySelector('.bobbin__pupils')).not.toBe(first)
  })

  it('gives each instance its own gradient ids', () => {
    const { container } = render(
      <>
        <Bobbin lit pose="idle" glance={0} />
        <Bobbin lit pose="idle" glance={0} />
      </>,
    )
    const ids = Array.from(container.querySelectorAll('radialGradient, linearGradient')).map((g) => g.id)
    expect(ids).toHaveLength(4)
    expect(new Set(ids).size).toBe(4)
    for (const id of ids) expect(id).toMatch(/^[a-zA-Z0-9_-]+$/)
    const cones = Array.from(container.querySelectorAll('.bobbin__lamp-cone')).map((c) => c.getAttribute('fill'))
    expect(cones[0]).not.toBe(cones[1])
    expect(ids.map((id) => `url(#${id})`)).toEqual(expect.arrayContaining(cones))
  })
})

// ---------------------------------------------------------------------------
// The dive window, step B (docs/UI_BRIEF.md 3.5, 3.8, 6.10, 6.13 and section 10)
// ---------------------------------------------------------------------------

/** The .dive subtree: the element and its descendants (the wrap and the sound toggle are outside it). */
function diveNodes(container: HTMLElement): number {
  const dive = container.querySelector('.dive')
  if (dive === null) throw new Error('no .dive rendered')
  return dive.querySelectorAll('*').length + 1
}

const ROUND: Omit<DiveWindowProps, 'baseM' | 'depthM' | 'stops'> = { mode: 'round', landing: 'none', tier: null, glance: 0 }

describe('landmarks', () => {
  it('places each filler at least 400 m (200 px) from the nearest landmark on its side (3.8)', () => {
    const fillers = ['fishpair', 'pens', 'bubblecol', 'cucumber', 'sponge', 'tripod']
    for (const id of fillers) {
      const filler = PLACES.find((p) => p.id === id)
      expect(filler, id).toBeDefined()
      const neighbours = PLACES.filter((p) => !fillers.includes(p.id) && p.side === present(filler, id).side && p.m > 0)
      for (const n of neighbours) expect(Math.abs(n.m - present(filler, id).m), `${id} against ${n.key}`).toBeGreaterThanOrEqual(400)
    }
  })

  it('placesInSlice returns the places inside a slice, extended upwards by a carry', () => {
    const at = (baseM: number, carryM = 0) => placesInSlice(baseM, carryM).map((p) => p.key)
    expect(at(0)).toEqual(expect.arrayContaining(['moon', 'sun', 'ship', 'kelp', 'fish', 'jelly-420', 'jelly-780', 'wreck', 'chest']))
    expect(at(0)).not.toContain('angler')
    expect(at(0)).not.toContain('floor')
    expect(at(1000)).not.toContain('moon')
    expect(at(1000, 1000)).toContain('moon')
    expect(at(5000)).toEqual(expect.arrayContaining(['vent', 'sponge', 'cucumber']))
    expect(at(6000)).toEqual(expect.arrayContaining(['floor', 'flag', 'tripod']))
    expect(at(6000)).not.toContain('wreck')
  })
})

describe('zones and what stands in them (3.2)', () => {
  it('keeps each signature landmark, box and all, inside its own zone', () => {
    const signature: Record<string, string> = {
      'jelly-420': 'gloaming',
      'jelly-780': 'gloaming',
      wreck: 'lantern-dark',
      chest: 'lantern-dark',
      angler: 'lantern-dark',
      octo: 'quiet',
      vent: 'quiet',
    }
    for (const [key, zone] of Object.entries(signature)) {
      const p = present(PLACES.find((place) => place.key === key), key)
      const topM = p.m - p.anchorY * 2
      expect(zoneFor(topM).key, `${key} top`).toBe(zone)
      expect(zoneFor(topM + p.h * 2 - 1).key, `${key} bottom`).toBe(zone)
    }
  })

  it('stands the sponge on the line of The Trench', () => {
    const sponge = present(PLACES.find((p) => p.key === 'sponge'), 'sponge')
    expect(sponge.m).toBe(present(ZONES.find((z) => z.key === 'trench'), 'trench').from)
    expect(sponge.anchorY, 'its base is on the line').toBe(sponge.h)
  })

  it('has a water colour for every zone boundary, in both schemes and both gradients', () => {
    const css = readFileSync('src/ui/styles.css', 'utf8')
    for (const { from } of ZONES) expect(css.split(`--w${from}:`).length - 1, `--w${from}`).toBe(2)
    for (const file of ['DiveWindow', 'DiveProfile']) {
      const source = readFileSync(`src/ui/components/dive/${file}.tsx`, 'utf8')
      const stops = Array.from(source.matchAll(/var\(--w(\d+)\) \$\{[fy]\((\d+)\)\}/g), (m) => [Number(m[1]), Number(m[2])])
      const at = [...new Set(stops.map(([token]) => token))]
      expect(at, file).toEqual([...ZONES.map((z) => z.from), 7000])
      for (const [token, depth] of stops) expect(token, `${file}: --w${token}`).toBe(depth)
    }
  })
})

describe('DiveWindow', () => {
  afterEach(() => cleanup())

  it('renders an aria-hidden window with no role, no focusable element and no live region', () => {
    const { container } = render(<DiveWindow {...ROUND} baseM={900} depthM={900} stops="less-obvious,familiar,uncommon" />)
    const dive = container.querySelector('.dive')
    expect(dive).toHaveAttribute('aria-hidden', 'true')
    expect(dive).toHaveAttribute('data-zone', 'gloaming')
    expect(container.querySelector('[role], [aria-live], [tabindex], button, a, input')).toBeNull()
    expect(container.querySelector('.dive__column')).not.toHaveAttribute('style', expect.stringContaining('translateY'))
  })

  it('lands a scoring round: the column moves by the points, the newest stop waits, the arrival tag is present', () => {
    const { container } = render(
      <DiveWindow {...ROUND} baseM={900} depthM={1400} stops="less-obvious,familiar,uncommon,uncommon" landing="scored" tier="uncommon" />,
    )
    expect((container.querySelector('.dive__column') as HTMLElement).style.transform).toBe('translateY(-250px)')
    const dive = container.querySelector('.dive') as HTMLElement
    expect(dive.style.getPropertyValue('--dive-ms')).toBe('1100ms')
    expect(dive.style.getPropertyValue('--lamp-delay')).toBe('79ms')
    expect(container.querySelectorAll('.dive__stop--new')).toHaveLength(1)
    expect(container.querySelector('.dive__arrive')).toHaveTextContent('+500 m')
    expect(container.querySelector('svg.bobbin')).toHaveClass('bobbin--dive', 'bobbin--lit')
    // jsdom has no matchMedia, so the motion-only children never mount.
    expect(container.querySelector('.dive__ring, .dive__wake, .dive__streak, .dive__splash, .dive__sigh')).toBeNull()
  })

  it('holds on a zero round: Bobbin shrugs and nothing moves', () => {
    const { container } = render(<DiveWindow {...ROUND} baseM={900} depthM={900} stops="less-obvious,familiar,uncommon,zero" landing="held" tier={null} />)
    expect((container.querySelector('.dive__column') as HTMLElement).style.transform).toBe('')
    expect(container.querySelector('svg.bobbin')).toHaveClass('bobbin--shrug')
    expect(container.querySelector('.dive__arrive, .dive__stop--new')).toBeNull()
    expect(container.querySelector('.dive__stop--zero')).not.toBeNull()
  })

  it('the shrug slumps the pose wrapper; a landing rings in the window ring hue; pale water is marked', () => {
    const held = render(<DiveWindow {...ROUND} baseM={300} depthM={300} stops="less-obvious,zero" landing="held" tier={null} />)
    expect(held.container.querySelector('.dive__pose')).toHaveClass('dive__pose--shrug')
    expect(held.container.querySelector('.dive')).toHaveClass('dive--pale')
    held.unmount()
    const { container } = render(<DiveWindow {...ROUND} baseM={900} depthM={1400} stops="less-obvious,familiar,uncommon,uncommon" landing="scored" tier="uncommon" />)
    const dive = container.querySelector('.dive') as HTMLElement
    expect(dive.style.getPropertyValue('--ring-colour')).toBe('var(--ring-uncommon)')
    expect(dive).not.toHaveClass('dive--pale')
  })

  it('places the stops at the engine depths the screen passes (stopsM), not at a table of its own', () => {
    // sliceTopM = 400 - 520 = -120 m, so y(m) = (m + 120) / 2 px.
    const given = render(<DiveWindow {...ROUND} baseM={400} depthM={400} stops="less-obvious,familiar,zero" stopsM="300,450,450" />)
    const tops = (root: HTMLElement) => Array.from(root.querySelectorAll<HTMLElement>('.dive__stop')).map((s) => s.style.top)
    expect(tops(given.container)).toEqual(['210px', '285px', '285px'])
    given.unmount()
    const table = render(<DiveWindow {...ROUND} baseM={400} depthM={400} stops="less-obvious,familiar,zero" />)
    expect(tops(table.container), 'without stopsM: the tier points').toEqual(['210px', '260px', '260px'])
  })

  it('draws the zone plates in a layer of their own that shares the column box and transform, so they move as one', () => {
    const landed = render(
      <DiveWindow {...ROUND} baseM={900} depthM={1400} stops="less-obvious,familiar,uncommon,uncommon" landing="scored" tier="uncommon" />,
    )
    const column = present(landed.container.querySelector<HTMLElement>('.dive__column'), 'the column')
    const plates = present(landed.container.querySelector<HTMLElement>('.dive__plates'), 'the plates layer')
    expect(plates.parentElement, 'a sibling of the column in the camera').toBe(column.parentElement)
    for (const prop of ['top', 'height', 'transform'] as const) expect(plates.style[prop], prop).toBe(column.style[prop])
    expect(plates.style.transform).toBe('translateY(-250px)')
    expect(column.querySelector('.dive__plate'), 'no plate left in the column').toBeNull()
    expect(column.querySelectorAll('.dive__zone').length, 'the zone lines stay in the column').toBeGreaterThan(0)
    expect(Array.from(plates.querySelectorAll('.dive__plate:not(.dive__tag)')).map((p) => p.textContent)).toContain('Lantern Dark')
    landed.unmount()
    // A carried window's slice is extended upwards; the plates layer is extended with it.
    const carried = render(<DiveWindow {...ROUND} baseM={1000} depthM={1000} stops="exceptional" carryM={1000} carryTier="exceptional" carryElapsed={100} />)
    const c = present(carried.container.querySelector<HTMLElement>('.dive__column'), 'the carried column')
    const p = present(carried.container.querySelector<HTMLElement>('.dive__plates'), 'the carried plates layer')
    expect(c.style.top).toBe('-760px')
    expect([p.style.top, p.style.height]).toEqual([c.style.top, c.style.height])
  })

  it('stays within 220 nodes in every landing, held, urgent and carried state, with the motion children mounted (3.8)', () => {
    const restore = stubMatchMedia(false)
    try {
      const cases: { name: string; props: DiveWindowProps }[] = [
        ['0 m', 0, 1000, 'zero,zero,zero,zero,zero,zero,exceptional'],
        ['300 m', 300, 1300, 'less-obvious,zero,zero,zero,zero,zero,exceptional'],
        ['900 m', 900, 1900, 'less-obvious,familiar,uncommon,zero,zero,zero,exceptional'],
        ['4,000 m', 4000, 5000, 'exceptional,exceptional,exceptional,exceptional,zero,zero,exceptional'],
        ['6,000 to 7,000 m', 6000, 7000, 'exceptional,exceptional,exceptional,exceptional,exceptional,exceptional,exceptional'],
      ].map(([name, baseM, depthM, stops]): { name: string; props: DiveWindowProps } => ({
        name: String(name),
        props: { ...ROUND, baseM: Number(baseM), depthM: Number(depthM), stops: String(stops), landing: 'scored', tier: 'exceptional' },
      }))
      cases.push(
        {
          name: '1,000 m with a carried 1,000 m, then landed',
          props: { ...ROUND, baseM: 1000, depthM: 2000, stops: 'zero,zero,zero,zero,zero,exceptional,exceptional', landing: 'scored', tier: 'exceptional', carryM: 1000, carryTier: 'exceptional', carryElapsed: 100 },
        },
        {
          // The densest reachable windows (a sweep of every score of up to six rounds): 218 nodes.
          name: '850 m with a carried 750 m, then landed',
          props: { ...ROUND, baseM: 850, depthM: 1850, stops: 'zero,zero,zero,zero,familiar,obscure,exceptional', landing: 'scored', tier: 'exceptional', carryM: 750, carryTier: 'obscure', carryElapsed: 100 },
        },
        {
          name: '1,300 m with a carried 1,000 m, then landed',
          props: { ...ROUND, baseM: 1300, depthM: 2300, stops: 'zero,zero,zero,zero,less-obvious,exceptional,exceptional', landing: 'scored', tier: 'exceptional', carryM: 1000, carryTier: 'exceptional', carryElapsed: 100 },
        },
        { name: 'held in the urgent band', props: { ...ROUND, baseM: 900, depthM: 900, stops: 'less-obvious,familiar,uncommon,zero,zero,zero,zero', landing: 'held', band: 'urgent' } },
        {
          name: 'carried from 0 m and not landed',
          props: { ...ROUND, baseM: 1000, depthM: 1000, stops: 'zero,zero,zero,zero,zero,exceptional', carryM: 1000, carryTier: 'exceptional', carryElapsed: 100 },
        },
      )
      for (const c of cases) {
        const { container, unmount } = render(<DiveWindow {...c.props} />)
        expect(container.querySelectorAll('.dive__ring').length, `${c.name}: rings mounted`).toBe(c.props.landing === 'held' ? 0 : 5)
        expect(diveNodes(container), c.name).toBeLessThanOrEqual(220)
        unmount()
      }
    } finally {
      restore()
    }
  })

  it('replaces the carried motion nodes on the landing that follows, on the same Bobbin (3.6 step 7)', () => {
    const restore = stubMatchMedia(false)
    try {
      const carried: DiveWindowProps = {
        ...ROUND,
        baseM: 1000,
        depthM: 1000,
        stops: 'zero,zero,zero,zero,zero,exceptional',
        carryM: 1000,
        carryTier: 'exceptional',
        carryElapsed: 100,
      }
      const { container, rerender } = render(<DiveWindow {...carried} />)
      const dive = container.querySelector('.dive')
      expect(dive).toHaveClass('dive--carry', 'dive--carry-lamp')
      const oldRings = Array.from(container.querySelectorAll('.dive__ring'))
      expect(oldRings).toHaveLength(SONAR_RINGS.exceptional)
      const svg = container.querySelector('svg.bobbin')
      expect(svg).toHaveClass('bobbin--carry-dive', 'bobbin--carry-cheer')

      rerender(<DiveWindow {...carried} depthM={1100} stops={`${carried.stops},familiar`} landing="scored" tier="familiar" />)
      const newRings = Array.from(container.querySelectorAll('.dive__ring'))
      expect(newRings).toHaveLength(SONAR_RINGS.familiar)
      for (const r of newRings) expect(oldRings).not.toContain(r)
      expect(container.querySelector('svg.bobbin')).toBe(svg)
      expect(svg).toHaveClass('bobbin--dive')
      expect(svg).not.toHaveClass('bobbin--carry-dive')
      expect(container.querySelector('.dive')).not.toHaveClass('dive--carry')
    } finally {
      restore()
    }
  })
})

describe('DiveWindow through App (6.13)', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(T0)
    window.localStorage.clear()
  })

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    window.localStorage.clear()
  })

  it('does not re-render on a clock tick, and does when the round lands', () => {
    render(<App />)
    fireEvent.click(screen.getByTestId('start'))
    act(() => {
      vi.advanceTimersByTime(TICK_MS)
    })
    expect(screen.getByTestId('answer-input')).toBeInTheDocument()
    const timerBefore = screen.getByTestId('timer').textContent
    const renders = diveRenders.count

    act(() => {
      vi.advanceTimersByTime(1000)
    })
    expect(screen.getByTestId('timer').textContent, 'the round screen re-rendered on the ticks').not.toBe(timerBefore)
    expect(diveRenders.count).toBe(renders)

    fireEvent.click(screen.getByTestId('skip'))
    expect(screen.getByTestId('result')).toBeInTheDocument()
    expect(diveRenders.count).toBeGreaterThan(renders)
  })
})

// ---------------------------------------------------------------------------
// The round's furniture, step C (docs/UI_BRIEF.md 4.2, 4.3, 6.4, 6.7, 6.8 and section 10)
// ---------------------------------------------------------------------------

describe('Timer bands and dial face (6.7)', () => {
  afterEach(cleanup)

  it('has timer--warn at 10 s and 6 s and not at 11 s or 5 s, and bandFor agrees', () => {
    const cases: [number, 'calm' | 'warn' | 'urgent'][] = [
      [10_001, 'calm'], // 11 s
      [10_000, 'warn'], // 10 s
      [5_001, 'warn'], // 6 s
      [5_000, 'urgent'], // 5 s
      [400, 'urgent'], // 1 s
    ]
    const { rerender } = render(<Timer remainingMs={25_000} />)
    expect(screen.getByTestId('timer')).toHaveAttribute('class', 'timer')
    for (const [ms, band] of cases) {
      rerender(<Timer remainingMs={ms} />)
      expect(bandFor(ms), `bandFor(${ms})`).toBe(band)
      const timer = screen.getByTestId('timer')
      expect(timer.classList.contains('timer--warn'), `${ms} ms warn`).toBe(band === 'warn')
      expect(timer.classList.contains('timer--urgent'), `${ms} ms urgent`).toBe(band === 'urgent')
    }
  })

  it('draws the dial face first inside the ring, so the digits sit on --surface, then the track, the arc and the halo', () => {
    const { container } = render(<Timer remainingMs={18_000} />)
    const circles = Array.from(container.querySelectorAll('svg.timer__ring circle'))
    expect(circles.map((c) => c.getAttribute('class'))).toEqual(['timer__face', 'timer__track', 'timer__progress', 'timer__halo'])
    expect(circles[0]).toHaveAttribute('r', '25')
    expect(circles[3]).toHaveAttribute('r', '31.5')
    expect(screen.getByTestId('timer')).toHaveTextContent(/^18 s$/)
  })
})

describe('HUD readouts (6.4)', () => {
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  it('ScoreLine: "Score 140 pts", the test id holding only the digits', () => {
    const { container } = render(<ScoreLine total={140} delta={50} durationMs={500} />)
    expect(screen.getByTestId('score').textContent).toBe('140')
    expect(container.querySelector('p.score')?.textContent).toBe('Score 140 pts')
    expect(container.querySelector('.count__twin')).toBeNull()
  })

  it('DepthReadout: the formatted metres in the test id, the zone word beside them', () => {
    const { container } = render(<DepthReadout depthM={1400} deltaM={500} durationMs={1100} />)
    expect(screen.getByTestId('depth').textContent).toBe('1,400')
    expect(container.querySelector('p.depth')?.textContent).toBe('Depth 1,400 m')
    expect(container.querySelector('.depth__zone')?.textContent).toBe('Lantern Dark')
  })

  it('DepthReadout with motion: the zone word follows the eased count, the test id stays final', () => {
    const restore = stubMatchMedia(false)
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'] })
    try {
      const { container } = render(<DepthReadout depthM={1400} deltaM={500} durationMs={1100} />)
      expect(screen.getByTestId('depth').textContent).toBe('1,400')
      expect(container.querySelector('.count__twin')).toHaveTextContent(/^900$/)
      expect(container.querySelector('.depth__zone')?.textContent).toBe('The Gloaming')
      act(() => {
        vi.advanceTimersByTime(400)
      })
      const mid = Number(container.querySelector('.count__twin')?.textContent?.replace(/,/g, ''))
      expect(mid).toBeGreaterThan(1000)
      expect(container.querySelector('.depth__zone')?.textContent).toBe('Lantern Dark')
      act(() => {
        vi.advanceTimersByTime(900)
      })
      expect(container.querySelector('.count__twin')).toBeNull()
      expect(screen.getByTestId('depth').textContent).toBe('1,400')
    } finally {
      restore()
    }
  })
})

describe('ResultCard (6.8)', () => {
  afterEach(cleanup)

  /** Round 1 of a chemical-elements game, finalized through the engine. */
  function finalized(play: 'uncommon' | 'familiar' | 'skip' | 'unknown'): RoundState {
    let attempt = engineStart(attemptStartingWith('chemical-elements'), T0)
    if (play === 'skip') attempt = engineSkip(attempt, T0 + 1_000)
    else {
      const text = play === 'unknown' ? 'unobtainium' : answerOfTier('chemical-elements', play).displayName
      attempt = engineSubmit(attempt, QUESTIONS_BY_ID, text, T0 + 1_000).attempt
    }
    const round = attempt.rounds[0]
    if (round === undefined || round.status !== 'finalized') throw new Error('fixture: round 1 did not finalize')
    return round
  }

  it('a recognized round: rule, eyebrow, outcome, mark and numeral, badge, verdict, then the dive line, in that order', () => {
    const round = finalized('uncommon')
    const { container } = render(<ResultCard round={round} depthM={1400} counting={false} />)
    const card = screen.getByTestId('result')
    expect(card).toHaveAttribute('class', 'result result--uncommon')
    expect(Array.from(card.children).map((c) => c.getAttribute('class')?.split(' ')[0])).toEqual([
      'result__rule',
      'result__eyebrow',
      'result__outcome',
      'result__score',
      'badge',
      'result__verdict',
      'result__dive',
    ])
    expect(screen.getByTestId('result-points').textContent).toBe('+50 pts')
    expect(container.querySelector('.result__points-number')?.textContent).toBe('+50')
    expect(container.querySelector('.result__score svg.mark--uncommon')).toHaveAttribute('width', '28')
    expect(container.querySelector('.result__verdict')?.textContent).toBe('Going under')
    expect(screen.getByTestId('result-outcome').textContent).toBe(round.displayName)
    // The dive line: 900 m to 1,400 m enters Lantern Dark; the dot is hidden, a comma is read instead.
    const dive = present(container.querySelector('.result__dive'), '.result__dive')
    expect(dive.textContent).toBe('Down 500 m to 1,400 m · , now in Lantern Dark')
    expect(dive.querySelector('[aria-hidden="true"]')?.textContent).toBe(' · ')
    expect(dive.querySelector('.visually-hidden')?.textContent).toBe(', ')
    expect(card.textContent).not.toMatch(/wrong/i)
  })

  it('names the zone without "now in" when the round stays in it', () => {
    const { container } = render(<ResultCard round={finalized('uncommon')} depthM={1900} counting={false} />)
    expect(container.querySelector('.result__dive')?.textContent).toBe('Down 500 m to 1,900 m · , Lantern Dark')
  })

  it('the first plunge says where it started instead of repeating the number', () => {
    const shallow = render(<ResultCard round={finalized('familiar')} depthM={100} counting={false} />)
    expect(shallow.container.querySelector('.result__dive')?.textContent).toBe('Down 100 m from the surface · , The Shallows')
    shallow.unmount()
    const deep = render(<ResultCard round={finalized('uncommon')} depthM={500} counting={false} />)
    expect(deep.container.querySelector('.result__dive')?.textContent).toBe('Down 500 m from the surface · , now in The Gloaming')
  })

  it('a skipped round: the zero card holds, with no mark, badge or verdict', () => {
    const { container } = render(<ResultCard round={finalized('skip')} depthM={900} counting={false} />)
    const card = screen.getByTestId('result')
    expect(card).toHaveAttribute('class', 'result result--zero')
    expect(container.querySelector('.result__eyebrow')?.textContent).toBe('This round')
    expect(screen.getByTestId('result-outcome').textContent).toBe('Skipped')
    expect(screen.getByTestId('result-points').textContent).toBe('0 pts')
    expect(container.querySelector('.result__dive')?.textContent).toBe('Holding at 900 m')
    expect(container.querySelector('.mark, .badge, .result__verdict')).toBeNull()
  })

  it('an unrecognized round is quoted, and the dive line never echoes the text', () => {
    const { container } = render(<ResultCard round={finalized('unknown')} depthM={0} counting={false} />)
    const card = screen.getByTestId('result')
    expect(card).toHaveAttribute('class', 'result result--zero result--quoted')
    expect(container.querySelector('.result__eyebrow')?.textContent).toBe('Your answer')
    expect(container.querySelector('.result__quote q')?.textContent).toBe('unobtainium')
    expect(container.querySelector('.result__dive')?.textContent).toBe('Holding at 0 m')
  })

  it('counts the numeral only on a live landing; the test id is final from the first frame', () => {
    const restore = stubMatchMedia(false)
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'] })
    try {
      const round = finalized('familiar')
      const still = render(<ResultCard round={round} depthM={100} counting={false} />)
      expect(still.container.querySelector('.count__twin')).toBeNull()
      cleanup()
      const live = render(<ResultCard round={round} depthM={100} counting />)
      expect(screen.getByTestId('result-points').textContent).toBe('+10 pts')
      expect(live.container.querySelector('.count__twin')).toHaveAttribute('aria-hidden', 'true')
      act(() => {
        vi.advanceTimersByTime(400)
      })
      expect(live.container.querySelector('.count__twin')).toBeNull()
      expect(screen.getByTestId('result-points').textContent).toBe('+10 pts')
    } finally {
      vi.useRealTimers()
      restore()
    }
  })
})

describe('The round screen through App (4.2, 4.3)', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(T0)
    window.localStorage.clear()
  })

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    window.localStorage.clear()
  })

  const tick = (ms: number) =>
    act(() => {
      vi.advanceTimersByTime(ms)
    })

  it('the HUD holds the counter, the score, the dive log and the depth with its zone, and follows the engine', () => {
    save(engineStart(attemptStartingWith('chemical-elements'), T0))
    render(<App />)
    const hud = present(document.querySelector('header.hud'), 'header.hud')
    expect(hud).not.toBeNull()
    expect(hud.querySelector('[data-testid="round-counter"]')).toHaveTextContent(/^Round 1 of 7$/)
    expect(screen.getByTestId('score').textContent).toBe('0')
    expect(screen.getByTestId('depth').textContent).toBe('0')
    expect(hud.querySelector('.depth__zone')).toHaveTextContent('The Shallows')
    expect(hud.querySelector('.hud__log svg.divelog[role="img"]')).not.toBeNull()
    expect(screen.getAllByRole('img')).toHaveLength(1)

    const answer = answerOfTier('chemical-elements', 'obscure')
    fireEvent.change(screen.getByTestId('answer-input'), { target: { value: answer.displayName } })
    fireEvent.click(screen.getByTestId('submit'))
    expect(screen.getByTestId('score').textContent).toBe(String(answer.points))
    expect(screen.getByTestId('depth').textContent).toBe(String(answer.points * 10))
    expect(hud.querySelector('.depth__zone')).toHaveTextContent('The Gloaming')
    expect(screen.getAllByRole('img')).toHaveLength(1)
  })

  it('the stage holds the form while active and the card and Next once finalized; the fuse follows the band', () => {
    save(engineStart(attemptStartingWith('us-states'), T0))
    render(<App />)
    const stage = present(document.querySelector('main.round > .stage'), '.stage')
    expect(stage).not.toBeNull()
    const form = present(screen.getByTestId('answer-input').closest('form'), 'the answer form')
    expect(form.parentElement).toBe(stage)
    expect(form.querySelector('.answer__top .answer__row [data-testid="timer"]')).not.toBeNull()
    expect(form.querySelector('.answer__top #answer-hint')).not.toBeNull()
    expect(form.querySelector('.answer__actions [data-testid="submit"]')).not.toBeNull()
    expect(stage.querySelector(':scope > .result-region[aria-live="polite"][aria-atomic="true"]')).toBeEmptyDOMElement()

    const wrap = present(screen.getByTestId('answer-input').parentElement, 'the input wrap')
    expect(wrap).toHaveClass('answer__input-wrap')
    expect(wrap).toHaveAttribute('data-band', 'calm')
    expect(wrap.style.getPropertyValue('--t')).toBe('1')
    tick(15_000)
    expect(wrap).toHaveAttribute('data-band', 'warn')
    expect(Number(wrap.style.getPropertyValue('--t'))).toBeCloseTo(0.4, 5)
    tick(5_000)
    expect(wrap).toHaveAttribute('data-band', 'urgent')

    fireEvent.click(screen.getByTestId('skip'))
    expect(screen.queryByTestId('answer-input')).toBeNull()
    expect(stage.querySelector(':scope > .result-region > [data-testid="result"]')).not.toBeNull()
    expect(stage.querySelector(':scope > .result-actions > [data-testid="next"]')).toHaveFocus()
    expect(document.querySelector('.result__dive')).toHaveTextContent('Holding at 0 m')
    // The notice and the window come after the stage, never inside it.
    expect(stage.nextElementSibling).toHaveClass('dive-wrap')
  })
})

// ---------------------------------------------------------------------------
// Carry, attention and start, step D (docs/UI_BRIEF.md 3.6, 4.1, 4.2 and section 10)
// ---------------------------------------------------------------------------

describe('Bobbin attention while typing, through App (4.2, 10b)', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(T0)
    window.localStorage.clear()
  })

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    window.localStorage.clear()
  })

  const tick = (ms: number) =>
    act(() => {
      vi.advanceTimersByTime(ms)
    })

  it('watches while the box holds text, feels the warn and urgent bands, and clears on the result', () => {
    save(engineStart(attemptStartingWith('us-states'), T0))
    render(<App />)
    const svg = () => document.querySelector('.dive svg.bobbin')
    const dive = () => document.querySelector('.dive')
    expect(svg()).not.toHaveClass('bobbin--watch')
    expect(dive()).not.toHaveClass('dive--warn')

    const input = screen.getByTestId('answer-input')
    fireEvent.change(input, { target: { value: 'O' } })
    expect(svg()).toHaveClass('bobbin--watch')
    const renders = diveRenders.count
    fireEvent.change(input, { target: { value: 'Oh' } })
    fireEvent.change(input, { target: { value: 'Ohi' } })
    tick(1_000)
    expect(diveRenders.count, 'typing and ticks inside a band do not re-render the window').toBe(renders)
    fireEvent.change(input, { target: { value: '   ' } })
    expect(svg()).not.toHaveClass('bobbin--watch')

    tick(14_000)
    expect(dive()).toHaveClass('dive--warn')
    expect(dive()).not.toHaveClass('dive--urgent')
    tick(5_000)
    expect(dive()).toHaveClass('dive--urgent')
    expect(dive()).not.toHaveClass('dive--warn')
    // jsdom has no matchMedia, so the motion-only sweat bubble never mounts.
    expect(document.querySelector('.dive__sigh--sweat')).toBeNull()

    fireEvent.click(screen.getByTestId('skip'))
    expect(dive()).not.toHaveClass('dive--urgent')
    expect(svg()).not.toHaveClass('bobbin--watch')
    expect(svg()).toHaveClass('bobbin--shrug')
  })
})

describe('The carry across Next, through App (3.6, 10a)', () => {
  beforeEach(() => {
    vi.useFakeTimers({
      toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'],
    })
    vi.setSystemTime(T0)
    window.localStorage.clear()
    recordLanding(null)
  })

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    window.localStorage.clear()
    recordLanding(null)
  })

  const tick = (ms: number) =>
    act(() => {
      vi.advanceTimersByTime(ms)
    })

  /** Round 1 answered Exceptional (1,000 m from the surface), Next pressed 400 ms later. */
  function exceptionalThenNext(id = 'test-attempt'): void {
    save(engineStart(attemptStartingWith('chemical-elements', id), T0))
    render(<App />)
    const answer = answerOfTier('chemical-elements', 'exceptional')
    fireEvent.change(screen.getByTestId('answer-input'), { target: { value: answer.displayName } })
    fireEvent.click(screen.getByTestId('submit'))
    expect(document.querySelector('.dive')).not.toHaveClass('dive--carry')
    tick(400)
    fireEvent.click(screen.getByTestId('next'))
    tick(TICK_MS)
    expect(screen.getByTestId('round-counter')).toHaveTextContent(/^Round 2 of 7$/)
  }

  it('continues the descent in the next window, with the carried pose, children and count, until that round lands', () => {
    const restore = stubMatchMedia(false)
    try {
      exceptionalThenNext()
      const dive = document.querySelector('.dive') as HTMLElement
      expect(dive).toHaveClass('dive--carry', 'dive--carry-lamp')
      const elapsed = parseInt(dive.style.getPropertyValue('--elapsed'), 10)
      expect(elapsed).toBeGreaterThanOrEqual(400)
      expect(elapsed).toBeLessThan(800)
      expect(dive.style.getPropertyValue('--carry-y')).toBe('500px')
      expect(dive.style.getPropertyValue('--dive-ms')).toBe('1800ms')
      const svg = dive.querySelector('svg.bobbin')
      expect(svg).toHaveClass('bobbin--carry-dive', 'bobbin--carry-cheer')
      expect(svg).not.toHaveClass('bobbin--dive')
      expect(dive.querySelector('.dive__pose')).toHaveClass('dive__pose--carry-cheer')
      expect(dive.querySelectorAll('.dive__ring')).toHaveLength(SONAR_RINGS.exceptional)
      expect(dive.querySelector('.dive__arrive'), 'the arrival tag is not carried').toBeNull()
      expect(dive.querySelectorAll('.dive__stop--new')).toHaveLength(1)
      // The HUD depth continues the count: final text in the test id, the eased value in the twin.
      expect(screen.getByTestId('depth').textContent).toBe('1,000')
      const twin = document.querySelector('.depth .count__twin')
      expect(twin).not.toBeNull()
      expect(Number((twin?.textContent ?? '').replace(/,/g, ''))).toBeGreaterThan(500)
      // The input is live at once.
      expect(screen.getByTestId('answer-input')).toHaveFocus()

      fireEvent.click(screen.getByTestId('skip'))
      expect(dive).not.toHaveClass('dive--carry')
      expect(svg).not.toHaveClass('bobbin--carry-dive')
      expect(svg).toHaveClass('bobbin--shrug')
      expect(dive.querySelectorAll('.dive__ring')).toHaveLength(0)
    } finally {
      restore()
    }
  })

  it('never carries under reduced motion (jsdom), after the carry window, or after a zero landing', () => {
    exceptionalThenNext()
    expect(document.querySelector('.dive')).not.toHaveClass('dive--carry')
    cleanup()
    window.localStorage.clear()

    const restore = stubMatchMedia(false)
    try {
      save(engineStart(attemptStartingWith('chemical-elements', 'late'), T0))
      render(<App />)
      const answer = answerOfTier('chemical-elements', 'familiar')
      fireEvent.change(screen.getByTestId('answer-input'), { target: { value: answer.displayName } })
      fireEvent.click(screen.getByTestId('submit'))
      tick(700 + 1_100)
      fireEvent.click(screen.getByTestId('next'))
      tick(TICK_MS)
      expect(screen.getByTestId('round-counter')).toHaveTextContent(/^Round 2 of 7$/)
      expect(document.querySelector('.dive')).not.toHaveClass('dive--carry')

      fireEvent.click(screen.getByTestId('skip'))
      tick(400)
      fireEvent.click(screen.getByTestId('next'))
      tick(TICK_MS)
      expect(screen.getByTestId('round-counter')).toHaveTextContent(/^Round 3 of 7$/)
      expect(document.querySelector('.dive')).not.toHaveClass('dive--carry')
    } finally {
      restore()
    }
  })
})

describe('The start screen (4.1, 15)', () => {
  afterEach(() => {
    cleanup()
    window.localStorage.clear()
  })

  it('shows the title, tagline, one-liner and Play, then the closed details with the metre ladder, then the window', () => {
    render(<App />)
    const header = present(document.querySelector('header.start__head'), 'header.start__head')
    expect(header.querySelector('h1.title')).toHaveTextContent(/^Offbeat$/)
    expect(header.querySelector('.tagline')).toHaveTextContent('Trivia that rewards the less obvious answer.')
    const main = present(document.querySelector('main.start'), 'main.start')
    expect(main.querySelector('.start__line')).toHaveTextContent('Seven rounds · 25 seconds · the rarer your answer, the deeper Bobbin dives')
    expect(screen.getByTestId('start')).toHaveTextContent(/^Play$/)
    expect(screen.getByRole('button', { name: 'Play' })).toBe(screen.getByTestId('start'))

    const details = main.querySelector('details.rules') as HTMLDetailsElement
    expect(details.open).toBe(false)
    expect(details.querySelector('summary')).toHaveTextContent(/^How scoring works$/)
    const ladder = screen.getByRole('list', { name: 'Tiers and points' })
    expect(Array.from(ladder.querySelectorAll('li')).map((li) => li.textContent)).toEqual([
      'Familiar10 pts · 100 m',
      'Less obvious30 pts · 300 m',
      'Uncommon50 pts · 500 m',
      'Obscure75 pts · 750 m',
      'Exceptional100 pts · 1,000 m',
    ])
    // The bars: the five tiers on one linear scale from zero.
    const bars = Array.from(ladder.querySelectorAll<HTMLElement>('.badge__bar'))
    expect(bars.map((bar) => bar.style.width)).toEqual(['10%', '30%', '50%', '75%', '100%'])
    for (const bar of bars) expect(bar).toHaveAttribute('aria-hidden', 'true')
    expect(ladder.querySelector('.badge__leader')).toBeNull()
    expect(details.querySelector('.scoring__note')?.parentElement).not.toBe(ladder)
    expect(details.querySelector('.scoring__note')).toHaveTextContent("Skip, time's up or not in our bank: 0 pts, and Bobbin holds his depth.")
    expect(details.querySelector('ol')?.children).toHaveLength(3)
    expect(details.querySelector('.rules__sub')).toHaveTextContent('Practice game · about 3 minutes · saved on this device')

    expect(main.lastElementChild).toHaveClass('dive-wrap')
    expect(main.lastElementChild?.firstElementChild).toHaveClass('dive', 'dive--start')
    expect(document.querySelector('.dive svg.bobbin')).not.toHaveClass('bobbin--lit')
    expect(screen.queryAllByRole('img')).toHaveLength(0)
  })

  it('the saved card shows the round, the score with its depth, and the window at that depth with its stops', () => {
    let attempt = engineStart(attemptStartingWith('chemical-elements'), T0)
    const answer = answerOfTier('chemical-elements', 'exceptional')
    attempt = engineSubmit(attempt, QUESTIONS_BY_ID, answer.displayName, T0 + 1_000).attempt
    attempt = engineAdvance(attempt, T0 + 2_000)
    save(attempt)
    render(<App />)
    expect(screen.queryByTestId('start')).toBeNull()
    const saved = screen.getByRole('group', { name: 'Game in progress' })
    expect(saved.querySelector('[data-testid="round-counter"]')).toHaveTextContent(/^Round 2 of 7$/)
    expect(saved.querySelector('.saved__score')).toHaveTextContent(/^100 pts · 1,000 m$/)
    expect(document.querySelector('.dive')).toHaveAttribute('data-zone', 'lantern-dark')
    expect(document.querySelector('.dive svg.bobbin')).toHaveClass('bobbin--lit')
    expect(document.querySelectorAll('.dive__stop')).toHaveLength(1)
  })
})

// ---------------------------------------------------------------------------
// The summary, step E (docs/UI_BRIEF.md 3.9, 4.4, 6.10, 6.11 and section 10)
// ---------------------------------------------------------------------------

describe('DiveProfile (3.9)', () => {
  afterEach(() => cleanup())

  const game = completedAttempt('profile-game')
  const finalM = totalPoints(game) * 10

  it('spans 500 to 600 m below the final depth, between 1,500 and 7,600 m', () => {
    expect(profileSpan(0)).toBe(1500)
    expect(profileSpan(900)).toBe(1500)
    expect(profileSpan(2350)).toBe(3000)
    expect(profileSpan(3150)).toBe(4000)
    expect(profileSpan(5600)).toBe(6500)
    expect(profileSpan(7000)).toBe(7600)
  })

  it('names every zone line in the span, compact where the band is thin, and the surface only on shallow spans', () => {
    const names = (m: number) => profilePlates(m).plates.map((p) => `${p.zone.key}${p.compact ? '*' : ''}`)
    expect(names(900)).toEqual(['shallows', 'gloaming', 'lantern-dark'])
    expect(names(1900)).toEqual(['shallows*', 'gloaming', 'lantern-dark', 'quiet*'])
    expect(names(2350)).toEqual(['shallows*', 'gloaming', 'lantern-dark', 'quiet'])
    expect(names(3150)).toEqual(['gloaming', 'lantern-dark', 'quiet'])
    expect(names(4000)).toEqual(['gloaming', 'lantern-dark', 'quiet', 'trench*'])
    expect(names(5600)).toEqual(['gloaming', 'lantern-dark', 'quiet', 'trench'])
    expect(names(7000)).toEqual(['gloaming*', 'lantern-dark', 'quiet', 'trench'])
    expect(profilePlates(7000).lines.map((l) => l.zone.key)).toEqual(['gloaming', 'lantern-dark', 'quiet', 'trench'])
  })

  it('is the one image, labelled with describeProfile, drawn finished without the reveal', () => {
    const { container } = render(<DiveProfile rounds={game.rounds} finalM={finalM} reveal={false} />)
    const img = screen.getByRole('img')
    expect(img).toHaveAttribute('aria-label', describeProfile(game.rounds, finalM))
    expect(img).toHaveClass('dive', 'dive--profile')
    expect(img).not.toHaveClass('dive--reveal')
    expect(container.querySelectorAll('.profile__stop')).toHaveLength(7)
    expect(container.querySelectorAll('.profile__stop--zero')).toHaveLength(game.rounds.filter((r) => r.points === 0).length)
    const svg = container.querySelector('svg.bobbin')
    expect(svg).not.toHaveClass('bobbin--dive')
    expect(svg).not.toHaveClass('bobbin--cheer')
    expect(svg?.classList.contains('bobbin--lit')).toBe(finalM >= 1000)
    expect(container.querySelector('.dive__ring')).toBeNull()
    expect(container.querySelector('.profile__stop')?.getAttribute('style')).not.toContain('animation-delay')
  })

  it('reads as its label only: every plate and stop inside the image is aria-hidden', () => {
    const { container } = render(<DiveProfile rounds={game.rounds} finalM={finalM} reveal={false} />)
    const plates = container.querySelectorAll('.profile__plate')
    expect(plates.length).toBeGreaterThan(0)
    for (const el of [...Array.from(plates), ...Array.from(container.querySelectorAll('.profile__stop'))]) {
      expect(el).toHaveAttribute('aria-hidden', 'true')
    }
  })

  it('draws the landmarks of 3.9 from PLACES, without the round-window-only ones', () => {
    expect(PROFILE_PLACES.map((p) => p.key)).toEqual(['jelly-420', 'jelly-780', 'wreck', 'chest', 'angler', 'octo', 'vent'])
  })

  it('holds the anglerfish and the vent above the next zone line and off their neighbours, at every depth', () => {
    const SCALE = 0.6
    for (let final = 0; final <= 7000; final += 50) {
      const span = profileSpan(final)
      const drawn = PROFILE_PLACES.filter((p) => p.m <= span).map((p) => ({ p, at: profilePlacement(p, final) }))
      for (const heightPx of [236, 276, 300, 320, 370, 419, 420, 440, 700]) {
        const lineY = (m: number) => ((12 + (80 * m) / span) / 100) * heightPx
        const shown = drawn.filter(({ at }) => heightPx >= 420 || !at.tight)
        for (const { p, at } of shown) {
          const top = at.topPx(heightPx)
          const bottom = top + p.h * SCALE
          const where = `${p.key}, ${final} m, ${heightPx} px`
          if (p.key === 'angler') expect(bottom, where).toBeLessThan(lineY(2500))
          if (p.key === 'vent') expect(bottom, where).toBeLessThan(lineY(5000))
          for (const other of shown) {
            // The two that are held; the jellies may trail into the drawing below them, as they always could.
            if (other.p.side !== p.side || other.p.m <= p.m || !['angler', 'vent'].includes(other.p.key)) continue
            expect(bottom, `${where}: clear of ${other.p.key}`).toBeLessThanOrEqual(other.at.topPx(heightPx) + 0.05)
          }
        }
      }
    }
    // Only the anglerfish ever gives way, and only on dives too deep for a phone to fit it under the wreck.
    const tight = (final: number) => PROFILE_PLACES.filter((p) => p.m <= profileSpan(final) && profilePlacement(p, final).tight).map((p) => p.key)
    expect(tight(3350)).toEqual([])
    expect(tight(7000)).toEqual(['angler'])
  })

  it('draws those placements: the held tops and the class that hides a drawing with no room', () => {
    const { container } = render(<DiveProfile rounds={game.rounds} finalM={7000} reveal={false} />)
    const source = readFileSync('src/ui/components/dive/DiveProfile.tsx', 'utf8')
    expect(source).toContain('top: placement.top')
    const angler = present(container.querySelector('.dive__lm--angler'), 'the anglerfish')
    expect(angler).toHaveClass('profile__lm--tight')
    expect(container.querySelector('.dive__lm--vent')).not.toHaveClass('profile__lm--tight')
    for (const key of ['angler', 'vent']) {
      const place = present(PROFILE_PLACES.find((p) => p.key === key), key)
      expect(profilePlacement(place, 7000).top).toMatch(/^min\(/)
    }
    expect(readFileSync('src/ui/styles.css', 'utf8')).toMatch(/@container \(height < 420px\) \{\s*\.dive--profile \.profile__lm--tight \{\s*display: none/)
  })

  it('paints the zone lines under the landmarks, so none is struck through', () => {
    const { container } = render(<DiveProfile rounds={game.rounds} finalM={finalM} reveal={false} />)
    const children = Array.from(present(container.querySelector('.dive--profile'), 'the profile').children)
    const at = (selector: string) => children.flatMap((el, i) => (el.matches(selector) ? [i] : []))
    expect(at('.profile__zone').length).toBeGreaterThan(0)
    expect(at('.dive__lm--angler')).toHaveLength(1)
    expect(Math.max(...at('.profile__zone'))).toBeLessThan(Math.min(...at('.dive__lm')))
  })

  it('profileSlots: no two stops overlap, none half-hides behind Bobbin, the last one is behind him', () => {
    const final = 3650
    const entries = [100, 400, 900, 1650, 1650, 2650, 3550, final].map((m, i) => ({ m, zero: i === 4 }))
    for (const [heightPx, bobbinPx] of [
      [236, 56],
      [440, 72],
    ] as const) {
      const slots = profileSlots(entries, final, heightPx, bobbinPx)
      const px = (m: number) => ((12 + (80 * m) / profileSpan(final)) / 100) * heightPx
      entries.forEach((a, i) => {
        const k = slots[i] ?? 0
        if (a.m === final) {
          expect(k, 'at the final depth: behind his hull').toBe(0)
          return
        }
        if (Math.abs(px(a.m) - px(final)) < bobbinPx / 2 + 9) expect(Math.abs(k * 20), `${a.m} m clears his hull`).toBeGreaterThanOrEqual(bobbinPx * 0.33 + 9)
        entries.forEach((b, j) => {
          if (j <= i || slots[j] !== k || b.m === final) return
          expect(Math.abs(px(a.m) - px(b.m)), `${a.m} m and ${b.m} m share slot ${k}`).toBeGreaterThanOrEqual(20)
        })
      })
      expect(slots[4], 'the zero round beside the Obscure at the same depth').not.toBe(slots[3])
    }
  })

  it('profileSlots: right of the cable only, within the slot band, and a round held at the final depth beside Bobbin', () => {
    const game = (depths: number[], zero: (i: number) => boolean) => depths.map((m, i) => ({ m, zero: zero(i) }))
    const games = [
      game([100, 200, 300, 400, 500, 600, 700], () => false),
      game([100, 200, 500, 600, 900, 1000, 1100], () => false),
      game([100, 400, 900, 1650, 2650, 2650, 2650], (i) => i >= 5),
      game([1000, 2000, 3000, 4000, 5000, 6000, 6000], (i) => i === 6),
      game([0, 0, 100, 100, 100, 100, 100], (i) => i < 2 || i > 2),
    ]
    for (const entries of games) {
      const final = entries[entries.length - 1]?.m ?? 0
      for (const [heightPx, bobbinPx] of [
        [236, 56],
        [440, 72],
      ] as const) {
        const slots = profileSlots(entries, final, heightPx, bobbinPx)
        expect(Math.min(...slots), `${final} m: never left of the cable`).toBeGreaterThanOrEqual(0)
        expect(Math.max(...slots), `${final} m: within the slot band`).toBeLessThanOrEqual(PROFILE_SLOT_MAX)
        entries.forEach((e, i) => {
          if (e.m !== final || final === 0) return
          if (e.zero) expect((slots[i] ?? 0) * 20, `${final} m: a held round at the end clears his hull`).toBeGreaterThanOrEqual(bobbinPx * 0.33 + 9)
          else expect(slots[i], `${final} m: the scoring stop at the end is behind him`).toBe(0)
        })
      }
    }
    // A 0 m game: Bobbin idle at the surface with every stop behind him (3.9).
    expect(profileSlots(game([0, 0, 0, 0, 0, 0, 0], () => true), 0, 236, 56)).toEqual([0, 0, 0, 0, 0, 0, 0])
    // The right-hand landmarks keep clear of the widest slot's plate.
    expect(PROFILE_SLOT_CLEAR_PX).toBeGreaterThanOrEqual(PROFILE_SLOT_MAX * 20 + 9)
  })

  it('with the reveal: Bobbin rides and cheers, two gold rings, the lamp and the stops timed to the cable', () => {
    const rounds = completedAttempt('reveal-game').rounds
    const m = rounds.reduce((sum, r) => sum + r.points * 10, 0)
    const { container } = render(<DiveProfile rounds={rounds} finalM={m} reveal />)
    const img = screen.getByRole('img')
    expect(img).toHaveClass('dive--reveal')
    expect(container.querySelector('svg.bobbin')).toHaveClass('bobbin--dive', 'bobbin--cheer')
    expect(container.querySelector('.dive__pose')).toHaveClass('dive__pose--cheer')
    expect(container.querySelectorAll('.profile__rig .dive__ring')).toHaveLength(2)
    if (m >= 1000) expect(img.style.getPropertyValue('--lamp-at')).toBe(`${crossingDelayMs(0, m, 1000, REVEAL_MS)}ms`)
    let at = 0
    const stops = Array.from(container.querySelectorAll<HTMLElement>('.profile__stop'))
    rounds.forEach((r, i) => {
      at += r.points * 10
      expect(stops[i]?.style.animationDelay).toBe(`${crossingDelayMs(0, m, at, REVEAL_MS)}ms`)
    })
  })

  it('a zero-point game: Bobbin idle at the surface, no cable, no ride, no rings', () => {
    const rounds = completedAttempt('zero-game').rounds.map((r) => ({ ...r, outcome: 'skipped' as const, tier: null, points: 0 }))
    const { container } = render(<DiveProfile rounds={rounds} finalM={0} reveal />)
    expect(container.querySelector('.profile__cable')).toBeNull()
    expect(container.querySelector('svg.bobbin')).not.toHaveClass('bobbin--dive')
    expect(container.querySelector('.dive__ring')).toBeNull()
    expect(container.querySelector('.profile__plate')).toHaveTextContent('The Shallows')
  })

  it('stays within 220 nodes at 0, 3,150 and 7,000 m with seven stops and the reveal (3.9)', () => {
    const restore = stubMatchMedia(false)
    try {
      const base = completedAttempt('cap-game').rounds
      const withPoints = (points: number[]): RoundState[] =>
        base.map((r, i) => ({ ...r, points: points[i] ?? 0, outcome: (points[i] ?? 0) > 0 ? 'recognized' : 'skipped', tier: (points[i] ?? 0) > 0 ? 'exceptional' : null }))
      const cases: [number, RoundState[]][] = [
        [0, withPoints([0, 0, 0, 0, 0, 0, 0])],
        [3150, withPoints([10, 30, 0, 50, 50, 75, 100])],
        [7000, withPoints([100, 100, 100, 100, 100, 100, 100])],
      ]
      for (const [m, rounds] of cases) {
        const { container, unmount } = render(<DiveProfile rounds={rounds} finalM={m} reveal />)
        expect(container.querySelectorAll('.profile__stop'), `${m} m: seven stops`).toHaveLength(7)
        expect(diveNodes(container), `${m} m`).toBeLessThanOrEqual(220)
        unmount()
      }
    } finally {
      restore()
    }
  })
})

describe('ShareTicket (6.11)', () => {
  afterEach(() => cleanup())

  it('shows the share text three lines verbatim on an aria-hidden slip, then its buttons', () => {
    const text = buildShareText(completedAttempt('ticket-game'))
    const { container } = render(
      <ShareTicket text={text}>
        <button type="button">Copy results</button>
      </ShareTicket>,
    )
    const slip = container.querySelector('.ticket__slip')
    expect(slip).toHaveAttribute('aria-hidden', 'true')
    expect(Array.from(slip?.querySelectorAll('p') ?? []).map((p) => p.textContent)).toEqual(text.split('\n'))
    expect(container.querySelector('.ticket__actions')).toContainElement(screen.getByRole('button', { name: 'Copy results' }))
  })
})

describe('The summary through App (4.4)', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
  })
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('leads with the depth, the zone, the title, the goal and the total, and one image: the profile', () => {
    const complete = completedAttempt('summary-game')
    save(complete)
    render(<App />)
    const total = totalPoints(complete)
    const m = total * 10
    expect(screen.getByTestId('depth')).toHaveTextContent(new RegExp(`^${formatMetres(m)}$`))
    expect(screen.getByTestId('rank')).toHaveTextContent(new RegExp(`^You reached ${zoneFor(m).name}$`))
    expect(document.querySelector('.divecard__title')).toHaveTextContent(`Title: ${zoneFor(m).title}`)
    // 2,950 m: the next line is too far for any one answer, so the goal is the distance alone.
    expect(goalHint(complete.rounds, m)).toBeNull()
    expect(document.querySelector('.divecard__next')?.textContent).toBe(nextGoal(m))
    expect(screen.getByTestId('total')).toHaveTextContent(new RegExp(`^${total}\\s*pts$`))
    expect(screen.getByRole('heading', { level: 1, name: 'Game complete' })).toHaveAccessibleDescription(new RegExp(`^${total}\\s*pts$`))
    const imgs = screen.getAllByRole('img')
    expect(imgs).toHaveLength(1)
    expect(imgs[0]).toHaveAttribute('aria-label', describeProfile(complete.rounds, m))
    expect(imgs[0]?.closest('.dive-wrap')).toHaveClass('dive-wrap--profile')
    // The ticket and the recap's depth lines, after each row's points.
    expect(Array.from(document.querySelectorAll('.ticket__slip p')).map((p) => p.textContent)).toEqual(buildShareText(complete).split('\n'))
    const rows = screen.getAllByTestId('recap-row')
    complete.rounds.forEach((r, i) => {
      const depthLine = rows[i]?.querySelector('.recap__depth')
      expect(depthLine).toHaveTextContent(r.points > 0 ? `+${formatMetres(r.points * 10)} m` : 'Stayed put')
      const pts = rows[i]?.querySelector('[data-testid="recap-points"]')
      expect(pts?.compareDocumentPosition(depthLine as Node)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    })
    // jsdom has no motion: everything is drawn finished, no twin counts.
    expect(document.querySelector('.divecard--reveal, .dive--reveal, .count__twin')).toBeNull()
  })

  it('names the single answer that would have covered the gap, when there is one', () => {
    let attempt = attemptStartingWith('chemical-elements', 'hinted-game')
    for (let i = 0; i < 7; i++) {
      const t = T0 + i * 60_000
      attempt = engineStart(attempt, t)
      const id = present(attempt.rounds[i], `round ${i + 1}`).questionId
      attempt =
        i < 2
          ? engineSubmit(attempt, QUESTIONS_BY_ID, answerOfTier(id, 'exceptional').displayName, t + 1_000).attempt
          : engineSkip(attempt, t + 1_000)
      attempt = engineAdvance(attempt, t + 2_000)
    }
    save(attempt)
    render(<App />)
    expect(document.querySelector('.divecard__next')?.textContent).toBe(
      '500 m short of The Quiet. Uncommon in round 3 would have reached it.',
    )
  })

  it('plays the reveal once per completion: the session guard is read on mount and written after it', () => {
    const restore = stubMatchMedia(false)
    try {
      const complete = completedAttempt('guarded-game')
      save(complete)
      const first = render(<App />)
      expect(document.querySelector('.divecard')).toHaveClass('divecard--reveal')
      expect(document.querySelector('.dive--profile')).toHaveClass('dive--reveal')
      expect(screen.getByTestId('depth')).toHaveTextContent(formatMetres(totalPoints(complete) * 10))
      expect(sessionStorage.getItem(REVEALED_KEY)).toBe(complete.id)
      first.unmount()

      // A reload of the same attempt: finished at once.
      render(<App />)
      expect(document.querySelector('.divecard--reveal, .dive--reveal, .dive__ring')).toBeNull()
      cleanup()

      // Another attempt plays it again.
      const other = completedAttempt('another-game')
      save(other)
      render(<App />)
      expect(document.querySelector('.dive--profile')).toHaveClass('dive--reveal')
    } finally {
      restore()
    }
  })

  it('still renders, with the reveal, when session storage throws', () => {
    const restore = stubMatchMedia(false)
    save(completedAttempt('blocked-game'))
    const realGet = Storage.prototype.getItem
    const realSet = Storage.prototype.setItem
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(function (this: Storage, key: string) {
      if (this === window.sessionStorage) throw new Error('blocked')
      return realGet.call(this, key)
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key: string, value: string) {
      if (this === window.sessionStorage) throw new Error('blocked')
      realSet.call(this, key, value)
    })
    try {
      render(<App />)
      expect(screen.getByRole('heading', { level: 1, name: 'Game complete' })).toBeInTheDocument()
      expect(document.querySelector('.dive--profile')).toHaveClass('dive--reveal')
    } finally {
      restore()
    }
  })
})

describe('DiveProfile repeated holds', () => {
  afterEach(() => cleanup())

  it('counts each run of holds at its own depth and describes all seven rounds', () => {
    const rounds: RoundState[] = completedAttempt().rounds.map((round, i) =>
      i === 2 || i === 3
        ? { ...round, points: 10, outcome: 'recognized', tier: 'familiar' }
        : { ...round, points: 0, outcome: 'skipped', tier: null },
    )
    const { container } = render(<DiveProfile rounds={rounds} finalM={200} reveal />)
    const groups = Array.from(container.querySelectorAll<HTMLElement>('.profile__stop--group'))
    expect(groups.map((group) => group.textContent)).toEqual(['×2', '×3'])
    expect(groups.map((group) => group.style.animationDelay)).toEqual(['0ms', `${REVEAL_MS}ms`])
    expect(container.querySelectorAll('.profile__stop')).toHaveLength(4)
    expect(screen.getByRole('img')).toHaveAttribute('aria-label', describeProfile(rounds, 200))
  })

  it('keeps a crowded hold clear of the stops one Familiar apart on either side', () => {
    const stops = [0, 0, 100, 100, 100, 200, 200].map((m, i) => ({ m, zero: i !== 2 && i !== 5 }))
    const slots = profileSlots(stops, 200, 236, 56)
    expect(slots[3]).toBe(slots[4])
    expect([slots[0], slots[2], slots[6]]).not.toContain(slots[3])
  })
})
