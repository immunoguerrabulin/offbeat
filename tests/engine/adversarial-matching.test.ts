// Adversarial tests, lens: answer matching and content edge cases.
//
// Covers index construction over awkward content (accents, straight and curly
// apostrophes, hyphens, slashes, ampersands, numerals, leading articles with the
// option on and off, multi-word aliases), the defensive throws of
// buildAnswerIndex, matchAnswer on hostile input (tabs, newlines, no-break and
// zero-width characters, compatibility forms, lookalike letters, near misses),
// ambiguity handling, the wiring of all of that into submitAnswer, question
// selection in createAttempt, and data-driven invariants over the real content
// files. Only public engine functions are used; nothing under src/ is touched.
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { buildAnswerIndex, getAnswerIndex, matchAnswer } from '../../src/engine/matcher'
import { normalizeAnswer } from '../../src/engine/normalize'
import { advance, createAttempt, currentRound, skipRound, startRound, submitAnswer } from '../../src/engine/game'
import type { QuestionLookup } from '../../src/engine/game'
import { ROUNDS_PER_GAME, ROUND_MS, TIER_POINTS } from '../../src/engine/types'
import type { AttemptState, MatchResult, QuestionFile, SubmitResult } from '../../src/engine/types'
import { validateQuestionFile } from '../../src/content/validate'
import {
  BANK_BY_ID,
  FILLERS,
  PLANETS,
  PLAYS,
  PRESIDENTS,
  QUESTION_BANK,
  T0,
  answer,
  deepFreeze,
  makeQuestion,
  seededRng,
} from '../fixtures/questions'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

type Recognized = Extract<MatchResult, { kind: 'recognized' }>
type Ambiguous = Extract<MatchResult, { kind: 'ambiguous' }>

function recognized(r: MatchResult): Recognized {
  if (r.kind !== 'recognized') throw new Error(`expected recognized, got ${JSON.stringify(r)}`)
  return r
}
function ambiguous(r: MatchResult): Ambiguous {
  if (r.kind !== 'ambiguous') throw new Error(`expected ambiguous, got ${JSON.stringify(r)}`)
  return r
}
function thrownMessage(fn: () => unknown): string {
  try {
    fn()
  } catch (e) {
    return e instanceof Error ? e.message : String(e)
  }
  throw new Error('expected the call to throw')
}
const ids = (a: AttemptState): string[] => a.rounds.map((r) => r.questionId)
const sorted = (xs: readonly string[]): string[] => [...xs].sort()
/** Remove combining marks the way a player who cannot type accents would. */
const unaccented = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '')

/** Swap the first pair of adjacent, distinct ASCII letters strictly inside the name; null if there is none. */
function transposeInside(name: string): string | null {
  for (let i = 1; i + 2 < name.length; i++) {
    const a = name[i]
    const b = name[i + 1]
    if (a !== undefined && b !== undefined && /^[a-z]$/i.test(a) && /^[a-z]$/i.test(b) && a.toLowerCase() !== b.toLowerCase()) {
      return name.slice(0, i) + b + a + name.slice(i + 2)
    }
  }
  return null
}

// ---------------------------------------------------------------------------
// Fixtures (all pass the content validator; see the 'fixtures' block)
// ---------------------------------------------------------------------------

/** Accents, straight and curly apostrophes, hyphens, slashes, ampersands, numerals, multi-word aliases; articles are NOT stripped. */
const MUSIC: QuestionFile = deepFreeze(
  makeQuestion({
    id: 'bands',
    version: 11,
    prompt: 'Name a band or musician.',
    scope: 'Synthetic fixture for matching edge cases.',
    normalization: { stripLeadingArticles: false },
    answers: [
      answer('bjork', 'Björk', 'uncommon'),
      answer('guns-n-roses', "Guns N' Roses", 'familiar', ['GNR', 'Guns and Roses']),
      answer('paul-simon', 'Paul Simon', 'obscure'),
      answer('simon-and-garfunkel', 'Simon & Garfunkel', 'less-obvious', ['S&G']),
      answer('ac-dc', 'AC/DC', 'familiar', ['ACDC']),
      answer('motley-crue', 'Mötley Crüe', 'uncommon', ['The Crue']),
      answer('blink-182', 'Blink-182', 'less-obvious', ['Blink One Eighty Two']),
      answer('the-beatles', 'The Beatles', 'familiar', ['Beatles', 'Fab Four']),
      answer('b-52s', "The B-52's", 'obscure', ['B-52s', 'B52s']),
      answer('sigur-ros', 'Sigur Rós', 'exceptional'),
      answer('dangelo', 'D’Angelo', 'obscure'),
      answer('three-doors-down', '3 Doors Down', 'uncommon', ['Three Doors Down']),
      answer('u2', 'U2', 'familiar'),
      answer('motorhead', 'Motörhead', 'less-obvious'),
    ],
    ambiguousAliases: [
      { alias: 'Simon', answerIds: ['simon-and-garfunkel', 'paul-simon'], hint: 'The duo or the solo artist?' },
    ],
  }),
)

/** Leading articles stripped; includes words that merely start with "the"/"an" and an ambiguous alias that itself starts with an article. */
const TITLES: QuestionFile = deepFreeze(
  makeQuestion({
    id: 'titles',
    version: 4,
    prompt: 'Name a play.',
    scope: 'Synthetic fixture for leading-article handling.',
    normalization: { stripLeadingArticles: true },
    answers: [
      answer('the-tempest', 'The Tempest', 'uncommon'),
      answer('the-crucible', 'The Crucible', 'familiar'),
      answer('an-inspector-calls', 'An Inspector Calls', 'obscure'),
      answer('a-streetcar-named-desire', 'A Streetcar Named Desire', 'less-obvious', ['Streetcar']),
      answer('theodora', 'Theodora', 'exceptional'),
      answer('anna-christie', 'Anna Christie', 'exceptional'),
      answer('henry-iv-part-1', 'Henry IV, Part 1', 'exceptional', ['1 Henry IV']),
      answer('henry-iv-part-2', 'Henry IV, Part 2', 'exceptional', ['2 Henry IV']),
    ],
    ambiguousAliases: [{ alias: 'The Henry IV', answerIds: ['henry-iv-part-1', 'henry-iv-part-2'], hint: 'Part 1 or Part 2?' }],
  }),
)

