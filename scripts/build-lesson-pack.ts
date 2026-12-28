// Build a named lesson pack from a directory of lesson files kept outside this project.
//
//   npm run build:pack -- <input-dir> --out <output-dir> [--strict]
//
// <input-dir> holds lesson files (*.txt, the teacher kit's "Save lesson" format, starting
// with "# Title: ...") and an optional pack.json:
//   { "title": "Pack name", "date": "YYYY-MM-DD", "lessons": ["file.txt", ...],
//     "review": { "title": "Cumulative review" } | false }
// An optional notes/ folder is copied into the teacher output unchanged and listed in manifest.json.
//
// Output: student/ (index.html, one game per lesson, the cumulative review) and
// teacher/ (editable lessons, the answer key as a page and as question-bank.csv, the
// teacher kit opening on this pack's question banks, the guide), plus manifest.json.
// Student files embed their answers: they are for practice, not assessment. A question's
// difficulty rating and note are for the teacher and reach the teacher/ files only.
import { createHash } from 'node:crypto'
import { closeSync, cpSync, existsSync, mkdirSync, openSync, readSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { makeGame, readDraft } from '../classroom/export'
import { parseLesson, type QuestionDetail } from '../classroom/lesson'
import { combineBanks, countDifficulties, countOf, describeCounts, LEVEL_NAMES, titleFits } from '../classroom/pack'
import { ROUNDS_PER_GAME, type QuestionFile } from '../src/engine/types'
import { buildKit, escapeHtml, icon, leakedPractice, offbeatNotice, read } from './kit-lib'

export interface PackConfig {
  title?: string
  date?: string
  lessons?: string[]
  review?: { title?: string } | false
}

export interface PackLesson {
  file: string
  title: string
  slug: string
  text: string
  questions: QuestionFile[]
  /** details[i] is the teacher's rating and note for questions[i]. Never written to a student file. */
  details: QuestionDetail[]
  warnings: string[]
}

export interface Pack {
  title: string
  date: string
  lessons: PackLesson[]
  review: { title: string; slug: string; questions: QuestionFile[] } | null
}

const MANIFEST = 'manifest.json'

export function slugify(title: string): string {
  const slug = title.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/, '')
  return slug || 'lesson'
}

/** Read and validate a pack directory. Throws one message listing every problem found. */
export function readPack(inputDir: string, today = new Date().toISOString().slice(0, 10)): Pack {
  const input = resolve(inputDir)
  if (!existsSync(input) || !statSync(input).isDirectory()) throw new Error(`No lesson directory at ${input}`)
  const configPath = join(input, 'pack.json')
  const config: PackConfig = existsSync(configPath) ? JSON.parse(read(configPath)) as PackConfig : {}
  const problems: string[] = []
  const date = config.date ?? today
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) problems.push('pack.json: date must be YYYY-MM-DD')
  const title = (config.title ?? basename(input)).trim()
  if (!title || title.length > 80) problems.push('Give the pack a title of 1 to 80 characters')

  const files = config.lessons ?? readdirSync(input).filter(f => f.toLowerCase().endsWith('.txt'))
    .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
  if (!files.length) problems.push(`No lesson files (*.txt) in ${input}`)
  const lessons: PackLesson[] = []
  const titles = new Map<string, string>()
  // student/index.html is the page that lists the games, so no game may take that name.
  const slugs = new Set<string>(['index'])
  for (const file of files) {
    const path = join(input, file)
    if (!existsSync(path)) { problems.push(`${file}: listed in pack.json but missing`); continue }
    const draft = readDraft(read(path), basename(file).replace(/\.[^.]*$/, ''))
    const lessonTitle = draft.title.trim()
    if (!titleFits(lessonTitle)) problems.push(`${file}: give the lesson a title of 1 to 60 characters`)
    const seen = titles.get(lessonTitle.toLowerCase())
    if (seen) problems.push(`${file}: the title "${lessonTitle}" is already used by ${seen}`)
    titles.set(lessonTitle.toLowerCase(), file)
    let slug = slugify(lessonTitle)
    for (let n = 2; slugs.has(slug); n++) slug = slugify(lessonTitle) + '-' + n
    slugs.add(slug)
    // Every line number in a message counts the title and term-first lines that readDraft took off.
    const offset = read(path).split(/\r\n?|\n/).length - draft.text.split('\n').length
    const parsed = parseLesson(draft.text, draft.reverse, date, offset + 1)
    for (const e of parsed.errors) problems.push(`${file}: ${e}`)
    lessons.push({ file, title: lessonTitle, slug, text: read(path), questions: parsed.questions, details: parsed.details, warnings: parsed.warnings.map(w => `${file}: ${w}`) })
  }

  let review: Pack['review'] = null
  if (config.review !== false && lessons.length > 1) {
    const { questions, problems: repeats } = combineBanks(lessons.map(l => ({ label: l.file, questions: l.questions })))
    problems.push(...repeats)
    const reviewTitle = (config.review && config.review.title ? config.review.title : 'Cumulative review').trim()
    if (reviewTitle.length > 60) problems.push('pack.json: the review title must be at most 60 characters')
    let slug = slugify(reviewTitle)
    for (let n = 2; slugs.has(slug); n++) slug = slugify(reviewTitle) + '-' + n
    if (questions.length < ROUNDS_PER_GAME) problems.push(`The cumulative review needs at least ${ROUNDS_PER_GAME} questions`)
    review = { title: reviewTitle, slug, questions }
  }
  if (problems.length) throw new Error(problems.join('\n'))
  return { title, date, lessons, review }
}

