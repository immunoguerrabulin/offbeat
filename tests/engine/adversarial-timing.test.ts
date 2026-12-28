// Adversarial tests for the engine's timing, races and idempotency guarantees.
// Lens: grace-window boundaries, finalize-exactly-once races, startRound /
// reconcile idempotency, clock skew (backwards, far future, non-finite),
// immutability and same-reference guarantees. Every attempt handed to the
// engine is deep-frozen first, so a mutating implementation throws.
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  advance,
  currentRound,
  expireRound,
  isSubmissionWindowOpen,
  reconcile,
  remainingMs,
  skipRound,
  startRound,
  submitAnswer,
  totalPoints,
} from '../../src/engine/game'
import type { QuestionLookup } from '../../src/engine/game'
import { parseAttempt, serializeAttempt } from '../../src/engine/storage'
import { buildShareText } from '../../src/engine/share'
import { ROUNDS_PER_GAME, ROUND_MS, SUBMIT_GRACE_MS, TIER_POINTS } from '../../src/engine/types'
import type { AttemptState, QuestionFile, RoundState, Tier } from '../../src/engine/types'
import { BANK_BY_ID, PLANETS, PRESIDENTS, T0, deepFreeze } from '../fixtures/questions'
import {
  FULL_GAME_SCRIPT,
  attemptStartingWith,
  completedAttempt,
  freshAttempt,
  playRounds,
  roundStart,
} from '../fixtures/attempts'

const GRACE = SUBMIT_GRACE_MS
/** The largest epoch ms a JavaScript Date can represent (still exact integer arithmetic). */
const MAX_DATE_MS = 8.64e15
const NON_FINITE: readonly number[] = [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]

afterEach(() => {
  vi.restoreAllMocks()
})

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

/** An attempt whose first round is `question`, active since `startAt`. Deep-frozen. */
function activeAt(question: QuestionFile, startAt: number): { attempt: AttemptState; round: RoundState; deadline: number } {
  const attempt = deepFreeze(startRound(attemptStartingWith(question), startAt))
  const round = currentRound(attempt)
  if (round.deadline === null) throw new Error('fixture: expected an active round')
  return { attempt, round, deadline: round.deadline }
}

/** The last round finalized (skipped) but not yet advanced: one `advance` away from 'complete'. */
function atLastRoundFinalized(): { attempt: AttemptState; t: number } {
  const beforeLast = playRounds(freshAttempt(), FULL_GAME_SCRIPT.slice(0, ROUNDS_PER_GAME - 1))
  const t = roundStart(ROUNDS_PER_GAME - 1)
  const started = deepFreeze(startRound(beforeLast, t))
  return { attempt: deepFreeze(skipRound(started, t + 1_000)), t }
}

/** True when the engine's own storage layer accepts the state (shape intact, every timestamp finite). */
function survivesStorage(attempt: AttemptState): boolean {
  return parseAttempt(serializeAttempt(attempt)) !== null
}

/** Serialize + parse, as a reload would. Deep-frozen. */
function restored(attempt: AttemptState): AttemptState {
  const parsed = parseAttempt(serializeAttempt(attempt))
  if (parsed === null) throw new Error('fixture: attempt did not survive storage')
  return deepFreeze(parsed)
}

const neverLookup: QuestionLookup = () => {
  throw new Error('question lookup must not be consulted on this path')
}

// ---------------------------------------------------------------------------
// Grace-window boundaries
// ---------------------------------------------------------------------------

