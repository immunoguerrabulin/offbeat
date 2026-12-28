// Pure types and constants shared by the engine, the content layer and the UI.
// This module must stay free of DOM, React and Node imports so the engine can
// later run unchanged on a server.

export const TIERS = ['familiar', 'less-obvious', 'uncommon', 'obscure', 'exceptional'] as const
export type Tier = (typeof TIERS)[number]

/** Fixed points per rarity tier. Scores are editorial estimates, not measured frequencies. */
export const TIER_POINTS: Readonly<Record<Tier, number>> = {
  familiar: 10,
  'less-obvious': 30,
  uncommon: 50,
  obscure: 75,
  exceptional: 100,
}

export const TIER_LABELS: Readonly<Record<Tier, string>> = {
  familiar: 'Familiar',
  'less-obvious': 'Less obvious',
  uncommon: 'Uncommon',
  obscure: 'Obscure',
  exceptional: 'Exceptional',
}

export function isTier(x: unknown): x is Tier {
  return typeof x === 'string' && (TIERS as readonly string[]).includes(x)
}

/** Rounds in one game. */
export const ROUNDS_PER_GAME = 7
/** Time allowed per round, measured from the moment the question is displayed. */
export const ROUND_MS = 25_000
/**
 * A submission that reaches the engine within this many milliseconds after the
 * deadline still counts (the display already shows 0:00). The round is finalized
 * as timed-out only once the grace window has also elapsed. This keeps a
 * last-instant tap from being lost to render latency while still bounding the round.
 */
export const SUBMIT_GRACE_MS = 750

// ---------------------------------------------------------------------------
// Content (question files). See docs/CONTENT.md for the authoring guide.
// ---------------------------------------------------------------------------

export interface NormalizationOptions {
  /** Drop a leading "the", "a" or "an" ("The Tempest" -> "tempest"). Default false. */
  stripLeadingArticles?: boolean
}

export interface AnswerEntry {
  /** Stable canonical id, kebab-case, unique within the question. Never reuse an id for a different answer. */
  id: string
  /** Shown to the player when the answer is recognized. Automatically accepted as an alias. */
  displayName: string
  /** Explicit alternative spellings, names and deliberately allowed abbreviations (raw text; normalized at load time). */
  aliases: string[]
  tier: Tier
  /** Must equal TIER_POINTS[tier]; stored explicitly so a published bank is self-describing. */
  points: number
  /** Optional editorial note (e.g. "Z = 13", "97th ceremony (2025)"). */
  note?: string
}

/** A term that could refer to more than one accepted answer. Submitting it asks the player to be more specific. */
export interface AmbiguousAlias {
  alias: string
  answerIds: string[]
  hint?: string
}

export interface ContentSource {
  title: string
  url?: string
  /** YYYY-MM-DD */
  accessed: string
  note?: string
}

export interface ReviewInfo {
  status: 'draft' | 'needs-review' | 'reviewed'
  /** True when the bank is believed to contain every valid answer within `scope`. */
  complete: boolean
  /** YYYY-MM-DD */
  reviewedOn?: string
  reviewedBy?: string
  notes?: string
}

export interface QuestionFile {
  /** Stable kebab-case id; must equal the file name without ".json". */
  id: string
  /** Bump whenever answers, aliases, tiers or points change. Attempts record the version they were played against. */
  version: number
  prompt: string
  /** One or two sentences defining exactly what counts as an accepted answer. */
  scope: string
  normalization?: NormalizationOptions
  /** Human-readable statement of which abbreviations are accepted and why. */
  abbreviationPolicy?: string
  /** Human-readable statement of how ambiguous terms are handled in this category. */
  ambiguityPolicy?: string
  /** For bounded sets: the validator asserts answers.length equals this. */
  expectedAnswerCount?: number
  sources: ContentSource[]
  review: ReviewInfo
  answers: AnswerEntry[]
  ambiguousAliases?: AmbiguousAlias[]
  /** Existing aliases that are misspellings, as distinct from legitimate alternate names. */
  typoAliases?: string[]
  /** Out-of-scope terms easily mistaken for answers, such as Iceland in the EU question. */
  typoExclusions?: string[]
  /** Free-form developer notes (scope decisions, known gaps). */
  notes?: string
}

// ---------------------------------------------------------------------------
// Matching
// ---------------------------------------------------------------------------

export type MatchResult =
  | { kind: 'recognized'; answerId: string; displayName: string; tier: Tier; points: number }
  | { kind: 'ambiguous'; candidates: Array<{ answerId: string; displayName: string }>; hint: string }
  | { kind: 'unrecognized' }
  | { kind: 'empty' }

// ---------------------------------------------------------------------------
// Game state
// ---------------------------------------------------------------------------

export type RoundStatus = 'pending' | 'active' | 'finalized'
export type RoundOutcome = 'recognized' | 'unrecognized' | 'skipped' | 'timed-out'

export interface RoundState {
  index: number
  questionId: string
  questionVersion: number
  status: RoundStatus
  /** Epoch ms when the question was first displayed (timer start). */
  startedAt: number | null
  /** Absolute epoch ms. Remaining time is always derived from this, never from a running counter. */
  deadline: number | null
  submittedText: string | null
  outcome: RoundOutcome | null
  answerId: string | null
  displayName: string | null
  tier: Tier | null
  /** 0 unless outcome === 'recognized'. */
  points: number
  finalizedAt: number | null
}

export const ATTEMPT_SCHEMA_VERSION = 1

export interface AttemptState {
  schemaVersion: typeof ATTEMPT_SCHEMA_VERSION
  id: string
  mode: 'practice'
  createdAt: number
  /** Exactly ROUNDS_PER_GAME entries, in play order. */
  rounds: RoundState[]
  /** Index into rounds. */
  currentRound: number
  status: 'in-progress' | 'complete'
  completedAt: number | null
}

/** Result of asking the engine to submit an answer. Only 'recognized' and 'unrecognized' finalize the round. */
export type SubmitResult =
  | MatchResult
  | { kind: 'late' }
  | { kind: 'already-finalized' }
  | { kind: 'not-active' }
