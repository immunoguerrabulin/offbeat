import { describe, expect, it } from 'vitest'
import { SHARE_TITLE, TIER_GLYPHS, ZERO_GLYPH, buildShareText, roundGlyph } from '../../src/engine/share'
import { currentRound, skipRound, startRound, submitAnswer, totalPoints } from '../../src/engine/game'
import { ROUNDS_PER_GAME, TIERS } from '../../src/engine/types'
import type { AttemptState } from '../../src/engine/types'
import { BANK_BY_ID, PLANETS, QUESTION_BANK, T0, deepFreeze } from '../fixtures/questions'
import { FULL_GAME_SCRIPT, attemptStartingWith, completedAttempt, freshAttempt, playRounds } from '../fixtures/attempts'

const codePoints = (s: string) => Array.from(s)

describe('glyphs', () => {
  it('has one single-code-point glyph per tier, all distinct from each other and from ZERO_GLYPH', () => {
    const glyphs = TIERS.map((t) => TIER_GLYPHS[t])
    expect(glyphs).toHaveLength(5)
    for (const g of [...glyphs, ZERO_GLYPH]) expect(codePoints(g)).toHaveLength(1)
    expect(new Set([...glyphs, ZERO_GLYPH]).size).toBe(6)
  })

  it('maps a recognized round to its tier glyph and everything else to ZERO_GLYPH', () => {
    const complete = completedAttempt()
    for (const round of complete.rounds) {
      if (round.outcome === 'recognized' && round.tier !== null) expect(roundGlyph(round)).toBe(TIER_GLYPHS[round.tier])
      else expect(roundGlyph(round)).toBe(ZERO_GLYPH)
    }
    const fresh = freshAttempt()
    expect(roundGlyph(currentRound(fresh))).toBe(ZERO_GLYPH)
  })
})

describe('buildShareText', () => {
  it('is three lines: title, total points, and exactly ROUNDS_PER_GAME glyphs', () => {
    const complete = completedAttempt()
    const text = buildShareText(complete)
    const lines = text.split('\n')
    expect(lines).toHaveLength(3)
    expect(lines[0]).toBe('Offbeat - Practice')
    expect(lines[0]).toBe(SHARE_TITLE)
    expect(lines[1]).toBe(`${totalPoints(complete)} pts`)
    expect(lines[1]).toBe('235 pts')
    expect(codePoints(lines[2] ?? '')).toHaveLength(ROUNDS_PER_GAME)
    expect(text.endsWith('\n')).toBe(false)
  })

  it('shows the tier glyph of every recognized round in round order and ZERO_GLYPH otherwise', () => {
    const complete = completedAttempt()
    const expected = [
      TIER_GLYPHS.familiar,
      TIER_GLYPHS.exceptional,
      ZERO_GLYPH,
      TIER_GLYPHS.uncommon,
      ZERO_GLYPH,
      ZERO_GLYPH,
      TIER_GLYPHS.obscure,
    ].join('')
    expect(buildShareText(complete).split('\n')[2]).toBe(expected)
  })

  it('renders a fresh attempt as 0 pts and seven ZERO_GLYPHs', () => {
    expect(buildShareText(freshAttempt())).toBe(`${SHARE_TITLE}\n0 pts\n${ZERO_GLYPH.repeat(ROUNDS_PER_GAME)}`)
  })

  it('renders not-yet-played rounds of an in-progress attempt as ZERO_GLYPH', () => {
    const partial = playRounds(freshAttempt(), FULL_GAME_SCRIPT.slice(0, 2))
    const lines = buildShareText(partial).split('\n')
    expect(lines[1]).toBe('110 pts')
    expect(lines[2]).toBe(`${TIER_GLYPHS.familiar}${TIER_GLYPHS.exceptional}${ZERO_GLYPH.repeat(ROUNDS_PER_GAME - 2)}`)
    const active = deepFreeze(startRound(partial, T0 + 500_000))
    expect(buildShareText(active)).toBe(buildShareText(partial))
  })

  it('leaks nothing: no prompt, answer, question id, attempt id or typed text', () => {
    const attempt0 = attemptStartingWith(PLANETS, 'secret-attempt-id')
    const started = deepFreeze(startRound(attempt0, T0))
    const typed = 'NEPTUNE typed by player'
    const submitted = deepFreeze(submitAnswer(started, BANK_BY_ID, typed, T0 + 1_000).attempt)
    expect(currentRound(submitted).outcome).toBe('unrecognized')
    const text = buildShareText(submitted)
    for (const forbidden of [typed, 'neptune', 'NEPTUNE', 'planets', 'secret-attempt-id', PLANETS.prompt]) {
      expect(text).not.toContain(forbidden)
    }
    const complete = completedAttempt()
    const shared = buildShareText(complete).toLowerCase()
    for (const round of complete.rounds) {
      const q = BANK_BY_ID.get(round.questionId)
      expect(q).toBeDefined()
      expect(shared).not.toContain(round.questionId.toLowerCase())
      expect(shared).not.toContain((q as NonNullable<typeof q>).prompt.toLowerCase())
      if (round.submittedText) expect(shared).not.toContain(round.submittedText.toLowerCase())
      if (round.displayName) expect(shared).not.toContain(round.displayName.toLowerCase())
      if (round.answerId) expect(shared).not.toContain(round.answerId.toLowerCase())
    }
    for (const q of QUESTION_BANK) {
      expect(shared).not.toContain(q.id)
      for (const a of q.answers) expect(shared).not.toContain(a.displayName.toLowerCase())
    }
    expect(shared).not.toContain(complete.id.toLowerCase())
  })

  it('contains only the title, digits and glyphs', () => {
    const complete = completedAttempt()
    const text = buildShareText(complete)
    const allowed = new Set([...codePoints(SHARE_TITLE), ...codePoints(' pts\n0123456789'), ZERO_GLYPH, ...TIERS.map((t) => TIER_GLYPHS[t])])
    for (const cp of codePoints(text)) expect(allowed.has(cp)).toBe(true)
  })

  it('does not mutate the attempt', () => {
    const complete: AttemptState = completedAttempt()
    const before = JSON.stringify(complete)
    buildShareText(complete)
    const skipped = skipRound(complete, T0)
    expect(skipped).toBe(complete)
    expect(JSON.stringify(complete)).toBe(before)
  })
})