describe('grace-window boundaries', () => {
  const IN_WINDOW = [
    { label: 'deadline - 1', offset: -1 },
    { label: 'deadline', offset: 0 },
    { label: 'deadline + SUBMIT_GRACE_MS', offset: GRACE },
  ]

  it.each(IN_WINDOW)(
    'a recognized submission at $label counts: answer copied, finalizedAt = now, deadline untouched',
    ({ offset }) => {
      const { attempt, deadline } = activeAt(PLANETS, T0)
      const now = deadline + offset
      const { attempt: next, result } = submitAnswer(attempt, BANK_BY_ID, ' Eris ', now)
      expect(result).toEqual({ kind: 'recognized', answerId: 'eris', displayName: 'Eris', tier: 'exceptional', points: 100 })
      expect(next).not.toBe(attempt)
      expect(currentRound(next)).toMatchObject({
        status: 'finalized',
        outcome: 'recognized',
        answerId: 'eris',
        displayName: 'Eris',
        tier: 'exceptional',
        points: TIER_POINTS.exceptional,
        submittedText: 'Eris',
        startedAt: T0,
        deadline,
        finalizedAt: now,
      })
      expect(totalPoints(next)).toBe(TIER_POINTS.exceptional)
    },
  )

  it.each(IN_WINDOW)('an unrecognized submission at $label finalizes with 0 points and the trimmed text', ({ offset }) => {
    const { attempt, deadline } = activeAt(PLANETS, T0)
    const now = deadline + offset
    const { attempt: next, result } = submitAnswer(attempt, BANK_BY_ID, '\tVenus \n', now)
    expect(result).toEqual({ kind: 'unrecognized' })
    expect(currentRound(next)).toMatchObject({
      status: 'finalized',
      outcome: 'unrecognized',
      answerId: null,
      displayName: null,
      tier: null,
      points: 0,
      submittedText: 'Venus',
      deadline,
      finalizedAt: now,
    })
  })

  it('a submission at deadline + SUBMIT_GRACE_MS + 1 is late: timed-out, 0 points, typed text discarded, finalizedAt = now', () => {
    const { attempt, deadline } = activeAt(PLANETS, T0)
    const now = deadline + GRACE + 1
    const { attempt: next, result } = submitAnswer(attempt, BANK_BY_ID, 'Eris', now)
    expect(result).toEqual({ kind: 'late' })
    expect(next).not.toBe(attempt)
    expect(currentRound(next)).toMatchObject({
      status: 'finalized',
      outcome: 'timed-out',
      answerId: null,
      displayName: null,
      tier: null,
      points: 0,
      submittedText: null,
      startedAt: T0,
      deadline,
      finalizedAt: now,
    })
    expect(totalPoints(next)).toBe(0)
  })

  it.each([-1, 0, GRACE - 1])('expireRound at deadline + %i returns the same object (grace still running)', (offset) => {
    const { attempt, deadline } = activeAt(PLANETS, T0)
    expect(expireRound(attempt, deadline + offset)).toBe(attempt)
    expect(currentRound(attempt).status).toBe('active')
  })

  it.each([GRACE, GRACE + 1, GRACE + 60_000])('expireRound at deadline + %i finalizes as timed-out with finalizedAt = now', (offset) => {
    const { attempt, deadline } = activeAt(PLANETS, T0)
    const now = deadline + offset
    const next = expireRound(attempt, now)
    expect(next).not.toBe(attempt)
    expect(currentRound(next)).toMatchObject({
      status: 'finalized',
      outcome: 'timed-out',
      points: 0,
      submittedText: null,
      startedAt: T0,
      deadline,
      finalizedAt: now,
    })
  })

  it('isSubmissionWindowOpen flips exactly between deadline + SUBMIT_GRACE_MS and the next millisecond', () => {
    const { round, deadline } = activeAt(PLANETS, T0)
    expect(isSubmissionWindowOpen(round, deadline - 1)).toBe(true)
    expect(isSubmissionWindowOpen(round, deadline)).toBe(true)
    expect(isSubmissionWindowOpen(round, deadline + GRACE)).toBe(true)
    expect(isSubmissionWindowOpen(round, deadline + GRACE + 1)).toBe(false)
  })

  it('leaves no dead zone: at every instant around the boundary the window is open or expireRound fires, and both only at deadline + SUBMIT_GRACE_MS', () => {
    const { attempt, round, deadline } = activeAt(PLANETS, T0)
    for (let now = deadline - 3; now <= deadline + GRACE + 3; now++) {
      const open = isSubmissionWindowOpen(round, now)
      const expires = expireRound(attempt, now) !== attempt
      expect(open || expires, `stuck at deadline + ${now - deadline}`).toBe(true)
      expect(open && expires, `overlap at deadline + ${now - deadline}`).toBe(now === deadline + GRACE)
    }
  })

  it('at exactly deadline + SUBMIT_GRACE_MS the order of events decides: submit-then-expire keeps the answer, expire-then-submit is already-finalized', () => {
    const { attempt, deadline } = activeAt(PLANETS, T0)
    const now = deadline + GRACE

    const submitted = deepFreeze(submitAnswer(attempt, BANK_BY_ID, 'Mars', now).attempt)
    expect(currentRound(submitted)).toMatchObject({ outcome: 'recognized', points: TIER_POINTS.familiar })
    expect(expireRound(submitted, now)).toBe(submitted)
    expect(reconcile(submitted, now)).toBe(submitted)

    const expired = deepFreeze(expireRound(attempt, now))
    expect(currentRound(expired)).toMatchObject({ outcome: 'timed-out', points: 0 })
    const late = submitAnswer(expired, BANK_BY_ID, 'Mars', now)
    expect(late.result).toEqual({ kind: 'already-finalized' })
    expect(late.attempt).toBe(expired)
  })

  it('a 250 ms tick loop expires the round at the first tick at or after deadline + SUBMIT_GRACE_MS and at no earlier tick', () => {
    let attempt = activeAt(PLANETS, T0).attempt
    const deadline = currentRound(attempt).deadline as number
    let expiredAt: number | null = null
    for (let tick = T0; tick <= deadline + GRACE + 1_000 && expiredAt === null; tick += 250) {
      const next = expireRound(attempt, tick)
      if (next === attempt) {
        expect(tick, 'a tick inside the grace window must not expire').toBeLessThan(deadline + GRACE)
      } else {
        expiredAt = tick
        attempt = deepFreeze(next)
      }
    }
    expect(expiredAt).toBe(deadline + GRACE)
    expect(currentRound(attempt)).toMatchObject({ outcome: 'timed-out', finalizedAt: deadline + GRACE })
    // later ticks are no-ops
    expect(expireRound(attempt, deadline + GRACE + 250)).toBe(attempt)
  })
})

// ---------------------------------------------------------------------------
// Races between finalizers
// ---------------------------------------------------------------------------

