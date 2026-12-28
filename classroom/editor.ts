import type { QuestionFile } from '../src/engine/types'
import { makeGame, readDraft, saveDraft, type Draft, type GameShell } from './export'
import { DIFFICULTIES, parseLesson, ratingColumn, setDifficulty, type Difficulty, type QuestionDetail } from './lesson'
import { combineBanks, countDifficulties, countOf, describeCounts, LEVEL_NAMES, tidyRows, titleFits, type DifficultyCounts, type KitPack } from './pack'

type Level = Difficulty | 'unrated'
type Filter = Level | 'all'
/** How a bank was chosen: with a pointer, from the keyboard, or with Previous/Next inside its answer key. */
type Chosen = 'pointer' | 'keys' | 'step'

/** One of the pack's question banks while this page is open. Its edits live here until saved. */
interface OpenBank {
  file: string
  slug: string
  /** The bank's title in the pack. */
  title: string
  /** The lesson as the pack has it, in the form "Save lesson" writes. */
  base: string
  /** The lesson as a file on disk last had it: written by "Save lesson" or read by "Open lesson". */
  saved: string
  /** How many questions the bank had when the pack was built, which is what the pack's index page shows. */
  built: number
  draft: Draft
  button: HTMLButtonElement
  name: HTMLElement
  size: HTMLElement
  mix: HTMLElement
  marks: HTMLElement
  edited: HTMLElement
  broken: HTMLElement
}

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const { shell, example, pack } = JSON.parse(el('bundle').textContent!) as { shell: GameShell; example: string; pack?: KitPack }
const title = el<HTMLInputElement>('title')
const lesson = el<HTMLTextAreaElement>('lesson')
const reverse = el<HTMLInputElement>('reverse')
const file = el<HTMLInputElement>('file')
// The Student preview. In editor.html its frame is sandboxed with allow-scripts and allow-forms
// and with nothing else. allow-forms lets the game's answer form fire its submit event, which is
// how the game takes an answer. allow-same-origin must stay out: script in the preview could then
// reach this page and what it keeps.
const frame = document.querySelector('iframe')!
const desk = document.querySelector<HTMLElement>('.desk')!
const audit = el('audit')
const key = el('key')
const summary = el('summary')
const filters = el('filters')
const none = el('none')
const notice = el('notice')
const bankNote = el('bank-note')
const help = el<HTMLDialogElement>('guide')
const initialNote = notice.textContent
const play = el('play')
const answers = el('answers')
const download = el<HTMLButtonElement>('download')
const restart = el<HTMLButtonElement>('restart')
const previous = el<HTMLButtonElement>('previous')
const next = el<HTMLButtonElement>('next')
const fix = el<HTMLButtonElement>('fix')
const back = el<HTMLButtonElement>('back')
const WORDS: Record<Filter, string> = { all: 'All', ...LEVEL_NAMES }
const TITLE_PROBLEM = 'Give the lesson a title of 1 to 60 characters.'
const IN_PACK = 'Choose a bank to check its questions, answers and difficulty. Changes stay on this page: use Save lesson for each bank marked “not saved”. Coming back later? Open your saved lessons first with Open lesson.'
const OUTSIDE_PACK = 'This lesson is not one of the pack’s banks. Choose a bank to go back to the pack.'
// What a browser or a file manager adds to the name of a second copy: "name (1).txt", "name - Copy (2).txt".
const COPY_MARK = /(?: ?\(\d+\)| - copy(?: \(\d+\))?)(?=\.[^.]*$)/i
let reviewing = false
let saved = ''
let pending: number | undefined
let studentHtml = ''
let previewHtml = ''
/** How many questions the game in `studentHtml` holds. */
let gameSize = 0
/** The filter the teacher chose. It goes along from bank to bank. */
let filter: Filter = 'all'
/** Whether the open lesson has a rated question. Without one there is nothing to filter by. */
let anyRated = false
/** True from the moment a lesson is loaded until it is first shown. */
let fresh = true
/** What the answer key shows, one entry per row of the list. */
let rows: QuestionDetail[] = []
/** Questions re-rated out of the chosen filter. They stay in view until a filter is chosen again. */
const kept = new Set<string>()
/** The first line the lesson could not read, for the button in the answer key's head. */
let problemLine = 0
/** The open bank's place in `banks`, or -1 for a lesson that is not part of a pack. */
let selected = -1
/** The question "Edit row" left for the lesson box, and the line its row was on, to go back to. */
let backTo: { id: string; line: number } | null = null
/** True once the click being handled has moved the page: a view changed, or the page went to a row. */
let moved = false

// A filter waits while a lesson has nothing rated: every question shows then.
const active = (): Filter => (anyRated ? filter : 'all')

/**
 * Read a lesson. A bank of the pack is read with the date the pack was built on, so the game
 * downloaded for it is the pack's own student file again, byte for byte, until a question or an
 * answer changes. Any other lesson carries today's date.
 */
const readLesson = (text: string, termFirst: boolean, ofPack = selected >= 0) => parseLesson(text, termFirst, ofPack ? pack?.date : undefined)