/** Four-way ambiguity without a hint; answerIds deliberately in reverse order of the answers. */
const GREEK: QuestionFile = deepFreeze(
  makeQuestion({
    id: 'greek',
    version: 1,
    answers: [
      answer('alpha', 'Alpha', 'familiar'),
      answer('beta', 'Beta', 'less-obvious'),
      answer('gamma', 'Gamma', 'uncommon'),
      answer('delta', 'Delta', 'obscure'),
    ],
    ambiguousAliases: [{ alias: 'Greek letter', answerIds: ['delta', 'gamma', 'beta', 'alpha'] }],
  }),
)

/** The docs' own example: a spelling variant and a symbol as aliases; "Alumnium" must not match. */
const ELEMENTS: QuestionFile = deepFreeze(
  makeQuestion({
    id: 'elements',
    version: 2,
    answers: [
      answer('aluminium', 'Aluminium', 'uncommon', ['aluminum', 'Al']),
      answer('gold', 'Gold', 'familiar', ['Au']),
      answer('tin', 'Tin', 'less-obvious', ['Sn']),
    ],
  }),
)

const music = buildAnswerIndex(MUSIC)
const titles = buildAnswerIndex(TITLES)
const greek = buildAnswerIndex(GREEK)
const elements = buildAnswerIndex(ELEMENTS)

const BANK: ReadonlyMap<string, QuestionFile> = new Map<string, QuestionFile>([
  ...BANK_BY_ID,
  [MUSIC.id, MUSIC],
  [TITLES.id, TITLES],
  [GREEK.id, GREEK],
  [ELEMENTS.id, ELEMENTS],
])
const lookupFn = (id: string): QuestionFile => {
  const q = BANK.get(id)
  if (q === undefined) throw new Error(`test bank: unknown question ${id}`)
  return q
}
/** A frozen attempt whose round 0 is `question` (identity shuffle), followed by fillers. */
function attemptOn(question: QuestionFile, id = 'adversarial'): AttemptState {
  const bank = [question, ...FILLERS.filter((f) => f.id !== question.id)]
  return deepFreeze(createAttempt(bank, { id, now: T0, rng: () => 0.999_999 }))
}

// ---------------------------------------------------------------------------
// Fixtures obey the content rules, so every throw below is also a validator error
// ---------------------------------------------------------------------------

describe('fixtures', () => {
  it.each([MUSIC, TITLES, GREEK, ELEMENTS].map((q) => [q.id, q] as const))('%s passes the content validator', (_id, q) => {
    expect(validateQuestionFile(q).errors).toEqual([])
  })
})

// ---------------------------------------------------------------------------
// buildAnswerIndex
// ---------------------------------------------------------------------------

describe('buildAnswerIndex: keys', () => {
  it('indexes the normalized display name and every alias of every answer, once per distinct key', () => {
    const expected: Array<[string, string]> = [
      ['bjork', 'bjork'],
      ['guns n roses', 'guns-n-roses'],
      ['gnr', 'guns-n-roses'],
      ['guns and roses', 'guns-n-roses'],
      ['simon and garfunkel', 'simon-and-garfunkel'],
      ['s and g', 'simon-and-garfunkel'],
      ['ac dc', 'ac-dc'],
      ['acdc', 'ac-dc'],
      ['motley crue', 'motley-crue'],
      ['the crue', 'motley-crue'],
      ['blink 182', 'blink-182'],
      ['blink one eighty two', 'blink-182'],
      ['the beatles', 'the-beatles'],
      ['beatles', 'the-beatles'],
      ['fab four', 'the-beatles'],
      ['the b 52s', 'b-52s'],
      ['b 52s', 'b-52s'],
      ['b52s', 'b-52s'],
      ['sigur ros', 'sigur-ros'],
      ['dangelo', 'dangelo'],
      ['3 doors down', 'three-doors-down'],
      ['three doors down', 'three-doors-down'],
      ['u2', 'u2'],
      ['motorhead', 'motorhead'],
      ['paul simon', 'paul-simon'],
    ]
    for (const [key, id] of expected) expect(music.lookup.get(key), key).toBe(id)
    expect(music.lookup.size).toBe(expected.length)
    expect(music.normalization).toEqual({ stripLeadingArticles: false })
    expect(music.questionId).toBe('bands')
    expect(music.version).toBe(11)
  })

  it('strips a leading article from keys only when the question asks for it, and only a whole-word article', () => {
    expect(titles.normalization).toEqual({ stripLeadingArticles: true })
    expect(titles.lookup.get('tempest')).toBe('the-tempest')
    expect(titles.lookup.has('the tempest')).toBe(false)
    expect(titles.lookup.get('crucible')).toBe('the-crucible')
    expect(titles.lookup.get('inspector calls')).toBe('an-inspector-calls')
    expect(titles.lookup.get('streetcar named desire')).toBe('a-streetcar-named-desire')
    expect(titles.lookup.get('streetcar')).toBe('a-streetcar-named-desire')
    expect(titles.lookup.get('theodora')).toBe('theodora')
    expect(titles.lookup.has('odora')).toBe(false)
    expect(titles.lookup.get('anna christie')).toBe('anna-christie')
    expect(titles.lookup.has('na christie')).toBe(false)
    // articles are kept when the option is off
    expect(music.lookup.has('the beatles')).toBe(true)
    expect(music.lookup.has('crue')).toBe(false)
  })

  it('normalizes ambiguous aliases with the same options and keeps them disjoint from the lookup', () => {
    expect(titles.ambiguous.has('henry iv')).toBe(true)
    expect(titles.ambiguous.has('the henry iv')).toBe(false)
    expect(titles.ambiguous.get('henry iv')).toBe(TITLES.ambiguousAliases?.[0])
    expect(music.ambiguous.get('simon')).toBe(MUSIC.ambiguousAliases?.[0])
    for (const idx of [music, titles, greek]) {
      for (const key of idx.ambiguous.keys()) expect(idx.lookup.has(key), key).toBe(false)
    }
  })

  it('getAnswerIndex accepts a frozen question object as its cache key and returns the same index each time', () => {
    const cached = getAnswerIndex(MUSIC)
    expect(getAnswerIndex(MUSIC)).toBe(cached)
    expect(cached.normalization).toEqual(music.normalization)
    expect([...cached.lookup.entries()]).toEqual([...music.lookup.entries()])
  })
})

