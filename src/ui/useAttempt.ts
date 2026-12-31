// The browser adapter: React state around the engine, plus the clock, the
// visibility listener and localStorage. Every rule still lives in the engine;
// this hook only decides WHEN to call it and passes Date.now() / Math.random.
import { useCallback, useEffect, useRef, useState } from 'react'
import { QUESTIONS, QUESTIONS_BY_ID } from '../content'
import {
  advance,
  createAttempt,
  currentRound,
  expireRound,
  reconcile,
  remainingMs,
  skipRound,
  startRound,
  submitAnswer,
} from '../engine'
import type { AttemptState, RoundState, SubmitResult } from '../engine'
import { sanitizeInput } from './input'
import {
  NOTICE_NOT_SAVING,
  STORAGE_KEY,
  clearAttempt,
  isAhead,
  newAttemptId,
  readAtHome,
  readSavedElsewhere,
  restoreSession,
  saveAttempt,
  writeAtHome,
} from './storage'

/** How often the clock is read while a round is active. */
export const TICK_MS = 250

/** 'start' shows the start screen even when an attempt exists (resume / start over). */
export type View = 'start' | 'game'

/** The only submit results the interface keeps: they leave the round active and need a message. */
export type RetryResult = Extract<SubmitResult, { kind: 'ambiguous' | 'empty' }>

export interface GameModel {
  attempt: AttemptState | null
  view: View
  /** Epoch ms of the last clock read; the timer derives from this and the round's deadline. */
  now: number
  /** Feedback for the current round's last non-finalizing submission (hint or "type something"). */
  retry: RetryResult | null
  notice: string | null
}

export interface GameActions {
  start: () => void
  resume: () => void
  /** Return to the start screen without discarding the game or pausing its clock. */
  home: () => void
  startOver: () => void
  submit: (text: string) => void
  skip: () => void
  next: () => void
  playAgain: () => void
  dismissNotice: () => void
  /** Error recovery: forget everything and show the start screen. */
  reset: () => void
}

export interface Game extends GameModel {
  /** The round the player is on (null without an attempt). */
  round: RoundState | null
  /** Milliseconds left on the current round's clock, per the engine. */
  remainingMs: number
  actions: GameActions
}

function freshAttempt(now: number): AttemptState {
  return createAttempt(QUESTIONS, { id: newAttemptId(), now, rng: Math.random })
}

/**
 * Where a saved game reopens. A finished game shows its summary. An unfinished one
 * drops straight back into its round when that round has already been displayed:
 * active (the saved deadline still applies) or finalized but not yet advanced (its
 * result and Next are shown). Only a round that was never displayed (pending: Next
 * was pressed and the page died before the clock started) asks first, through the
 * start screen's Resume card, so its clock does not start behind the player's back.
 */
function initialView(attempt: AttemptState | null): View {
  if (attempt === null) return 'start'
  if (attempt.status === 'complete') return 'game'
  return currentRound(attempt).status === 'pending' ? 'start' : 'game'
}

function initialModel(atHome: boolean): GameModel {
  const now = Date.now()
  const { attempt, notice } = restoreSession(now)
  return { attempt, view: atHome ? 'start' : initialView(attempt), now, retry: null, notice }
}

