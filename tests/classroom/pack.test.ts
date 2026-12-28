import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseLesson } from '../../classroom/lesson'
import { DIFFICULTIES, setDifficulty } from '../../classroom/lesson'
import { combineBanks, countDifficulties, countOf, describeCounts, LEVEL_NAMES, tidyRows, titleFits, type Bank, type KitPack } from '../../classroom/pack'
import { makeGame } from '../../classroom/export'
import { answerKey, questionBankCsv, readPack } from '../../scripts/build-lesson-pack'
import { buildKit } from '../../scripts/kit-lib'
import type { QuestionFile } from '../../src/engine/types'

const date = '2026-12-14'
const shapes = [
  'How many sides does a triangle have? | three',
  'What is a five-sided polygon called? | pentagon',
  'What shape is each face of a cube? | square',
  'What kind of angle is a square corner? | right angle',
  'What do we call a corner of a polygon? | vertex | !vortex',
  'What is the distance around a shape called? | perimeter',
  'What do we measure in square units? | area',
]
const measures = [
  'What unit do we use to measure angles? | degree | degrees',
  'How many centimeters are in a meter? | one hundred | hundred',
  'How many minutes are in an hour? | sixty',
  'What is the distance across a circle through its center? | diameter',
  'What is half of a diameter called? | radius',
  'How many days are in a leap year? | three hundred sixty six',
  'What is the amount of space inside a solid shape? | volume',
]
const bank = (label: string, rows: string[]): Bank => ({ label, questions: parseLesson(rows.join('\n'), false, date).questions })
const repeat = (label: string, first: string, prompt: string) =>
  `${label}: "${prompt}" also appears in ${first}; the cumulative review needs distinct questions`
const collision = (label: string, id: string) => `${label}: question id ${id} collides with another lesson; reword one prompt`

describe('a pack of question banks', () => {
  it('joins the banks into one review, in order, as the same questions', () => {
    const a = bank('shapes.txt', shapes)
    const b = bank('measures.txt', measures)
    const { questions, problems } = combineBanks([a, b])
    expect(problems).toEqual([])
    expect(questions).toHaveLength(14)
    questions.forEach((q, i) => expect(q).toBe([...a.questions, ...b.questions][i]))
    expect(combineBanks([b, a]).questions.map((q) => q.id)).toEqual([...b.questions, ...a.questions].map((q) => q.id))
    expect(combineBanks([])).toEqual({ questions: [], problems: [] })
  })

  it('names a question that two banks share, and the bank that had it first', () => {
    const a = bank('shapes.txt', shapes)
    // The same question, compared as a lesson compares its own rows: case, spacing and final marks aside.
    const b = bank('measures.txt', [...measures, '  what IS  a five-sided   polygon called?! | pentagon'])
    const c = bank('review.txt', ['What do we measure in square units | area', 'How many minutes are in an hour? | sixty'])
    const five = a.questions[1]
    const area = a.questions[6]
    const { questions, problems } = combineBanks([a, b, c])
    expect(problems).toEqual([
      repeat('measures.txt', 'shapes.txt', 'what IS  a five-sided   polygon called?!'),
      collision('measures.txt', five!.id),
      repeat('review.txt', 'shapes.txt', 'What do we measure in square units'),
      collision('review.txt', area!.id),
      repeat('review.txt', 'measures.txt', 'How many minutes are in an hour?'),
      collision('review.txt', b.questions[2]!.id),
    ])
    // The questions are still returned, so a caller can show what it found.
    expect(questions).toHaveLength(7 + 8 + 2)
  })

  it('names two different questions that ended up with one id', () => {
    const [first, second] = bank('shapes.txt', shapes).questions as [QuestionFile, QuestionFile]
    const clash = { ...second, id: first.id }
    expect(combineBanks([{ label: 'one.txt', questions: [first] }, { label: 'two.txt', questions: [clash] }]).problems).toEqual([
      collision('two.txt', first.id),
    ])
  })

  it('combines the same review whether or not the banks carry ratings and notes', () => {
    const rated = shapes.map((row, i) => (i % 2 ? '# Check this one.\n[hard] ' + row : row + ' | [easy]'))
    const plain = combineBanks([bank('shapes.txt', shapes), bank('measures.txt', measures)])
    const marked = combineBanks([bank('shapes.txt', rated), bank('measures.txt', measures)])
    expect(marked.problems).toEqual([])
    expect(JSON.stringify(marked.questions)).toBe(JSON.stringify(plain.questions))
  })
})

