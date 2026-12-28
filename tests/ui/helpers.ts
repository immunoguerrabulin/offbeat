// Fixtures for the interface tests, built only from public engine calls against
// the real content. The engine modules are imported directly (not through the
// index) so that spies installed on the index by a test do not count fixture work.
import { advance, createAttempt, skipRound, startRound, submitAnswer } from '../../src/engine/game'
import { parseAttempt, serializeAttempt } from '../../src/engine/storage'
import type { AnswerEntry, AttemptState, Tier } from '../../src/engine/types'
import { QUESTIONS, QUESTIONS_BY_ID, getQuestion } from '../../src/content'
import { STORAGE_KEY } from '../../src/ui/storage'

/** A fixed "now": 2026-12-10T12:00:00.000Z. */
export const T0 = 1_796_904_000_000

/** An rng that leaves the question order unchanged (Fisher-Yates with r just under 1). */
export const identityRng = () => 0.999_999

/** A fresh attempt whose first round is `questionId`, followed by the other questions in file order. */
export function attemptStartingWith(questionId: string, id = 'test-attempt'): AttemptState {
  const first = getQuestion(questionId)
  const bank = [first, ...QUESTIONS.filter((q) => q.id !== questionId)]
  return createAttempt(bank, { id, now: T0, rng: identityRng })
}

/** The first answer of a tier in a question. Every shipped bank has every tier. */
export function answerOfTier(questionId: string, tier: Tier): AnswerEntry {
  const answer = getQuestion(questionId).answers.find((a) => a.tier === tier)
  if (answer === undefined) throw new Error(`${questionId} has no ${tier} answer`)
  return answer
}

/** A full game played through the engine: a mix of tiers, one skip, one unknown answer. */
export function completedAttempt(id = 'test-complete'): AttemptState {
  let attempt = createAttempt(QUESTIONS, { id, now: T0, rng: identityRng })
  const tiers: Tier[] = ['familiar', 'exceptional', 'uncommon', 'obscure', 'less-obvious']
  for (let i = 0; i < attempt.rounds.length; i++) {
    const t = T0 + i * 60_000
    attempt = startRound(attempt, t)
    const round = attempt.rounds[i]
    if (round === undefined) throw new Error('fixture: missing round')
    if (i === 2) {
      attempt = skipRound(attempt, t + 1_000)
    } else if (i === 4) {
      attempt = submitAnswer(attempt, QUESTIONS_BY_ID, 'zzzz not a thing', t + 1_000).attempt
    } else {
      const tier = tiers[i % tiers.length] ?? 'familiar'
      attempt = submitAnswer(attempt, QUESTIONS_BY_ID, answerOfTier(round.questionId, tier).displayName, t + 1_000).attempt
    }
    attempt = advance(attempt, t + 2_000)
  }
  if (attempt.status !== 'complete') throw new Error('fixture: attempt did not complete')
  return attempt
}

export function saveRaw(value: string): void {
  window.localStorage.setItem(STORAGE_KEY, value)
}

export function save(attempt: AttemptState): void {
  saveRaw(serializeAttempt(attempt))
}

export function readSavedRaw(): string | null {
  return window.localStorage.getItem(STORAGE_KEY)
}

export function readSaved(): AttemptState | null {
  const raw = readSavedRaw()
  return raw === null ? null : parseAttempt(raw)
}
