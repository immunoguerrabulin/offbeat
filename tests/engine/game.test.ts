import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  advance,
  createAttempt,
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
import { ATTEMPT_SCHEMA_VERSION, ROUNDS_PER_GAME, ROUND_MS, SUBMIT_GRACE_MS, TIER_POINTS } from '../../src/engine/types'
import type { AttemptState, QuestionFile, RoundState } from '../../src/engine/types'
import {
  BANK_BY_ID,
  FILLERS,
  PLANETS,
  PLAYS,
  PRESIDENTS,
  QUESTION_BANK,
  T0,
  clone,
  deepFreeze,
  lookupQuestion,
  seededRng,
  sequenceRng,
} from '../fixtures/questions'
import {
  ACTION_OFFSET_MS,
  FULL_GAME_SCRIPT,
  attemptStartingWith,
  completedAttempt,
  freshAttempt,
  playRounds,
  roundStart,
} from '../fixtures/attempts'

const PENDING_ROUND_SHAPE = {
  status: 'pending',
  startedAt: null,
  deadline: null,
  submittedText: null,
  outcome: null,
  answerId: null,
  displayName: null,
  tier: null,
  points: 0,
  finalizedAt: null,
}

function activeAt(attempt: AttemptState, now: number): { attempt: AttemptState; round: RoundState; deadline: number } {
  const started = deepFreeze(startRound(attempt, now))
  const round = currentRound(started)
  if (round.deadline === null) throw new Error('expected an active round')
  return { attempt: started, round, deadline: round.deadline }
}

/** An attempt on PLANETS whose first round is active since T0. */
function activePlanets() {
  return activeAt(attemptStartingWith(PLANETS), T0)
}