// A count stays on one line with its word, so a narrow line never ends on a bare number.
const mixOf = (counts: DifficultyCounts, brief = false) => describeCounts(counts, brief).replace(/(\d) /g, '$1 ')
// Spacing around a cell or an empty cell at the end of a row is no edit.
const same = (a: string, b: string) => a === b || tidyRows(a) === tidyRows(b)
// The line a message about one line of the lesson starts with, or 0 for any other message.
const lineOf = (message: string) => Number(/^Line (\d+)/.exec(message)?.[1] ?? 0)

function tag<K extends keyof HTMLElementTagNameMap>(name: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(name)
  if (className) node.className = className
  if (text) node.textContent = text
  return node
}

/** Fill a line of help. The text between backticks is shown as code. */
function explain(target: HTMLElement, text: string) {
  target.replaceChildren(...text.split('`').map((part, i) => (i % 2 ? tag('code', '', part) : part)))
}

const filterButtons = (['all', ...DIFFICULTIES, 'unrated'] as Filter[]).map((value) => {
  const button = tag('button')
  const count = tag('span')
  button.append(WORDS[value] + ' ', count)
  button.onclick = () => inPlace(button, () => {
    filter = value
    kept.clear()
    resetNotes()
    applyFilter()
  })
  filters.append(button)
  return { value, button, count }
})

/**
 * Make a change that can move the page, and keep `control` where it is on the screen. On a
 * narrow page the answer key is part of the page, so hiding rows can leave the page too short
 * to stay where it was: the list then keeps the height that takes, until the next filter, step or lesson.
 */
function inPlace(control: HTMLElement, change: () => void) {
  const at = control.getBoundingClientRect().top
  key.style.removeProperty('--hold')
  change()
  const drift = () => control.getBoundingClientRect().top - at
  if (Math.abs(drift()) < 1) return
  // The rest of a double-click must not land on what came under the pointer meanwhile.
  moved = true
  window.scrollBy(0, drift())
  const short = drift()
  if (short < 1) return
  key.style.setProperty('--hold', key.getBoundingClientRect().height + short + 'px')
  window.scrollBy(0, drift())
}

const banks: OpenBank[] = (pack?.banks ?? []).map((bank, index) => {
  const draft = readDraft(bank.text, bank.title)
  const button = tag('button', 'bank')
  const name = tag('span', 'bank-name')
  const size = tag('span', 'bank-meta')
  const mix = tag('span', 'bank-meta')
  const marks = tag('span', 'bank-marks')
  const edited = tag('span', 'bank-edited')
  const broken = tag('span', 'bank-broken', 'Needs fixing')
  marks.append(edited, ' ', broken)
  button.append(name, ' ', size, ' ', mix, ' ', marks)
  button.onclick = (event) => pickBank(index, event.detail > 0 ? 'pointer' : 'keys')
  const item = tag('li')
  item.append(button)
  el('bank-list').append(item)
  const base = saveDraft(draft)
  const built = readLesson(draft.text, draft.reverse, true).questions.length
  return { file: bank.file, slug: bank.slug, title: bank.title, base, saved: base, built, draft, button, name, size, mix, marks, edited, broken }
})

function current(): Draft {
  return { title: title.value, text: lesson.value, reverse: reverse.checked }
}

function canReplace(): boolean {
  return saveDraft(current()) === saved || window.confirm('Replace your unsaved lesson? Cancel to keep editing.')
}

const isEdited = (bank: OpenBank) => !same(saveDraft(bank.draft), bank.base)
/** Edits that no file holds yet. A bank that is back to the pack's own text has nothing to lose. */
const isUnsaved = (bank: OpenBank) => isEdited(bank) && !same(saveDraft(bank.draft), bank.saved)

/** Call before another lesson takes over the editor. A bank keeps its edits; any other lesson asks first. */
function leave(): boolean {
  const bank = banks[selected]
  if (!bank) return canReplace()
  bank.draft = current()
  paintBank(bank)
  return true
}

function paintBank(bank: OpenBank, read: { details: QuestionDetail[]; errors: string[] } = readLesson(bank.draft.text, bank.draft.reverse, true)) {
  bank.name.textContent = bank.draft.title.trim() || bank.title
  bank.size.textContent = countOf(read.details.length, 'question')
  bank.mix.textContent = mixOf(countDifficulties(read.details), true)
  // Always in words: which banks were changed, which of those still need "Save lesson", and
  // which hold a row or a title the game cannot use.
  bank.edited.hidden = !isEdited(bank)
  bank.edited.textContent = isUnsaved(bank) ? 'Edited · not saved' : 'Edited · saved'
  bank.broken.hidden = !read.errors.length && titleFits(bank.draft.title)
  bank.marks.hidden = bank.edited.hidden && bank.broken.hidden
}

/** The head of a bank's answer key: its name, its place in the pack, and whether it has edits to save. */
function paintHead() {
  const bank = banks[selected]
  if (!bank) return
  const place = tag('span', '', 'Bank ' + (selected + 1) + ' of ' + banks.length)
  // The bank's own button says the same, but it is out of sight while its questions are rated.
  if (isEdited(bank)) place.append(' · ', tag('b', '', isUnsaved(bank) ? 'Edited · not saved' : 'Edited · saved'))
  el('bank-name').replaceChildren(title.value.trim() || bank.title, ' ', place)
}

function resetNotes() {
  notice.textContent = initialNote
  bankNote.textContent = selected < 0 ? OUTSIDE_PACK : IN_PACK
}