describe('buildAnswerIndex: refuses inconsistent banks', () => {
  const aliasIsOtherDisplayName = makeQuestion({
    id: 'alias-vs-name',
    answers: [answer('alpha', 'Alpha', 'familiar', ['Beta']), answer('beta', 'Beta', 'uncommon')],
  })
  const ambiguousIsAlias = makeQuestion({
    id: 'ambiguous-vs-alias',
    answers: [answer('alpha', 'Alpha', 'familiar', ['Greek']), answer('beta', 'Beta', 'uncommon')],
    ambiguousAliases: [{ alias: 'greek', answerIds: ['alpha', 'beta'] }],
  })
  const ampersandCollision = makeQuestion({
    id: 'ampersand',
    answers: [answer('duo', 'Simon & Garfunkel', 'familiar'), answer('other', 'Other', 'familiar', ['simon and garfunkel'])],
  })
  const accentCollision = makeQuestion({
    id: 'accents',
    answers: [answer('zurich', 'Zürich', 'familiar'), answer('zurich-2', 'Zurich', 'obscure')],
  })
  const hyphenCollision = makeQuestion({
    id: 'hyphens',
    answers: [answer('ben-hur', 'Ben-Hur', 'familiar'), answer('ben-hur-2', 'Ben Hur', 'obscure')],
  })
  const apostropheCollision = makeQuestion({
    id: 'apostrophes',
    answers: [answer('kings', 'King’s', 'familiar'), answer('kings-2', "King's", 'obscure')],
  })
  const articleCollision = makeQuestion({
    id: 'articles',
    normalization: { stripLeadingArticles: true },
    answers: [answer('the-thing', 'The Thing', 'familiar'), answer('thing', 'Thing', 'obscure')],
  })

  it('throws, naming both answers and the shared key, when an alias equals another answer\'s display name', () => {
    const message = thrownMessage(() => buildAnswerIndex(aliasIsOtherDisplayName))
    expect(message).toContain('alpha')
    expect(message).toContain('beta')
    expect(message).toContain('"beta"')
  })

  it('throws, naming the term and the owning answer, when an ambiguous key is also an alias', () => {
    const message = thrownMessage(() => buildAnswerIndex(ambiguousIsAlias))
    expect(message).toMatch(/ambiguous/i)
    expect(message).toContain('greek')
    expect(message).toContain('alpha')
  })

  it('throws when two answers collide only through "&" versus "and"', () => {
    const message = thrownMessage(() => buildAnswerIndex(ampersandCollision))
    expect(message).toContain('duo')
    expect(message).toContain('other')
  })

  it('throws when two answers collide only through accents', () => {
    const message = thrownMessage(() => buildAnswerIndex(accentCollision))
    expect(message).toContain('zurich-2')
    expect(message).toContain('"zurich"')
  })

  it('throws when two answers collide only through a hyphen versus a space', () => {
    expect(thrownMessage(() => buildAnswerIndex(hyphenCollision))).toContain('ben-hur-2')
  })

  it('throws when two answers collide only through a curly versus a straight apostrophe', () => {
    expect(thrownMessage(() => buildAnswerIndex(apostropheCollision))).toContain('kings-2')
  })

  it('throws when two answers collide only after article stripping, but indexes both when stripping is off', () => {
    const message = thrownMessage(() => buildAnswerIndex(articleCollision))
    expect(message).toContain('the-thing')
    expect(message).toContain('thing')
    const off = buildAnswerIndex({ ...articleCollision, normalization: { stripLeadingArticles: false } })
    expect(off.lookup.get('the thing')).toBe('the-thing')
    expect(off.lookup.get('thing')).toBe('thing')
  })

  it('rejects, through the content validator too, every bank that makes buildAnswerIndex throw', () => {
    for (const q of [
      aliasIsOtherDisplayName,
      ambiguousIsAlias,
      ampersandCollision,
      accentCollision,
      hyphenCollision,
      apostropheCollision,
      articleCollision,
    ]) {
      expect(validateQuestionFile(q).errors.length, q.id).toBeGreaterThan(0)
    }
  })
})

// ---------------------------------------------------------------------------
// matchAnswer
// ---------------------------------------------------------------------------

