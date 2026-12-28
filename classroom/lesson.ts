import { normalizeAnswer } from '../src/engine/normalize'
import { ROUNDS_PER_GAME, TIER_POINTS, type QuestionFile } from '../src/engine/types'

const MAX_TEXT = 1_000_000
const MAX_LINE = 8_192
const MAX_ANSWER = 120 // Matches the student answer box.
const MAX_ERRORS = 100

export const DIFFICULTIES = ['easy', 'medium', 'hard'] as const
export type Difficulty = (typeof DIFFICULTIES)[number]

/** What a teacher sees about questions[i] when auditing a lesson. Students never receive it. */
export interface QuestionDetail {
  id: string
  /** The 1-based line of the row in the text given to parseLesson. */
  line: number
  difficulty: Difficulty | null
  /** The comment lines directly above the row, or '' when there are none. */
  note: string
}

const LEVELS = DIFFICULTIES.join('|')
const SEPARATOR = /[\t|]/
const TAG = new RegExp(String.raw`\[\s*(${LEVELS})\s*\]`, 'gi')
// One or more tags at the start of a cell, with the spaces after each.
const TAG_RUN = new RegExp(String.raw`^(?:\[\s*(?:${LEVELS})\s*\]\s*)+`, 'i')
// A cell that holds tags and nothing else.
const TAG_CELL = new RegExp(TAG_RUN.source + '$', 'i')
const COLUMN_VALUE = new RegExp(String.raw`^(?:\[\s*(${LEVELS})\s*\]|(${LEVELS}))$`, 'i')
const COLUMN_NAME = /^(?:difficulty|level)$/i
// A header cell that reads like a rating column but is not named exactly Difficulty or Level.
const RATING_NAME = /^\W*(?:difficult|level|rating|rated\b)/i
// A header cell for remarks about each question. A note is a # line, so nothing is read from it.
const NOTE_NAME = /^\W*(?:teacher )?(?:notes?|comments?|remarks?)\b/i
const TAG_INSIDE = new RegExp(TAG.source, 'i')
const LEVEL_WORD = new RegExp(`^(?:${LEVELS})$`, 'i')
const LOOKALIKES = ['difficult', 'moderate', 'simple', 'med', 'tough', 'challenging']
// What a teacher may type in front of a row that has no rating, as lookalike quotes it.
const UNRATED = /^\[(?:unrated|not rated)\]$/i
// A level in the wrong brackets at the start of a row: (hard), {hard} or <hard>.
const OTHER_BRACKETS = new RegExp(String.raw`^(\(\s*(?:${LEVELS})\s*\)|\{\s*(?:${LEVELS})\s*\}|<\s*(?:${LEVELS})\s*>)`, 'i')
// What a label leaves in front of the question: "[hard]: Question", "[hard] - Question". A dash
// or a full stop counts only with a space after it, so "[hard] -5 + 3?" and "[hard] .5" do not.
const AFTER_TAG = /^(?:[:;,)\]]|[.\-–—](?=\s))/
// A level written as a word with a mark in front of the question: "Hard: What is ...?".
const WORD_LABEL = new RegExp(String.raw`^((?:${LEVELS})\s*[:.\-–—])\s+\S`, 'i')
// A note typed on the row's own line: "# text" at the start of an answer or after a space in it.
// The # of "C# minor" or "Track #1" is part of the answer.
const NOTE_IN_ANSWER = /(?:^|\s)#\s+\S/
// The same after a question: only behind its end mark, as in "What is 1 + 1? # ask aloud". A #
// inside the sentence is part of it: "What is the sign # on a keypad called?".
const NOTE_IN_QUESTION = /[?.!]\s+#\s+\S/
// The two lines "Save lesson" writes above the rows. They are never part of a note.
const DRAFT_LINE = /^#\s*(?:title|term first):/i
// The text of a comment line that only draws a rule: "# ----", "# ====", "# * * *". Other
// marks say something about the question ("# ??", "# ✓"), so such a line is a note.
const RULE_LINE = /^[-–—=*_~#.·•\s]*$/
// Characters that do not show: controls and format characters (the Unicode categories Cc and
// Cf), such as a soft hyphen, a zero-width space or a byte-order mark that came with a paste,
// and the line and paragraph separators.
const HIDDEN = /[\p{Cc}\p{Cf}\u2028\u2029]/u
// The ones that break a line, alone and in a run with the plain spaces around them.
const BREAK = /[\v\f\u0085\u2028\u2029]/
const BREAK_RUN = /[ \v\f\u0085\u2028\u2029]+/g
// The two joiners and the tag characters can belong to a letter or to an emoji.
const JOINER = /[\u200C\u200D]/
const JOINED = /[\u200C\u200D\u{E0020}-\u{E007F}]/u
const DROPPED = /(?![\u200C\u200D\u{E0020}-\u{E007F}])[\p{Cc}\p{Cf}]/gu

/**
 * Text without the characters that do not show, trimmed. The game grades each of them as a
 * space, so "pho", a soft hyphen and "ton" would only accept "pho ton", and nothing on the
 * page tells that answer from "photon".
 *
 * A line break inside the text (U+000B, U+000C, U+0085, U+2028 or U+2029), with the plain
 * spaces around it, is read as one space. Every other control or format character is left
 * out, with two exceptions: U+200C and U+200D stay between two characters outside ASCII, and
 * the tag characters U+E0020 to U+E007F stay after one. There they belong to a script or to an
 * emoji and split no word. Both are judged on the text as it is left, so reading the result
 * again changes nothing.
 */
function visible(cell: string): string {
  const text = cell
    .replace(BREAK_RUN, (run) => (BREAK.test(run) ? ' ' : run))
    .replace(DROPPED, '')
    .trim()
  if (!JOINED.test(text)) return text
  const kept: string[] = []
  const last = () => kept[kept.length - 1] ?? ''
  for (const char of text) {
    if (JOINED.test(char)) {
      if (last() > '\x7f') kept.push(char)
      continue
    }
    // A joiner in front of an ASCII character joins nothing.
    if (char <= '\x7f') while (JOINER.test(last())) kept.pop()
    // Where a joiner left the start of the text, the space behind it leaves too.
    if (kept.length || char.trim()) kept.push(char)
  }
  while (kept.length && (JOINER.test(last()) || !last().trim())) kept.pop()
  return kept.join('')
}

/**
 * A cell that is read as an answer, without the characters that do not show (see visible). A
 * cell without such characters comes back as it is, and any other comes back trimmed. Behind
 * a ! stands a word that never earns credit: it is read on its own, so nothing in it leans on
 * the space after the !.
 */
function clean(cell: string): string {
  if (!HIDDEN.test(cell)) return cell
  const text = visible(cell)
  const word = text.startsWith('!') ? text.slice(1).trim() : ''
  return visible(word) === word ? text : '!' + visible(word)
}

// A line that starts with # is a comment. One exception: in a table whose first column is
// Difficulty, an unrated row starts with an empty cell, which a spreadsheet pastes as a tab.
// Its question may start with #, so such a line with two more cells is still a row.
const isRow = (line: string, column = -1) =>
  !!line.trim() && (!line.trimStart().startsWith('#') || (column === 0 && /^[^\S\t]*\t[^\t|]*[\t|]/.test(line)))

/**
 * Split a row into its cells. In a lesson with a Difficulty column, `column` is that
 * column's position: its cell is returned as `rating` and is not one of the fields.
 *
 * `question` is the field that holds the question. Every other field is an answer and is read
 * without the characters that do not show (see clean), before an empty cell is dropped.
 * Without it the fields come back as they were typed.
 */
function splitRow(line: string, column = -1, question = -1): { fields: string[]; rating?: string } {
  const read = (cells: string[]) => (question < 0 ? cells : cells.map((cell, i) => (i === question ? cell : clean(cell))))
  // Preserve empty cells, including an empty first cell in a spreadsheet.
  if (SEPARATOR.test(line)) {
    const cells = line.split(SEPARATOR).map((s) => s.trim())
    // Take the rating before any cell is dropped, so an empty optional answer does not shift it.
    const rating = column < 0 ? undefined : (cells.splice(column, 1)[0] ?? '')
    const fields = read(cells)
    // A spreadsheet paste can pad short rows to the widest row's column count. A table with
    // a Difficulty column is padded the same way, whichever separator it uses.
    if (line.includes('\t') || column >= 0) return { fields: fields.filter((cell, i) => i < 2 || cell !== ''), rating }
    return { fields }
  }
  const split = line.indexOf(': ')
  return { fields: split < 0 ? [] : read([line.slice(0, split).trim(), line.slice(split + 2).trim()]) }
}

// The column names the kit knows, in either order and also as plurals: Question or Prompt with
// Answer, Term or Word with Definition or Meaning, Front with Back, Q with A.
function isHeader(fields: string[]): boolean {
  const pair = fields.slice(0, 2).join('|').toLowerCase()
  return (
    /^(?:(?:question|prompt)s?\|answers?|answers?\|(?:question|prompt)s?|q\|a|front\|back)$/.test(pair) ||
    /^(?:(?:term|word)s?\|(?:definition|meaning)s?|(?:definition|meaning)s?\|(?:term|word)s?)$/.test(pair)
  )
}

/** A header cell that names a column nothing is read from: a rating under another name, or notes. */
interface Stray {
  name: string
  /** The cell's position in the header row, and so in every row below it. */
  at: number
  kind: 'rating' | 'note'
}

/** A first row that is not a header although it names a Difficulty column. */
interface Unread {
  /** The row's index in the lesson's lines. */
  line: number
  cells: string[]
  /** The positions of its cells named Difficulty or Level. */
  at: number[]
}

/**
 * Where the lesson's header row is, when its first row is one (-1 otherwise), and the position
 * of that row's "Difficulty" or "Level" cell (-1 without one). The header test ignores that
 * cell. Only lines below the header have a Difficulty column.
 *
 * `stray` lists the other cells that name a rating or a notes column. The header test ignores
 * them too, wherever they stand, so "Question | Rating | Answer" is a header and never a
 * question. No rating and no note is read from such a column: parseLesson reports it.
 *
 * `unread` is set for a first row of three or more cells that names a column Difficulty or
 * Level next to names the kit does not know, such as "Question | Difficulty | Answer 1". That
 * row is no header: it stays a question, and nothing here or in setDifficulty treats it as
 * anything else. parseLesson reports it when the rows below keep ratings in that place.
 */
function findHeader(lines: string[]): { header: number; column: number; cells: string[]; stray: Stray[]; unread?: Unread } {
  for (const [header, line] of lines.entries()) {
    // The first row is the first line parseLesson reads as one: not too long, blank or a comment.
    if (line.length > MAX_LINE) continue
    const { text, row } = readLine(line, -1)
    if (!row) continue
    const cells = SEPARATOR.test(text) ? text.split(SEPARATOR).map((cell) => cell.trim()) : []
    const column = cells.findIndex((cell) => COLUMN_NAME.test(cell))
    const stray = cells.flatMap((name, at): Stray[] => {
      if (at === column) return []
      return RATING_NAME.test(name) ? [{ name, at, kind: 'rating' }] : NOTE_NAME.test(name) ? [{ name, at, kind: 'note' }] : []
    })
    if (column >= 0 && isHeader(splitRow(text, column).fields)) return { header, column, cells, stray }
    if (isHeader(splitRow(text).fields)) return { header, column: -1, cells, stray }
    // The names that are left without the Difficulty column and the stray ones.
    const named = cells.filter((_, at) => at !== column && !stray.some((cell) => cell.at === at))
    if (stray.length && isHeader(named)) return { header, column, cells, stray }
    const at = cells.flatMap((cell, position) => (COLUMN_NAME.test(cell) ? [position] : []))
    if (cells.length >= 3 && at.length) return { header: -1, column: -1, cells: [], stray: [], unread: { line: header, cells, at } }
    break
  }
  return { header: -1, column: -1, cells: [], stray: [] }
}

/**
 * The header row of a lesson that keeps its ratings in a Difficulty column: the header's cells
 * and the position of that column, or null for any other lesson. The kit words its hints with it.
 */
export function ratingColumn(text: string): { cells: string[]; column: number } | null {
  if (text.length > MAX_TEXT) return null
  const { column, cells } = findHeader(text.split(/\r\n?|\n/))
  return column < 0 ? null : { cells, column }
}

interface Tag {
  /** Where the brackets sit in the line. */
  start: number
  end: number
  level: Difficulty
}

/**
 * Find a row's difficulty tags and take them out. A tag is [easy], [medium] or [hard] at the
 * start of the row's first cell, or a cell of a | or tab row that holds nothing else; such a
 * cell leaves together with one separator. The cell in the Difficulty column is never a tag.
 *
 * parseLesson reads the question from `text` and setDifficulty edits with it, so the two
 * cannot disagree about what a tag is, and a tag can never reach a student. A row without
 * tags comes back unchanged, and reading `text` again finds no tag in it.
 */
function unmark(line: string, column: number): { text: string; tags: Tag[] } {
  const tags: Tag[] = []
  if (!line.includes('[')) return { text: line, tags }
  const tabular = SEPARATOR.test(line)
  const cells = tabular ? line.split(SEPARATOR) : [line]
  // The tags at the start of a cell that begins at `start`, and the cell without them.
  const leading = (cell: string, start: number) => {
    const lead = cell.search(/\S|$/)
    const run = TAG_RUN.exec(cell.slice(lead))?.[0] ?? ''
    const found = Array.from(run.matchAll(TAG), (tag): Tag => {
      const at = start + lead + tag.index
      return { start: at, end: at + tag[0].length, level: tag[1]!.toLowerCase() as Difficulty }
    })
    return { found, rest: cell.slice(0, lead) + cell.slice(lead + run.length), whole: !!run && lead + run.length === cell.length }
  }
  const kept: { index: number; start: number; cell: string; rated: boolean }[] = []
  let start = 0 // Where the cell begins in the line.
  let first = true // No question or answer cell has been kept yet.
  for (const [index, cell] of cells.entries()) {
    // Positions count the cells that stay, so a tag cell never shifts the column.
    const rated = tabular && kept.length === column
    const { found, rest, whole } = leading(cell, start)
    if (rated) kept.push({ index, start, cell, rated })
    else if (whole && tabular) tags.push(...found)
    else {
      if (first) tags.push(...found)
      kept.push({ index, start, cell: first ? rest : cell, rated })
      first = false
    }
    start += cell.length + 1
  }
  // A row left with only its Difficulty cell is no table, so that cell is its first cell after all.
  const [only] = kept
  if (only?.rated && kept.length === 1) {
    const { found, rest } = leading(only.cell, only.start)
    tags.push(...found)
    only.cell = rest
  }
  if (!tags.length) return { text: line, tags }
  // Close the gaps: keep the row's indent when its first cell left, and no loose space
  // where its last cell did.
  const indent = cells[0]!.slice(0, cells[0]!.search(/\S|$/))
  let text = kept.length ? '' : indent
  for (const [n, { index, start: at, cell }] of kept.entries()) {
    let piece = cell
    if (!n && index) piece = indent + piece.trimStart()
    if (n === kept.length - 1 && index < cells.length - 1) piece = piece.trimEnd()
    text += (n ? line[at - 1]! : '') + piece
  }
  return { text, tags }
}

/**
 * Read one line the way the whole lesson reads it: without its difficulty tags. `row` is false
 * for a blank line and for a comment, and also when nothing or a comment follows the tags, so
 * a tag never decides whether a line is a question. A line that is too long is not searched.
 */
function readLine(line: string, column: number): { text: string; tags: Tag[]; row: boolean } {
  if (!isRow(line, column) || line.length > MAX_LINE) return { text: line, tags: [], row: isRow(line, column) }
  const marked = unmark(line, column)
  return { ...marked, row: isRow(marked.text, column) }
}

/**
 * A row's cells and every difficulty it sets: its tags, then its Difficulty cell. `unreadable`
 * is a Difficulty cell that holds something else. With `question`, the other fields are read
 * as answers (see splitRow).
 */
function readRow(row: { text: string; tags: Tag[] }, column: number, question = -1): { fields: string[]; levels: Difficulty[]; unreadable?: string } {
  const { fields, rating } = splitRow(row.text, column, question)
  const levels = row.tags.map((tag) => tag.level)
  if (!rating) return { fields, levels }
  const level = COLUMN_VALUE.exec(rating)
  if (!level) return { fields, levels, unreadable: rating }
  levels.push((level[1] ?? level[2])!.toLowerCase() as Difficulty)
  return { fields, levels }
}

/**
 * A bracketed first word that was probably meant as a difficulty tag, such as [meduim], as it
 * should be quoted: a level with one slip in it, or a word teachers use for one. [unrated] and
 * [not rated] count too: they are typed where a tag goes, for a row that needs none. With
 * `alone`, only when the cell holds nothing else. At the start of a row or of a definition, a
 * level in other brackets counts too: (hard), {hard} or <hard>.
 */
function lookalike(cell: string, alone = false): string | undefined {
  const [, typed, rest] = /^\[\s*([^\s[\]]{1,12}|not\s+rated)\s*\]([^]*)$/i.exec(cell) ?? []
  if (!typed) return alone ? undefined : OTHER_BRACKETS.exec(cell)?.[1]
  if (alone && rest!.trim()) return undefined
  const word = typed.replace(/\s+/g, ' ')
  const lower = word.toLowerCase()
  const meant = UNRATED.test(`[${word}]`) || LOOKALIKES.includes(lower) || DIFFICULTIES.some((level) => lower === level || oneSlip(lower, level))
  return meant ? `[${word}]` : undefined
}

/** Whether a cell would be graded as the answer "easy", "medium" or "hard": (hard), Hard. or "Easy" too. */
const isLevelWord = (cell: string) => LEVEL_WORD.test(normalizeAnswer(cell))

/**
 * Whether one typing slip turns `a` into `b`: one letter left out, added or replaced, or two
 * neighbouring letters swapped. Two slips are too many: [Gas], [Day] and [Part] are words.
 */
function oneSlip(a: string, b: string): boolean {
  if (a === b || Math.abs(a.length - b.length) > 1) return false
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  if (a.length === b.length) {
    return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2))
  }
  const [short, long] = a.length < b.length ? [a, b] : [b, a]
  return short.slice(i) === long.slice(i + 1)
}

