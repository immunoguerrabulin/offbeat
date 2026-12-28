// The player's own text is echoed in the result card ("You wrote ...") and the recap. The
// echo is capped on screen; state and storage keep the full text (see app.test.tsx).
import { describe, expect, it } from 'vitest'
import { QUOTE_MAX_CHARS, pointsLabel, truncateQuote } from '../../src/ui/labels'

describe('truncateQuote', () => {
  it('returns text of up to 60 characters unchanged', () => {
    expect(QUOTE_MAX_CHARS).toBe(60)
    expect(truncateQuote('')).toBe('')
    expect(truncateQuote('zzzz not a thing')).toBe('zzzz not a thing')
    const sixty = 'a'.repeat(QUOTE_MAX_CHARS)
    expect(truncateQuote(sixty)).toBe(sixty)
  })

  it('cuts longer text to 60 characters followed by an ellipsis (U+2026)', () => {
    const sixtyOne = 'b'.repeat(QUOTE_MAX_CHARS + 1)
    expect(truncateQuote(sixtyOne)).toBe(`${'b'.repeat(QUOTE_MAX_CHARS)}…`)
    const shown = truncateQuote('c'.repeat(500))
    expect(Array.from(shown)).toHaveLength(QUOTE_MAX_CHARS + 1)
    expect(shown.endsWith('…')).toBe(true)
    expect(shown).not.toContain('...')
  })

  it('counts code points, so an emoji at the cut is kept whole', () => {
    const star = '\u{1F7E9}' // one code point, two UTF-16 units
    expect(truncateQuote(star.repeat(QUOTE_MAX_CHARS))).toBe(star.repeat(QUOTE_MAX_CHARS))
    expect(truncateQuote(star.repeat(QUOTE_MAX_CHARS + 5))).toBe(`${star.repeat(QUOTE_MAX_CHARS)}…`)
  })

  it('does not leave a space in front of the ellipsis', () => {
    const spaced = `${'d'.repeat(QUOTE_MAX_CHARS - 1)} e f`
    expect(truncateQuote(spaced)).toBe(`${'d'.repeat(QUOTE_MAX_CHARS - 1)}…`)
  })

  it('honours a custom limit', () => {
    expect(truncateQuote('abcdef', 3)).toBe('abc…')
    expect(truncateQuote('abc', 3)).toBe('abc')
  })
})

describe('pointsLabel', () => {
  it('signs scoring rounds and spells out zero', () => {
    expect(pointsLabel(50)).toBe('+50 pts')
    expect(pointsLabel(0)).toBe('0 pts')
  })
})