describe('createAttempt', () => {
  it('builds exactly ROUNDS_PER_GAME pending rounds over distinct questions with the documented shape', () => {
    const attempt = createAttempt(QUESTION_BANK, { id: 'a1', now: T0, rng: seededRng(7) })
    expect(attempt).toMatchObject({
      schemaVersion: ATTEMPT_SCHEMA_VERSION,
      id: 'a1',
      mode: 'practice',
      createdAt: T0,
      currentRound: 0,
      status: 'in-progress',
      completedAt: null,
    })
    expect(Object.keys(attempt).sort()).toEqual(
      ['schemaVersion', 'id', 'mode', 'createdAt', 'rounds', 'currentRound', 'status', 'completedAt'].sort(),
    )
    expect(attempt.rounds).toHaveLength(ROUNDS_PER_GAME)
    const ids = attempt.rounds.map((r) => r.questionId)
    expect(new Set(ids).size).toBe(ROUNDS_PER_GAME)
    attempt.rounds.forEach((round, i) => {
      expect(round).toEqual({
        ...PENDING_ROUND_SHAPE,
        index: i,
        questionId: round.questionId,
        questionVersion: lookupQuestion(round.questionId).version,
      })
      expect(BANK_BY_ID.has(round.questionId)).toBe(true)
    })
  })

  it('shuffles with Fisher-Yates driven by rng: a constant 0 rotates the list left by one', () => {
    const attempt = createAttempt(FILLERS, { id: 'a', now: T0, rng: () => 0 })
    expect(attempt.rounds.map((r) => r.questionId)).toEqual([
      'filler-2',
      'filler-3',
      'filler-4',
      'filler-5',
      'filler-6',
      'filler-7',
      'filler-1',
    ])
  })

  it('shuffles with Fisher-Yates driven by rng: a value just under 1 leaves the order unchanged', () => {
    const attempt = createAttempt(FILLERS, { id: 'a', now: T0, rng: () => 0.999_999 })
    expect(attempt.rounds.map((r) => r.questionId)).toEqual(FILLERS.map((q) => q.id))
  })

  it('follows the Durstenfeld walk exactly for a scripted rng', () => {
    // i = 6..1, j = floor(r * (i + 1)): swaps (6,3), (5,0), (4,4), (3,1), (2,2), (1,0)
    const rng = sequenceRng([0.5, 0, 0.9, 0.25, 0.7, 0])
    const attempt = createAttempt(FILLERS, { id: 'a', now: T0, rng })
    expect(attempt.rounds.map((r) => r.questionId)).toEqual([
      'filler-7',
      'filler-6',
      'filler-3',
      'filler-2',
      'filler-5',
      'filler-1',
      'filler-4',
    ])
  })

  it('consults rng exactly (distinct questions - 1) times', () => {
    let calls = 0
    const rng = () => {
      calls++
      return 0.5
    }
    createAttempt(QUESTION_BANK, { id: 'a', now: T0, rng })
    expect(calls).toBe(QUESTION_BANK.length - 1)
  })

  it('is deterministic for a seed and varies across seeds', () => {
    const order = (seed: number) =>
      createAttempt(QUESTION_BANK, { id: 'a', now: T0, rng: seededRng(seed) }).rounds.map((r) => r.questionId)
    expect(order(42)).toEqual(order(42))
    const distinct = new Set([1, 2, 3, 4, 5, 6].map((s) => order(s).join(',')))
    expect(distinct.size).toBeGreaterThan(1)
  })

  it('takes ROUNDS_PER_GAME questions from a larger bank, all distinct and from the bank', () => {
    const attempt = createAttempt(QUESTION_BANK, { id: 'a', now: T0, rng: seededRng(3) })
    const ids = attempt.rounds.map((r) => r.questionId)
    expect(ids).toHaveLength(ROUNDS_PER_GAME)
    expect(new Set(ids).size).toBe(ROUNDS_PER_GAME)
    for (const id of ids) expect(BANK_BY_ID.has(id)).toBe(true)
  })

  it('throws when fewer than ROUNDS_PER_GAME distinct questions are supplied', () => {
    expect(() => createAttempt(FILLERS.slice(0, 6), { id: 'a', now: T0, rng: seededRng(1) })).toThrow(/at least 7/)
    expect(() => createAttempt([], { id: 'a', now: T0, rng: seededRng(1) })).toThrow(/got 0/)
    const withDuplicate = [...FILLERS.slice(0, 6), FILLERS[0] as QuestionFile]
    expect(() => createAttempt(withDuplicate, { id: 'a', now: T0, rng: seededRng(1) })).toThrow(/got 6/)
  })

  it('counts a question once even if it is supplied twice', () => {
    const attempt = createAttempt([...FILLERS, FILLERS[2] as QuestionFile], { id: 'a', now: T0, rng: () => 0.5 })
    expect(new Set(attempt.rounds.map((r) => r.questionId)).size).toBe(ROUNDS_PER_GAME)
  })

  it('throws when rng returns something outside [0, 1)', () => {
    expect(() => createAttempt(FILLERS, { id: 'a', now: T0, rng: () => 1 })).toThrow(RangeError)
    expect(() => createAttempt(FILLERS, { id: 'a', now: T0, rng: () => -0.1 })).toThrow(RangeError)
    expect(() => createAttempt(FILLERS, { id: 'a', now: T0, rng: () => Number.NaN })).toThrow(RangeError)
  })

  it('throws on an empty id or a non-finite now', () => {
    expect(() => createAttempt(FILLERS, { id: '', now: T0, rng: seededRng(1) })).toThrow(TypeError)
    expect(() => createAttempt(FILLERS, { id: 'a', now: Number.NaN, rng: seededRng(1) })).toThrow(TypeError)
  })

  it('does not mutate the supplied questions', () => {
    const bank = deepFreeze(clone(QUESTION_BANK))
    const before = clone(bank)
    expect(() => createAttempt(bank, { id: 'a', now: T0, rng: seededRng(9) })).not.toThrow()
    expect(bank).toEqual(before)
  })
})

