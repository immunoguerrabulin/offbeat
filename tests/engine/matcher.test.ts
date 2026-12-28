import { describe, expect, it } from 'vitest'
import { buildAnswerIndex, getAnswerIndex, matchAnswer } from '../../src/engine/matcher'
import { validateQuestionFile } from '../../src/content/validate'
import { TIER_POINTS } from '../../src/engine/types'
import { PLANETS, PLAYS, PRESIDENTS, QUESTION_BANK, answer, clone, deepFreeze, makeQuestion } from '../fixtures/questions'

describe('fixtures', () => {
  it.each(QUESTION_BANK.map((q) => [q.id, q] as const))('%s obeys the content rules', (_id, q) => {
    expect(validateQuestionFile(q).errors).toEqual([])
  })
})

describe('buildAnswerIndex', () => {
  it('records the question id, version and the normalization it used', () => {
    const idx = buildAnswerIndex(PLAYS)
    expect(idx.questionId).toBe('plays')
    expect(idx.version).toBe(5)
    expect(idx.normalization).toEqual({ stripLeadingArticles: true })
    expect(buildAnswerIndex(PLANETS).normalization).toEqual({ stripLeadingArticles: false })
  })

  it('maps the normalized display name and every alias of every answer to its id', () => {
    const idx = buildAnswerIndex(PRESIDENTS)
    expect(idx.lookup.get('george h w bush')).toBe('george-h-w-bush')
    expect(idx.lookup.get('bush sr')).toBe('george-h-w-bush')
    expect(idx.lookup.get('bush 41')).toBe('george-h-w-bush')
    expect(idx.lookup.get('george hw bush')).toBe('george-h-w-bush')
    expect(idx.lookup.get('george w bush')).toBe('george-w-bush')
    expect(idx.lookup.get('dubya')).toBe('george-w-bush')
    expect(idx.lookup.get('lbj')).toBe('lyndon-b-johnson')
    expect(idx.lookup.get('abraham lincoln')).toBe('abraham-lincoln')
    const expectedKeys = PRESIDENTS.answers.reduce((n, a) => n + 1 + a.aliases.length, 0)
    expect(idx.lookup.size).toBe(expectedKeys)
    for (const id of idx.lookup.values()) expect(idx.answersById.has(id)).toBe(true)
  })

  it('exposes every answer by id', () => {
    const idx = buildAnswerIndex(PLANETS)
    expect(idx.answersById.size).toBe(PLANETS.answers.length)
    expect(idx.answersById.get('pluto')).toBe(PLANETS.answers.find((a) => a.id === 'pluto'))
  })

  it('strips leading articles from keys when the question asks for it', () => {
    const idx = buildAnswerIndex(PLAYS)
    expect(idx.lookup.get('tempest')).toBe('the-tempest')
    expect(idx.lookup.has('the tempest')).toBe(false)
    expect(idx.lookup.get('midsummer nights dream')).toBe('a-midsummer-nights-dream')
    expect(idx.lookup.get('alls well that ends well')).toBe('alls-well-that-ends-well')
    expect(idx.lookup.get('1 henry vi')).toBe('henry-vi-part-1')
  })

  it('keeps leading articles when the option is off', () => {
    const q = makeQuestion({ id: 'articles-off', answers: [answer('the-thing', 'The Thing', 'familiar')] })
    const idx = buildAnswerIndex(q)
    expect(idx.lookup.has('the thing')).toBe(true)
    expect(idx.lookup.has('thing')).toBe(false)
  })

  it('indexes ambiguous aliases by normalized key, disjoint from the lookup', () => {
    const idx = buildAnswerIndex(PRESIDENTS)
    expect(idx.ambiguous.size).toBe(2)
    expect(idx.ambiguous.get('bush')).toBe(PRESIDENTS.ambiguousAliases?.[0])
    expect(idx.ambiguous.get('johnson')).toBe(PRESIDENTS.ambiguousAliases?.[1])
    for (const key of idx.ambiguous.keys()) expect(idx.lookup.has(key)).toBe(false)
    expect(buildAnswerIndex(PLANETS).ambiguous.size).toBe(0)
    expect(buildAnswerIndex(PLAYS).ambiguous.has('henry vi')).toBe(true)
  })

  it('tolerates an alias that repeats the display name of the same answer', () => {
    const q = makeQuestion({
      id: 'redundant',
      answers: [answer('aluminium', 'Aluminium', 'uncommon', ['aluminium', 'ALUMINIUM', 'Al'])],
    })
    const idx = buildAnswerIndex(q)
    expect(idx.lookup.size).toBe(2)
    expect(idx.lookup.get('aluminium')).toBe('aluminium')
    expect(idx.lookup.get('al')).toBe('aluminium')
  })

  it('throws, naming both answers, when two answers would share a key', () => {
    const q = makeQuestion({
      id: 'collision',
      answers: [
        answer('republic-of-the-congo', 'Republic of the Congo', 'uncommon', ['Congo']),
        answer('dr-congo', 'Democratic Republic of the Congo', 'uncommon', ['DR Congo', 'congo']),
      ],
    })
    expect(() => buildAnswerIndex(q)).toThrow(/republic-of-the-congo/)
    expect(() => buildAnswerIndex(q)).toThrow(/dr-congo/)
    expect(() => buildAnswerIndex(q)).toThrow(/"congo"/)
  })

  it('throws when two answers collide only after normalization', () => {
    const q = makeQuestion({
      id: 'collision-normalized',
      answers: [answer('kings-men', "King's Men", 'familiar'), answer('kings-men-2', 'Kings Men', 'obscure')],
    })
    expect(() => buildAnswerIndex(q)).toThrow(/kings-men-2/)
  })

  it('throws when an ambiguous alias is also an answer key', () => {
    const q = makeQuestion({
      id: 'ambiguous-clash',
      answers: [answer('george-w-bush', 'George W. Bush', 'familiar', ['Bush']), answer('george-h-w-bush', 'George H. W. Bush', 'uncommon')],
      ambiguousAliases: [{ alias: 'bush', answerIds: ['george-w-bush', 'george-h-w-bush'] }],
    })
    expect(() => buildAnswerIndex(q)).toThrow(/ambiguous alias "bush"/)
    expect(() => buildAnswerIndex(q)).toThrow(/george-w-bush/)
  })

  it('throws when an ambiguous entry references an unknown answer id', () => {
    const q = makeQuestion({
      id: 'ambiguous-unknown',
      answers: [answer('a', 'Alpha', 'familiar'), answer('b', 'Beta', 'familiar')],
      ambiguousAliases: [{ alias: 'Greek', answerIds: ['a', 'zeta'] }],
    })
    expect(() => buildAnswerIndex(q)).toThrow(/unknown answer id "zeta"/)
  })

  it('throws when an ambiguous alias is listed twice', () => {
    const q = makeQuestion({
      id: 'ambiguous-twice',
      answers: [answer('a', 'Alpha', 'familiar'), answer('b', 'Beta', 'familiar')],
      ambiguousAliases: [
        { alias: 'Greek', answerIds: ['a', 'b'] },
        { alias: 'GREEK!', answerIds: ['a', 'b'] },
      ],
    })
    expect(() => buildAnswerIndex(q)).toThrow(/listed twice/)
  })

  it('throws when a display name, alias or ambiguous alias normalizes to nothing', () => {
    const blankAlias = makeQuestion({ id: 'blank-alias', answers: [answer('a', 'Alpha', 'familiar', ['...'])] })
    expect(() => buildAnswerIndex(blankAlias)).toThrow(/normalizes to an empty string/)
    const blankName = makeQuestion({ id: 'blank-name', answers: [answer('a', '!!!', 'familiar')] })
    expect(() => buildAnswerIndex(blankName)).toThrow(/normalizes to an empty string/)
    const blankAmbiguous = makeQuestion({
      id: 'blank-ambiguous',
      answers: [answer('a', 'Alpha', 'familiar'), answer('b', 'Beta', 'familiar')],
      ambiguousAliases: [{ alias: ' - ', answerIds: ['a', 'b'] }],
    })
    expect(() => buildAnswerIndex(blankAmbiguous)).toThrow(/normalizes to an empty string/)
  })

  it('throws on duplicate answer ids', () => {
    const q = makeQuestion({ id: 'dup-ids', answers: [answer('a', 'Alpha', 'familiar'), answer('a', 'Beta', 'familiar')] })
    expect(() => buildAnswerIndex(q)).toThrow(/duplicate answer id "a"/)
  })

  it('does not mutate the question', () => {
    const frozen = deepFreeze(clone(PRESIDENTS))
    expect(() => buildAnswerIndex(frozen)).not.toThrow()
    expect(frozen).toEqual(PRESIDENTS)
  })
})