describe('finalize exactly once', () => {
  it('submit then expire (any later instant): the recognized result stands and expireRound returns the same object', () => {
    const { attempt, deadline } = activeAt(PLANETS, T0)
    const submitted = deepFreeze(submitAnswer(attempt, BANK_BY_ID, 'Neptune', T0 + 2_000).attempt)
    for (const later of [T0 + 2_000, deadline, deadline + GRACE, deadline + GRACE + 1, T0 + 86_400_000]) {
      expect(expireRound(submitted, later)).toBe(submitted)
    }
    expect(currentRound(submitted)).toMatchObject({ outcome: 'recognized', answerId: 'neptune', points: 50, finalizedAt: T0 + 2_000 })
    expect(totalPoints(submitted)).toBe(50)
  })

  it('expire then submit: already-finalized (never late), same object, typed text not recorded, points stay 0', () => {
    const { attempt, deadline } = activeAt(PLANETS, T0)
    const expired = deepFreeze(expireRound(attempt, deadline + GRACE))
    const { attempt: next, result } = submitAnswer(expired, BANK_BY_ID, 'Eris', deadline + GRACE + 5)
    expect(result).toEqual({ kind: 'already-finalized' })
    expect(next).toBe(expired)
    expect(currentRound(next)).toMatchObject({ outcome: 'timed-out', submittedText: null, points: 0 })
  })

  it('two submits with the same text and clock: the second is already-finalized and the state is byte-identical', () => {
    const { attempt } = activeAt(PLANETS, T0)
    const first = deepFreeze(submitAnswer(attempt, BANK_BY_ID, 'Mars', T0 + 1_000).attempt)
    const snapshot = serializeAttempt(first)
    const second = submitAnswer(first, BANK_BY_ID, 'Mars', T0 + 1_000)
    expect(second.result).toEqual({ kind: 'already-finalized' })
    expect(second.attempt).toBe(first)
    expect(serializeAttempt(second.attempt)).toBe(snapshot)
  })

  it('two submits with different text: the first answer, its points and its finalizedAt stand', () => {
    const { attempt } = activeAt(PLANETS, T0)
    const first = deepFreeze(submitAnswer(attempt, BANK_BY_ID, 'Mars', T0 + 1_000).attempt)
    const second = submitAnswer(first, BANK_BY_ID, 'Eris', T0 + 1_001)
    expect(second.result).toEqual({ kind: 'already-finalized' })
    expect(second.attempt).toBe(first)
    expect(currentRound(second.attempt)).toMatchObject({ answerId: 'mars', points: 10, submittedText: 'Mars', finalizedAt: T0 + 1_000 })
    expect(totalPoints(second.attempt)).toBe(10)
  })

  it('skip after submit, submit after skip, expire after skip and skip after expire all return the same object', () => {
    const { attempt, deadline } = activeAt(PLANETS, T0)
    const submitted = deepFreeze(submitAnswer(attempt, BANK_BY_ID, 'Mars', T0 + 1_000).attempt)
    expect(skipRound(submitted, T0 + 1_500)).toBe(submitted)
    expect(currentRound(submitted).outcome).toBe('recognized')

    const skipped = deepFreeze(skipRound(attempt, T0 + 1_000))
    const afterSkip = submitAnswer(skipped, BANK_BY_ID, 'Mars', T0 + 1_500)
    expect(afterSkip.result).toEqual({ kind: 'already-finalized' })
    expect(afterSkip.attempt).toBe(skipped)
    expect(expireRound(skipped, deadline + GRACE + 1)).toBe(skipped)
    expect(reconcile(skipped, deadline + GRACE + 1)).toBe(skipped)
    expect(currentRound(skipped)).toMatchObject({ outcome: 'skipped', finalizedAt: T0 + 1_000, points: 0 })

    const expired = deepFreeze(expireRound(attempt, deadline + GRACE))
    expect(skipRound(expired, deadline + GRACE + 1)).toBe(expired)
    expect(currentRound(expired)).toMatchObject({ outcome: 'timed-out', finalizedAt: deadline + GRACE })
  })

  it('ambiguous retries never finalize or move the deadline; the final submit decides finalizedAt; a late retry expires the round', () => {
    const { attempt, deadline } = activeAt(PRESIDENTS, T0)
    const a1 = submitAnswer(attempt, BANK_BY_ID, 'Bush', T0 + 1_000)
    expect(a1.result.kind).toBe('ambiguous')
    expect(a1.attempt).toBe(attempt)
    const a2 = submitAnswer(a1.attempt, BANK_BY_ID, 'Johnson', deadline + GRACE)
    expect(a2.result.kind).toBe('ambiguous')
    expect(a2.attempt).toBe(attempt)
    expect(currentRound(a2.attempt)).toMatchObject({ status: 'active', deadline, startedAt: T0, submittedText: null })

    const done = submitAnswer(a2.attempt, BANK_BY_ID, 'LBJ', deadline + GRACE)
    expect(done.result).toMatchObject({ kind: 'recognized', answerId: 'lyndon-b-johnson' })
    expect(currentRound(done.attempt)).toMatchObject({ finalizedAt: deadline + GRACE, submittedText: 'LBJ', deadline })

    const late = submitAnswer(a2.attempt, BANK_BY_ID, 'LBJ', deadline + GRACE + 1)
    expect(late.result).toEqual({ kind: 'late' })
    expect(currentRound(late.attempt)).toMatchObject({ outcome: 'timed-out', submittedText: null, points: 0 })
  })

  it('an empty submission never finalizes, even at the last open instant, and the following recognized submit still counts', () => {
    const { attempt, deadline } = activeAt(PLANETS, T0)
    const blank = submitAnswer(attempt, BANK_BY_ID, '   ', deadline + GRACE)
    expect(blank.result).toEqual({ kind: 'empty' })
    expect(blank.attempt).toBe(attempt)
    const real = submitAnswer(blank.attempt, BANK_BY_ID, 'Ceres', deadline + GRACE)
    expect(real.result).toMatchObject({ kind: 'recognized', points: TIER_POINTS.obscure })
  })

  it('skipRound on an overdue active round that no tick has expired yet records skipped, 0 points, finalizedAt = now (documented: the UI should expire first)', () => {
    const { attempt, deadline } = activeAt(PLANETS, T0)
    const now = deadline + GRACE + 10_000
    const skipped = skipRound(attempt, now)
    expect(currentRound(skipped)).toMatchObject({ status: 'finalized', outcome: 'skipped', points: 0, finalizedAt: now, deadline })
    expect(survivesStorage(skipped)).toBe(true)
  })
})

