// Build the sample lesson pack and play it the way students and teachers open it: from disk, offline.
//   npx tsx scripts/check-lesson-pack.ts [pack-dir]
import { strict as assert } from 'node:assert'
import { createHash } from 'node:crypto'
import fs, { existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { syncBuiltinESMExports } from 'node:module'
import { tmpdir } from 'node:os'
import { basename, join, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium, expect } from '@playwright/test'
import { readDraft, saveDraft, type Draft } from '../classroom/export'
import { parseLesson, ratingColumn, setDifficulty } from '../classroom/lesson'
import { countDifficulties, countOf, describeCounts, LEVEL_NAMES, tidyRows } from '../classroom/pack'
import type { QuestionFile } from '../src/engine/types'
import { buildPack, readPack } from './build-lesson-pack'
import { buildKit, escapeHtml, leakedPractice, read } from './kit-lib'

// Read a CSV file the way a spreadsheet does: a row ends at CRLF, and a quoted cell may hold
// commas, line breaks and doubled quotes.
function readCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const char = text[i]!
    if (quoted) {
      if (char !== '"') cell += char
      else if (text[i + 1] === '"') { cell += '"'; i++ }
      else quoted = false
    } else if (char === '"' && !cell) quoted = true
    else if (char === ',') { row.push(cell); cell = '' }
    else if (char === '\r' && text[i + 1] === '\n') { rows.push([...row, cell]); row = []; cell = ''; i++ }
    else cell += char
  }
  assert(!quoted && !row.length && !cell, 'the spreadsheet ends with a complete row')
  return rows
}