describe('currentRound', () => {
  it('returns the round at attempt.currentRound', () => {
    const attempt = freshAttempt()
    expect(currentRound(attempt)).toBe(attempt.rounds[0])
    const later = playRounds(attempt, FULL_GAME_SCRIPT.slice(0, 2))
    expect(currentRound(later)).toBe(later.rounds[2])
  })

  it('throws on an out-of-range index (corrupt state)', () => {
    const attempt = freshAttempt()
    expect(() => currentRound({ ...attempt, currentRound: ROUNDS_PER_GAME })).toThrow(RangeError)
    expect(() => currentRound({ ...attempt, currentRound: -1 })).toThrow(RangeError)
    expect(() => currentRound({ ...attempt, currentRound: 1.5 })).toThrow(RangeError)
  })
})

describe('startRound', () => {
  it('activates a pending round with startedAt = now and deadline = now + ROUND_MS, touching nothing else', () => {
    const attempt = freshAttempt()
    const started = startRound(attempt, T0 + 5_000)
    expect(started).not.toBe(attempt)
    expect(currentRound(started)).toEqual({
      ...(attempt.rounds[0] as RoundState),
      status: 'active',
      startedAt: T0 + 5_000,
      deadline: T0 + 5_000 + ROUND_MS,
    })
    expect(started.currentRound).toBe(0)
    expect(started.status).toBe('in-progress')
    for (let i = 1; i < ROUNDS_PER_GAME; i++) expect(started.rounds[i]).toBe(attempt.rounds[i])
    expect(currentRound(attempt).status).toBe('pending')
  })

  it('is idempotent: an active round keeps its deadline and the same object is returned', () => {
    const { attempt: active, deadline } = activePlanets()
    const again = startRound(active, T0 + 10_000)
    expect(again).toBe(active)
    expect(currentRound(again).deadline).toBe(deadline)
  })

  it('never restarts the timer on resume: a structurally cloned active round is left as it is', () => {
    const { attempt: active, deadline } = activePlanets()
    const resumed = deepFreeze(clone(active))
    const afterResume = startRound(resumed, T0 + 20_000)
    expect(afterResume).toBe(resumed)
    expect(currentRound(afterResume).deadline).toBe(deadline)
    expect(currentRound(afterResume).startedAt).toBe(T0)
  })

  it('returns the same object for a finalized round or a complete attempt', () => {
    const { attempt: active } = activePlanets()
    const finalized = deepFreeze(skipRound(active, T0 + 1_000))
    expect(startRound(finalized, T0 + 2_000)).toBe(finalized)
    const complete = completedAttempt()
    expect(startRound(complete, T0 + 999_999)).toBe(complete)
  })
})

describe('isSubmissionWindowOpen', () => {
  it('is closed for pending and finalized rounds', () => {
    const attempt = freshAttempt()
    expect(isSubmissionWindowOpen(currentRound(attempt), T0)).toBe(false)
    const { attempt: active } = activePlanets()
    const skipped = skipRound(active, T0 + 1_000)
    expect(isSubmissionWindowOpen(currentRound(skipped), T0 + 1_000)).toBe(false)
  })

  it('is open from the start through deadline + SUBMIT_GRACE_MS inclusive, closed one ms later', () => {
    const { round, deadline } = activePlanets()
    expect(isSubmissionWindowOpen(round, T0)).toBe(true)
    expect(isSubmissionWindowOpen(round, deadline)).toBe(true)
    expect(isSubmissionWindowOpen(round, deadline + SUBMIT_GRACE_MS)).toBe(true)
    expect(isSubmissionWindowOpen(round, deadline + SUBMIT_GRACE_MS + 1)).toBe(false)
  })

  it('is closed for an active round without a deadline (corrupt state)', () => {
    const { round } = activePlanets()
    expect(isSubmissionWindowOpen({ ...round, deadline: null }, T0)).toBe(false)
  })
})