describe('advance races', () => {
  it('advance before finalize is a no-op for a pending, an active and an overdue-active round (advance never expires)', () => {
    const fresh = freshAttempt()
    expect(advance(fresh, T0)).toBe(fresh)
    const { attempt, deadline } = activeAt(PLANETS, T0)
    expect(advance(attempt, T0 + 1)).toBe(attempt)
    expect(advance(attempt, deadline + GRACE + 60_000)).toBe(attempt)
    expect(currentRound(attempt).status).toBe('active')
  })

  it('advance twice moves exactly one round: the second call returns the same object and the new round stays pending', () => {
    const { attempt } = activeAt(PLANETS, T0)
    const finalized = deepFreeze(skipRound(attempt, T0 + 1_000))
    const once = deepFreeze(advance(finalized, T0 + 2_000))
    expect(once.currentRound).toBe(1)
    const twice = advance(once, T0 + 2_001)
    expect(twice).toBe(once)
    expect(twice.currentRound).toBe(1)
    expect(currentRound(twice)).toMatchObject({ status: 'pending', startedAt: null, deadline: null })
    expect(skipRound(once, T0 + 2_002)).toBe(once)
    expect(expireRound(once, T0 + 86_400_000)).toBe(once)
  })

  it('advance on the last finalized round completes once with completedAt = now; further advances return the same object', () => {
    const { attempt, t } = atLastRoundFinalized()
    const complete = deepFreeze(advance(attempt, t + 2_000))
    expect(complete).toMatchObject({ status: 'complete', completedAt: t + 2_000, currentRound: ROUNDS_PER_GAME - 1 })
    expect(complete.rounds.every((r) => r.status === 'finalized')).toBe(true)
    expect(advance(complete, t + 3_000)).toBe(complete)
    expect(advance(complete, t + 4_000)).toBe(complete)
    expect(complete.completedAt).toBe(t + 2_000)
    expect(survivesStorage(complete)).toBe(true)
  })

  it('every operation on a complete attempt returns the same object and submit reports already-finalized', () => {
    const complete = completedAttempt()
    const completedAt = complete.completedAt
    const far = T0 + 100 * ROUND_MS
    expect(startRound(complete, far)).toBe(complete)
    expect(skipRound(complete, far)).toBe(complete)
    expect(expireRound(complete, far)).toBe(complete)
    expect(reconcile(complete, far)).toBe(complete)
    expect(advance(complete, far)).toBe(complete)
    const sub = submitAnswer(complete, BANK_BY_ID, 'Mars', far)
    expect(sub.result).toEqual({ kind: 'already-finalized' })
    expect(sub.attempt).toBe(complete)
    expect(complete.completedAt).toBe(completedAt)
  })
})

// ---------------------------------------------------------------------------
// startRound idempotency
// ---------------------------------------------------------------------------

describe('startRound idempotency', () => {
  it('called again at any later instant (including after the grace window) returns the same object and never moves the deadline', () => {
    const { attempt, deadline } = activeAt(PLANETS, T0)
    for (const later of [T0, T0 + 1, deadline - 1, deadline, deadline + GRACE, deadline + GRACE + 1, T0 + 86_400_000]) {
      expect(startRound(attempt, later)).toBe(attempt)
    }
    expect(currentRound(attempt)).toMatchObject({ status: 'active', startedAt: T0, deadline })
  })

  it('a StrictMode style double call with two different clocks keeps the first deadline', () => {
    const fresh = freshAttempt()
    const first = deepFreeze(startRound(fresh, T0))
    const second = startRound(first, T0 + 3)
    expect(second).toBe(first)
    expect(currentRound(second)).toMatchObject({ startedAt: T0, deadline: T0 + ROUND_MS })
  })

  it('returns the same object for a finalized round (before advance) and for a complete attempt', () => {
    const { attempt, deadline } = activeAt(PLANETS, T0)
    const finalized = deepFreeze(submitAnswer(attempt, BANK_BY_ID, 'Mars', T0 + 1).attempt)
    expect(startRound(finalized, T0 + 2)).toBe(finalized)
    expect(startRound(finalized, deadline + GRACE + 1)).toBe(finalized)
    const complete = completedAttempt()
    expect(startRound(complete, T0)).toBe(complete)
  })

  it('after advance it starts the NEXT round from the new clock and leaves the previous round object identical', () => {
    const { attempt, deadline } = activeAt(PLANETS, T0)
    const done = deepFreeze(advance(deepFreeze(skipRound(attempt, T0 + 1_000)), T0 + 2_000))
    const t2 = T0 + 50_000
    const started = startRound(done, t2)
    expect(started.currentRound).toBe(1)
    expect(currentRound(started)).toMatchObject({ status: 'active', startedAt: t2, deadline: t2 + ROUND_MS })
    expect(started.rounds[0]).toBe(done.rounds[0])
    expect(started.rounds[0]).toMatchObject({ outcome: 'skipped', deadline, startedAt: T0 })
    for (let i = 2; i < ROUNDS_PER_GAME; i++) expect(started.rounds[i]).toBe(done.rounds[i])
  })

  it('a clock that went backwards between rounds still starts the next round from that clock', () => {
    const { attempt } = activeAt(PLANETS, T0)
    const done = deepFreeze(advance(deepFreeze(skipRound(attempt, T0 + 1_000)), T0 + 2_000))
    const earlier = T0 - 60_000
    const started = startRound(done, earlier)
    expect(currentRound(started)).toMatchObject({ status: 'active', startedAt: earlier, deadline: earlier + ROUND_MS })
    expect(survivesStorage(started)).toBe(true)
  })
})

// ---------------------------------------------------------------------------
// reconcile
// ---------------------------------------------------------------------------

