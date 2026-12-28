import { describe, expect, it } from 'vitest'
import { getQuestion, QUESTIONS } from '../../src/content'
import {
  createAttempt, currentRound, getAnswerIndex, isTypoCorrection, matchAnswer, matchSubmission,
  parseAttempt, ROUND_MS, serializeAttempt, startRound, submitAnswer, SUBMIT_GRACE_MS, totalPoints,
} from '../../src/engine'
import { answer, FILLERS, makeQuestion } from '../fixtures/questions'

function play(id: string, typed: string, now = 1) {
  const question = getQuestion(id)
  const game = createAttempt([question, ...FILLERS], { id: 'spell', now: 0, rng: () => 0.99 })
  return submitAnswer(startRound(game, 0), getQuestion, typed, now)
}

describe('spelling correction during grading', () => {
  it.each([
    ['chemical-elements', 'Oxigen', 'Oxygen'],
    ['chemical-elements', 'Oxygne', 'Oxygen'],
    ['chemical-elements', 'FLÓURINE!', 'Fluorine'],
    ['shakespeare-plays', 'Mcbeth', 'Macbeth'],
    ['us-states', 'Floridia', 'Florida'],
    ['us-states', 'Missisipi', 'Mississippi'],
    ['us-states', 'Califronia', 'California'],
    ['pixar-features', 'Monsters Universty', 'Monsters University'],
    ['pixar-features', 'Ratatouile', 'Ratatouille'],
    ['pixar-features', 'Tyo Story 2', 'Toy Story 2'],
    ['best-picture-winners', 'Forest Gump', 'Forrest Gump'],
    ['us-presidents', 'Barak Obama', 'Barack Obama'],
  ])('credits %s / %s with the canonical tier and score for %s', (id, typed, expected) => {
    const q = getQuestion(id)
    const exact = matchAnswer(getAnswerIndex(q), expected)
    expect(exact.kind).toBe('recognized')
    const { result, attempt } = play(id, ' ' + typed + ' ')
    expect(result).toEqual(exact)
    const round = currentRound(attempt)
    expect(round).toMatchObject({ outcome: 'recognized', submittedText: typed, displayName: expected })
    expect(isTypoCorrection(round, q)).toBe(true)
    expect(isTypoCorrection(currentRound(parseAttempt(serializeAttempt(attempt))!), q)).toBe(true)
  })

  it('gives every exact answer, alias and clarification priority and flags only annotated misspellings', () => {
    for (const q of QUESTIONS) {
      const index = getAnswerIndex(q)
      for (const { displayName, aliases } of q.answers) {
        for (const spelling of [displayName, ...aliases]) {
          const input = ' ' + spelling.toUpperCase() + '! '
          const { result, attempt } = play(q.id, input)
          expect(result, spelling).toEqual(matchAnswer(index, displayName))
          expect(isTypoCorrection(currentRound(attempt), q), spelling).toBe(q.typoAliases?.includes(spelling) ?? false)
        }
      }
      for (const { alias } of q.ambiguousAliases ?? []) {
        const { attempt, result } = play(q.id, alias)
        expect(result, alias).toEqual(matchAnswer(index, alias))
        expect(currentRound(attempt).status).toBe('active')
      }
      for (const term of q.typoExclusions ?? []) {
        expect(matchSubmission(index, term.toUpperCase() + '!'), term).toEqual({ kind: 'unrecognized' })
      }
    }
  })

  it.each([
    ['african-countries', 'Nigeri'], // Niger and Nigeria
    ['african-countries', 'ambia'], // Zambia and Gambia
    ['us-states', 'Nouth Dakota'],
    ['us-states', 'CX'],
    ['chemical-elements', 'A1'],
    ['chemical-elements', 'Enon'], // Neon and Xenon
    ['greek-alphabet', 'Teta'], // Beta, Zeta and Theta
    ['chemical-elements', 'California'],
    ['chemical-elements', 'carbondioxide'],
    ['chemical-elements', 'Oxgn'],
    ['chemical-elements', 'Oxygen gas'],
    ['chemical-elements', 'Oxygen'.repeat(1000)],
    ['eu-members', 'Iceland'],
    ['us-presidents', 'George X Bush'],
    ['pixar-features', 'Cars 4'],
    ['pixar-features', 'Inside Out 3'],
    ['pixar-features', 'Toy Story Six'],
    ['pixar-features', 'Monsters 2'],
    ['shakespeare-plays', 'Henry VII'],
    ['shakespeare-plays', 'Edward II'],
    ['proteinogenic-amino-acids', 'D-lysine'],
    ['african-countries', 'South America'],
  ])('leaves %s / %s unrecognized', (id, typed) => {
    const { result, attempt } = play(id, typed)
    expect(result).toEqual({ kind: 'unrecognized' })
    expect(totalPoints(attempt)).toBe(0)
    expect(isTypoCorrection(currentRound(attempt), getQuestion(id))).toBe(false)
  })

  it('treats ties between aliases of one answer as one match, but never guesses past ambiguity', () => {
    const q = makeQuestion({
      id: 'example',
      answers: [answer('color', 'Color', 'uncommon', ['Colour']), answer('other', 'Other', 'familiar')],
    })
    expect(matchSubmission(getAnswerIndex(q), 'Colur')).toMatchObject({ answerId: 'color' })
    const unclear = { ...q, ambiguousAliases: [{ alias: 'Colar', answerIds: ['color', 'other'] }] }
    expect(matchSubmission(getAnswerIndex(unclear), 'Colur')).toEqual({ kind: 'unrecognized' })
  })

  it('does not correct a second mistake against an explicitly misspelled alias', () => {
    const q = makeQuestion({
      id: 'example', answers: [answer('gandhi', 'Gandhi', 'uncommon', ['Ghandi'])], typoAliases: ['Ghandi'],
    })
    expect(matchSubmission(getAnswerIndex(q), 'Ghandy')).toEqual({ kind: 'unrecognized' })
  })

  it('honours the same deadline, grace and single finalization as an exact answer', () => {
    const end = ROUND_MS + SUBMIT_GRACE_MS
    const { attempt } = play('chemical-elements', 'Oxigen', end)
    expect(totalPoints(attempt)).toBe(10)
    const duplicate = submitAnswer(attempt, getQuestion, 'Oganesson', end)
    expect(duplicate.attempt).toBe(attempt)
    expect(duplicate.result.kind).toBe('already-finalized')
    const late = play('chemical-elements', 'Oxigen', end + 1)
    expect(late.result.kind).toBe('late')
    expect(totalPoints(late.attempt)).toBe(0)
  })
})