describe('getAnswerIndex', () => {
  it('caches one index per question object', () => {
    const a = getAnswerIndex(PLANETS)
    expect(getAnswerIndex(PLANETS)).toBe(a)
    expect(getAnswerIndex(clone(PLANETS))).not.toBe(a)
    expect(buildAnswerIndex(PLANETS)).not.toBe(a)
    expect(getAnswerIndex(PRESIDENTS).questionId).toBe('presidents')
  })
})

describe('matchAnswer', () => {
  const planets = buildAnswerIndex(PLANETS)
  const presidents = buildAnswerIndex(PRESIDENTS)
  const plays = buildAnswerIndex(PLAYS)

  it('returns empty for blank or punctuation-only input', () => {
    for (const text of ['', '   ', '...', '!?', '\n\t', '"', '-- --']) {
      expect(matchAnswer(planets, text)).toEqual({ kind: 'empty' })
    }
  })

  it('treats a non-string input as empty instead of throwing', () => {
    expect(matchAnswer(planets, undefined as unknown as string)).toEqual({ kind: 'empty' })
    expect(matchAnswer(planets, null as unknown as string)).toEqual({ kind: 'empty' })
  })

  it('recognizes a display name regardless of case, spacing and punctuation', () => {
    const expected = { kind: 'recognized', answerId: 'neptune', displayName: 'Neptune', tier: 'uncommon', points: 50 }
    expect(matchAnswer(planets, 'Neptune')).toEqual(expected)
    expect(matchAnswer(planets, '  NEPTUNE ')).toEqual(expected)
    expect(matchAnswer(planets, 'neptune.')).toEqual(expected)
    expect(matchAnswer(presidents, 'george h.w. bush')).toEqual({
      kind: 'recognized',
      answerId: 'george-h-w-bush',
      displayName: 'George H. W. Bush',
      tier: 'less-obvious',
      points: 30,
    })
  })

  it('recognizes an alias and reports the canonical display name, tier and points', () => {
    expect(matchAnswer(planets, 'terra')).toEqual({ kind: 'recognized', answerId: 'earth', displayName: 'Earth', tier: 'familiar', points: 10 })
    expect(matchAnswer(planets, '134340 pluto')).toEqual({ kind: 'recognized', answerId: 'pluto', displayName: 'Pluto', tier: 'obscure', points: 75 })
    expect(matchAnswer(presidents, 'LBJ')).toMatchObject({ kind: 'recognized', answerId: 'lyndon-b-johnson', points: TIER_POINTS['less-obvious'] })
    expect(matchAnswer(presidents, 'Dubya')).toMatchObject({ kind: 'recognized', answerId: 'george-w-bush' })
  })

  it('applies the same normalization to input as to keys (apostrophes, accents, &)', () => {
    expect(matchAnswer(plays, 'All’s Well That Ends Well')).toMatchObject({ kind: 'recognized', answerId: 'alls-well-that-ends-well' })
    expect(matchAnswer(plays, 'a midsummer night’s dream')).toMatchObject({ kind: 'recognized', answerId: 'a-midsummer-nights-dream' })
    expect(matchAnswer(plays, 'Hámlet')).toMatchObject({ kind: 'recognized', answerId: 'hamlet' })
  })

  it('strips a leading article from the input only for questions that ask for it', () => {
    expect(matchAnswer(plays, 'The Tempest')).toMatchObject({ kind: 'recognized', answerId: 'the-tempest' })
    expect(matchAnswer(plays, 'tempest')).toMatchObject({ kind: 'recognized', answerId: 'the-tempest' })
    expect(matchAnswer(plays, 'a Tempest')).toMatchObject({ kind: 'recognized', answerId: 'the-tempest' })
    const off = buildAnswerIndex(makeQuestion({ id: 'articles-off', answers: [answer('the-thing', 'The Thing', 'familiar')] }))
    expect(matchAnswer(off, 'The Thing').kind).toBe('recognized')
    expect(matchAnswer(off, 'Thing').kind).toBe('unrecognized')
    expect(matchAnswer(planets, 'The Earth').kind).toBe('unrecognized')
  })

  it('returns ambiguous with the content hint and candidates in answerIds order', () => {
    const expected = {
      kind: 'ambiguous',
      candidates: [
        { answerId: 'george-h-w-bush', displayName: 'George H. W. Bush' },
        { answerId: 'george-w-bush', displayName: 'George W. Bush' },
      ],
      hint: 'Which Bush? Add a first name.',
    }
    expect(matchAnswer(presidents, 'Bush')).toEqual(expected)
    expect(matchAnswer(presidents, '  bush! ')).toEqual(expected)
  })

  it('generates "X or Y" when the entry has no hint', () => {
    expect(matchAnswer(presidents, 'johnson')).toEqual({
      kind: 'ambiguous',
      candidates: [
        { answerId: 'andrew-johnson', displayName: 'Andrew Johnson' },
        { answerId: 'lyndon-b-johnson', displayName: 'Lyndon B. Johnson' },
      ],
      hint: 'Could be Andrew Johnson or Lyndon B. Johnson. Be more specific.',
    })
  })

  it('generates "X, Y or Z" for three candidates', () => {
    const result = matchAnswer(plays, 'henry vi')
    expect(result.kind).toBe('ambiguous')
    if (result.kind !== 'ambiguous') throw new Error('unreachable')
    expect(result.candidates.map((c) => c.answerId)).toEqual(['henry-vi-part-1', 'henry-vi-part-2', 'henry-vi-part-3'])
    expect(result.hint).toBe('Could be Henry VI, Part 1, Henry VI, Part 2 or Henry VI, Part 3. Be more specific.')
  })

  it('falls back to the generated hint when the hint is blank', () => {
    const idx = buildAnswerIndex(
      makeQuestion({
        id: 'blank-hint',
        answers: [answer('a', 'Alpha', 'familiar'), answer('b', 'Beta', 'familiar')],
        ambiguousAliases: [{ alias: 'Greek', answerIds: ['b', 'a'], hint: '   ' }],
      }),
    )
    expect(matchAnswer(idx, 'greek')).toMatchObject({ kind: 'ambiguous', hint: 'Could be Beta or Alpha. Be more specific.' })
  })

  it('never recognizes an ambiguous term as a single answer', () => {
    expect(presidents.lookup.has('bush')).toBe(false)
    expect(matchAnswer(presidents, 'Bush').kind).toBe('ambiguous')
    expect(matchAnswer(presidents, 'Bush Sr').kind).toBe('recognized')
  })

  it('returns unrecognized for anything not in the bank, with no fuzzy matching', () => {
    expect(matchAnswer(planets, 'Venus')).toEqual({ kind: 'unrecognized' })
    expect(matchAnswer(planets, 'Neptun')).toEqual({ kind: 'unrecognized' })
    expect(matchAnswer(planets, 'Neptune Jupiter')).toEqual({ kind: 'unrecognized' })
    expect(matchAnswer(presidents, 'Bush Senior')).toEqual({ kind: 'unrecognized' })
    expect(matchAnswer(plays, 'Henry V')).toEqual({ kind: 'unrecognized' })
  })

  it('returns a fresh result object on every call', () => {
    expect(matchAnswer(planets, 'Mars')).not.toBe(matchAnswer(planets, 'Mars'))
    expect(matchAnswer(presidents, 'Bush')).not.toBe(matchAnswer(presidents, 'Bush'))
  })
})