export function useAttempt(): Game {
  // Read once per mount: clock ticks must not repeatedly consult session storage.
  const atHome = useRef<boolean | null>(null)
  if (atHome.current === null) atHome.current = readAtHome()
  const [model, setModel] = useState<GameModel>(() => initialModel(atHome.current === true))
  const { attempt, view } = model
  const round = attempt === null ? null : currentRound(attempt)

  // Persist after every change of the attempt. Saving twice (StrictMode) is harmless.
  // A browser that refuses to save (privacy mode, full storage) is reported once;
  // play continues in memory.
  const saveWarned = useRef(false)
  /** Attempts taken over from another tab, which has already saved them. */
  const followed = useRef(new WeakSet<AttemptState>())
  useEffect(() => {
    if (attempt === null) {
      clearAttempt()
      return
    }
    if (followed.current.has(attempt)) return
    if (!saveAttempt(attempt) && !saveWarned.current) {
      saveWarned.current = true
      setModel((m) => ({ ...m, notice: NOTICE_NOT_SAVING }))
    }
  }, [attempt])

  // The same game open in two tabs: when the other tab saves a newer game, or gets further in
  // this one, this tab follows it. It never saves what it took over, so the tabs cannot answer
  // each other, and it never steps back to an older state.
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY) return
      const saved = readSavedElsewhere()
      if (saved === null) return
      followed.current.add(saved)
      const now = Date.now()
      // Follow shared progress without undoing this tab's explicit choice to go home.
      setModel((m) => (isAhead(saved, m.attempt) ? { ...m, attempt: saved, view: atHome.current ? 'start' : 'game', now, retry: null } : m))
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  // Start the clock exactly when a pending round is first displayed. The key only
  // changes when a different pending round becomes visible, so re-renders of an
  // active round never reach startRound; the engine's idempotency covers StrictMode.
  const pendingKey =
    view === 'game' && attempt !== null && attempt.status === 'in-progress' && round !== null && round.status === 'pending'
      ? `${attempt.id}:${round.index}`
      : null
  useEffect(() => {
    if (pendingKey === null) return
    const now = Date.now()
    setModel((m) => (m.attempt === null ? m : { ...m, attempt: startRound(m.attempt, now), now }))
  }, [pendingKey])

  // The clock: read Date.now() every TICK_MS while a round is active, let the
  // engine expire the round when the submission window has closed, and tick at
  // once when the tab becomes visible again (background timers are throttled).
  const roundActive = attempt !== null && attempt.status === 'in-progress' && round !== null && round.status === 'active'
  const activeKey = roundActive ? `${attempt.id}:${round.index}` : null
  useEffect(() => {
    if (activeKey === null) return
    const tick = () => {
      const now = Date.now()
      setModel((m) => {
        if (m.attempt === null) return m
        const next = expireRound(m.attempt, now)
        return next === m.attempt ? { ...m, now } : { ...m, attempt: next, now, retry: null }
      })
    }
    const onVisibility = () => {
      if (document.visibilityState === 'visible') tick()
    }
    tick()
    const id = window.setInterval(tick, TICK_MS)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [activeKey])

  // A submission is "processing" from the moment it is accepted until React has
  // committed its outcome. Anything that arrives in between is dropped.
  const processing = useRef(false)
  useEffect(() => {
    processing.current = false
  })

  const start = useCallback(() => {
    const now = Date.now()
    let next: AttemptState
    try {
      next = freshAttempt(now)
    } catch (error) {
      // An error thrown in an event handler never reaches the error boundary. Rethrown
      // from the updater it surfaces during render, where the boundary offers a way out.
      setModel(() => {
        throw error
      })
      return
    }
    atHome.current = false
    writeAtHome(false)
    setModel((m) => ({ ...m, attempt: next, view: 'game', now, retry: null, notice: null }))
  }, [])

  const resume = useCallback(() => {
    atHome.current = false
    writeAtHome(false)
    const now = Date.now()
    setModel((m) => (m.attempt === null ? m : { ...m, attempt: reconcile(m.attempt, now), view: 'game', now, retry: null }))
  }, [])

  const home = useCallback(() => {
    atHome.current = true
    writeAtHome(true)
    // Keep the attempt untouched; an active round retains its original deadline.
    const now = Date.now()
    setModel((m) => ({ ...m, view: 'start', now, retry: null }))
  }, [])

  const submit = useCallback((text: string) => {
    if (processing.current) return
    processing.current = true
    const now = Date.now()
    // Engine note 6: strip invisible format characters; input with no letter or digit is empty.
    const graded = sanitizeInput(text)
    setModel((m) => {
      // Always return a new object so the commit (and the processing reset) happens.
      if (m.attempt === null) return { ...m, now }
      const { attempt: next, result } = submitAnswer(m.attempt, QUESTIONS_BY_ID, graded, now)
      switch (result.kind) {
        case 'ambiguous':
        case 'empty':
          return { ...m, attempt: next, now, retry: result }
        case 'already-finalized':
        case 'not-active':
          return { ...m, now }
        default:
          return { ...m, attempt: next, now, retry: null }
      }
    })
  }, [])

  const skip = useCallback(() => {
    const now = Date.now()
    // Engine note 4: a round whose window has already closed is recorded as timed out, not
    // skipped, even when the tick that would have expired it has not fired yet. expireRound
    // returns the same object while the window is open, so an ordinary skip is unaffected.
    setModel((m) => (m.attempt === null ? m : { ...m, attempt: skipRound(expireRound(m.attempt, now), now), now, retry: null }))
  }, [])

  const next = useCallback(() => {
    const now = Date.now()
    setModel((m) => (m.attempt === null ? m : { ...m, attempt: advance(m.attempt, now), now, retry: null }))
  }, [])

  const dismissNotice = useCallback(() => {
    setModel((m) => ({ ...m, notice: null }))
  }, [])

  const reset = useCallback(() => {
    atHome.current = true
    writeAtHome(true)
    clearAttempt()
    setModel((m) => ({ ...m, attempt: null, view: 'start', retry: null, notice: null }))
  }, [])

  return {
    ...model,
    round,
    remainingMs: round === null ? 0 : remainingMs(round, model.now),
    actions: { start, resume, home, startOver: start, submit, skip, next, playAgain: start, dismissNotice, reset },
  }
}
