import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { QUESTIONS } from '../../src/content'
import { buildAnswerIndex } from '../../src/engine/matcher'
import { matchSubmission } from '../../src/engine/spelling'
import { validateQuestionFile } from '../../src/content/validate'
import { answer, makeQuestion } from '../fixtures/questions'

const birds = makeQuestion({
  id: 'birds',
  normalization: { stripLeadingArticles: true },
  answers: [
    answer('blue', 'The Blue Bird', 'familiar', ['Bluebird', 'Blue Brd']),
    answer('red', 'The Red Bird', 'uncommon'),
  ],
  ambiguousAliases: [{ alias: 'Bird', answerIds: ['blue', 'red'] }],
})

describe('spelling annotations', () => {
  it('allows optional lists without changing the number of accepted names', () => {
    const original = validateQuestionFile(birds)
    expect(original.errors).toEqual([])
    for (const fields of [
      { typoAliases: [], typoExclusions: [] },
      { typoAliases: ['Blue Brd'], typoExclusions: ['Blue Jay'] },
    ]) {
      expect(validateQuestionFile({ ...birds, ...fields })).toEqual(original)
    }
  })

  for (const field of ['typoAliases', 'typoExclusions']) {
    it(`requires ${field} to be an array of nonempty, usable strings`, () => {
      expect(validateQuestionFile({ ...birds, [field]: 'word' }).errors).toEqual([`"${field}" must be an array`])
      const { errors } = validateQuestionFile({ ...birds, [field]: [42, ' ', '...'] })
      expect(errors).toEqual([
        `${field}[0] must be a non-empty string`,
        `${field}[1] must be a non-empty string`,
        `${field}[2] normalizes to an empty string`,
      ])
    })

    it(`rejects duplicates in ${field} using the question's normalization`, () => {
      const first = field === 'typoAliases' ? 'Blue Brd' : 'Blue Jay'
      const { errors } = validateQuestionFile({ ...birds, [field]: [first, `The ${first.toUpperCase()}!`] })
      expect(errors).toEqual([expect.stringContaining('listed twice')])
    })
  }

  it.each(['Blue Jay', 'Bird', 'blue brd'])('rejects %s unless listed verbatim as an alias', (term) => {
    const { errors } = validateQuestionFile({ ...birds, typoAliases: [term] })
    expect(errors).toEqual([expect.stringContaining('existing alias')])
  })

  it('protects display names even if also listed as redundant aliases', () => {
    const answers = [
      answer('blue', 'The Blue Bird', 'familiar', ['Blue Bird']),
      answer('red', 'Red Bird', 'uncommon'),
    ]
    const { errors } = validateQuestionFile({ ...birds, answers, typoAliases: ['Blue Bird'] })
    expect(errors).toEqual([expect.stringContaining('display name')])
  })

  it.each(['Red Bird', 'The Bluebird', 'blue-brd', 'The BÍRD!'])('rejects conflicting exclusion %s', (term) => {
    const { errors } = validateQuestionFile({ ...birds, typoAliases: ['Blue Brd'], typoExclusions: [term] })
    expect(errors).toEqual([expect.stringContaining('typoExclusions[0]')])
  })
})

describe('answers found by the check before publishing', () => {
  const bank = (id: string) => buildAnswerIndex(QUESTIONS.find((q) => q.id === id)!)
  it.each([
    ['best-picture-winners', 'Hamnet'],
    ['paris-2024-sports', 'Baseball'],
    ['paris-2024-sports', 'Hurling'],
    ['proteinogenic-amino-acids', 'Aspartame'],
    ['proteinogenic-amino-acids', 'Praline'],
    ['proteinogenic-amino-acids', 'Saline'],
    ['chemical-elements', 'Fluoride'],
    ['chemical-elements', 'Bromide'],
    ['chemical-elements', 'Fluorite'],
    ['chemical-elements', 'Chlorite'],
    ['nba-teams', 'Wings'],
    ['nba-teams', 'Ducks'],
    ['nba-teams', 'Bills'],
    ['chinese-zodiac', 'Donkey'],
  ])('%s: %s is a different thing, not a typo', (id, text) => {
    expect(matchSubmission(bank(id), text).kind).toBe('unrecognized')
  })
  it.each([
    ['crayola-24', 'Dandelion', 'dandelion'],
    ['crayola-24', 'Bluetiful', 'bluetiful'],
    ['canadian-provinces-territories', 'Northwest Territory', 'northwest-territories'],
    ['birthstones', 'Rubies', 'ruby'],
    ['birthstones', 'Opals', 'opal'],
    ['best-picture-winners', 'Silence of Lambs', 'silence-of-the-lambs'],
    ['best-picture-winners', 'Bridge over River Kwai', 'bridge-on-the-river-kwai'],
    ['best-picture-winners', 'Hamlet', 'hamlet'],
    ['chemical-elements', 'Flourine', 'fluorine'],
  ])('%s: %s is accepted', (id, text, answerId) => {
    expect(matchSubmission(bank(id), text)).toMatchObject({ kind: 'recognized', answerId })
  })
})

describe('the license that ships with the site', () => {
  it('is the project license', () => {
    expect(readFileSync('public/LICENSE.txt', 'utf8')).toBe(readFileSync('LICENSE', 'utf8'))
  })
})
