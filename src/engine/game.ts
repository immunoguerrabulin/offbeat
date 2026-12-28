import { ATTEMPT_SCHEMA_VERSION, ROUNDS_PER_GAME, ROUND_MS, SUBMIT_GRACE_MS } from './types'
import type { AttemptState, QuestionFile, RoundState, SubmitResult } from './types'
import { getAnswerIndex } from './matcher'
import { matchSubmission } from './spelling'

// Every function here is pure. The engine never reads a clock or a random
// source: `now` (epoch ms) and `rng` are supplied by the caller. Inputs are
// never mutated; when nothing changes the SAME object is returned, so callers
// (React state setters, persistence) can use reference equality to detect a change.
// `now` must be a finite number: every state-changing function throws a TypeError
// for NaN or +-Infinity (as createAttempt does) rather than record a timestamp
// that serializes to null and makes the saved attempt unloadable.

/** How the engine finds a question file for a round: a map by id, or a resolver such as `getQuestion`. */
export type QuestionLookup = ReadonlyMap<string, QuestionFile> | ((id: string) => QuestionFile)

export interface CreateAttemptOptions {
  /** Caller-chosen attempt id (e.g. a UUID). Must be non-empty. */
  id: string
  /** Epoch ms; recorded as createdAt. */
  now: number
  /** Returns a number in [0, 1), e.g. Math.random or a seeded generator. */
  rng: () => number
}

/**
 * Start a practice attempt: ROUNDS_PER_GAME distinct questions in an order
 * shuffled by Fisher-Yates (Durstenfeld, from the end) over the distinct
 * questions, then the first ROUNDS_PER_GAME are taken. Questions that share an
 * id count once (the first occurrence is kept). Throws if fewer than
 * ROUNDS_PER_GAME distinct questions are supplied.
 */
export function createAttempt(questions: readonly QuestionFile[], opts: CreateAttemptOptions): AttemptState {
  if (typeof opts.id !== 'string' || opts.id.length === 0) throw new TypeError('createAttempt: id must be a non-empty string')
  if (!Number.isFinite(opts.now)) throw new TypeError('createAttempt: now must be a finite number')

  const seen = new Set<string>()
  const distinct: QuestionFile[] = []
  for (const q of questions) {
    if (!seen.has(q.id)) {
      seen.add(q.id)
      distinct.push(q)
    }
  }
  if (distinct.length < ROUNDS_PER_GAME) {
    throw new Error(`createAttempt: need at least ${ROUNDS_PER_GAME} distinct questions, got ${distinct.length}`)
  }

  const rounds = shuffle(distinct, opts.rng)
    .slice(0, ROUNDS_PER_GAME)
    .map((q, index) => freshRound(index, q))

  return {
    schemaVersion: ATTEMPT_SCHEMA_VERSION,
    id: opts.id,
    mode: 'practice',
    createdAt: opts.now,
    rounds,
    currentRound: 0,
    status: 'in-progress',
    completedAt: null,
  }
}

/** The round the player is on. Throws on corrupt state (index out of range). */
export function currentRound(attempt: AttemptState): RoundState {
  const round = attempt.rounds[attempt.currentRound]
  if (round === undefined) {
    throw new RangeError(`currentRound ${attempt.currentRound} is out of range (rounds: ${attempt.rounds.length})`)
  }
  return round
}

/**
 * Start the timer of the current round when the question is first displayed.
 * Idempotent: an active or finalized round, or a complete attempt, is returned
 * unchanged, so a refresh or resume never moves an existing deadline.
 */
export function startRound(attempt: AttemptState, now: number): AttemptState {
  assertFiniteNow('startRound', now)
  if (attempt.status === 'complete') return attempt
  const round = currentRound(attempt)
  if (round.status !== 'pending') return attempt
  return replaceRound(attempt, { ...round, status: 'active', startedAt: now, deadline: now + ROUND_MS })
}

/** Open while the round is active and `now` is at most SUBMIT_GRACE_MS past the deadline. */
export function isSubmissionWindowOpen(round: RoundState, now: number): boolean {
  return round.status === 'active' && round.deadline !== null && now <= round.deadline + SUBMIT_GRACE_MS
}

/**
 * Grade `text` for the current round. Only 'recognized' and 'unrecognized'
 * finalize the round. 'ambiguous' and 'empty' leave it active for a retry.
 * A submission after the grace window expires the round ('late').
 */
export function submitAnswer(
  attempt: AttemptState,
  questions: QuestionLookup,
  text: string,
  now: number,
): { attempt: AttemptState; result: SubmitResult } {
  assertFiniteNow('submitAnswer', now)
  if (attempt.status === 'complete') return { attempt, result: { kind: 'already-finalized' } }
  const round = currentRound(attempt)
  if (round.status === 'finalized') return { attempt, result: { kind: 'already-finalized' } }
  if (round.status === 'pending') return { attempt, result: { kind: 'not-active' } }
  if (!isSubmissionWindowOpen(round, now)) return { attempt: expireRound(attempt, now), result: { kind: 'late' } }

  const raw = typeof text === 'string' ? text : ''
  const index = getAnswerIndex(resolveQuestion(questions, round.questionId))
  const result = matchSubmission(index, raw)
  switch (result.kind) {
    case 'empty':
    case 'ambiguous':
      return { attempt, result }
    case 'recognized':
      return {
        attempt: finalize(attempt, round, now, {
          outcome: 'recognized',
          answerId: result.answerId,
          displayName: result.displayName,
          tier: result.tier,
          points: result.points,
          submittedText: raw.trim(),
        }),
        result,
      }
    case 'unrecognized':
      return {
        attempt: finalize(attempt, round, now, {
          outcome: 'unrecognized',
          answerId: null,
          displayName: null,
          tier: null,
          points: 0,
          submittedText: raw.trim(),
        }),
        result,
      }
  }
}