describe('difficulty counts of a bank', () => {
  it('counts each rating and the unrated questions, as parseLesson reports them', () => {
    const rows = ['[easy] ' + shapes[0], '[HARD] ' + shapes[1], shapes[2] + ' | [easy]', shapes[3], '[medium] ' + shapes[4], shapes[5], '[easy] ' + shapes[6]]
    const { details, errors } = parseLesson(rows.join('\n'), false, date)
    expect(errors).toEqual([])
    expect(countDifficulties(details)).toEqual({ easy: 3, medium: 1, hard: 1, unrated: 2 })
    expect(countDifficulties(parseLesson(shapes.join('\n'), false, date).details)).toEqual({ easy: 0, medium: 0, hard: 0, unrated: 7 })
    expect(countDifficulties([])).toEqual({ easy: 0, medium: 0, hard: 0, unrated: 0 })
  })

  it('puts the counts into words, every level in order, or only the levels in use', () => {
    expect(describeCounts({ easy: 3, medium: 1, hard: 1, unrated: 2 })).toBe('3 easy · 1 medium · 1 hard · 2 unrated')
    expect(describeCounts({ easy: 0, medium: 0, hard: 0, unrated: 7 })).toBe('0 easy · 0 medium · 0 hard · 7 unrated')
    expect(describeCounts({ easy: 3, medium: 0, hard: 4, unrated: 0 }, true)).toBe('3 easy · 4 hard')
    expect(describeCounts({ easy: 0, medium: 0, hard: 0, unrated: 7 }, true)).toBe('7 unrated')
    expect(describeCounts({ easy: 0, medium: 0, hard: 0, unrated: 0 }, true)).toBe('')
  })
})

describe('what the kit and the builder share', () => {
  it('names every rating as a word, counts with the right plural and applies one title rule', () => {
    expect(LEVEL_NAMES).toEqual({ easy: 'Easy', medium: 'Medium', hard: 'Hard', unrated: 'Unrated' })
    expect(Object.keys(LEVEL_NAMES)).toEqual([...DIFFICULTIES, 'unrated'])
    expect([0, 1, 2].map((n) => countOf(n, 'question'))).toEqual(['0 questions', '1 question', '2 questions'])
    expect(['Shapes', ' x ', 'a'.repeat(60), '  ' + 'a'.repeat(60) + '  '].every(titleFits)).toBe(true)
    expect(['', '   ', 'a'.repeat(61)].some(titleFits)).toBe(false)
  })

  it('compares two lesson texts by their cells, so spacing and an empty last cell are no edit', () => {
    expect(tidyRows('  Q | A |  \nQ2\tA2\t\t\n# note | x\n\n| Q3 |  | A3')).toBe('Q|A\nQ2\tA2\n# note|x\n\n|Q3||A3')
    expect(tidyRows('Q | A')).not.toBe(tidyRows('Q | A | B'))
    expect(tidyRows('Q | A')).not.toBe(tidyRows('Q\tA'))
    expect(tidyRows('Q | A\n')).not.toBe(tidyRows('Q | A'))
    // Rating a row and clearing the rating again can cost the row its empty Difficulty cell, or
    // the second space of an empty cell in the middle. Neither is an edit.
    for (const [header, row] of [
      ['Question | Answer | Difficulty', 'What shape has three sides? | triangle |'],
      ['Question\tAnswer\tDifficulty', 'What shape has three sides?\ttriangle\t'],
      ['Question | Level | Answer', 'What shape has three sides? |  | triangle'],
      ['Difficulty | Question | Answer', ' | What shape has three sides? | triangle'],
    ] as const) {
      const text = header + '\n' + row
      for (const level of DIFFICULTIES) {
        const rated = setDifficulty(text, 2, level)
        expect(tidyRows(rated)).not.toBe(tidyRows(text))
        expect(tidyRows(setDifficulty(rated, 2, null))).toBe(tidyRows(text))
      }
    }
  })
})

