// Browser adapter around the engine's (de)serialization: one localStorage key,
// strict parsing, content checks and reconciliation with the clock. Nothing in
// here decides a game rule; it only moves bytes and reports what it found.
import { parseAttempt, reconcile, serializeAttempt } from '../engine'
import type { AttemptState, QuestionFile } from '../engine'
import { LESSON, QUESTIONS_BY_ID } from '../content'

const lessonSuffix = LESSON ? `.class.${LESSON.id}` : ''
export const STORAGE_KEY = `offbeat.attempt.v1${lessonSuffix}`

export const NOTICE_QUESTIONS_UPDATED = 'Questions were updated since you started; your saved results were kept.'
export const NOTICE_SAVED_GAME_DISCARDED =
  'Your saved game used a question that is no longer available, so it was cleared.'
export const NOTICE_NOT_SAVING = 'This browser is not saving your progress; reloading will lose this game.'

function storageArea(): Storage | null {
  if (LESSON?.preview) return null
  try {
    return typeof window !== 'undefined' ? window.localStorage : null
  } catch {
    // Access to localStorage can throw (privacy modes, blocked storage).
    return null
  }
}

/** The raw saved string, or null when nothing is saved or storage is unavailable. */
export function readRaw(): string | null {
  const area = storageArea()
  if (area === null) return null
  try {
    return area.getItem(STORAGE_KEY)
  } catch {
    return null
  }
}

/** Persist the attempt. Returns false when storage is unavailable or full; play continues in memory. */
export function saveAttempt(attempt: AttemptState): boolean {
  // A sandboxed teacher preview is intentionally temporary.
  if (LESSON?.preview) return true
  const area = storageArea()
  if (area === null) return false
  try {
    area.setItem(STORAGE_KEY, serializeAttempt(attempt))
    return true
  } catch {
    return false
  }
}

export function clearAttempt(): void {
  const area = storageArea()
  if (area === null) return
  try {
    area.removeItem(STORAGE_KEY)
  } catch {
    // Nothing sensible to do; the next save will overwrite anyway.
  }
}

/** The summary's session guard (4.4): the id of the attempt whose reveal has played in this tab. */
export const REVEALED_KEY = `offbeat.revealed.v1${lessonSuffix}`

function sessionArea(): Storage | null {
  if (LESSON?.preview) return null
  try {
    return typeof window !== 'undefined' ? window.sessionStorage : null
  } catch {
    return null
  }
}

/** The attempt id whose summary reveal already played in this tab, or null (also when storage is unavailable). */
export function readRevealed(): string | null {
  const area = sessionArea()
  if (area === null) return null
  try {
    return area.getItem(REVEALED_KEY)
  } catch {
    return null
  }
}

/** Remember that this attempt's reveal has played, so a reload shows the finished summary. */
export function writeRevealed(attemptId: string): void {
  const area = sessionArea()
  if (area === null) return
  try {
    area.setItem(REVEALED_KEY, attemptId)
  } catch {
    // Without session storage a reload replays the reveal; nothing else depends on it.
  }
}

/** Explicit home navigation belongs to this tab, independently of the shared attempt. */
export const AT_HOME_KEY = `offbeat.at-home.v1${lessonSuffix}`

export function readAtHome(): boolean {
  const area = sessionArea()
  if (area === null) return false
  try {
    return area.getItem(AT_HOME_KEY) === '1'
  } catch {
    return false
  }
}

export function writeAtHome(atHome: boolean): void {
  const area = sessionArea()
  if (area === null) return
  try {
    if (atHome) area.setItem(AT_HOME_KEY, '1')
    else area.removeItem(AT_HOME_KEY)
  } catch {
    // Navigation still works in memory when session storage is unavailable.
  }
}

/** A fresh attempt id: crypto.randomUUID when available, otherwise a random string. */
export function newAttemptId(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  } catch {
    // Fall through to the fallback below.
  }
  return `a-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

/**
 * What another tab has saved, for a page that is already running. It only reads: a tab still open
 * on an older version must never clear or rewrite a save it does not understand. A round that is
 * still pending is skipped too, because the tab that shows it starts it and saves again at once.
 */
export function readSavedElsewhere(questions: ReadonlyMap<string, QuestionFile> = QUESTIONS_BY_ID): AttemptState | null {
  const raw = readRaw()
  const saved = raw === null ? null : parseAttempt(raw)
  if (saved === null || saved.rounds.some((round) => !questions.has(round.questionId))) return null
  if (saved.status === 'in-progress' && saved.rounds[saved.currentRound]?.status === 'pending') return null
  return saved
}

/** Whether `other` is a newer game than `mine`, or the same game further on. */
export function isAhead(other: AttemptState, mine: AttemptState | null): boolean {
  if (mine === null) return true
  if (other.id !== mine.id) return other.createdAt > mine.createdAt
  const progress = (a: AttemptState): number =>
    a.status === 'complete' ? Infinity : a.currentRound * 3 + ['pending', 'active', 'finalized'].indexOf(a.rounds[a.currentRound]?.status ?? 'pending')
  return progress(other) > progress(mine)
}

export interface RestoredSession {
  /** The saved attempt, reconciled with `now`, or null when there was nothing usable. */
  attempt: AttemptState | null
  /** A one-line message for the player, or null. */
  notice: string | null
}

/**
 * Load whatever is saved and bring it up to date:
 * - unparseable or foreign values are discarded silently;
 * - an attempt that references a question id that no longer exists is discarded with a notice;
 * - an attempt played against an older question version is kept, with a notice;
 * - an overdue round is finalized by the engine (`reconcile`), exactly once, and saved back.
 */
export function restoreSession(now: number, questions: ReadonlyMap<string, QuestionFile> = QUESTIONS_BY_ID): RestoredSession {
  const raw = readRaw()
  if (raw === null) return { attempt: null, notice: null }

  const parsed = parseAttempt(raw)
  if (parsed === null) {
    clearAttempt()
    return { attempt: null, notice: null }
  }

  let versionChanged = false
  for (const round of parsed.rounds) {
    const question = questions.get(round.questionId)
    if (question === undefined) {
      clearAttempt()
      return { attempt: null, notice: NOTICE_SAVED_GAME_DISCARDED }
    }
    if (question.version !== round.questionVersion) versionChanged = true
  }

  const attempt = reconcile(parsed, now)
  if (attempt !== parsed) saveAttempt(attempt)
  return { attempt, notice: versionChanged ? NOTICE_QUESTIONS_UPDATED : null }
}