const page = (title: string, body: string, extraStyle = '') =>
  '<!doctype html><html lang="en"><head><meta charset="UTF-8">' +
  '<meta name="viewport" content="width=device-width, initial-scale=1">' +
  '<meta name="color-scheme" content="light dark"><link rel="icon" href="' + icon() + '">' +
  '<title>' + escapeHtml(title) + '</title><style>' + PAGE_STYLE + extraStyle + '</style></head><body>' + body + '\n' + offbeatNotice() + '</body></html>'

const PAGE_STYLE = `
*{box-sizing:border-box}body{margin:0;font:17px/1.5 "Segoe UI",system-ui,sans-serif;color:#142946;background:#f4f3eb}
main{max-width:760px;margin:0 auto;padding:28px 16px 40px}h1{font-size:1.9rem;line-height:1.2;margin:0 0 6px}
h1,a.game{overflow-wrap:anywhere}
.sub{margin:0 0 22px;color:#3c4e66}ol,ul{padding:0;margin:0;list-style:none}
a.game{display:flex;justify-content:space-between;align-items:center;gap:12px;min-height:56px;margin:0 0 10px;
padding:12px 18px;border-radius:14px;background:#fffcf5;border:1px solid #ced9dc;color:#142946;text-decoration:none;font-weight:650}
a.game span{font-weight:500;color:#3c4e66;font-size:.92rem;white-space:nowrap}
a.game:hover{border-color:#006861}a.game:focus-visible{outline:3px solid #0778ae;outline-offset:3px}
a.review{background:#142946;color:#fffcf5;border-color:#142946}a.review span{color:#d8e2ef}
h2{font-size:1.05rem;margin:26px 0 10px;color:#3c4e66}footer{margin-top:28px;color:#3c4e66;font-size:.92rem}
@media (prefers-color-scheme:dark){body{background:#0b1424;color:#eef2f7}.sub,footer,h2{color:#b8c4d6}
a.game{background:#13213a;border-color:#2b3d5c;color:#eef2f7}a.game span{color:#b8c4d6}
a.review{background:#ffd166;color:#0b1424;border-color:#ffd166}a.review span{color:#3a2c00}}`

export function studentIndex(pack: Pack): string {
  const count = (n: number) => countOf(n, 'question')
  const items = pack.lessons.map(l =>
    `<li><a class="game" href="${encodeURIComponent(l.slug)}.html">${escapeHtml(l.title)}<span>${count(l.questions.length)}</span></a></li>`)
  const review = pack.review
    ? `<h2>Mix every unit</h2><a class="game review" href="${encodeURIComponent(pack.review.slug)}.html">${escapeHtml(pack.review.title)}<span>${count(pack.review.questions.length)}</span></a>`
    : ''
  return page(pack.title, `<main><h1>${escapeHtml(pack.title)}</h1>
<p class="sub">Choose a unit to practice. Each game asks seven questions, with 25 seconds for each.</p>
<nav aria-label="Units"><ol>${items.join('')}</ol>${review}</nav>
<footer>Practice only: scores stay on this device and nothing is sent anywhere.</footer></main>`)
}

