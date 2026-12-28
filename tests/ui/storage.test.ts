// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { ROUND_MS, SUBMIT_GRACE_MS } from '../../src/engine/types'
import { createAttempt, currentRound, startRound } from '../../src/engine/game'
import { getQuestion } from '../../src/content'
import {
  NOTICE_QUESTIONS_UPDATED,
  NOTICE_SAVED_GAME_DISCARDED,
  STORAGE_KEY,
  clearAttempt,
  newAttemptId,
  readRaw,
  restoreSession,
  saveAttempt,
} from '../../src/ui/storage'
import { T0, attemptStartingWith, completedAttempt, readSaved, readSavedRaw, save, saveRaw } from './helpers'

describe('storage adapter', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })
  afterEach(() => {
    window.localStorage.clear()
  })

  it('uses the single documented key and round-trips an attempt', () => {
    const attempt = attemptStartingWith('chemical-elements')
    expect(saveAttempt(attempt)).toBe(true)
    expect(STORAGE_KEY).toBe('offbeat.attempt.v1')
    expect(window.localStorage.getItem('offbeat.attempt.v1')).not.toBeNull()
    expect(readRaw()).toBe(window.localStorage.getItem(STORAGE_KEY))
    expect(restoreSession(T0).attempt).toEqual(attempt)
    clearAttempt()
    expect(readRaw()).toBeNull()
  })

  it('keeps the draw and deadline of a game saved before the pool expanded', () => {
    const original = [
      'us-states', 'shakespeare-plays', 'chemical-elements', 'best-picture-winners',
      'african-countries', 'proteinogenic-amino-acids', 'us-presidents',
    ].map(getQuestion)
    const saved = startRound(createAttempt(original, { id: 'original', now: T0, rng: () => 0.5 }), T0)
    save(saved)
    expect(restoreSession(T0 + 5_000)).toEqual({ attempt: saved, notice: null })
  })

  it('returns nothing when nothing is saved', () => {
    expect(restoreSession(T0)).toEqual({ attempt: null, notice: null })
  })

  it('discards an unparseable value silently and clears it', () => {
    for (const junk of ['{"nope":1}', 'not json', '[]', '{"schemaVersion":1}']) {
      saveRaw(junk)
      expect(restoreSession(T0)).toEqual({ attempt: null, notice: null })
      expect(readSavedRaw()).toBeNull()
    }
  })

  it('discards an attempt that references a question id that no longer exists, with a notice', () => {
    const attempt = attemptStartingWith('us-states')
    const rounds = attempt.rounds.map((r, i) => (i === 3 ? { ...r, questionId: 'retired-question' } : r))
    save({ ...attempt, rounds })
    expect(restoreSession(T0)).toEqual({ attempt: null, notice: NOTICE_SAVED_GAME_DISCARDED })
    expect(readSavedRaw()).toBeNull()
  })

  it('keeps an attempt played against an older question version, with a notice', () => {
    const attempt = attemptStartingWith('us-states')
    const rounds = attempt.rounds.map((r, i) => (i === 0 ? { ...r, questionVersion: r.questionVersion + 1 } : r))
    save({ ...attempt, rounds })
    const restored = restoreSession(T0)
    expect(restored.notice).toBe(NOTICE_QUESTIONS_UPDATED)
    expect(restored.attempt).toEqual({ ...attempt, rounds })
  })

  it('reconciles an overdue round exactly once and writes the result back', () => {
    const active = startRound(attemptStartingWith('us-states'), T0)
    save(active)
    const stillOpen = restoreSession(T0 + ROUND_MS + SUBMIT_GRACE_MS - 1)
    expect(stillOpen.attempt).toEqual(active)
    expect(currentRound(stillOpen.attempt!).status).toBe('active')

    const closed = restoreSession(T0 + ROUND_MS + SUBMIT_GRACE_MS)
    expect(currentRound(closed.attempt!).outcome).toBe('timed-out')
    expect(currentRound(closed.attempt!).deadline).toBe(T0 + ROUND_MS)
    expect(readSaved()).toEqual(closed.attempt)
  })

  it('restores a completed attempt untouched', () => {
    const complete = completedAttempt()
    save(complete)
    expect(restoreSession(T0 + 10 * 24 * 3_600_000)).toEqual({ attempt: complete, notice: null })
  })

  it('creates distinct non-empty attempt ids', () => {
    const ids = new Set(Array.from({ length: 20 }, () => newAttemptId()))
    expect(ids.size).toBe(20)
    for (const id of ids) expect(id.length).toBeGreaterThan(8)
  })
})