describe('submitAnswer', () => {
  it('reports not-active for a pending round and leaves the attempt untouched', () => {
    const attempt = freshAttempt()
    const { attempt: next, result } = submitAnswer(attempt, BANK_BY_ID, 'Neptune', T0)
    expect(result).toEqual({ kind: 'not-active' })
    expect(next).toBe(attempt)
  })

  it('reports already-finalized for a finalized round and for a complete attempt', () => {
    const { attempt: active } = activePlanets()
    const skipped = deepFreeze(skipRound(active, T0 + 1_000))
    const afterSkip = submitAnswer(skipped, BANK_BY_ID, 'Neptune', T0 + 2_000)
    expect(afterSkip.result).toEqual({ kind: 'already-finalized' })
    expect(afterSkip.attempt).toBe(skipped)
    const complete = completedAttempt()
    const afterComplete = submitAnswer(complete, BANK_BY_ID, 'Alpha', T0 + 1)
    expect(afterComplete.result).toEqual({ kind: 'already-finalized' })
    expect(afterComplete.attempt).toBe(complete)
  })

  it('reports empty for blank input without finalizing', () => {
    const { attempt: active } = activePlanets()
    for (const text of ['', '   ', '...', '\t\n']) {
      const { attempt: next, result } = submitAnswer(active, BANK_BY_ID, text, T0 + 1_000)
      expect(result).toEqual({ kind: 'empty' })
      expect(next).toBe(active)
    }
    expect(submitAnswer(active, BANK_BY_ID, undefined as unknown as string, T0 + 1_000).result).toEqual({ kind: 'empty' })
  })

  it('finalizes a recognized answer with the answer data, trimmed text and finalizedAt = now', () => {
    const { attempt: active, round } = activePlanets()
    const { attempt: next, result } = submitAnswer(active, BANK_BY_ID, '  neptune ', T0 + 4_321)
    expect(result).toEqual({ kind: 'recognized', answerId: 'neptune', displayName: 'Neptune', tier: 'uncommon', points: 50 })
    expect(next).not.toBe(active)
    expect(currentRound(next)).toEqual({
      ...round,
      status: 'finalized',
      submittedText: 'neptune',
      outcome: 'recognized',
      answerId: 'neptune',
      displayName: 'Neptune',
      tier: 'uncommon',
      points: 50,
      finalizedAt: T0 + 4_321,
    })
    expect(currentRound(next).startedAt).toBe(T0)
    expect(currentRound(next).deadline).toBe(T0 + ROUND_MS)
    for (let i = 1; i < ROUNDS_PER_GAME; i++) expect(next.rounds[i]).toBe(active.rounds[i])
    expect(next.currentRound).toBe(0)
    expect(next.status).toBe('in-progress')
    expect(currentRound(active).status).toBe('active')
  })

  it('matches with the question\'s own normalization and copies the canonical display name', () => {
    const { attempt: active } = activeAt(attemptStartingWith(PLAYS), T0)
    const { attempt: next, result } = submitAnswer(active, BANK_BY_ID, 'tempest', T0 + 500)
    expect(result).toMatchObject({ kind: 'recognized', answerId: 'the-tempest', displayName: 'The Tempest' })
    expect(currentRound(next)).toMatchObject({
      outcome: 'recognized',
      displayName: 'The Tempest',
      submittedText: 'tempest',
      tier: 'uncommon',
      points: TIER_POINTS.uncommon,
    })
  })

  it('finalizes an unrecognized answer with 0 points and the trimmed text', () => {
    const { attempt: active, round } = activePlanets()
    const { attempt: next, result } = submitAnswer(active, BANK_BY_ID, ' Venus!! ', T0 + 2_000)
    expect(result).toEqual({ kind: 'unrecognized' })
    expect(next).not.toBe(active)
    expect(currentRound(next)).toEqual({
      ...round,
      status: 'finalized',
      submittedText: 'Venus!!',
      outcome: 'unrecognized',
      answerId: null,
      displayName: null,
      tier: null,
      points: 0,
      finalizedAt: T0 + 2_000,
    })
    expect(totalPoints(next)).toBe(0)
  })

  it('does not finalize on an ambiguous answer; the player can retry within the window', () => {
    const { attempt: active } = activeAt(attemptStartingWith(PRESIDENTS), T0)
    const first = submitAnswer(active, BANK_BY_ID, 'Bush', T0 + 3_000)
    expect(first.result).toMatchObject({ kind: 'ambiguous', hint: 'Which Bush? Add a first name.' })
    expect(first.attempt).toBe(active)
    expect(currentRound(first.attempt).status).toBe('active')
    expect(currentRound(first.attempt).submittedText).toBeNull()
    const second = submitAnswer(first.attempt, BANK_BY_ID, 'Bush 41', T0 + 6_000)
    expect(second.result).toMatchObject({ kind: 'recognized', answerId: 'george-h-w-bush' })
    expect(currentRound(second.attempt)).toMatchObject({ status: 'finalized', finalizedAt: T0 + 6_000, submittedText: 'Bush 41' })
  })

  it('accepts a submission exactly at the deadline and at deadline + SUBMIT_GRACE_MS', () => {
    const { attempt: active, deadline } = activePlanets()
    const atDeadline = submitAnswer(active, BANK_BY_ID, 'Mars', deadline)
    expect(atDeadline.result.kind).toBe('recognized')
    expect(currentRound(atDeadline.attempt)).toMatchObject({ outcome: 'recognized', points: 10, finalizedAt: deadline })
    const atGraceEnd = submitAnswer(active, BANK_BY_ID, 'Mars', deadline + SUBMIT_GRACE_MS)
    expect(atGraceEnd.result.kind).toBe('recognized')
    expect(currentRound(atGraceEnd.attempt)).toMatchObject({ outcome: 'recognized', points: 10, finalizedAt: deadline + SUBMIT_GRACE_MS })
  })

  it('treats a submission at deadline + SUBMIT_GRACE_MS + 1 as late and expires the round', () => {
    const { attempt: active, round, deadline } = activePlanets()
    const now = deadline + SUBMIT_GRACE_MS + 1
    const { attempt: next, result } = submitAnswer(active, BANK_BY_ID, 'Mars', now)
    expect(result).toEqual({ kind: 'late' })
    expect(next).not.toBe(active)
    expect(currentRound(next)).toEqual({
      ...round,
      status: 'finalized',
      outcome: 'timed-out',
      points: 0,
      submittedText: null,
      finalizedAt: now,
    })
    expect(currentRound(next).deadline).toBe(deadline)
  })

  it('finalizes exactly once: a second submit is already-finalized and returns the same object', () => {
    const { attempt: active } = activePlanets()
    const first = deepFreeze(submitAnswer(active, BANK_BY_ID, 'Mars', T0 + 1_000).attempt)
    const second = submitAnswer(first, BANK_BY_ID, 'Eris', T0 + 1_500)
    expect(second.result).toEqual({ kind: 'already-finalized' })
    expect(second.attempt).toBe(first)
    expect(currentRound(second.attempt)).toMatchObject({ answerId: 'mars', points: 10, finalizedAt: T0 + 1_000 })
  })

  it('finalizes exactly once: expire then submit changes nothing', () => {
    const { attempt: active, deadline } = activePlanets()
    const expired = deepFreeze(expireRound(active, deadline + SUBMIT_GRACE_MS))
    expect(currentRound(expired).outcome).toBe('timed-out')
    const late = submitAnswer(expired, BANK_BY_ID, 'Mars', deadline + SUBMIT_GRACE_MS + 10)
    expect(late.result).toEqual({ kind: 'already-finalized' })
    expect(late.attempt).toBe(expired)
  })

  it('resolves questions through a Map or a function, and throws for an unknown id', () => {
    const { attempt: active } = activePlanets()
    const viaFunction = submitAnswer(active, lookupQuestion, 'Eris', T0 + 1_000)
    expect(viaFunction.result).toMatchObject({ kind: 'recognized', tier: 'exceptional', points: 100 })
    expect(() => submitAnswer(active, new Map(), 'Eris', T0 + 1_000)).toThrow(/Unknown question id: planets/)
    expect(() =>
      submitAnswer(
        active,
        () => {
          throw new Error('missing')
        },
        'Eris',
        T0 + 1_000,
      ),
    ).toThrow(/missing/)
  })

  it('checks the window before grading, so a late blank submission still expires the round', () => {
    const { attempt: active, deadline } = activePlanets()
    const { attempt: next, result } = submitAnswer(active, BANK_BY_ID, '   ', deadline + SUBMIT_GRACE_MS + 1)
    expect(result).toEqual({ kind: 'late' })
    expect(currentRound(next).outcome).toBe('timed-out')
  })
})