function load(draft: Draft, review = false, keepFilter = false) {
  title.value = draft.title
  lesson.value = draft.text
  // A newly loaded lesson starts at its first line, wherever the last one was scrolled to.
  lesson.scrollTop = 0
  lesson.setSelectionRange(0, 0)
  key.style.removeProperty('--hold')
  reverse.checked = draft.reverse
  saved = saveDraft(current())
  for (const [index, bank] of banks.entries()) {
    if (index === selected) bank.button.setAttribute('aria-current', 'true')
    else bank.button.removeAttribute('aria-current')
  }
  resetNotes()
  reviewing = review
  if (!keepFilter) filter = 'all'
  kept.clear()
  backTo = null
  fresh = true
  render()
  key.scrollTop = 0
}

function updatePreview() {
  const playable = !!previewHtml && !reviewing
  play.setAttribute('aria-pressed', String(!reviewing))
  answers.setAttribute('aria-pressed', String(reviewing))
  audit.hidden = !reviewing
  audit.parentElement!.classList.toggle('reviewing', reviewing)
  // The answer key gets the wider column while it shows: a row then fits on fewer lines.
  if (desk.classList.contains('auditing') !== reviewing) moved = true
  desk.classList.toggle('auditing', reviewing)
  frame.hidden = !playable
  restart.disabled = !playable
  el('empty').hidden = reviewing || playable
  // Remove the old game (and its running clock) when reviewing a different lesson.
  if (playable) frame.srcdoc = previewHtml
  else frame.removeAttribute('srcdoc')
}

/** Show the rows the chosen filter keeps. The others stay in the list, hidden. */
function applyFilter() {
  const chosen = active()
  let shown = 0
  for (const [index, node] of Array.from(key.children).entries()) {
    const item = node as HTMLElement
    const row = rows[index]
    item.querySelector('.moved')?.remove()
    if (!row) continue
    const level = row.difficulty ?? 'unrated'
    const outside = chosen !== 'all' && level !== chosen
    // A row that was just re-rated stays where it is, so its list can be used again at once
    // (arrow keys change a closed list one step at a time). It says why it is still here.
    const stays = outside && kept.has(row.id)
    item.hidden = outside && !stays
    // Under the row's controls, so the list just used does not move, and above the row's note.
    if (stays) item.querySelector('.tools')!.after(tag('p', 'moved', 'Now ' + level + '. It stays in this list until you choose a filter again.'))
    if (!item.hidden) shown++
  }
  for (const { value, button } of filterButtons) button.setAttribute('aria-pressed', String(value === chosen))
  none.hidden = shown > 0 || !rows.length
  if (!none.hidden) none.textContent = (chosen === 'unrated' ? 'Every question here is rated.' : 'No ' + chosen + ' questions here.') + ' Choose All to see every question.'
}

function keyRow(q: QuestionFile, detail: QuestionDetail, number: number): HTMLLIElement {
  const item = tag('li')
  // The number stays the question's own when a filter hides the rows before it.
  item.value = number
  item.dataset.level = detail.difficulty ?? 'unrated'
  const entry = tag('div', 'entry')
  entry.append(tag('span', 'ask', q.prompt), tag('p', 'accepted', q.answers.map(a => a.displayName).join(' · ')))
  if (q.typoExclusions?.length) entry.append(tag('p', 'never', 'Never credited: ' + q.typoExclusions.join(' · ')))
  const tools = tag('div', 'tools')
  const label = tag('label')
  const select = tag('select')
  select.id = label.htmlFor = 'rate-' + number
  label.append('Difficulty', tag('span', 'unseen', ' of question ' + number))
  select.add(new Option(WORDS.unrated, ''))
  for (const level of DIFFICULTIES) select.add(new Option(WORDS[level], level))
  select.value = detail.difficulty ?? ''
  select.onchange = () => rate(detail.id, (select.value || null) as Difficulty | null, select)
  const edit = tag('button', 'text-btn')
  edit.append('Edit row', tag('span', 'unseen', ' for question ' + number))
  edit.onclick = () => showRow(detail.id)
  tools.append(label, select, edit)
  // The note comes last, in the page as on the screen. So what is read aloud, what Tab reaches
  // and what is seen keep one order at every width.
  entry.append(tools)
  if (detail.note) {
    const note = tag('p', 'note')
    note.append(tag('span', '', 'Note:'), ' ' + detail.note)
    entry.append(note)
  }
  item.append(entry)
  return item
}

/** The two lines of help by the lesson box, worded for the lesson that is open. */
function describeFormat() {
  const [first, second, more] = reverse.checked ? ['Term', 'Definition', 'Another accepted term'] : ['Question', 'Answer', 'Another accepted answer']
  const table = ratingColumn(lesson.value)
  if (!table) {
    el('syntax').textContent = [first, second, more].join(' | ')
    explain(el('extras'), 'Optional: `[easy]`, `[medium]` or `[hard]` at the start of a row rates it. `!word` is never credited. A `#` line above a row is a note for you.')
    return
  }
  // In a lesson with a Difficulty column a row follows its header, with the rating in that cell.
  let main = 0
  const cells = table.cells.map((_, i) => (i === table.column ? 'easy' : [first, second, more][main++] ?? 'and another'))
  if (main < 3 && table.column < cells.length - 1) cells.push(more!)
  el('syntax').textContent = cells.join(' | ')
  const empty = table.column ? 'or leave that cell empty' : 'or start the row with `|` to leave it unrated'
  explain(el('extras'), 'This lesson has a `' + table.cells[table.column] + '` column: write easy, medium or hard in it, ' + empty + '. `!word` is never credited. A `#` line above a row is a note for you.')
}

