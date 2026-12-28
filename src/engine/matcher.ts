import type { AmbiguousAlias, AnswerEntry, MatchResult, NormalizationOptions, QuestionFile } from './types'
import { normalizeAnswer } from './normalize'

// Builds the lookup structures a question needs to grade one submission in
// O(1), and performs the lookup. Pure: no clock, no storage, no DOM.
// Content is validated before it ships (src/content/validate.ts); the checks
// here are defensive and throw, because an inconsistent bank is a programming
// error, not a player error.

export interface AnswerIndex {
  questionId: string
  version: number
  /** Normalized key -> answerId. Covers the displayName and every alias of every answer. */
  lookup: ReadonlyMap<string, string>
  /** Normalized key -> ambiguous entry. Keys are disjoint from `lookup`. */
  ambiguous: ReadonlyMap<string, AmbiguousAlias>
  /** Normalized spelling annotations. Neither set is a source of new correct answers. */
  typoAliases: ReadonlySet<string>
  typoExclusions: ReadonlySet<string>
  answersById: ReadonlyMap<string, AnswerEntry>
  /** The options every key above was normalized with; player input must use the same ones. */
  normalization: NormalizationOptions
}

/** Build a fresh index for a question. Prefer `getAnswerIndex` in hot paths: it caches per question object. */
export function buildAnswerIndex(question: QuestionFile): AnswerIndex {
  const normalization: NormalizationOptions = {
    stripLeadingArticles: question.normalization?.stripLeadingArticles === true,
  }
  const where = `question "${question.id}"`
  const lookup = new Map<string, string>()
  const owners = new Map<string, { answerId: string; raw: string }>()
  const answersById = new Map<string, AnswerEntry>()

  for (const answer of question.answers) {
    if (answersById.has(answer.id)) throw new Error(`${where}: duplicate answer id "${answer.id}"`)
    answersById.set(answer.id, answer)
    for (const raw of [answer.displayName, ...answer.aliases]) {
      const key = normalizeAnswer(raw, normalization)
      if (key === '') {
        throw new Error(`${where}: ${JSON.stringify(raw)} (${answer.id}) normalizes to an empty string`)
      }
      const owner = owners.get(key)
      if (owner === undefined) {
        owners.set(key, { answerId: answer.id, raw })
        lookup.set(key, answer.id)
      } else if (owner.answerId !== answer.id) {
        throw new Error(
          `${where}: alias collision: ${JSON.stringify(raw)} (${answer.id}) and ${JSON.stringify(owner.raw)} (${owner.answerId}) both normalize to "${key}"`,
        )
      }
      // Same answer listed twice under equivalent spellings: harmless, keep the first.
    }
  }

  const ambiguous = new Map<string, AmbiguousAlias>()
  for (const entry of question.ambiguousAliases ?? []) {
    const key = normalizeAnswer(entry.alias, normalization)
    if (key === '') throw new Error(`${where}: ambiguous alias ${JSON.stringify(entry.alias)} normalizes to an empty string`)
    const owner = owners.get(key)
    if (owner !== undefined) {
      throw new Error(
        `${where}: ambiguous alias ${JSON.stringify(entry.alias)} is also ${JSON.stringify(owner.raw)} of answer "${owner.answerId}"`,
      )
    }
    if (ambiguous.has(key)) throw new Error(`${where}: ambiguous alias ${JSON.stringify(entry.alias)} is listed twice`)
    for (const id of entry.answerIds) {
      if (!answersById.has(id)) {
        throw new Error(`${where}: ambiguous alias ${JSON.stringify(entry.alias)} references unknown answer id "${id}"`)
      }
    }
    ambiguous.set(key, entry)
  }

  const keys = (items: string[] = []) => new Set(items.map((s) => normalizeAnswer(s, normalization)))
  return {
    questionId: question.id, version: question.version, lookup, ambiguous, answersById, normalization,
    typoAliases: keys(question.typoAliases),
    typoExclusions: keys(question.typoExclusions),
  }
}

const indexCache = new WeakMap<QuestionFile, AnswerIndex>()

/**
 * Cached `buildAnswerIndex`, keyed by the question object's identity. Question
 * files are immutable at runtime, so one index per object is always current.
 */
export function getAnswerIndex(question: QuestionFile): AnswerIndex {
  let index = indexCache.get(question)
  if (index === undefined) {
    index = buildAnswerIndex(question)
    indexCache.set(question, index)
  }
  return index
}

/** Exact lookup for answer names, aliases and ambiguous terms. See matchSubmission for grading. */
export function matchAnswer(index: AnswerIndex, input: string): MatchResult {
  const key = normalizeAnswer(typeof input === 'string' ? input : '', index.normalization)
  if (key === '') return { kind: 'empty' }

  const entry = index.ambiguous.get(key)
  if (entry !== undefined) {
    const candidates = entry.answerIds.map((answerId) => ({
      answerId,
      displayName: index.answersById.get(answerId)?.displayName ?? answerId,
    }))
    const hint =
      entry.hint !== undefined && entry.hint.trim() !== ''
        ? entry.hint
        : `Could be ${listNames(candidates.map((c) => c.displayName))}. Be more specific.`
    return { kind: 'ambiguous', candidates, hint }
  }

  const answerId = index.lookup.get(key)
  if (answerId !== undefined) {
    const answer = index.answersById.get(answerId)
    if (answer !== undefined) {
      return {
        kind: 'recognized',
        answerId: answer.id,
        displayName: answer.displayName,
        tier: answer.tier,
        points: answer.points,
      }
    }
  }
  return { kind: 'unrecognized' }
}

/** "X", "X or Y", "X, Y or Z". */
function listNames(names: readonly string[]): string {
  if (names.length === 0) return ''
  if (names.length === 1) return names[0] ?? ''
  const last = names[names.length - 1] ?? ''
  return `${names.slice(0, -1).join(', ')} or ${last}`
}