describe('skipRound', () => {
  it('finalizes an active round as skipped with 0 points', () => {
    const { attempt: active, round } = activePlanets()
    const next = skipRound(active, T0 + 7_000)
    expect(next).not.toBe(active)
    expect(currentRound(next)).toEqual({ ...round, status: 'finalized', outcome: 'skipped', points: 0, finalizedAt: T0 + 7_000 })
    expect(currentRound(next).submittedText).toBeNull()
  })

  it('returns the same object for a pending round, after a submit, after an expire, or when complete', () => {
    const fresh = freshAttempt()
    expect(skipRound(fresh, T0)).toBe(fresh)
    const { attempt: active, deadline } = activePlanets()
    const submitted = deepFreeze(submitAnswer(active, BANK_BY_ID, 'Mars', T0 + 1_000).attempt)
    expect(skipRound(submitted, T0 + 2_000)).toBe(submitted)
    expect(currentRound(skipRound(submitted, T0 + 2_000)).outcome).toBe('recognized')
    const expired = deepFreeze(expireRound(active, deadline + SUBMIT_GRACE_MS))
    expect(skipRound(expired, deadline + SUBMIT_GRACE_MS + 1)).toBe(expired)
    const complete = completedAttempt()
    expect(skipRound(complete, T0)).toBe(complete)
  })
})