function render() {
  window.clearTimeout(pending)
  // Whatever this changes above the control in use (a bank's mark, a message), that control
  // stays where it is on the screen.
  const held = document.activeElement
  const heldAt = held?.getBoundingClientRect().top ?? 0
  const name = title.value.trim()
  const { questions, details, errors, warnings } = readLesson(lesson.value, reverse.checked)
  // A row the lesson could not read is missing from the answer key. Say so there too. A message
  // about a row that is listed all the same, such as a row of column names that is read as a
  // question, is not about such a row.
  const listed = new Set(details.map(detail => detail.line))
  const unread = new Set(errors.map(lineOf).filter(line => line && !listed.has(line)))
  if (!titleFits(name)) errors.unshift(TITLE_PROBLEM)
  describeFormat()
  const n = questions.length
  const total = questions.reduce((sum, q) => sum + q.answers.length, 0)
  el('count').textContent = n + (n === 1 ? ' question' : ' questions') + ' · ' + total + (total === 1 ? ' answer' : ' answers')
  const valid = !errors.length
  download.disabled = !valid
  const feedback = el('feedback')
  feedback.replaceChildren()
  if (errors.length || warnings.length) {
    const issues = [...errors, ...warnings]
    const list = document.createElement('ul')
    for (const message of issues.slice(0, 4)) {
      const item = document.createElement('li')
      item.textContent = message
      list.append(item)
    }
    feedback.append(list)
    if (issues.length > 4) feedback.append('And ' + (issues.length - 4) + ' more. Fix the first few and check again.')
  }

  const counts = countDifficulties(details)
  const rated = n - counts.unrated
  // A chosen filter waits through a bank with nothing rated and is back in the next bank that
  // has ratings. A lesson that gets its first rating while it is open starts at All instead:
  // until then nothing was hidden.
  if (rated && !anyRated && !fresh) filter = 'all'
  anyRated = rated > 0
  fresh = false
  if (active() === 'all') kept.clear()
  rows = details
  paintBack()
  const bank = banks[selected]
  // A bank's key is headed by its name, with a step to the bank before and after it.
  el('audit-head').hidden = !n && !bank && !unread.size
  el('stepper').hidden = !bank
  if (bank) {
    previous.disabled = selected === 0
    next.disabled = selected === banks.length - 1
  }
  summary.hidden = !n
  summary.textContent = countOf(n, 'question') + ' · ' + mixOf(counts)
  el('problems').hidden = valid
  if (!valid) {
    // The first row that is missing here, or else the line the first message is about.
    const [missing] = unread
    problemLine = missing ?? lineOf(errors[0]!)
    el('problem').textContent = unread.size
      ? (unread.size === 1 ? '1 row could not be read and is not listed here.' : unread.size + ' rows could not be read and are not listed here.') + ' The messages under Lesson say why.'
      : 'This lesson is not ready for students. ' + errors[0]
    fix.hidden = !problemLine
    fix.textContent = 'Go to line ' + problemLine
  }
  // The filters keep their place from the start, so the first rating does not push the list down.
  el('filter-bar').hidden = !n
  filters.classList.toggle('idle', !rated)
  el('filter-hint').hidden = !!rated
  for (const { value, count } of filterButtons) count.textContent = String(value === 'all' ? n : counts[value])
  // Typing in the lesson must not send a teacher who is half-way down the key back to its top.
  const top = key.scrollTop
  key.replaceChildren()
  for (const [i, q] of questions.entries()) key.append(keyRow(q, details[i]!, i + 1))
  if (!n) key.textContent = 'Your questions and accepted answers will appear here.'
  applyFilter()
  key.scrollTop = top
  if (bank) {
    bank.draft = current()
    paintBank(bank, { details, errors })
    paintHead()
  }
  gameSize = n
  studentHtml = valid ? makeGame(shell, name, questions) : ''
  previewHtml = valid ? makeGame(shell, name, questions, true) : ''
  el('needed').textContent = n < 7 ? 'Add at least seven questions with answers to start a preview.' : 'Resolve the highlighted issues to play this lesson.'
  updatePreview()
  if (held?.isConnected && held !== document.body && held.getClientRects().length) window.scrollBy(0, held.getBoundingClientRect().top - heldAt)
}

function edit() {
  resetNotes()
  // Never export the previous lesson while the teacher is typing.
  studentHtml = ''
  download.disabled = true
  window.clearTimeout(pending)
  pending = window.setTimeout(render, 180)
}

/**
 * Replace one stretch of the lesson box the way typing would, so the change joins the box's
 * undo history and Ctrl+Z takes it back. The caret, the box and the page stay where they were.
 * False when the browser does not edit that way.
 */