describe('reconcile', () => {
  it('expires an overdue round exactly once; a second reconcile at any later instant returns the same object', () => {
    const { attempt, deadline } = activeAt(PLANETS, T0)
    const now = deadline + GRACE + 5_000
    const once = deepFreeze(reconcile(attempt, now))
    expect(once).not.toBe(attempt)
    expect(currentRound(once)).toMatchObject({ status: 'finalized', outcome: 'timed-out', points: 0, finalizedAt: now, deadline, startedAt: T0 })
    expect(reconcile(once, now)).toBe(once)
    expect(reconcile(once, now + 86_400_000)).toBe(once)
    expect(expireRound(once, now + 1)).toBe(once)
  })

  it('leaves a round that is not yet due untouched (same object) at every instant through deadline + SUBMIT_GRACE_MS - 1', () => {
    const { attempt, deadline } = activeAt(PLANETS, T0)
    for (const now of [T0 - 1, T0, T0 + 12_345, deadline - 1, deadline, deadline + GRACE - 1]) {
      expect(reconcile(attempt, now), `now = ${now - deadline} from deadline`).toBe(attempt)
    }
    expect(currentRound(attempt)).toMatchObject({ status: 'active', deadline })
  })

  it('never starts a pending round, even far in the future, and never touches a finalized current round', () => {
    const fresh = freshAttempt()
    expect(reconcile(fresh, T0 + 365 * 86_400_000)).toBe(fresh)
    expect(currentRound(fresh)).toMatchObject({ status: 'pending', startedAt: null, deadline: null })
    const partial = playRounds(freshAttempt(2), FULL_GAME_SCRIPT.slice(0, 3))
    expect(currentRound(partial).status).toBe('pending')
    expect(reconcile(partial, T0 + 365 * 86_400_000)).toBe(partial)
    const { attempt, t } = atLastRoundFinalized()
    expect(reconcile(attempt, t + 365 * 86_400_000)).toBe(attempt)
  })

  it('when it expires the current round it keeps startedAt and deadline and leaves every other round object identical', () => {
    const partial = playRounds(freshAttempt(3), FULL_GAME_SCRIPT.slice(0, 2))
    const t = roundStart(2)
    const active = deepFreeze(startRound(partial, t))
    const next = reconcile(active, t + ROUND_MS + GRACE)
    expect(next).not.toBe(active)
    expect(next.currentRound).toBe(2)
    expect(currentRound(next)).toMatchObject({ status: 'finalized', outcome: 'timed-out', startedAt: t, deadline: t + ROUND_MS })
    active.rounds.forEach((round, i) => {
      if (i !== 2) expect(next.rounds[i]).toBe(round)
    })
    expect(next.status).toBe('in-progress')
    expect(next.completedAt).toBeNull()
  })

  it('agrees with expireRound (same reference or deep-equal result) at every instant around the boundary', () => {
    const { attempt, deadline } = activeAt(PLANETS, T0)
    for (let now = deadline - 2; now <= deadline + GRACE + 2; now++) {
      const a = reconcile(attempt, now)
      const b = expireRound(attempt, now)
      if (a === attempt || b === attempt) expect(a).toBe(b)
      else expect(a).toEqual(b)
    }
  })
})

// ---------------------------------------------------------------------------
// Clock skew with finite values
// ---------------------------------------------------------------------------

describe('clock skew (finite)', () => {
  it('a clock earlier than startedAt never expires the round, keeps the window open and caps remainingMs at ROUND_MS', () => {
    const { attempt, round, deadline } = activeAt(PLANETS, T0)
    for (const now of [T0 - 1, T0 - ROUND_MS, T0 - 86_400_000, -1, 0]) {
      expect(remainingMs(round, now), `now = ${now}`).toBe(ROUND_MS)
      expect(isSubmissionWindowOpen(round, now)).toBe(true)
      expect(expireRound(attempt, now)).toBe(attempt)
      expect(reconcile(attempt, now)).toBe(attempt)
      expect(advance(attempt, now)).toBe(attempt)
      expect(startRound(attempt, now)).toBe(attempt)
    }
    expect(currentRound(attempt).deadline).toBe(deadline)
  })

  it('a submission with a clock earlier than startedAt is graded normally; finalizedAt records that clock and the state survives storage', () => {
    const { attempt } = activeAt(PLANETS, T0)
    const { attempt: next, result } = submitAnswer(attempt, BANK_BY_ID, 'Mars', T0 - 5_000)
    expect(result.kind).toBe('recognized')
    expect(currentRound(next)).toMatchObject({ outcome: 'recognized', finalizedAt: T0 - 5_000, startedAt: T0, deadline: T0 + ROUND_MS })
    expect(survivesStorage(next)).toBe(true)
  })

  it('remainingMs counts down monotonically from ROUND_MS to 0 and is 0 throughout the grace window and after', () => {
    const { round, deadline } = activeAt(PLANETS, T0)
    let previous = ROUND_MS
    for (let now = T0 - 1_000; now <= deadline + GRACE + 1_000; now += 125) {
      const left = remainingMs(round, now)
      expect(left).toBeGreaterThanOrEqual(0)
      expect(left).toBeLessThanOrEqual(ROUND_MS)
      expect(left).toBeLessThanOrEqual(previous)
      if (now >= deadline) expect(left).toBe(0)
      previous = left
    }
    expect(remainingMs(round, T0)).toBe(ROUND_MS)
    expect(remainingMs(round, deadline - 1)).toBe(1)
    expect(remainingMs(round, deadline)).toBe(0)
  })

  it('a clock far in the future (max Date) expires the round once with the original deadline; the state survives storage and play goes on', () => {
    const { attempt, deadline } = activeAt(PLANETS, T0)
    const expired = deepFreeze(expireRound(attempt, MAX_DATE_MS))
    expect(currentRound(expired)).toMatchObject({ outcome: 'timed-out', deadline, startedAt: T0, finalizedAt: MAX_DATE_MS, points: 0 })
    expect(expireRound(expired, MAX_DATE_MS)).toBe(expired)
    expect(remainingMs(currentRound(expired), MAX_DATE_MS)).toBe(0)
    expect(survivesStorage(expired)).toBe(true)
    const next = deepFreeze(advance(expired, MAX_DATE_MS))
    const started = deepFreeze(startRound(next, MAX_DATE_MS))
    expect(currentRound(started)).toMatchObject({ status: 'active', startedAt: MAX_DATE_MS, deadline: MAX_DATE_MS + ROUND_MS })
    expect(isSubmissionWindowOpen(currentRound(started), MAX_DATE_MS + ROUND_MS + GRACE)).toBe(true)
    expect(isSubmissionWindowOpen(currentRound(started), MAX_DATE_MS + ROUND_MS + GRACE + 1)).toBe(false)
    expect(remainingMs(currentRound(started), MAX_DATE_MS)).toBe(ROUND_MS)
    expect(survivesStorage(started)).toBe(true)
  })

  it('a clock that jumps backwards after an expiry changes nothing: remainingMs stays 0 and no finalizer re-fires', () => {
    const { attempt, deadline } = activeAt(PLANETS, T0)
    const expired = deepFreeze(expireRound(attempt, deadline + GRACE))
    const earlier = T0 - 10_000
    expect(remainingMs(currentRound(expired), earlier)).toBe(0)
    expect(isSubmissionWindowOpen(currentRound(expired), earlier)).toBe(false)
    expect(expireRound(expired, earlier)).toBe(expired)
    expect(startRound(expired, earlier)).toBe(expired)
    expect(skipRound(expired, earlier)).toBe(expired)
    const sub = submitAnswer(expired, BANK_BY_ID, 'Mars', earlier)
    expect(sub.result).toEqual({ kind: 'already-finalized' })
    expect(sub.attempt).toBe(expired)
  })

  it('fractional millisecond clocks keep the grace boundary exact', () => {
    const start = T0 + 0.25
    const attempt = deepFreeze(startRound(attemptStartingWith(PLANETS), start))
    const round = currentRound(attempt)
    expect(round.deadline).toBe(start + ROUND_MS)
    expect(isSubmissionWindowOpen(round, start + ROUND_MS + GRACE)).toBe(true)
    expect(expireRound(attempt, start + ROUND_MS + GRACE - 0.25)).toBe(attempt)
    expect(currentRound(expireRound(attempt, start + ROUND_MS + GRACE)).outcome).toBe('timed-out')
    expect(remainingMs(round, start + 0.5)).toBe(ROUND_MS - 0.5)
  })
})