/** Two prompts with the same key are the same question, in one lesson or across a pack. */
export function promptKey(prompt: string): string {
  // Keep meaningful distinctions such as 3 + 2 versus 3 - 2, even though the
  // answer normalizer treats most punctuation as a space.
  return prompt.normalize('NFC').toLowerCase().replace(/\s+/g, ' ').replace(/[?.!]+$/, '').trim()
}

// Keep IDs stable across row reordering, comments and spelling-equivalent answers.
// The suffix handles hash collisions so distinct questions can never share an ID.
function stableId(prefix: string, key: string, used: Set<string>): string {
  let hash = 2166136261
  for (let i = 0; i < key.length; i++) hash = Math.imul(hash ^ key.charCodeAt(i), 16777619)
  const base = prefix + '-' + (hash >>> 0).toString(36)
  let id = base
  for (let n = 2; used.has(id); n++) id = base + '-' + n
  used.add(id)
  return id
}

function answerProblem(value: string): string | undefined {
  if (!value) return 'is blank. Add an answer or remove the extra separator.'
  if (value.length > MAX_ANSWER) return 'is too long. Shorten it to 120 characters or fewer.'
  // The matcher can silently discard part of a mixed-script answer, e.g. 東京 2020.
  for (const char of value) {
    if (char > '\x7f' && /[\p{L}\p{N}]/u.test(char) && !normalizeAnswer(char)) {
      return 'contains unsupported letters or digits. Rewrite it using Latin letters and digits 0–9.'
    }
  }
  if (!/[\p{L}\p{N}]/u.test(value) || !normalizeAnswer(value)) {
    return 'needs at least one Latin letter or digit. Symbols alone cannot be graded.'
  }
}