describe('matchAnswer: content edge cases', () => {
  it('accepts a display name that is not listed among the aliases, with the answer\'s own tier and points', () => {
    expect(matchAnswer(music, 'U2')).toEqual({ kind: 'recognized', answerId: 'u2', displayName: 'U2', tier: 'familiar', points: 10 })
    expect(matchAnswer(music, 'Björk')).toEqual({ kind: 'recognized', answerId: 'bjork', displayName: 'Björk', tier: 'uncommon', points: 50 })
    expect(matchAnswer(music, 'Sigur Rós')).toEqual({
      kind: 'recognized',
      answerId: 'sigur-ros',
      displayName: 'Sigur Rós',
      tier: 'exceptional',
      points: 100,
    })
    expect(matchAnswer(titles, 'Theodora')).toMatchObject({ kind: 'recognized', answerId: 'theodora', points: 100 })
  })

  it('copies tier and points from the matched answer for every answer, whether matched by name or by alias', () => {
    for (const q of [MUSIC, TITLES, GREEK, ELEMENTS]) {
      const idx = buildAnswerIndex(q)
      for (const a of q.answers) {
        const expected = { kind: 'recognized', answerId: a.id, displayName: a.displayName, tier: a.tier, points: a.points }
        expect(matchAnswer(idx, a.displayName), `${q.id}/${a.id}`).toEqual(expected)
        expect(a.points).toBe(TIER_POINTS[a.tier])
        for (const alias of a.aliases) expect(matchAnswer(idx, alias), `${q.id}/${alias}`).toEqual(expected)
      }
    }
  })

  it('ignores accents in both directions, including decomposed input', () => {
    expect(recognized(matchAnswer(music, 'Bjork')).answerId).toBe('bjork')
    expect(recognized(matchAnswer(music, 'Björk')).answerId).toBe('bjork')
    expect(recognized(matchAnswer(music, 'Motorhead')).answerId).toBe('motorhead')
    expect(recognized(matchAnswer(music, 'MÖTLEY CRÜE')).answerId).toBe('motley-crue')
    expect(recognized(matchAnswer(music, 'motley crue')).answerId).toBe('motley-crue')
    expect(recognized(matchAnswer(music, 'Sigur Ros')).answerId).toBe('sigur-ros')
    expect(recognized(matchAnswer(music, 'Sigur Rós')).answerId).toBe('sigur-ros')
    // an accent added where the bank has none is ignored just the same
    expect(recognized(matchAnswer(music, 'Pául Sîmon')).answerId).toBe('paul-simon')
  })

  it('treats straight, curly, modifier-letter and backtick apostrophes alike, and also their absence', () => {
    for (const text of ["Guns N' Roses", 'Guns N’ Roses', 'Guns N‘ Roses', 'Guns Nʼ Roses', 'Guns N` Roses', 'Guns N Roses']) {
      expect(recognized(matchAnswer(music, text)).answerId, JSON.stringify(text)).toBe('guns-n-roses')
    }
    for (const text of ["D'Angelo", 'D’Angelo', 'D‘Angelo', 'Dʼangelo', 'D`Angelo', 'DAngelo']) {
      expect(recognized(matchAnswer(music, text)).answerId, JSON.stringify(text)).toBe('dangelo')
    }
    expect(recognized(matchAnswer(music, 'The B-52’s')).answerId).toBe('b-52s')
  })

  it('deletes an acute accent (U+00B4) used as an apostrophe, which normalize.ts lists among its APOSTROPHES', () => {
    // Players on Spanish, Portuguese and German keyboards get U+00B4 from the dead key followed by a space.
    expect(normalizeAnswer('D´Angelo')).toBe('dangelo')
    expect(matchAnswer(music, 'D´Angelo')).toMatchObject({ kind: 'recognized', answerId: 'dangelo' })
  })

  it('treats hyphens, slashes, dots and dashes as word separators', () => {
    for (const text of ['AC-DC', 'AC DC', 'ac.dc', 'ac / dc', 'AC–DC', 'AC—DC']) {
      expect(recognized(matchAnswer(music, text)).answerId, JSON.stringify(text)).toBe('ac-dc')
    }
    for (const text of ['Blink 182', 'blink-182', 'Blink—182', 'Blink.182']) {
      expect(recognized(matchAnswer(music, text)).answerId, JSON.stringify(text)).toBe('blink-182')
    }
    expect(recognized(matchAnswer(music, "B-52's")).answerId).toBe('b-52s')
    expect(recognized(matchAnswer(music, "B52's")).answerId).toBe('b-52s')
    expect(recognized(matchAnswer(music, 'the b 52s')).answerId).toBe('b-52s')
    expect(recognized(matchAnswer(titles, 'Henry-IV-Part-1')).answerId).toBe('henry-iv-part-1')
  })

  it('treats "&" and "and" alike, including the fullwidth ampersand', () => {
    for (const text of ['Simon and Garfunkel', 'Simon&Garfunkel', 'SIMON AND GARFUNKEL', 'Simon ＆ Garfunkel', 'Simon & Garfunkel']) {
      expect(recognized(matchAnswer(music, text)).answerId, JSON.stringify(text)).toBe('simon-and-garfunkel')
    }
    expect(recognized(matchAnswer(music, 'S and G')).answerId).toBe('simon-and-garfunkel')
    expect(recognized(matchAnswer(music, 's & g')).answerId).toBe('simon-and-garfunkel')
    expect(recognized(matchAnswer(music, 'Guns & Roses')).answerId).toBe('guns-n-roses')
  })

  it('keeps numerals and maps compatibility digits and Unicode roman numerals onto them', () => {
    for (const text of ['3 Doors Down', '３ Doors Down', 'Three Doors Down', '3 doors down!']) {
      expect(recognized(matchAnswer(music, text)).answerId, JSON.stringify(text)).toBe('three-doors-down')
    }
    for (const text of ['1 Henry IV', '１ Henry IV', '① Henry IV', 'Henry Ⅳ, Part 1', 'henry iv part ¹']) {
      expect(recognized(matchAnswer(titles, text)).answerId, JSON.stringify(text)).toBe('henry-iv-part-1')
    }
    expect(matchAnswer(music, 'Three Doors Down 3').kind).toBe('unrecognized')
  })

  it('matches multi-word aliases and reports the canonical display name', () => {
    expect(matchAnswer(music, 'Blink One Eighty Two')).toMatchObject({ kind: 'recognized', answerId: 'blink-182', displayName: 'Blink-182' })
    expect(matchAnswer(music, 'fab   four')).toMatchObject({ kind: 'recognized', answerId: 'the-beatles', displayName: 'The Beatles' })
    expect(matchAnswer(titles, 'Streetcar')).toMatchObject({
      kind: 'recognized',
      answerId: 'a-streetcar-named-desire',
      displayName: 'A Streetcar Named Desire',
    })
    expect(matchAnswer(elements, 'aluminum')).toMatchObject({ kind: 'recognized', displayName: 'Aluminium', tier: 'uncommon', points: 50 })
  })

  it('keeps leading articles significant when stripLeadingArticles is off', () => {
    expect(recognized(matchAnswer(music, 'The Beatles')).answerId).toBe('the-beatles')
    expect(recognized(matchAnswer(music, 'Beatles')).answerId).toBe('the-beatles')
    expect(matchAnswer(music, 'A Beatles')).toEqual({ kind: 'unrecognized' })
    expect(recognized(matchAnswer(music, 'The Crue')).answerId).toBe('motley-crue')
    expect(matchAnswer(music, 'Crue')).toEqual({ kind: 'unrecognized' })
    expect(matchAnswer(music, 'The Fab Four')).toEqual({ kind: 'unrecognized' })
    expect(matchAnswer(music, 'The U2')).toEqual({ kind: 'unrecognized' })
  })

  it('strips any single leading article when stripLeadingArticles is on, but never part of a word', () => {
    for (const text of ['Tempest', 'The Tempest', 'A Tempest', 'an tempest', 'THE TEMPEST!']) {
      expect(recognized(matchAnswer(titles, text)).answerId, JSON.stringify(text)).toBe('the-tempest')
    }
    for (const text of ['Inspector Calls', 'The Inspector Calls', 'An Inspector Calls']) {
      expect(recognized(matchAnswer(titles, text)).answerId, JSON.stringify(text)).toBe('an-inspector-calls')
    }
    expect(recognized(matchAnswer(titles, 'The Streetcar')).answerId).toBe('a-streetcar-named-desire')
    expect(recognized(matchAnswer(titles, 'Theodora')).answerId).toBe('theodora')
    expect(recognized(matchAnswer(titles, 'Anna Christie')).answerId).toBe('anna-christie')
    expect(matchAnswer(titles, 'odora')).toEqual({ kind: 'unrecognized' })
    expect(matchAnswer(titles, 'na Christie')).toEqual({ kind: 'unrecognized' })
    // an article on its own is a real (unrecognized) word, not an empty submission
    expect(matchAnswer(titles, 'The')).toEqual({ kind: 'unrecognized' })
    expect(matchAnswer(titles, 'a')).toEqual({ kind: 'unrecognized' })
  })

  it('ignores tabs, newlines, no-break and ideographic spaces, and leading or trailing zero-width characters', () => {
    const cases: Array<[string, string]> = [
      ['\tBjörk\n', 'bjork'],
      ['Simon & Garfunkel', 'simon-and-garfunkel'],
      ['​U2​', 'u2'],
      ['﻿Motörhead', 'motorhead'],
      ['Guns N’ Roses', 'guns-n-roses'],
      ['AC　DC', 'ac-dc'],
      [' \n Fab\r\nFour \n', 'the-beatles'],
      ['‍‌Paul Simon⁠', 'paul-simon'],
      ['3 Doors\tDown', 'three-doors-down'],
    ]
    for (const [text, id] of cases) expect(recognized(matchAnswer(music, text)).answerId, JSON.stringify(text)).toBe(id)
    expect(recognized(matchAnswer(titles, 'THE Tempest')).answerId).toBe('the-tempest')
    expect(recognized(matchAnswer(titles, '​the\ttempest​')).answerId).toBe('the-tempest')
  })

  it('returns empty for punctuation-only or invisible-only input', () => {
    const blanks = [
      '',
      '   \t\n',
      '​',
      ' ',
      '﻿',
      '​‍⁠‌',
      '　',
      '…',
      '“”',
      '¿?!',
      '---',
      '/',
      '.',
      '🚀',
      '\uD83D',
      '’',
      '`',
    ]
    for (const text of blanks) {
      expect(matchAnswer(music, text), JSON.stringify(text)).toEqual({ kind: 'empty' })
      expect(matchAnswer(titles, text), JSON.stringify(text)).toEqual({ kind: 'empty' })
    }
  })

  it('matches fullwidth and other compatibility letter forms', () => {
    expect(recognized(matchAnswer(music, 'ＭＯＴＯＲＨＥＡＤ')).answerId).toBe('motorhead')
    expect(recognized(matchAnswer(music, 'Ｕ２')).answerId).toBe('u2')
    expect(recognized(matchAnswer(music, 'ＡＣ／ＤＣ')).answerId).toBe('ac-dc')
    expect(recognized(matchAnswer(elements, 'ＡＬ')).answerId).toBe('aluminium')
  })

  it('has no fuzzy matching: near misses, missing spaces, lookalike letters and extra words are unrecognized', () => {
    const misses = [
      'Bjrok',
      'Motorhed',
      'Simon Garfunkel',
      'Simon + Garfunkel',
      'Beatle',
      'The Beatles band',
      'Blink 128',
      'blink182',
      'Guns N Rose',
      'D Angelo',
      'Вjörk', // Cyrillic capital Ve instead of B
      'U20', // "U20"
      'Paul Simons',
    ]
    for (const text of misses) expect(matchAnswer(music, text), JSON.stringify(text)).toEqual({ kind: 'unrecognized' })
    expect(matchAnswer(elements, 'Alumnium')).toEqual({ kind: 'unrecognized' })
    expect(matchAnswer(elements, 'Aluminiu')).toEqual({ kind: 'unrecognized' })
    expect(matchAnswer(elements, 'A1')).toEqual({ kind: 'unrecognized' })
    expect(matchAnswer(elements, 'Alu')).toEqual({ kind: 'unrecognized' })
    expect(recognized(matchAnswer(elements, 'AL')).answerId).toBe('aluminium')
    expect(recognized(matchAnswer(elements, 'Aluminum')).answerId).toBe('aluminium')
  })

  it('returns ambiguous with candidates in answerIds order and the entry\'s hint verbatim, for any spelling of the term', () => {
    const expected = {
      kind: 'ambiguous',
      candidates: [
        { answerId: 'simon-and-garfunkel', displayName: 'Simon & Garfunkel' },
        { answerId: 'paul-simon', displayName: 'Paul Simon' },
      ],
      hint: 'The duo or the solo artist?',
    }
    for (const text of ['Simon', 'SIMON!!', ' simon ', 'Símon', 'Ｓimon']) {
      expect(matchAnswer(music, text), JSON.stringify(text)).toEqual(expected)
    }
  })

  it('resolves an ambiguous alias through article stripping and Unicode roman numerals', () => {
    for (const text of ['Henry IV', 'the henry iv', 'A Henry IV', 'Henry Ⅳ', 'HENRY-IV']) {
      const result = ambiguous(matchAnswer(titles, text))
      expect(result.candidates.map((c) => c.answerId), JSON.stringify(text)).toEqual(['henry-iv-part-1', 'henry-iv-part-2'])
      expect(result.hint).toBe('Part 1 or Part 2?')
    }
    expect(recognized(matchAnswer(titles, 'Henry IV Part 2')).answerId).toBe('henry-iv-part-2')
    expect(matchAnswer(titles, 'Henry V')).toEqual({ kind: 'unrecognized' })
  })

  it('generates "A, B, C or D" in answerIds order when the entry has no hint', () => {
    const result = ambiguous(matchAnswer(greek, 'greek letter'))
    expect(result.candidates.map((c) => c.answerId)).toEqual(['delta', 'gamma', 'beta', 'alpha'])
    expect(result.candidates.map((c) => c.displayName)).toEqual(['Delta', 'Gamma', 'Beta', 'Alpha'])
    expect(result.hint).toBe('Could be Delta, Gamma, Beta or Alpha. Be more specific.')
  })

  it('never reports an ambiguous term as recognized nor a single answer\'s key as ambiguous', () => {
    expect(matchAnswer(music, 'Simon').kind).toBe('ambiguous')
    expect(matchAnswer(music, 'Paul Simon').kind).toBe('recognized')
    expect(matchAnswer(music, 'Simon & Garfunkel').kind).toBe('recognized')
    expect(matchAnswer(greek, 'Greek letter').kind).toBe('ambiguous')
    expect(matchAnswer(greek, 'Delta').kind).toBe('recognized')
  })
})