describe('expireRound', () => {
  it('does nothing before deadline + SUBMIT_GRACE_MS, even past the deadline', () => {
    const { attempt: active, deadline } = activePlanets()
    expect(expireRound(active, T0)).toBe(active)
    expect(expireRound(active, deadline)).toBe(active)
    expect(expireRound(active, deadline + SUBMIT_GRACE_MS - 1)).toBe(active)
  })

  it('finalizes as timed-out with 0 points once the grace window has elapsed', () => {
    const { attempt: active, round, deadline } = activePlanets()
    const now = deadline + SUBMIT_GRACE_MS
    const next = expireRound(active, now)
    expect(next).not.toBe(active)
    expect(currentRound(next)).toEqual({ ...round, status: 'finalized', outcome: 'timed-out', points: 0, finalizedAt: now })
    expect(currentRound(expireRound(active, now + 60_000)).outcome).toBe('timed-out')
  })

  it('finalizes exactly once: submit then expire, and expire twice, leave the state untouched', () => {
    const { attempt: active, deadline } = activePlanets()
    const submitted = deepFreeze(submitAnswer(active, BANK_BY_ID, 'Mars', T0 + 1_000).attempt)
    expect(expireRound(submitted, deadline + SUBMIT_GRACE_MS + 1)).toBe(submitted)
    expect(currentRound(submitted)).toMatchObject({ outcome: 'recognized', points: 10 })
    const expired = deepFreeze(expireRound(active, deadline + SUBMIT_GRACE_MS))
    expect(expireRound(expired, deadline + SUBMIT_GRACE_MS + 5_000)).toBe(expired)
  })

  it('returns the same object for a pending round or a complete attempt', () => {
    const fresh = freshAttempt()
    expect(expireRound(fresh, T0 + 10 * ROUND_MS)).toBe(fresh)
    const complete = completedAttempt()
    expect(expireRound(complete, T0 + 10 * ROUND_MS)).toBe(complete)
  })

  it('treats an active round without a deadline as overdue so play can continue (corrupt state)', () => {
    const { attempt: active, round } = activePlanets()
    const corrupt = deepFreeze({ ...active, rounds: active.rounds.map((r, i) => (i === 0 ? { ...round, deadline: null } : r)) })
    expect(currentRound(expireRound(corrupt, T0)).outcome).toBe('timed-out')
  })
})

