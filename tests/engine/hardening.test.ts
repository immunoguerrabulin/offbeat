import { describe, expect, it } from 'vitest'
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
} from '../../src/engine/game'
import { buildAnswerIndex, matchAnswer } from '../../src/engine/matcher'
import { normalizeAnswer } from '../../src/engine/normalize'
import { parseAttempt, serializeAttempt } from '../../src/engine/storage'
import { ROUND_MS, SUBMIT_GRACE_MS } from '../../src/engine/types'
import type { AttemptState } from '../../src/engine/types'
import { BANK_BY_ID, PLANETS, T0, answer, deepFreeze, makeQuestion } from '../fixtures/questions'
import { FULL_GAME_SCRIPT, attemptStartingWith, completedAttempt, freshAttempt, playRounds, roundStart } from '../fixtures/attempts'

// Regression tests for the fixes made after the adversarial review:
// - every state-changing function rejects a non-finite `now` (it used to be recorded as a
//   timestamp that serializes to null, so parseAttempt dropped the whole saved game on reload);
// - expireRound decides "due" positively, so only a clock past the grace window finalizes;
// - remainingMs is 0, never NaN, for a NaN clock;
// - apostrophes are deleted before NFKD, so the acute accent U+00B4 no longer splits a word.

const NON_FINITE: readonly number[] = [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]

/** An attempt on PLANETS whose first round is active since T0. */
function active(): AttemptState {
  return deepFreeze(startRound(attemptStartingWith(PLANETS), T0))
}

/** An attempt whose last round is finalized but not yet advanced past. */
function atLastRoundFinalized(): AttemptState {
  const sixDone = playRounds(freshAttempt(), FULL_GAME_SCRIPT.slice(0, 6))
  const t = roundStart(sixDone.currentRound)
  return deepFreeze(skipRound(deepFreeze(startRound(sixDone, t)), t + 1_000))
}

function activeDeadline(attempt: AttemptState): number {
  const deadline = currentRound(attempt).deadline
  if (deadline === null) throw new Error('expected an active round')
  return deadline
}

describe('non-finite clock values are rejected, never recorded', () => {
  const cases: Array<{ name: string; attempt: () => AttemptState; run: (a: AttemptState, now: number) => unknown }> = [
    { name: 'startRound', attempt: () => freshAttempt(), run: (a, now) => startRound(a, now) },
    { name: 'submitAnswer', attempt: active, run: (a, now) => submitAnswer(a, BANK_BY_ID, 'Mars', now) },
    { name: 'skipRound', attempt: active, run: (a, now) => skipRound(a, now) },
    { name: 'expireRound', attempt: active, run: (a, now) => expireRound(a, now) },
    { name: 'reconcile', attempt: active, run: (a, now) => reconcile(a, now) },
    { name: 'advance', attempt: atLastRoundFinalized, run: (a, now) => advance(a, now) },
  ]

  it.each(cases)('$name throws a TypeError naming itself for NaN, Infinity and -Infinity and leaves the attempt untouched', ({ name, attempt, run }) => {
    const a = attempt()
    const before = serializeAttempt(a)
    for (const now of NON_FINITE) {
      expect(() => run(a, now), `now = ${now}`).toThrow(TypeError)
      expect(() => run(a, now), `now = ${now}`).toThrow(new RegExp(`^${name}: now must be a finite number`))
    }
    expect(serializeAttempt(a)).toBe(before)
    expect(parseAttempt(before)).toEqual(a)
  })

  it('checks the clock first: a call that would otherwise be a no-op still rejects a non-finite clock', () => {
    const fresh = freshAttempt()
    const complete = completedAttempt()
    for (const now of NON_FINITE) {
      expect(() => skipRound(fresh, now)).toThrow(TypeError)
      expect(() => expireRound(fresh, now)).toThrow(TypeError)
      expect(() => advance(complete, now)).toThrow(TypeError)
      expect(() => startRound(complete, now)).toThrow(TypeError)
      expect(() => submitAnswer(complete, BANK_BY_ID, 'Mars', now)).toThrow(TypeError)
    }
  })

  it('a finite clock is unaffected and every recorded timestamp survives a save/load round trip', () => {
    const a = active()
    const deadline = activeDeadline(a)
    const recognized = submitAnswer(a, BANK_BY_ID, 'Mars', T0 + 1_000)
    expect(recognized.result.kind).toBe('recognized')
    expect(parseAttempt(serializeAttempt(recognized.attempt))).toEqual(recognized.attempt)
    const skipped = skipRound(a, T0 + 2_000)
    expect(parseAttempt(serializeAttempt(skipped))).toEqual(skipped)
    const expired = expireRound(a, deadline + SUBMIT_GRACE_MS)
    expect(currentRound(expired).outcome).toBe('timed-out')
    expect(parseAttempt(serializeAttempt(expired))).toEqual(expired)
    const finished = advance(atLastRoundFinalized(), T0 + 3_600_000)
    expect(finished).toMatchObject({ status: 'complete', completedAt: T0 + 3_600_000 })
    expect(parseAttempt(serializeAttempt(finished))).toEqual(finished)
  })
})