// ---------------------------------------------------------------------------
// submitAnswer wiring
// ---------------------------------------------------------------------------

describe('submitAnswer wiring', () => {
  it('an ambiguous submission leaves the round active, keeps the deadline and returns the same attempt object', () => {
    const active = deepFreeze(startRound(attemptOn(MUSIC), T0))
    const before = currentRound(active)
    const { attempt, result } = submitAnswer(active, BANK, 'Simon', T0 + 2_000)
    expect(result.kind).toBe('ambiguous')
    expect(attempt).toBe(active)
    expect(currentRound(attempt)).toBe(before)
    expect(before).toMatchObject({ status: 'active', startedAt: T0, deadline: T0 + ROUND_MS, submittedText: null, points: 0, outcome: null })
  })

  it('empty and ambiguous retries never move the deadline; the first recognized submission then finalizes exactly once', () => {
    const active = deepFreeze(startRound(attemptOn(MUSIC), T0))
    const r1 = submitAnswer(active, BANK, 'Simon', T0 + 1_000)
    expect(r1.result.kind).toBe('ambiguous')
    expect(r1.attempt).toBe(active)
    const r2 = submitAnswer(r1.attempt, BANK, '​', T0 + 2_000)
    expect(r2.result).toEqual({ kind: 'empty' })
    expect(r2.attempt).toBe(active)
    const r3 = submitAnswer(r2.attempt, BANK, 'simon!', T0 + 3_000)
    expect(r3.result.kind).toBe('ambiguous')
    expect(r3.attempt).toBe(active)
    expect(currentRound(r3.attempt).deadline).toBe(T0 + ROUND_MS)

    const r4 = submitAnswer(r3.attempt, BANK, '  Paul Simon ', T0 + 4_000)
    expect(r4.result).toEqual({ kind: 'recognized', answerId: 'paul-simon', displayName: 'Paul Simon', tier: 'obscure', points: 75 })
    expect(r4.attempt).not.toBe(active)
    expect(currentRound(r4.attempt)).toEqual({
      ...currentRound(active),
      status: 'finalized',
      outcome: 'recognized',
      answerId: 'paul-simon',
      displayName: 'Paul Simon',
      tier: 'obscure',
      points: 75,
      submittedText: 'Paul Simon',
      finalizedAt: T0 + 4_000,
    })
    for (let i = 1; i < ROUNDS_PER_GAME; i++) expect(r4.attempt.rounds[i]).toBe(active.rounds[i])

    const done = deepFreeze(r4.attempt)
    const r5 = submitAnswer(done, BANK, 'Simon & Garfunkel', T0 + 5_000)
    expect(r5.result).toEqual({ kind: 'already-finalized' })
    expect(r5.attempt).toBe(done)
    expect(skipRound(done, T0 + 5_000)).toBe(done)
    expect(currentRound(done)).toMatchObject({ answerId: 'paul-simon', points: 75, finalizedAt: T0 + 4_000 })
  })

  it('behaves identically whether the question lookup is a Map or a function', () => {
    const play = (lookup: QuestionLookup): { attempts: AttemptState[]; results: SubmitResult[] } => {
      const attempts: AttemptState[] = []
      const results: SubmitResult[] = []
      const step = (a: AttemptState, text: string, now: number): AttemptState => {
        const out = submitAnswer(deepFreeze(a), lookup, text, now)
        attempts.push(out.attempt)
        results.push(out.result)
        return out.attempt
      }
      let a = startRound(attemptOn(MUSIC, 'same-id'), T0)
      a = step(a, 'Simon', T0 + 1_000) // ambiguous
      a = step(a, '', T0 + 1_500) // empty
      a = step(a, ' s&g ', T0 + 2_000) // recognized via alias
      a = step(a, 'Paul Simon', T0 + 2_500) // already finalized
      a = startRound(advance(a, T0 + 3_000), T0 + 60_000)
      a = step(a, 'Alfa', T0 + 61_000) // filler alias, recognized
      a = startRound(advance(a, T0 + 62_000), T0 + 120_000)
      a = step(a, 'Zeta', T0 + 121_000) // unrecognized
      a = step(a, 'Alpha', T0 + 121_500) // already finalized
      return { attempts, results }
    }
    const viaMap = play(BANK)
    const viaFunction = play(lookupFn)
    expect(viaFunction.results).toEqual(viaMap.results)
    expect(viaFunction.attempts).toEqual(viaMap.attempts)
    expect(viaMap.results.map((r) => r.kind)).toEqual([
      'ambiguous',
      'empty',
      'recognized',
      'already-finalized',
      'recognized',
      'unrecognized',
      'already-finalized',
    ])
    const last = viaMap.attempts[viaMap.attempts.length - 1]
    expect(last?.rounds.slice(0, 3).map((r) => r.points)).toEqual([30, 10, 0])
  })

  it('records in each round the version of the question it was created from', () => {
    const bank = [PLANETS, PRESIDENTS, PLAYS, ...FILLERS.slice(0, 4)]
    const attempt = createAttempt(bank, { id: 'versions', now: T0, rng: () => 0.999_999 })
    expect(attempt.rounds.map((r) => [r.questionId, r.questionVersion])).toEqual([
      ['planets', 3],
      ['presidents', 2],
      ['plays', 5],
      ['filler-1', 1],
      ['filler-2', 2],
      ['filler-3', 3],
      ['filler-4', 4],
    ])
    expect(attemptOn(MUSIC).rounds[0]?.questionVersion).toBe(11)
    const shuffled = createAttempt(QUESTION_BANK, { id: 'v', now: T0, rng: seededRng(11) })
    for (const r of shuffled.rounds) expect(r.questionVersion, r.questionId).toBe(BANK_BY_ID.get(r.questionId)?.version)
  })

  it('stores the trimmed raw text, never the normalized key or the display name', () => {
    const active = deepFreeze(startRound(attemptOn(MUSIC), T0))
    const viaAlias = submitAnswer(active, BANK, '  s&g\t', T0 + 1_000)
    expect(currentRound(viaAlias.attempt)).toMatchObject({
      outcome: 'recognized',
      submittedText: 's&g',
      displayName: 'Simon & Garfunkel',
      answerId: 'simon-and-garfunkel',
      tier: 'less-obvious',
      points: 30,
    })
    const miss = submitAnswer(active, BANK, '\n Zürich  Hauptbahnhof ', T0 + 1_000)
    expect(miss.result).toEqual({ kind: 'unrecognized' })
    expect(currentRound(miss.attempt)).toMatchObject({
      outcome: 'unrecognized',
      submittedText: 'Zürich  Hauptbahnhof',
      answerId: null,
      displayName: null,
      tier: null,
      points: 0,
      finalizedAt: T0 + 1_000,
    })
  })

  it('grades with the round\'s question even when other questions in the bank share aliases', () => {
    // every filler accepts "Alpha"; the bands question does not, so the round's own question must be used
    const active = deepFreeze(startRound(attemptOn(MUSIC), T0))
    expect(submitAnswer(active, BANK, 'Alpha', T0 + 1_000).result).toEqual({ kind: 'unrecognized' })
    const filler = deepFreeze(startRound(attemptOn(FILLERS[0] as QuestionFile), T0))
    expect(submitAnswer(filler, BANK, 'Alpha', T0 + 1_000).result).toMatchObject({ kind: 'recognized', answerId: 'alpha' })
    expect(submitAnswer(filler, BANK, 'U2', T0 + 1_000).result).toEqual({ kind: 'unrecognized' })
  })
})

