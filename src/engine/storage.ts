import { ATTEMPT_SCHEMA_VERSION, ROUNDS_PER_GAME, isTier } from './types'
import type { AttemptState, RoundOutcome, RoundState, RoundStatus } from './types'

// Pure (de)serialization. The UI owns localStorage (or any other store); the
// engine only turns an attempt into a string and a string (or already-parsed
// value) back into a verified attempt. parseAttempt never throws: anything that
// is not exactly an attempt this engine could have produced yields null, and
// the returned object is freshly built, so it carries no foreign keys or prototype.

export function serializeAttempt(attempt: AttemptState): string {
  return JSON.stringify(attempt)
}

/** Accepts a JSON string or an already-parsed value. Returns null for anything that is not a valid attempt. */
export function parseAttempt(raw: unknown): AttemptState | null {
  try {
    const value: unknown = typeof raw === 'string' ? JSON.parse(raw) : raw
    return readAttempt(value)
  } catch {
    return null
  }
}

// ---------------------------------------------------------------------------
// Internals
// ---------------------------------------------------------------------------

const ATTEMPT_KEYS = ['schemaVersion', 'id', 'mode', 'createdAt', 'rounds', 'currentRound', 'status', 'completedAt']
const ROUND_KEYS = [
  'index',
  'questionId',
  'questionVersion',
  'status',
  'startedAt',
  'deadline',
  'submittedText',
  'outcome',
  'answerId',
  'displayName',
  'tier',
  'points',
  'finalizedAt',
]
const ROUND_STATUSES: readonly string[] = ['pending', 'active', 'finalized'] satisfies RoundStatus[]
const OUTCOMES: readonly string[] = ['recognized', 'unrecognized', 'skipped', 'timed-out'] satisfies RoundOutcome[]

function isRecord(x: unknown): x is Record<string, unknown> {
  return typeof x === 'object' && x !== null && !Array.isArray(x)
}
/** Exactly these own keys, no more, no fewer (this also rejects __proto__, constructor and other foreign keys). */
function hasExactKeys(x: Record<string, unknown>, keys: readonly string[]): boolean {
  const own = Object.keys(x)
  return own.length === keys.length && keys.every((k) => Object.prototype.hasOwnProperty.call(x, k))
}
function isFiniteNumber(x: unknown): x is number {
  return typeof x === 'number' && Number.isFinite(x)
}
function isNullOrFiniteNumber(x: unknown): x is number | null {
  return x === null || isFiniteNumber(x)
}
function isNonEmptyString(x: unknown): x is string {
  return typeof x === 'string' && x.length > 0
}
function isNullOrNonEmptyString(x: unknown): x is string | null {
  return x === null || isNonEmptyString(x)
}

function readRound(x: unknown, position: number): RoundState | null {
  if (!isRecord(x) || !hasExactKeys(x, ROUND_KEYS)) return null
  const { index, questionId, questionVersion, status, startedAt, deadline, submittedText } = x
  const { outcome, answerId, displayName, tier, points, finalizedAt } = x

  if (index !== position) return null
  if (!isNonEmptyString(questionId)) return null
  if (!isFiniteNumber(questionVersion) || !Number.isInteger(questionVersion) || questionVersion < 1) return null
  if (typeof status !== 'string' || !ROUND_STATUSES.includes(status)) return null
  if (!isNullOrFiniteNumber(startedAt) || !isNullOrFiniteNumber(deadline) || !isNullOrFiniteNumber(finalizedAt)) return null
  if (submittedText !== null && typeof submittedText !== 'string') return null
  if (outcome !== null && (typeof outcome !== 'string' || !OUTCOMES.includes(outcome))) return null
  if (!isNullOrNonEmptyString(answerId) || !isNullOrNonEmptyString(displayName)) return null
  if (tier !== null && !isTier(tier)) return null
  if (!isFiniteNumber(points) || points < 0) return null

  // Shape invariants the engine guarantees for each status.
  const noResult = answerId === null && displayName === null && tier === null && points === 0
  if (status === 'pending') {
    if (startedAt !== null || deadline !== null) return null
    if (finalizedAt !== null || outcome !== null || submittedText !== null || !noResult) return null
  } else if (status === 'active') {
    if (startedAt === null || deadline === null) return null
    if (finalizedAt !== null || outcome !== null || submittedText !== null || !noResult) return null
  } else {
    if (startedAt === null || deadline === null || finalizedAt === null || outcome === null) return null
    if (outcome === 'recognized') {
      if (answerId === null || displayName === null || tier === null || typeof submittedText !== 'string') return null
    } else if (outcome === 'unrecognized') {
      if (!noResult || typeof submittedText !== 'string') return null
    } else if (!noResult || submittedText !== null) {
      return null
    }
  }

  return {
    index: position,
    questionId,
    questionVersion,
    status: status as RoundStatus,
    startedAt,
    deadline,
    submittedText,
    outcome: outcome as RoundOutcome | null,
    answerId,
    displayName,
    tier,
    points,
    finalizedAt,
  }
}

function readAttempt(x: unknown): AttemptState | null {
  if (!isRecord(x) || !hasExactKeys(x, ATTEMPT_KEYS)) return null
  const { schemaVersion, id, mode, createdAt, rounds, currentRound, status, completedAt } = x

  if (schemaVersion !== ATTEMPT_SCHEMA_VERSION) return null
  if (!isNonEmptyString(id)) return null
  if (mode !== 'practice') return null
  if (!isFiniteNumber(createdAt)) return null
  if (!Array.isArray(rounds) || rounds.length !== ROUNDS_PER_GAME) return null
  if (!isFiniteNumber(currentRound) || !Number.isInteger(currentRound)) return null
  if (currentRound < 0 || currentRound >= ROUNDS_PER_GAME) return null
  if (status !== 'in-progress' && status !== 'complete') return null
  if (!isNullOrFiniteNumber(completedAt)) return null

  const parsedRounds: RoundState[] = []
  const questionIds = new Set<string>()
  for (let i = 0; i < rounds.length; i++) {
    const round = readRound(rounds[i], i)
    if (round === null || questionIds.has(round.questionId)) return null
    questionIds.add(round.questionId)
    parsedRounds.push(round)
  }

  // Cross-round invariants: everything before the current round is finalized, everything after is pending.
  for (const round of parsedRounds) {
    if (round.index < currentRound && round.status !== 'finalized') return null
    if (round.index > currentRound && round.status !== 'pending') return null
  }
  const current = parsedRounds[currentRound]
  if (current === undefined) return null
  if (status === 'complete') {
    if (completedAt === null || currentRound !== ROUNDS_PER_GAME - 1 || current.status !== 'finalized') return null
  } else if (completedAt !== null) {
    return null
  }

  return {
    schemaVersion: ATTEMPT_SCHEMA_VERSION,
    id,
    mode: 'practice',
    createdAt,
    rounds: parsedRounds,
    currentRound,
    status,
    completedAt,
  }
}
