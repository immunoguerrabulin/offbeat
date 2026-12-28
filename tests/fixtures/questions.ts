// Small synthetic question banks for engine tests. They follow every rule in
// docs/CONTENT.md (matcher.test.ts runs them through the content validator) but
// deliberately do NOT import src/content/questions, which is written separately.
import { TIER_POINTS } from '../../src/engine/types'
import type { AnswerEntry, QuestionFile, Tier } from '../../src/engine/types'

/** A fixed "now" for deterministic tests: 2026-12-10T12:00:00.000Z. */
export const T0 = 1_796_904_000_000

export function answer(id: string, displayName: string, tier: Tier, aliases: string[] = [], note?: string): AnswerEntry {
  const entry: AnswerEntry = { id, displayName, aliases, tier, points: TIER_POINTS[tier] }
  if (note !== undefined) entry.note = note
  return entry
}

/** A complete, reviewed question file with sensible defaults; override anything. */
export function makeQuestion(spec: Pick<QuestionFile, 'id' | 'answers'> & Partial<QuestionFile>): QuestionFile {
  const base: QuestionFile = {
    id: spec.id,
    version: 1,
    prompt: `Name a ${spec.id}.`,
    scope: `Synthetic fixture "${spec.id}" for engine tests.`,
    expectedAnswerCount: spec.answers.length,
    sources: [{ title: 'Synthetic fixture', accessed: '2026-12-10' }],
    review: { status: 'reviewed', complete: true, reviewedOn: '2026-12-10', reviewedBy: 'engine tests' },
    answers: spec.answers,
  }
  return { ...base, ...spec }
}

export const PLANETS: QuestionFile = makeQuestion({
  id: 'planets',
  version: 3,
  prompt: 'Name a planet or dwarf planet of the Solar System.',
  scope: 'The eight planets and the five IAU-recognized dwarf planets (synthetic subset).',
  answers: [
    answer('earth', 'Earth', 'familiar', ['Terra']),
    answer('mars', 'Mars', 'familiar'),
    answer('jupiter', 'Jupiter', 'less-obvious'),
    answer('saturn', 'Saturn', 'less-obvious'),
    answer('neptune', 'Neptune', 'uncommon'),
    answer('uranus', 'Uranus', 'uncommon'),
    answer('pluto', 'Pluto', 'obscure', ['134340 Pluto'], 'Reclassified 2006'),
    answer('ceres', 'Ceres', 'obscure'),
    answer('eris', 'Eris', 'exceptional'),
    answer('makemake', 'Makemake', 'exceptional'),
  ],
})

export const PRESIDENTS: QuestionFile = makeQuestion({
  id: 'presidents',
  version: 2,
  prompt: 'Name a US president.',
  scope: 'Synthetic subset of US presidents used to exercise ambiguity handling.',
  ambiguityPolicy: 'Bare surnames shared by two presidents are ambiguous.',
  answers: [
    answer('george-washington', 'George Washington', 'familiar', ['Washington']),
    answer('abraham-lincoln', 'Abraham Lincoln', 'familiar', ['Lincoln', 'Abe Lincoln']),
    answer('george-w-bush', 'George W. Bush', 'familiar', ['Bush Jr', 'Bush 43', 'Dubya']),
    answer('george-h-w-bush', 'George H. W. Bush', 'less-obvious', ['Bush Sr', 'Bush 41', 'George HW Bush']),
    answer('lyndon-b-johnson', 'Lyndon B. Johnson', 'less-obvious', ['LBJ', 'Lyndon Johnson']),
    answer('james-k-polk', 'James K. Polk', 'uncommon', ['Polk', 'James Polk']),
    answer('andrew-johnson', 'Andrew Johnson', 'obscure'),
    answer('millard-fillmore', 'Millard Fillmore', 'exceptional', ['Fillmore']),
    answer('franklin-pierce', 'Franklin Pierce', 'exceptional', ['Pierce']),
  ],
  ambiguousAliases: [
    { alias: 'Bush', answerIds: ['george-h-w-bush', 'george-w-bush'], hint: 'Which Bush? Add a first name.' },
    { alias: 'Johnson', answerIds: ['andrew-johnson', 'lyndon-b-johnson'] },
  ],
})

export const PLAYS: QuestionFile = makeQuestion({
  id: 'plays',
  version: 5,
  prompt: 'Name a Shakespeare play.',
  scope: 'Synthetic subset of the plays; titles are matched with leading articles stripped.',
  normalization: { stripLeadingArticles: true },
  answers: [
    answer('hamlet', 'Hamlet', 'familiar', ['The Tragedy of Hamlet']),
    answer('a-midsummer-nights-dream', "A Midsummer Night's Dream", 'less-obvious', ['Midsummer']),
    answer('the-tempest', 'The Tempest', 'uncommon'),
    answer('alls-well-that-ends-well', "All's Well That Ends Well", 'uncommon'),
    answer('the-comedy-of-errors', 'The Comedy of Errors', 'obscure'),
    answer('henry-vi-part-1', 'Henry VI, Part 1', 'exceptional', ['1 Henry VI']),
    answer('henry-vi-part-2', 'Henry VI, Part 2', 'exceptional', ['2 Henry VI']),
    answer('henry-vi-part-3', 'Henry VI, Part 3', 'exceptional', ['3 Henry VI']),
  ],
  ambiguousAliases: [{ alias: 'Henry VI', answerIds: ['henry-vi-part-1', 'henry-vi-part-2', 'henry-vi-part-3'] }],
})

/** Seven interchangeable questions, each with exactly one answer per tier. */
export const FILLERS: readonly QuestionFile[] = Array.from({ length: 7 }, (_, i) =>
  makeQuestion({
    id: `filler-${i + 1}`,
    version: i + 1,
    prompt: `Name a filler ${i + 1} thing.`,
    answers: [
      answer('alpha', 'Alpha', 'familiar', ['Alfa']),
      answer('beta', 'Beta', 'less-obvious'),
      answer('gamma', 'Gamma', 'uncommon'),
      answer('delta', 'Delta', 'obscure'),
      answer('epsilon', 'Epsilon', 'exceptional'),
    ],
  }),
)

/** Ten questions: enough for a game with three left over. */
export const QUESTION_BANK: readonly QuestionFile[] = [PLANETS, PRESIDENTS, PLAYS, ...FILLERS]
export const BANK_BY_ID: ReadonlyMap<string, QuestionFile> = new Map(QUESTION_BANK.map((q) => [q.id, q]))

export function lookupQuestion(id: string): QuestionFile {
  const q = BANK_BY_ID.get(id)
  if (q === undefined) throw new Error(`fixture: unknown question id ${id}`)
  return q
}

/** The first answer of the given tier (every fixture question has one per tier). */
export function answerOfTier(question: QuestionFile, tier: Tier): AnswerEntry {
  const a = question.answers.find((x) => x.tier === tier)
  if (a === undefined) throw new Error(`fixture: ${question.id} has no ${tier} answer`)
  return a
}

/** Deterministic rng in [0, 1) (mulberry32). */
export function seededRng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Replays the given values in order, then cycles. */
export function sequenceRng(values: readonly number[]): () => number {
  let i = 0
  return () => {
    const v = values[i % values.length]
    i++
    return v ?? 0
  }
}

/** Freeze an object graph so that any attempted mutation throws (modules are strict). */
export function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value)
    for (const v of Object.values(value as object)) deepFreeze(v)
  }
  return value
}

export function clone<T>(value: T): T {
  return structuredClone(value)
}
