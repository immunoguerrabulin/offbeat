import type { RoundState } from '../engine'

/** The player-facing outcome of a finalized round. Never the word "wrong". */
export function outcomeLabel(round: RoundState): string {
  switch (round.outcome) {
    case 'recognized':
      return round.displayName ?? ''
    case 'unrecognized':
      return 'Not in our answer bank'
    case 'skipped':
      return 'Skipped'
    case 'timed-out':
      return "Time's up"
    case null:
      return ''
  }
}

/** "+50 pts" for a scoring round, "0 pts" otherwise. */
export function pointsLabel(points: number): string {
  return points > 0 ? `+${points} pts` : '0 pts'
}

/** Longest echo of the player's own text ("You wrote ...", the recap). State and storage keep the full text. */
export const QUOTE_MAX_CHARS = 60

/**
 * The player's text as quoted on screen: at most `max` characters (code points, so an
 * emoji is never cut in half), then an ellipsis. Shorter text is returned unchanged.
 */
export function truncateQuote(text: string, max: number = QUOTE_MAX_CHARS): string {
  const chars = Array.from(text)
  if (chars.length <= max) return text
  return `${chars.slice(0, max).join('').trimEnd()}…`
}