// Two things are special in a pack with notes (main.noted).
// Its Note column gets more room wherever its rows are not cards: "not screen and
// (max-width:720px)" is every window that the card layout is not for.
// On paper the cells of a row float side by side and the note stands under them, across the
// table. The table stays a table, so its head is printed again on every page: cells that are no
// table cells share the one cell the browser makes for their row. The heads are a flex row with
// the widths of the cells under them: on narrow paper a head of two words wraps inside its
// column, and the rule under the four heads stays level. "Print without notes" is read by one
// print rule, through :has(). A browser that does not know :has() drops that rule alone, so
// there the box does nothing and the notes print.
const KEY_STYLE = `
main{max-width:1080px}.sub{max-width:74ch}.sub+.sub{margin-top:-12px}.sub a,.contents a{color:#00544e;font-weight:650}
a:focus-visible{outline:3px solid #0778ae;outline-offset:2px;border-radius:3px}
.pick{margin:-22px 0 14px}.pick label{display:inline-flex;align-items:center;gap:10px;min-height:44px;font-weight:650;cursor:pointer}
.pick input{flex:none;width:22px;height:22px;margin:0;accent-color:#006861}.pick input:focus-visible{outline:3px solid #0778ae;outline-offset:3px}
nav h2{margin-top:0}.contents{list-style:decimal;padding-left:1.7em}.contents li{margin:0 0 6px}
.contents span{display:inline-block;margin-left:.6em;color:#3c4e66;font-size:.92rem}
section{margin-top:34px}section h2{margin:0 0 2px;font-size:1.35rem;color:#142946}
.counts{margin:0 0 12px;color:#3c4e66;font-size:.95rem}section h2,.contents li,.counts{overflow-wrap:anywhere}
table{width:100%;border-collapse:separate;border-spacing:0;border:1px solid #ced9dc;border-radius:14px;background:#fffcf5;overflow:hidden}
th,td{padding:10px 14px;text-align:left;vertical-align:top;border-top:1px solid #ced9dc;overflow-wrap:anywhere}
thead th{border-top:0;background:#e9ece3;color:#3c4e66;font-size:.8rem;letter-spacing:.05em;text-transform:uppercase;white-space:nowrap;overflow-wrap:normal}
td.n{width:3.2em;padding-right:0;text-align:right;color:#3c4e66;font-variant-numeric:tabular-nums}
th.q{width:36%;font-weight:650}td.a{width:24%;color:#006861}td.a p{margin:3px 0 0;color:#9b2c1d;font-size:.92rem}
td.d{width:7.4em;font-weight:650;white-space:nowrap}td.d.none{font-weight:400;color:#3c4e66}
td.note{white-space:pre-line;font-size:.95rem}
@media not screen and (max-width:720px){.noted th.q{width:30%}.noted td.a{width:20%}}
@media screen and (max-width:720px){
table,thead,tbody,tr,th,td{display:block}thead{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
table{border:0;border-radius:0;background:none;overflow:visible}
tbody tr{display:grid;grid-template-columns:1.9em minmax(0,1fr);margin:0 0 10px;padding:12px 14px 13px;border:1px solid #ced9dc;border-radius:14px;background:#fffcf5}
tbody th.q,tbody td.n,tbody td.a,tbody td.d,tbody td.note{grid-column:2;width:auto;padding:0;border:0}
tbody td.n{grid-column:1;grid-row:1/span 4;text-align:left}td.n::after{content:"."}.contents span{display:block;margin-left:0}
td.a{margin-top:2px}td.d{margin-top:8px;font-size:.92rem;white-space:normal}td.d::before{content:"Difficulty: ";font-weight:400;color:#3c4e66}
td.note{margin-top:4px}td.note::before{content:"Note: ";color:#3c4e66}td.note:empty{display:none}}
@media screen and (prefers-color-scheme:dark){.sub a,.contents a{color:#7fd6c9}.contents span,.counts,td.n,td.d.none,td.d::before,td.note::before{color:#b8c4d6}
a:focus-visible,.pick input:focus-visible{outline-color:#ffd166}.pick input{accent-color:#7fd6c9}section h2{color:#eef2f7}table,tbody tr{background:#13213a;border-color:#2b3d5c}th,td{border-color:#2b3d5c}
thead th{background:#1b2d4d;color:#b8c4d6}td.a{color:#7fd6c9}td.a p{color:#ff9d8a}}
@media screen and (max-width:720px) and (prefers-color-scheme:dark){table{background:none}}
@media print{@page{margin:14mm}body{background:#fff;color:#000;font-size:11pt}main{max-width:none;padding:0}
h1{font-size:18pt}h2,.sub,.counts,.contents span,section h2,td.n,td.d.none,td.a,td.a p,thead th,.sub a,.contents a{color:#000}
.sub a,.contents a{text-decoration:none}section{margin-top:18pt}section h2{font-size:14pt;break-after:avoid}.counts{break-after:avoid}
table{border-color:#555;border-radius:0;background:#fff;overflow:visible}th,td{padding:5pt 7pt;border-color:#999}th.q{width:33%}td.a{width:22%}td.d{width:6.2em}thead{display:table-header-group}
thead th{background:#fff;border-bottom:1.5pt solid #000}tr{break-inside:avoid}td.a p{font-style:italic}.pick{display:none}
.noted th,.noted td{display:block;float:left}.noted td.n,.noted thead th:first-child{width:32pt}
.noted th.q,.noted thead th:nth-child(2){width:40%}.noted td.a,.noted thead th:nth-child(3){width:calc(60% - 110pt)}
.noted td.d,.noted thead th:nth-child(4){width:78pt}.noted thead th:nth-child(5){display:none}
.noted thead tr{display:flex}.noted thead th{white-space:normal}
.noted td.note{float:none;clear:both;width:auto;padding:0 7pt 5pt 39pt;border-top:0;font-size:10pt}
.noted td.note::before{content:"Note: ";font-weight:650}.noted td.note:empty{display:none}
main:has(#without-notes:checked) td.note{display:none}}`