function hasMathSymbols(value: string): boolean {
  const text = value.normalize('NFKC')
  return /\d/.test(text) && /[+−–±×÷*/⁄%^=<>≤≥-]|[.,]\d|\d:\d/.test(text)
}

/**
 * Parse teacher text as data. Valid rows remain available for preview while errors block export.
 *
 * `details[i]` describes `questions[i]` for the teacher: its line, its difficulty and its note.
 * None of that is part of a question, so a lesson's questions (and its student game) are the
 * same with and without ratings and notes.
 *
 * `firstLine` is the number that the text's first line has in the teacher's file, when lines
 * were taken off above it. Every message counts from it. `details[i].line` never does: it is
 * the line in `text`, which is what setDifficulty takes.
 */
export function parseLesson(text: string, reverse = false, createdOn = new Date().toISOString().slice(0, 10), firstLine = 1): {
  questions: QuestionFile[]
  details: QuestionDetail[]
  errors: string[]
  warnings: string[]
} {
  const questions: QuestionFile[] = []
  const details: QuestionDetail[] = []
  const errors: string[] = []
  const warnings: string[] = []
  const result = { questions, details, errors, warnings }
  if (text.length > MAX_TEXT) {
    errors.push('This paste is too large. Split it into lessons of at most 1,000,000 characters each.')
    return result
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(createdOn)) {
    errors.push('Use YYYY-MM-DD for the lesson creation date.')
    return result
  }

  const prompts = new Map<string, number>()
  const ids = new Set<string>()
  const lines = text.split(/\r\n?|\n/)
  const { header, column: ratings, cells: named, stray, unread } = findHeader(lines)
  const quoted = (name: string) => '"' + (name.length > 60 ? name.slice(0, 60) + '…' : name) + '"'
  const listed = (cells: Stray[]) => cells.map((cell) => quoted(cell.name)).join(' and ')
  const lineOf = (i: number) => i + firstLine
  // A first row that names a Difficulty column next to names the kit does not know is read as a
  // question. When the rows below keep ratings in that place, the teacher meant a table: say so,
  // and stop the lesson, because every one of those ratings would be an accepted answer. That
  // takes a column, not one cell: more than half of the cells filled in that place are graded
  // as easy, medium or hard. A first question that accepts "level", above a row that accepts
  // "hard", is a lesson as it should be. Only the rows without their tags are counted, so
  // rating a row never brings or removes the error.
  let unreadAt = -1
  if (unread) {
    // What the rows below hold under each cell named Difficulty or Level, in one pass over them.
    const under = new Map(unread.at.map((at) => [at, { filled: 0, levels: 0, tagged: false }]))
    for (const line of lines.slice(unread.line + 1)) {
      if (line.length > MAX_LINE) continue
      const row = readLine(line, -1)
      if (!row.row) continue
      if (SEPARATOR.test(row.text)) {
        for (const [at, written] of row.text.split(SEPARATOR).entries()) {
          const count = under.get(at)
          if (!count) continue
          // Every cell but the question is an answer, read as parseLesson reads it below.
          const cell = at === (reverse ? 1 : 0) ? written.trim() : clean(written.trim())
          if (!cell) continue
          count.filled++
          if (!cell.startsWith('!') && isLevelWord(cell)) count.levels++
        }
      }
      // A rating written as a tag in a cell of its own is in that place only as the row was typed.
      if (!row.tags.length) continue
      for (const [at, written] of line.split(SEPARATOR).entries()) {
        const count = under.get(at)
        if (count && TAG_CELL.test(written.trim())) count.tagged = true
      }
    }
    const rated = unread.at.find((at) => under.get(at)!.levels * 2 > under.get(at)!.filled)
    const tagged = unread.at.find((at) => under.get(at)!.tagged)
    const names = (at: number) =>
      `Line ${lineOf(unread.line)} names a column ${quoted(unread.cells[at]!)}, but its other column names are not ones the kit knows, so this row is read as a question`
    const rename = 'Name the other columns Question and Answer, or Term and Definition.'
    if (rated !== undefined) {
      unreadAt = rated
      errors.push(`${names(rated)} and the ratings below it as answers. ${rename}`)
    }
    // Tags are read as ratings wherever they stand, so only the row of names is misread. A tag
    // comes and goes with a rating, which an error must not do: for tags this is a warning.
    else if (tagged !== undefined) warnings.push(`${names(tagged)}. ${rename}`)
  }
  // Nothing is read from a stray column, so its cells are read as what stands in their place.
  // After the question that is one more answer. At or before the question, every row below is
  // misread. Positions count the cells without the Difficulty column.
  const beforeAnswers = (cell: Stray) => cell.at - (ratings >= 0 && ratings < cell.at ? 1 : 0) <= (reverse ? 1 : 0)
  for (const kind of ['rating', 'note'] as const) {
    const where = `Line ${lineOf(header)}`
    const inQuestion = stray.filter((cell) => cell.kind === kind && beforeAnswers(cell))
    const inAnswers = stray.filter((cell) => cell.kind === kind && !beforeAnswers(cell))
    // A row would then show its rating, its note or its answer as the question. That stops the lesson.
    if (inQuestion.length) {
      errors.push(
        kind === 'note'
          ? `${where} has a column ${listed(inQuestion)} before the question, so the rows below it are misread. A note is a # line above its row. Move the notes there and remove the column.`
          : ratings >= 0
            ? `${where} has a second rating column ${listed(inQuestion)} before the question, so the rows below it are misread. Ratings are read from ${quoted(named[ratings]!)} only. Keep one rating column.`
            : `${where} names a column ${listed(inQuestion)} before the question, so the rows below it are misread. Ratings are read only from a column named Difficulty or Level. Rename the column to Difficulty.`,
      )
    }
    // A second or misnamed rating column is read as answers: students could type "easy" for credit.
    if (inAnswers.length) {
      warnings.push(
        kind === 'note'
          ? `${where} has a column ${listed(inAnswers)}. A note is a # line above its row; text in this column is accepted as an answer.`
          : ratings >= 0
            ? `${where} has more than one rating column. Ratings are read from ${quoted(named[ratings]!)} only, so easy, medium or hard under ${listed(inAnswers)} would be accepted as an answer. Keep one rating column.`
            : `${where} names a column ${listed(inAnswers)}. Ratings are read only from a column named Difficulty or Level, so easy, medium or hard there would be accepted as an answer. Rename the column to Difficulty.`,
      )
    }
  }
  const misnamed = stray.filter((cell) => cell.kind === 'rating' && !beforeAnswers(cell))
  // Rows that accept easy, medium or hard as an answer where a rating may have been meant: as
  // the last answer after another one, or under a rating column that is not read.
  const levelAnswers: { line: number; word: string }[] = []
  // For each question, the cells after its question that would be graded as easy, medium or
  // hard, by their position in the row. `told` is a row that already has a message about it.
  const levelCells: { line: number; told: boolean; at: Map<number, string> }[] = []
  let comments: string[] = []
  rows: for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!
    const column = i > header ? ratings : -1
    // The question is read from the row without its tags and without its Difficulty cell.
    const row = readLine(line, column)
    const where = `Line ${lineOf(i)}`
    if (!row.row) {
      const comment = row.text.trimStart()
      const [tag] = row.tags
      if (tag) {
        // A rating with nothing to rate. It is not a comment line either, so it ends a note.
        warnings.push(
          comment
            ? `${where} is a comment with [${tag.level}] in front of it, so no question is read from it. If it is a question, reword it so that it does not start with #.`
            : `${where} has a rating but no question. Put [${tag.level}] at the start of the question's own row.`,
        )
        comments = []
      }
      // Comment lines directly above a row are its note. A blank line ends the run.
      else if (!comment) comments = []
      else if (!DRAFT_LINE.test(comment)) {
        // A line that only draws a rule, such as "# ----", is spacing, like a bare #.
        const said = comment.slice(1).replace(/^ /, '').trimEnd()
        comments.push(RULE_LINE.test(said) ? '' : said)
      }
      continue
    }
    // A bare # line above or below the note's text is spacing, and a note without text is no note.
    const note = comments.join('\n').replace(/^\n+|\n+$/g, '')
    comments = []
    if (errors.length >= MAX_ERRORS) {
      errors.push(`${where} and later lines have not been checked. Fix the first ${MAX_ERRORS} errors and try again.`)
      return result
    }
    if (line.length > MAX_LINE) {
      errors.push(`${where} is too long. Use one question per line, up to 8,192 characters.`)
      continue
    }
    if (i === header) continue
    // Only one kind of row starts with #: an unrated row of a table whose first column is
    // Difficulty (see isRow). A note typed into the Question column looks the same, so say how it was read.
    if (row.text.trimStart().startsWith('#')) {
      warnings.push(`${where} starts with an empty cell and then #, so in this table it is read as a question, not as a note. If it is a note, move it to the first column so that the line starts with #.`)
    }
    // Every cell but the question is an answer or a word that never earns credit. Those are read
    // without the characters that do not show; the question stays as it was typed.
    const { fields, levels, unreadable } = readRow(row, column, reverse ? 1 : 0)
    if (unreadable !== undefined) {
      const shown = unreadable.length > 60 ? unreadable.slice(0, 60) + '…' : unreadable
      errors.push(`${where} has "${shown}" in the Difficulty column. Use easy, medium or hard, or leave it blank.`)
      continue
    }
    if (levels.length > 1) {
      errors.push(`${where} sets the difficulty more than once. Keep one of [easy], [medium] or [hard].`)
      continue
    }
    const almostTag = lookalike(fields[0] ?? '')
    // The same slip in a later cell, where a tag would have to stand alone.
    const almostCells = fields.map((cell, at) => ({ word: at ? lookalike(cell, true) : undefined, at })).filter((cell) => cell.word)
    // In a term-first lesson students read the definition, so the same slip in front of it shows
    // too. Alone in its cell it is reported above, and spelled right it is reported as a tag
    // inside the question.
    const definition = reverse ? (fields[1] ?? '') : ''
    const almostDefinition = TAG_RUN.test(definition) || almostCells.some((cell) => cell.at === 1) ? undefined : lookalike(definition)
    // A tag written as a label, "[hard]: Question", rates the row and leaves its mark behind. A row
    // that already started with a dash and was rated later reads the same, so the wording fits both.
    const tabular = SEPARATOR.test(line)
    const start = (tabular ? line.split(SEPARATOR, 1)[0]! : line).trimStart()
    let behind = start.slice(TAG_RUN.exec(start)?.[0].length ?? start.length)
    // In a term-first lesson the term stands behind the tags, and it is read as an answer.
    const termEnd = !reverse ? -1 : tabular ? behind.length : behind.indexOf(': ')
    if (termEnd > 0) {
      const term = behind.slice(0, termEnd).trimEnd()
      behind = clean(term) + behind.slice(term.length)
    }
    const label = tabular && column === 0 ? undefined : AFTER_TAG.exec(behind)?.[0]
    // What the row is without its tags: a tag cell can be all that made a colon row a table, and
    // a rating must never bring a message or take one away.
    const table = SEPARATOR.test(row.text)
    // A level written as a word in front of the question: "Hard: What ...? | two". Only in a |
    // or tab row: in a colon row "Hard: answer" is a question and its answer. In a term-first
    // lesson the same label in front of the definition shows too, as a misspelled tag there does.
    const wordLabel = table ? WORD_LABEL.exec(fields[0] ?? '')?.[1] : undefined
    const labelDefinition = table && reverse ? WORD_LABEL.exec(fields[1] ?? '')?.[1] : undefined
    if (label) {
      const starts = reverse ? 'the answer would start with it' : 'students would see the question start with it'
      const what = reverse ? 'the answer' : 'the question'
      warnings.push(`${where} has "${label}" between its rating and ${what}, so ${starts}. If it is not part of ${what}, take it out.`)
    }
    if (fields.length < 2) {
      const example = reverse ? 'Term | Definition' : 'Question | Answer'
      errors.push(`${where} needs two fields. Use “${example}” or paste two spreadsheet columns.`)
      continue
    }

    const [prompt] = fields.splice(reverse ? 1 : 0, 1)
    if (!prompt || !/[\p{L}\p{N}\p{S}]/u.test(prompt)) {
      const missing = reverse ? 'definition in the second field.' : 'question in the first field.'
      errors.push(`${where} needs a readable ${missing}`)
      continue
    }
    const asked = promptKey(prompt)
    const previous = prompts.get(asked)
    if (previous !== undefined) {
      errors.push(`${where} repeats the question on line ${previous}. Combine its answers on one line using |.`)
      continue
    }

    // A cell that starts with ! names a near miss that must never earn credit, such as
    // photon for proton. It only blocks the typo correction; exact answers are unaffected.
    const answers = new Map<string, string>()
    const excluded = new Map<string, string>()
    for (const [index, cell] of fields.entries()) {
      const exclude = cell.startsWith('!')
      const value = exclude ? cell.slice(1).trim() : cell
      const problem = answerProblem(value)
      if (problem) {
        errors.push(`${where}, ${exclude ? 'excluded answer' : 'answer'} ${index + 1} ${problem}`)
        continue rows
      }
      const key = normalizeAnswer(value)
      const target = exclude ? excluded : answers
      if (!target.has(key)) target.set(key, value)
    }
    for (const [key, value] of excluded) {
      if (answers.has(key)) {
        errors.push(`${where} both accepts and excludes “${value}”. Remove one of the two cells.`)
        continue rows
      }
    }
    if (!answers.size) {
      errors.push(`${where} needs at least one accepted answer. Cells that start with ! only list answers that never earn credit.`)
      continue
    }
    // In a term-first lesson the first cell is the answer.
    const seen = reverse ? 'which would be part of the answer students must type' : 'which students would see as part of the question'
    const rateWith = 'To rate the row, use [easy], [medium] or [hard].'
    // [unrated] is no misspelled tag: the row it stands on needs no tag at all.
    const advice = (word = '') => (UNRATED.test(word) ? 'A row without a tag is unrated, so take it out.' : rateWith)
    if (almostTag) warnings.push(`${where} starts with ${almostTag}, ${seen}. ${advice(almostTag)}`)
    if (wordLabel) warnings.push(`${where} starts with "${wordLabel}", ${seen}. ${rateWith}`)
    const defined = (start: string, tip = rateWith) => `${where} has a definition that starts with ${start}, which students would see as part of the question. ${tip}`
    if (almostDefinition) warnings.push(defined(almostDefinition, advice(almostDefinition)))
    if (labelDefinition) warnings.push(defined(`"${labelDefinition}"`))
    for (const { word, at } of almostCells) {
      const read = reverse && at === 1 ? 'the question' : 'an accepted answer'
      warnings.push(`${where} has ${word} in a cell of its own, where it is read as ${read}. ${advice(word)}`)
    }
    // A correctly spelled tag anywhere else than the start of the row or a cell of its own is
    // not a rating: it stays in the question or the answer, and students would meet it.
    const place = column >= 0 ? 'In this lesson the rating goes in the Difficulty column.' : 'A rating goes at the start of the row or in a cell of its own.'
    const inPrompt = TAG_INSIDE.exec(prompt)?.[0]
    if (inPrompt) warnings.push(`${where} has ${inPrompt} inside the question, where students would see it. ${place}`)
    const tagged = fields.find((cell) => TAG_INSIDE.test(cell))
    if (tagged) {
      const shown = tagged.length > 60 ? tagged.slice(0, 60) + '…' : tagged
      warnings.push(`${where} has ${TAG_INSIDE.exec(tagged)![0]} inside the answer "${shown}", which students would have to type. ${place}`)
    }
    // A note is only read from a # line above the row. On the row's own line it is part of a
    // cell: of an answer, of an excluded answer, which then no longer names the word that must
    // not earn credit, or of the question. A row is told once.
    const noted = fields.find((cell) => NOTE_IN_ANSWER.test(cell))
    const said = (cell: string, note: RegExp) => quoted(cell.slice(cell.indexOf('#', cell.search(note))))
    const above = 'A note goes on a # line of its own above the row.'
    if (noted?.startsWith('!')) {
      warnings.push(`${where} has ${said(noted, NOTE_IN_ANSWER)} in an excluded answer, so the answer in front of it is not excluded. ${above}`)
    } else if (noted) {
      warnings.push(`${where} has ${said(noted, NOTE_IN_ANSWER)} in an answer, so it is part of what students must type. ${above}`)
    } else if (NOTE_IN_QUESTION.test(prompt)) {
      warnings.push(`${where} has ${said(prompt, NOTE_IN_QUESTION)} in the question, so students would see it. ${above}`)
    }
    // Positions count the row's cells as written, with its Difficulty cell. Every cell but that
    // one and the question is an answer: in a term-first lesson also the term, which stands
    // before the question.
    const questionAt = (column >= 0 && column <= (reverse ? 1 : 0) ? 1 : 0) + (reverse ? 1 : 0)
    // Whether the row is rated or not: rating it must not hide that the word is still an answer.
    // The word is compared the way an answer is graded, so (hard) and Hard. are found too.
    const cells = table ? row.text.split(SEPARATOR).map((cell, at) => (at === questionAt || at === column ? cell.trim() : clean(cell.trim()))) : []
    const under = misnamed.map((cell) => cells[cell.at]).find((cell) => cell !== undefined && !cell.startsWith('!') && isLevelWord(cell))
    const last = answers.size > 1 ? fields.filter((cell) => !cell.startsWith('!')).at(-1)! : ''
    const word = under ?? (isLevelWord(last) ? last : undefined)
    if (word !== undefined) levelAnswers.push({ line: lineOf(i), word })
    // A colon row given its rating after a |: the row is split at the | only, so the answer
    // stays in the question and the rating is the one answer. In a term-first lesson the same
    // row is read the other way round.
    const [only] = fields.filter((cell) => !cell.startsWith('!'))
    const [colonCell, levelCell] = reverse ? [only!, prompt] : [prompt, only!]
    const colonRow = table && answers.size === 1 && colonCell.includes(': ') && isLevelWord(levelCell)
    if (colonRow) {
      const [first, second] = reverse ? ['Term', 'Definition'] : ['Question', 'Answer']
      const level = normalizeAnswer(levelCell)
      // Without a Difficulty column a last cell is one more answer, so only the tag is advised.
      const tagged = `[${level}] ${first}: ${second}`
      let write = `${tagged}, or [${level}] ${first} | ${second}`
      if (ratings >= 0) {
        // The row as a table row, with the rating where this lesson's Difficulty column stands.
        const form = [first, second]
        while (form.length < ratings) form.push('')
        form.splice(ratings, 0, level)
        write = `${form.join(' | ').replace(/ {2,}/g, ' ')}, or ${tagged}`
      }
      const uses = row.text.includes('|') ? 'a row that uses |' : 'a row with columns'
      // The word can be the answer that was meant ("Translate: fácil | easy"), so the advice is an offer.
      warnings.push(`${where} is read as the question ${quoted(prompt)} with the answer ${quoted(only!)}, because ${uses} is not also split at the colon. If ${level} was meant as the row's rating, write ${write}.`)
    }
    const at = new Map<number, string>()
    for (const [position, cell] of cells.entries()) {
      if (position !== questionAt && position !== column && !cell.startsWith('!') && isLevelWord(cell)) at.set(position, cell)
    }
    if (at.size) levelCells.push({ line: lineOf(i), told: colonRow, at })
    if (answers.size + excluded.size !== fields.length) {
      warnings.push(`${where} repeats an answer. Only the first spelling of each answer was kept.`)
    }
    if (fields.some(hasMathSymbols)) {
      warnings.push(
        `${where} has a number with a sign, operator or separator. Grading can ignore these symbols. Write the answer in words instead.`,
      )
    }
    if (prompt.length > 160) {
      warnings.push(`${where} has a long question. Consider shortening it for students on phones.`)
    }

    prompts.set(asked, lineOf(i))
    const id = stableId('lesson', asked, ids)
    details.push({ id, line: i + 1, difficulty: levels[0] ?? null, note })
    questions.push({
      id,
      version: 1,
      prompt,
      scope: 'All listed answers earn full credit.',
      normalization: { stripLeadingArticles: false },
      expectedAnswerCount: answers.size,
      sources: [{ title: 'Teacher-provided lesson', accessed: createdOn }],
      review: { status: 'needs-review', complete: true },
      answers: Array.from(answers, ([key, displayName]) => ({
        id: stableId(id, key, ids),
        displayName,
        aliases: [],
        tier: 'exceptional',
        points: TIER_POINTS.exceptional,
      })),
      // Omit the field when empty so lessons without exclusions keep their exact shape.
      ...(excluded.size ? { typoExclusions: Array.from(excluded.values()) } : {}),
    })
  }
  // A column of ratings that is not read as one: the same place after the question holds
  // easy, medium or hard in three rows or more and in at least half of the questions. That is
  // a column under a name such as Diff, or one in a table without a header row. A row or two
  // that accept the word as a real answer stay silent. No row is reported twice.
  const places = new Set(levelCells.flatMap((row) => Array.from(row.at.keys())))
  // The lines that already have their message, kept as a set so that a long lesson reads in
  // time that grows with its size.
  const known = new Set(levelAnswers.map((row) => row.line))
  for (const place of places) {
    // The column the message about line 1 already explains.
    if (place === unreadAt) continue
    const rows = levelCells.filter((row) => row.at.has(place))
    if (rows.length < 3 || rows.length * 2 < questions.length) continue
    for (const row of rows) {
      if (row.told || known.has(row.line)) continue
      known.add(row.line)
      levelAnswers.push({ line: row.line, word: row.at.get(place)! })
    }
  }
  levelAnswers.sort((a, b) => a.line - b.line)
  // A rating that missed its place is accepted as an answer, and nothing else would say so.
  if (levelAnswers.length > 3) {
    const [a, b, c] = levelAnswers.map((row) => row.line)
    const fix = ratings >= 0 ? 'move them into the Difficulty column' : 'add a header row that names their column Difficulty, or start each row with [easy], [medium] or [hard] instead'
    warnings.push(`Lines ${a}, ${b}, ${c} and ${levelAnswers.length - 3} more accept "easy", "medium" or "hard" as an answer. If these were meant as ratings, ${fix}.`)
  } else {
    for (const { line, word } of levelAnswers) {
      const fix = ratings >= 0 ? 'move it into the Difficulty column' : `take it out of the answers and start the row with [${normalizeAnswer(word)}]`
      warnings.push(`Line ${line} accepts "${word}" as an answer. If it was meant as the row's rating, ${fix}.`)
    }
  }
  if (questions.length < ROUNDS_PER_GAME) {
    errors.push(`Each game needs at least ${ROUNDS_PER_GAME} distinct questions with answers. Found ${questions.length}.`)
  }
  return result
}