/** Give up on the current round: finalized as 'skipped' with 0 points. Only an active round can be skipped. */
export function skipRound(attempt: AttemptState, now: number): AttemptState {
  assertFiniteNow('skipRound', now)
  if (attempt.status === 'complete') return attempt
  const round = currentRound(attempt)
  if (round.status !== 'active') return attempt
  return finalize(attempt, round, now, {
    outcome: 'skipped',
    answerId: null,
    displayName: null,
    tier: null,
    points: 0,
    submittedText: null,
  })
}

/**
 * Finalize the current round as 'timed-out' once the grace window has passed
 * (now >= deadline + SUBMIT_GRACE_MS). Before that, or when the round is not
 * active, the attempt is returned unchanged. Safe to call on every timer tick.
 */
export function expireRound(attempt: AttemptState, now: number): AttemptState {
  assertFiniteNow('expireRound', now)
  if (attempt.status === 'complete') return attempt
  const round = currentRound(attempt)
  if (round.status !== 'active') return attempt
  // Stated positively, exactly as specified (now >= deadline + SUBMIT_GRACE_MS), so only a clock
  // provably past the grace window can finalize the round. An active round always has a deadline;
  // a missing one is corrupt state and is treated as overdue so play can continue.
  const due = round.deadline === null || now >= round.deadline + SUBMIT_GRACE_MS
  if (!due) return attempt
  return finalize(attempt, round, now, {
    outcome: 'timed-out',
    answerId: null,
    displayName: null,
    tier: null,
    points: 0,
    submittedText: null,
  })
}

/**
 * Move past a finalized round. The next round stays 'pending' until
 * `startRound` is called when it is displayed. After the last round the
 * attempt becomes 'complete' with completedAt = now.
 */
export function advance(attempt: AttemptState, now: number): AttemptState {
  assertFiniteNow('advance', now)
  if (attempt.status === 'complete') return attempt
  const round = currentRound(attempt)
  if (round.status !== 'finalized') return attempt
  if (attempt.currentRound + 1 < attempt.rounds.length) return { ...attempt, currentRound: attempt.currentRound + 1 }
  return { ...attempt, status: 'complete', completedAt: now }
}

/**
 * Bring a loaded attempt up to date with the clock: expires the current round
 * if its grace window has passed. Never starts a pending round and never moves
 * a deadline. Returns the same object when nothing changed.
 */
export function reconcile(attempt: AttemptState, now: number): AttemptState {
  assertFiniteNow('reconcile', now)
  return expireRound(attempt, now)
}

/**
 * Milliseconds left on the round's clock, clamped to [0, ROUND_MS]. 0 for a
 * pending or finalized round, and 0 for a NaN clock (the submission window is
 * closed for it as well), so the result is always a number within [0, ROUND_MS].
 */
export function remainingMs(round: RoundState, now: number): number {
  if (round.status === 'finalized' || round.deadline === null) return 0
  if (Number.isNaN(now)) return 0
  return Math.min(ROUND_MS, Math.max(0, round.deadline - now))
}

export function totalPoints(attempt: AttemptState): number {
  return attempt.rounds.reduce((sum, round) => sum + round.points, 0)
}

// ---------------------------------------------------------------------------
// Internals
// ---------------------------------------------------------------------------

/**
 * Every state-changing entry point rejects a clock value it could not record
 * faithfully (NaN or +-Infinity), mirroring createAttempt. Such a value can only
 * come from a programming error, and recorded as startedAt, deadline,
 * finalizedAt or completedAt it would serialize as null and make parseAttempt
 * drop the whole saved attempt on the next load. Failing loudly is the safe choice.
 */
function assertFiniteNow(fn: string, now: number): void {
  if (!Number.isFinite(now)) throw new TypeError(`${fn}: now must be a finite number, got ${String(now)}`)
}

type Finalization = Pick<RoundState, 'outcome' | 'answerId' | 'displayName' | 'tier' | 'points' | 'submittedText'>

/** The single place a round becomes 'finalized'. Callers have already checked that it is 'active'. */
function finalize(attempt: AttemptState, round: RoundState, now: number, outcome: Finalization): AttemptState {
  return replaceRound(attempt, { ...round, ...outcome, status: 'finalized', finalizedAt: now })
}

function replaceRound(attempt: AttemptState, round: RoundState): AttemptState {
  const rounds = attempt.rounds.slice()
  rounds[attempt.currentRound] = round
  return { ...attempt, rounds }
}

function freshRound(index: number, question: QuestionFile): RoundState {
  return {
    index,
    questionId: question.id,
    questionVersion: question.version,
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
}

function resolveQuestion(questions: QuestionLookup, id: string): QuestionFile {
  const question: QuestionFile | undefined = typeof questions === 'function' ? questions(id) : questions.get(id)
  if (question === undefined) throw new Error(`Unknown question id: ${id}`)
  return question
}

/** Fisher-Yates (Durstenfeld) on a copy; the input is left untouched. */
function shuffle<T>(items: readonly T[], rng: () => number): T[] {
  const a = items.slice()
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomIndex(rng, i + 1)
    const tmp = a[i] as T
    a[i] = a[j] as T
    a[j] = tmp
  }
  return a
}

function randomIndex(rng: () => number, bound: number): number {
  const r = rng()
  if (typeof r !== 'number' || !(r >= 0 && r < 1)) {
    throw new RangeError(`rng must return a number in [0, 1), got ${String(r)}`)
  }
  return Math.floor(r * bound)
}