/**
 * The printable teacher copy: a contents list, then one table per question bank with each
 * question's accepted answers, never-credited words, difficulty and note. It runs no script.
 * On a screen a note is the last cell of its row. On paper it stands under its row, unless the
 * teacher ticks "Print without notes", a box that a pack with notes gets.
 */
export function answerKey(pack: Pack): string {
  const count = (n: number) => countOf(n, 'question')
  // Each number stays on the line of its word.
  const tally = (details: QuestionDetail[]) =>
    (count(details.length) + ' · ' + describeCounts(countDifficulties(details))).replace(/(\d) /g, '$1&nbsp;')
  // The Note column is there only when the pack has a note to show.
  const noted = pack.lessons.some(l => l.details.some(d => d.note))
  const head = ['No.', 'Question', 'Accepted answers', 'Difficulty', ...(noted ? ['Note'] : [])]
    .map(name => `<th scope="col" role="columnheader">${name}</th>`).join('')
  const row = (q: QuestionFile, detail: QuestionDetail, n: number) =>
    `<tr role="row"><td class="n" role="cell">${n + 1}</td><th scope="row" role="rowheader" class="q">${escapeHtml(q.prompt)}</th>` +
    `<td class="a" role="cell">${q.answers.map(a => escapeHtml(a.displayName)).join(' · ')}` +
    (q.typoExclusions?.length ? `<p class="never">Never credited: ${q.typoExclusions.map(escapeHtml).join(' · ')}</p>` : '') + '</td>' +
    `<td class="d${detail.difficulty ? '' : ' none'}" role="cell">${LEVEL_NAMES[detail.difficulty ?? 'unrated']}</td>` +
    (noted ? `<td class="note" role="cell">${escapeHtml(detail.note)}</td>` : '') + '</tr>'
  // The table elements carry their roles because the narrow layout shows each row as a card.
  const section = (lesson: PackLesson, i: number) =>
    `<section id="bank-${i + 1}" aria-labelledby="bank-${i + 1}-title"><h2 id="bank-${i + 1}-title">${escapeHtml(lesson.title)}</h2>` +
    `<p class="counts">${tally(lesson.details)}</p><table role="table" aria-labelledby="bank-${i + 1}-title">` +
    `<thead role="rowgroup"><tr role="row">${head}</tr></thead><tbody role="rowgroup">` +
    lesson.questions.map((q, n) => row(q, lesson.details[n]!, n)).join('') + '</tbody></table></section>'
  const contents = pack.lessons.map((l, i) =>
    `<li><a href="#bank-${i + 1}">${escapeHtml(l.title)}</a><span>${tally(l.details)}</span></li>`).join('')
  const all = pack.lessons.flatMap(l => l.details)
  const banks = countOf(pack.lessons.length, 'question bank')
  return page(pack.title + ': answer key', `<main${noted ? ' class="noted"' : ''}><h1>${escapeHtml(pack.title)}: answer key</h1>
<p class="sub">Teacher copy. Every accepted answer earns 100 points; clear misspellings of them are corrected and credited, except the never-credited words. Do not share this page with students.</p>
<p class="sub">${banks}: ${tally(all)}. Difficulty ratings and notes are for you; students never see them. To change a question or its rating, open <a href="Offbeat%20Teacher%20Kit.html">Offbeat Teacher Kit.html</a> and choose its question bank. The same list is in <a href="question-bank.csv">question-bank.csv</a> for a spreadsheet.</p>
${noted ? '<p class="pick"><label><input type="checkbox" id="without-notes">Print without notes</label></p>\n' : ''}<nav aria-labelledby="contents-title"><h2 id="contents-title">Question banks</h2><ol class="contents">${contents}</ol></nav>
${pack.lessons.map(section).join('\n')}</main>`, KEY_STYLE)
}