// ---------------------------------------------------------------------------
// createAttempt: selection and shuffling
// ---------------------------------------------------------------------------

describe('createAttempt: selection and shuffling', () => {
  const seven = FILLERS
  const sevenIds = sorted(seven.map((q) => q.id))

  it('with exactly 7 questions uses all 7, whatever the rng does', () => {
    for (const rng of [() => 0, () => 0.5, () => 0.999_999, seededRng(3)]) {
      const attempt = createAttempt(seven, { id: 'a', now: T0, rng })
      expect(attempt.rounds).toHaveLength(ROUNDS_PER_GAME)
      expect(sorted(ids(attempt))).toEqual(sevenIds)
    }
  })

  it('with 10 questions picks 7 distinct ids that all come from the bank', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const attempt = createAttempt(QUESTION_BANK, { id: 'a', now: T0, rng: seededRng(seed) })
      const picked = ids(attempt)
      expect(picked).toHaveLength(ROUNDS_PER_GAME)
      expect(new Set(picked).size).toBe(ROUNDS_PER_GAME)
      for (const id of picked) expect(BANK_BY_ID.has(id), id).toBe(true)
    }
  })

  it('is deterministic for the same rng sequence', () => {
    const a = createAttempt(QUESTION_BANK, { id: 'a', now: T0, rng: seededRng(99) })
    const b = createAttempt(QUESTION_BANK, { id: 'a', now: T0, rng: seededRng(99) })
    expect(b).toEqual(a)
    expect(ids(b)).toEqual(ids(a))
  })

  it('produces a different order for a different rng at least sometimes', () => {
    const orders = new Set([1, 2, 3, 4, 5, 6, 7, 8].map((s) => ids(createAttempt(seven, { id: 'a', now: T0, rng: seededRng(s) })).join('|')))
    expect(orders.size).toBeGreaterThan(1)
    expect(ids(createAttempt(seven, { id: 'a', now: T0, rng: () => 0 }))).not.toEqual(ids(createAttempt(seven, { id: 'a', now: T0, rng: () => 0.999 })))
  })

  it('throws with 6 questions, and with 7 supplied questions of which two share an id', () => {
    expect(() => createAttempt(seven.slice(0, 6), { id: 'a', now: T0, rng: seededRng(1) })).toThrow(/7/)
    const sameIdTwice = [...seven.slice(0, 6), { ...(seven[0] as QuestionFile), version: 99 }]
    expect(() => createAttempt(sameIdTwice, { id: 'a', now: T0, rng: seededRng(1) })).toThrow()
  })

  it('an rng stuck at 0 or at 0.999 still yields a permutation of 7 distinct questions', () => {
    const atZero = createAttempt(QUESTION_BANK, { id: 'a', now: T0, rng: () => 0 })
    const nearOne = createAttempt(QUESTION_BANK, { id: 'a', now: T0, rng: () => 0.999 })
    for (const attempt of [atZero, nearOne]) {
      expect(new Set(ids(attempt)).size).toBe(ROUNDS_PER_GAME)
      for (const id of ids(attempt)) expect(BANK_BY_ID.has(id), id).toBe(true)
      attempt.rounds.forEach((r, i) => {
        expect(r.index).toBe(i)
        expect(r.status).toBe('pending')
        expect(r.questionVersion).toBe(BANK_BY_ID.get(r.questionId)?.version)
      })
    }
    expect(sorted(ids(createAttempt(seven, { id: 'a', now: T0, rng: () => 0 })))).toEqual(sevenIds)
    expect(ids(createAttempt(seven, { id: 'a', now: T0, rng: () => 0.999 }))).toEqual(seven.map((q) => q.id))
  })

  it('the largest double below 1 never indexes past the end, for bank sizes 7, 8, 10 and 16', () => {
    const almostOne = 1 - Number.EPSILON / 2
    expect(almostOne).toBeLessThan(1)
    const bankOf = (n: number): QuestionFile[] =>
      Array.from({ length: n }, (_, i) => makeQuestion({ id: `q-${i}`, answers: [answer('x', 'X', 'familiar')] }))
    for (const n of [7, 8, 10, 16]) {
      const bank = bankOf(n)
      const attempt = createAttempt(bank, { id: 'a', now: T0, rng: () => almostOne })
      const picked = ids(attempt)
      expect(picked, `bank of ${n}`).toHaveLength(ROUNDS_PER_GAME)
      expect(new Set(picked).size, `bank of ${n}`).toBe(ROUNDS_PER_GAME)
      for (const id of picked) expect(bank.some((q) => q.id === id), `${id} in bank of ${n}`).toBe(true)
      for (const r of attempt.rounds) expect(typeof r.questionId).toBe('string')
    }
  })
})