// ---------------------------------------------------------------------------
// Non-finite clock values
// ---------------------------------------------------------------------------

describe('non-finite clock values (now = NaN, Infinity, -Infinity)', () => {
  it('isSubmissionWindowOpen is closed for a NaN clock and remainingMs never exceeds ROUND_MS for any non-finite clock', () => {
    const { round } = activeAt(PLANETS, T0)
    expect(isSubmissionWindowOpen(round, Number.NaN)).toBe(false)
    for (const now of NON_FINITE) {
      const left = remainingMs(round, now)
      expect(Number.isNaN(left) || left <= ROUND_MS, `now = ${now}`).toBe(true)
    }
  })

  it('expireRound and reconcile with now = NaN do not finalize the round (spec: finalize only when now >= deadline + SUBMIT_GRACE_MS)', () => {
    const { attempt } = activeAt(PLANETS, T0)
    for (const fn of [expireRound, reconcile]) {
      let result: AttemptState | undefined
      try {
        result = fn(attempt, Number.NaN)
      } catch {
        continue // rejecting the value with a throw is also acceptable
      }
      expect(result, fn.name).toBe(attempt)
      expect(currentRound(result).status, fn.name).toBe('active')
    }
  })

  it('submitAnswer with now = NaN does not destroy the round as timed-out with a NaN finalizedAt', () => {
    const { attempt } = activeAt(PLANETS, T0)
    let out: ReturnType<typeof submitAnswer> | undefined
    try {
      out = submitAnswer(attempt, BANK_BY_ID, 'Mars', Number.NaN)
    } catch {
      return // rejecting the value with a throw is also acceptable
    }
    expect(currentRound(out.attempt).outcome).not.toBe('timed-out')
    expect(survivesStorage(out.attempt)).toBe(true)
  })

  const cases = (): Array<{ name: string; run: (now: number) => AttemptState }> => {
    const fresh = freshAttempt()
    const { attempt: active } = activeAt(PLANETS, T0)
    const { attempt: last } = atLastRoundFinalized()
    return [
      { name: 'startRound on a pending round', run: (now) => startRound(fresh, now) },
      { name: 'expireRound (and reconcile) on an active round', run: (now) => expireRound(active, now) },
      { name: 'skipRound on an active round', run: (now) => skipRound(active, now) },
      { name: 'submitAnswer on an active round', run: (now) => submitAnswer(active, BANK_BY_ID, 'Mars', now).attempt },
      { name: 'advance after the last round', run: (now) => advance(last, now) },
    ]
  }

  it.each(cases())("$name with a non-finite now either throws or yields a state the engine's own parseAttempt accepts", ({ run }) => {
    const corrupt: string[] = []
    for (const now of NON_FINITE) {
      let result: AttemptState
      try {
        result = run(now)
      } catch {
        continue // a TypeError, as createAttempt already throws for a non-finite now, is fine
      }
      if (!survivesStorage(result)) corrupt.push(String(now))
    }
    expect(corrupt, 'clock values that produced a state parseAttempt rejects (a reload would lose the whole attempt)').toEqual([])
  })
})

// ---------------------------------------------------------------------------
// Immutability and identity
// ---------------------------------------------------------------------------