// A spreadsheet runs a cell that starts with = + - or @ as a formula, and may skip spaces in
// front of one. An apostrophe in front keeps such a cell as the text it is, and so does one in
// front of a tab or a carriage return. A plain number such as -5 is left alone.
function csvCell(value: string): string {
  const formula = /^[=+\-@]/.test(value.trimStart()) && !/^[+-]?\d+(?:[.,]\d+)?$/.test(value.trim())
  const text = formula || /^[\t\r]/.test(value) ? "'" + value : value
  return /[",\r\n]|^\s|\s$/.test(text) ? '"' + text.replaceAll('"', '""') + '"' : text
}

/**
 * Every question of the pack as a spreadsheet: one row per question, in bank order. The file
 * starts with a byte-order mark and ends its rows with CRLF, which is what spreadsheet programs
 * expect of UTF-8 text. Answers are joined with " | ", the one character an answer cannot hold.
 * The lines of a note are joined with " / " and a blank line between them is dropped, so no cell
 * holds a line break and the file can be sorted, filtered and read line by line.
 */
export function questionBankCsv(pack: Pack): string {
  const rows = [['bank', 'number', 'question', 'accepted_answers', 'never_credited', 'difficulty', 'note']]
  for (const lesson of pack.lessons) {
    for (const [n, q] of lesson.questions.entries()) {
      const detail = lesson.details[n]!
      rows.push([lesson.title, String(n + 1), q.prompt, q.answers.map(a => a.displayName).join(' | '),
        (q.typoExclusions ?? []).join(' | '), detail.difficulty ?? '', detail.note.split('\n').filter(Boolean).join(' / ')])
    }
  }
  return '\uFEFF' + rows.map(cells => cells.map(csvCell).join(',') + '\r\n').join('')
}

const sha256 = (text: string) => createHash('sha256').update(text).digest('hex')

/**
 * The SHA-256 of a file's bytes, read a piece at a time. A notes file can be a recording that is
 * larger than Node reads in one piece, which is 2 GiB, and none has to fit in memory.
 */
function sha256File(path: string): string {
  const hash = createHash('sha256')
  const piece = Buffer.allocUnsafe(1 << 20)
  const file = openSync(path, 'r')
  try {
    for (let size = readSync(file, piece); size > 0; size = readSync(file, piece)) hash.update(piece.subarray(0, size))
  } finally {
    closeSync(file)
  }
  return hash.digest('hex')
}

/** Every file under a folder, the folders inside it included, by its path from that folder. */
function filesUnder(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry =>
    entry.isDirectory() ? filesUnder(join(dir, entry.name)).map(name => entry.name + '/' + name) : entry.isFile() ? [entry.name] : [])
}

/** Refuse to write anywhere a private pack could leak into the practice bundle or overwrite other work. */
function prepareOutput(out: string, projectRoot: string) {
  const bundled = resolve(projectRoot, 'src')
  if (out === bundled || out.startsWith(bundled + sep)) throw new Error('Never write a lesson pack under src/: it would be bundled into practice')
  if (existsSync(out)) {
    const entries = readdirSync(out)
    if (entries.length && !entries.includes(MANIFEST)) throw new Error(`${out} is not empty and was not made by this builder; choose an empty or new folder`)
    rmSync(out, { recursive: true, force: true })
  }
  mkdirSync(join(out, 'student'), { recursive: true })
  mkdirSync(join(out, 'teacher', 'lessons'), { recursive: true })
}