function typeOver(start: number, end: number, text: string): boolean {
  const from = lesson.selectionStart
  const to = lesson.selectionEnd
  const direction = lesson.selectionDirection ?? 'none'
  const view = { box: lesson.scrollTop, x: window.scrollX, y: window.scrollY }
  const focused = document.activeElement as HTMLElement | null
  const length = lesson.value.length
  let done = false
  lesson.focus({ preventScroll: true })
  lesson.setSelectionRange(start, end)
  try {
    done = text ? document.execCommand('insertText', false, text) : document.execCommand('delete')
  } catch {
    done = false
  }
  done &&= lesson.value.length === length - (end - start) + text.length
  if (done) {
    const shift = text.length - (end - start)
    const moved = (at: number) => (at <= start ? at : at >= end ? at + shift : start + text.length)
    lesson.setSelectionRange(moved(from), moved(to), direction)
  } else {
    lesson.setSelectionRange(from, to, direction)
  }
  lesson.scrollTop = view.box
  window.scrollTo(view.x, view.y)
  focused?.focus({ preventScroll: true })
  return done
}

/** Change the lesson box to `next`, touching only the characters that differ so the caret and scroll stay put. */
function splice(next: string) {
  const old = lesson.value
  if (old === next) return
  let start = 0
  while (start < old.length && start < next.length && old[start] === next[start]) start++
  let rest = 0
  while (rest < old.length - start && rest < next.length - start && old[old.length - 1 - rest] === next[next.length - 1 - rest]) rest++
  const text = next.slice(start, next.length - rest)
  // Where a phone would open its keyboard for the lesson box, change the text without focusing it.
  const typed = window.matchMedia('(hover: hover) and (pointer: fine)').matches && typeOver(start, old.length - rest, text)
  if (!typed && lesson.value === old) lesson.setRangeText(text, start, old.length - rest, 'preserve')
  if (lesson.value !== next) lesson.value = next
}

/** Rate one question from the answer key: rewrite its row in the lesson, then show the result. */
function rate(id: string, difficulty: Difficulty | null, from: HTMLElement) {
  const fromAt = from.getBoundingClientRect().top
  const bank = banks[selected]
  // What the lesson box holds, not the draft: the bank can be a moment older than the typing.
  const text = saveDraft(current())
  const hadUnsaved = !!bank && !same(text, bank.base) && !same(text, bank.saved)
  // The key can be a moment older than the lesson box, so find the row again by its question.
  const row = parseLesson(lesson.value, reverse.checked).details.find(d => d.id === id)
  if (row) splice(setDifficulty(lesson.value, row.line, difficulty))
  resetNotes()
  if (active() !== 'all') kept.add(id)
  render()
  const index = rows.findIndex(d => d.id === id)
  const item = key.children[index] as HTMLElement | undefined
  // The row is gone when the lesson changed under a key that had not caught up yet.
  if (!item) return key.focus()
  // Read the rating back: a few rows can only be re-rated by editing them.
  if (rows[index]!.difficulty !== difficulty) {
    notice.textContent = 'Question ' + (index + 1) + ' could not be rated from here. Choose Edit row and change the row itself.'
  } else {
    const stays = item.querySelector('.moved')
      ? 'Question ' + (index + 1) + ' is now ' + (difficulty ?? 'unrated') + '. It stays in the ' + WORDS[filter] + ' list until you choose a filter again.'
      : ''
    // The bank's "not saved" mark is far from the question, so the first such change is said here too.
    const unsaved = bank && !hadUnsaved && isUnsaved(bank) ? 'The bank “' + bank.name.textContent + '” now has a change that is not saved: choose Save lesson to keep it.' : ''
    if (stays || unsaved) notice.textContent = [stays, unsaved].filter(Boolean).join(' ')
  }
  // The list just used stays under the pointer, whatever the rating changed above it.
  const select = item.querySelector('select')!
  window.scrollBy(0, select.getBoundingClientRect().top - fromAt)
  select.focus()
}

/** Where a stretch of the lesson sits inside the lesson box, measured on a copy that wraps the same way. */
function measure(start: number, end: number): { top: number; height: number } {
  const style = getComputedStyle(lesson)
  const copy = tag('div')
  const mark = tag('span', '', lesson.value.slice(start, end) || ' ')
  copy.append(lesson.value.slice(0, start), mark)
  Object.assign(copy.style, {
    position: 'absolute',
    visibility: 'hidden',
    left: '0',
    top: '0',
    width: lesson.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) + 'px',
    whiteSpace: 'pre-wrap',
    overflowWrap: 'break-word',
    fontFamily: style.fontFamily,
    fontSize: style.fontSize,
    fontWeight: style.fontWeight,
    lineHeight: style.lineHeight,
    letterSpacing: style.letterSpacing,
    tabSize: style.tabSize,
  })
  document.body.append(copy)
  const box = { top: mark.offsetTop + parseFloat(style.paddingTop), height: mark.offsetHeight }
  copy.remove()
  return box
}

/** Put the caret in the lesson box with one line of the lesson selected and in view. */
function showLine(line: number) {
  const text = lesson.value
  let start = 0
  for (let n = 1; n < line; n++) {
    const at = text.indexOf('\n', start)
    if (at < 0) break
    start = at + 1
  }
  const stop = text.indexOf('\n', start)
  const end = stop < 0 ? text.length : stop
  moved = true
  lesson.focus({ preventScroll: true })
  lesson.setSelectionRange(start, end)
  const { top, height } = measure(start, end)
  lesson.scrollTop = Math.max(0, top - Math.max(12, (lesson.clientHeight - height) / 2))
  // Then the page: on a narrow screen the lesson box is above the answer key, often out of sight.
  const stacked = window.matchMedia('(max-width: 930px)').matches
  const view = window.innerHeight
  const y = lesson.getBoundingClientRect().top + lesson.clientTop + top - lesson.scrollTop
  // Keep the row in the upper half there, clear of a phone's keyboard.
  if (y < 12 || y + height > (stacked ? view * 0.5 : view - 12)) window.scrollBy(0, y - (stacked ? view * 0.2 : (view - height) / 2))
}