describe('expireRound due condition', () => {
  it('is a no-op one millisecond before the grace window ends and finalizes exactly when it ends', () => {
    const a = active()
    const deadline = activeDeadline(a)
    expect(expireRound(a, deadline + SUBMIT_GRACE_MS - 1)).toBe(a)
    expect(reconcile(a, deadline + SUBMIT_GRACE_MS - 1)).toBe(a)
    expect(currentRound(expireRound(a, deadline + SUBMIT_GRACE_MS))).toMatchObject({
      status: 'finalized',
      outcome: 'timed-out',
      points: 0,
      finalizedAt: deadline + SUBMIT_GRACE_MS,
    })
  })

  it("a 'late' result always comes with a round finalized as timed-out", () => {
    const a = active()
    const now = activeDeadline(a) + SUBMIT_GRACE_MS + 1
    const late = submitAnswer(a, BANK_BY_ID, 'Mars', now)
    expect(late.result).toEqual({ kind: 'late' })
    expect(late.attempt).not.toBe(a)
    expect(currentRound(late.attempt)).toMatchObject({ status: 'finalized', outcome: 'timed-out', points: 0, finalizedAt: now })
    expect(isSubmissionWindowOpen(currentRound(late.attempt), now)).toBe(false)
  })
})

describe('remainingMs with a non-finite clock', () => {
  it('is always a number within [0, ROUND_MS]: 0 for NaN and +Infinity, ROUND_MS for -Infinity', () => {
    const round = currentRound(active())
    expect(remainingMs(round, Number.NaN)).toBe(0)
    expect(remainingMs(round, Number.POSITIVE_INFINITY)).toBe(0)
    expect(remainingMs(round, Number.NEGATIVE_INFINITY)).toBe(ROUND_MS)
    for (const now of NON_FINITE) {
      const left = remainingMs(round, now)
      expect(Number.isNaN(left), `now = ${now}`).toBe(false)
      expect(left, `now = ${now}`).toBeGreaterThanOrEqual(0)
      expect(left, `now = ${now}`).toBeLessThanOrEqual(ROUND_MS)
    }
    // consistent with the submission window, which is closed for a NaN clock
    expect(isSubmissionWindowOpen(round, Number.NaN)).toBe(false)
  })
})

describe('normalizeAnswer deletes apostrophes before NFKD', () => {
  it('deletes an acute accent (U+00B4) used as an apostrophe inside a word instead of splitting the word', () => {
    expect(normalizeAnswer('D´Angelo')).toBe('dangelo')
    expect(normalizeAnswer('Hawai´i')).toBe('hawaii')
    expect(normalizeAnswer('All the King´s Men')).toBe('all the kings men')
    expect(normalizeAnswer('Guns N´ Roses')).toBe('guns n roses')
  })

  it('still deletes apostrophes that only appear after NFKD (fullwidth U+FF07, Greek varia U+1FEF)', () => {
    expect(normalizeAnswer('D＇Angelo')).toBe('dangelo')
    expect(normalizeAnswer('Hawai`i')).toBe('hawaii')
  })

  it('leaves every other apostrophe form and ordinary accents exactly as before', () => {
    for (const text of ["D'Angelo", 'D’Angelo', 'D‘Angelo', 'DʼAngelo', 'D`Angelo', 'DAngelo']) {
      expect(normalizeAnswer(text), JSON.stringify(text)).toBe('dangelo')
    }
    expect(normalizeAnswer('café')).toBe('cafe')
    expect(normalizeAnswer('café')).toBe('cafe')
    expect(normalizeAnswer("Côte d'Ivoire")).toBe('cote divoire')
    expect(normalizeAnswer('Love’s Labour’s Lost')).toBe('loves labours lost')
  })

  it('recognizes a bank answer typed with U+00B4 as the apostrophe', () => {
    const music = makeQuestion({ id: 'music', answers: [answer('dangelo', "D'Angelo", 'uncommon'), answer('prince', 'Prince', 'familiar')] })
    const idx = buildAnswerIndex(music)
    expect(matchAnswer(idx, 'D´Angelo')).toMatchObject({ kind: 'recognized', answerId: 'dangelo', points: 50 })
    expect(matchAnswer(idx, 'd´angelo ')).toMatchObject({ kind: 'recognized', answerId: 'dangelo' })
  })
})
