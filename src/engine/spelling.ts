import { getAnswerIndex, matchAnswer, type AnswerIndex } from './matcher'
import { normalizeAnswer } from './normalize'
import type { MatchResult, QuestionFile, RoundState } from './types'

// Try only the edits still affordable at the first mismatch. With a budget of at most
// two, this visits at most 1 + 4 + 16 branches, even for a long title.
function edits(a: string, b: string, budget: number): number {
  if (a === b) return 0
  if (!budget || Math.abs(a.length - b.length) > budget) return Infinity
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  if (i === a.length || i === b.length) return Math.abs(a.length - b.length)

  const next = budget - 1
  const swap = a[i] === b[i + 1] && a[i + 1] === b[i]
  return 1 + Math.min(
    edits(a.slice(i + 1), b.slice(i + 1), next),
    edits(a.slice(i), b.slice(i + 1), next),
    edits(a.slice(i + 1), b.slice(i), next),
    swap ? edits(a.slice(i + 2), b.slice(i + 2), next) : Infinity,
  )
}

// Never infer an edition, a sequel, a Roman numeral or a person's initials.
const PROTECTED = /\d|^(?:[ivxlcdm]+|one|two|three|four|five|six|seven|eight|nine|ten|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth)$/

function distance(typed: string[], target: string, budget: number): number {
  const words = target.split(' ')
  if (typed.length !== words.length) return Infinity
  let total = 0
  for (let i = 0; i < words.length; i++) {
    const a = typed[i]!
    const b = words[i]!
    if (a === b) continue
    if (PROTECTED.test(a) || PROTECTED.test(b) || Math.min(a.length, b.length) < 3) return Infinity
    // Allow two mistakes within a word only when the word itself is long.
    const limit = Math.min(budget - total, b.length >= 10 ? 2 : 1)
    const cost = edits(a, b, limit)
    if (cost > limit) return Infinity
    total += cost
  }
  return total
}

/** Preserve exact spellings and clarification hints. Correct only a unique nearest answer. */
export function matchSubmission(index: AnswerIndex, input: string): MatchResult {
  const exact = matchAnswer(index, input)
  if (exact.kind !== 'unrecognized') return exact

  const key = normalizeAnswer(input, index.normalization)
  if (key.length < 4 || key.length > 120 || index.typoExclusions.has(key)) return exact
  const typed = key.split(' ')
  let best = Infinity
  let winner: string | undefined
  for (const [candidate, id] of index.lookup) {
    // Don't stack another mistake on top of an already misspelled alias.
    if (index.typoAliases.has(candidate) || Math.abs(candidate.length - key.length) > 2) continue
    const letters = candidate.replace(/[^a-z]/g, '').length
    const cost = distance(typed, candidate, letters >= 10 ? 2 : 1)
    if (!Number.isFinite(cost)) continue
    // Short answers can veto a guess, but cannot win one. "Enon" is one
    // letter away from both Neon and Xenon, even though only Xenon has five.
    if (letters < 5) return exact
    if (cost < best) {
      best = cost
      winner = id
    } else if (cost === best && winner !== id) {
      winner = undefined
    }
  }
  if (winner === undefined) return exact
  for (const ambiguous of index.ambiguous.keys()) {
    if (distance(typed, ambiguous, best) <= best) return exact
  }
  // The ordinary matcher remains the single source of the canonical label, tier and points.
  return matchAnswer(index, index.answersById.get(winner)!.displayName)
}

/** A scored round already stores both spellings. Never regrade old scores or change the save format. */
export function isTypoCorrection(round: RoundState, question: QuestionFile): boolean {
  if (round.outcome !== 'recognized' || !round.submittedText || round.questionId !== question.id) return false
  const index = getAnswerIndex(question)
  const key = normalizeAnswer(round.submittedText, index.normalization)
  if (index.typoAliases.has(key)) return index.lookup.get(key) === round.answerId
  return round.questionVersion === question.version && !index.lookup.has(key) && !index.ambiguous.has(key)
}