/** "Edit row": go to that question's row in the lesson box, and offer the way back to the question. */
function showRow(id: string) {
  const row = parseLesson(lesson.value, reverse.checked).details.find(d => d.id === id)
  if (!row) return render()
  showLine(row.line)
  backTo = { id, line: row.line }
  paintBack()
}

/** Where the question that "Edit row" left is in the answer key now, or -1. */
function backIndex(): number {
  if (!backTo) return -1
  const { id, line } = backTo
  const byId = rows.findIndex(d => d.id === id)
  if (byId >= 0) return byId
  // A reworded question has a new id. It is still the row on that line, or the nearest one above it.
  let near = rows.length ? 0 : -1
  for (const [index, row] of rows.entries()) if (row.line <= line) near = index
  return near
}

/** Show "Back to question N" by the lesson box while there is a question to go back to. */
function paintBack() {
  const index = backIndex()
  back.hidden = index < 0
  if (index < 0) return
  // Follow the row when lines are added or removed above it.
  if (rows[index]!.id === backTo!.id) backTo!.line = rows[index]!.line
  back.querySelector('span')!.textContent = 'Back to question ' + (index + 1)
}

/** From the lesson box back to the question in the answer key, with the focus on its Edit row button. */
function goBack() {
  render() // The key can be a moment older than the lesson box.
  const index = backIndex()
  backTo = null
  back.hidden = true
  const item = key.children[index] as HTMLElement | undefined
  if (index < 0 || !item) return
  if (!reviewing) {
    reviewing = true
    updatePreview()
  }
  // A row that the edit moved out of the chosen filter is shown again, as after a rating.
  if (item.hidden) {
    kept.add(rows[index]!.id)
    applyFilter()
  }
  moved = true
  // A pointer leaves no focus ring, so the row itself shows where the teacher is back. The mark
  // goes with the next change to the list.
  item.classList.add('returned')
  item.scrollIntoView({ block: 'center' })
  item.querySelector<HTMLElement>('.tools button')!.focus({ preventScroll: true })
}

/** Choose a bank: load it into the editor and show its answer key. */
function pickBank(index: number, how: Chosen) {
  const bank = banks[index]!
  if (index !== selected) {
    if (!leave()) return
    // Going from bank to bank keeps the chosen filter, to walk a pack's unrated questions, say.
    const within = selected >= 0
    selected = index
    load(bank.draft, true, within)
    notice.textContent = 'Showing “' + bank.name.textContent + '”. Its questions are in Answer key.'
  } else if (!reviewing) {
    reviewing = true
    updatePreview()
  }
  if (how === 'step') return
  moved = true
  // Bring the bank's first questions to the teacher who chose it. The list can start far below
  // the bank buttons: under a long row of them, or under the editor on a narrow page.
  const top = key.getBoundingClientRect().top
  if (top < 0 || top + 240 > window.innerHeight) {
    audit.closest('section')!.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }
  // From the keyboard, continue at the bank's heading: its questions are a few Tab presses on.
  if (how === 'keys') el('bank-name').focus({ preventScroll: true })
}

/** Step to the bank before or after the open one, from inside its answer key. */
function step(by: -1 | 1) {
  const [used, other] = by < 0 ? [previous, next] : [next, previous]
  // The next bank can be much shorter than the list a filter left here. The button stays under
  // the pointer all the same, so the rest of a double-click never lands on something else.
  inPlace(used, () => pickBank(selected + by, 'step'))
  // A button that has reached an end of the pack is disabled: hand the focus to its neighbour.
  if (used.disabled) other.focus({ preventScroll: true })
}

/** Work on a lesson that is not one of the pack's banks, as a kit without a pack does. */
function loadOwn(draft: Draft) {
  if (!leave()) return false
  selected = -1
  load(draft)
  return true
}

/** The bank a lesson file belongs to: the one with its title, or else the one with its file name (index -1 for neither). */
function findBank(draft: Draft, fileName: string): { index: number; byName: boolean } {
  const find = (read: (bank: OpenBank) => string, wanted: string) => banks.findIndex(bank => read(bank).trim().toLowerCase() === wanted.trim().toLowerCase())
  let index = find(bank => bank.title, draft.title)
  if (index < 0) index = find(bank => bank.draft.title, draft.title)
  const byName = index < 0
  // By file name: as it is, and then without the mark of a second copy, one mark at a time.
  for (let name = fileName; byName && index < 0; ) {
    index = find(bank => bank.file, name)
    const plain = name.replace(COPY_MARK, '')
    if (plain === name) break
    name = plain
  }
  return { index, byName }
}