describe('immutability and reference identity', () => {
  it('never mutates a deep-frozen input: every operation leaves the input byte-identical and returns a distinct object when it changes something', () => {
    const { attempt: active, deadline } = activeAt(PLANETS, T0)
    const fresh = freshAttempt()
    const complete = completedAttempt()
    const ops: Array<[string, AttemptState, (a: AttemptState) => AttemptState]> = [
      ['startRound', fresh, (a) => startRound(a, T0)],
      ['submitAnswer recognized', active, (a) => submitAnswer(a, BANK_BY_ID, 'Mars', T0 + 1).attempt],
      ['submitAnswer unrecognized', active, (a) => submitAnswer(a, BANK_BY_ID, 'Venus', T0 + 1).attempt],
      ['submitAnswer ambiguous', activeAt(PRESIDENTS, T0).attempt, (a) => submitAnswer(a, BANK_BY_ID, 'Bush', T0 + 1).attempt],
      ['submitAnswer empty', active, (a) => submitAnswer(a, BANK_BY_ID, '', T0 + 1).attempt],
      ['submitAnswer late', active, (a) => submitAnswer(a, BANK_BY_ID, 'Mars', deadline + GRACE + 1).attempt],
      ['skipRound', active, (a) => skipRound(a, T0 + 1)],
      ['expireRound', active, (a) => expireRound(a, deadline + GRACE)],
      ['reconcile', active, (a) => reconcile(a, deadline + GRACE)],
      ['advance', deepFreeze(skipRound(active, T0 + 1)), (a) => advance(a, T0 + 2)],
      ['advance to complete', atLastRoundFinalized().attempt, (a) => advance(a, T0 + 999)],
      ['no-op on complete', complete, (a) => advance(a, T0)],
    ]
    for (const [name, input, op] of ops) {
      const before = serializeAttempt(input)
      const out = op(input)
      expect(serializeAttempt(input), `${name} mutated its input`).toBe(before)
      if (serializeAttempt(out) !== before) expect(out, `${name} changed state in place`).not.toBe(input)
      else expect(out, `${name} changed nothing but returned a new object`).toBe(input)
    }
  })

  it('keeps the identity of every untouched round object through every later operation of a full game', () => {
    let attempt = freshAttempt(4)
    const settled: RoundState[] = []
    const check = (state: AttemptState, step: string) => {
      for (const round of settled) expect(state.rounds[round.index], `${step}: finalized round ${round.index} was replaced`).toBe(round)
    }
    for (let i = 0; i < ROUNDS_PER_GAME; i++) {
      const t = roundStart(i)
      const laterPending = attempt.rounds.slice(i + 1)
      attempt = deepFreeze(startRound(attempt, t))
      check(attempt, `startRound ${i}`)
      laterPending.forEach((r, k) => expect(attempt.rounds[i + 1 + k], `startRound ${i}: pending round replaced`).toBe(r))
      attempt = deepFreeze(
        i % 3 === 0
          ? submitAnswer(attempt, BANK_BY_ID, 'Alpha', t + 1_000).attempt
          : i % 3 === 1
            ? skipRound(attempt, t + 1_000)
            : expireRound(attempt, t + ROUND_MS + GRACE),
      )
      check(attempt, `finalize ${i}`)
      laterPending.forEach((r, k) => expect(attempt.rounds[i + 1 + k], `finalize ${i}: pending round replaced`).toBe(r))
      expect(currentRound(attempt).status).toBe('finalized')
      settled.push(currentRound(attempt))
      attempt = deepFreeze(advance(attempt, t + 30_000))
      check(attempt, `advance ${i}`)
      attempt = deepFreeze(reconcile(attempt, t + 31_000))
      check(attempt, `reconcile ${i}`)
    }
    expect(attempt.status).toBe('complete')
    expect(settled).toHaveLength(ROUNDS_PER_GAME)
    expect(survivesStorage(attempt)).toBe(true)
  })

  it('a change returns a new attempt whose rounds array is not the input array, and the input round object is untouched', () => {
    const { attempt, round } = activeAt(PLANETS, T0)
    const next = submitAnswer(attempt, BANK_BY_ID, 'Mars', T0 + 1).attempt
    expect(next.rounds).not.toBe(attempt.rounds)
    expect(currentRound(next)).not.toBe(round)
    expect(round.status).toBe('active')
    expect(round.finalizedAt).toBeNull()
    expect(currentRound(attempt)).toBe(round)
  })
})

// ---------------------------------------------------------------------------
// Points and recorded text
// ---------------------------------------------------------------------------

describe('points and recorded text', () => {
  it('awards TIER_POINTS[tier] to every recognized round and 0 to every other outcome; totalPoints is their sum', () => {
    const complete = completedAttempt()
    let sum = 0
    for (const r of complete.rounds) {
      if (r.outcome === 'recognized') {
        expect(r.tier).not.toBeNull()
        expect(r.points).toBe(TIER_POINTS[r.tier as Tier])
        expect(typeof r.submittedText).toBe('string')
        expect(r.answerId).not.toBeNull()
        expect(r.displayName).not.toBeNull()
      } else {
        expect(r.points).toBe(0)
        expect(r.tier).toBeNull()
        expect(r.answerId).toBeNull()
        expect(r.displayName).toBeNull()
      }
      sum += r.points
    }
    expect(totalPoints(complete)).toBe(sum)
    expect(totalPoints(complete)).toBe(TIER_POINTS.familiar + TIER_POINTS.exceptional + TIER_POINTS.uncommon + TIER_POINTS.obscure)
  })

  it('records the trimmed text for an unrecognized answer and null text for skipped, timed-out and late rounds', () => {
    const complete = completedAttempt()
    const byOutcome = (o: string) => complete.rounds.filter((r) => r.outcome === o)
    expect(byOutcome('unrecognized').map((r) => r.submittedText)).toEqual(['definitely not in any bank'])
    expect(byOutcome('skipped').every((r) => r.submittedText === null)).toBe(true)
    expect(byOutcome('timed-out').every((r) => r.submittedText === null)).toBe(true)
    const { attempt, deadline } = activeAt(PLANETS, T0)
    const late = submitAnswer(attempt, BANK_BY_ID, '  Mars  ', deadline + GRACE + 1).attempt
    expect(currentRound(late).submittedText).toBeNull()
    const unrecognized = submitAnswer(attempt, BANK_BY_ID, '  Planet X  ', T0 + 1).attempt
    expect(currentRound(unrecognized).submittedText).toBe('Planet X')
  })

  it('totalPoints is stable across advance, reconcile and storage round trips', () => {
    const complete = completedAttempt()
    const total = totalPoints(complete)
    expect(totalPoints(restored(complete))).toBe(total)
    expect(totalPoints(reconcile(complete, T0 + 999_999))).toBe(total)
    expect(buildShareText(complete).split('\n')[1]).toBe(`${total} pts`)
  })
})

// ---------------------------------------------------------------------------
// Purity and lazy lookup
// ---------------------------------------------------------------------------