/** Put a tag at the start of a row that has none, after the row's indent. */
function prefixTag(text: string, tag: string): string {
  const first = text.split(SEPARATOR, 1)[0]!
  const lead = first.search(/\S|$/)
  // In front of an empty first cell the tag would be read as that cell. Give it a cell of
  // its own instead, so the row still reads as it did.
  const own = lead === first.length && first.length < text.length
  return text.slice(0, lead) + tag + (!own ? ' ' : text[first.length] === '\t' ? '\t' : ' | ') + text.slice(lead)
}

/** Write a rating into the Difficulty column of a | or tab row that holds no tag. */
function writeColumn(text: string, column: number, difficulty: Difficulty | null): string {
  const starts = [0]
  for (const separator of text.matchAll(/[\t|]/g)) starts.push(separator.index + 1)
  const word = difficulty ?? ''
  const tidy = (row: string) => row.replace(/[^\S\t]+$/, '')
  if (column >= starts.length) {
    // A shorter row gains empty cells up to the column. parseLesson skips them.
    if (!word) return text
    const gap = column - starts.length
    return text.includes('\t') ? text + '\t'.repeat(gap + 1) + word : tidy(text) + ' |'.repeat(gap) + ' | ' + word
  }
  const start = starts[column]!
  const last = column === starts.length - 1
  const end = last ? text.length : starts[column + 1]! - 1
  const cell = text.slice(start, end)
  const lead = cell.search(/\S|$/)
  if (lead === cell.length) {
    if (!word) return text
    // An empty cell: keep the row's indent, and a space on each side that faces a |.
    const left = column ? (text[start - 1] === '|' ? ' ' : '') : cell
    return text.slice(0, start) + left + word + (!last && text[end] === '|' ? ' ' : '') + text.slice(end)
  }
  if (word) return text.slice(0, start + lead) + word + text.slice(start + cell.trimEnd().length)
  // Unrated: a cell in the middle is emptied in place. A last cell leaves with its separator,
  // and so do the empty cells that only led up to it, down to the two cells every row needs.
  if (!last) return text.slice(0, start + lead) + text.slice(end)
  let row = tidy(text.slice(0, start + lead))
  while (SEPARATOR.test(row.at(-1) ?? '') && row.split(SEPARATOR).length > 2) row = tidy(row.slice(0, -1))
  return row
}

