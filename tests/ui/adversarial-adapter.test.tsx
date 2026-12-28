// @vitest-environment jsdom
// Adversarial review of the browser adapter (src/ui/useAttempt.ts, storage.ts,
// App.tsx) against docs/UI_BRIEF.md and the engine's notes to the interface.
// "[note N]" refers to the engine fixer's numbered notes. Tests marked "(was a GAP)"
// describe behaviour the review found missing; the adapter has since been fixed.
// A reload reopens an active or finalized round directly; only a saved round that
// was never displayed (pending) goes through the start screen's Resume card.
import '@testing-library/jest-dom/vitest'
import { StrictMode } from 'react'
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ROUND_MS, SUBMIT_GRACE_MS } from '../../src/engine/types'
import type { AttemptState } from '../../src/engine/types'
import { currentRound, startRound as engineStartRound, totalPoints } from '../../src/engine/game'
import { getAnswerIndex } from '../../src/engine/matcher'
import { parseAttempt } from '../../src/engine/storage'
import * as engine from '../../src/engine'
import { QUESTIONS, getQuestion } from '../../src/content'
import App from '../../src/ui/App'
import { NEXT_GUARD_MS } from '../../src/ui/screens/RoundScreen'
import { NOTICE_QUESTIONS_UPDATED, NOTICE_SAVED_GAME_DISCARDED, STORAGE_KEY } from '../../src/ui/storage'
import { TICK_MS, useAttempt } from '../../src/ui/useAttempt'
import { T0, attemptStartingWith, completedAttempt, readSaved, readSavedRaw, save, saveRaw } from './helpers'

// The interface reaches the engine through its index. Every state-changing entry
// point is wrapped so the tests can count calls and inspect the `now` each received.
// Fixtures in ./helpers import the engine modules directly and never touch these.
vi.mock('../../src/engine', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/engine')>()
  return {
    ...actual,
    createAttempt: vi.fn(actual.createAttempt),
    startRound: vi.fn(actual.startRound),
    submitAnswer: vi.fn(actual.submitAnswer),
    skipRound: vi.fn(actual.skipRound),
    expireRound: vi.fn(actual.expireRound),
    advance: vi.fn(actual.advance),
    reconcile: vi.fn(actual.reconcile),
  }
})

const spies = {
  createAttempt: vi.mocked(engine.createAttempt),
  startRound: vi.mocked(engine.startRound),
  submitAnswer: vi.mocked(engine.submitAnswer),
  skipRound: vi.mocked(engine.skipRound),
  expireRound: vi.mocked(engine.expireRound),
  advance: vi.mocked(engine.advance),
  reconcile: vi.mocked(engine.reconcile),
}

/** Every `now` the interface handed to a state-changing engine function. */
function allNowArgs(): unknown[] {
  return [
    ...spies.createAttempt.mock.calls.map(([, opts]) => opts.now),
    ...spies.startRound.mock.calls.map(([, now]) => now),
    ...spies.submitAnswer.mock.calls.map(([, , , now]) => now),
    ...spies.skipRound.mock.calls.map(([, now]) => now),
    ...spies.expireRound.mock.calls.map(([, now]) => now),
    ...spies.advance.mock.calls.map(([, now]) => now),
    ...spies.reconcile.mock.calls.map(([, now]) => now),
  ]
}

const ELEMENTS = 'chemical-elements'
/** A round started at T0 closes its submission window at CLOSE (deadline + grace). */
const DEADLINE = T0 + ROUND_MS
const CLOSE = DEADLINE + SUBMIT_GRACE_MS

function tick(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms)
  })
}

function typeAnswer(text: string) {
  fireEvent.change(screen.getByTestId('answer-input'), { target: { value: text } })
}

function clickSubmit() {
  fireEvent.click(screen.getByTestId('submit'))
}

function submitForm() {
  fireEvent.submit(screen.getByTestId('answer-input').closest('form')!)
}

/** Simulates the tab becoming visible: the adapter must tick at once. */
function becomeVisible() {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' })
  document.dispatchEvent(new Event('visibilitychange'))
}

/** Save a fresh attempt whose round 1 is `questionId`, render, press Resume: the round is active, started at T0. */
function resumeFresh(questionId = ELEMENTS, ui: 'plain' | 'strict' = 'plain') {
  save(attemptStartingWith(questionId))
  render(ui === 'strict' ? <StrictMode><App /></StrictMode> : <App />)
  fireEvent.click(screen.getByTestId('resume'))
  expect(screen.getByTestId('answer-input')).toBeInTheDocument()
  expect(currentRound(readSaved()!)).toMatchObject({ status: 'active', startedAt: T0, deadline: DEADLINE })
}