describe('advance', () => {
  it('does nothing while the current round is pending or active', () => {
    const fresh = freshAttempt()
    expect(advance(fresh, T0)).toBe(fresh)
    const { attempt: active } = activePlanets()
    expect(advance(active, T0 + 1_000)).toBe(active)
    expect(advance(active, T0 + 10 * ROUND_MS)).toBe(active)
  })

  it('moves to the next round after finalization and leaves it pending until startRound', () => {
    const { attempt: active } = activePlanets()
    const finalized = deepFreeze(skipRound(active, T0 + 1_000))
    const next = advance(finalized, T0 + 2_000)
    expect(next).not.toBe(finalized)
    expect(next.currentRound).toBe(1)
    expect(next.status).toBe('in-progress')
    expect(next.completedAt).toBeNull()
    expect(currentRound(next)).toEqual({ ...(finalized.rounds[1] as RoundState) })
    expect(currentRound(next).status).toBe('pending')
    expect(currentRound(next).deadline).toBeNull()
    expect(next.rounds[0]).toBe(finalized.rounds[0])
  })

  it('completes the attempt after the last round and then stays unchanged', () => {
    const attempt = playRounds(freshAttempt(), FULL_GAME_SCRIPT.slice(0, ROUNDS_PER_GAME - 1))
    expect(attempt.currentRound).toBe(ROUNDS_PER_GAME - 1)
    expect(attempt.status).toBe('in-progress')
    const t = roundStart(ROUNDS_PER_GAME - 1)
    const started = deepFreeze(startRound(attempt, t))
    expect(advance(started, t + 1)).toBe(started)
    const finalized = deepFreeze(skipRound(started, t + 1_000))
    const complete = advance(finalized, t + 2_000)
    expect(complete).toMatchObject({ status: 'complete', completedAt: t + 2_000, currentRound: ROUNDS_PER_GAME - 1 })
    expect(complete.rounds.every((r) => r.status === 'finalized')).toBe(true)
    const frozenComplete = deepFreeze(complete)
    expect(advance(frozenComplete, t + 3_000)).toBe(frozenComplete)
    expect(startRound(frozenComplete, t + 3_000)).toBe(frozenComplete)
  })
})

describe('reconcile', () => {
  it('expires an overdue active round exactly like expireRound', () => {
    const { attempt: active, deadline } = activePlanets()
    const now = deadline + SUBMIT_GRACE_MS + 30_000
    const next = reconcile(active, now)
    expect(next).toEqual(expireRound(active, now))
    expect(currentRound(next)).toMatchObject({ status: 'finalized', outcome: 'timed-out', points: 0, finalizedAt: now })
    expect(currentRound(next).deadline).toBe(deadline)
  })

  it('leaves a round that is not yet due untouched, with the original deadline', () => {
    const { attempt: active, deadline } = activePlanets()
    expect(reconcile(active, T0 + 10_000)).toBe(active)
    expect(reconcile(active, deadline + SUBMIT_GRACE_MS - 1)).toBe(active)
    expect(currentRound(active).deadline).toBe(deadline)
  })

  it('never starts a pending round and never touches a finalized one or a complete attempt', () => {
    const fresh = freshAttempt()
    const reconciled = reconcile(fresh, T0 + 10 * ROUND_MS)
    expect(reconciled).toBe(fresh)
    expect(currentRound(reconciled)).toMatchObject({ status: 'pending', startedAt: null, deadline: null })
    const { attempt: active } = activePlanets()
    const finalized = deepFreeze(skipRound(active, T0 + 1_000))
    expect(reconcile(finalized, T0 + 10 * ROUND_MS)).toBe(finalized)
    const complete = completedAttempt()
    expect(reconcile(complete, T0 + 100 * ROUND_MS)).toBe(complete)
  })
})

