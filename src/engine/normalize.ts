import type { NormalizationOptions } from './types'

// Normalization is deliberately conservative: it only removes differences that
// cannot change which answer a player meant (case, spacing, accents,
// apostrophes, punctuation, "&" vs "and", and optionally a leading article).
// Spelling correction is a separate pass after a miss in the exact index.

const COMBINING_MARKS = /[̀-ͯ]/g
const APOSTROPHES = /['‘’ʼ`´]/g
const NON_ALNUM = /[^a-z0-9]+/g
const LEADING_ARTICLE = /^(?:the|a|an) /

// Latin letters that NFKD does not decompose, mapped to plain ASCII.
const SPECIAL_LETTERS: ReadonlyArray<[RegExp, string]> = [
  [/ß/g, 'ss'], // sharp s
  [/æ/g, 'ae'], // ae ligature
  [/œ/g, 'oe'], // oe ligature
  [/ø/g, 'o'], // o with stroke
  [/đ/g, 'd'], // d with stroke
  [/ł/g, 'l'], // l with stroke
  [/þ/g, 'th'], // thorn
]

/**
 * Normalize player input or an alias to its comparison key.
 *
 * Steps, in order:
 * 1. Remove apostrophes entirely (King's -> kings, d'Ivoire -> divoire). This runs
 *    before NFKD because NFKD turns the acute accent (U+00B4, what a dead-key
 *    keyboard produces for a lone apostrophe) into a space plus a combining mark,
 *    which would split the word ("D´Angelo" -> "d angelo" instead of "dangelo").
 * 2. Unicode NFKD, then strip combining marks (e-acute -> e).
 * 3. Lower-case; map a few Latin letters that have no decomposition (sharp s -> ss).
 * 4. Remove apostrophes again: some only appear through NFKD (fullwidth U+FF07 -> ').
 * 5. Replace "&" with " and ".
 * 6. Replace every other non-alphanumeric run with a single space; trim.
 * 7. If `stripLeadingArticles`, drop a leading "the ", "a " or "an ".
 */
export function normalizeAnswer(raw: string, opts: NormalizationOptions = {}): string {
  let s = raw.replace(APOSTROPHES, '').normalize('NFKD').replace(COMBINING_MARKS, '').toLowerCase()
  for (const [re, rep] of SPECIAL_LETTERS) s = s.replace(re, rep)
  s = s.replace(APOSTROPHES, '')
  s = s.replace(/&/g, ' and ')
  s = s.replace(NON_ALNUM, ' ').trim()
  if (opts.stripLeadingArticles) s = s.replace(LEADING_ARTICLE, '')
  return s
}