/** A lesson file a teacher chose, as a draft, or the reason it cannot be opened. */
async function readFile(chosen: File): Promise<Draft | string> {
  if (chosen.size > 4_100_000) return 'This file is too large. Split it into smaller text files.'
  try {
    const text = await chosen.text()
    if (text.includes('\u0000') || text.includes('\uFFFD')) throw new Error('Unsupported encoding')
    return readDraft(text, chosen.name.replace(/\.[^.]*$/, '').slice(0, 60))
  } catch {
    return 'Could not open this file. Try a UTF-8 text file or paste your rows into Lesson.'
  }
}

/**
 * "Open lesson" with several files, in a pack's kit: each file goes back into its own bank, which
 * is how the work of an earlier sitting is picked up again. A file that matches no bank is named
 * and left out, because only one lesson outside the pack can be open.
 */
async function openMany(files: File[]) {
  const found: { index: number; draft: Draft; name: string }[] = []
  const left: string[] = []
  for (const chosen of files) {
    const draft = await readFile(chosen)
    const index = typeof draft === 'string' ? -1 : findBank(draft, chosen.name).index
    // One file for each bank: a second one for the same bank is left out too.
    if (typeof draft === 'string' || index < 0 || found.some(file => file.index === index)) left.push(chosen.name)
    else found.push({ index, draft, name: chosen.name })
  }
  // The open bank first takes what is in the editor, so that an edit made a moment ago is asked
  // about too. A lesson outside the pack asks before it is replaced: "no" opens nothing.
  if (found.length && !leave()) return
  const done: string[] = []
  let last = -1
  for (const { index, draft, name } of found) {
    const bank = banks[index]!
    const text = saveDraft(draft)
    const edited = isEdited(bank) && !same(saveDraft(bank.draft), text)
    if (edited && !window.confirm('Replace your edits to “' + bank.title + '” with this file? Cancel to keep them.')) {
      left.push(name)
      continue
    }
    // What the file holds is what is saved.
    bank.draft = draft
    bank.saved = text
    paintBank(bank)
    done.push(bank.name.textContent ?? bank.title)
    last = index
  }
  if (last >= 0) {
    selected = last
    load(banks[last]!.draft, true)
  }
  const names = (list: string[]) => list.map(name => '“' + name + '”').join(', ')
  // A few banks are named. A whole course is counted: its banks carry their marks in the list.
  let message = 'None of these files was opened.'
  if (done.length === 1) message = 'One file is now the bank ' + names(done) + ' on this page.'
  else if (done.length <= 3 && done.length) message = done.length + ' files are now the banks ' + names(done) + ' on this page.'
  else if (done.length) message = done.length + ' files are now their banks on this page. A bank that differs from the pack is marked “Edited · saved”.'
  if (left.length) message += ' Left out: ' + names(left) + '. A file goes into the bank with its title or its file name; open any other lesson on its own.'
  notice.textContent = bankNote.textContent = message
}

/**
 * "Open lesson" in a pack's kit: a file that carries a bank's title is that bank's new text. So
 * is a file with a bank's own file name, which is how a bank whose title was changed is saved.
 */
function openInPack(draft: Draft, fileName: string) {
  const { index, byName } = findBank(draft, fileName)
  const bank = banks[index]
  if (!bank) {
    if (loadOwn(draft)) notice.textContent = 'This file matches none of the pack’s banks by title or file name, so it is open as a lesson of its own. The banks are as you left them.'
    return
  }
  const now = index === selected ? current() : bank.draft
  const edited = !same(saveDraft(now), bank.base) && !same(saveDraft(now), saveDraft(draft))
  if (edited && !window.confirm('Replace your edits to “' + bank.title + '” with this file? Cancel to keep them.')) return
  if (index !== selected && !leave()) return
  selected = index
  // What the file holds is what is saved.
  bank.saved = saveDraft(draft)
  load(draft, true)
  notice.textContent = byName
    ? 'This file has the file name of the bank “' + bank.title + '”, so it is now that bank on this page, under the title “' + draft.title.trim() + '”.'
    : 'This file is now the bank “' + bank.title + '” on this page.'
}

function offer(contents: string, name: string, message: string) {
  const link = document.createElement('a')
  link.download = name
  link.href = URL.createObjectURL(new Blob([contents], { type: 'text/' + (name.endsWith('.html') ? 'html' : 'plain') + ';charset=utf-8' }))
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(link.href), 30_000)
  notice.textContent = message
}

const ownName = (extension: string) =>
  'Offbeat - ' + (title.value.trim().replace(/[^\p{L}\p{N} -]+/gu, '').slice(0, 60).trim() || 'Lesson') + '.' + extension

/** Build the pack's cumulative review from every bank as it stands on this page. */
function downloadReview() {
  const review = pack?.review
  if (!review) return
  const open = banks[selected]
  if (open) open.draft = current()
  const broken: string[] = []
  const parts = banks.map((bank) => {
    const label = bank.draft.title.trim() || bank.title
    const { questions, errors } = readLesson(bank.draft.text, bank.draft.reverse, true)
    const problem = titleFits(bank.draft.title) ? errors[0] : TITLE_PROBLEM
    if (problem) broken.push('“' + label + '” (' + problem + ')')
    return { label, questions }
  })
  const { questions, problems } = combineBanks(parts)
  // The same question in two banks is reported twice, once for its id. Name it once.
  const shared = problems.filter(problem => problem.includes(' also appears in '))
  const repeats = shared.length ? shared : problems
  let message = ''
  if (broken.length) message = 'The review was not built. Fix ' + broken.join(' and ') + ' first.'
  else if (repeats.length) message = 'The review was not built. ' + repeats[0] + (repeats.length > 1 ? ', and ' + (repeats.length - 1) + ' more like it.' : '.')
  if (message) notice.textContent = message
  else {
    const built = banks.reduce((sum, bank) => sum + bank.built, 0)
    offer(makeGame(shell, review.title, questions), review.slug + '.html', 'Saved as ' + review.slug + '.html, with every bank as it is on this page. Put it in the pack’s student folder in place of the old review.' + staleIndex(null, built, questions.length))
  }
  bankNote.textContent = notice.textContent
}