describe('remainingMs', () => {
  it('is 0 for a pending round, a finalized round or a missing deadline', () => {
    const fresh = freshAttempt()
    expect(remainingMs(currentRound(fresh), T0)).toBe(0)
    const { attempt: active, round } = activePlanets()
    expect(remainingMs(currentRound(skipRound(active, T0 + 1_000)), T0 + 1_000)).toBe(0)
    expect(remainingMs({ ...round, deadline: null }, T0)).toBe(0)
  })

  it('counts down from ROUND_MS to 0 and stays at 0 through the grace window', () => {
    const { round, deadline } = activePlanets()
    expect(remainingMs(round, T0)).toBe(ROUND_MS)
    expect(remainingMs(round, T0 + 10_000)).toBe(ROUND_MS - 10_000)
    expect(remainingMs(round, deadline - 1)).toBe(1)
    expect(remainingMs(round, deadline)).toBe(0)
    expect(remainingMs(round, deadline + SUBMIT_GRACE_MS)).toBe(0)
    expect(remainingMs(round, deadline + 60_000)).toBe(0)
  })

  it('never exceeds ROUND_MS when the clock jumps backwards', () => {
    const { round } = activePlanets()
    expect(remainingMs(round, T0 - 1)).toBe(ROUND_MS)
    expect(remainingMs(round, T0 - 3_600_000)).toBe(ROUND_MS)
  })
})

describe('totalPoints', () => {
  it('is 0 for a fresh attempt and the sum of round points afterwards', () => {
    expect(totalPoints(freshAttempt())).toBe(0)
    const complete = completedAttempt()
    const expected = TIER_POINTS.familiar + TIER_POINTS.exceptional + TIER_POINTS.uncommon + TIER_POINTS.obscure
    expect(totalPoints(complete)).toBe(expected)
    expect(totalPoints(complete)).toBe(complete.rounds.reduce((s, r) => s + r.points, 0))
  })
})

describe('a full game', () => {
  it('produces one finalized round per step with the scripted outcomes', () => {
    const complete = completedAttempt()
    expect(complete.status).toBe('complete')
    expect(complete.completedAt).not.toBeNull()
    expect(complete.rounds.map((r) => r.outcome)).toEqual([
      'recognized',
      'recognized',
      'skipped',
      'recognized',
      'unrecognized',
      'timed-out',
      'recognized',
    ])
    expect(complete.rounds.map((r) => r.tier)).toEqual(['familiar', 'exceptional', null, 'uncommon', null, null, 'obscure'])
    expect(complete.rounds.map((r) => r.points)).toEqual([10, 100, 0, 50, 0, 0, 75])
    complete.rounds.forEach((r, i) => {
      expect(r.index).toBe(i)
      expect(r.status).toBe('finalized')
      expect(r.startedAt).toBe(roundStart(i))
      expect(r.deadline).toBe(roundStart(i) + ROUND_MS)
      expect(r.finalizedAt).toBe(r.outcome === 'timed-out' ? roundStart(i) + ROUND_MS + SUBMIT_GRACE_MS : roundStart(i) + ACTION_OFFSET_MS)
    })
    expect(complete.rounds[4]?.submittedText).toBe('definitely not in any bank')
    expect(complete.rounds[2]?.submittedText).toBeNull()
    expect(complete.rounds[5]?.submittedText).toBeNull()
  })

  it('never reads the clock or the random source', () => {
    const now = vi.spyOn(Date, 'now').mockImplementation(() => {
      throw new Error('engine must not call Date.now()')
    })
    const random = vi.spyOn(Math, 'random').mockImplementation(() => {
      throw new Error('engine must not call Math.random()')
    })
    expect(() => completedAttempt(5)).not.toThrow()
    expect(now).not.toHaveBeenCalled()
    expect(random).not.toHaveBeenCalled()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })
})
