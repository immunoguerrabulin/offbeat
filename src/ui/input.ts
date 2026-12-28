// Input hygiene the engine delegated to the interface (engine note 6). This is
// sanitation, not grading: nothing here decides whether an answer is right.

/**
 * Invisible format characters (Unicode category Cf): zero-width space / joiner /
 * non-joiner, word joiner, byte-order mark, soft hyphen. Some keyboards and most
 * copy-paste paths insert them inside a word, where the engine's normalizer would
 * read them as a word break and fail to recognize a correct answer.
 */
const FORMAT_CHARS = /\p{Cf}/gu
const LETTER_OR_DIGIT = /[\p{L}\p{N}]/u

/** The player's text without invisible format characters. */
export function stripFormatChars(text: string): string {
  return text.replace(FORMAT_CHARS, '')
}

/**
 * What the engine should grade. Input with no letter or digit at all (a lone "&",
 * which the normalizer would turn into "and", or bare punctuation) becomes '' so
 * the engine reports 'empty' and the round stays open instead of being consumed.
 */
export function sanitizeInput(text: string): string {
  const cleaned = stripFormatChars(text)
  return LETTER_OR_DIGIT.test(cleaned) ? cleaned : ''
}
