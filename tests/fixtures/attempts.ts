// Scripted play-throughs built only from public engine calls. Every state
// handed to the engine is deep-frozen first, so a mutating implementation
// would throw inside these helpers.
import { advance, createAttempt, expireRound, skipRound, startRound, submitAnswer } from '../../src/engine/game'
import { ROUND_MS, SUBMIT_GRACE_MS } from '../../src/engine/types'
import type { AttemptState, QuestionFile, Tier } from '../../src/engine/types'
import { BANK_BY_ID, FILLERS, QUESTION_BANK, T0, answerOfTier, deepFreeze, seededRng } from './questions'

export type RoundScript =
  | { kind: 'tier'; tier: Tier }
  | { kind: 'text'; text: string }
  | { kind: 'skip' }
  | { kind: 'expire' }

/** Rounds in a scripted game start this far apart. */
export const ROUND_SPACING_MS = 60_000
/** Offset from a round's start at which a scripted answer or skip lands. */
export const ACTION_OFFSET_MS = 1_000

export function freshAttempt(seed = 1, id = 'attempt-test'): AttemptState {
  return deepFreeze(createAttempt(QUESTION_BANK, { id, now: T0, rng: seededRng(seed) }))
}

/** An attempt whose first round is `question` (identity shuffle), followed by fillers. */
export function attemptStartingWith(question: QuestionFile, id = 'attempt-first'): AttemptState {
  const bank = [question, ...FILLERS.filter((f) => f.id !== question.id)]
  return deepFreeze(createAttempt(bank, { id, now: T0, rng: () => 0.999_999 }))
}

/** Epoch ms at which scripted round `index` starts. */
export function roundStart(index: number): number {
  return T0 + index * ROUND_SPACING_MS
}

/**
 * Play the current round and the following ones per `script`, one entry per
 * round, then advance. Round i starts at roundStart(i); answers and skips land
 * ACTION_OFFSET_MS later; expiries land exactly at deadline + SUBMIT_GRACE_MS.
 */
export function playRounds(
  attempt: AttemptState,
  script: readonly RoundScript[],
  bank: ReadonlyMap<string, QuestionFile> = BANK_BY_ID,
): AttemptState {
  let a = deepFreeze(attempt)
  for (const step of script) {
    const t = roundStart(a.currentRound)
    a = deepFreeze(startRound(a, t))
    const round = a.rounds[a.currentRound]
    if (round === undefined) throw new Error('fixture: no current round')
    switch (step.kind) {
      case 'tier': {
        const q = bank.get(round.questionId)
        if (q === undefined) throw new Error(`fixture: unknown question ${round.questionId}`)
        a = deepFreeze(submitAnswer(a, bank, answerOfTier(q, step.tier).displayName, t + ACTION_OFFSET_MS).attempt)
        break
      }
      case 'text':
        a = deepFreeze(submitAnswer(a, bank, step.text, t + ACTION_OFFSET_MS).attempt)
        break
      case 'skip':
        a = deepFreeze(skipRound(a, t + ACTION_OFFSET_MS))
        break
      case 'expire':
        a = deepFreeze(expireRound(a, t + ROUND_MS + SUBMIT_GRACE_MS))
        break
    }
    a = deepFreeze(advance(a, t + ROUND_MS + SUBMIT_GRACE_MS + ACTION_OFFSET_MS))
  }
  return a
}

/** A full game touching every outcome and several tiers. */
export const FULL_GAME_SCRIPT: readonly RoundScript[] = [
  { kind: 'tier', tier: 'familiar' },
  { kind: 'tier', tier: 'exceptional' },
  { kind: 'skip' },
  { kind: 'tier', tier: 'uncommon' },
  { kind: 'text', text: 'definitely not in any bank' },
  { kind: 'expire' },
  { kind: 'tier', tier: 'obscure' },
]

export function completedAttempt(seed = 1): AttemptState {
  return playRounds(freshAttempt(seed), FULL_GAME_SCRIPT)
}
