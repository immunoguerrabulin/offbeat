import { describe, expect, it } from 'vitest'
import { makeGame } from '../../classroom/export'
import { DIFFICULTIES, parseLesson, ratingColumn, setDifficulty, type Difficulty } from '../../classroom/lesson'
import { validateQuestionFile } from '../../src/content/validate'
import { advance, createAttempt, currentRound, startRound, submitAnswer, totalPoints } from '../../src/engine/game'
import { getAnswerIndex, matchAnswer } from '../../src/engine/matcher'
import { matchSubmission } from '../../src/engine/spelling'

const date = '2026-12-13'
const rows = [
  'Capital of France? | Paris',
  '3 + 2\t5\tfive',
  '3 - 2: 1',
  'A name for water | Water | H2O',
  'City on the Seine? | Paris',
  'Finish the title: The story: part two',
  'English channel name | The Channel',
]
const lesson = rows.join('\n')

describe('teacher lesson text', () => {
  it('reads mixed formats, comments and an optional header without changing the prompt or answer text', () => {
    const input = ['\uFEFF  # Unit 1', '', ' QUESTION | Answer | Alternative ', ...rows].join('\r\n')
    const { questions, errors, warnings } = parseLesson(input, false, date)
    expect({ errors, warnings }).toEqual({ errors: [], warnings: [] })
    expect(questions).toHaveLength(7)
    expect(questions[1]!.answers.map((a) => a.displayName)).toEqual(['5', 'five'])
    expect(questions[5]!.answers[0]!.displayName).toBe('The story: part two')
    expect(matchAnswer(getAnswerIndex(questions[6]!), 'Channel').kind).toBe('unrecognized')
    for (const q of questions) {
      expect(q.sources).toEqual([{ title: 'Teacher-provided lesson', accessed: date }])
      expect(validateQuestionFile(JSON.parse(JSON.stringify(q))).errors).toEqual([])
      expect(q.expectedAnswerCount).toBe(q.answers.length)
      for (const a of q.answers) expect(a).toMatchObject({ points: 100, tier: 'exceptional' })
    }
  })

  it('uses definitions as prompts in reverse mode and preserves every alternative', () => {
    const input = ['Term\tDefinition', 'H2O\tA name for water\twater', ...rows.slice(0, 6).map((_, i) => 'A' + i + ': Q' + i)]
    const { questions, errors } = parseLesson(input.join('\r'), true)
    expect(errors).toEqual([])
    expect(questions[0]!.prompt).toBe('A name for water')
    expect(questions[0]!.answers.map((a) => a.displayName)).toEqual(['H2O', 'water'])
    expect(questions[1]!.prompt).toBe('Q0')
    expect(questions[1]!.answers[0]!.displayName).toBe('A0')
  })

  it('keeps IDs stable across row moves and ignores comments and blank lines', () => {
    const original = parseLesson(lesson, false, date)
    const moved = parseLesson(['# Notes', '', ...rows.slice().reverse()].join('\n'), false, date)
    expect(moved.questions.reverse()).toEqual(original.questions)
    const ids = original.questions.flatMap((q) => [q.id, ...q.answers.map((a) => a.id)])
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('folds repeated and equivalent answers on one row but keeps the first display spelling', () => {
    const { questions, errors, warnings } = parseLesson(lesson + '\nCity | São Paulo | sao paulo! | São Paulo | SP')
    expect(errors).toEqual([])
    expect(warnings).toEqual([expect.stringContaining('Line 8')])
    expect(questions.at(-1)!.answers.map((a) => a.displayName)).toEqual(['São Paulo', 'SP'])
  })

  it('counts usable, distinct questions and reports both lines of a duplicate', () => {
    const input = [' # comment', ...rows.slice(0, 6), '', ' CAPITAL   of FRANCE | Paris'].join('\n')
    const { questions, errors } = parseLesson(input)
    expect(questions).toHaveLength(6)
    expect(errors).toEqual([expect.stringMatching(/Line 9.*line 2/), expect.stringMatching(/at least 7.*6/)])
    expect(parseLesson('# notes only').errors).toEqual([expect.stringMatching(/at least 7.*0/)])
  })

  it.each([
    ['One column', /two fields/],
    ['\tAnswer', /first field/],
    ['Question | ', /blank/],
    ['Question | ok | ', /blank/],
    ['Question | ...', /letter or digit/],
    ['Question | &', /letter or digit/],
    ['Question | 東京', /Latin/],
    ['Question | 東京 2020', /Latin/],
    ['Question | ' + 'a'.repeat(121), /120/],
  ] as const)('points out an unusable row in %s', (bad, reason) => {
    const { questions, errors } = parseLesson(lesson + '\n' + bad)
    expect(questions).toHaveLength(7)
    expect(errors).toEqual([expect.stringContaining('Line 8')])
    expect(errors[0]).toMatch(reason)
  })

  it('ignores empty optional spreadsheet cells but still requires the main answer', () => {
    const { questions, errors } = parseLesson(lesson + '\nSides of a hexagon?\t6\t\tsix\t\nNo answer?\t\t')
    expect(questions.at(-1)?.answers.map(a => a.displayName)).toEqual(['6', 'six'])
    expect(errors).toEqual([expect.stringMatching(/Line 9.*blank/)])
  })

  it('catches missing columns in either position in reverse mode', () => {
    const { errors } = parseLesson('Term\tDefinition\n\tHello\nParis\t', true)
    expect(errors[0]).toMatch(/Line 2.*blank/)
    expect(errors[1]).toMatch(/Line 3.*second field/)
  })

  it('allows long and non-Latin prompts, with advice when a question could be hard to read', () => {
    const prompt = '問'.repeat(180)
    const value = 'x'.repeat(120)
    const { questions, warnings, errors } = parseLesson(lesson + '\n' + prompt + ' | ' + value)
    expect(errors).toEqual([])
    expect(warnings).toEqual([expect.stringMatching(/Line 8.*long/)])
    expect(questions.at(-1)!.prompt).toBe(prompt)
    expect(questions.at(-1)!.answers[0]!.displayName).toBe(value)
  })

  it('keeps markup and spreadsheet formulas as plain text', () => {
    const prompt = '</script><b>What is 2 + 2?</b>'
    const { questions, errors } = parseLesson(lesson + '\n' + prompt + '|=2+2')
    expect(errors).toEqual([])
    expect(questions.at(-1)!.prompt).toBe(prompt)
    expect(questions.at(-1)!.answers[0]!.displayName).toBe('=2+2')
  })

  it.each(['-4', '−4', '2+2', '3.14', '1/2', '2 × 3', '50%'])('warns about grading %s as text', (value) => {
    const { errors, warnings } = parseLesson(lesson + '\nResult | number | ' + value)
    expect(errors).toEqual([])
    expect(warnings).toEqual([expect.stringMatching(/Line 8.*symbols.*words/)])
  })

  it('accepts large classes and rejects oversized input without truncating answers', () => {
    const many = Array.from({ length: 500 }, (_, i) => 'Question ' + i + ' | yes')
    expect(parseLesson(many.join('\n')).questions).toHaveLength(500)
    expect(parseLesson('a'.repeat(1_000_001)).errors[0]).toMatch(/too large/)
    expect(parseLesson('a'.repeat(9_000) + ' | yes').errors[0]).toMatch(/Line 1.*too long/)
  })

  it('lets a teacher block a near miss with ! so a misconception never earns typo credit', () => {
    const open = parseLesson(lesson + '\nPositively charged particle in the nucleus? | proton', false, date)
    const guarded = parseLesson(lesson + '\nPositively charged particle in the nucleus? | proton | !photon', false, date)
    expect({ errors: guarded.errors, warnings: guarded.warnings }).toEqual({ errors: [], warnings: [] })
    const before = open.questions.at(-1)!
    const after = guarded.questions.at(-1)!
    // Without the rule the typo fallback credits a different particle.
    expect(matchSubmission(getAnswerIndex(before), 'photon')).toMatchObject({ kind: 'recognized' })
    expect(matchSubmission(getAnswerIndex(after), 'photon').kind).toBe('unrecognized')
    expect(matchSubmission(getAnswerIndex(after), 'proton')).toMatchObject({ kind: 'recognized', points: 100 })
    expect(matchSubmission(getAnswerIndex(after), 'protn')).toMatchObject({ kind: 'recognized', displayName: 'proton' })
    expect(after.answers.map((a) => a.displayName)).toEqual(['proton'])
    expect(after.expectedAnswerCount).toBe(1)
    expect(after.typoExclusions).toEqual(['photon'])
    expect(before).not.toHaveProperty('typoExclusions')
    expect(validateQuestionFile(JSON.parse(JSON.stringify(after))).errors).toEqual([])
    // The exclusion is not part of the prompt's identity.
    expect(after.id).toBe(before.id)
  })

  it('keeps exclusions in term-first rows and rejects contradictory or answerless rows', () => {
    const filler = rows.slice(0, 6).map((_, i) => 'A' + i + ': Q' + i)
    const reversed = parseLesson(['convection\tHeat carried by a moving fluid\t!conduction', ...filler].join('\n'), true)
    expect(reversed.errors).toEqual([])
    expect(reversed.questions[0]).toMatchObject({ prompt: 'Heat carried by a moving fluid', typoExclusions: ['conduction'] })
    expect(matchSubmission(getAnswerIndex(reversed.questions[0]!), 'conduction').kind).toBe('unrecognized')
    const bad = parseLesson([...rows, 'Lit by the Sun? | Moon | !moon', 'Sinks? | !source', 'Blank? | x | !'].join('\n'))
    expect(bad.errors).toEqual([
      expect.stringMatching(/^Line 8 both accepts and excludes/),
      expect.stringMatching(/^Line 9 needs at least one accepted answer/),
      expect.stringMatching(/^Line 10, excluded answer 2 is blank/),
    ])
  })

  it('counts the lines of every message from the first line it is given, and never the lines of details', () => {
    const text = [
      'Question | Answer | Rating',
      ...rows.slice(0, 5).map((row) => row.replace(/\t|: /, ' | ') + ' | easy'),
      '# A note.',
      '[medium]',
      'Capital of France? | Lyon',
      'One column',
      '[meduim] ' + rows[6],
      'Second city of France? | Lyon | (hard)',
    ].join('\n')
    const plain = parseLesson(text, false, date)
    const shifted = parseLesson(text, false, date, 3)
    expect(plain.errors).toEqual([
      'Line 9 repeats the question on line 2. Combine its answers on one line using |.',
      'Line 10 needs two fields. Use “Question | Answer” or paste two spreadsheet columns.',
    ])
    expect(plain.warnings.map((warning) => /^Lines? [\d, ]*\d/.exec(warning)![0])).toEqual(['Line 1', 'Line 8', 'Line 11', 'Lines 2, 3, 4'])
    // Two lines were taken off above the text: every number in every message is two higher.
    const up = (message: string) => message.replace(/\b(Lines? |line )(\d+(?:, \d+)*)/g, (_, word: string, list: string) => word + list.split(', ').map((n) => Number(n) + 2).join(', '))
    expect(shifted.errors).toEqual(plain.errors.map(up))
    expect(shifted.warnings).toEqual(plain.warnings.map(up))
    expect(shifted.warnings.at(-1)).toMatch(/^Lines 4, 5, 6 and 3 more accept/)
    expect(shifted.errors[0]).toMatch(/^Line 11 repeats the question on line 4\./)
    // The questions and their details are the same: a detail's line is the line in the text.
    expect(shifted.questions).toEqual(plain.questions)
    expect(shifted.details).toEqual(plain.details)
    expect(shifted.details.map((d) => d.line)).toEqual([2, 3, 4, 5, 6, 11, 12])
  })

  it('plays a seven-round game with full credit for any listed answer', () => {
    const { questions } = parseLesson(lesson)
    const lookup = new Map(questions.map((q) => [q.id, q]))
    let attempt = createAttempt(questions, { id: 'class', now: 0, rng: () => 0.5 })
    for (let i = 0; i < 7; i++) {
      const q = lookup.get(currentRound(attempt).questionId)!
      const input = q.answers.at(-1)!.displayName
      const graded = submitAnswer(startRound(attempt, i), lookup, input, i)
      expect(graded.result).toMatchObject({ kind: 'recognized', points: 100 })
      attempt = advance(graded.attempt, i)
    }
    expect(attempt.status).toBe('complete')
    expect(totalPoints(attempt)).toBe(700)
  })
})

// One question, written in every shape a row can take, among six others.
const Q = 'Which shape has four equal sides and four right angles?'
const others = [
  ['How many sides does a triangle have?', 'three'],
  ['What is a five-sided polygon called?', 'pentagon'],
  ['What do we call a corner of a polygon?', 'vertex'],
  ['What is the distance around a shape called?', 'perimeter'],
  ['What do we measure in square units?', 'area'],
  ['What kind of angle is smaller than a right angle?', 'acute'],
] as const
const targets: (Difficulty | null)[] = [...DIFFICULTIES, null]

describe('difficulty ratings', () => {
  const plain = [
    'How many sides does a triangle have? | three | 3',
    'What is a five-sided polygon called? | pentagon',
    'What shape is each face of a cube?\tsquare',
    'What kind of angle is a square corner?: right angle',
    'What do we call a corner of a polygon? | vertex | !vortex',
    'What is the distance around a shape called? | perimeter',
    'square | ' + Q,
  ]
  const rated = [
    '# Warm-up. Everyone should get this one.',
    '[easy] How many sides does a triangle have? | three | 3',
    'What is a five-sided polygon called? | pentagon | [Medium]',
    '[ HARD ]\tWhat shape is each face of a cube?\tsquare',
    '',
    '# Ask after the protractor lesson.',
    '# Accept "right" alone only when said aloud.',
    '[medium] What kind of angle is a square corner?: right angle',
    'What do we call a corner of a polygon? | [hard] | vertex | !vortex',
    'What is the distance around a shape called? | perimeter',
    '[easy]square | ' + Q,
  ]

  it('exports the three levels in order', () => {
    expect(DIFFICULTIES).toEqual(['easy', 'medium', 'hard'])
  })

  it('reads a tag at the start of a row or alone in a cell, in any case, and never as part of the question', () => {
    const { questions, details, errors, warnings } = parseLesson(rated.join('\n'), false, date)
    expect({ errors, warnings }).toEqual({ errors: [], warnings: [] })
    expect(details.map((d) => d.difficulty)).toEqual(['easy', 'medium', 'hard', 'medium', 'hard', null, 'easy'])
    expect(details.map((d) => d.line)).toEqual([2, 3, 4, 8, 9, 10, 11])
    expect(details.map((d) => d.id)).toEqual(questions.map((q) => q.id))
    expect(questions.map((q) => q.prompt)).toEqual(plain.map((row) => row.split(/ \| |\t|: /)[0]))
    expect(questions[4]).toMatchObject({ typoExclusions: ['vortex'], answers: [{ displayName: 'vertex' }] })
    expect(JSON.stringify(questions)).not.toMatch(/easy|medium|hard|protractor|Warm-up/i)
  })

  it('gives the same questions, answers, exclusions and ids with and without ratings and notes', () => {
    for (const reverse of [false, true]) {
      const without = parseLesson(plain.join('\n'), reverse, date)
      const withRatings = parseLesson(rated.join('\r\n'), reverse, date)
      expect(without.errors).toEqual([])
      expect(JSON.stringify(withRatings.questions)).toBe(JSON.stringify(without.questions))
      expect(without.details.every((d) => d.difficulty === null && d.note === '')).toBe(true)
      // So the student game is the same file, and holds no rating and no note.
      const shell = { before: '<game>', after: '</game>' }
      const game = makeGame(shell, 'Shapes and angles', withRatings.questions)
      expect(game).toBe(makeGame(shell, 'Shapes and angles', without.questions))
      expect(game).not.toMatch(/easy|medium|hard|difficulty|protractor|Warm-up/i)
    }
    // Rating a question differently, or not at all, never changes an id.
    const ids = new Set(targets.map((target) => {
      const { questions } = parseLesson(setDifficulty(rated.join('\n'), 2, target), false, date)
      return JSON.stringify(questions.flatMap((q) => [q.id, ...q.answers.map((a) => a.id)]))
    }))
    expect(ids.size).toBe(1)
  })

  it('describes each question of a lesson without ratings: its id, its line, unrated, no note', () => {
    const { questions, details } = parseLesson(['Question | Answer', '', ...rows].join('\n'), false, date)
    expect(details).toEqual(questions.map((q, i) => ({ id: q.id, line: i + 3, difficulty: null, note: '' })))
  })

  it('never lets a tag decide whether a line is a question, and says when a rating has nothing to rate', () => {
    const text = ['[hard] Question | Answer', '# A note that the next line cuts off.', '[easy] # A commented-out row | x', ...rows, '[medium]', '  [ hard ]  ', '[easy] | '].join('\n')
    const { questions, details, errors, warnings } = parseLesson(text, false, date)
    expect(errors).toEqual([])
    expect(warnings).toEqual([
      'Line 3 is a comment with [easy] in front of it, so no question is read from it. If it is a question, reword it so that it does not start with #.',
      "Line 11 has a rating but no question. Put [medium] at the start of the question's own row.",
      "Line 12 has a rating but no question. Put [hard] at the start of the question's own row.",
      "Line 13 has a rating but no question. Put [easy] at the start of the question's own row.",
    ])
    // The tagged header is still a header and the tagged comment is still no question. It is
    // no note either: only lines that start with # are.
    expect(questions).toEqual(parseLesson(lesson, false, date).questions)
    expect(details[0]).toMatchObject({ line: 4, difficulty: null, note: '' })
    for (const line of [1, 2, 3, 11, 12, 13]) for (const target of targets) expect(setDifficulty(text, line, target)).toBe(text)
  })

  it('reports a rating on a line of its own, and a rated question that starts with #, instead of dropping them silently', () => {
    const above = parseLesson(['[hard]', ...rows].join('\n'), false, date)
    expect(above.errors).toEqual([])
    expect(above.warnings).toEqual(["Line 1 has a rating but no question. Put [hard] at the start of the question's own row."])
    expect(above.details[0]).toMatchObject({ line: 2, difficulty: null, note: '' })
    const numbered = parseLesson(['[hard] #1 planet from the sun? | Mercury', ...rows].join('\n'), false, date)
    expect(numbered.warnings).toEqual([expect.stringMatching(/^Line 1 is a comment with \[hard\] in front of it/)])
    expect(numbered.questions).toEqual(parseLesson(lesson, false, date).questions)
    expect(numbered.details[0]).toMatchObject({ line: 2, note: '' })
  })

  it.each([
    ['Question | Answer | Difficulty', false, (q: string, a: string, level: string) => `${q} | ${a} | ${level}`],
    ['Difficulty | Question | Answer', false, (q: string, a: string, level: string) => `${level} | ${q} | ${a}`],
    ['prompt | LEVEL | answers', false, (q: string, a: string, level: string) => `${q} | ${level} | ${a}`],
    ['Term\tDefinition\tLevel', true, (q: string, a: string, level: string) => `${a}\t${q}\t${level}`],
    ['difficulty\tWord\tMeaning', true, (q: string, a: string, level: string) => `${level}\t${a}\t${q}`],
  ] as const)('reads a column named in the header row %j', (header, reverse, row) => {
    const levels = ['easy', 'Medium', '[hard]', '', '[ EASY ]', 'HARD', ' ']
    const all = [...others, [Q, 'square']] as const
    const text = [header, ...all.map(([q, a], i) => row(q, a, levels[i]!))].join('\n')
    const { questions, details, errors, warnings } = parseLesson(text, reverse, date)
    expect({ errors, warnings }).toEqual({ errors: [], warnings: [] })
    expect(details.map((d) => d.difficulty)).toEqual(['easy', 'medium', 'hard', null, 'easy', 'hard', null])
    expect(details.map((d) => d.line)).toEqual([2, 3, 4, 5, 6, 7, 8])
    const without = parseLesson(all.map(([q, a]) => (reverse ? `${a} | ${q}` : `${q} | ${a}`)).join('\n'), reverse, date)
    expect(JSON.stringify(questions)).toBe(JSON.stringify(without.questions))
  })

  it('tells the kit where a lesson keeps its ratings, for a hint that matches the lesson', () => {
    expect(ratingColumn(['# A comment first', '', ' difficulty\tQuestion\tAnswer\tAlso accepted ', ...rows].join('\r\n'))).toEqual({
      cells: ['difficulty', 'Question', 'Answer', 'Also accepted'],
      column: 0,
    })
    expect(ratingColumn('Term | Definition | LEVEL\nsquare | ' + Q)).toEqual({ cells: ['Term', 'Definition', 'LEVEL'], column: 2 })
    // No header, a header without the column, and a first row that only mentions the word.
    for (const text of [lesson, 'Question | Answer\n' + lesson, 'Difficulty of this lesson? | hard\n' + lesson, '']) expect(ratingColumn(text)).toBeNull()
  })

  it('takes the column from the cells as written, so empty optional cells do not shift it', () => {
    for (const [header, cell] of [['Question\tAnswer\tAlso accepted\tDifficulty', '\t'], ['Question | Answer | Also accepted | Difficulty', ' | ']] as const) {
      const text = [
        header,
        ...others.map(([q, a]) => [q, a, '', 'easy'].join(cell)),
        [Q, 'square', '', 'hard'].join(cell),
        ['What is a shape with three sides called?', 'triangle', 'trigon', ''].join(cell),
        ['What is half of a diameter called?', 'radius'].join(cell),
        ['What is the opposite of soft?', 'hard', 'firm', 'medium'].join(cell),
      ].join('\n')
      const { questions, details, errors, warnings } = parseLesson(text, false, date)
      expect({ errors, warnings }).toEqual({ errors: [], warnings: [] })
      expect(details.slice(6).map((d) => d.difficulty)).toEqual(['hard', null, null, 'medium'])
      expect(questions.slice(6).map((q) => q.answers.map((a) => a.displayName))).toEqual([['square'], ['triangle', 'trigon'], ['radius'], ['hard', 'firm']])
    }
  })

  it('treats easy, medium and hard as ordinary answers outside a tag or the column', () => {
    const { questions, details, errors, warnings } = parseLesson(lesson + '\nWhat is the opposite of soft? | hard | [easy] going', false, date)
    expect(errors).toEqual([])
    expect(questions.at(-1)!.answers.map((a) => a.displayName)).toEqual(['hard', '[easy] going'])
    expect(details.at(-1)!.difficulty).toBeNull()
    // The row still builds. The tag inside an answer is pointed out, because students would meet it.
    expect(warnings).toEqual([
      'Line 8 has [easy] inside the answer "[easy] going", which students would have to type. A rating goes at the start of the row or in a cell of its own.',
    ])
  })

  // Six rows, so the row under test is the seventh question, on line 7.
  const six = (reverse: boolean) => others.map(([q, a]) => (reverse ? `${a} | ${q}` : `${q} | ${a}`))
  const AT = 'A rating goes at the start of the row or in a cell of its own.'
  const USE = 'To rate the row, use [easy], [medium] or [hard].'

  it.each([
    [`${Q} | square [hard]`, false, `Line 7 has [hard] inside the answer "square [hard]", which students would have to type. ${AT}`],
    [`${Q} | [easy] square | !squire`, false, `Line 7 has [easy] inside the answer "[easy] square", which students would have to type. ${AT}`],
    [`${Q} [ Hard ] | square`, false, `Line 7 has [ Hard ] inside the question, where students would see it. ${AT}`],
    [`square | [medium] ${Q}`, true, `Line 7 has [medium] inside the question, where students would see it. ${AT}`],
    [`square [medium] | ${Q}`, true, `Line 7 has [medium] inside the answer "square [medium]", which students would have to type. ${AT}`],
    [`${Q} | square | [meduim]`, false, `Line 7 has [meduim] in a cell of its own, where it is read as an accepted answer. ${USE}`],
    [`${Q}\tsquare\t[ Hrad ]`, false, `Line 7 has [Hrad] in a cell of its own, where it is read as an accepted answer. ${USE}`],
    [`square | [difficult] | ${Q}`, true, `Line 7 has [difficult] in a cell of its own, where it is read as the question. ${USE}`],
    [`[meduim] square | ${Q}`, true, `Line 7 starts with [meduim], which would be part of the answer students must type. ${USE}`],
  ] as const)('warns that %j holds a rating where none is read (term first: %j)', (row, reverse, warning) => {
    const { questions, details, errors, warnings } = parseLesson([...six(reverse), row].join('\n'), reverse, date)
    expect(errors).toEqual([])
    expect(warnings).toEqual([warning])
    expect(details.map((d) => d.difficulty)).toEqual(Array(7).fill(null))
    // Nothing was taken out: this is what the student game would show or ask for.
    expect(JSON.stringify(questions.at(-1))).toMatch(/\[\s*\w+\s*\]/)
  })

  it('shows why a tag after an answer matters: the right answer alone is no longer accepted', () => {
    const { questions } = parseLesson([...six(false), `${Q} | square [hard]`].join('\n'), false, date)
    const index = getAnswerIndex(questions.at(-1)!)
    expect(matchSubmission(index, 'square').kind).toBe('unrecognized')
    expect(matchSubmission(index, 'square hard')).toMatchObject({ kind: 'recognized', points: 100 })
  })

  it('in a lesson with a Difficulty column, sends a stray tag to the column', () => {
    const text = ['Difficulty | Question | Answer', ...others.map(([q, a]) => `easy | ${q} | ${a}`), `| ${Q} | square [hard]`].join('\n')
    expect(parseLesson(text, false, date).warnings).toEqual([
      'Line 8 has [hard] inside the answer "square [hard]", which students would have to type. In this lesson the rating goes in the Difficulty column.',
    ])
  })

  const SUMMARY = 'accept "easy", "medium" or "hard" as an answer. If these were meant as ratings, add a header row that names their column Difficulty, or start each row with [easy], [medium] or [hard] instead.'

  it.each(['Difficulty level', 'Difficulty:', 'Rating', 'Levels', 'Difficulty (easy, medium, hard)', '[Difficulty]', 'rated'])(
    'warns that a header cell named %j is not the Difficulty column, so its ratings are answers',
    (name) => {
      const all = [...others, [Q, 'square']] as const
      const text = [`Question | Answer | ${name}`, ...all.map(([q, a], i) => `${q} | ${a} | ${DIFFICULTIES[i % 3]}`)].join('\n')
      const { questions, details, errors, warnings } = parseLesson(text, false, date)
      expect(errors).toEqual([])
      expect(warnings).toEqual([
        `Line 1 names a column "${name}". Ratings are read only from a column named Difficulty or Level, so easy, medium or hard there would be accepted as an answer. Rename the column to Difficulty.`,
        `Lines 2, 3, 4 and 4 more ${SUMMARY}`,
      ])
      // This is the harm the warning is about: nothing is rated, and the rating scores as an answer.
      expect(details.map((d) => d.difficulty)).toEqual(Array(7).fill(null))
      expect(matchSubmission(getAnswerIndex(questions[0]!), 'easy')).toMatchObject({ kind: 'recognized', points: 100 })
    },
  )

  it('warns when rows end with a bare rating that no header names, or that missed its column', () => {
    const all = [...others, [Q, 'square']] as const
    // Three columns pasted without their header row.
    const bare = parseLesson(all.map(([q, a]) => `${q}\t${a}\thard`).join('\n'), false, date)
    expect(bare.errors).toEqual([])
    expect(bare.warnings).toEqual([`Lines 1, 2, 3 and 4 more ${SUMMARY}`])
    // Up to three such rows are named one by one.
    const soft = 'What is the opposite of soft? | firm | Hard'
    const advice = `Line 7 accepts "Hard" as an answer. If it was meant as the row's rating, take it out of the answers and start the row with [hard].`
    const one = parseLesson([...six(false), soft].join('\n'), false, date)
    expect(one.warnings).toEqual([advice])
    expect(one.questions.at(-1)!.answers.map((a) => a.displayName)).toEqual(['firm', 'Hard'])
    // Rating the row does not hide that the word is still an answer.
    for (const target of DIFFICULTIES) expect(parseLesson(setDifficulty([...six(false), soft].join('\n'), 7, target), false, date).warnings).toEqual([advice])
    // A hand-typed row that is shorter than its header: the word is not under Difficulty.
    const short = parseLesson(
      ['Question | Answer | Also accepted | Difficulty', ...others.map(([q, a]) => `${q} | ${a} | | easy`), `${Q} | square | hard`].join('\n'),
      false,
      date,
    )
    expect(short.errors).toEqual([])
    expect(short.warnings).toEqual([`Line 8 accepts "hard" as an answer. If it was meant as the row's rating, move it into the Difficulty column.`])
    expect(short.details.at(-1)).toMatchObject({ line: 8, difficulty: null })
    // Two rating columns: only the first is read, and the header says so.
    const twice = parseLesson(['Level | Question | Answer | Difficulty', ...others.map(([q, a]) => `easy | ${q} | ${a}`), `hard | ${Q} | square | easy`].join('\n'), false, date)
    expect(twice.errors).toEqual([])
    expect(twice.warnings).toEqual([
      'Line 1 has more than one rating column. Ratings are read from "Level" only, so easy, medium or hard under "Difficulty" would be accepted as an answer. Keep one rating column.',
      `Line 8 accepts "easy" as an answer. If it was meant as the row's rating, move it into the Difficulty column.`,
    ])
    expect(twice.details.at(-1)).toMatchObject({ difficulty: 'hard' })
  })

  const RENAME = 'Ratings are read only from a column named Difficulty or Level, so easy, medium or hard there would be accepted as an answer. Rename the column to Difficulty.'

  it.each([
    ['Question | Difficulty level | Answer', (q: string, a: string, level: string) => `${q} | ${level} | ${a}`, 'Difficulty level'],
    ['Question\tRating\tAnswer', (q: string, a: string, level: string) => `${q}\t${level}\t${a}`, 'Rating'],
    ['Prompt | Difficulty (easy/medium/hard) | Answers | Also accepted', (q: string, a: string, level: string) => `${q} | ${level} | ${a}`, 'Difficulty (easy/medium/hard)'],
  ] as const)('reads %j as the header row, and warns that its rating column is not read', (header, row, name) => {
    const all = [...others, [Q, 'square']] as const
    const text = [header, ...all.map(([q, a], i) => row(q, a, DIFFICULTIES[i % 3]!))].join('\n')
    const { questions, details, errors, warnings } = parseLesson(text, false, date)
    expect(errors).toEqual([])
    expect(warnings).toEqual([`Line 1 names a column "${name}". ${RENAME}`, `Lines 2, 3, 4 and 4 more ${SUMMARY}`])
    // The header is no question, whatever stands between its names.
    expect(questions.map((q) => q.prompt)).toEqual(all.map(([q]) => q))
    expect(details.map((d) => [d.line, d.difficulty])).toEqual(all.map((_, i) => [i + 2, null]))
    // The harm the warning is about: the rating scores as an answer.
    expect(questions[0]!.answers.map((a) => a.displayName)).toEqual(['easy', 'three'])
    expect(matchSubmission(getAnswerIndex(questions[0]!), 'easy')).toMatchObject({ kind: 'recognized', points: 100 })
    expect(ratingColumn(text)).toBeNull()
    for (const target of targets) expect(setDifficulty(text, 1, target)).toBe(text)
    // Renaming the column, as the warning says, rates every row and takes the word out of the answers.
    const renamed = parseLesson(text.replace(name, 'Difficulty'), false, date)
    expect({ errors: renamed.errors, warnings: renamed.warnings }).toEqual({ errors: [], warnings: [] })
    expect(renamed.details.map((d) => d.difficulty)).toEqual(all.map((_, i) => DIFFICULTIES[i % 3]))
    expect(renamed.questions[0]!.answers.map((a) => a.displayName)).toEqual(['three'])
  })

  const MISREAD = 'before the question, so the rows below it are misread.'

  it.each([
    ['Difficulty level | Question | Answer', false, (q: string, a: string, level: string) => `${level} | ${q} | ${a}`, 'Difficulty level'],
    ['Rating\tQuestion\tAnswer', false, (q: string, a: string, level: string) => `${level}\t${q}\t${a}`, 'Rating'],
    ['Term | Rating | Definition', true, (q: string, a: string, level: string) => `${a} | ${level} | ${q}`, 'Rating'],
    ['Rated | Term | Definition', true, (q: string, a: string, level: string) => `${level} | ${a} | ${q}`, 'Rated'],
  ] as const)('stops a lesson whose header %j has the misnamed rating column before the question (term first: %j)', (header, reverse, row, name) => {
    const all = [...others, [Q, 'square']] as const
    const text = [header, ...all.map(([q, a], i) => row(q, a, DIFFICULTIES[i % 3]!))].join('\n')
    const { questions, errors, warnings } = parseLesson(text, reverse, date)
    // The first message names the cause, whatever the rows then turn into.
    expect(errors[0]).toBe(`Line 1 names a column "${name}" ${MISREAD} Ratings are read only from a column named Difficulty or Level. Rename the column to Difficulty.`)
    expect(warnings.filter((warning) => warning.startsWith('Line 1 '))).toEqual([])
    expect(questions.map((q) => q.prompt)).not.toContain(Q)
    const renamed = parseLesson(text.replace(name, 'Level'), reverse, date)
    expect({ errors: renamed.errors, warnings: renamed.warnings }).toEqual({ errors: [], warnings: [] })
    expect(renamed.questions.map((q) => q.prompt)).toEqual(all.map(([q]) => q))
  })

  it('puts the misnamed column first among the messages, ahead of the repeats it causes', () => {
    const all = [...others, [Q, 'square']] as const
    const text = ['Difficulty level | Question | Answer', ...all.map(([q, a], i) => `${DIFFICULTIES[i % 3]} | ${q} | ${a}`)].join('\n')
    const { questions, errors } = parseLesson(text, false, date)
    expect(errors).toEqual([
      `Line 1 names a column "Difficulty level" ${MISREAD} Ratings are read only from a column named Difficulty or Level. Rename the column to Difficulty.`,
      ...[[5, 2], [6, 3], [7, 4], [8, 2]].map(([n, first]) => `Line ${n} repeats the question on line ${first}. Combine its answers on one line using |.`),
      'Each game needs at least 7 distinct questions with answers. Found 3.',
    ])
    expect(questions.map((q) => q.prompt)).toEqual(['easy', 'medium', 'hard'])
  })

  it('reports a second rating column between the names, and the rows that are rated under it', () => {
    const all = [...others, [Q, 'square']] as const
    const text = ['Level | Question | Rating | Answer', ...all.map(([q, a], i) => `easy | ${q} | ${DIFFICULTIES[i % 3]} | ${a}`)].join('\n')
    const { questions, details, errors, warnings } = parseLesson(text, false, date)
    expect(errors).toEqual([])
    expect(warnings).toEqual([
      'Line 1 has more than one rating column. Ratings are read from "Level" only, so easy, medium or hard under "Rating" would be accepted as an answer. Keep one rating column.',
      'Lines 2, 3, 4 and 4 more accept "easy", "medium" or "hard" as an answer. If these were meant as ratings, move them into the Difficulty column.',
    ])
    expect(details.map((d) => d.difficulty)).toEqual(Array(7).fill('easy'))
    expect(questions.map((q) => q.prompt)).toEqual(all.map(([q]) => q))
    expect(ratingColumn(text)).toEqual({ cells: ['Level', 'Question', 'Rating', 'Answer'], column: 0 })
    // In the place of the question, the second column stops the lesson.
    expect(parseLesson(['Rating | Level | Question | Answer', ...all.map(([q, a]) => `hard | easy | ${q} | ${a}`)].join('\n'), false, date).errors[0]).toBe(
      `Line 1 has a second rating column "Rating" ${MISREAD} Ratings are read from "Level" only. Keep one rating column.`,
    )
  })

  it('warns about a rating under a misnamed column on a short row, where it is the only answer', () => {
    const text = ['Question | Rating | Answer', ...six(false).map((row) => row.replace(' | ', ' | easy | ')), `${Q} | hard`].join('\n')
    const { warnings } = parseLesson(text, false, date)
    expect(warnings).toEqual([`Line 1 names a column "Rating". ${RENAME}`, `Lines 2, 3, 4 and 4 more ${SUMMARY}`])
  })

  it.each([
    ['Question | Answer | Difficulty | Notes', (q: string, a: string) => `${q} | ${a} | easy | check with the class`, 'Notes'],
    ['Question | Answer | Teacher notes', (q: string, a: string) => `${q} | ${a} | check with the class`, 'Teacher notes'],
    ['Question\tComment\tAnswer', (q: string, a: string) => `${q}\tcheck with the class\t${a}`, 'Comment'],
    ['Difficulty | Question | Remarks: | Answer', (q: string, a: string) => `hard | ${q} | check with the class | ${a}`, 'Remarks:'],
  ] as const)('warns that the column %j is read as answers, because a note is a # line', (header, row, name) => {
    const all = [...others, [Q, 'square']] as const
    const { questions, details, errors, warnings } = parseLesson([header, ...all.map(([q, a]) => row(q, a))].join('\n'), false, date)
    expect(errors).toEqual([])
    expect(warnings).toEqual([`Line 1 has a column "${name}". A note is a # line above its row; text in this column is accepted as an answer.`])
    // Said once, for the header: this is what every row below it does.
    expect(questions.map((q) => q.prompt)).toEqual(all.map(([q]) => q))
    expect(details.map((d) => d.note)).toEqual(Array(7).fill(''))
    expect(matchSubmission(getAnswerIndex(questions[0]!), 'check with the class')).toMatchObject({ kind: 'recognized', points: 100 })
  })

  it('stops a lesson whose notes column stands before the question, and leaves other headers alone', () => {
    const all = [...others, [Q, 'square']] as const
    const first = parseLesson(['Notes | Question | Answer', ...all.map(([q, a]) => `ask aloud | ${q} | ${a}`)].join('\n'), false, date)
    expect(first.errors[0]).toBe(`Line 1 has a column "Notes" ${MISREAD} A note is a # line above its row. Move the notes there and remove the column.`)
    // A third column with any other name holds more answers, as it always did.
    for (const name of ['Also accepted', 'Notebook', 'Other answers', 'Unit']) {
      const { errors, warnings } = parseLesson([`Question | Answer | ${name}`, ...all.map(([q, a]) => `${q} | ${a} | another`)].join('\n'), false, date)
      expect({ errors, warnings }).toEqual({ errors: [], warnings: [] })
    }
    // A first row that only mentions such a word is a question.
    const asked = parseLesson(['Notes in a scale | do | re', ...six(false)].join('\n'), false, date)
    expect({ errors: asked.errors, warnings: asked.warnings }).toEqual({ errors: [], warnings: [] })
    expect(asked.questions[0]!.prompt).toBe('Notes in a scale')
  })

  it.each([
    ['(hard)', 'hard'],
    ['hard.', 'hard'],
    ['"Easy"', 'easy'],
    ['*medium*', 'medium'],
    ['HARD!', 'hard'],
    ['- hard', 'hard'],
  ])('warns that the last answer %j is graded as the word %s', (cell, level) => {
    const { questions, errors, warnings } = parseLesson([...six(false), `${Q} | square | ${cell}`].join('\n'), false, date)
    expect(errors).toEqual([])
    expect(warnings).toEqual([`Line 7 accepts "${cell}" as an answer. If it was meant as the row's rating, take it out of the answers and start the row with [${level}].`])
    // The harm: typing the bare word scores.
    expect(matchSubmission(getAnswerIndex(questions.at(-1)!), level)).toMatchObject({ kind: 'recognized', points: 100 })
  })

  it.each(['(hard)', '( Easy )', '{medium}', '<hard>'])('warns that %s at the start of a row is not a rating', (start) => {
    for (const reverse of [false, true]) {
      const row = reverse ? `${start} square | ${Q}` : `${start} ${Q} | square`
      const { questions, details, errors, warnings } = parseLesson([...six(reverse), row].join('\n'), reverse, date)
      expect(errors).toEqual([])
      const seen = reverse ? 'which would be part of the answer students must type' : 'which students would see as part of the question'
      expect(warnings).toEqual([`Line 7 starts with ${start}, ${seen}. To rate the row, use [easy], [medium] or [hard].`])
      expect(details.at(-1)!.difficulty).toBeNull()
      expect(JSON.stringify(questions.at(-1))).toContain(start)
    }
  })

  it.each(['(hardly) ', '(a) ', '(hard] ', '[H] ', '{3} ', 'Harder: ', 'Hard ', '(very hard) '])('reads a row that starts with %j without advice', (start) => {
    const { questions, errors, warnings } = parseLesson([...six(false), `${start}${Q} | square`].join('\n'), false, date)
    expect({ errors, warnings }).toEqual({ errors: [], warnings: [] })
    expect(questions.at(-1)!.prompt).toBe(`${start}${Q}`)
  })

  it.each([
    ['[hard]: ', ':'],
    ['[easy] - ', '-'],
    ['[medium]. ', '.'],
    ['  [ Hard ] – ', '–'],
    ['[easy] — ', '—'],
  ])('warns that the label %j leaves its mark at the start of the question', (label, mark) => {
    const text = [...six(false), `${label}${Q} | square`].join('\n')
    const { questions, details, errors, warnings } = parseLesson(text, false, date)
    expect(errors).toEqual([])
    expect(warnings).toEqual([`Line 7 has "${mark}" between its rating and the question, so students would see the question start with it. If it is not part of the question, take it out.`])
    // The row is rated, and the mark is what students would see first.
    expect(details.at(-1)!.difficulty).not.toBeNull()
    expect(questions.at(-1)!.prompt).toBe(`${mark} ${Q}`)
    // The warning is about what follows the tag, so it says the same for every rating and goes with the tag.
    for (const target of DIFFICULTIES) expect(parseLesson(setDifficulty(text, 7, target), false, date).warnings).toEqual(warnings)
    const cleared = setDifficulty(text, 7, null)
    expect(parseLesson(cleared, false, date).warnings).toEqual([])
    expect(JSON.stringify(parseLesson(cleared, false, date).questions)).toBe(JSON.stringify(questions))
    // Rated again, the row reads "[hard] : Question", and says the same about its mark.
    expect(parseLesson(setDifficulty(cleared, 7, 'hard'), false, date).warnings).toEqual(warnings)
  })

  it('explains a labelled colon row, and reads marks that belong to the question without advice', () => {
    // "Question: Answer" splits at the first colon, which here is the label's own.
    const colon = parseLesson([...six(false), `[hard]: ${Q}: square`].join('\n'), false, date)
    expect(colon.errors).toEqual(['Line 7 needs a readable question in the first field.', expect.stringMatching(/at least 7.*6/)])
    expect(colon.warnings).toEqual(['Line 7 has ":" between its rating and the question, so students would see the question start with it. If it is not part of the question, take it out.'])
    const term = parseLesson([...six(true), `[easy]: square | ${Q}`].join('\n'), true, date)
    expect(term.warnings).toEqual(['Line 7 has ":" between its rating and the answer, so the answer would start with it. If it is not part of the answer, take it out.'])
    for (const row of [`[easy] -5 + 3 is what? | negative two`, `[easy] ...and then there were how many? | none`, `[hard] | - ${Q} | square`, `- ${Q} | square`, `[easy]\t: ${Q}\tsquare`]) {
      const { errors, warnings } = parseLesson([...six(false), row].join('\n'), false, date)
      expect({ errors, warnings }).toEqual({ errors: [], warnings: [] })
    }
  })

  it.each([
    'What is the opposite of soft? | hard',
    'What is the opposite of soft? | hard | firm',
    'What is the opposite of soft? | firm | !hard',
    'What is the opposite of soft? | firm | hard surface',
  ])('accepts %j without advice: a single answer, an earlier answer or a longer one is no stray rating', (row) => {
    const { errors, warnings } = parseLesson([...six(false), row].join('\n'), false, date)
    expect({ errors, warnings }).toEqual({ errors: [], warnings: [] })
  })

  it('reports a word the Difficulty column cannot hold, and a row rated twice, and skips both rows', () => {
    const column = ['Question | Answer | Difficulty', ...others.map(([q, a]) => `${q} | ${a} | easy`),
      `${Q} | square | tricky`,
      `[easy] [hard] ${Q} | square`,
      `[easy] ${Q} | square | hard`,
      `${Q} | square | [medium] | [hard]`,
      `[medium] ${Q} | square | `,
    ].join('\n')
    const inColumn = parseLesson(column, false, date)
    expect(inColumn.errors).toEqual([
      'Line 8 has "tricky" in the Difficulty column. Use easy, medium or hard, or leave it blank.',
      'Line 9 sets the difficulty more than once. Keep one of [easy], [medium] or [hard].',
      'Line 10 sets the difficulty more than once. Keep one of [easy], [medium] or [hard].',
      'Line 11 sets the difficulty more than once. Keep one of [easy], [medium] or [hard].',
    ])
    // A tag next to an empty column cell is a single rating.
    expect(inColumn.details.at(-1)).toMatchObject({ line: 12, difficulty: 'medium' })
    expect(inColumn.questions).toHaveLength(7)

    const tags = parseLesson([...rows, `[easy] ${Q} | square | [hard]`, `${Q} | [hard] | [hard] | square`, `[hard] | [easy] ${Q} | square`].join('\n'), false, date)
    expect(tags.questions).toHaveLength(7)
    expect(tags.errors).toEqual([8, 9, 10].map((n) => `Line ${n} sets the difficulty more than once. Keep one of [easy], [medium] or [hard].`))
    // The teacher fixes such a row by hand: nothing is overwritten.
    for (const line of [8, 9, 10, 11]) for (const target of targets) expect(setDifficulty(column, line, target)).toBe(column)
  })

  it.each(['meduim', 'Hrad', 'eazy', 'esy', 'hardd', 'esay', 'hrad', 'medum', 'mediumm', 'Easy!', 'difficult', 'Moderate', 'simple', 'med', 'tough', 'challenging'])(
    'warns that [%s], a level with one slip in it or a word teachers use for one, is not a rating and leaves it in the question',
    (word) => {
      const { questions, details, errors, warnings } = parseLesson(lesson + `\n[${word}] ${Q} | square`, false, date)
      expect(errors).toEqual([])
      expect(warnings).toEqual([
        `Line 8 starts with [${word}], which students would see as part of the question. To rate the row, use [easy], [medium] or [hard].`,
      ])
      expect(questions.at(-1)!.prompt).toBe(`[${word}] ${Q}`)
      expect(details.at(-1)!.difficulty).toBeNull()
    },
  )

  it.each(['[1]', '[Unit two]', '[bonus]', '[review]', '[very hard]', 'hard'])('reads %s as part of the question without advice', (start) => {
    const { questions, warnings, errors } = parseLesson(lesson + `\n${start} ${Q} | square`, false, date)
    expect({ errors, warnings }).toEqual({ errors: [], warnings: [] })
    expect(questions.at(-1)!.prompt).toBe(`${start} ${Q}`)
  })

  // Seven rows that each carry a level word, as a table would hold them.
  const table = (header: string | null, row: (q: string, a: string, level: string) => string) => {
    const all = [...others, [Q, 'square']] as const
    return [...(header === null ? [] : [header]), ...all.map(([q, a], i) => row(q, a, DIFFICULTIES[i % 3]!))].join('\n')
  }
  const unread = (name: string) =>
    `Line 1 names a column "${name}", but its other column names are not ones the kit knows, so this row is read as a question and the ratings below it as answers. Name the other columns Question and Answer, or Term and Definition.`
  // The same about a column of tags, which are read as ratings: a warning.
  const unreadTags = (name: string) =>
    `Line 1 names a column "${name}", but its other column names are not ones the kit knows, so this row is read as a question. Name the other columns Question and Answer, or Term and Definition.`

  it.each([
    ['Question\tDifficulty\tAnswer 1\tAnswer 2', 'Question\tDifficulty\tAnswer\tAnswer 2', (q: string, a: string, level: string) => `${q}\t${level}\t${a}\t${a} shape`, 'Difficulty', []],
    ['Question\tAnswer 1\tAnswer 2\tDifficulty', 'Question\tAnswer\tAnswer 2\tDifficulty', (q: string, a: string, level: string) => `${q}\t${a}\t${a} shape\t${level}`, 'Difficulty', [`Lines 2, 3, 4 and 4 more ${SUMMARY}`]],
    ['Question | Difficulty | Correct answer', 'Question | Difficulty | Answer', (q: string, a: string, level: string) => `${q} | ${level} | ${a}`, 'Difficulty', []],
    ['question | LEVEL | answer 1', 'question | LEVEL | answer', (q: string, a: string, level: string) => `${q} | ${level.toUpperCase()} | ${a}`, 'LEVEL', []],
  ] as const)('stops a lesson whose first row %j names a Difficulty column next to names the kit does not know', (header, known, row, name, expected) => {
    const text = table(header, row)
    const { questions, details, errors, warnings } = parseLesson(text, false, date)
    // One message, for line 1. The rows below get no second message for the same cells.
    expect(errors).toEqual([unread(name)])
    expect(warnings).toEqual(expected)
    // The harm the message is about: the row of names is a question, nothing is rated, and the rating scores.
    expect(questions).toHaveLength(8)
    expect(questions[0]!.prompt.toLowerCase()).toBe('question')
    expect(details.map((d) => d.difficulty)).toEqual(Array(8).fill(null))
    expect(matchSubmission(getAnswerIndex(questions[1]!), 'easy')).toMatchObject({ kind: 'recognized', points: 100 })
    expect(ratingColumn(text)).toBeNull()
    // Named as the message says, the same rows are a rated table.
    const renamed = parseLesson(text.replace(header, known), false, date)
    expect({ errors: renamed.errors, warnings: renamed.warnings }).toEqual({ errors: [], warnings: [] })
    expect(renamed.details.map((d) => d.difficulty)).toEqual(Array.from({ length: 7 }, (_, i) => DIFFICULTIES[i % 3]))
    expect(renamed.questions.map((q) => q.prompt)).toEqual(questions.slice(1).map((q) => q.prompt))
  })

  it('puts the unread Difficulty column first among the messages when it stands before the question', () => {
    const first = parseLesson(table('Difficulty\tQuestion\tAnswer 1\tAnswer 2', (q, a, level) => `${level}\t${q}\t${a}\t${a} shape`), false, date)
    // What used to be the only clue: the ratings repeat as questions.
    expect(first.errors).toEqual([
      unread('Difficulty'),
      ...[[5, 2], [6, 3], [7, 4], [8, 2]].map(([n, line]) => `Line ${n} repeats the question on line ${line}. Combine its answers on one line using |.`),
      'Each game needs at least 7 distinct questions with answers. Found 4.',
    ])
    expect(first.warnings).toEqual([])
    expect(first.questions.map((q) => q.prompt)).toEqual(['Difficulty', 'easy', 'medium', 'hard'])
    // Term first: the rating is read as an answer and the term as the question.
    const term = parseLesson(table('Level | Vocabulary word | What it means', (q, a, level) => `${level} | ${a} | ${q}`), true, date)
    expect(term.errors).toEqual([unread('Level')])
    expect(term.questions.map((q) => q.prompt)).not.toContain(Q)
  })

  it('leaves a first row alone when no row below holds a rating under its Difficulty cell', () => {
    // A real first question that accepts the word, and a column of other words.
    for (const first of ['Which tool shows that a shelf is flat? | level | spirit level', 'Question | Difficulty | Answer 1']) {
      const { questions, errors, warnings } = parseLesson([first, ...six(false).map((row) => row.replace(' | ', ' | tricky | '))].join('\n'), false, date)
      expect({ errors, warnings }).toEqual({ errors: [], warnings: [] })
      expect(questions).toHaveLength(7)
    }
    // Two cells are a question and its answer, and a header the kit knows is a header.
    expect(parseLesson(['Difficulty | hard', ...six(false), `${Q} | square`].join('\n'), false, date).errors).toEqual([])
    expect(parseLesson(table('Question | Difficulty | Answer', (q, a, level) => `${q} | ${level} | ${a}`), false, date).errors).toEqual([])
  })

  // Three lessons without column names and without ratings. Each starts with a row of three
  // cells, one of them the word "level", and accepts easy or hard in the same place further down.
  const workshop = [
    'Which tool shows that a shelf is flat? | level | spirit level',
    'Is oak a hard wood or a soft wood? | hard | hardwood',
    'Which saw cuts curves in thin wood? | coping saw | fretsaw',
    'Which joint has interlocking tails and pins? | dovetail | dovetail joint',
    'Which tool smooths wood with a blade set in a flat sole? | plane | hand plane',
    'Which paper smooths wood by rubbing? | sandpaper | glasspaper',
    'Which tool marks a line at ninety degrees to an edge? | try square | square',
    'Which glue is usually white and dries clear? | PVA | wood glue',
  ]
  const spanish = ['el nivel | level | the level', 'fácil | easy | simple', 'difícil | hard | difficult', 'el examen | exam | the exam', 'la nota | mark | grade', 'los deberes | homework | the homework', 'el horario | timetable | schedule', 'la asignatura | subject | school subject']
  const school = ['level | How advanced a class or a course is | stage', 'easy | Not difficult', 'hard | Difficult', 'exam | A formal test', 'grade | The mark a piece of work gets', 'essay | A short piece of writing on one subject', 'revise | To study again before a test', 'term | One part of the school year']

  it.each([
    ['a woodwork quiz', workshop, false, 'Which tool shows that a shelf is flat?'],
    ['a Spanish word list', spanish, false, 'el nivel'],
    ['a term-first list of school words', school, true, 'How advanced a class or a course is'],
  ] as const)('reads %s without a message: one level word under the word "level" is no rating column', (_name, rows, reverse, first) => {
    const { questions, errors, warnings } = parseLesson(rows.join('\n'), reverse, date)
    expect({ errors, warnings }).toEqual({ errors: [], warnings: [] })
    expect(questions).toHaveLength(8)
    expect(questions[0]!.prompt).toBe(first)
  })

  it('asks for a column under the unread Difficulty cell: more than half of the cells filled there are ratings', () => {
    const header = 'Question | Difficulty | Answer 1'
    const mixed = (levels: number) => [header, ...[...others, [Q, 'square'], ['Which shape has three sides?', 'triangle']].map(([q, a], i) => `${q} | ${i < levels ? DIFFICULTIES[i % 3] : 'tricky'} | ${a}`)].join('\n')
    // Four of eight is half, which is not enough. Five of eight is.
    expect(parseLesson(mixed(4), false, date).errors).toEqual([])
    expect(parseLesson(mixed(5), false, date).errors).toEqual([unread('Difficulty')])
    // An empty cell is no cell, so a table that is rated here and there is still a table. The
    // message about its names comes first, ahead of what the empty cells cause.
    for (const [first, row] of [
      ['Question\tDifficulty\tAnswer 1\tAnswer 2', (q: string, a: string, level: string) => `${q}\t${level}\t${a}\t${a} shape`],
      ['Question | Difficulty | Answer 1', (q: string, a: string, level: string) => `${q} | ${level} | ${a}`],
      ['Question | Answer 1 | Answer 2 | Difficulty', (q: string, a: string, level: string) => `${q} | ${a} | ${a} shape${level && ' | ' + level}`],
    ] as const) {
      const sparse = [first, ...[...others, [Q, 'square']].map(([q, a], i) => row(q!, a!, i === 2 ? 'hard' : i === 5 ? 'easy' : ''))].join('\n')
      const { questions, errors } = parseLesson(sparse, false, date)
      expect(errors[0]).toBe(unread('Difficulty'))
      expect(questions[0]!.prompt).toBe('Question')
    }
    // An answer that is excluded is no rating.
    const excluded = table(header, (q, a, level) => `${q} | !${level} | ${a}`)
    expect(parseLesson(excluded, false, date).errors).toEqual([])
  })

  it.each([
    ['(easy)', (level: string) => `(${level})`],
    ['Easy.', (level: string) => level[0]!.toUpperCase() + level.slice(1) + '.'],
    ['"easy"', (level: string) => `"${level}"`],
  ] as const)('stops such a lesson too when its ratings are written like %s, which is graded as the word', (_form, write) => {
    const text = table('Question | Difficulty | Answer 1 | Answer 2', (q, a, level) => `${q} | ${write(level)} | ${a} | ${a} shape`)
    const { questions, errors, warnings } = parseLesson(text, false, date)
    // The error explains the column, so its rows get no "accept easy, medium or hard" summary.
    expect({ errors, warnings }).toEqual({ errors: [unread('Difficulty')], warnings: [] })
    expect(questions).toHaveLength(8)
    expect(matchSubmission(getAnswerIndex(questions[1]!), 'easy')).toMatchObject({ kind: 'recognized', points: 100 })
  })

  it('reads a bracketed rating under an unread Difficulty cell as the tag it is, and warns that the row of names is a question', () => {
    const bare = table('Question | Difficulty | Answer 1', (q, a, level) => `${q} | ${level} | ${a}`)
    const tagged = table('Question | Difficulty | Answer 1', (q, a, level) => `${q} | [${level}] | ${a}`)
    const read = parseLesson(tagged, false, date)
    // A tag in a cell of its own rates its row, here as anywhere. Only the row of names is
    // misread: students would be asked "Question". A tag comes and goes with a rating, which an
    // error must not do, so this is a warning.
    expect({ errors: read.errors, warnings: read.warnings }).toEqual({ errors: [], warnings: [unreadTags('Difficulty')] })
    expect(read.details.map((d) => d.difficulty)).toEqual([null, ...Array.from({ length: 7 }, (_, i) => DIFFICULTIES[i % 3])])
    expect(read.questions[0]).toMatchObject({ prompt: 'Question', answers: [{ displayName: 'Difficulty' }, { displayName: 'Answer 1' }] })
    // One tag in that place is enough, in a tab row too and with the column first.
    const one = ['Question\tDifficulty\tAnswer 1\tAnswer 2', ...six(false).map((row) => row.replace(' | ', '\t')), `${Q}\t[ Hard ]\tsquare`].join('\n')
    expect(parseLesson(one, false, date)).toMatchObject({ errors: [], warnings: [unreadTags('Difficulty')] })
    const first = parseLesson(table('LEVEL | Question | Answer 1', (q, a, level) => `[${level}] | ${q} | ${a}`), false, date)
    expect({ errors: first.errors, warnings: first.warnings }).toEqual({ errors: [], warnings: [unreadTags('LEVEL')] })
    expect(first.questions.map((q) => q.prompt)).toEqual(['LEVEL', ...others.map(([q]) => q), Q])
    // The warning is about the tags: it goes with the last of them, and no question changes.
    let cleared = tagged
    for (let line = 2; line <= 8; line++) cleared = setDifficulty(cleared, line, null)
    const without = parseLesson(cleared, false, date)
    expect({ errors: without.errors, warnings: without.warnings }).toEqual({ errors: [], warnings: [] })
    expect(JSON.stringify(without.questions)).toBe(JSON.stringify(read.questions))
    // A tag anywhere else says nothing about that column: at the start of a row, or in another place.
    for (const row of [(q: string, a: string, level: string) => `[${level}] ${q} | ${a} | ${a} shape`, (q: string, a: string, level: string) => `${q} | ${a} | ${a} shape | [${level}]`]) {
      for (const top of ['Question | Difficulty | Answer 1', workshop[0]!]) {
        const { errors, warnings } = parseLesson(table(top, row), false, date)
        expect({ errors, warnings }).toEqual({ errors: [], warnings: [] })
      }
    }
    // Rating any line of either lesson, every way, changes no question and no error, and only that line.
    for (const text of [bare, tagged, one, table('Difficulty\tQuestion\tAnswer 1', (q, a, level) => `${level}\t${q}\t${a}`)]) {
      const before = parseLesson(text, false, date)
      const lines = text.split('\n')
      for (let line = 1; line <= lines.length; line++) {
        for (const target of targets) {
          const once = setDifficulty(text, line, target)
          const after = parseLesson(once, false, date)
          expect(JSON.stringify(after.questions)).toBe(JSON.stringify(before.questions))
          expect(after.errors).toEqual(before.errors)
          expect(once.split('\n').filter((_, i) => i !== line - 1)).toEqual(lines.filter((_, i) => i !== line - 1))
          expect(setDifficulty(once, line, target)).toBe(once)
          const detail = after.details.find((d) => d.line === line)
          if (detail) expect(detail.difficulty).toBe(target)
        }
      }
      expect(ratingColumn(text)).toBeNull()
    }
  })

  it.each([
    ['Questions | Answers', false],
    ['Prompts\tAnswers\tAlso accepted', false],
    ['QUESTIONS | answer', false],
    ['Answers | Questions', false],
    ['Terms | Definitions', true],
    ['Words\tMeanings', true],
    ['Term | Definitions', true],
    ['Meanings | Words', true],
  ] as const)('reads the plural column names %j as a header row', (header, reverse) => {
    const body = reverse ? six(true) : six(false)
    const last = reverse ? `square | ${Q}` : `${Q} | square`
    const { questions, details, errors, warnings } = parseLesson([header, ...body, last].join('\n'), reverse, date)
    expect({ errors, warnings }).toEqual({ errors: [], warnings: [] })
    expect(JSON.stringify(questions)).toBe(JSON.stringify(parseLesson([...body, last].join('\n'), reverse, date).questions))
    expect(details.map((d) => d.line)).toEqual([2, 3, 4, 5, 6, 7, 8])
    for (const target of targets) expect(setDifficulty([header, ...body, last].join('\n'), 1, target)).toBe([header, ...body, last].join('\n'))
  })

  it.each([
    ['Questions | Difficulty | Answers', false, (q: string, a: string, level: string) => `${q} | ${level} | ${a}`, 1],
    ['Difficulty\tQuestions\tAnswers', false, (q: string, a: string, level: string) => `${level}\t${q}\t${a}`, 0],
    ['Prompts | Answers | Level', false, (q: string, a: string, level: string) => `${q} | ${a} | ${level}`, 2],
    ['Terms | Level | Definitions', true, (q: string, a: string, level: string) => `${a} | ${level} | ${q}`, 1],
    ['Words\tMeanings\tDifficulty', true, (q: string, a: string, level: string) => `${a}\t${q}\t${level}`, 2],
  ] as const)('reads the ratings of a table whose header %j uses plural names', (header, reverse, row, column) => {
    const text = table(header, row)
    const { questions, details, errors, warnings } = parseLesson(text, reverse, date)
    expect({ errors, warnings }).toEqual({ errors: [], warnings: [] })
    expect(details.map((d) => d.difficulty)).toEqual(Array.from({ length: 7 }, (_, i) => DIFFICULTIES[i % 3]))
    expect(questions.map((q) => q.prompt)).toEqual([...others.map(([q]) => q), Q])
    expect(ratingColumn(text)?.column).toBe(column)
    expect(JSON.stringify(questions)).not.toMatch(/easy|medium|hard/)
  })

  it.each(['Question | Answer 1', 'Questions | Correct answers', 'Fronts | Backs', 'Qs | As', 'Questionss | Answers', 'Vocabulary words | Meanings'])(
    'still reads a first row %j as a question: only the listed names make a header',
    (first) => {
      const { questions } = parseLesson([first, ...six(false), `${Q} | square`].join('\n'), false, date)
      expect(questions).toHaveLength(8)
      expect(questions[0]!.prompt).toBe(first.split(' | ')[0])
    },
  )

  it.each([
    ['Question\tDiff\tAnswer', (q: string, a: string, level: string) => `${q}\t${level}\t${a}`, 2],
    ['Question | Hardness | Answer | Also accepted', (q: string, a: string, level: string) => `${q} | ${level} | ${a} | ${a} shape`, 2],
    [null, (q: string, a: string, level: string) => `${q} | ${level} | ${a}`, 1],
    [null, (q: string, a: string, level: string) => `${q}\t(${level})\t${a}\t${a} shape`, 1],
  ] as const)('warns once when the rows under %j keep a rating in the same place after the question', (header, row, firstLine) => {
    const text = table(header, row)
    const { questions, details, errors, warnings } = parseLesson(text, false, date)
    expect(errors).toEqual([])
    expect(warnings).toEqual([`Lines ${firstLine}, ${firstLine + 1}, ${firstLine + 2} and 4 more ${SUMMARY}`])
    expect(details.every((d) => d.difficulty === null)).toBe(true)
    // The harm: the rating scores as an answer.
    expect(matchSubmission(getAnswerIndex(questions.at(-1)!), 'easy')).toMatchObject({ kind: 'recognized', points: 100 })
    // The message is about the cells, so it stays the same however a row is rated.
    for (const target of targets) expect(parseLesson(setDifficulty(text, firstLine, target), false, date).warnings).toEqual(warnings)
  })

  it('counts a rating column by its place: in a term-first lesson, under a Difficulty column, and never an excluded cell', () => {
    const term = parseLesson(table(null, (q, a, level) => `${a} | ${q} | ${level} | ${a} shape`), true, date)
    expect(term.warnings).toEqual([`Lines 1, 2, 3 and 4 more ${SUMMARY}`])
    // With a Difficulty column, the advice is to use it. The column itself is never counted.
    const column = parseLesson(table('Question | Answer | Also accepted | Difficulty', (q, a, level) => `${q} | ${level} | ${a} | ${level}`), false, date)
    expect(column.errors).toEqual([])
    expect(column.warnings).toEqual(['Lines 2, 3, 4 and 4 more accept "easy", "medium" or "hard" as an answer. If these were meant as ratings, move them into the Difficulty column.'])
    expect(column.details.map((d) => d.difficulty)).toEqual(Array.from({ length: 7 }, (_, i) => DIFFICULTIES[i % 3]))
    const excluded = parseLesson(table(null, (q, a, level) => `${q} | ${a} | !${level}`), false, date)
    expect({ errors: excluded.errors, warnings: excluded.warnings }).toEqual({ errors: [], warnings: [] })
  })

  it.each([
    [null, (q: string, a: string, level: string) => `${level} | ${a} | ${q} | ${a} shape`, 1],
    ['Diff | Term | Definition', (q: string, a: string, level: string) => `${level} | ${a} | ${q}`, 2],
    ['Hardness\tWord\tMeaning', (q: string, a: string, level: string) => `${level}\t${a}\t${q}`, 2],
    [null, (q: string, a: string, level: string) => `${level.toUpperCase()}.\t${a}\t${q}`, 1],
  ] as const)('warns once when the rows of a term-first table under %j keep a rating in front of the term', (header, row, firstLine) => {
    const text = table(header, row)
    const { questions, details, errors, warnings } = parseLesson(text, true, date)
    expect(errors).toEqual([])
    expect(warnings).toEqual([`Lines ${firstLine}, ${firstLine + 1}, ${firstLine + 2} and 4 more ${SUMMARY}`])
    expect(details.every((d) => d.difficulty === null)).toBe(true)
    // The harm: the term stands where the definition should, so students are asked the term, and
    // the rating is an answer to it.
    expect(questions.at(-1)!.prompt).toBe('square')
    expect(matchSubmission(getAnswerIndex(questions.at(-1)!), 'easy')).toMatchObject({ kind: 'recognized', points: 100 })
    for (const target of targets) expect(parseLesson(setDifficulty(text, firstLine, target), true, date).warnings).toEqual(warnings)
  })

  it('stays silent about a term-first list in which a few of the terms are the words easy, medium and hard', () => {
    // Two of eight terms, and three of nine.
    for (const rows of [school, [...school, 'medium | Neither large nor small']]) {
      const { questions, errors, warnings } = parseLesson(rows.join('\n'), true, date)
      expect({ errors, warnings }).toEqual({ errors: [], warnings: [] })
      expect(questions).toHaveLength(rows.length)
    }
  })

  it('stays silent about one row, or a few among many, that accept a level word before another answer', () => {
    const soft = ['What is the opposite of hard? | easy | soft', 'What is the opposite of easy? | hard | difficult', 'What is neither easy nor hard? | medium | middling']
    for (const count of [1, 2, 3]) {
      const { errors, warnings } = parseLesson([...six(false), `${Q} | square`, ...soft.slice(0, count)].join('\n'), false, date)
      expect({ errors, warnings }).toEqual({ errors: [], warnings: [] })
    }
    // Three rows of six are half of the lesson: each is named, once.
    const half = parseLesson([...six(false).slice(0, 3), ...soft].join('\n'), false, date)
    expect(half.warnings).toEqual([
      `Line 4 accepts "easy" as an answer. If it was meant as the row's rating, take it out of the answers and start the row with [easy].`,
      `Line 5 accepts "hard" as an answer. If it was meant as the row's rating, take it out of the answers and start the row with [hard].`,
      `Line 6 accepts "medium" as an answer. If it was meant as the row's rating, take it out of the answers and start the row with [medium].`,
    ])
    // Four rows of eight are named together, and a row that also ends with the word is not named twice.
    const four = parseLesson([...six(false).slice(0, 4), ...soft, 'What is the opposite of firm? | easy | hard'].join('\n'), false, date)
    expect(four.warnings).toEqual([`Lines 5, 6, 7 and 1 more ${SUMMARY}`])
  })

  it('reads a long lesson with a rating in every row in about the time of one without', () => {
    // 40,000 rows. When every row searched the list of rows already reported, the lesson with
    // ratings took about fifteen times as long as the plain one.
    const long = (cell: string) => Array.from({ length: 40_000 }, (_, i) => `q${i}|${cell}`).join('\n')
    const [plain, rated] = [long('yes'), long('easy')]
    let said: string[] = []
    const time = (text: string) => {
      const start = performance.now()
      const { questions, errors, warnings } = parseLesson(text, false, date)
      const took = performance.now() - start
      expect([questions.length, errors]).toEqual([40_000, []])
      said = warnings
      return took
    }
    // The faster of two runs of each, taken in turn, so that a busy machine slows both alike.
    const took = [time(plain), time(rated), time(plain), time(rated)]
    expect(said).toEqual([`Lines 1, 2, 3 and 39997 more ${SUMMARY}`])
    expect(Math.min(took[1]!, took[3]!)).toBeLessThan(Math.min(took[0]!, took[2]!) * 3 + 500)
  }, 120_000)

  it('warns about a colon row that was given its rating after a |', () => {
    // The word may be the answer that was meant, so the advice is an offer. A tab row has no |.
    const split = (level: string, uses = 'a row that uses |') => `because ${uses} is not also split at the colon. If ${level} was meant as the row's rating, write`
    const colon = ['What is 3 - 2?: 1 | easy', 'Capital of France: Paris\tHard', 'Largest planet: Jupiter | [medium]']
    const column = parseLesson(['Question | Answer | Difficulty', ...six(false), ...colon].join('\n'), false, date)
    expect(column.errors).toEqual([])
    expect(column.warnings).toEqual([
      `Line 8 is read as the question "What is 3 - 2?: 1" with the answer "easy", ${split('easy')} Question | Answer | easy, or [easy] Question: Answer.`,
      `Line 9 is read as the question "Capital of France: Paris" with the answer "Hard", ${split('hard', 'a row with columns')} Question | Answer | hard, or [hard] Question: Answer.`,
    ])
    // The harm: the answer is in the question, and the rating is what students must type.
    expect(column.questions.slice(6).map((q) => [q.prompt, q.answers.map((a) => a.displayName)])).toEqual([
      ['What is 3 - 2?: 1', ['easy']],
      ['Capital of France: Paris', ['Hard']],
      ['Largest planet', ['Jupiter']],
    ])
    expect(column.details.slice(6).map((d) => d.difficulty)).toEqual([null, null, 'medium'])
    expect(matchSubmission(getAnswerIndex(column.questions[6]!), 'easy')).toMatchObject({ kind: 'recognized', points: 100 })
    // Without a Difficulty column a last cell would be one more answer, so only the tag is advised.
    const tags = parseLesson([...six(false), ...colon].join('\n'), false, date)
    expect(tags.warnings).toEqual([
      `Line 7 is read as the question "What is 3 - 2?: 1" with the answer "easy", ${split('easy')} [easy] Question: Answer, or [easy] Question | Answer.`,
      `Line 8 is read as the question "Capital of France: Paris" with the answer "Hard", ${split('hard', 'a row with columns')} [hard] Question: Answer, or [hard] Question | Answer.`,
    ])
    // In a term-first lesson the same row is read the other way round.
    const term = parseLesson([...six(true), 'Paris: The capital of France | easy'].join('\n'), true, date)
    expect(term.warnings).toEqual([`Line 7 is read as the question "easy" with the answer "Paris: The capital of France", ${split('easy')} [easy] Term: Definition, or [easy] Term | Definition.`])
    // Rating such a row leaves the message as it is: the word is still the answer.
    const text = [...six(false), ...colon].join('\n')
    for (const target of targets) expect(parseLesson(setDifficulty(text, 7, target), false, date).warnings).toEqual(tags.warnings)
  })

  it.each([
    ['Difficulty | Question | Answer', ' | What comes after zero?: one | easy', 'easy | Question | Answer', 'easy | What comes after zero? | one', false],
    ['Question | Difficulty | Answer', 'What comes after zero?: one | | easy', 'Question | easy | Answer', 'What comes after zero? | easy | one', false],
    ['Question | Answer | Difficulty', 'What comes after zero?: one | easy', 'Question | Answer | easy', 'What comes after zero? | one | easy', false],
    ['Question | Answer | Also accepted | Difficulty', 'What comes after zero?: one | easy', 'Question | Answer | | easy', 'What comes after zero? | one | | easy', false],
    ['Level\tTerm\tDefinition', '\tone: What comes after zero?\tEasy', 'easy | Term | Definition', 'easy | one | What comes after zero?', true],
    ['Term | Level | Definition', 'one: What comes after zero? | | Easy', 'Term | easy | Definition', 'one | easy | What comes after zero?', true],
  ] as const)('advises a colon row under %j with the rating where that Difficulty column stands', (header, row, advised, rewritten, reverse) => {
    // The six rows above it are rated in the column, with an empty cell where the header has one more name.
    const at = header.split(/[\t|]/).findIndex((name) => /^(?:difficulty|level)$/i.test(name.trim()))
    const body = six(reverse).map((cells) => {
      const filled = cells.split(' | ')
      while (filled.length < at) filled.push('')
      filled.splice(at, 0, 'medium')
      return filled.join(' | ')
    })
    const [first, second] = reverse ? ['Term', 'Definition'] : ['Question', 'Answer']
    const read = parseLesson([header, ...body, row].join('\n'), reverse, date)
    expect(read.errors).toEqual([])
    expect(read.warnings).toEqual([expect.stringContaining(`If easy was meant as the row's rating, write ${advised}, or [easy] ${first}: ${second}.`)])
    expect(read.details.at(-1)!.difficulty).toBeNull()
    // Each row the message advises is read as it was meant: one question, its answer, rated easy.
    for (const fixed of [rewritten, reverse ? '[easy] one: What comes after zero?' : '[easy] What comes after zero?: one']) {
      const meant = parseLesson([header, ...body, fixed].join('\n'), reverse, date)
      expect({ errors: meant.errors, warnings: meant.warnings }).toEqual({ errors: [], warnings: [] })
      expect(meant.questions.at(-1)).toMatchObject({ prompt: 'What comes after zero?', answers: [{ displayName: 'one' }] })
      expect(meant.questions.at(-1)!.answers).toHaveLength(1)
      expect(meant.details.at(-1)!.difficulty).toBe('easy')
    }
  })

  it.each([
    'Which is it: a noun or a verb? | noun',
    'Soft or hard: which is granite? | hard | very hard',
    'Which word means not easy:hard or soft? | hard',
    'Rate this: easy',
  ])('reads %j without advice: a colon in a question is no colon row', (row) => {
    const { errors, warnings } = parseLesson([...six(false), row].join('\n'), false, date)
    expect({ errors, warnings }).toEqual({ errors: [], warnings: [] })
  })

  it.each([
    ['[hard]:', ':'],
    ['[easy], ', ','],
    ['[medium]; ', ';'],
    ['[easy]) ', ')'],
    ['[ Hard ]] ', ']'],
    ['[hard] :', ':'],
  ])('warns that the mark of the label %j shows without a space after it', (label, mark) => {
    const text = [...six(false), `${label}${Q} | square`].join('\n')
    const { questions, details, errors, warnings } = parseLesson(text, false, date)
    expect(errors).toEqual([])
    expect(warnings).toEqual([`Line 7 has "${mark}" between its rating and the question, so students would see the question start with it. If it is not part of the question, take it out.`])
    expect(details.at(-1)!.difficulty).not.toBeNull()
    expect(questions.at(-1)!.prompt.startsWith(mark)).toBe(true)
    for (const target of DIFFICULTIES) expect(parseLesson(setDifficulty(text, 7, target), false, date).warnings).toEqual(warnings)
  })

  it.each(['[hard] -5 + 3 is what? | negative two', '[hard] .5 as a fraction is what? | one half', '[hard]-5 + 4 is what? | negative one', '[easy].5 plus .5 is what? | one', '[medium] –3 is which kind of number? | negative'])(
    'reads %j without advice: a dash or a full stop needs a space after it to be a label mark',
    (row) => {
      const { details, errors, warnings } = parseLesson([...six(false), row].join('\n'), false, date)
      expect({ errors, warnings }).toEqual({ errors: [], warnings: [] })
      expect(details.at(-1)!.difficulty).not.toBeNull()
    },
  )

  it.each(['[meduim]', '[ Hrad ]', '[difficult]', '(hard)', '{ Medium }', '<easy>'])('warns that %s in front of a definition is not a rating, in a term-first lesson', (start) => {
    const { questions, details, errors, warnings } = parseLesson([...six(true), `square | ${start} ${Q}`].join('\n'), true, date)
    expect(errors).toEqual([])
    const shown = start.replace(/^\[\s*(\w+)\s*\]$/, '[$1]')
    expect(warnings).toEqual([`Line 7 has a definition that starts with ${shown}, which students would see as part of the question. ${USE}`])
    // Nothing was taken out: this is what students would read.
    expect(details.at(-1)!.difficulty).toBeNull()
    expect(questions.at(-1)!.prompt).toBe(`${start} ${Q}`)
    // In a question-first lesson the same cell is an answer, read as before.
    expect(parseLesson([...six(false), `square | ${start} ${Q}`].join('\n'), false, date).warnings).toEqual([])
  })

  it('says one thing about a definition: a tag spelled right is a tag inside the question, and a look-alike alone is a cell of its own', () => {
    const right = parseLesson([...six(true), `square | [hard] ${Q}`].join('\n'), true, date)
    expect(right.warnings).toEqual([`Line 7 has [hard] inside the question, where students would see it. ${AT}`])
    const alone = parseLesson([...six(true), `square | [meduim] | ${Q}`].join('\n'), true, date)
    expect(alone.warnings).toEqual([`Line 7 has [meduim] in a cell of its own, where it is read as the question. ${USE}`])
    for (const start of ['[Gas]', '[1]', '(a)', '(hardly)']) {
      expect(parseLesson([...six(true), `square | ${start} ${Q}`].join('\n'), true, date).warnings).toEqual([])
    }
  })

  const TAKE_OUT = 'A row without a tag is unrated, so take it out.'

  it.each([
    ['[unrated]', '[unrated]'],
    ['[Unrated]', '[Unrated]'],
    ['[ UNRATED ]', '[UNRATED]'],
    ['[not rated]', '[not rated]'],
    ['[Not  Rated]', '[Not Rated]'],
    ['[ not rated ]', '[not rated]'],
  ])('warns that %s is not a rating and says to take it out, in the three places a misspelled tag is reported', (typed, shown) => {
    const start = parseLesson([...six(false), `${typed} ${Q} | square`].join('\n'), false, date)
    expect(start.warnings).toEqual([`Line 7 starts with ${shown}, which students would see as part of the question. ${TAKE_OUT}`])
    // Nothing was taken out, and the row is unrated: this is what students would read.
    expect(start.questions.at(-1)!.prompt).toBe(`${typed} ${Q}`)
    expect(start.details.at(-1)!.difficulty).toBeNull()
    const term = parseLesson([...six(true), `${typed} square | ${Q}`].join('\n'), true, date)
    expect(term.warnings).toEqual([`Line 7 starts with ${shown}, which would be part of the answer students must type. ${TAKE_OUT}`])
    const definition = parseLesson([...six(true), `square | ${typed} ${Q}`].join('\n'), true, date)
    expect(definition.warnings).toEqual([`Line 7 has a definition that starts with ${shown}, which students would see as part of the question. ${TAKE_OUT}`])
    const alone = parseLesson([...six(false), `${Q} | square | ${typed}`].join('\n'), false, date)
    expect(alone.warnings).toEqual([`Line 7 has ${shown} in a cell of its own, where it is read as an accepted answer. ${TAKE_OUT}`])
    expect(alone.questions.at(-1)!.answers.map((a) => a.displayName)).toEqual(['square', typed])
    const asked = parseLesson([...six(true), `square | ${typed} | ${Q}`].join('\n'), true, date)
    expect(asked.warnings).toEqual([`Line 7 has ${shown} in a cell of its own, where it is read as the question. ${TAKE_OUT}`])
    // Never an error: the lesson can still be made into a game.
    for (const { errors, questions } of [start, term, definition, alone, asked]) expect({ errors, count: questions.length }).toEqual({ errors: [], count: 7 })
  })

  it('keeps the warning about [unrated] whatever the row is rated', () => {
    const text = [...six(false), `[unrated] ${Q} | square`, 'Which shape has three sides? | triangle | [not rated]'].join('\n')
    const before = parseLesson(text, false, date)
    expect(before.errors).toEqual([])
    expect(before.warnings).toEqual([
      `Line 7 starts with [unrated], which students would see as part of the question. ${TAKE_OUT}`,
      `Line 8 has [not rated] in a cell of its own, where it is read as an accepted answer. ${TAKE_OUT}`,
    ])
    for (const line of [7, 8]) {
      for (const target of targets) {
        const after = parseLesson(setDifficulty(text, line, target), false, date)
        expect({ errors: after.errors, warnings: after.warnings }).toEqual({ errors: [], warnings: before.warnings })
        expect(after.questions).toEqual(before.questions)
        expect(after.details[line - 1]!.difficulty).toBe(target)
      }
    }
  })

  it.each(['[unrate]', '[notrated]', '[un rated]', '[not-rated]', '[not rated yet]', '(unrated)', '[unrated', 'unrated', 'Unrated:'])(
    'reads %s as part of the question without advice: only [unrated] and [not rated] are what a teacher types for no rating',
    (start) => {
      const { questions, warnings, errors } = parseLesson(lesson + `\n${start} ${Q} | square`, false, date)
      expect({ errors, warnings }).toEqual({ errors: [], warnings: [] })
      expect(questions.at(-1)!.prompt).toBe(`${start} ${Q}`)
    },
  )

  it('says nothing about [unrated] inside a question or with more text in an answer cell', () => {
    for (const row of [`${Q.slice(0, -1)} [unrated]? | square`, `${Q} | square | [unrated] shape`, `${Q} | square | ![unrated]`]) {
      const { errors, warnings } = parseLesson([...six(false), row].join('\n'), false, date)
      expect({ errors, warnings }).toEqual({ errors: [], warnings: [] })
    }
  })

  it.each(['Gas', 'Day', 'Mass', 'Part', 'word', 'Media', 'Median', 'Easily', 'Mode'])(
    'reads [%s] as part of the question without advice: two slips or more from a level is another word',
    (word) => {
      for (const row of [`[${word}] ${Q} | square`, `${Q} | square | [${word}]`]) {
        const { errors, warnings } = parseLesson(lesson + '\n' + row, false, date)
        expect({ errors, warnings }).toEqual({ errors: [], warnings: [] })
      }
    },
  )

  it.each([
    [`${Q} | square # ask this one aloud first`, '# ask this one aloud first'],
    [`${Q} | square | # accept diamond as well?`, '# accept diamond as well?'],
    [`${Q}\tsquare\t#  two spaces`, '#  two spaces'],
    [`${Q}: square # in a colon row`, '# in a colon row'],
    [`${Q} | square | # a no-break space`, '# a no-break space'],
  ])('warns that %j keeps a note in an answer', (row, said) => {
    const { questions, errors, warnings } = parseLesson([...six(false), row].join('\n'), false, date)
    expect(errors).toEqual([])
    expect(warnings).toEqual([`Line 7 has "${said}" in an answer, so it is part of what students must type. A note goes on a # line of its own above the row.`])
    // The harm: the note is in the student game, as an answer or as part of one.
    expect(questions.at(-1)!.answers.some((a) => a.displayName.endsWith(said))).toBe(true)
  })

  it('says it once for a row, shortens a long note, and reads the term of a term-first row the same way', () => {
    const long = 'x'.repeat(80)
    const { warnings } = parseLesson([...six(false), `${Q} | square # one | # two ${long}`].join('\n'), false, date)
    expect(warnings).toEqual(['Line 7 has "# one" in an answer, so it is part of what students must type. A note goes on a # line of its own above the row.'])
    const cut = parseLesson([...six(false), `${Q} | square | # ${long}`].join('\n'), false, date)
    expect(cut.warnings).toEqual([`Line 7 has "# ${'x'.repeat(58)}…" in an answer, so it is part of what students must type. A note goes on a # line of its own above the row.`])
    const term = parseLesson([...six(true), `square # ask aloud | ${Q}`].join('\n'), true, date)
    expect(term.warnings).toEqual(['Line 7 has "# ask aloud" in an answer, so it is part of what students must type. A note goes on a # line of its own above the row.'])
  })

  it.each(['C# minor', 'Track #1', 'F# | G#', '#1', 'C #', 'No.#7 bus', 'firm | !soft #2', 'firm | !C# minor'])('reads the answer %j without advice: its # is part of the answer', (answer) => {
    const { errors, warnings } = parseLesson([...six(false), `${Q} | ${answer}`].join('\n'), false, date)
    expect({ errors, warnings }).toEqual({ errors: [], warnings: [] })
  })

  it.each([
    ['Which particle has a positive charge? | proton | !photon # common slip', false],
    ['Which particle has a positive charge?\tproton\t!photon # common slip', false],
    ['proton | Which particle has a positive charge? | !photon # common slip', true],
  ])('warns that a note after the excluded answer in %j undoes the exclusion', (row, reverse) => {
    const { questions, errors, warnings } = parseLesson([...six(reverse), row].join('\n'), reverse, date)
    expect(errors).toEqual([])
    expect(warnings).toEqual(['Line 7 has "# common slip" in an excluded answer, so the answer in front of it is not excluded. A note goes on a # line of its own above the row.'])
    // The harm: the excluded text is the word and its note, so the near miss earns typo credit again.
    expect(questions.at(-1)!.typoExclusions).toEqual(['photon # common slip'])
    expect(matchSubmission(getAnswerIndex(questions.at(-1)!), 'photon')).toMatchObject({ kind: 'recognized' })
    // With the note on its own line above the row, the near miss is refused and nothing is said.
    const moved = parseLesson([...six(reverse), '# common slip', row.replace(' # common slip', '')].join('\n'), reverse, date)
    expect({ errors: moved.errors, warnings: moved.warnings }).toEqual({ errors: [], warnings: [] })
    expect(matchSubmission(getAnswerIndex(moved.questions.at(-1)!), 'photon').kind).toBe('unrecognized')
    expect(moved.details.at(-1)!.note).toBe('common slip')
  })

  it.each([
    [`${Q} # ask this one aloud | square`, false, '# ask this one aloud'],
    [`${Q} # ask this one aloud\tsquare`, false, '# ask this one aloud'],
    [`${Q} # ask Year 9: square`, false, '# ask Year 9'],
    [`square | ${Q} # ask this one aloud`, true, '# ask this one aloud'],
    ['square | A shape with four equal sides. # skip in set B', true, '# skip in set B'],
    [`[hard] ${Q}   #  two spaces | square`, false, '#  two spaces'],
  ])('warns that %j keeps a note behind the end of its question', (row, reverse, said) => {
    const text = [...six(reverse), row].join('\n')
    const { questions, errors, warnings } = parseLesson(text, reverse, date)
    expect(errors).toEqual([])
    expect(warnings).toEqual([`Line 7 has "${said}" in the question, so students would see it. A note goes on a # line of its own above the row.`])
    // The harm: the note is in the question students read.
    expect(questions.at(-1)!.prompt.endsWith(said)).toBe(true)
    // Rating the row neither brings nor removes the message.
    for (const target of targets) expect(parseLesson(setDifficulty(text, 7, target), reverse, date).warnings).toEqual(warnings)
  })

  it('says one thing about a row with a note in two places, and the answer comes first', () => {
    const both = parseLesson([...six(false), `${Q} # one | square # two`].join('\n'), false, date)
    expect(both.warnings).toEqual(['Line 7 has "# two" in an answer, so it is part of what students must type. A note goes on a # line of its own above the row.'])
    const excluded = parseLesson([...six(false), `${Q} # one | square | !circle # two`].join('\n'), false, date)
    expect(excluded.warnings).toEqual(['Line 7 has "# two" in an excluded answer, so the answer in front of it is not excluded. A note goes on a # line of its own above the row.'])
  })

  it.each([
    ['What is the sign # on a keypad called? | hash', false],
    ['Which key is marked # on a phone? | hash', false],
    ['What does # mean in front of a number? | number', false],
    ['Is C# the same note as D flat? | yes', false],
    ['In music, what does the sign # do to a note | raises it', false],
    ['What is 5 # 3 if # means add? | eight', false],
    ['hash | The sign # on a keypad', true],
    ['sharp | The sign # in front of a note. It raises the note.', true],
  ])('says nothing about the # in %j: a # inside the sentence is part of the question', (row, reverse) => {
    const { questions, errors, warnings } = parseLesson([...six(reverse), row].join('\n'), reverse, date)
    expect({ errors, warnings }).toEqual({ errors: [], warnings: [] })
    expect(questions.at(-1)!.prompt).toBe(row.split(' | ')[reverse ? 1 : 0])
  })

  it.each([
    ['Hard: ', 'Hard:'],
    ['easy - ', 'easy -'],
    ['MEDIUM. ', 'MEDIUM.'],
    ['Hard – ', 'Hard –'],
    ['Easy—  ', 'Easy—'],
  ])('warns that the word label %j at the start of a | row is not a rating', (start, shown) => {
    for (const reverse of [false, true]) {
      const row = reverse ? `${start}square | ${Q}` : `${start}${Q} | square`
      const text = [...six(reverse), row].join('\n')
      const { questions, details, errors, warnings } = parseLesson(text, reverse, date)
      expect(errors).toEqual([])
      const seen = reverse ? 'which would be part of the answer students must type' : 'which students would see as part of the question'
      expect(warnings).toEqual([`Line 7 starts with "${shown}", ${seen}. ${USE}`])
      // Nothing is rated and nothing was taken out.
      expect(details.at(-1)!.difficulty).toBeNull()
      expect(JSON.stringify(questions.at(-1))).toContain(shown)
      // A real rating does not hide that the word is still there.
      for (const target of DIFFICULTIES) expect(parseLesson(setDifficulty(text, 7, target), reverse, date).warnings).toEqual(warnings)
    }
    // The same words in a tab row.
    expect(parseLesson([...six(false), `${start}${Q}\tsquare`].join('\n'), false, date).warnings).toEqual([`Line 7 starts with "${shown}", which students would see as part of the question. ${USE}`])
  })

  it.each([
    ['Hard: ', 'Hard:'],
    ['easy - ', 'easy -'],
    ['MEDIUM. ', 'MEDIUM.'],
    ['Hard – ', 'Hard –'],
  ])('warns that the word label %j in front of a definition is not a rating, in a term-first lesson', (start, shown) => {
    const text = [...six(true), `square | ${start}${Q}`].join('\n')
    const { questions, details, errors, warnings } = parseLesson(text, true, date)
    expect(errors).toEqual([])
    expect(warnings).toEqual([`Line 7 has a definition that starts with "${shown}", which students would see as part of the question. ${USE}`])
    // Nothing is rated and nothing was taken out: this is what students would read.
    expect(details.at(-1)!.difficulty).toBeNull()
    expect(questions.at(-1)!.prompt).toBe(`${start}${Q}`)
    for (const target of DIFFICULTIES) expect(parseLesson(setDifficulty(text, 7, target), true, date).warnings).toEqual(warnings)
    // The same words in a tab row.
    expect(parseLesson([...six(true), `square\t${start}${Q}`].join('\n'), true, date).warnings).toEqual(warnings)
    // In a question-first lesson the same cell is an answer, and a colon row is a term and its definition: read as before.
    expect(parseLesson([...six(false), `square | ${start}${Q}`].join('\n'), false, date).warnings).toEqual([])
    expect(parseLesson([...six(true), `square: ${start}${Q}`].join('\n'), true, date).warnings).toEqual([])
  })

  it('says both when a term-first row carries a word label in front of its term and of its definition', () => {
    const { warnings } = parseLesson([...six(true), `Hard: square | Hard: ${Q}`].join('\n'), true, date)
    expect(warnings).toEqual([
      `Line 7 starts with "Hard:", which would be part of the answer students must type. ${USE}`,
      `Line 7 has a definition that starts with "Hard:", which students would see as part of the question. ${USE}`,
    ])
  })

  it.each([
    ['Hard: answer', 'Hard', 'answer'],
    ['Medium: the size between small and large', 'Medium', 'the size between small and large'],
    // A colon row whose question goes on after the mark: the label test must not reach it.
    ['Hard - going: answer one', 'Hard - going', 'answer one'],
    ['Easy. Which is it?: this one', 'Easy. Which is it?', 'this one'],
    ['[hard] Medium - rare or well done?: well done', 'Medium - rare or well done?', 'well done'],
    ['Hard water contains which ions? | calcium', 'Hard water contains which ions?', 'calcium'],
    ['Easy-going means what? | relaxed', 'Easy-going means what?', 'relaxed'],
    ['Hardly any rain falls where? | desert', 'Hardly any rain falls where?', 'desert'],
    ['Hard:no space | x', 'Hard:no space', 'x'],
    ['Harder: which of the two? | granite', 'Harder: which of the two?', 'granite'],
  ])('reads %j without advice: a colon row, and a question that only starts with the word', (row, prompt, answer) => {
    const { questions, errors, warnings } = parseLesson([...six(false), row].join('\n'), false, date)
    expect({ errors, warnings }).toEqual({ errors: [], warnings: [] })
    expect(questions.at(-1)).toMatchObject({ prompt, answers: [{ displayName: answer }] })
  })
})

describe('teacher notes', () => {
  const unit = [
    '# Title: Cells and their parts',
    '# Term first: no',
    '# Covered in week three.',
    'Which part of a cell holds its DNA? | nucleus',
    '',
    '# A blank line separates this comment from the next row.',
    '',
    'Which organelle releases energy from sugar? | mitochondrion | mitochondria',
    '#No space after the mark.',
    '  #  Indented, with spaces to keep.  ',
    '#',
    '## Only one mark is removed.',
    '[hard] What do plant cells use to capture light? | chloroplast | !chlorophyll',
    'Which part of a plant cell gives it a stiff shape? | cell wall',
    '# Title: never part of a note',
    '# term first: nor this',
    '# Students mix this up with the cell wall.',
    'What thin layer surrounds every cell? | cell membrane | membrane',
    'What jelly-like material fills a cell? | cytoplasm',
    'What stores water in a plant cell? | vacuole',
    'What makes proteins in a cell? | ribosome | ribosomes',
    '# A comment after the last row belongs to no question.',
  ]

  it('reads the comment lines directly above a row as its note', () => {
    for (const eol of ['\n', '\r\n']) {
      const { questions, details, errors, warnings } = parseLesson(unit.join(eol), false, date)
      expect({ errors, warnings }).toEqual({ errors: [], warnings: [] })
      expect(details.map((d) => [d.line, d.note])).toEqual([
        [4, 'Covered in week three.'],
        [8, ''],
        [13, 'No space after the mark.\n Indented, with spaces to keep.\n\n# Only one mark is removed.'],
        [14, ''],
        [18, 'Students mix this up with the cell wall.'],
        [19, ''],
        [20, ''],
        [21, ''],
      ])
      expect(details[2]!.difficulty).toBe('hard')
      const bare = unit.filter((line) => !line.trimStart().startsWith('#')).join('\n').replace('[hard] ', '')
      expect(JSON.stringify(questions)).toBe(JSON.stringify(parseLesson(bare, false, date).questions))
    }
  })

  it('drops bare # lines at either end of a note, so a note without text is no note', () => {
    const text = ['#', '#', rows[0], '#', '# Keep this one.', '#   ', rows[1], '# First.', '#', '# Second.', rows[2], '# ----', rows[3], ...rows.slice(4)].join('\n')
    const { details, errors, warnings } = parseLesson(text, false, date)
    expect({ errors, warnings }).toEqual({ errors: [], warnings: [] })
    expect(details.map((d) => d.note)).toEqual(['', 'Keep this one.', 'First.\n\nSecond.', '', '', '', ''])
  })

  it('reads a comment line that only draws a rule as spacing, like a bare #', () => {
    const text = [
      '# ----', rows[0],
      '# ====', '# Keep this one.', '# ***', rows[1],
      '# First.', '# ----', '# Second.', rows[2],
      '#---', '# ~~~~', '  #  · · ·  ', '# ———', '# – – –', '# •••', '# ....', '####', '# -=-=-=-', rows[3],
      '# 2', rows[4],
      '# ---- Unit 2 ----', rows[5],
      '# ----', '# é', '# ____', rows[6],
    ].join('\n')
    const { questions, details, errors, warnings } = parseLesson(text, false, date)
    expect({ errors, warnings }).toEqual({ errors: [], warnings: [] })
    // Dropped at either end of a note, a blank line inside one. A rule with words in it is a note.
    expect(details.map((d) => d.note)).toEqual(['', 'Keep this one.', 'First.\n\nSecond.', '', '2', '---- Unit 2 ----', 'é'])
    // A rule is still a comment line: it is no question, and it changes none.
    expect(JSON.stringify(questions)).toBe(JSON.stringify(parseLesson(lesson, false, date).questions))
  })

  it.each(['??', '!!', '?', '✓', '★★★', '👍', '→', '(!)', '+/-', '$$$', '½', '好'])('keeps the remark %j as a note: marks that are no rule say something about the question', (remark) => {
    const { details, errors, warnings } = parseLesson([`# ${remark}`, rows[0], '# ----', `#${remark}`, '# ====', ...rows.slice(1)].join('\n'), false, date)
    expect({ errors, warnings }).toEqual({ errors: [], warnings: [] })
    expect(details.map((d) => d.note)).toEqual([remark, remark, '', '', '', '', ''])
  })

  it('gives the comments above a header row to no question', () => {
    const { details } = parseLesson(['# About the whole lesson.', 'Question | Answer', ...rows].join('\n'), false, date)
    expect(details.map((d) => d.note)).toEqual(Array(7).fill(''))
  })

  it('keeps a note in place when its row is re-rated', () => {
    const text = unit.join('\n')
    for (const target of targets) {
      const { details } = parseLesson(setDifficulty(text, 18, target), false, date)
      expect(details[4]).toMatchObject({ line: 18, difficulty: target, note: 'Students mix this up with the cell wall.' })
      expect(details[2]).toMatchObject({ line: 13, difficulty: 'hard' })
    }
  })
})

// Where a rating can live: in tags only, or in the Difficulty column that a header row names.
interface Layout {
  header: string | null
  reverse?: boolean
  fill: (question: string, answer: string) => string
}
const layouts = {
  tags: { header: null, fill: (q, a) => `${q} | ${a}` },
  plainHeader: { header: 'Question | Answer', fill: (q, a) => `${q}\t${a}` },
  termFirst: { header: null, reverse: true, fill: (q, a) => `${a} | ${q}` },
  last: { header: 'Question | Answer | Difficulty', fill: (q, a) => `${q} | ${a} | medium` },
  first: { header: 'Difficulty | Question | Answer', fill: (q, a) => `easy | ${q} | ${a}` },
  middle: { header: 'Question | Level | Answer', fill: (q, a) => `${q} | hard | ${a}` },
  wideTabs: { header: 'Question\tAnswer\tAlso accepted\tDifficulty', fill: (q, a) => `${q}\t${a}\t\teasy` },
  widePipes: { header: 'Question | Answer | Also accepted | Difficulty', fill: (q, a) => `${q} | ${a} | | hard` },
  termLevel: { header: 'Term\tDefinition\tLevel', reverse: true, fill: (q, a) => `${a}\t${q}\tmedium` },
  levelTerm: { header: 'Level\tTerm\tDefinition', reverse: true, fill: (q, a) => `\t${a}\t${q}` },
} satisfies Record<string, Layout>

const NOTE = 'Draw one on the board first.'
type Shape = [name: string, layout: keyof typeof layouts, row: string, rated: Difficulty | null, eol?: string]
const shapes: Shape[] = [
  ['a | row', 'tags', `${Q} | square | regular quadrilateral`, null],
  ['a row with leading spaces', 'tags', `   ${Q} | square`, null],
  ['a colon row', 'tags', `${Q}: square`, null],
  ['a tab row', 'tags', `${Q}\tsquare\tregular quadrilateral`, null],
  ['a tab row with empty optional cells', 'tags', `${Q}\tsquare\t\tregular quadrilateral\t`, null],
  ['a row with a never-credited cell', 'tags', `${Q} | square | !squire`, null],
  ['a tag at the start', 'tags', `[easy] ${Q} | square`, 'easy'],
  ['a tag with capitals and spaces', 'tags', `[ Hard ] ${Q} | square`, 'hard'],
  ['a tag with no space after it', 'tags', `[medium]${Q} | square`, 'medium'],
  ['a tag after leading spaces', 'tags', `  [hard] ${Q} | square | !squire`, 'hard'],
  ['a tag on a colon row', 'tags', `[hard] ${Q}: square`, 'hard'],
  ['a tag cell at the end', 'tags', `${Q} | square | [easy]`, 'easy'],
  ['a tag cell in the middle', 'tags', `${Q} | [medium] | square | !squire`, 'medium'],
  ['a tag cell at the start of a tab row', 'tags', `[hard]\t${Q}\tsquare`, 'hard'],
  ['a tag cell after empty tab cells', 'tags', `${Q}\tsquare\t\t[easy]`, 'easy'],
  ['a CRLF lesson', 'tags', `${Q} | square`, null, '\r\n'],
  ['a CRLF lesson with a tag cell', 'tags', `${Q} | square | [hard]`, 'hard', '\r\n'],
  ['a lesson with bare carriage returns', 'tags', `[easy] ${Q} | square`, 'easy', '\r'],
  ['a row under a header without a column', 'plainHeader', `${Q} | square`, null],
  ['a term-first row', 'termFirst', `square | ${Q}`, null],
  ['a term-first row with a tag', 'termFirst', `[hard] square | ${Q} | regular quadrilateral`, 'hard'],
  ['a term-first tab row with a tag cell', 'termFirst', `square\t${Q}\t[easy]`, 'easy'],
  ['a short row under a last column', 'last', `${Q} | square`, null],
  ['a rated row under a last column', 'last', `${Q} | square | easy`, 'easy'],
  ['a bracketed, capitalised word in the column', 'last', `${Q} | square | [Hard]`, 'hard'],
  ['a blank cell in the column', 'last', `${Q} | square | `, null],
  ['a tag in a lesson with a column', 'last', `[medium] ${Q} | square`, 'medium'],
  ['a tag cell in a lesson with a column', 'last', `[easy] | ${Q} | square`, 'easy'],
  ['a colon row in a lesson with a column', 'last', `${Q}: square`, null],
  ['a tagged colon row in a lesson with a column', 'last', `[hard] ${Q}: square`, 'hard'],
  ['a CRLF lesson with a column', 'last', `${Q} | square | medium`, 'medium', '\r\n'],
  ['a rated row under a first column', 'first', `hard | ${Q} | square | regular quadrilateral`, 'hard'],
  ['a blank cell under a first column', 'first', ` | ${Q} | square`, null],
  ['an empty first cell and a never-credited cell', 'first', `| ${Q} | square | !squire`, null],
  ['a rated row under a middle column', 'middle', `${Q} | easy | square`, 'easy'],
  ['a blank cell under a middle column', 'middle', `${Q} |  | square | !squire`, null],
  ['a tab row with an empty optional cell before the column', 'wideTabs', `${Q}\tsquare\t\thard`, 'hard'],
  ['a tab row with an empty cell in the column', 'wideTabs', `${Q}\tsquare\tregular quadrilateral\t`, null],
  ['a tab row shorter than the column', 'wideTabs', `${Q}\tsquare`, null],
  ['a | row shorter than the column', 'widePipes', `${Q} | square`, null],
  ['a | row with an empty optional cell before the column', 'widePipes', `${Q} | square | | medium`, 'medium'],
  ['a term-first row under a Level column', 'termLevel', `square\t${Q}\teasy`, 'easy'],
  ['a short term-first row under a Level column', 'termLevel', `square\t${Q}`, null],
  ['a term-first row under a first Level column', 'levelTerm', `hard\tsquare\t${Q}`, 'hard'],
]

describe('setDifficulty', () => {
  it('covers at least twenty row shapes, and a Difficulty column in each position', () => {
    expect(shapes.length).toBeGreaterThanOrEqual(20)
    expect(new Set(shapes.map(([name]) => name)).size).toBe(shapes.length)
    expect(new Set(shapes.map(([, layout]) => layout))).toEqual(new Set(Object.keys(layouts)))
  })

  it.each(shapes)('re-rates %s and changes nothing else', (_name, layoutName, row, rated, eol = '\n') => {
    const layout: Layout = layouts[layoutName]
    const fill = others.map(([q, a]) => layout.fill(q, a))
    const lines = [...(layout.header ? [layout.header] : []), ...fill.slice(0, 2), '# ' + NOTE, row, ...fill.slice(2)]
    const line = lines.indexOf(row) + 1
    const text = lines.join(eol)
    const before = parseLesson(text, layout.reverse, date)
    expect({ errors: before.errors, warnings: before.warnings }).toEqual({ errors: [], warnings: [] })
    expect(before.questions).toHaveLength(7)
    const index = before.details.findIndex((d) => d.line === line)
    const question = before.questions[index]!
    expect(question.prompt).toBe(Q)
    expect(question.answers[0]!.displayName).toBe('square')
    expect(before.details[index]).toEqual({ id: question.id, line, difficulty: rated, note: NOTE })

    for (const target of targets) {
      const once = setDifficulty(text, line, target)
      const after = parseLesson(once, layout.reverse, date)
      // The same questions, byte for byte, and the same details but for this row's difficulty.
      expect(JSON.stringify(after.questions)).toBe(JSON.stringify(before.questions))
      expect(after.details).toEqual(before.details.map((d, i) => (i === index ? { ...d, difficulty: target } : d)))
      expect({ errors: after.errors, warnings: after.warnings }).toEqual({ errors: [], warnings: [] })
      // Twice is the same as once.
      expect(setDifficulty(once, line, target)).toBe(once)
      // The same lines and line endings, and every other line untouched.
      const now = once.split(eol)
      expect(now).toHaveLength(lines.length)
      expect(once.split(/\r\n?|\n/)).toEqual(now)
      expect(now.filter((_, i) => i !== line - 1)).toEqual(lines.filter((_, i) => i !== line - 1))
      // An unrated row needs no edit to stay unrated.
      if (target === null && rated === null) expect(once).toBe(text)
    }
  })

  const P = 'Name the longest side of a right triangle'
  const none = null
  const last = 'Question | Answer | Difficulty'
  const first = 'Difficulty | Question | Answer'
  const wide = 'Question\tAnswer\tAlso accepted\tDifficulty'
  it.each([
    // Without a Difficulty column: a tag at the start, or the row's own tag replaced in place.
    [none, `${P} | hypotenuse`, 'hard', `[hard] ${P} | hypotenuse`],
    [none, `   ${P}: hypotenuse`, 'easy', `   [easy] ${P}: hypotenuse`],
    [none, `[ Easy ] ${P} | hypotenuse`, 'medium', `[medium] ${P} | hypotenuse`],
    [none, `${P} | hypotenuse | [easy]`, 'hard', `${P} | hypotenuse | [hard]`],
    [none, `${P}\t[easy]\thypotenuse`, 'hard', `${P}\t[hard]\thypotenuse`],
    // Unrated: the tag goes, and a tag cell takes one separator with it.
    [none, `[easy] ${P} | hypotenuse`, null, `${P} | hypotenuse`],
    [none, `  [easy]${P}: hypotenuse`, null, `  ${P}: hypotenuse`],
    [none, `${P} | hypotenuse | [easy]`, null, `${P} | hypotenuse`],
    [none, `${P} | [easy] | hypotenuse`, null, `${P} | hypotenuse`],
    [none, `[easy] | ${P} | hypotenuse`, null, `${P} | hypotenuse`],
    [none, `[easy]\t${P}\thypotenuse`, null, `${P}\thypotenuse`],
    [none, `${P}\thypotenuse\t\t[easy]`, null, `${P}\thypotenuse\t`],
    [none, `${P} | hypotenuse`, null, `${P} | hypotenuse`],
    // With a Difficulty column: the bare word in that cell, and no tag.
    [last, `${P} | hypotenuse`, 'hard', `${P} | hypotenuse | hard`],
    [last, `${P} | hypotenuse | easy`, 'hard', `${P} | hypotenuse | hard`],
    [last, `${P} | hypotenuse | [ Easy ]`, 'medium', `${P} | hypotenuse | medium`],
    [last, `${P} | hypotenuse |`, 'easy', `${P} | hypotenuse | easy`],
    [last, `[easy] ${P} | hypotenuse`, 'hard', `${P} | hypotenuse | hard`],
    [last, `[easy] ${P} | hypotenuse`, null, `${P} | hypotenuse`],
    [last, `${P} | hypotenuse | easy`, null, `${P} | hypotenuse`],
    [last, `${P}: hypotenuse`, 'hard', `[hard] ${P}: hypotenuse`],
    [first, `easy | ${P} | hypotenuse`, 'hard', `hard | ${P} | hypotenuse`],
    [first, `| ${P} | hypotenuse`, 'hard', `hard | ${P} | hypotenuse`],
    [first, `easy | ${P} | hypotenuse`, null, `| ${P} | hypotenuse`],
    ['Question | Level | Answer', `${P} | easy | hypotenuse`, null, `${P} | | hypotenuse`],
    ['Question | Level | Answer', `${P} | | hypotenuse`, 'medium', `${P} | medium | hypotenuse`],
    // A shorter row gains empty cells up to the column.
    [wide, `${P}\thypotenuse`, 'medium', `${P}\thypotenuse\t\tmedium`],
    [wide.replaceAll('\t', ' | '), `${P} | hypotenuse`, 'medium', `${P} | hypotenuse | | medium`],
    [wide, `${P}\thypotenuse\t\teasy`, null, `${P}\thypotenuse`],
  ] as const)('under %j turns %j into %s: %j', (header, row, target, expected) => {
    const lines = [...(header ? [header] : []), 'How many sides does a triangle have? | three', row, '']
    const line = lines.indexOf(row) + 1
    const out = setDifficulty(lines.join('\n'), line, target).split('\n')
    expect(out[line - 1]).toBe(expected)
    expect(out.filter((_, i) => i !== line - 1)).toEqual(lines.filter((_, i) => i !== line - 1))
  })

  it('takes a new rating away again without a trace', () => {
    const cases: [header: string | null, row: string][] = [
      [last, `${P} | hypotenuse`],
      [first, `| ${P} | hypotenuse`],
      [wide, `${P}\thypotenuse`],
      [wide.replaceAll('\t', ' | '), `${P} | hypotenuse | !hippopotamus`],
    ]
    for (const [, layoutName, row, rated] of shapes) {
      const layout: Layout = layouts[layoutName]
      if (!rated && !/difficulty|level/i.test(layout.header ?? '')) cases.push([layout.header, row])
    }
    expect(cases.length).toBeGreaterThan(10)
    for (const [header, row] of cases) {
      const text = [...(header ? [header] : []), row].join('\n')
      const line = header ? 2 : 1
      for (const target of DIFFICULTIES) {
        const once = setDifficulty(text, line, target)
        expect(once).not.toBe(text)
        expect(setDifficulty(once, line, null)).toBe(text)
      }
    }
  })

  const HASH_ROW = (line: number) =>
    `Line ${line} starts with an empty cell and then #, so in this table it is read as a question, not as a note. If it is a note, move it to the first column so that the line starts with #.`

  it('says how it read a # line in the Question column of a table whose first column is Difficulty', () => {
    const table = ['Difficulty\tQuestion\tAnswer', ...others.map(([q, a]) => `easy\t${q}\t${a}`), `hard\t${Q}\tsquare`]
    // A note typed into the second column, with something in the third: it is read as a question.
    const noted = parseLesson([table[0], '\t# Ask this one aloud first\tok', ...table.slice(1)].join('\n'), false, date)
    expect(noted.errors).toEqual([])
    expect(noted.warnings).toEqual([HASH_ROW(2)])
    expect(noted.questions[0]).toMatchObject({ prompt: '# Ask this one aloud first', answers: [{ displayName: 'ok' }] })
    // With an empty third cell the row cannot be read. The same line explains the error.
    const empty = parseLesson([table[0], '\t# Ask this one aloud first\t', ...table.slice(1)].join('\n'), false, date)
    expect(empty.errors).toEqual(['Line 2, answer 1 is blank. Add an answer or remove the extra separator.'])
    expect(empty.warnings).toEqual([HASH_ROW(2)])
    expect(empty.questions).toHaveLength(7)
    // In the first column it is a note, and a rated row whose question starts with # needs no advice.
    const first = parseLesson([table[0], '# Ask this one aloud first\tok', ...table.slice(1), 'hard\t# of sides on a hexagon?\tsix'].join('\n'), false, date)
    expect({ errors: first.errors, warnings: first.warnings }).toEqual({ errors: [], warnings: [] })
    expect(first.details[0]).toMatchObject({ line: 3, note: 'Ask this one aloud first\tok' })
  })

  it('rates and clears a tab row whose question starts with # under a first Difficulty column', () => {
    const table = ['Difficulty\tQuestion\tAnswer', ...others.map(([q, a]) => `easy\t${q}\t${a}`)]
    const text = [...table, 'hard\t# of sides on a hexagon?\tsix'].join('\n')
    const before = parseLesson(text, false, date)
    expect({ errors: before.errors, warnings: before.warnings }).toEqual({ errors: [], warnings: [] })
    expect(before.questions.at(-1)!.prompt).toBe('# of sides on a hexagon?')
    expect(before.details.at(-1)).toMatchObject({ line: 8, difficulty: 'hard' })
    expect(setDifficulty(text, 8, 'easy')).toBe(text.replace('hard\t#', 'easy\t#'))
    // Unrated, the row starts with an empty cell, as a spreadsheet pastes it. It is still a row.
    const cleared = setDifficulty(text, 8, null)
    expect(cleared).toBe(text.replace('hard\t#', '\t#'))
    const after = parseLesson(cleared, false, date)
    // The row now looks like a note typed into the Question column, so the lesson says how it read it.
    expect({ errors: after.errors, warnings: after.warnings }).toEqual({ errors: [], warnings: [HASH_ROW(8)] })
    expect(JSON.stringify(after.questions)).toBe(JSON.stringify(before.questions))
    expect(after.details).toEqual(before.details.map((d, i) => (i === 6 ? { ...d, difficulty: null } : d)))
    expect(setDifficulty(cleared, 8, null)).toBe(cleared)
    expect(setDifficulty(cleared, 8, 'hard')).toBe(text)
    // With | after the question it is a row too.
    expect(parseLesson([...table, '\t# of sides on a hexagon? | six'].join('\n'), false, date).questions).toHaveLength(7)
  })

  it('still reads other # lines as comments, with or without a first Difficulty column', () => {
    const table = ['Difficulty\tQuestion\tAnswer', ...others.map(([q, a]) => `easy\t${q}\t${a}`)]
    // A # line with a single cell is a comment, and a note, even behind a tab.
    const noted = parseLesson([...table, '\t# only a comment', 'hard\tHow many sides does a hexagon have?\tsix'].join('\n'), false, date)
    expect(noted.errors).toEqual([])
    expect(noted.details.at(-1)).toMatchObject({ line: 9, difficulty: 'hard', note: 'only a comment' })
    // Without a first Difficulty column an empty first cell is no rating, so the line stays a comment.
    for (const header of ['Question\tAnswer', 'Question\tAnswer\tDifficulty']) {
      const text = [header, ...others.map(([q, a]) => `${q}\t${a}`), '\t# of sides on a hexagon?\tsix'].join('\n')
      expect(parseLesson(text, false, date).questions).toHaveLength(6)
      for (const target of targets) expect(setDifficulty(text, 8, target)).toBe(text)
    }
  })

  it('leaves blank lines, comments, the header row and lines outside the text alone', () => {
    const text = ['# Title: Shapes', '', 'Question | Answer | Difficulty', '  # a note', `${P} | hypotenuse`, ''].join('\r\n')
    for (const line of [1, 2, 3, 4, 6, 0, -1, 7, 99, 2.5, Number.NaN]) {
      for (const target of targets) expect(setDifficulty(text, line, target)).toBe(text)
    }
    expect(setDifficulty(text, 5, 'hard')).toBe(text.replace('hypotenuse', 'hypotenuse | hard'))
    for (const target of targets) expect(setDifficulty('', 1, target)).toBe('')
  })

  it('does not rate a row past the line limit, which would cost the lesson a question', () => {
    const end = ' long question? | yes'
    const row = ('Is this a ' + 'very '.repeat(2_000)).slice(0, 8_190 - end.length) + end
    expect(row).toHaveLength(8_190)
    const text = [...rows, row].join('\n')
    expect(parseLesson(text, false, date).questions).toHaveLength(8)
    expect(setDifficulty(text, 8, 'hard')).toBe(text)
    // A tag that is already there can change while the row still fits.
    const tagged = [...rows, '[easy] ' + row.slice(6)].join('\n')
    expect(tagged.split('\n')[7]).toHaveLength(8_191)
    expect(parseLesson(setDifficulty(tagged, 8, 'hard'), false, date).details.at(-1)).toMatchObject({ line: 8, difficulty: 'hard' })
    expect(setDifficulty(tagged, 8, 'medium')).toBe(tagged)
    expect(parseLesson(setDifficulty(tagged, 8, null), false, date).details.at(-1)).toMatchObject({ line: 8, difficulty: null })
  })
})

// A paste can carry characters that do not show: a soft hyphen, a zero-width space, a byte-order
// mark. The game grades each of them as a space, so an answer is read without them.
describe('characters that do not show, in an answer', () => {
  const six = others.map(([q, a]) => `${q} | ${a}`)
  const terms = others.map(([q, a]) => `${a} | ${q}`)
  const light = 'What is a particle of light called?'
  const nucleus = 'Positively charged particle in the nucleus?'
  const shell = { before: '<game>', after: '</game>' }
  const last = (row: string, reverse = false) => {
    const { questions, errors, warnings } = parseLesson([...(reverse ? terms : six), row].join('\n'), reverse, date)
    expect({ errors, warnings }).toEqual({ errors: [], warnings: [] })
    return questions.at(-1)!
  }

  it.each([
    ['a soft hyphen', '\u00AD'],
    ['a zero-width space', '\u200B'],
    ['a byte-order mark', '\uFEFF'],
    ['a left-to-right mark', '\u200E'],
    ['a word joiner', '\u2060'],
    ['a zero-width joiner', '\u200D'],
    ['a zero-width non-joiner', '\u200C'],
    ['a null character', '\u0000'],
    ['a delete character', '\u007F'],
    ['an Arabic letter mark', '\u061C'],
    ['a language tag', '\u{E0001}'],
    ['a tag letter', '\u{E0067}'],
  ])('reads an answer with %s in it as the word a student types', (_name, char) => {
    const typed = parseLesson([...six, `${light} | pho${char}ton`].join('\n'), false, date)
    const plain = parseLesson([...six, `${light} | photon`].join('\n'), false, date)
    expect({ errors: typed.errors, warnings: typed.warnings }).toEqual({ errors: [], warnings: [] })
    expect(typed.questions.at(-1)!.answers.map((a) => a.displayName)).toEqual(['photon'])
    expect(matchSubmission(getAnswerIndex(typed.questions.at(-1)!), 'photon')).toMatchObject({ kind: 'recognized', points: 100, displayName: 'photon' })
    // It is the lesson without the character: the same questions, the same ids, the same game file.
    expect(typed.questions).toEqual(plain.questions)
    expect(typed.details).toEqual(plain.details)
    expect(makeGame(shell, 'Light', typed.questions)).toBe(makeGame(shell, 'Light', plain.questions))
  })

  it.each([
    ['a line separator', 'New\u2028York'],
    ['a line and a paragraph separator between spaces', 'New \u2028 \u2029 York'],
    ['a vertical tab', 'New\u000BYork'],
    ['a form feed and a next-line character', 'New\u000C\u0085York'],
    ['two spaces and a line separator', 'New  \u2028York'],
    ['a line break at either end', '\u2028New York\u0085'],
  ])('reads %s inside an answer, with the plain spaces around it, as one space', (_name, typed) => {
    const question = last(`Which city has five boroughs? | ${typed}`)
    expect(question.answers.map((a) => a.displayName)).toEqual(['New York'])
    expect(matchSubmission(getAnswerIndex(question), 'new york')).toMatchObject({ kind: 'recognized', points: 100 })
  })

  it('leaves plain spaces and other space characters as they were typed: those grade as a space already', () => {
    for (const typed of ['New  York', 'New\u00A0York', 'New\u3000York']) {
      const question = last(`Which city has five boroughs? | ${typed}`)
      expect(question.answers.map((a) => a.displayName)).toEqual([typed])
      expect(matchSubmission(getAnswerIndex(question), 'new york')).toMatchObject({ kind: 'recognized', points: 100 })
    }
  })

  it('keeps a joiner between two characters outside ASCII and a tag character after one, and takes them out anywhere else', () => {
    const family = '\u{1F468}\u200D\u{1F469}\u200D\u{1F467}'
    const flag = '\u{1F3F4}\u{E0067}\u{E0062}\u{E0065}\u{E006E}\u{E0067}\u{E007F}'
    const cases: [typed: string, read: string][] = [
      [`family ${family}`, `family ${family}`],
      [`England ${flag}`, `England ${flag}`],
      ['na\u00EF\u200C\u00EFve', 'na\u00EF\u200C\u00EFve'],
      ['shelf\u200Clife', 'shelflife'],
      ['caf\u00E9\u200D au lait', 'caf\u00E9 au lait'],
      ['\u200D\u00E9t\u00E9', '\u00E9t\u00E9'],
      ['zero\u200D\u200D', 'zero'],
      ['a\u{E0067}\u{E0062}c', 'ac'],
      [`${family}\u200D\u200C x`, `${family} x`],
      // What a joiner leaned on is judged as the answer is left, so nothing dangles at its end.
      ['\u00E9t\u00E9\u200D\u00A0', '\u00E9t\u00E9'],
      ['\u00A0\u200D\u00E9t\u00E9', '\u00E9t\u00E9'],
      ['\u200D\u00A0\u00E9t\u00E9', '\u00E9t\u00E9'],
    ]
    for (const [typed, read] of cases) expect(last(`Which answer is kept? | ${typed}`).answers.map((a) => a.displayName)).toEqual([read])
    // The word behind a ! is read on its own: a joiner cannot lean on the space after the !.
    expect(last('Which season comes after spring? | summer | !\u00A0\u200D\u00E9t\u00E9').typoExclusions).toEqual(['\u00E9t\u00E9'])
  })

  it('reads a word that never earns credit without them too, so that it blocks its plain spelling', () => {
    const guarded = last(`${nucleus} | proton | !pho\u00ADton`)
    expect(guarded.typoExclusions).toEqual(['photon'])
    expect(matchSubmission(getAnswerIndex(guarded), 'photon').kind).toBe('unrecognized')
    expect(matchSubmission(getAnswerIndex(guarded), 'proton')).toMatchObject({ kind: 'recognized', points: 100 })
    // In front of the ! or right behind it, such a character is no part of the word either.
    for (const cell of ['\u200B!photon', '!\uFEFFphoton', '!\u2028photon', '! pho\u200Bton\u200E', '!\u00A0\u200Dphoton']) {
      expect(last(`${nucleus} | proton | ${cell}`)).toEqual(guarded)
    }
  })

  it('counts two answers that differ only by such characters as one, and finds an answer that is also excluded', () => {
    const twice = parseLesson([...six, `${light} | photon | pho\u00ADton | pho\u200Bton`].join('\n'), false, date)
    expect(twice.errors).toEqual([])
    expect(twice.warnings).toEqual(['Line 7 repeats an answer. Only the first spelling of each answer was kept.'])
    expect(twice.questions.at(-1)).toMatchObject({ expectedAnswerCount: 1, answers: [{ displayName: 'photon' }] })
    const both = parseLesson([...six, `${light} | photon | !pho\u200Bton`].join('\n'), false, date)
    expect(both.errors[0]).toBe('Line 7 both accepts and excludes “photon”. Remove one of the two cells.')
  })

  it('reads a cell that holds nothing else as an empty cell', () => {
    const blank = parseLesson([...six, `${light} | photon | \u200B\uFEFF`].join('\n'), false, date)
    expect(blank.errors[0]).toBe('Line 7, answer 2 is blank. Add an answer or remove the extra separator.')
    const never = parseLesson([...six, `${light} | photon | !\u200B`].join('\n'), false, date)
    expect(never.errors[0]).toBe('Line 7, excluded answer 2 is blank. Add an answer or remove the extra separator.')
    // In a spreadsheet paste an empty optional cell is skipped, and so is this one.
    const padded = last(`${light}\tphoton\t\u200B\t\u00AD\tquantum of light`)
    expect(padded.answers.map((a) => a.displayName)).toEqual(['photon', 'quantum of light'])
  })

  it('checks the length and the letters of the answer as it is read', () => {
    const long = 'x\u00AD'.repeat(120)
    expect(long).toHaveLength(240)
    expect(last(`${light} | ${long}`).answers[0]!.displayName).toBe('x'.repeat(120))
    expect(parseLesson([...six, `${light} | ${long}x`].join('\n'), false, date).errors[0]).toBe('Line 7, answer 1 is too long. Shorten it to 120 characters or fewer.')
    expect(parseLesson([...six, `${light} | \u00AD?\u200B`].join('\n'), false, date).errors[0]).toBe('Line 7, answer 1 needs at least one Latin letter or digit. Symbols alone cannot be graded.')
  })

  it('reads the term of a term-first lesson without them, and leaves the definition as it was typed', () => {
    expect(last('pho\u00ADton | A par\u00ADticle of light', true)).toMatchObject({ prompt: 'A par\u00ADticle of light', answers: [{ displayName: 'photon' }] })
    expect(last('pho\u200Bton: A par\u200Bticle of light', true)).toMatchObject({ prompt: 'A par\u200Bticle of light', answers: [{ displayName: 'photon' }] })
    expect(last('[hard] \uFEFFpho\u200Bton\tA particle of light\t!pro\u00ADton', true)).toMatchObject({ answers: [{ displayName: 'photon' }], typoExclusions: ['proton'] })
  })

  it('leaves the question, the note and the lesson text as they were typed', () => {
    const row = 'What is a par\u00ADticle of light called? | pho\u00ADton | !pro\u200Bton\u2028'
    const text = [...six, '# Say it a\u00ADloud.', row].join('\r\n')
    const { questions, details, errors, warnings } = parseLesson(text, false, date)
    expect({ errors, warnings }).toEqual({ errors: [], warnings: [] })
    expect(questions.at(-1)).toMatchObject({ prompt: 'What is a par\u00ADticle of light called?', answers: [{ displayName: 'photon' }], typoExclusions: ['proton'] })
    expect(details.at(-1)).toMatchObject({ line: 8, note: 'Say it a\u00ADloud.' })
    // Rating the row writes its tag and nothing else: every character that was pasted is still there.
    for (const target of targets) {
      const rated = setDifficulty(text, 8, target)
      expect(rated).toBe(target ? text.replace(row, `[${target}] ${row}`) : text)
      expect(setDifficulty(rated, 8, target)).toBe(rated)
      expect(setDifficulty(rated, 8, null)).toBe(text)
      const after = parseLesson(rated, false, date)
      expect(after.questions).toEqual(questions)
      expect(after.details.at(-1)).toEqual({ ...details.at(-1)!, difficulty: target })
    }
  })

  it('words every message about an answer by the answer as it is read', () => {
    const warned = (row: string, reverse = false) => parseLesson([...(reverse ? terms : six), row].join('\n'), reverse, date).warnings
    // A level word is still an answer that a rating may have been meant by.
    expect(warned(`${light} | photon | ha\u00ADrd`)).toEqual([`Line 7 accepts "hard" as an answer. If it was meant as the row's rating, take it out of the answers and start the row with [hard].`])
    expect(warned(`${light} | photon #\u200B ask aloud`)).toEqual(['Line 7 has "# ask aloud" in an answer, so it is part of what students must type. A note goes on a # line of its own above the row.'])
    expect(warned(`${light} | photon | [un\u00ADrated]`)).toEqual(['Line 7 has [unrated] in a cell of its own, where it is read as an accepted answer. A row without a tag is unrated, so take it out.'])
    // In a term-first lesson the term stands behind the rating.
    expect(warned('[hard]\u200B- photon | A particle of light', true)).toEqual(['Line 7 has "-" between its rating and the answer, so the answer would start with it. If it is not part of the answer, take it out.'])
    expect(warned('Hard:\u2028photon | A particle of light', true)).toEqual(['Line 7 starts with "Hard:", which would be part of the answer students must type. To rate the row, use [easy], [medium] or [hard].'])
  })

  it('counts a rating behind such a character where a column of ratings is looked for', () => {
    const unread = ['Question\tDifficulty\tAnswer 1', ...others.map(([q, a]) => `${q}\tea\u00ADsy\t${a}`), `${light}\thard\tphoton`].join('\n')
    expect(parseLesson(unread, false, date).errors[0]).toBe(
      'Line 1 names a column "Difficulty", but its other column names are not ones the kit knows, so this row is read as a question and the ratings below it as answers. Name the other columns Question and Answer, or Term and Definition.',
    )
    // A column without a name, in front of the answer: only its place tells that it is one.
    const column = [...others.map(([q, a]) => `${q} | me\u200Bdium | ${a}`), `${light} | easy | photon`].join('\n')
    expect(parseLesson(column, false, date).warnings).toEqual([
      'Lines 1, 2, 3 and 4 more accept "easy", "medium" or "hard" as an answer. If these were meant as ratings, add a header row that names their column Difficulty, or start each row with [easy], [medium] or [hard] instead.',
    ])
    // A column under another name, on a short row where the rating is the only answer.
    const named = ['Question | Rating | Answer', ...six, `${light} | ha\u00ADrd`].join('\n')
    expect(parseLesson(named, false, date).warnings.at(-1)).toBe(`Line 8 accepts "hard" as an answer. If it was meant as the row's rating, take it out of the answers and start the row with [hard].`)
  })

  it('still reads a tag and a column name from the text as it was typed', () => {
    // A tag with such a character inside it is no tag. Its cell is an answer that reads [hard],
    // and the messages say so and how to rate the row.
    const tag = parseLesson([...six, `${light} | photon | [ha\u00ADrd]`].join('\n'), false, date)
    expect(tag.details.at(-1)!.difficulty).toBeNull()
    expect(tag.questions.at(-1)!.answers.map((a) => a.displayName)).toEqual(['photon', '[hard]'])
    expect(tag.warnings).toEqual([
      'Line 7 has [hard] in a cell of its own, where it is read as an accepted answer. To rate the row, use [easy], [medium] or [hard].',
      'Line 7 has [hard] inside the answer "[hard]", which students would have to type. A rating goes at the start of the row or in a cell of its own.',
      `Line 7 accepts "[hard]" as an answer. If it was meant as the row's rating, take it out of the answers and start the row with [hard].`,
    ])
    // A column name with one inside it is no column name. Its row is a question.
    const header = parseLesson(['Question | Ans\u00ADwer', ...six, `${light} | photon`].join('\n'), false, date)
    expect(header.questions).toHaveLength(8)
    expect(header.questions[0]).toMatchObject({ prompt: 'Question', answers: [{ displayName: 'Answer' }] })
  })
})