describe('the lesson-pack builder', () => {
  const write = (files: Record<string, string>) => {
    const dir = mkdtempSync(join(tmpdir(), 'offbeat-pack-test-'))
    for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text)
    return dir
  }

  it('builds its review from every lesson, exactly as combineBanks joins them', () => {
    const dir = write({ 'a.txt': '# Title: Shapes\n' + shapes.join('\n'), 'b.txt': '# Title: Measures\n' + measures.join('\n') })
    try {
      const pack = readPack(dir, date)
      const banks = pack.lessons.map((l) => ({ label: l.file, questions: l.questions }))
      expect(pack.lessons.map((l) => l.file)).toEqual(['a.txt', 'b.txt'])
      expect(pack.review).toMatchObject({ title: 'Cumulative review', slug: 'cumulative-review' })
      expect(pack.review!.questions).toEqual(combineBanks(banks).questions)
      expect(pack.review!.questions).toHaveLength(14)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('never gives a game the file name of the index page that lists the games', () => {
    const dir = write({ 'a.txt': '# Title: Index\n' + shapes.join('\n'), 'b.txt': '# Title: index!\n' + measures.join('\n'), 'pack.json': '{ "review": { "title": "INDEX" } }' })
    try {
      const pack = readPack(dir, date)
      expect(pack.lessons.map((l) => l.slug)).toEqual(['index-2', 'index-3'])
      expect(pack.review!.slug).toBe('index-4')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('numbers the lines of every message as the lesson file has them, under its title lines', () => {
    const table = ['# Title: Shapes', '# Term first: no', 'Question | Answer | Rating', ...shapes.map((row) => row.replace(' | !vortex', '') + ' | easy')]
    const dir = write({ 'a.txt': table.join('\r\n') })
    const broken = write({ 'a.txt': [...table, 'How many sides does a triangle have? | 3'].join('\n'), 'b.txt': '﻿# Title: Measures\n' + [...measures, 'One column'].join('\n') })
    try {
      // The header is on line 3 of the file and its rows on lines 4 to 10.
      expect(readPack(dir, date).lessons[0]!.warnings).toEqual([
        'a.txt: Line 3 names a column "Rating". Ratings are read only from a column named Difficulty or Level, so easy, medium or hard there would be accepted as an answer. Rename the column to Difficulty.',
        'a.txt: Lines 4, 5, 6 and 4 more accept "easy", "medium" or "hard" as an answer. If these were meant as ratings, add a header row that names their column Difficulty, or start each row with [easy], [medium] or [hard] instead.',
      ])
      expect(() => readPack(broken, date)).toThrow(
        'a.txt: Line 11 repeats the question on line 4. Combine its answers on one line using |.\nb.txt: Line 9 needs two fields.',
      )
    } finally {
      rmSync(dir, { recursive: true, force: true })
      rmSync(broken, { recursive: true, force: true })
    }
  })

  it('still refuses a pack whose lessons share a question, in the same words', () => {
    const dir = write({
      'a.txt': '# Title: Shapes\n' + shapes.join('\n'),
      'b.txt': '# Title: Measures\n' + [...measures, shapes[1]].join('\n'),
      'c.txt': '# Title: Too short\nWhat is half of a diameter called? | radius',
    })
    try {
      const five = parseLesson(shapes.join('\n'), false, date).questions[1]!
      const half = parseLesson(measures.join('\n'), false, date).questions[4]!
      let message = ''
      try {
        readPack(dir, date)
      } catch (error) {
        message = (error as Error).message
      }
      expect(message.split('\n')).toEqual([
        'c.txt: Each game needs at least 7 distinct questions with answers. Found 1.',
        repeat('b.txt', 'a.txt', five.prompt),
        collision('b.txt', five.id),
        repeat('c.txt', 'b.txt', half.prompt),
        collision('c.txt', half.id),
      ])
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe('a teacher kit that carries a pack', () => {
  it('refuses a pack with no bank, and two banks whose games would download under one name', async () => {
    const example = '# Title: Shapes\n' + shapes.join('\n')
    const shell = { before: '', after: '' }
    const named = (slug: string) => ({ file: slug + '.txt', slug, title: 'Lesson ' + slug, text: example })
    await expect(buildKit(example, shell, { title: 'Pack', date, review: null, banks: [] })).rejects.toThrow('A pack needs at least one question bank.')
    await expect(buildKit(example, shell, { title: 'Pack', date, review: null, banks: [named('shapes'), named('more'), named('Shapes')] })).rejects.toThrow(
      'Two question banks share the file name shapes.html.',
    )
  })

  it('refuses a pack without a date written as YYYY-MM-DD, which its games are dated with', async () => {
    const example = '# Title: Shapes\n' + shapes.join('\n')
    const shell = { before: '', after: '' }
    const banks = [{ file: 'shapes.txt', slug: 'shapes', title: 'Shapes', text: example }]
    const undated = { title: 'Pack', review: null, banks } as unknown as KitPack
    await expect(buildKit(example, shell, undated)).rejects.toThrow('A pack needs a date written as YYYY-MM-DD.')
    for (const wrong of ['', 'today', '14/12/2026', '2026-12-14T00:00:00Z', ' 2026-12-14', '2026-1-4']) {
      await expect(buildKit(example, shell, { title: 'Pack', date: wrong, review: null, banks })).rejects.toThrow('A pack needs a date written as YYYY-MM-DD.')
    }
  })
})

describe('the Student preview of a teacher kit', () => {
  // The sandbox of each frame of a page: for each sandbox attribute of the frame its tokens, sorted.
  const sandboxes = (page: string) => Array.from(page.matchAll(/<iframe\b[^>]*>/gi), ([frame]) =>
    Array.from(frame.matchAll(/\bsandbox\s*=\s*"([^"]*)"/gi), ([, tokens]) => tokens!.split(/\s+/).filter(Boolean).sort()))

  // classroom/editor.ts says why, next to the frame: the game needs allow-forms to take an
  // answer, and any further token would let the preview do more than play.
  it('is one frame, sandboxed with allow-scripts and allow-forms and nothing else, in the page as written and as built', async () => {
    const kit = await buildKit('# Title: Shapes\n' + shapes.join('\n'), { before: '', after: '' })
    // Both pages travel without the repository, so each carries Offbeat's own license.
    for (const page of [kit.editor, kit.guide]) expect(page).toContain('The Offbeat authors')
    for (const page of [readFileSync('classroom/editor.html', 'utf8'), kit.editor]) {
      expect(sandboxes(page)).toEqual([[['allow-forms', 'allow-scripts']]])
    }
  }, 60000)
})

describe('the teacher files of a pack', () => {
  // A pack as readPack returns it, from lesson files written to a folder for the test.
  const read = (files: Record<string, string>) => {
    const dir = mkdtempSync(join(tmpdir(), 'offbeat-pack-test-'))
    try {
      for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text)
      return readPack(dir, date)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }
  const rated = [
    '# Title: Shapes, "angles" & <b>more</b>',
    '[easy] ' + shapes[0],
    '# Some students write "3", so add it, or not.',
    '[medium] ' + shapes[1],
    shapes[2],
    '# First line of the note.',
    '# Second line, with <i>markup</i>.',
    '[hard] ' + shapes[3],
    '[HARD] What do we call a corner of a polygon, or "point"? | vertex | corner, of a shape | !vortex | !vertical',
    '-ology at the end of a word means the study of what? | that subject',
    '=1+1 is a sum, not a what? | product | -5 | +2 more',
  ].join('\n')
  const column = ['# Title: Measures', 'Level\tQuestion\tAnswer', ...measures.map((row, i) => ['easy', '', 'Hard'][i % 3] + '\t' + row.replaceAll(' | ', '\t'))].join('\n')
  const plain = '# Title: Measures\n' + measures.join('\n')

  it('keeps each question next to its rating and note, from tags and from a Difficulty column', () => {
    const pack = read({ 'a.txt': rated, 'b.txt': column })
    const [a, b] = pack.lessons
    expect(a!.details.map((d) => d.id)).toEqual(a!.questions.map((q) => q.id))
    expect(a!.details.map((d) => d.difficulty)).toEqual(['easy', 'medium', null, 'hard', 'hard', null, null])
    expect(a!.details[3]!.note).toBe('First line of the note.\nSecond line, with <i>markup</i>.')
    expect(b!.details.map((d) => d.difficulty)).toEqual(['easy', null, 'hard', 'easy', null, 'hard', 'easy'])
    // The questions are the ones an unrated copy of the lesson gives.
    expect(JSON.stringify(b!.questions)).toBe(JSON.stringify(read({ 'a.txt': rated, 'b.txt': plain }).lessons[1]!.questions))
  })

  it('writes a spreadsheet of every question that a spreadsheet program reads cell for cell', () => {
    const csv = questionBankCsv(read({ 'a.txt': rated, 'b.txt': column }))
    expect(csv.startsWith('\uFEFF')).toBe(true)
    const lines = csv.slice(1).split('\r\n')
    expect(lines.pop()).toBe('')
    expect(lines).toEqual([
      'bank,number,question,accepted_answers,never_credited,difficulty,note',
      '"Shapes, ""angles"" & <b>more</b>",1,How many sides does a triangle have?,three,,easy,',
      '"Shapes, ""angles"" & <b>more</b>",2,What is a five-sided polygon called?,pentagon,,medium,"Some students write ""3"", so add it, or not."',
      '"Shapes, ""angles"" & <b>more</b>",3,What shape is each face of a cube?,square,,,',
      // The lines of a note are joined with " / ", so the row stays on one line of the file.
      '"Shapes, ""angles"" & <b>more</b>",4,What kind of angle is a square corner?,right angle,,hard,"First line of the note. / Second line, with <i>markup</i>."',
      '"Shapes, ""angles"" & <b>more</b>",5,"What do we call a corner of a polygon, or ""point""?","vertex | corner, of a shape",vortex | vertical,hard,',
      // A cell a spreadsheet would run as a formula starts with an apostrophe; a plain number does not.
      '"Shapes, ""angles"" & <b>more</b>",6,\'-ology at the end of a word means the study of what?,that subject,,,',
      '"Shapes, ""angles"" & <b>more</b>",7,"\'=1+1 is a sum, not a what?",product | -5 | +2 more,,,',
      'Measures,1,What unit do we use to measure angles?,degree | degrees,,easy,',
      'Measures,2,How many centimeters are in a meter?,one hundred | hundred,,,',
      'Measures,3,How many minutes are in an hour?,sixty,,hard,',
      'Measures,4,What is the distance across a circle through its center?,diameter,,easy,',
      'Measures,5,What is half of a diameter called?,radius,,,',
      'Measures,6,How many days are in a leap year?,three hundred sixty six,,hard,',
      'Measures,7,What is the amount of space inside a solid shape?,volume,,easy,',
    ])
    expect(questionBankCsv(read({ 'a.txt': '# Title: Signs\n' + ['-5', '+2 more', '@home', '=2'].map((a, i) => `Question ${i}? | ${a}`).join('\n') + '\n' + shapes.join('\n') }))
      .split('\r\n').slice(1, 5).map((line) => line.split(',')[3])).toEqual(['-5', "'+2 more", "'@home", "'=2"])
  })

  it('keeps every cell of the spreadsheet on one line, whatever a note holds', () => {
    const lesson = [
      '# Title: Shapes',
      '# One, with a comma.',
      '#',
      '# ----',
      '#   Two / "too".',
      '# Three',
      shapes[0],
      '# = a sum',
      '# on two lines',
      ...shapes.slice(1),
    ].join('\r\n')
    const pack = read({ 'a.txt': lesson })
    expect(pack.lessons[0]!.details.slice(0, 2).map((d) => d.note)).toEqual(['One, with a comma.\n\n\n  Two / "too".\nThree', '= a sum\non two lines'])
    const csv = questionBankCsv(pack)
    const rows = csv.slice(1).split('\r\n')
    // A header, seven questions and the empty string after the last CRLF: a line break ends a row and nothing else.
    expect(rows).toHaveLength(9)
    expect(rows.join('')).not.toMatch(/[\r\n]/)
    // Blank lines inside the note are dropped. What a line holds stays, its own " / " and leading spaces included.
    expect(rows[1]).toBe('Shapes,1,How many sides does a triangle have?,three,,,"One, with a comma. /   Two / ""too"". / Three"')
    expect(rows[2]).toBe("Shapes,2,What is a five-sided polygon called?,pentagon,,,'= a sum / on two lines")
    // The answer key keeps showing the note line by line.
    expect(answerKey(pack)).toContain('<td class="note" role="cell">One, with a comma.\n\n\n  Two / &quot;too&quot;.\nThree</td>')
  })

  it('keeps a note that starts with a tab, or with spaces and a formula sign, as text in the spreadsheet', () => {
    const noted = (note: string) => questionBankCsv(read({ 'a.txt': ['# Title: Shapes', '#' + note, ...shapes].join('\n') })).split('\r\n')[1]!.split('three,,,')[1]
    expect(noted('\tTabbed note for me')).toBe("'\tTabbed note for me")
    expect(noted('   =SUM(1;2)')).toBe("'  =SUM(1;2)")
    expect(noted('  -5')).toBe('" -5"')
    expect(noted(' Plain note')).toBe('Plain note')
    // A bare # line is no note: the cell is empty, not a quoted line break.
    expect(questionBankCsv(read({ 'a.txt': ['# Title: Shapes', '#', '#', ...shapes].join('\n') })).split('\r\n')[1]).toBe('Shapes,1,How many sides does a triangle have?,three,,,')
    expect(answerKey(read({ 'a.txt': ['# Title: Shapes', '#', '#', ...shapes].join('\n') }))).not.toContain('class="note"')
  })

  it('reads a rule such as # ---- as spacing, in the spreadsheet and in the answer key', () => {
    // A rule alone is no note. Around a note it is dropped, and inside one it is a blank line: the
    // answer key shows it, and the spreadsheet joins the lines around it.
    const ruled = ['# Title: Shapes', '# ----', shapes[0], '# ====', '# Draw one first.', '# ----', '# Then name it.', '# ***', shapes[1], ...shapes.slice(2)].join('\n')
    const lines = questionBankCsv(read({ 'a.txt': ruled })).split('\r\n')
    expect(lines[1]).toBe('Shapes,1,How many sides does a triangle have?,three,,,')
    expect(lines[2]).toBe('Shapes,2,What is a five-sided polygon called?,pentagon,,,Draw one first. / Then name it.')
    const html = answerKey(read({ 'a.txt': ruled }))
    expect(html.match(/<td class="note" role="cell">[^<]*<\/td>/g)).toEqual([
      '<td class="note" role="cell"></td>',
      '<td class="note" role="cell">Draw one first.\n\nThen name it.</td>',
      ...Array(5).fill('<td class="note" role="cell"></td>'),
    ])
    expect(html).not.toMatch(/----|====|\*\*\*/)
    // A lesson whose only comments are rules has no notes, so its answer key has no Note column.
    const rules = ['# Title: Shapes', '# ----', shapes[0], '# ====', '# ***', shapes[1], ...shapes.slice(2)].join('\n')
    expect(answerKey(read({ 'a.txt': rules }))).not.toContain('class="note"')
    expect(questionBankCsv(read({ 'a.txt': rules })).split('\r\n').slice(1, 3)).toEqual([
      'Shapes,1,How many sides does a triangle have?,three,,,',
      'Shapes,2,What is a five-sided polygon called?,pentagon,,,',
    ])
  })

  it('writes the answer key as one table per bank, with pasted markup as text and no script', () => {
    const html = answerKey(read({ 'a.txt': rated, 'b.txt': column }))
    expect(html).not.toMatch(/<script|<b>|<i>/i)
    // A pack title with one very long word must not widen the page on a phone. The rule is the
    // one the student index has, for its title and for the names of its games.
    expect(html).toContain('h1,a.game{overflow-wrap:anywhere}')
    // So must a lesson title: in the bank headings, in the contents list and in the counts lines.
    expect(html).toContain('section h2,.contents li,.counts{overflow-wrap:anywhere}')
    // A pack with notes says so on <main> and offers to print without them: one checkbox with its
    // label, in the introduction. A print rule reads it through :has(), and nothing else does.
    expect(html).toContain('<main class="noted"><h1>')
    expect(html).toContain('for a spreadsheet.</p>\n<p class="pick"><label><input type="checkbox" id="without-notes">Print without notes</label></p>\n<nav ')
    expect(html.match(/<input/g)).toHaveLength(1)
    expect(html.match(/without-notes/g)).toHaveLength(2)
    expect(html).toContain('\nmain:has(#without-notes:checked) td.note{display:none}}')
    expect(html).not.toMatch(/\son[a-z]+\s*=/i)
    // Where its rows are not cards, a pack with notes gives the Note column a third of the table.
    expect(html).toContain('@media not screen and (max-width:720px){.noted th.q{width:30%}.noted td.a{width:20%}}')
    expect(html).toContain('<h2 id="bank-1-title">Shapes, &quot;angles&quot; &amp; &lt;b&gt;more&lt;/b&gt;</h2>')
    expect(html).toContain('<a href="#bank-2">Measures</a><span>7&nbsp;questions · 3&nbsp;easy · 0&nbsp;medium · 2&nbsp;hard · 2&nbsp;unrated</span>')
    expect(html).toContain('2 question banks: 14&nbsp;questions · 4&nbsp;easy · 1&nbsp;medium · 4&nbsp;hard · 5&nbsp;unrated.')
    expect(html.match(/<table /g)).toHaveLength(2)
    expect(html.match(/<tr role="row"><td class="n"/g)).toHaveLength(14)
    expect(html).toContain(
      '<tr role="row"><td class="n" role="cell">4</td><th scope="row" role="rowheader" class="q">What kind of angle is a square corner?</th>' +
        '<td class="a" role="cell">right angle</td><td class="d" role="cell">Hard</td>' +
        '<td class="note" role="cell">First line of the note.\nSecond line, with &lt;i&gt;markup&lt;/i&gt;.</td></tr>',
    )
    expect(html).toContain(
      '<td class="a" role="cell">vertex · corner, of a shape<p class="never">Never credited: vortex · vertical</p></td><td class="d" role="cell">Hard</td><td class="note" role="cell"></td></tr>',
    )
    expect(html).toContain('<td class="a" role="cell">square</td><td class="d none" role="cell">Unrated</td>')
    expect(html.match(/>Easy</g)).toHaveLength(4)
    expect(html.match(/>Medium</g)).toHaveLength(1)
    expect(html.match(/>Hard</g)).toHaveLength(4)
    expect(html.match(/>Unrated</g)).toHaveLength(5)
  })

  it('shows an answer without the characters that do not show, and leaves the lesson file as it was pasted', () => {
    // A soft hyphen, a zero-width space, a byte-order mark and a line separator, as a paste brings them.
    // The mark stands inside the word behind the !, where trimming the cell does not take it away.
    const pasted = [
      '# Title: Light',
      'What is a particle of light called? | pho\u00ADton | pho\u200Bton | !pro\uFEFFton | light\u2028quantum',
      '# A note with a soft hy\u00ADphen.',
      'What bends light in a lens\u200B? | refrac\u00ADtion',
      ...shapes.slice(2),
    ].join('\n')
    // The same lesson typed by hand: its answers hold no such character.
    const typed = [
      '# Title: Light',
      'What is a particle of light called? | photon | !proton | light quantum',
      '# A note with a soft hy\u00ADphen.',
      'What bends light in a lens\u200B? | refraction',
      ...shapes.slice(2),
    ].join('\n')
    const [dirty, plain] = [read({ 'a.txt': pasted }), read({ 'a.txt': typed })]
    const lesson = dirty.lessons[0]!
    expect(lesson.questions[0]!.answers.map((a) => a.displayName)).toEqual(['photon', 'light quantum'])
    expect(lesson.questions[0]!.typoExclusions).toEqual(['proton'])
    expect(lesson.warnings).toEqual(['a.txt: Line 2 repeats an answer. Only the first spelling of each answer was kept.'])
    // The questions, and so the student game, are those of the lesson typed by hand. A question
    // and a note are not cleaned.
    expect(lesson.questions).toEqual(plain.lessons[0]!.questions)
    expect(lesson.details).toEqual(plain.lessons[0]!.details)
    expect(lesson.questions[1]!.prompt).toBe('What bends light in a lens\u200B?')
    expect(lesson.details[1]!.note).toBe('A note with a soft hy\u00ADphen.')
    const shell = { before: '<', after: '>' }
    expect(makeGame(shell, 'Light', lesson.questions)).toBe(makeGame(shell, 'Light', plain.lessons[0]!.questions))
    // The answer key and the spreadsheet show the clean answers.
    const html = answerKey(dirty)
    expect(html).toContain('<td class="a" role="cell">photon · light quantum<p class="never">Never credited: proton</p></td>')
    expect(html).toContain('<td class="a" role="cell">refraction</td>')
    const csv = questionBankCsv(dirty)
    expect(csv.split('\r\n')[1]).toBe('Light,1,What is a particle of light called?,photon | light quantum,proton,,')
    expect(csv.split('\r\n')[2]).toBe('Light,2,What bends light in a lens\u200B?,refraction,,,A note with a soft hy\u00ADphen.')
    // The lesson file of the pack is the text as it was pasted.
    expect(lesson.text).toBe(pasted)
  })

  it('leaves the Note column out of a pack without notes, and never shows a rating by colour alone', () => {
    const html = answerKey(read({ 'a.txt': '# Title: Shapes\n' + shapes.join('\n'), 'b.txt': column }))
    expect(html).not.toContain('class="note"')
    expect(html).not.toContain('>Note<')
    // Nor is there a box to print without them, or the class the rules for notes hang on.
    expect(html).toContain('<main><h1>')
    expect(html).not.toMatch(/<input|<label|class="pick"|class="noted"/)
    expect(html).not.toMatch(/<script/i)
    expect(html.match(/<th scope="col"/g)).toHaveLength(8)
    // Every question carries its rating as a word.
    expect(html.match(/<td class="d(?: none)?" role="cell">(?:Easy|Medium|Hard|Unrated)<\/td>/g)).toHaveLength(14)
    expect(answerKey(read({ 'a.txt': '# Title: Shapes\n' + shapes.join('\n') }))).toContain('1 question bank: 7&nbsp;questions · 0&nbsp;easy · 0&nbsp;medium · 0&nbsp;hard · 7&nbsp;unrated.')
  })
})
