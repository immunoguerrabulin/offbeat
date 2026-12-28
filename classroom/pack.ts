import type { QuestionFile } from '../src/engine/types'
import { DIFFICULTIES, promptKey, type QuestionDetail } from './lesson'

/** One lesson's questions, under the name used to report a problem with it. */
export interface Bank {
  label: string
  questions: QuestionFile[]
}

/**
 * Join the banks of a pack into its cumulative review, in order. The review is one game over
 * every bank, so a question may appear in one bank only. Each repeat is named in `problems`,
 * and a review with problems must not be built.
 */
export function combineBanks(banks: Bank[]): { questions: QuestionFile[]; problems: string[] } {
  const questions: QuestionFile[] = []
  const problems: string[] = []
  const where = new Map<string, string>()
  const ids = new Set<string>()
  for (const bank of banks) {
    for (const q of bank.questions) {
      const key = promptKey(q.prompt)
      const first = where.get(key)
      if (first !== undefined) problems.push(`${bank.label}: "${q.prompt}" also appears in ${first}; the cumulative review needs distinct questions`)
      else where.set(key, bank.label)
      if (ids.has(q.id)) problems.push(`${bank.label}: question id ${q.id} collides with another lesson; reword one prompt`)
      ids.add(q.id)
      questions.push(q)
    }
  }
  return { questions, problems }
}

/**
 * What a pack's teacher kit carries so a teacher can audit the pack's question banks. `text`
 * is the whole lesson file, as "Save lesson" writes it: its ratings and notes reach no student
 * file. `date` is the pack's date, written YYYY-MM-DD. The kit reads the banks with it, as the
 * pack's builder does, so the game it downloads for a bank whose questions are unchanged is the
 * pack's student file, byte for byte.
 */
export interface KitPack {
  title: string
  date: string
  review: { title: string; slug: string } | null
  banks: Array<{ file: string; slug: string; title: string; text: string }>
}

/** A rating as the kit, the answer key and the checks show it: always a word. */
export const LEVEL_NAMES = { easy: 'Easy', medium: 'Medium', hard: 'Hard', unrated: 'Unrated' } as const

/** "1 question", "7 questions". */
export const countOf = (n: number, word: string) => n + ' ' + word + (n === 1 ? '' : 's')

/** The one rule for a lesson's title, in the kit and in a pack: 1 to 60 characters. */
export function titleFits(title: string): boolean {
  const length = title.trim().length
  return length >= 1 && length <= 60
}

/**
 * A lesson's text with the spacing around its cells and the empty cells at the end of its rows
 * taken out. Two texts with the same result differ only in ways no teacher would call an edit,
 * such as the empty Difficulty cell that rating a row and clearing it again can leave or remove.
 */
export function tidyRows(text: string): string {
  return text.split('\n').map((line) => {
    const parts = line.split(/([\t|])/) // Cells at even positions, their separators in between.
    for (let i = 0; i < parts.length; i += 2) parts[i] = parts[i]!.trim()
    while (parts.length > 1 && !parts.at(-1)) parts.length -= 2
    return parts.join('')
  }).join('\n')
}

/** How many of a lesson's questions carry each rating. */
export interface DifficultyCounts {
  easy: number
  medium: number
  hard: number
  unrated: number
}

export function countDifficulties(details: ReadonlyArray<Pick<QuestionDetail, 'difficulty'>>): DifficultyCounts {
  const counts: DifficultyCounts = { easy: 0, medium: 0, hard: 0, unrated: 0 }
  for (const detail of details) counts[detail.difficulty ?? 'unrated']++
  return counts
}

/**
 * The counts as one line of words, such as "3 easy · 2 medium · 0 hard · 1 unrated". The brief
 * form leaves out the levels no question has ("3 easy · 2 medium · 1 unrated"), for a label
 * with little room.
 */
export function describeCounts(counts: DifficultyCounts, brief = false): string {
  const levels = [...DIFFICULTIES, 'unrated' as const].filter((level) => !brief || counts[level] > 0)
  return levels.map((level) => counts[level] + ' ' + level).join(' · ')
}