// ---------------------------------------------------------------------------
// Real content: invariants every valid bank must satisfy
// ---------------------------------------------------------------------------

const CONTENT_DIR = fileURLToPath(new URL('../../src/content/questions/', import.meta.url))
const REAL_QUESTIONS: readonly QuestionFile[] = readdirSync(CONTENT_DIR)
  .filter((f) => f.toLowerCase().endsWith('.json'))
  .sort()
  .map((f) => JSON.parse(readFileSync(join(CONTENT_DIR, f), 'utf8').replace(/^﻿/, '')) as QuestionFile)

describe('real content files', () => {
  it(`there are at least ${ROUNDS_PER_GAME} files and each one passes the validator`, () => {
    expect(REAL_QUESTIONS.length).toBeGreaterThanOrEqual(ROUNDS_PER_GAME)
    for (const q of REAL_QUESTIONS) expect(validateQuestionFile(q).errors, q.id).toEqual([])
  })

  for (const q of REAL_QUESTIONS) {
    describe(q.id, () => {
      it('indexes without throwing, with every answer reachable and ambiguous keys disjoint from the lookup', () => {
        const idx = getAnswerIndex(q)
        expect(idx.answersById.size).toBe(q.answers.length)
        expect(idx.lookup.size).toBeGreaterThanOrEqual(q.answers.length)
        for (const id of idx.lookup.values()) expect(idx.answersById.has(id), id).toBe(true)
        for (const key of idx.ambiguous.keys()) expect(idx.lookup.has(key), key).toBe(false)
        expect(idx.ambiguous.size).toBe(q.ambiguousAliases?.length ?? 0)
      })

      it('recognizes every display name as written, upper-cased, and without accents, with its own tier and points', () => {
        const idx = getAnswerIndex(q)
        for (const a of q.answers) {
          const expected = { kind: 'recognized', answerId: a.id, displayName: a.displayName, tier: a.tier, points: a.points }
          expect(matchAnswer(idx, a.displayName), a.id).toEqual(expected)
          expect(matchAnswer(idx, a.displayName.toUpperCase()), `${a.id} upper`).toEqual(expected)
          expect(matchAnswer(idx, unaccented(a.displayName)), `${a.id} unaccented`).toEqual(expected)
          expect(matchAnswer(idx, ` ${a.displayName}\n`), `${a.id} padded`).toEqual(expected)
        }
      })

      it('recognizes every alias as its owning answer', () => {
        const idx = getAnswerIndex(q)
        for (const a of q.answers) {
          for (const alias of a.aliases) {
            expect(matchAnswer(idx, alias), `${a.id} <- ${JSON.stringify(alias)}`).toMatchObject({ kind: 'recognized', answerId: a.id })
            expect(matchAnswer(idx, unaccented(alias).toLowerCase()), `${a.id} <- ${JSON.stringify(alias)} plain`).toMatchObject({
              kind: 'recognized',
              answerId: a.id,
            })
          }
        }
      })

      it('returns ambiguous for every ambiguous alias, with candidates in answerIds order and the hint verbatim', () => {
        const idx = getAnswerIndex(q)
        for (const entry of q.ambiguousAliases ?? []) {
          for (const text of [entry.alias, entry.alias.toUpperCase(), ` ${entry.alias}! `]) {
            const result = ambiguous(matchAnswer(idx, text))
            expect(result.candidates.map((c) => c.answerId), JSON.stringify(text)).toEqual(entry.answerIds)
            for (const c of result.candidates) expect(c.displayName).toBe(idx.answersById.get(c.answerId)?.displayName)
            if (entry.hint !== undefined) expect(result.hint).toBe(entry.hint)
            else expect(result.hint).toMatch(/^Could be .+\. Be more specific\.$/)
          }
        }
      })

      it('does not recognize an adjacent-letter transposition of a display name as that answer (no fuzzy matching)', () => {
        const idx = getAnswerIndex(q)
        let checked = 0
        for (const a of q.answers) {
          const typo = transposeInside(a.displayName)
          if (typo === null || normalizeAnswer(typo, idx.normalization) === normalizeAnswer(a.displayName, idx.normalization)) continue
          checked++
          const result = matchAnswer(idx, typo)
          if (result.kind === 'recognized') expect(result.answerId, `${JSON.stringify(typo)} must not match ${a.id}`).not.toBe(a.id)
        }
        expect(checked).toBeGreaterThan(0)
      })
    })
  }
})
