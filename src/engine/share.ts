import type { AttemptState, RoundState, Tier } from './types'
import { totalPoints } from './game'

// Spoiler-free summary for sharing: no prompt, answer, question id or typed
// text ever appears here, only the tier reached in each round.

/** One emoji per tier. Each is a single code point so the glyph line can be measured with Array.from. */
export const TIER_GLYPHS: Readonly<Record<Tier, string>> = {
  familiar: '🟩',
  'less-obvious': '🟦',
  uncommon: '🟪',
  obscure: '🟧',
  exceptional: '⭐',
}

/** Used for unrecognized, skipped, timed-out and not-yet-played rounds. */
export const ZERO_GLYPH = '⬛'

export const SHARE_TITLE = 'Offbeat - Practice'

/** The glyph for one round: its tier's glyph when recognized, otherwise ZERO_GLYPH. */
export function roundGlyph(round: RoundState): string {
  if (round.status === 'finalized' && round.outcome === 'recognized' && round.tier !== null) {
    return TIER_GLYPHS[round.tier]
  }
  return ZERO_GLYPH
}

/**
 * Three lines: title, "<total> pts", and one glyph per round in play order.
 * Works for an unfinished attempt too (unplayed rounds show ZERO_GLYPH).
 */
export function buildShareText(attempt: AttemptState): string {
  const glyphs = attempt.rounds.map(roundGlyph).join('')
  return [SHARE_TITLE, `${totalPoints(attempt)} pts`, glyphs].join('\n')
}