describe('purity', () => {
  it('never reads Date.now or Math.random in game, storage or share during a full play, save, reload and resume cycle', () => {
    const now = vi.spyOn(Date, 'now').mockImplementation(() => {
      throw new Error('engine must not call Date.now()')
    })
    const random = vi.spyOn(Math, 'random').mockImplementation(() => {
      throw new Error('engine must not call Math.random()')
    })
    expect(() => {
      const complete = completedAttempt(6)
      const back = restored(complete)
      reconcile(back, T0)
      buildShareText(back)
      const { attempt: active, deadline } = activeAt(PRESIDENTS, T0)
      const saved = restored(active)
      submitAnswer(saved, BANK_BY_ID, 'Bush', T0 + 1)
      submitAnswer(saved, BANK_BY_ID, 'Dubya', T0 + 2)
      expireRound(saved, deadline + GRACE)
      remainingMs(currentRound(saved), T0)
      isSubmissionWindowOpen(currentRound(saved), T0)
    }).not.toThrow()
    expect(now).not.toHaveBeenCalled()
    expect(random).not.toHaveBeenCalled()
  })
})

describe('question lookup is consulted only when grading', () => {
  it('not-active, already-finalized and late paths never call the lookup, so removed content cannot crash a stale round', () => {
    const fresh = freshAttempt()
    expect(submitAnswer(fresh, neverLookup, 'Mars', T0).result).toEqual({ kind: 'not-active' })
    const { attempt, deadline } = activeAt(PLANETS, T0)
    const late = submitAnswer(attempt, neverLookup, 'Mars', deadline + GRACE + 1)
    expect(late.result).toEqual({ kind: 'late' })
    expect(currentRound(late.attempt).outcome).toBe('timed-out')
    const skipped = deepFreeze(skipRound(attempt, T0 + 1))
    expect(submitAnswer(skipped, neverLookup, 'Mars', T0 + 2).result).toEqual({ kind: 'already-finalized' })
    expect(submitAnswer(completedAttempt(), neverLookup, 'Mars', T0).result).toEqual({ kind: 'already-finalized' })
  })

  it('an in-window submission on a question the lookup cannot resolve throws and leaves the attempt untouched', () => {
    const { attempt } = activeAt(PLANETS, T0)
    const before = serializeAttempt(attempt)
    expect(() => submitAnswer(attempt, new Map(), 'Mars', T0 + 1)).toThrow(/Unknown question id: planets/)
    expect(serializeAttempt(attempt)).toBe(before)
    expect(currentRound(attempt).status).toBe('active')
  })
})

// ---------------------------------------------------------------------------
// Resume from storage keeps the clock honest
// ---------------------------------------------------------------------------

describe('resume from storage', () => {
  it('a restored active round has the same remaining time, window and expiry instant as the original and is never restarted', () => {
    const { attempt, round, deadline } = activeAt(PLANETS, T0)
    const back = restored(attempt)
    const r2 = currentRound(back)
    expect(r2).toEqual(round)
    for (const now of [T0 - 1, T0, T0 + 12_345, deadline - 1, deadline, deadline + GRACE, deadline + GRACE + 1]) {
      expect(remainingMs(r2, now)).toBe(remainingMs(round, now))
      expect(isSubmissionWindowOpen(r2, now)).toBe(isSubmissionWindowOpen(round, now))
    }
    expect(startRound(back, T0 + 10_000)).toBe(back)
    expect(startRound(back, deadline + GRACE + 1)).toBe(back)
    expect(reconcile(back, deadline + GRACE - 1)).toBe(back)
    const expired = reconcile(back, deadline + GRACE)
    expect(currentRound(expired)).toMatchObject({ status: 'finalized', outcome: 'timed-out', deadline, startedAt: T0, finalizedAt: deadline + GRACE })
  })

  it('a submission inside the grace window still counts after a reload', () => {
    const { attempt, deadline } = activeAt(PLANETS, T0)
    const back = restored(attempt)
    const { attempt: next, result } = submitAnswer(back, BANK_BY_ID, 'Eris', deadline + GRACE)
    expect(result).toMatchObject({ kind: 'recognized', points: TIER_POINTS.exceptional })
    expect(currentRound(next)).toMatchObject({ finalizedAt: deadline + GRACE, deadline })
    expect(survivesStorage(next)).toBe(true)
  })

  it('a restored pending current round is not started by reconcile and starts from the resume clock', () => {
    const partial = playRounds(freshAttempt(2), FULL_GAME_SCRIPT.slice(0, 3))
    const back = restored(partial)
    const resumeAt = T0 + 10 * ROUND_MS
    expect(reconcile(back, resumeAt)).toBe(back)
    const started = startRound(back, resumeAt)
    expect(started.currentRound).toBe(3)
    expect(currentRound(started)).toMatchObject({ status: 'active', startedAt: resumeAt, deadline: resumeAt + ROUND_MS })
    for (let i = 0; i < 3; i++) expect(started.rounds[i]).toBe(back.rounds[i])
  })

  it('a restored finalized-but-not-advanced round is left alone by reconcile and advances normally', () => {
    const { attempt, deadline } = activeAt(PLANETS, T0)
    const finalized = deepFreeze(submitAnswer(attempt, BANK_BY_ID, 'Mars', T0 + 1).attempt)
    const back = restored(finalized)
    expect(reconcile(back, deadline + GRACE + 99_999)).toBe(back)
    expect(startRound(back, deadline + GRACE + 99_999)).toBe(back)
    const next = advance(back, deadline + GRACE + 99_999)
    expect(next.currentRound).toBe(1)
    expect(currentRound(next).status).toBe('pending')
    expect(totalPoints(next)).toBe(TIER_POINTS.familiar)
  })

  it('an overdue restored round expires once on reconcile and the expiry survives a second save/reload', () => {
    const { attempt, deadline } = activeAt(PLANETS, T0)
    const back = restored(attempt)
    const now = deadline + GRACE + 3_600_000
    const expired = deepFreeze(reconcile(back, now))
    expect(currentRound(expired)).toMatchObject({ outcome: 'timed-out', finalizedAt: now })
    const again = restored(expired)
    expect(again).toEqual(expired)
    expect(reconcile(again, now + 1)).toBe(again)
  })
})