export async function buildPack(inputDir: string, outDir: string, options: { strict?: boolean; projectRoot?: string } = {}) {
  const projectRoot = resolve(options.projectRoot ?? '.')
  const input = resolve(inputDir)
  const bundled = resolve(projectRoot, 'src')
  if (input === bundled || input.startsWith(bundled + sep)) throw new Error('Keep lesson packs outside src/: files there are bundled into practice')
  const pack = readPack(input)
  const warnings = pack.lessons.flatMap(l => l.warnings)
  if (warnings.length && options.strict) throw new Error(warnings.join('\n'))
  const out = resolve(outDir)
  if (out === input || input.startsWith(out + sep)) throw new Error('Choose an output folder outside the lesson folder')
  prepareOutput(out, projectRoot)

  // The teacher's kit carries every lesson, so it opens on this pack's question banks.
  const kit = await buildKit(read(join(projectRoot, 'classroom', 'example.txt')).trimEnd(), undefined, {
    title: pack.title,
    date: pack.date,
    review: pack.review && { title: pack.review.title, slug: pack.review.slug },
    banks: pack.lessons.map(l => ({ file: basename(l.file), slug: l.slug, title: l.title, text: l.text })),
  })
  const files = new Map<string, string>()
  files.set('student/index.html', studentIndex(pack))
  for (const lesson of pack.lessons) files.set(`student/${lesson.slug}.html`, makeGame(kit.shell, lesson.title, lesson.questions))
  if (pack.review) files.set(`student/${pack.review.slug}.html`, makeGame(kit.shell, pack.review.title, pack.review.questions))
  for (const lesson of pack.lessons) files.set(`teacher/lessons/${basename(lesson.file)}`, lesson.text)
  files.set('teacher/answer-key.html', answerKey(pack))
  files.set('teacher/question-bank.csv', questionBankCsv(pack))
  files.set('teacher/Offbeat Teacher Kit.html', kit.editor)
  files.set('teacher/Teacher Guide.html', kit.guide)

  for (const [name, text] of files) {
    if (name.startsWith('student/')) {
      const leaked = leakedPractice(text)
      if (leaked.length) throw new Error(`${name} contains practice-bank content: ${leaked.slice(0, 3).join(', ')}`)
    }
    mkdirSync(dirname(join(out, name)), { recursive: true })
    writeFileSync(join(out, name), text)
  }
  // The notes are the teacher's own files, of any kind and size. They are copied as they are, and
  // the manifest lists each one by the hash of its bytes as they were written. Notes that are one
  // file and no folder are listed as teacher/notes.
  const notes = join(input, 'notes')
  const kept = join(out, 'teacher', 'notes')
  const copied: [string, string][] = []
  if (existsSync(notes)) {
    cpSync(notes, kept, { recursive: true })
    const names = statSync(kept).isDirectory() ? filesUnder(kept).map(name => 'teacher/notes/' + name) : ['teacher/notes']
    for (const name of names) copied.push([name, sha256File(join(out, name))])
  }

  const manifest = {
    title: pack.title,
    date: pack.date,
    lessons: pack.lessons.map(l => ({ title: l.title, file: l.file, student: `student/${l.slug}.html`, questions: l.questions.length,
      answers: l.questions.reduce((n, q) => n + q.answers.length, 0), difficulty: countDifficulties(l.details) })),
    review: pack.review && { title: pack.review.title, student: `student/${pack.review.slug}.html`, questions: pack.review.questions.length },
    files: Object.fromEntries([...[...files].map(([name, text]): [string, string] => [name, sha256(text)]), ...copied].sort(([a], [b]) => a.localeCompare(b))),
    warnings,
  }
  writeFileSync(join(out, MANIFEST), JSON.stringify(manifest, null, 2) + '\n')
  return { pack, out, manifest, warnings }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2)
  const strict = args.includes('--strict')
  const outFlag = args.indexOf('--out')
  const input = args.find((a, i) => !a.startsWith('--') && i !== outFlag + 1)
  if (!input || outFlag < 0 || !args[outFlag + 1]) {
    console.error('Usage: npm run build:pack -- <lesson-dir> --out <output-dir> [--strict]')
    process.exit(2)
  }
  try {
    const { pack, out, warnings } = await buildPack(input, args[outFlag + 1]!, { strict })
    for (const w of warnings) console.warn('warning: ' + w)
    const n = pack.lessons.reduce((sum, l) => sum + l.questions.length, 0)
    console.log(`Built "${pack.title}": ${pack.lessons.length} lessons, ${n} questions` +
      (pack.review ? `, review of ${pack.review.questions.length}` : '') + ` -> ${relative(process.cwd(), out) || '.'}`)
  } catch (error) {
    console.error((error as Error).message)
    process.exit(1)
  }
}