// How far apart two colours are, as WCAG counts it: from 1 for the same colour to 21 for black
// on white. Each colour is written the way a browser reports it, as rgb(r, g, b).
function contrast(one: string, other: string): number {
  const light = (colour: string) => {
    const [r, g, b] = (colour.match(/[\d.]+/g) ?? []).map((part) => {
      const share = Number(part) / 255
      return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4
    })
    assert(r !== undefined && g !== undefined && b !== undefined, `${colour} is a colour written as rgb(r, g, b)`)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const [more, less] = [light(one), light(other)].sort((a, b) => b - a) as [number, number]
  return (more + 0.05) / (less + 0.05)
}

const input = resolve(process.argv[2] ?? 'classroom/examples/sample-pack')
const work = mkdtempSync(join(tmpdir(), 'offbeat-pack-'))
try {
  const out = join(work, 'out')
  const { pack, manifest } = await buildPack(input, out)
  const file = (name: string) => readFileSync(join(out, name), 'utf8')
  const student = (slug: string) => file(`student/${slug}.html`)
  // A string as a game file holds it: inside JSON, with < written as an escape.
  const inJson = (line: string) => JSON.stringify(line).slice(1, -1).replaceAll('<', '\\u003c')

  // Isolation: each game holds its own questions only; the review holds every lesson's.
  for (const lesson of pack.lessons) {
    const html = student(lesson.slug)
    for (const other of pack.lessons) {
      for (const q of other.questions) {
        assert.equal(html.includes(inJson(q.prompt)), other === lesson, `${lesson.slug} and "${q.prompt}"`)
      }
    }
    assert.deepEqual(leakedPractice(html), [], `${lesson.slug} must not carry practice questions`)
  }
  assert(pack.review, 'the sample pack has a review')
  const review = student(pack.review.slug)
  for (const q of pack.lessons.flatMap(l => l.questions)) assert(review.includes(inJson(q.prompt)), `the review and "${q.prompt}"`)
  const index = file('student/index.html')
  assert(!/<script/i.test(index), 'the index runs no script')
  for (const q of pack.lessons.flatMap(l => l.questions)) {
    assert(!index.includes(q.prompt), 'the index shows no question')
    for (const a of q.answers) if (a.displayName.length > 3) assert(!index.includes('>' + a.displayName), 'the index shows no answer')
  }
  // The answer key is a page to read and print: every question and blocked word, and no script.
  // Its tables are read cell by cell in the browser below.
  const key = file('teacher/answer-key.html')
  assert(!/<script/i.test(key), 'the answer key runs no script')
  for (const q of pack.lessons.flatMap(l => l.questions)) assert(key.includes(escapeHtml(q.prompt)), q.prompt)
  for (const q of pack.lessons.flatMap(l => l.questions)) {
    if (q.typoExclusions?.length) assert(key.includes('Never credited: ' + q.typoExclusions.map(escapeHtml).join(' · ')), q.prompt)
  }
  for (const lesson of pack.lessons) assert.equal(file(`teacher/lessons/${lesson.file}`), lesson.text)

  // What a teacher audits in each bank: every question's rating and note, read from the lesson file.
  const banks = pack.lessons.map(lesson => {
    const draft = readDraft(lesson.text, lesson.title)
    const { questions, details } = parseLesson(draft.text, draft.reverse, pack.date)
    assert.deepEqual(questions, lesson.questions, `${lesson.file} reads the same in the kit as in the build`)
    return { lesson, draft, details, counts: countDifficulties(details) }
  })
  assert.deepEqual(manifest.lessons.map(l => l.difficulty), banks.map(bank => bank.counts), 'the manifest counts each bank\'s ratings')

  // question-bank.csv: one row per question with its rating and note, in a form a spreadsheet opens
  // as it is (a byte-order mark, CRLF after each row, quotes around a cell with a comma or a quote).
  // The lines of a note are joined with " / ", so every row is one line of the file.
  const csv = file('teacher/question-bank.csv')
  assert(readFileSync(join(out, 'teacher', 'question-bank.csv')).subarray(0, 3).equals(Buffer.from([0xef, 0xbb, 0xbf])), 'the spreadsheet starts with a byte-order mark')
  const sheet = readCsv(csv.slice(1))
  assert.deepEqual(sheet[0], ['bank', 'number', 'question', 'accepted_answers', 'never_credited', 'difficulty', 'note'])
  assert.deepEqual(sheet.flatMap((cells, row) => cells.filter(cell => /[\r\n]/.test(cell)).map(cell => `row ${row + 1}: ${JSON.stringify(cell)}`)), [], 'no cell of the spreadsheet holds a line break')
  // A cell that a spreadsheet would run as a formula is led by an apostrophe. So is one that
  // starts with a tab or a carriage return, and one with spaces in front of the sign.
  const typed = (cell: string) => cell.replace(/^'(?=[\t\r]|\s*[=+\-@])/, '')
  assert.deepEqual(sheet.slice(1).map(cells => cells.map(typed)), banks.flatMap(({ lesson, details }) => lesson.questions.map((q, n) => [
    lesson.title, String(n + 1), q.prompt, q.answers.map(a => a.displayName).join(' | '), (q.typoExclusions ?? []).join(' | '),
    details[n]!.difficulty ?? '', details[n]!.note.split('\n').filter(Boolean).join(' / '),
  ].map(typed))), 'the spreadsheet lists every question with its answers, rating and note')
  assert(sheet.slice(1).every(cells => cells.every(cell => !/^[\t\r]|^\s*[=@]|^\s*[+-](?!\d+([.,]\d+)?\s*$)/.test(cell))), 'no cell of the spreadsheet starts a formula')

  // None of it reaches a student: no tag, no note and not the word "difficulty" in any student file.
  const noteLines = banks.flatMap(bank => bank.details.flatMap(d => d.note.split('\n'))).filter(line => line.length >= 8)
  // `holds` is what the file is meant to show. A question may itself say "difficulty", so only
  // the words that its own titles and questions do not account for are a leak.
  const ratingWords = (text: string) => text.match(/\[\s*(?:easy|medium|hard)\s*\]|difficulty/gi) ?? []
  const teacherOnly = (html: string, holds: unknown) => {
    const own = JSON.stringify(holds).replaceAll('<', '\\u003c')
    return [
      ...(ratingWords(html).length > ratingWords(own).length ? ratingWords(html) : []),
      ...noteLines.filter(line => !own.includes(inJson(line)) && (html.includes(line) || html.includes(inJson(line)))),
    ]
  }
  const studentHolds = new Map<string, unknown>([
    ['index.html', [pack.title, pack.review.title, pack.lessons.map(l => l.title)]],
    [pack.review.slug + '.html', [pack.review.title, pack.review.questions]],
    ...pack.lessons.map((l): [string, unknown] => [l.slug + '.html', [l.title, l.questions]]),
  ])
  assert.deepEqual(readdirSync(join(out, 'student')).sort(), [...studentHolds.keys()].sort(), 'an index, one game per lesson and the review')
  for (const [name, holds] of studentHolds) assert.deepEqual(teacherOnly(file('student/' + name), holds), [], `student/${name} must carry no rating or note`)
  // The sample pack is this script's own example, so it must hold everything the script claims to
  // check: both ways to rate, every level, an unrated question and notes. None of its questions
  // says "difficulty", so for it the test is absolute: no student file holds a tag, that word or a note.
  if (!process.argv[2]) {
    assert.deepEqual(banks.map(bank => ratingColumn(bank.draft.text)?.column ?? null).sort(), [0, null], 'one sample lesson is rated with tags, the other in a Difficulty column')
    const all = countDifficulties(banks.flatMap(bank => bank.details))
    assert(all.easy && all.medium && all.hard && all.unrated, 'the sample has easy, medium, hard and unrated questions')
    const sampleNotes = banks.flatMap(bank => bank.details.map(d => d.note)).filter(Boolean)
    assert(sampleNotes.length >= 3 && sampleNotes.some(note => note.includes('\n')), 'the sample has notes, one of them on two lines')
    for (const name of studentHolds.keys()) {
      const html = file('student/' + name)
      assert.deepEqual(ratingWords(html), [], `student/${name} holds no tag and not the word "difficulty"`)
      for (const line of sampleNotes.flatMap(note => note.split('\n'))) assert(!html.includes(line) && !html.includes(inJson(line)), `student/${name} and the note "${line}"`)
    }
  }
  const notes = join(input, 'notes')
  const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true })
    .flatMap(e => e.isDirectory() ? walk(join(dir, e.name)).map(f => e.name + '/' + f) : [e.name])
  // A notes file can be of any kind, so it is compared and hashed as bytes, never as text.
  const sha256 = (data: Uint8Array) => createHash('sha256').update(data).digest('hex')
  const copied = existsSync(notes) ? walk(notes) : []
  for (const name of copied) assert(readFileSync(join(out, 'teacher', 'notes', name)).equals(readFileSync(join(notes, name))), `teacher/notes/${name} is a copy of the pack's file`)
  // The manifest lists every file of the pack but itself, the copied notes too, with the hash of its bytes.
  const listsAll = (files: Record<string, string>, dir: string) => {
    assert.deepEqual(Object.keys(files).sort(), walk(dir).filter(name => name !== 'manifest.json').sort(), 'the manifest lists every file of the pack')
    for (const [name, hash] of Object.entries(files)) assert.equal(sha256(readFileSync(join(dir, name))), hash, `manifest hash for ${name}`)
  }
  listsAll(manifest.files, out)
  if (!process.argv[2]) assert(copied.length > 0, 'the sample pack has a notes folder, so its manifest lists a copied file')

  // Guards: a repeated question across lessons, and an output folder the builder did not make.
  const dup = join(work, 'dup')
  mkdirSync(dup)
  const firstLesson = pack.lessons[0]!
  writeFileSync(join(dup, 'a.txt'), firstLesson.text)
  writeFileSync(join(dup, 'b.txt'), '# Title: Copy of the first lesson\n' + firstLesson.text.split('\n').slice(1).join('\n'))
  assert.throws(() => readPack(dup), /also appears in a\.txt/)
  const foreign = join(work, 'foreign')
  mkdirSync(foreign)
  writeFileSync(join(foreign, 'keep.txt'), 'keep')
  await assert.rejects(buildPack(input, foreign), /not made by this builder/)
  assert.deepEqual(readdirSync(foreign), ['keep.txt'])

  let blockedPlayed = 0
  const browser = await chromium.launch()
  try {
    const context = await browser.newContext({ reducedMotion: 'reduce', offline: true, viewport: { width: 390, height: 844 } })
    const faults: string[] = []
    context.on('request', request => { if (/^https?:/.test(request.url())) faults.push(request.url()) })
    context.on('page', p => p.on('pageerror', e => faults.push(e.message)))
    const page = await context.newPage()
    const indexPage = pathToFileURL(join(out, 'student', 'index.html')).href
    await page.goto(indexPage)
    // A title that is one long word wraps on a phone, so the index never scrolls sideways. The
    // pack's own titles may all be short, so the word is written into the page as it was built.
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 844 })
      const spare = await page.evaluate(() => {
        const word = 'Incomprehensibilities'.repeat(3)
        document.querySelector('h1')!.textContent = word
        for (const link of document.querySelectorAll('a.game')) link.firstChild!.textContent = word
        return innerWidth - document.documentElement.scrollWidth
      })
      assert(spare >= 0, `the index fits a phone ${width} px wide when a title is one long word (${-spare} px too wide)`)
    }
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(indexPage)
    // Prefer a lesson with a blocked near miss, so the exclusion is played for real.
    const lesson = pack.lessons.find(l => l.questions.some(q => q.typoExclusions?.length)) ?? pack.lessons[0]!
    // A game's link is found by its file: one title can start another, and may hold any character.
    const gameLink = (slug: string) => page.locator(`a.game[href="${encodeURIComponent(slug)}.html"]`)
    await expect(gameLink(lesson.slug)).toContainText(lesson.title)
    await gameLink(lesson.slug).click()
    const item = (id: string) => page.getByTestId(id)
    await expect(page.locator('.tagline')).toHaveText(lesson.title)
    await item('start').click()
    let total = 0
    for (let i = 0; i < 7; i++) {
      await expect(item('round-counter')).toHaveText('Round ' + (i + 1) + ' of 7')
      const prompt = (await item('prompt').textContent())!.trim()
      const q = lesson.questions.find(x => x.prompt === prompt)!
      const blocked = q.typoExclusions?.[0]
      await item('answer-input').fill(blocked ?? q.answers.at(-1)!.displayName)
      await item('submit').click()
      if (blocked) {
        await expect(item('result-points')).toHaveText('0 pts')
        await expect(item('result-outcome')).toHaveText('Not in our answer bank')
        blockedPlayed++
      } else {
        await expect(item('result-points')).toHaveText('+100 pts')
        total += 100
      }
      await page.waitForTimeout(350) // the Next double-activation guard
      await item('next').click()
    }
    await expect(item('total')).toHaveText(total + ' pts')
    assert.equal(total, 700 - 100 * blockedPlayed)
    await page.goto(indexPage)
    await expect(gameLink(pack.review.slug)).toContainText(pack.review.title)
    await gameLink(pack.review.slug).click()
    await expect(page.locator('.tagline')).toHaveText(pack.review.title)
    await item('start').click()
    await expect(item('round-counter')).toHaveText('Round 1 of 7')
    const prompt = (await item('prompt').textContent())!.trim()
    assert(pack.review.questions.some(q => q.prompt === prompt))
    // The same in a pack where one title starts another and the review's title holds marks that a
    // pattern would read as its own: every link on the index page opens its own game.
    const twins = join(work, 'twins')
    mkdirSync(twins)
    for (const [name, title] of [['one.txt', 'Unit 1'], ['ten.txt', 'Unit 10']] as const) {
      writeFileSync(join(twins, name), [`# Title: ${title}`, ...Array.from({ length: 7 }, (_, i) => `What is fact ${i + 1} of ${title}? | fact ${name[0]}${i + 1}`)].join('\n'))
    }
    writeFileSync(join(twins, 'pack.json'), JSON.stringify({ title: 'Twin titles', date: pack.date, lessons: ['one.txt', 'ten.txt'], review: { title: 'Review (Units 1 + 10)' } }))
    const twinsOut = join(work, 'twins-out')
    const built = await buildPack(twins, twinsOut)
    const twin = built.pack
    for (const game of [...twin.lessons, twin.review!]) {
      await page.goto(pathToFileURL(join(twinsOut, 'student', 'index.html')).href)
      await gameLink(game.slug).click()
      await expect(page.locator('.tagline')).toHaveText(game.title)
    }
    // This pack has no note and no notes folder. Its answer key offers nothing about notes, and
    // its manifest lists the files the builder wrote and no other.
    assert(!/<input|<label|class="noted"/.test(readFileSync(join(twinsOut, 'teacher', 'answer-key.html'), 'utf8')), 'an answer key without notes has no box to print without them')
    listsAll(built.manifest.files, twinsOut)
    assert.deepEqual(Object.keys(built.manifest.files).filter(name => name.startsWith('teacher/notes')), [])
    // With a notes folder, the manifest also lists every file under teacher/notes, a folder inside
    // it included, in order with the rest. A file that is not text is hashed as the bytes it is,
    // and so is one that is longer than the piece the builder reads at a time.
    const scan = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0xff, 0xfe, 0xc3, 0x28, 0x80])
    const plan = Buffer.from('Plan for the first week.\r\n')
    const recording = Buffer.alloc(2_500_000)
    for (let i = 0; i < recording.length; i++) recording[i] = (i * 7 + (i >> 9)) % 251
    mkdirSync(join(twins, 'notes', 'week 1'), { recursive: true })
    writeFileSync(join(twins, 'notes', 'scan.png'), scan)
    writeFileSync(join(twins, 'notes', 'week 1', 'plan.txt'), plan)
    writeFileSync(join(twins, 'notes', 'recording.mp4'), recording)
    // Node reads no file over 2 GiB in one piece, and a notes file can be a recording that large,
    // which is too heavy to make here. So while a pack with notes is built, reading any of its
    // copied notes whole fails here, as it does for such a file: the builder has to hash each one
    // a piece at a time. node:fs gives every module the same readFileSync, so the one that stands
    // in for it during the build is the builder's too.
    const notesOut = join(twinsOut, 'teacher', 'notes')
    const readWhole = fs.readFileSync
    const refuseNotes = (...args: Parameters<typeof readWhole>) => {
      if (typeof args[0] === 'string' && (resolve(args[0]) + sep).startsWith(notesOut + sep)) throw new RangeError(`${args[0]} was read whole`)
      return readWhole(...args)
    }
    const buildInPieces = async () => {
      Object.assign(fs, { readFileSync: refuseNotes })
      syncBuiltinESMExports()
      try {
        assert.throws(() => readFileSync(join(notesOut, 'scan.png')), /was read whole/, 'reading a notes file whole fails while the pack is built')
        return (await buildPack(twins, twinsOut)).manifest.files
      } finally {
        Object.assign(fs, { readFileSync: readWhole })
        syncBuiltinESMExports()
      }
    }
    const withNotes = await buildInPieces()
    listsAll(withNotes, twinsOut)
    assert.deepEqual(Object.entries(withNotes).filter(([name]) => name.startsWith('teacher/notes')), [
      ['teacher/notes/recording.mp4', sha256(recording)],
      ['teacher/notes/scan.png', sha256(scan)],
      ['teacher/notes/week 1/plan.txt', sha256(plan)],
    ], 'the manifest lists the notes files by the hash of their bytes')
    assert.deepEqual(Object.keys(withNotes), Object.keys(withNotes).sort((a, b) => a.localeCompare(b)), 'the notes files are listed in order with the rest')
    assert.deepEqual(Object.fromEntries(Object.entries(withNotes).filter(([name]) => !name.startsWith('teacher/notes'))), built.manifest.files, 'a notes folder changes no other entry of the manifest')
    // Notes that are one file and no folder are copied as that file and listed as teacher/notes.
    rmSync(join(twins, 'notes'), { recursive: true })
    writeFileSync(join(twins, 'notes'), scan)
    const withOneFile = await buildInPieces()
    listsAll(withOneFile, twinsOut)
    assert.deepEqual(Object.entries(withOneFile).filter(([name]) => name.startsWith('teacher/notes')), [['teacher/notes', sha256(scan)]], 'the manifest lists notes that are one file by the hash of its bytes')
    assert.deepEqual(Object.fromEntries(Object.entries(withOneFile).filter(([name]) => name !== 'teacher/notes')), built.manifest.files, 'notes that are one file change no other entry of the manifest')
    // The printable answer key: a contents list, then each bank as a table with every question's
    // number, accepted answers, blocked words, rating and note.
    const count = (n: number) => countOf(n, 'question')
    const anyNote = banks.some(bank => bank.details.some(d => d.note))
    await page.goto(pathToFileURL(join(out, 'teacher', 'answer-key.html')).href)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(pack.title + ': answer key')
    await expect(page.locator('script')).toHaveCount(0)
    await expect(page.locator('nav li')).toHaveCount(banks.length)
    await expect(page.locator('table')).toHaveCount(banks.length)
    for (const [i, { lesson, details, counts }] of banks.entries()) {
      const tally = count(details.length) + ' · ' + describeCounts(counts)
      const listed = page.locator('nav li').nth(i)
      await expect(listed.getByRole('link')).toHaveText(lesson.title)
      await expect(listed.getByRole('link')).toHaveAttribute('href', '#bank-' + (i + 1))
      await expect(listed.locator('span')).toHaveText(tally)
      const section = page.locator('#bank-' + (i + 1))
      await expect(section.getByRole('heading', { level: 2 })).toHaveText(lesson.title)
      await expect(section.locator('.counts')).toHaveText(tally)
      await expect(section.locator('thead th')).toHaveText(['No.', 'Question', 'Accepted answers', 'Difficulty', ...(anyNote ? ['Note'] : [])])
      const rows = section.locator('tbody tr')
      await expect(rows).toHaveCount(details.length)
      for (const [n, detail] of details.entries()) {
        const q = lesson.questions[n]!
        const cells = rows.nth(n).locator('> *')
        const never = q.typoExclusions?.length ? 'Never credited: ' + q.typoExclusions.join(' · ') : ''
        await expect(cells.nth(0)).toHaveText(String(n + 1))
        await expect(cells.nth(1)).toHaveText(q.prompt)
        await expect(cells.nth(2)).toHaveText(q.answers.map(a => a.displayName).join(' · ') + never)
        await expect(cells.nth(2).locator('.never')).toHaveText(never ? [never] : [])
        await expect(cells.nth(3)).toHaveText(LEVEL_NAMES[detail.difficulty ?? 'unrated'])
        // A note keeps its line breaks.
        if (anyNote) assert.equal(await cells.nth(4).evaluate(cell => [cell.textContent, getComputedStyle(cell).whiteSpace].join('|')), detail.note + '|pre-line')
        await expect(cells).toHaveCount(anyNote ? 5 : 4)
      }
    }
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'the answer key fits a phone without sideways scrolling')
    await expect(page.getByRole('link', { name: 'question-bank.csv' })).toHaveAttribute('href', 'question-bank.csv')
    // A title that is one long word wraps in the answer key too: in the page's heading, in the
    // contents list, in a bank's heading and in a counts line. As on the index page, the word is
    // written into the page as it was built, here one place at a time.
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 844 })
      const tooWide = await page.evaluate(() => {
        const root = document.documentElement
        const found = root.scrollWidth > innerWidth ? [`the page as it is, by ${root.scrollWidth - innerWidth} px`] : []
        for (const place of ['h1', '.contents a', '.contents span', 'section h2', 'section .counts']) {
          const node = document.querySelector(place)!
          const text = node.textContent
          node.textContent = 'Pneumonoultramicroscopicsilicovolcanoconiosis'
          if (root.scrollWidth > innerWidth) found.push(`${place}, by ${root.scrollWidth - innerWidth} px`)
          node.textContent = text
        }
        return found
      })
      assert.deepEqual(tooWide, [], `the answer key fits a phone ${width} px wide when a title is one long word`)
    }
    await page.setViewportSize({ width: 390, height: 844 })
    // "Print without notes": a pack with notes offers it, as a checkbox with that label.
    const withoutNotes = page.getByRole('checkbox', { name: 'Print without notes', exact: true })
    await expect(withoutNotes).toHaveCount(anyNote ? 1 : 0)
    if (anyNote) {
      // Each note that has text, with its question, its table and the cells of its row: where each
      // one is, and whether it is drawn at all.
      const notesShown = () => page.evaluate(() => [...document.querySelectorAll('td.note')].filter(note => note.textContent).map((note) => {
        const row = note.closest('tr')!
        const [own, question, table, ...cells] = [note, row.querySelector('th.q')!, note.closest('table')!, ...[...row.children].filter(cell => cell !== note)].map((node) => {
          const { left, top, bottom, width } = node.getBoundingClientRect()
          return { left, top, bottom, width, drawn: node.getClientRects().length > 0 }
        })
        return { note: own!, question: question!, table: table!, cells }
      }))
      // Where everything on the page is.
      const everyBox = () => page.evaluate(() => [...document.querySelectorAll('main, main *')].map((node) => {
        const { left, top, width, height } = node.getBoundingClientRect()
        return [node.tagName, left, top + scrollY, width, height].join(' ')
      }))
      // On a phone each question is a card, as it is in a pack without notes: the question, the
      // answers, the rating and the note stand under one another and are equally wide.
      for (const { note, cells } of await notesShown()) {
        assert(cells.slice(1).every(cell => Math.abs(cell.left - note.left) < 0.5 && Math.abs(cell.width - note.width) < 0.5), 'on a phone the parts of a card are equally wide')
      }
      // The keyboard reaches the box after the link in front of it, shows where it is and ticks it.
      await expect(withoutNotes).not.toBeChecked()
      await page.getByRole('link', { name: 'question-bank.csv' }).focus()
      await page.keyboard.press('Tab')
      await expect(withoutNotes).toBeFocused()
      const ring = await withoutNotes.evaluate(box => { const style = getComputedStyle(box); return style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) >= 2 })
      assert(ring, 'the box shows a focus ring when the keyboard reaches it')
      const label = (await page.locator('label', { has: withoutNotes }).boundingBox())!
      assert(label.height >= 44, `the box and its label are at least 44 px tall (${label.height} px)`)
      // The box is as clear in the dark colour scheme as in the light one: its focus ring has the
      // colour of a link's ring, and its tick stands out from the page, 3 to 1 or more.
      const link = page.getByRole('link', { name: 'question-bank.csv' })
      for (const colorScheme of ['dark', 'light'] as const) {
        await page.emulateMedia({ colorScheme })
        const box = await withoutNotes.evaluate((node) => {
          const style = getComputedStyle(node)
          return { ring: style.outlineColor, tick: style.accentColor, page: getComputedStyle(document.body).backgroundColor }
        })
        await page.keyboard.press('Shift+Tab')
        await expect(link).toBeFocused()
        assert.equal(box.ring, await link.evaluate(node => getComputedStyle(node).outlineColor), `in the ${colorScheme} colour scheme the box has the focus ring of a link`)
        assert(contrast(box.tick, box.page) >= 3, `in the ${colorScheme} colour scheme the tick of the box stands out from the page (${contrast(box.tick, box.page).toFixed(1)} to 1)`)
        await page.keyboard.press('Tab')
        await expect(withoutNotes).toBeFocused()
      }
      // On a screen, narrow or wide, ticking it changes nothing.
      for (const size of [{ width: 390, height: 844 }, { width: 1280, height: 800 }]) {
        await page.setViewportSize(size)
        const asBuilt = await everyBox()
        await page.keyboard.press('Space')
        await expect(withoutNotes).toBeChecked()
        assert.deepEqual(await everyBox(), asBuilt, `on a screen ${size.width} px wide the box changes nothing`)
        await page.keyboard.press('Space')
        await expect(withoutNotes).not.toBeChecked()
      }
      // A wide screen gives the Note column about a third of the table.
      for (const { note, table } of await notesShown()) assert(note.width >= 0.3 * table.width, `on a wide screen a note has a third of its table (${Math.round(note.width)} of ${Math.round(table.width)} px)`)
      // On paper the cells of a question stand side by side and its note stands under them, across
      // the table: on A4, and on paper as small as A5, which leaves 454 px between its margins.
      for (const width of [454, 794]) {
        await page.setViewportSize({ width, height: 1123 })
        await page.emulateMedia({ media: 'print' })
        const printed = await notesShown()
        assert(printed.length > 0, 'the pack has a note to print')
        for (const { note, question, cells, table } of printed) {
          assert(note.drawn && note.left <= question.left + 0.5 && note.width >= 0.8 * table.width, 'on paper a note starts at or left of its question and is as wide as its table')
          assert(cells.every(cell => cell.drawn && cell.bottom <= note.top + 0.5), 'on paper a note stands under the cells of its question')
          assert(cells.every(cell => Math.abs(cell.top - question.top) < 0.5), 'on paper the cells of a question stand side by side')
        }
        // The four heads stand over the cells of the questions. Each is printed whole, on two
        // lines where its column is narrow, and the rule under them stays level. A note is smaller
        // than its question and says what it is, and a question without one prints no empty note.
        const tables = await page.evaluate(() => [...document.querySelectorAll('table')].map(table => ({
          // Each head that is drawn: where its cell is, and where its words end.
          heads: [...table.querySelector('thead tr')!.children].filter(head => head.getClientRects().length > 0).map((head) => {
            const words = document.createRange()
            words.selectNodeContents(head)
            const { left, right, bottom } = head.getBoundingClientRect()
            return { left, right, bottom, wordsEnd: words.getBoundingClientRect().right }
          }),
          // The cells of the first question, without its note.
          columns: [...table.querySelector('tbody tr')!.children].filter(cell => !cell.matches('td.note')).map((cell) => {
            const { left, right } = cell.getBoundingClientRect()
            return { left, right }
          }),
          notes: [...table.querySelectorAll('td.note')].map(note => ({
            text: note.textContent !== '',
            drawn: note.getClientRects().length > 0,
            size: parseFloat(getComputedStyle(note).fontSize),
            question: parseFloat(getComputedStyle(note.closest('tr')!.querySelector('th.q')!).fontSize),
            label: getComputedStyle(note, '::before').content,
          })),
        })))
        for (const { heads, columns, notes } of tables) {
          assert.equal(heads.length, 4, 'on paper a table has four heads')
          assert(heads.every((head, i) => Math.abs(head.left - columns[i]!.left) < 0.5 && Math.abs(head.right - columns[i]!.right) < 0.5), 'on paper each head stands over its column')
          assert(heads.every(head => head.wordsEnd <= head.right + 0.5), `on paper ${width} px wide every head is printed whole`)
          assert(heads.every(head => Math.abs(head.bottom - heads[0]!.bottom) < 0.5), `on paper ${width} px wide the rule under the heads is level`)
          for (const note of notes) {
            if (note.text) assert(note.drawn && note.size < note.question && note.label === '"Note: "', 'a printed note is smaller than its question and starts with "Note: "')
            else assert(!note.drawn, 'a question without a note prints no empty note')
          }
        }
      }
      // The box and its label are not printed. Ticked, the box takes the notes off the paper.
      await expect(page.locator('.pick')).toBeHidden()
      await page.emulateMedia({ media: 'screen' })
      await withoutNotes.check()
      await page.emulateMedia({ media: 'print' })
      const bare = await notesShown()
      assert(bare.every(({ note }) => !note.drawn), 'with "Print without notes" ticked, no note is printed')
      assert(bare.every(({ cells }) => cells.every(cell => cell.drawn)), 'with "Print without notes" ticked, every question is still printed')
      await page.emulateMedia({ media: null })
      await withoutNotes.uncheck()
      await page.setViewportSize({ width: 390, height: 844 })
    }

    // The pack's teacher kit, reached from the answer key: it opens on the first question bank
    // with the answer key showing.
    const dialogs: string[] = []
    // "leave?" stands for the browser's own question before a page with unsaved work is left.
    page.on('dialog', dialog => { dialogs.push(dialog.type() === 'beforeunload' ? 'leave?' : dialog.message()); void dialog.accept() })
    await page.getByRole('link', { name: 'Offbeat Teacher Kit.html' }).click()
    const button = (name: string) => page.getByRole('button', { name, exact: true })
    const bank = (i: number) => page.locator('#bank-list button').nth(i)
    const edited = (i: number) => bank(i).locator('.bank-edited')
    const broken = (i: number) => bank(i).locator('.bank-broken')
    const current = page.locator('#bank-list [aria-current="true"]')
    const box = page.locator('#lesson')
    const notice = page.locator('#notice')
    const head = page.locator('#bank-name')
    await expect(page).toHaveTitle(pack.title + ' - Offbeat Teacher Kit')
    // The sentence that stands under "Question banks" while there is nothing else to say there,
    // word for word. It is what tells a teacher who comes back later to open the saved lessons.
    const standing = 'Choose a bank to check its questions, answers and difficulty. Changes stay on this page: use Save lesson for each bank marked “not saved”. Coming back later? Open your saved lessons first with Open lesson.'
    const bankNote = page.locator('#bank-note')
    await expect(bankNote).toHaveText(standing)
    assert.equal(await bankNote.textContent(), standing)
    await expect(notice).not.toBeEmpty()
    // What the notice reads while there is nothing to say.
    const quiet = (await notice.textContent())!.trim()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(pack.title)
    await expect(button('Answer key')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('#key')).toBeVisible()
    await expect(page.locator('iframe')).toBeHidden()
    await expect(page.locator('#bank-list button')).toHaveCount(banks.length)
    await expect(bank(0)).toHaveAttribute('aria-current', 'true')
    for (const [i, { lesson, counts }] of banks.entries()) {
      await expect(bank(i).locator('.bank-name')).toHaveText(lesson.title)
      await expect(bank(i)).toContainText(count(lesson.questions.length))
      await expect(bank(i)).toContainText(describeCounts(counts, true))
      await expect(edited(i)).toBeHidden()
      await expect(broken(i)).toBeHidden()
    }
    // Choosing a bank shows each of its questions with its answers, its rating and its note.
    for (const [i, { lesson, draft, details, counts }] of banks.entries()) {
      await button('Student preview').click()
      await bank(i).click()
      await expect(button('Answer key')).toHaveAttribute('aria-pressed', 'true')
      await expect(page.locator('#key')).toBeInViewport()
      await expect(current).toHaveCount(1)
      await expect(bank(i)).toHaveAttribute('aria-current', 'true')
      await expect(page.locator('#title')).toHaveValue(lesson.title)
      await expect(box).toHaveValue(draft.text)
      await expect(head).toHaveText(`${lesson.title} Bank ${i + 1} of ${banks.length}`)
      await expect(page.locator('#summary')).toHaveText(count(details.length) + ' · ' + describeCounts(counts))
      // The help by the lesson box is worded for this bank: a Difficulty column is filled in, not tagged.
      const table = ratingColumn(draft.text)
      await expect(page.locator('#extras')).toContainText(table ? `This lesson has a ${table.cells[table.column]} column` : '[easy], [medium] or [hard] at the start of a row')
      await expect(page.locator('#problems')).toBeHidden()
      await expect(page.locator('#filters')).toBeVisible({ visible: counts.unrated < details.length })
      const rowsShown = page.locator('#key li')
      await expect(rowsShown).toHaveCount(details.length)
      for (const [n, detail] of details.entries()) {
        const q = lesson.questions[n]!
        await expect(rowsShown.nth(n)).toContainText(q.prompt)
        await expect(rowsShown.nth(n).locator('p').first()).toHaveText(q.answers.map(a => a.displayName).join(' · '))
        await expect(page.getByLabel(`Difficulty of question ${n + 1}`, { exact: true })).toHaveValue(detail.difficulty ?? '')
        await expect(rowsShown.nth(n).locator('.note')).toHaveText(detail.note ? ['Note: ' + detail.note] : [])
      }
    }
    assert.deepEqual(dialogs, [], 'moving between banks never asks')

    async function grab(name: string) {
      const pending = page.waitForEvent('download', { timeout: 5000 })
      await button(name).click()
      const download = await pending
      const bytes = readFileSync(await download.path())
      return { name: download.suggestedFilename(), bytes, text: bytes.toString('utf8') }
    }
    type Game = { title: string; id: string; questions: QuestionFile[] }
    const gameIn = (html: string) => JSON.parse(/<script type="application\/json" id="offbeat-lesson">(.*?)<\/script>/s.exec(html)![1]!) as Game
    // What a game holds, apart from the date it was made on.
    const played = (html: string) => {
      const game = gameIn(html)
      return { title: game.title, id: game.id, questions: game.questions.map(q => ({ ...q, sources: [] })) }
    }
    // The days a game's questions are dated with.
    const madeOn = (html: string) => [...new Set(gameIn(html).questions.flatMap(q => q.sources.map(source => source.accessed)))]
    const studentBytes = (slug: string) => readFileSync(join(out, 'student', slug + '.html'))
    const gameSaved = (slug: string) => `Saved as ${slug}.html. Put it in the pack’s student folder in place of the old game.`
    const reviewSaved = `Saved as ${pack.review.slug}.html, with every bank as it is on this page. Put it in the pack’s student folder in place of the old review.`
    // The pack's index page is a file of its own: it keeps the numbers the pack was built with.
    const stale = (n: number) => ` The pack’s index page still shows ${count(n)} until the pack is made again.`
    // The guide names these things as the kit shows them: a pack that is "made again", and the two
    // step buttons, which show an arrow and no words, by their names and their place.
    const guide = (await page.locator('#guide article').textContent())!
    assert(guide.includes('until the pack is made again.'), 'the guide says "made again", as the notice does')
    for (const name of ['Previous bank', 'Next bank']) assert.equal((await button(name).textContent())!.trim(), '', `the ${name} button shows no words`)
    assert(guide.includes('The two arrows beside the bank\'s name, Previous bank and Next bank, take you through the pack in order.'), 'the guide says where the step buttons are')
    const last = banks.length - 1
    const target = banks[last]!

    // The kit reads the pack's banks with the pack's date. So the game it downloads for a bank that
    // is as the pack has it is the pack's own student file, byte for byte, and so is the review.
    const untouched = await grab('Download game')
    assert.equal(untouched.name, target.lesson.slug + '.html')
    assert(untouched.bytes.equals(studentBytes(target.lesson.slug)), 'the game downloaded for an untouched bank is the pack\'s student file, byte for byte')
    await expect(notice).toHaveText(gameSaved(target.lesson.slug))
    const wholeReview = await grab('Download review game')
    assert.equal(wholeReview.name, pack.review.slug + '.html')
    assert(wholeReview.bytes.equals(studentBytes(pack.review.slug)), 'the review downloaded with every bank untouched is the pack\'s review, byte for byte')
    await expect(notice).toHaveText(reviewSaved)

    // Rating a row marks its bank Edited, and the edit is still there after a visit to another bank.
    const firstRating = page.getByLabel('Difficulty of question 1', { exact: true })
    const level = target.details[0]!.difficulty === 'hard' ? 'easy' : 'hard'
    await firstRating.selectOption(level)
    await expect(edited(last)).toHaveText('Edited · not saved')
    await expect(page.locator('#bank-list .bank-edited:visible')).toHaveCount(1)
    // The bank's button is out of sight while its questions are rated, so the head of the answer
    // key says it too. The first change that is not saved is named in the notice; the next is not.
    await expect(head).toHaveText(`${target.lesson.title} Bank ${last + 1} of ${banks.length} · Edited · not saved`)
    await expect(notice).toHaveText(`The bank “${target.lesson.title}” now has a change that is not saved: choose Save lesson to keep it.`)
    const between = (['easy', 'medium', 'hard'] as const).find(other => other !== level && other !== target.details[0]!.difficulty)!
    await firstRating.selectOption(between)
    await expect(firstRating).toHaveValue(between)
    await expect(notice).toHaveText(quiet)
    await firstRating.selectOption(level)
    await expect(notice).toHaveText(quiet)
    await expect(head).toContainText('Edited · not saved')
    const rerated = await box.inputValue()
    assert.equal(parseLesson(rerated, target.draft.reverse).details[0]!.difficulty, level)
    await page.getByRole('button', { name: 'Previous bank' }).click()
    await expect(bank(last - 1)).toHaveAttribute('aria-current', 'true')
    await page.getByRole('button', { name: 'Next bank' }).click()
    await expect(bank(last)).toHaveAttribute('aria-current', 'true')
    await expect(box).toHaveValue(rerated)
    await expect(firstRating).toHaveValue(level)
    assert.deepEqual(dialogs, [])

    // The bank's game and lesson download under the pack's own file names, to replace those files.
    // A rating changes nothing in the game: it is still the pack's student file, byte for byte.
    const game = await grab('Download game')
    assert.equal(game.name, target.lesson.slug + '.html')
    await expect(notice).toHaveText(gameSaved(target.lesson.slug))
    assert(game.bytes.equals(studentBytes(target.lesson.slug)), 'a rating changes nothing in the student game')
    assert.deepEqual(teacherOnly(game.text, [target.lesson.title, target.lesson.questions]), [])
    // Nor does a note, the comment line above a row.
    const remark = 'A note the pack check wrote above the last row.'
    const noteAt = parseLesson(rerated, target.draft.reverse).details.at(-1)!.line - 1
    const noteRows = rerated.split('\n')
    noteRows.splice(noteAt, 0, '# ' + remark)
    const annotated = noteRows.join('\n')
    assert(parseLesson(annotated, target.draft.reverse).details.at(-1)!.note.endsWith(remark), 'the check wrote a note for the last question')
    await box.fill(annotated)
    await expect(page.locator('#key li').last().locator('.note')).toContainText(remark)
    const noted = await grab('Download game')
    assert(noted.bytes.equals(studentBytes(target.lesson.slug)), 'a note changes nothing in the student game')
    await expect(notice).toHaveText(gameSaved(target.lesson.slug))
    await box.fill(rerated)
    await expect(page.locator('#key .note', { hasText: remark })).toHaveCount(0)
    const savedLesson = await grab('Save lesson')
    assert.equal(savedLesson.name, basename(target.lesson.file))
    await expect(notice).toContainText(basename(target.lesson.file))
    const reread = readDraft(savedLesson.text, '')
    assert.equal(reread.title, target.lesson.title)
    assert.equal(reread.text, rerated)
    // The mark tells a saved bank from one that still needs Save lesson, and so does the head.
    await expect(edited(last)).toHaveText('Edited · saved')
    await expect(head).toHaveText(`${target.lesson.title} Bank ${last + 1} of ${banks.length} · Edited · saved`)

    // The review is built from every bank as it stands on the page, so it holds a question added here.
    // The new row is written the way the bank's own rows are: plain, or with an empty cell where a
    // Difficulty column is, with | or with tabs.
    const withRow = (draft: Draft, prompt: string, answer: string) => {
      const [a, b] = draft.reverse ? [answer, prompt] : [prompt, answer]
      const size = parseLesson(draft.text, draft.reverse).questions.length
      for (const row of [`${a} | ${b}`, `| ${a} | ${b}`, `${a} | | ${b}`, `${a}\t${b}`, `\t${a}\t${b}`, `${a}\t\t${b}`]) {
        const text = draft.text.replace(/\n*$/, '\n') + row + '\n'
        const read = parseLesson(text, draft.reverse)
        const added = read.questions.at(-1)
        if (!read.errors.length && read.questions.length === size + 1 && added?.prompt === prompt && added.answers.length === 1 && added.answers[0]!.displayName === answer) return text
      }
      return undefined
    }
    const added = { prompt: 'Which word did the pack check add to this bank?', answer: 'zebra crossing' }
    const roomy = banks.findIndex((b, i) => i !== last && withRow(b.draft, added.prompt, added.answer))
    assert(roomy >= 0, 'expected a bank that takes one more "Question | Answer" row')
    const host = banks[roomy]!
    await bank(roomy).click()
    const grown = withRow(host.draft, added.prompt, added.answer)!
    await box.fill(grown)
    // Leaving at once, before the page has caught up with the typing, loses nothing.
    await bank(last).click()
    await expect(edited(roomy)).toHaveText('Edited · not saved')
    await bank(roomy).click()
    await expect(box).toHaveValue(grown)
    await expect(bank(roomy)).toContainText(count(host.details.length + 1))
    await expect(head).toHaveText(`${host.lesson.title} Bank ${roomy + 1} of ${banks.length} · Edited · not saved`)
    // The bank now has a question more than the pack's index page shows, and the review too. The
    // notice says so for each game, until the pack is made again.
    const grownGame = await grab('Download game')
    assert.equal(grownGame.name, host.lesson.slug + '.html')
    assert.equal(played(grownGame.text).questions.length, host.details.length + 1)
    await expect(notice).toHaveText(gameSaved(host.lesson.slug) + stale(host.details.length))
    const review = await grab('Download review game')
    assert.equal(review.name, pack.review.slug + '.html')
    await expect(notice).toHaveText(reviewSaved + stale(pack.review.questions.length))
    const reviewed = played(review.text)
    assert.equal(reviewed.title, pack.review.title)
    const expected = banks.flatMap((b, i) => [...b.lesson.questions.map(q => q.prompt), ...(i === roomy ? [added.prompt] : [])])
    assert.deepEqual(reviewed.questions.map(q => q.prompt), expected)
    assert.deepEqual(reviewed.questions.find(q => q.prompt === added.prompt)!.answers.map(a => a.displayName), [added.answer])
    assert.deepEqual(teacherOnly(review.text, [pack.review.title, pack.review.questions, added]), [])

    // A question that two banks share, or a bank with errors, is named and nothing downloads.
    let downloads = 0
    page.on('download', () => downloads++)
    const shared = target.lesson.questions[0]!
    const twice = withRow(host.draft, shared.prompt, shared.answers[0]!.displayName)
    assert(twice, 'expected the bank to take a row from another bank')
    await box.fill(twice)
    await button('Download review game').click()
    await expect(notice).toContainText('The review was not built.')
    await expect(notice).toContainText(`"${shared.prompt}" also appears in ${host.lesson.title}`)
    await expect(page.locator('#bank-note')).toContainText('The review was not built.')
    await box.fill('')
    await button('Download review game').click()
    await expect(notice).toContainText(`Fix “${host.lesson.title}” (Each game needs at least 7 distinct questions`)
    await expect(button('Download game')).toBeDisabled()
    // A bank that cannot be played says so in the bank list and at the head of its answer key.
    await expect(broken(roomy)).toHaveText('Needs fixing')
    await expect(page.locator('#bank-list .bank-broken:visible')).toHaveCount(1)
    await expect(page.locator('#problem')).toContainText('Each game needs at least 7 distinct questions')
    assert.equal(downloads, 0)
    assert.deepEqual(dialogs, [])

    // Open lesson: a file with a bank's title replaces that bank (asking first, as it has edits).
    const original = join(work, basename(host.lesson.file))
    writeFileSync(original, host.lesson.text)
    // The notice took the place of the standing sentence. The next bank chosen brings it back.
    await expect(bankNote).toContainText('The review was not built.')
    await bank(last).click()
    await expect(bankNote).toHaveText(standing)
    assert.equal(await bankNote.textContent(), standing)
    await page.locator('#file').setInputFiles(original)
    await expect(bank(roomy)).toHaveAttribute('aria-current', 'true')
    await expect(box).toHaveValue(host.draft.text)
    await expect(edited(roomy)).toBeHidden()
    await expect(broken(roomy)).toBeHidden()
    await expect(edited(last)).toBeVisible()
    assert.equal(dialogs.length, 1)
    assert.match(dialogs[0]!, /^Replace your edits to /)
    // Any other lesson is worked on outside the pack, like in a kit without one, with the banks still there.
    const outside = join(work, 'outside.txt')
    writeFileSync(outside, '# Title: Not in this pack\n' + Array.from({ length: 7 }, (_, i) => `Which number comes after ${i + 20}? | ${i + 21}`).join('\n'))
    const today = () => new Date().toISOString().slice(0, 10)
    const days = [today()]
    await page.locator('#file').setInputFiles(outside)
    await expect(page.locator('#title')).toHaveValue('Not in this pack')
    await expect(current).toHaveCount(0)
    // The notice by the buttons says what happened, and that no bank was touched.
    await expect(notice).toHaveText('This file matches none of the pack’s banks by title or file name, so it is open as a lesson of its own. The banks are as you left them.')
    await expect(page.locator('#bank-note')).toContainText('not one of the pack’s banks')
    const preview = (id: string) => page.frameLocator('iframe').getByTestId(id)
    await expect(preview('start')).toBeVisible()
    // Play in that preview, as check-teacher-kit.ts does in a kit without a pack: an answer is
    // graded as right with its points, sent with the Submit button and, in the round that the
    // Enter key on Next opens, with the Enter key. Each answer is read from the lesson that the
    // kit shows, whichever lesson that is.
    const showing = parseLesson(await box.inputValue(), await page.getByLabel('Term first').isChecked()).questions
    await preview('start').click()
    for (const [round, send] of (['Submit', 'Enter'] as const).entries()) {
      await expect(preview('round-counter')).toHaveText('Round ' + (round + 1) + ' of 7')
      const asked = (await preview('prompt').textContent())!.trim()
      const answer = showing.find(q => q.prompt === asked)?.answers[0]!.displayName
      assert(answer, 'the preview asks a question of the lesson that the kit shows')
      await preview('answer-input').fill(answer)
      if (send === 'Submit') await preview('submit').click()
      else await preview('answer-input').press('Enter')
      await expect(preview('result-outcome'), `the preview grades an answer sent with ${send}`).toHaveText(answer)
      await expect(preview('result-points')).toHaveText('+100 pts')
      if (send === 'Enter') break
      await page.waitForTimeout(350) // the Next double-activation guard
      await preview('next').press('Enter')
    }
    const own = await grab('Download game')
    days.push(today())
    assert.match(own.name, /^Offbeat - Not in this pack\.html$/)
    // Only a bank of the pack carries the pack's date. Any other lesson is dated the day it is read.
    assert(madeOn(own.text).length === 1 && days.includes(madeOn(own.text)[0]!), 'a lesson outside the pack is dated today')
    await bank(last).click()
    await expect(box).toHaveValue(rerated)
    await expect(page.locator('#bank-list button')).toHaveCount(banks.length)
    assert.equal(dialogs.length, 1, 'leaving an unchanged lesson for a bank does not ask')
    // Clear leaves the pack the same way, and the notice names the bank that stays as it was left.
    await button('Clear').click()
    await expect(box).toHaveValue('')
    await expect(current).toHaveCount(0)
    await expect(notice).toHaveText(`The lesson box is empty for a lesson of your own. The bank “${target.lesson.title}” is as you left it: choose it under Question banks to go back.`)
    await bank(last).click()
    await expect(box).toHaveValue(rerated)
    await expect(head).toContainText('Edited · saved')
    assert.equal(dialogs.length, 1, 'leaving an empty lesson for a bank does not ask')
    // A bank that was saved under a new title still has the bank's file name, and goes back into its bank.
    const retitled = join(work, 'retitled', basename(host.lesson.file))
    const newTitle = 'A new title for this bank'
    mkdirSync(join(work, 'retitled'))
    writeFileSync(retitled, saveDraft({ ...host.draft, title: newTitle }))
    await page.locator('#file').setInputFiles(retitled)
    await expect(bank(roomy)).toHaveAttribute('aria-current', 'true')
    await expect(page.locator('#title')).toHaveValue(newTitle)
    await expect(bank(roomy).locator('.bank-name')).toHaveText(newTitle)
    await expect(notice).toContainText(`has the file name of the bank “${host.lesson.title}”`)
    await expect(edited(roomy)).toHaveText('Edited · saved')
    assert.equal((await grab('Download game')).name, host.lesson.slug + '.html')
    await expect(notice).toContainText(`still lists it as “${host.lesson.title}”`)
    // Leaving the page: nothing is asked while every edit is in a file, and the browser asks first
    // when a bank has one that is not. A reloaded kit shows the pack as it was built.
    await page.reload()
    assert.equal(dialogs.length, 1, 'every edited bank was saved, so leaving the page asks nothing')
    await expect(page.locator('#bank-list .bank-edited:visible')).toHaveCount(0)
    await bank(0).click()
    await firstRating.selectOption(banks[0]!.details[0]!.difficulty === 'hard' ? 'easy' : 'hard')
    await expect(edited(0)).toHaveText('Edited · not saved')
    await page.reload()
    assert.deepEqual(dialogs.slice(1), ['leave?'], 'an unsaved edit makes the browser ask before the page is left')
    await expect(page.locator('#bank-list .bank-edited:visible')).toHaveCount(0)
    // A later sitting: Open lesson takes every saved lesson at once, and each goes back into its
    // bank. A file that belongs to no bank is named and left out.
    await expect(page.locator('#file')).toHaveJSProperty('multiple', true)
    mkdirSync(join(work, 'saved'))
    // One bank was saved under a new title, twice: the browser named the second file "name (1).txt".
    // It still goes back into its bank, by the file name the kit saved it under.
    const copyName = (name: string, mark: string) => name.replace(/(?=\.[^.]*$)/, mark)
    const sitting = banks.map(({ lesson, draft, details }, i) => {
      const level = details[0]!.difficulty === 'hard' ? 'easy' : 'hard'
      const text = setDifficulty(draft.text, details[0]!.line, level)
      const again = i === roomy
      const title = again ? newTitle : lesson.title
      const path = join(work, 'saved', again ? copyName(basename(lesson.file), ' (1)') : basename(lesson.file))
      writeFileSync(path, saveDraft({ ...draft, title, text }))
      return { path, text, level, title, changed: again || tidyRows(text) !== tidyRows(draft.text) }
    })
    assert(sitting.some(file => file.changed), 'expected a bank whose first question can be re-rated')
    await page.locator('#file').setInputFiles([...sitting.map(file => file.path), outside])
    await expect(bank(last)).toHaveAttribute('aria-current', 'true')
    await expect(box).toHaveValue(sitting[last]!.text)
    for (const [i, file] of sitting.entries()) {
      if (file.changed) await expect(edited(i)).toHaveText('Edited · saved')
      else await expect(edited(i)).toBeHidden()
    }
    if (sitting[last]!.changed) await expect(firstRating).toHaveValue(sitting[last]!.level)
    await expect(bank(roomy).locator('.bank-name')).toHaveText(newTitle)
    // Up to three banks are named, a longer list is counted.
    await expect(notice).toContainText(banks.length > 3
      ? `${banks.length} files are now their banks on this page.`
      : `${banks.length} files are now the banks ${sitting.map(({ title }) => `“${title}”`).join(', ')} on this page.`)
    await expect(notice).toContainText('Left out: “outside.txt”.')
    await expect(page.locator('#bank-note')).toContainText('Left out: “outside.txt”.')
    await expect(current).toHaveCount(1)
    await page.reload()
    assert.deepEqual(dialogs.slice(1), ['leave?'], 'lessons that were opened from files are saved, so nothing is asked')
    // A file manager names a copy "name - Copy.txt". Opened on its own, it goes into its bank too.
    const copied = join(work, 'saved', copyName(basename(host.lesson.file), ' - Copy'))
    writeFileSync(copied, saveDraft({ ...host.draft, title: newTitle }))
    await page.locator('#file').setInputFiles(copied)
    await expect(bank(roomy)).toHaveAttribute('aria-current', 'true')
    await expect(page.locator('#title')).toHaveValue(newTitle)
    await expect(notice).toContainText(`has the file name of the bank “${host.lesson.title}”`)
    await expect(head).toHaveText(`${newTitle} Bank ${roomy + 1} of ${banks.length} · Edited · saved`)
    assert.deepEqual(dialogs.slice(1), ['leave?'])

    // In a window narrow enough to stack the two columns the answer key is part of the page, so a
    // filter that hides rows makes the page shorter. The filter stays where it was pressed all the
    // same, and a double-click on it does no more than a click: its second click must not land on
    // a button that came up under the pointer, such as Download game.
    const rated = banks.findIndex(({ counts, details }) => counts.unrated < details.length)
    if (rated >= 0) {
      await page.setViewportSize({ width: 930, height: 800 })
      await bank(rated).click()
      const filterButton = (name: string | RegExp) => page.locator('#filters').getByRole('button', { name, exact: true })
      const before = downloads
      for (const level of ['easy', 'medium', 'hard', 'unrated'] as const) {
        await filterButton(/^All \d+$/).click()
        const pressed = filterButton(`${LEVEL_NAMES[level]} ${banks[rated]!.counts[level]}`)
        const top = await pressed.evaluate((node) => {
          scrollBy(0, node.getBoundingClientRect().top - 80)
          return node.getBoundingClientRect().top
        })
        await pressed.dblclick()
        await expect(pressed).toHaveAttribute('aria-pressed', 'true')
        await page.waitForTimeout(250) // a download would have started by now
        const moved = (await pressed.evaluate(node => node.getBoundingClientRect().top)) - top
        assert(Math.abs(moved) < 1, `the ${level} filter stays where it was pressed (it moved ${moved} px)`)
      }
      assert.equal(downloads, before, 'a double-click on a filter downloads nothing')
      // A step to another bank from there: the list that comes is as short as the filter makes it.
      // The step button stays where it was pressed all the same, so a double-click on it steps and
      // does no more: its second click must not land on Save lesson or in the lesson box.
      if (banks.length > 1) {
        const by = rated < last ? 1 : -1
        const [away, home] = by > 0 ? ['Next bank', 'Previous bank'] : ['Previous bank', 'Next bank']
        const open = () => page.locator('#bank-list button').evaluateAll(all => all.findIndex(one => one.hasAttribute('aria-current')))
        const pressInPlace = async (name: string, press: 'click' | 'dblclick') => {
          const stepButton = page.getByRole('button', { name })
          const top = await stepButton.evaluate(node => node.getBoundingClientRect().top)
          assert(top >= 0 && top < 400, `the ${name} button is in the upper half of the window (at ${top} px)`)
          await stepButton[press]()
          await page.waitForTimeout(250) // a download would have started by now
          const moved = (await stepButton.evaluate(node => node.getBoundingClientRect().top)) - top
          assert(Math.abs(moved) < 1, `the ${name} button stays where it was pressed after a filter (it moved ${moved} px)`)
        }
        await filterButton(/^All \d+$/).click()
        await page.getByRole('button', { name: away }).evaluate(node => scrollBy(0, node.getBoundingClientRect().top - 60))
        // The filter with the fewest rows leaves the shortest page.
        const tally = banks[rated]!.counts
        const fewest = (['easy', 'medium', 'hard', 'unrated'] as const).reduce((least, level) => (tally[level] < tally[least] ? level : least))
        await filterButton(`${LEVEL_NAMES[fewest]} ${tally[fewest]}`).click()
        await pressInPlace(away, 'dblclick')
        const reached = await open()
        assert(reached === rated + by || reached === rated + 2 * by, `a double-click on ${away} goes one bank on, or two (from bank ${rated + 1} to bank ${reached + 1})`)
        await pressInPlace(home, 'click')
        assert.equal(await open(), reached - by, `a click on ${home} goes one bank back`)
        assert.equal(downloads, before, 'a step to another bank after a filter downloads nothing')
        assert.deepEqual(dialogs.slice(1), ['leave?'], 'a step to another bank asks nothing')
      }
      await page.setViewportSize({ width: 390, height: 844 })
    }

    // A title that is one long word wraps in the kit too, in the heading and in the messages that
    // name a bank, so the kit never scrolls sideways on a phone. As on the index page, the word is
    // written into the page, one place at a time.
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 844 })
      const tooWide = await page.evaluate(() => {
        const root = document.documentElement
        const found = root.scrollWidth > innerWidth ? [`the page as it is, by ${root.scrollWidth - innerWidth} px`] : []
        for (const id of ['heading', 'notice', 'bank-note']) {
          const node = document.getElementById(id)!
          const text = node.textContent
          node.textContent = `Showing “${'Incomprehensibilities'.repeat(3)}”.`
          if (root.scrollWidth > innerWidth) found.push(`#${id}, by ${root.scrollWidth - innerWidth} px`)
          node.textContent = text
        }
        return found
      })
      assert.deepEqual(tooWide, [], `the kit fits a phone ${width} px wide when a title is one long word`)
    }
    await page.setViewportSize({ width: 390, height: 844 })

    // A pack with a dozen banks. The first keeps its ratings in a last column whose empty cells
    // are written out; the others rate two questions with tags.
    const dozen = Array.from({ length: 12 }, (_, b) => {
      const rows = Array.from({ length: 14 }, (_, i) => `Which number comes after ${b * 100 + i}? | ${b * 100 + i + 1}`)
      // The third bank has no rating at all.
      const text = b ? rows.map((row, i) => (i < 2 && b !== 2 ? '[easy] ' : '') + row) : ['Question | Answer | Difficulty', ...rows.map(row => row + ' |')]
      return { file: `bank-${b + 1}.txt`, slug: `number-bank-${b + 1}`, title: `Number bank ${b + 1}`, text: [`# Title: Number bank ${b + 1}`, ...text].join('\n') }
    })
    // Only the page is looked at here, so its games can be empty shells.
    const big = await buildKit(read('classroom/example.txt').trimEnd(), { before: '', after: '' }, { title: 'Twelve number banks', date: pack.date, review: null, banks: dozen })
    writeFileSync(join(work, 'dozen.html'), big.editor)
    const wide = await context.newPage()
    await wide.setViewportSize({ width: 1440, height: 900 })
    await wide.goto(pathToFileURL(join(work, 'dozen.html')).href)
    const pick = (i: number) => wide.locator('#bank-list button').nth(i)
    const firstRow = wide.locator('#key li').first()
    await expect(wide.locator('#bank-list button')).toHaveCount(12)
    // A window that ends just above the answer key's list: the bank buttons fill it.
    const listTop = await wide.locator('#key').evaluate(list => list.getBoundingClientRect().top)
    await wide.setViewportSize({ width: 1440, height: Math.round(listTop) - 10 })
    await expect(firstRow).not.toBeInViewport()
    // Choosing a bank brings its first questions into view, with a pointer and from the keyboard.
    await pick(4).click()
    await expect(wide.locator('#bank-name')).toContainText('Number bank 5')
    await expect(firstRow).toBeInViewport({ ratio: 1 })
    await wide.evaluate(() => scrollTo(0, 0))
    await expect(firstRow).not.toBeInViewport()
    await pick(7).focus()
    await wide.keyboard.press('Enter')
    await expect(wide.locator('#bank-name')).toContainText('Number bank 8')
    await expect(wide.locator('#bank-name')).toBeFocused()
    await expect(firstRow).toBeInViewport({ ratio: 1 })
    // Rating a row and taking the rating away again is no edit, even when it costs the row its empty last cell.
    await pick(0).click()
    const third = wide.getByLabel('Difficulty of question 3', { exact: true })
    const mark = pick(0).locator('.bank-edited')
    const asBuilt = await wide.locator('#lesson').inputValue()
    await third.selectOption('hard')
    await expect(mark).toHaveText('Edited · not saved')
    await third.selectOption('')
    await expect(mark).toBeHidden()
    assert.equal(await wide.locator('#lesson').inputValue(), asBuilt.replace('after 2? | 3 |', 'after 2? | 3'))
    // The chosen filter goes along from bank to bank.
    await third.selectOption('medium')
    await wide.locator('#filters').getByRole('button', { name: 'Unrated 13', exact: true }).click()
    await wide.getByRole('button', { name: 'Next bank' }).click()
    await expect(wide.locator('#bank-name')).toContainText('Number bank 2')
    const unratedOnly = wide.locator('#filters').getByRole('button', { name: 'Unrated 12', exact: true })
    await expect(unratedOnly).toHaveAttribute('aria-pressed', 'true')
    await expect(wide.locator('#key li:visible')).toHaveCount(12)
    // It waits through a bank with nothing rated, where every question shows, and is back in the next.
    await wide.getByRole('button', { name: 'Next bank' }).click()
    await expect(wide.locator('#bank-name')).toContainText('Number bank 3')
    await expect(wide.locator('#filters')).toBeHidden()
    await expect(wide.locator('#key li:visible')).toHaveCount(14)
    await wide.getByRole('button', { name: 'Next bank' }).click()
    await expect(wide.locator('#bank-name')).toContainText('Number bank 4')
    await expect(unratedOnly).toHaveAttribute('aria-pressed', 'true')
    await expect(wide.locator('#key li:visible')).toHaveCount(12)
    // A first rating in the bank without any starts its filters at All: nothing was hidden until then.
    await wide.getByRole('button', { name: 'Previous bank' }).click()
    await expect(wide.locator('#key li:visible')).toHaveCount(14)
    await third.selectOption('hard')
    await expect(wide.locator('#filters').getByRole('button', { name: 'All 14', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await expect(wide.locator('#key li:visible')).toHaveCount(14)
    await expect(wide.locator('#key .moved')).toHaveCount(0)
    await wide.close()
    assert.deepEqual(faults, [])
  } finally {
    await browser.close()
  }
  console.log(`Lesson pack: ${pack.lessons.length} lessons and a ${pack.review.questions.length}-question review built, isolated and played offline; ${blockedPlayed} blocked near miss(es) scored zero; the answer key and question-bank.csv list every rating and note; the kit's question banks audited, edited and downloaded.`)
} finally {
  rmSync(work, { recursive: true, force: true })
}