function rateRow(line: string, row: { text: string; tags: Tag[] }, column: number, difficulty: Difficulty | null): string {
  if (column >= 0 && SEPARATOR.test(row.text)) return writeColumn(row.text, column, difficulty)
  if (!difficulty) return row.text
  // A tag stays where the teacher put it.
  const tag = '[' + difficulty + ']'
  const [old] = row.tags
  return old ? line.slice(0, old.start) + tag + line.slice(old.end) : prefixTag(row.text, tag)
}

/**
 * Rate one row, or clear its rating with null, and change nothing else in the text.
 *
 * In a lesson with a Difficulty column, a row that uses | or tabs gets the word in that
 * column and loses any tag. Any other row keeps its tag where it is, or gains one at its
 * start. A blank line, a comment, the header row and a line outside the text come back
 * unchanged. So does a row that parseLesson cannot rate (two ratings, or another word in the
 * Difficulty column), and a line that is too long to be read or that a tag would make too long.
 */
export function setDifficulty(text: string, line: number, difficulty: Difficulty | null): string {
  const parts = text.split(/(\r\n?|\n)/) // Lines at even positions, their endings in between.
  const lines = parts.filter((_, i) => i % 2 === 0)
  const index = line - 1
  const current = lines[index]
  if (current === undefined || current.length > MAX_LINE) return text
  const { header, column: ratings } = findHeader(lines)
  const column = index > header ? ratings : -1
  const row = readLine(current, column)
  if (!row.row || index === header) return text
  // A row that parseLesson reports for its rating is the teacher's to fix: nothing is overwritten.
  const { levels, unreadable } = readRow(row, column)
  if (unreadable !== undefined || levels.length > 1) return text
  const rated = rateRow(current, row, column, difficulty)
  // A tab row whose question starts with # would turn into a comment without its first cell.
  if (!readLine(rated, column).row) return text
  const growth = rated.length - current.length
  // Past either limit parseLesson would stop reading the row, or the whole lesson.
  if (growth > 0 && (rated.length > MAX_LINE || text.length + growth > MAX_TEXT)) return text
  parts[index * 2] = rated
  return parts.join('')
}