/**
 * What the pack's index page still says about a game that was just downloaded, or ''. That page
 * is a file of its own, written when the pack was built: it keeps the old title and the old
 * number of questions.
 */
function staleIndex(listedAs: string | null, built: number, now: number): string {
  const still = [listedAs === null ? '' : 'lists it as “' + listedAs + '”', built === now ? '' : 'shows ' + countOf(built, 'question')].filter(Boolean)
  return still.length ? ' The pack’s index page still ' + still.join(' and ') + ' until the pack is made again.' : ''
}

el('help').onclick = () => help.showModal()
el('sample').onclick = () => {
  const bank = banks[selected]
  if (loadOwn(readDraft(example, 'Sample lesson')) && bank) {
    notice.textContent = 'This is the kit’s example, as a lesson of its own. The bank “' + bank.name.textContent + '” is as you left it: choose it under Question banks to go back.'
  }
}
el('clear').onclick = () => {
  const bank = banks[selected]
  if (!loadOwn({ title: '', text: '', reverse: false })) return
  if (bank) notice.textContent = 'The lesson box is empty for a lesson of your own. The bank “' + bank.name.textContent + '” is as you left it: choose it under Question banks to go back.'
  title.focus()
}
el('open').onclick = () => file.click()
file.onchange = async () => {
  const files = Array.from(file.files ?? [])
  const [chosen] = files
  file.value = ''
  // A pack's kit reads the file first: its title decides which lesson it replaces.
  if (!chosen || (!pack && !canReplace())) return
  if (files.length > 1) return openMany(files)
  const draft = await readFile(chosen)
  if (typeof draft === 'string') notice.textContent = draft
  else if (pack) openInPack(draft, chosen.name)
  else load(draft)
}
title.oninput = lesson.oninput = edit
reverse.onchange = () => { resetNotes(); render() }
play.onclick = () => { if (reviewing) { reviewing = false; updatePreview() } }
answers.onclick = () => { if (!reviewing) { reviewing = true; updatePreview() } }
restart.onclick = updatePreview
fix.onclick = () => showLine(problemLine)
back.onclick = goBack
el('review').onclick = downloadReview
previous.onclick = () => step(-1)
next.onclick = () => step(1)
el('save').onclick = () => {
  saved = saveDraft(current())
  const bank = banks[selected]
  if (!bank) return offer(saved, ownName('txt'), 'Open the saved .txt file here to continue editing later.')
  bank.draft = current()
  bank.saved = saved
  paintBank(bank)
  paintHead()
  const others = banks.filter(isUnsaved).length
  const left = others ? ' ' + countOf(others, 'other bank') + (others === 1 ? ' has' : ' have') + ' edits that are not saved yet.' : ''
  offer(saved, bank.file, 'Saved as ' + bank.file + '. It can replace that file in the pack’s lessons folder. Open it here to continue editing later.' + left)
}
download.onclick = () => {
  if (!studentHtml) return
  const bank = banks[selected]
  if (!bank) return offer(studentHtml, ownName('html'), 'Open the downloaded game in a browser to try it before sharing.')
  const listedAs = title.value.trim() === bank.title ? null : bank.title
  offer(studentHtml, bank.slug + '.html', 'Saved as ' + bank.slug + '.html. Put it in the pack’s student folder in place of the old game.' + staleIndex(listedAs, bank.built, gameSize))
}

// A double-click on a button that moves the page (Edit row, a bank, a view) would land its second
// click on whatever came under the pointer: another button, or a spot in the lesson box, which
// would drop the selected row. The rest of that click is ignored. A new click starts afresh.
for (const type of ['mousedown', 'click'] as const) {
  document.addEventListener(type, (event) => {
    if (event.detail < 2) {
      if (type === 'mousedown') moved = false
    } else if (moved) {
      event.preventDefault()
      event.stopPropagation()
    }
  }, true)
}

if (pack && banks.length) {
  // Several saved lessons can be opened at once: each goes back into its bank.
  file.multiple = true
  document.title = pack.title + ' - Offbeat Teacher Kit'
  el('heading').textContent = pack.title
  el('lede').textContent = 'Check each question bank, adjust it and download its game again. Everything stays in your browser.'
  el('banks').hidden = false
  el('review').hidden = !pack.review
  banks.forEach(bank => paintBank(bank))
  selected = 0
  load(banks[0]!.draft, true)
  // Edits live on this page only. Ask before a reload or a closed tab throws unsaved ones away.
  window.addEventListener('beforeunload', (event) => {
    const open = banks[selected]
    if (open) open.draft = current()
    if (!banks.some(isUnsaved)) return
    event.preventDefault()
    event.returnValue = true
  })
} else {
  load(readDraft(example, 'Sample lesson'))
}