function savedRound() {
  return currentRound(readSaved()!)
}

describe('adversarial: browser adapter', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(T0)
    vi.spyOn(Math, 'random').mockReturnValue(0.999_999)
    window.localStorage.clear()
    // mockReset also restores the original implementation after a test made a spy throw.
    for (const spy of Object.values(spies)) spy.mockReset()
  })

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    vi.restoreAllMocks()
    window.localStorage.clear()
  })

  // -------------------------------------------------------------------------
  describe('startRound: exactly once per pending round', () => {
    it('StrictMode double-invoked updaters yield one deadline; later clock reads never reach startRound', () => {
      // Every clock read returns a later millisecond, so a repeated startRound WOULD move the deadline.
      let clock = T0
      vi.spyOn(Date, 'now').mockImplementation(() => (clock += 1))

      render(
        <StrictMode>
          <App />
        </StrictMode>,
      )
      fireEvent.click(screen.getByTestId('start'))

      const nows = spies.startRound.mock.calls.map(([, now]) => now)
      const firstNow = nows[0]!
      // StrictMode (development) runs the functional updater twice; `now` was captured once, outside it.
      expect(nows.length).toBeGreaterThanOrEqual(2)
      expect(new Set(nows)).toEqual(new Set([firstNow]))
      const deadlines = new Set(spies.startRound.mock.results.map((r) => currentRound(r.value as AttemptState).deadline))
      expect(deadlines).toEqual(new Set([firstNow + ROUND_MS]))
      expect(savedRound()).toMatchObject({ status: 'active', startedAt: firstNow, deadline: firstNow + ROUND_MS })

      // Re-renders of the active round (ticks, typing) never reach startRound although the clock keeps moving.
      const calls = spies.startRound.mock.calls.length
      tick(TICK_MS * 8)
      typeAnswer('x')
      expect(clock).toBeGreaterThan(firstNow + 8)
      expect(spies.startRound).toHaveBeenCalledTimes(calls)
      expect(savedRound().deadline).toBe(firstNow + ROUND_MS)

      // The guard the adapter relies on for a mount-time double effect (StrictMode remount of a pending
      // round, e.g. once a reload resumes directly): a second call with a later clock must not move the deadline.
      const active = spies.startRound.mock.results[0]!.value as AttemptState
      expect(engineStartRound(active, firstNow + 5_000)).toBe(active)
    })

    it('a reload of an active round never calls startRound and keeps the saved round byte-for-byte (StrictMode)', () => {
      const active = engineStartRound(attemptStartingWith(ELEMENTS), T0 - 3_000)
      save(active)
      const rawBefore = readSavedRaw()!

      render(
        <StrictMode>
          <App />
        </StrictMode>,
      )
      // Direct resume: the round reopens at once, with no Resume card in between.
      expect(screen.queryByTestId('resume')).not.toBeInTheDocument()
      expect(screen.getByTestId('round-counter')).toHaveTextContent('Round 1 of 7')
      expect(screen.getByTestId('prompt')).toHaveTextContent(getQuestion(ELEMENTS).prompt)
      expect(screen.getByTestId('timer')).toHaveTextContent('22 s')
      expect(spies.startRound).not.toHaveBeenCalled()
      expect(readSavedRaw()).toBe(rawBefore)

      tick(TICK_MS * 4)
      expect(screen.getByTestId('timer')).toHaveTextContent('21 s')
      expect(spies.startRound).not.toHaveBeenCalled()
      expect(readSavedRaw()).toBe(rawBefore)
    })

    it('a saved game whose current round is still pending is started exactly once, when Resume shows it', () => {
      save(attemptStartingWith(ELEMENTS)) // round 1 pending: Next was pressed and the page died before the clock started
      render(<App />)
      expect(spies.startRound).not.toHaveBeenCalled() // the start screen does not start the clock
      vi.setSystemTime(T0 + 60_000)
      fireEvent.click(screen.getByTestId('resume'))
      expect(spies.startRound).toHaveBeenCalledTimes(1)
      expect(savedRound()).toMatchObject({ status: 'active', startedAt: T0 + 60_000, deadline: T0 + 60_000 + ROUND_MS })
      expect(screen.getByTestId('timer')).toHaveTextContent('25 s')
    })
  })

  // -------------------------------------------------------------------------
  describe('persistence', () => {
    it('writes the whole attempt after every state change and never a partial one; ticks do not write', () => {
      const setItem = vi.spyOn(Storage.prototype, 'setItem')
      const { result } = renderHook(() => useAttempt())
      const expectSavedIsCurrent = () => {
        expect(result.current.attempt).not.toBeNull()
        expect(JSON.parse(readSavedRaw()!)).toEqual(result.current.attempt)
      }

      act(() => result.current.actions.start())
      expectSavedIsCurrent()
      expect(currentRound(result.current.attempt!).status).toBe('active')

      // While a round is active the clock ticks but nothing changes: no writes.
      const writesBefore = setItem.mock.calls.length
      tick(TICK_MS * 10)
      expect(setItem.mock.calls.length).toBe(writesBefore)

      act(() => result.current.actions.submit('Egypt'))
      expectSavedIsCurrent()
      expect(currentRound(result.current.attempt!).outcome).toBe('recognized')

      act(() => result.current.actions.next())
      expectSavedIsCurrent()
      expect(result.current.attempt!.currentRound).toBe(1)
      expect(currentRound(result.current.attempt!).status).toBe('active')

      act(() => result.current.actions.skip())
      expectSavedIsCurrent()
      expect(currentRound(result.current.attempt!).outcome).toBe('skipped')

      act(() => result.current.actions.next())
      tick(ROUND_MS + SUBMIT_GRACE_MS) // expiry through the ticker
      expectSavedIsCurrent()
      expect(currentRound(result.current.attempt!).outcome).toBe('timed-out')

      for (let i = 2; i < 7; i++) {
        act(() => result.current.actions.next())
        if (i < 6) act(() => result.current.actions.skip())
        expectSavedIsCurrent()
      }
      act(() => result.current.actions.skip())
      act(() => result.current.actions.next())
      expectSavedIsCurrent()
      expect(result.current.attempt!.status).toBe('complete')
      expect(result.current.attempt!.completedAt).toEqual(expect.any(Number))

      // Every write was a complete, parseable attempt (never a half-updated state).
      const writes = setItem.mock.calls.filter(([key]) => key === STORAGE_KEY)
      expect(writes.length).toBeGreaterThan(10)
      for (const [, value] of writes) expect(parseAttempt(value)).not.toBeNull()
    })

    it('an engine call that changes nothing (double Next, double Skip, Next on an active round) does not write', () => {
      const setItem = vi.spyOn(Storage.prototype, 'setItem')
      const { result } = renderHook(() => useAttempt())
      act(() => result.current.actions.start())
      const before = result.current.attempt
      const writes = setItem.mock.calls.length
      act(() => result.current.actions.next()) // round is active, advance returns the same object
      expect(result.current.attempt).toBe(before)
      expect(setItem.mock.calls.length).toBe(writes)
      act(() => result.current.actions.skip())
      const skipped = result.current.attempt
      act(() => result.current.actions.skip()) // already finalized
      expect(result.current.attempt).toBe(skipped)
      expect(setItem.mock.calls.length).toBe(writes + 1)
    })
  })

  // -------------------------------------------------------------------------
  describe('loading', () => {
    it('discards corrupt JSON and a foreign schemaVersion silently and clears the key', () => {
      const valid = attemptStartingWith(ELEMENTS)
      const junk = ['{"schemaVersion":1,', JSON.stringify({ ...valid, schemaVersion: 2 }), JSON.stringify({ ...valid, mode: 'ranked' })]
      for (const raw of junk) {
        saveRaw(raw)
        render(<App />)
        expect(screen.getByTestId('start')).toBeInTheDocument()
        expect(screen.queryByTestId('notice')).not.toBeInTheDocument()
        expect(screen.queryByTestId('resume')).not.toBeInTheDocument()
        expect(readSavedRaw()).toBeNull()
        cleanup()
      }
    })

    it('StrictMode: a saved game naming a retired question is discarded with the notice although the initializer runs twice', () => {
      const attempt = attemptStartingWith('us-states')
      save({ ...attempt, rounds: attempt.rounds.map((r, i) => (i === 5 ? { ...r, questionId: 'retired' } : r)) })
      render(
        <StrictMode>
          <App />
        </StrictMode>,
      )
      expect(screen.getByTestId('notice')).toHaveTextContent(NOTICE_SAVED_GAME_DISCARDED)
      expect(screen.getByTestId('start')).toBeInTheDocument()
      expect(readSavedRaw()).toBeNull()
      // Starting a new game clears the notice.
      fireEvent.click(screen.getByTestId('start'))
      expect(screen.queryByTestId('notice')).not.toBeInTheDocument()
    })

    it('a question version change keeps the game, keeps the recorded version and keeps the notice while playing', () => {
      const active = engineStartRound(attemptStartingWith(ELEMENTS), T0 - 2_000)
      save({ ...active, rounds: active.rounds.map((r, i) => (i === 0 ? { ...r, questionVersion: 99 } : r)) })
      render(<App />)
      expect(screen.getByTestId('notice')).toHaveTextContent(NOTICE_QUESTIONS_UPDATED)
      expect(screen.getByTestId('answer-input')).toBeInTheDocument() // an active round reopens directly
      typeAnswer('Aluminium')
      clickSubmit()
      expect(screen.getByTestId('result-outcome')).toHaveTextContent('Aluminium')
      expect(screen.getByTestId('notice')).toBeInTheDocument()
      expect(savedRound().questionVersion).toBe(99)
    })

    it('an overdue saved round is finalized by reconcile on load, written back once, and shown as "Time\'s up" at once', () => {
      save(engineStartRound(attemptStartingWith(ELEMENTS), T0 - ROUND_MS - SUBMIT_GRACE_MS - 5_000))
      render(<App />)
      expect(spies.reconcile).toHaveBeenCalled()
      for (const [, now] of spies.reconcile.mock.calls) expect(now).toBe(T0)
      expect(savedRound()).toMatchObject({ status: 'finalized', outcome: 'timed-out', finalizedAt: T0, points: 0 })
      // Finalized but not yet advanced: the result reopens directly, no Resume card.
      expect(screen.queryByTestId('resume')).not.toBeInTheDocument()
      expect(screen.getByTestId('round-counter')).toHaveTextContent('Round 1 of 7')
      expect(screen.getByTestId('result-outcome')).toHaveTextContent("Time's up")
      expect(screen.getByTestId('next')).toHaveFocus()
      expect(spies.startRound).not.toHaveBeenCalled()
    })

    it('a reload inside the grace window keeps the round open until the window closes', () => {
      // Deadline passed 300 ms ago: the digits read 0 s but the window is open for another 450 ms.
      save(engineStartRound(attemptStartingWith(ELEMENTS), T0 - ROUND_MS - 300))
      render(<App />)
      expect(screen.queryByTestId('resume')).not.toBeInTheDocument()
      expect(screen.getByTestId('timer')).toHaveTextContent('0 s')
      expect(screen.queryByTestId('result')).not.toBeInTheDocument()
      typeAnswer('Aluminium')
      clickSubmit()
      expect(screen.getByTestId('result-outcome')).toHaveTextContent('Aluminium')
      expect(screen.getByTestId('result-points')).toHaveTextContent('+10 pts')
    })

    it('a round reopened inside the grace window is closed by the ticker, with no startRound call', () => {
      save(engineStartRound(attemptStartingWith(ELEMENTS), T0 - ROUND_MS - 300))
      render(<App />)
      expect(screen.getByTestId('timer')).toHaveTextContent('0 s')
      tick(TICK_MS * 2) // 500 ms later the window has closed
      expect(savedRound()).toMatchObject({ outcome: 'timed-out', finalizedAt: T0 + TICK_MS * 2 })
      expect(screen.getByTestId('result-outcome')).toHaveTextContent("Time's up")
      expect(screen.getByTestId('next')).toHaveFocus()
      expect(spies.startRound).not.toHaveBeenCalled()
    })

    it('only a saved round that was never displayed (pending) goes through the Resume card', () => {
      save(attemptStartingWith(ELEMENTS))
      render(<App />)
      expect(screen.getByTestId('resume')).toBeInTheDocument()
      expect(screen.getByTestId('start-over')).toBeInTheDocument()
      expect(screen.getByTestId('round-counter')).toHaveTextContent(/^Round 1 of 7$/)
      expect(screen.queryByTestId('prompt')).not.toBeInTheDocument()
      expect(screen.queryByTestId('timer')).not.toBeInTheDocument()
      expect(spies.startRound).not.toHaveBeenCalled()
    })
  })

  // -------------------------------------------------------------------------
  describe('the clock', () => {
    it('reads Date.now() once per tick and passes that same value to expireRound', () => {
      const { result } = renderHook(() => useAttempt())
      act(() => result.current.actions.start())
      const nowSpy = vi.spyOn(Date, 'now')
      spies.expireRound.mockClear()
      nowSpy.mockClear()
      tick(TICK_MS)
      expect(spies.expireRound).toHaveBeenCalledTimes(1)
      expect(nowSpy).toHaveBeenCalledTimes(1)
      const [, nowGiven] = spies.expireRound.mock.calls[0]!
      expect(nowGiven).toBe(result.current.now)
      expect(result.current.now).toBe(T0 + TICK_MS)
      expect(result.current.remainingMs).toBe(ROUND_MS - TICK_MS)
    })

    it('[note 3] at exactly deadline + grace, a submit queued before the tick is graded; one queued after it is late', () => {
      // Order 1: submit, then the tick (both read the same clock value CLOSE).
      resumeFresh()
      vi.setSystemTime(CLOSE)
      typeAnswer('Aluminium')
      act(() => {
        clickSubmit()
        becomeVisible()
      })
      expect(screen.getByTestId('result-outcome')).toHaveTextContent('Aluminium')
      expect(screen.getByTestId('result-points')).toHaveTextContent('+10 pts')
      expect(savedRound()).toMatchObject({ outcome: 'recognized', finalizedAt: CLOSE })
      expect(spies.submitAnswer.mock.calls[0]![3]).toBe(CLOSE)
      expect(spies.expireRound.mock.calls.at(-1)![1]).toBe(CLOSE)
      cleanup()
      window.localStorage.clear()
      for (const spy of Object.values(spies)) spy.mockClear()

      // Order 2: the tick first, then the submit: the engine has finalized the round as timed out.
      vi.setSystemTime(T0)
      resumeFresh()
      vi.setSystemTime(CLOSE)
      typeAnswer('Aluminium')
      act(() => {
        becomeVisible()
        clickSubmit()
      })
      expect(screen.getByTestId('result-outcome')).toHaveTextContent("Time's up")
      expect(screen.getByTestId('result')).not.toHaveTextContent('Aluminium')
      expect(savedRound()).toMatchObject({ outcome: 'timed-out', submittedText: null, points: 0, finalizedAt: CLOSE })
    })

    it('[note 4] (was a GAP) Skip on an overdue round whose tick has not fired yet records a timeout, not a skip', () => {
      resumeFresh()
      // The interval stalls (long task, throttled timer) while the clock passes the window.
      vi.setSystemTime(CLOSE + 100)
      fireEvent.click(screen.getByTestId('skip'))
      // The engine's note: skipRound on an overdue active round records 'skipped'; call expireRound first.
      expect(savedRound().outcome).toBe('timed-out')
      expect(screen.getByTestId('result-outcome')).toHaveTextContent("Time's up")
    })

    it('Next is not offered at 0 s; the form stays until the engine closes the window, then Next appears', () => {
      resumeFresh()
      tick(ROUND_MS)
      expect(screen.getByTestId('timer')).toHaveTextContent('0 s')
      expect(screen.queryByTestId('next')).not.toBeInTheDocument()
      expect(screen.getByTestId('submit')).toBeInTheDocument()
      tick(SUBMIT_GRACE_MS - TICK_MS)
      expect(screen.queryByTestId('next')).not.toBeInTheDocument()
      tick(TICK_MS)
      expect(screen.getByTestId('next')).toBeInTheDocument()
      expect(spies.advance).not.toHaveBeenCalled()
      expect(savedRound()).toMatchObject({ outcome: 'timed-out', finalizedAt: CLOSE })
    })

    it('one interval and one visibility listener per active round (StrictMode included); both removed when the round ends', () => {
      const setInt = vi.spyOn(window, 'setInterval')
      const clearInt = vi.spyOn(window, 'clearInterval')
      const addL = vi.spyOn(document, 'addEventListener')
      const removeL = vi.spyOn(document, 'removeEventListener')
      const liveIntervals = () => {
        const cleared = new Set(clearInt.mock.calls.map(([id]) => id))
        return setInt.mock.results.filter((r) => !cleared.has(r.value as number)).length
      }
      const liveListeners = () =>
        addL.mock.calls.filter(([type]) => type === 'visibilitychange').length -
        removeL.mock.calls.filter(([type]) => type === 'visibilitychange').length

      resumeFresh(ELEMENTS, 'strict')
      expect(setInt).toHaveBeenCalled()
      expect(liveIntervals()).toBe(1)
      expect(liveListeners()).toBe(1)

      fireEvent.click(screen.getByTestId('skip'))
      expect(screen.getByTestId('result-outcome')).toHaveTextContent('Skipped')
      expect(liveIntervals()).toBe(0)
      expect(liveListeners()).toBe(0)
      spies.expireRound.mockClear()
      act(() => becomeVisible())
      expect(spies.expireRound).not.toHaveBeenCalled()

      // Next ignores activations within NEXT_GUARD_MS of the result; let that window pass first.
      tick(NEXT_GUARD_MS)
      fireEvent.click(screen.getByTestId('next'))
      expect(screen.getByTestId('round-counter')).toHaveTextContent('Round 2 of 7')
      expect(liveIntervals()).toBe(1)
      expect(liveListeners()).toBe(1)
      // One clock read per tick: StrictMode double-invokes the (pure) updater, but a double interval
      // would show up as two different `now` values or more than two calls.
      spies.expireRound.mockClear()
      tick(TICK_MS)
      expect(spies.expireRound.mock.calls.length).toBeLessThanOrEqual(2)
      expect(new Set(spies.expireRound.mock.calls.map(([, now]) => now))).toEqual(new Set([T0 + NEXT_GUARD_MS + TICK_MS]))
    })

    it('a stalled interval is caught up by visibilitychange: the round expires at once with no startRound call', () => {
      resumeFresh()
      vi.setSystemTime(CLOSE + 30_000)
      expect(screen.queryByTestId('result')).not.toBeInTheDocument()
      act(() => becomeVisible())
      expect(screen.getByTestId('result-outcome')).toHaveTextContent("Time's up")
      expect(savedRound().finalizedAt).toBe(CLOSE + 30_000)
      expect(spies.startRound).toHaveBeenCalledTimes(1)
    })
  })

  // -------------------------------------------------------------------------
  describe('submitting', () => {
    it('Enter and a click in the same turn reach the engine once; points are counted once', () => {
      resumeFresh()
      typeAnswer('Aluminium')
      act(() => {
        submitForm()
        clickSubmit()
      })
      expect(spies.submitAnswer).toHaveBeenCalledTimes(1)
      expect(screen.getAllByTestId('result')).toHaveLength(1)
      expect(screen.getByTestId('result-points')).toHaveTextContent('+10 pts')
      expect(totalPoints(readSaved()!)).toBe(10)
      // The form is replaced by the result, so nothing further can be submitted for this round.
      expect(screen.queryByTestId('answer-input')).not.toBeInTheDocument()
      expect(screen.getByTestId('next')).toHaveFocus()
    })

    it('[note 2] a late submission shows "Time\'s up", scores 0 and never echoes the typed text', () => {
      resumeFresh()
      vi.setSystemTime(CLOSE + 1)
      typeAnswer('Aluminium')
      clickSubmit()
      const { result, attempt } = spies.submitAnswer.mock.results[0]!.value as ReturnType<typeof engine.submitAnswer>
      expect(result.kind).toBe('late')
      expect(currentRound(attempt).status).toBe('finalized')
      expect(screen.getByTestId('result-outcome')).toHaveTextContent("Time's up")
      expect(screen.getByTestId('result')).not.toHaveTextContent('Aluminium')
      expect(screen.getByTestId('result-points')).toHaveTextContent('0 pts')
      expect(savedRound()).toMatchObject({ outcome: 'timed-out', submittedText: null, points: 0, finalizedAt: CLOSE + 1 })
      expect(screen.queryByTestId('answer-input')).not.toBeInTheDocument()
    })

    it('after an empty-looking submission the input stays usable, Submit re-enables and the clock keeps running', () => {
      resumeFresh()
      typeAnswer('...')
      clickSubmit()
      expect(screen.getByTestId('hint')).toHaveTextContent('Use letters or numbers in your answer.')
      expect(screen.queryByTestId('result')).not.toBeInTheDocument()
      expect(savedRound().status).toBe('active')
      expect(screen.getByTestId('answer-input')).toHaveFocus()
      tick(2_000)
      expect(screen.getByTestId('timer')).toHaveTextContent('23 s')
      typeAnswer('Al')
      expect(screen.getByTestId('submit')).toBeEnabled()
      clickSubmit()
      expect(screen.getByTestId('result-outcome')).toHaveTextContent('Aluminium')
    })

    it('two ambiguous submissions in a row each re-enable Submit (the retry object is fresh every time)', () => {
      resumeFresh('us-presidents')
      typeAnswer('Bush')
      clickSubmit()
      expect(screen.getByTestId('hint')).toBeInTheDocument()
      expect(screen.getByTestId('submit')).toBeEnabled()
      clickSubmit()
      expect(spies.submitAnswer).toHaveBeenCalledTimes(2)
      expect(screen.getByTestId('submit')).toBeEnabled()
      typeAnswer('George W. Bush')
      clickSubmit()
      expect(screen.getByTestId('result-outcome')).toHaveTextContent('George W. Bush')
    })
  })

  // -------------------------------------------------------------------------
  describe('[note 6] input hygiene before the engine is called', () => {
    it('(was a GAP) a lone ampersand (no letter or digit) is treated as empty instead of consuming the round', () => {
      resumeFresh()
      typeAnswer('&')
      clickSubmit()
      // Without sanitation: normalize("&") -> "and" -> unrecognized -> the round is finalized with 0 pts.
      expect(screen.queryByTestId('result')).not.toBeInTheDocument()
      expect(savedRound().status).toBe('active')
      expect(screen.getByTestId('hint')).toHaveTextContent('Use letters or numbers in your answer.')
      expect(spies.submitAnswer.mock.calls[0]![2]).toBe('')
    })

    it('(was a GAP) invisible format characters (zero-width space, soft hyphen) inside a word do not split it', () => {
      for (const text of ['Alu​minium', 'Alu­minium']) {
        resumeFresh()
        typeAnswer(text)
        clickSubmit()
        expect(screen.getByTestId('result-outcome')).toHaveTextContent('Aluminium')
        cleanup()
        window.localStorage.clear()
        for (const spy of Object.values(spies)) spy.mockClear()
      }
    })
  })

  // -------------------------------------------------------------------------
  describe('starting over, playing again, recovering', () => {
    it('Start over asks inline; cancel keeps the saved game; confirm replaces it with a new attempt at round 1', () => {
      // The Resume card (with Start over) only appears for a saved round that was never displayed.
      save(attemptStartingWith(ELEMENTS, 'old-game'))
      render(<App />)
      fireEvent.click(screen.getByTestId('start-over'))
      expect(screen.getByTestId('start-over-confirm')).toBeInTheDocument()
      expect(screen.getByTestId('resume')).toBeInTheDocument()
      fireEvent.click(screen.getByTestId('start-over-cancel'))
      expect(screen.queryByTestId('start-over-confirm')).not.toBeInTheDocument()
      expect(readSaved()!.id).toBe('old-game')
      expect(spies.createAttempt).not.toHaveBeenCalled()

      fireEvent.click(screen.getByTestId('start-over'))
      fireEvent.click(screen.getByTestId('start-over-confirm'))
      expect(spies.createAttempt).toHaveBeenCalledTimes(1)
      expect(screen.getByTestId('round-counter')).toHaveTextContent('Round 1 of 7')
      expect(screen.getByTestId('answer-input')).toBeInTheDocument()
      const saved = readSaved()!
      expect(saved.id).not.toBe('old-game')
      expect(saved.status).toBe('in-progress')
      expect(currentRound(saved)).toMatchObject({ index: 0, status: 'active', startedAt: T0 })
    })

    it('Play again writes a fresh attempt over the completed one and starts round 1', () => {
      save(completedAttempt('done'))
      render(<App />)
      expect(screen.getByTestId('total')).toBeInTheDocument()
      fireEvent.click(screen.getByTestId('play-again'))
      expect(spies.createAttempt).toHaveBeenCalledTimes(1)
      expect(screen.getByTestId('round-counter')).toHaveTextContent('Round 1 of 7')
      const saved = readSaved()!
      expect(saved.id).not.toBe('done')
      expect(saved.status).toBe('in-progress')
      expect(currentRound(saved)).toMatchObject({ index: 0, status: 'active', startedAt: T0 })
      expect(document.title).toBe('Round 1 of 7 - Offbeat')
    })

    it('the error boundary catches an engine error thrown while rendering and its Start over clears storage and reloads', () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const original = Object.getOwnPropertyDescriptor(window, 'location')
      const reload = vi.fn()
      let stubbed = false
      try {
        Object.defineProperty(window, 'location', { configurable: true, value: { ...window.location, reload } })
        stubbed = true
      } catch {
        stubbed = false
      }
      // React retries a failed concurrent render synchronously, so the engine must keep failing;
      // the first (recovered-from) error is reported through reportError / the window error event.
      const swallow = (event: Event) => event.preventDefault()
      window.addEventListener('error', swallow)
      const reportError = 'reportError' in globalThis ? vi.spyOn(globalThis, 'reportError').mockImplementation(() => {}) : null
      try {
        spies.startRound.mockImplementation(() => {
          throw new Error('boom')
        })
        render(<App />)
        fireEvent.click(screen.getByTestId('start'))
        expect(screen.getByRole('heading', { name: 'Something went wrong' })).toBeInTheDocument()
        expect(screen.queryByTestId('answer-input')).not.toBeInTheDocument()
        expect(readSavedRaw()).not.toBeNull() // the pending attempt had been saved before the clock failed
        fireEvent.click(screen.getByRole('button', { name: 'Start over' }))
        expect(readSavedRaw()).toBeNull()
        if (stubbed) expect(reload).toHaveBeenCalledTimes(1)
      } finally {
        window.removeEventListener('error', swallow)
        reportError?.mockRestore()
        if (stubbed && original !== undefined) Object.defineProperty(window, 'location', original)
      }
    })
  })

  // -------------------------------------------------------------------------
  describe('[note 1] clock contract and immutability', () => {
    it('every engine call across a game, an expiry, a reload and Play again receives a finite epoch-ms number', () => {
      const bankBefore = JSON.stringify(QUESTIONS)
      const indexBefore = getAnswerIndex(getQuestion(ELEMENTS))

      const { result, unmount } = renderHook(() => useAttempt())
      act(() => result.current.actions.start())
      act(() => result.current.actions.submit('Egypt'))
      act(() => result.current.actions.next())
      act(() => result.current.actions.submit('Bush'))
      act(() => result.current.actions.skip())
      act(() => result.current.actions.next())
      tick(ROUND_MS + SUBMIT_GRACE_MS)
      act(() => result.current.actions.next())
      unmount()

      // Reload mid-game (round 4 had started and is now overdue: reconciled and reopened on its result), finish.
      vi.setSystemTime(T0 + 3 * ROUND_MS)
      const second = renderHook(() => useAttempt())
      expect(second.result.current.view).toBe('game')
      expect(currentRound(second.result.current.attempt!)).toMatchObject({ index: 3, outcome: 'timed-out' })
      for (let i = 3; i < 7; i++) {
        act(() => second.result.current.actions.skip())
        act(() => second.result.current.actions.next())
      }
      expect(second.result.current.attempt!.status).toBe('complete')
      act(() => second.result.current.actions.playAgain())
      expect(second.result.current.attempt!.status).toBe('in-progress')

      const nows = allNowArgs()
      expect(nows.length).toBeGreaterThan(20)
      for (const now of nows) {
        expect(typeof now).toBe('number')
        expect(Number.isFinite(now)).toBe(true)
        expect(now as number).toBeGreaterThanOrEqual(T0)
      }
      // [note 8] question objects and the cached answer index are untouched.
      expect(JSON.stringify(QUESTIONS)).toBe(bankBefore)
      expect(getAnswerIndex(getQuestion(ELEMENTS))).toBe(indexBefore)
    })

    it('[note 9] after advance (which reuses the rounds array) the header and constellation follow the new state', () => {
      resumeFresh()
      typeAnswer('Aluminium')
      clickSubmit()
      expect(screen.getByRole('img')).toHaveAttribute('aria-label', expect.stringContaining('1 of 7 rounds played'))
      tick(NEXT_GUARD_MS) // Next ignores activations within NEXT_GUARD_MS of the result
      fireEvent.click(screen.getByTestId('next'))
      expect(screen.getByTestId('round-counter')).toHaveTextContent('Round 2 of 7')
      expect(screen.getByRole('img')).toHaveAttribute('aria-label', expect.stringContaining('1 of 7 rounds played'))
      expect(screen.getByRole('img')).toHaveAttribute('aria-label', expect.stringContaining('Round 1: Familiar'))
      expect(readSaved()!.currentRound).toBe(1)
    })
  })
})
