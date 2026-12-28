// Exercise the same file:// downloads that a teacher and students open offline.
import { strict as assert } from 'node:assert'
import { copyFileSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium, expect } from '@playwright/test'
import { readDraft } from '../classroom/export'
import { leakedPractice } from './kit-lib'
import { parseLesson } from '../classroom/lesson'

const kit = resolve(process.argv[2] ?? 'teacher-kit')
const example = readDraft(readFileSync(resolve(kit, 'example.txt'), 'utf8'), 'Sample lesson')
const lesson = parseLesson(example.text, example.reverse)
assert.deepEqual(lesson.errors, [])
const n = lesson.questions.length
const answerCount = lesson.questions.reduce((sum, q) => sum + q.answers.length, 0)
const url = (name: string) => pathToFileURL(resolve(kit, name)).href
const browser = await chromium.launch()
try {
  const context = await browser.newContext({ reducedMotion: 'reduce', offline: true, acceptDownloads: true })
  const faults: string[] = []
  context.on('request', request => { if (/^https?:/.test(request.url())) faults.push(request.url()) })
  context.on('page', page => page.on('pageerror', e => faults.push(e.message)))
  const editor = await context.newPage()
  await editor.goto(url('Offbeat Teacher Kit.html'))
  const button = (name: string) => editor.getByRole('button', { name, exact: true })
  const frame = editor.frameLocator('iframe')
  await expect(frame.getByTestId('start')).toBeVisible()
  await expect(editor.locator('#count')).toHaveText(n + ' questions · ' + answerCount + ' answers')
  await button('Teacher guide').click()
  await expect(editor.getByRole('dialog')).toContainText('Term first')
  await button('Close').click()
  // The two view buttons stay where they are when one is used, although the columns change
  // width. So a double-click is one click and no more: it must not reach Open lesson.
  let choosers = 0
  editor.on('filechooser', () => choosers++)
  const edges = () => editor.evaluate(() => ['play', 'answers'].map(id => Math.round(document.getElementById(id)!.getBoundingClientRect().left)))
  const inPreview = await edges()
  await button('Answer key').click()
  await expect(editor.locator('#key li')).toHaveCount(n)
  assert.deepEqual(await edges(), inPreview, 'the view buttons stay in place when the answer key opens')
  await button('Student preview').dblclick()
  await expect(button('Student preview')).toHaveAttribute('aria-pressed', 'true')
  assert.deepEqual(await edges(), inPreview, 'the view buttons stay in place when the preview comes back')
  await button('Answer key').dblclick()
  await expect(button('Answer key')).toHaveAttribute('aria-pressed', 'true')
  assert.equal(choosers, 0, 'a double-click on a view button opens no file dialog')
  await expect(editor.locator('#file')).toHaveJSProperty('multiple', false)
  await button('Student preview').click()
  await frame.getByTestId('start').click()
  await expect(frame.getByTestId('prompt')).toBeVisible()
  await expect(frame.getByTestId('notice')).toHaveCount(0)
  // Play in the preview: an answer that the example accepts is graded as right with its points,
  // sent with the Submit button in the first round and with the Enter key in the second, which
  // the Enter key on Next opens. The game takes an answer through the submit event of its form,
  // and a sandboxed frame fires that event only with allow-forms.
  for (const [round, send] of (['Submit', 'Enter'] as const).entries()) {
    await expect(frame.getByTestId('round-counter')).toHaveText('Round ' + (round + 1) + ' of 7')
    const asked = (await frame.getByTestId('prompt').textContent())!.trim()
    const question = lesson.questions.find(q => q.prompt === asked)
    assert(question, 'the preview asks a question of the example')
    const answer = question.answers[0]!.displayName
    await frame.getByTestId('answer-input').fill(answer)
    if (send === 'Submit') await frame.getByTestId('submit').click()
    else await frame.getByTestId('answer-input').press('Enter')
    await expect(frame.getByTestId('result-outcome'), `the preview grades an answer sent with ${send}`).toHaveText(answer)
    await expect(frame.getByTestId('result-points')).toHaveText('+100 pts')
    if (send === 'Enter') break
    await editor.waitForTimeout(350) // the Next double-activation guard
    await frame.getByTestId('next').press('Enter')
  }
  await button('Restart preview').click()
  await expect(frame.getByTestId('start')).toBeVisible()
  await button('Clear').click()
  await expect(button('Download game')).toBeDisabled()

  const title = 'Review </script> & $&'
  const pairs = [
    ['triangle', 'Three sides'], ['square', 'Four equal sides and four right angles'],
    ['pentagon', 'Five sides'], ['hexagon', 'Six sides'], ['octagon', 'Eight sides'],
    ['vertex', 'Corner of a polygon'], ['perimeter', 'Distance around <b>a shape</b> </script>'],
  ]
  // A never-credit cell: vortex is one letter from vertex, so the typo rule would credit it.
  const rows = pairs.map(pair => pair.join('\t') + (pair[0] === 'vertex' ? '\t!vortex' : '')).join('\n')
  const titleBox = editor.locator('#title')
  const textBox = editor.locator('#lesson')
  await titleBox.fill(title)
  await textBox.fill(rows + '\nIncomplete')
  await editor.getByLabel('Term first').check()
  await expect(editor.locator('#feedback')).toContainText('Line 8')
  await expect(button('Download game')).toBeDisabled()
  await textBox.fill(rows)
  await expect(button('Download game')).toBeEnabled()
  await button('Answer key').click()
  await expect(editor.locator('#key')).toContainText('Distance around <b>a shape</b>')
  await expect(editor.locator('#key li', { hasText: 'Corner of a polygon' })).toContainText('Never credited: vortex')
  await expect(editor.locator('#key b')).toHaveCount(0)

  async function getDownload(name: string) {
    const pending = editor.waitForEvent('download', { timeout: 5000 })
    await button(name).click()
    return await (await pending).path()
  }
  const saved = await getDownload('Save lesson')
  await button('Clear').click()
  await editor.locator('#file').setInputFiles(saved)
  await expect(titleBox).toHaveValue(title)
  await expect(textBox).toHaveValue(rows)
  await expect(editor.getByLabel('Term first')).toBeChecked()

  // Audit: rate a row from the answer key, filter by rating, jump to a row, and reopen the lesson.
  // The game downloaded before any rating is what students must still get afterwards.
  const unrated = readFileSync(await getDownload('Download game'), 'utf8')
  await button('Answer key').click()
  const summary = editor.locator('#summary')
  const filter = (name: string) => editor.locator('#filters').getByRole('button', { name, exact: true })
  const rating = editor.getByLabel('Difficulty of question 6')
  const shown = editor.locator('#key li:visible')
  await expect(summary).toHaveText('7 questions · 0 easy · 0 medium · 0 hard · 7 unrated')
  await expect(editor.locator('#filters')).toBeHidden()
  await expect(rating).toHaveValue('')
  await rating.selectOption('hard')
  const vertex = '[hard] vertex\tCorner of a polygon\t!vortex'
  await expect(textBox).toHaveValue(rows.replace('vertex\tCorner of a polygon\t!vortex', vertex))
  await expect(rating).toHaveValue('hard')
  await expect(rating).toBeFocused()
  await expect(summary).toHaveText('7 questions · 0 easy · 0 medium · 1 hard · 6 unrated')
  await expect(filter('All 7')).toHaveAttribute('aria-pressed', 'true')
  await filter('Hard 1').click()
  await expect(filter('Hard 1')).toHaveAttribute('aria-pressed', 'true')
  await expect(filter('All 7')).toHaveAttribute('aria-pressed', 'false')
  await expect(shown).toHaveCount(1)
  await expect(shown).toContainText('Corner of a polygon')
  await expect(editor.locator('#key li')).toHaveCount(7) // a filter hides rows, it never removes them
  // A row re-rated out of the filter stays, with the focus, until a filter is chosen again. So a
  // rating can go on from Easy to Medium in the same list, as the arrow keys do one step at a time.
  await rating.selectOption('easy')
  await expect(shown).toHaveCount(1)
  await expect(rating).toBeFocused()
  await expect(shown.locator('.moved')).toHaveText('Now easy. It stays in this list until you choose a filter again.')
  await expect(editor.locator('#notice')).toContainText('Question 6 is now easy')
  await rating.selectOption('medium')
  await expect(rating).toBeFocused()
  await expect(shown.locator('.moved')).toContainText('Now medium.')
  await filter('Hard 0').click()
  await expect(shown).toHaveCount(0)
  await expect(editor.locator('#none')).toContainText('No hard questions here.')
  await expect(editor.locator('#notice')).not.toContainText('Question 6')
  await filter('All 7').click()
  await expect(shown).toHaveCount(7)
  await expect(editor.locator('#key .moved')).toHaveCount(0)
  await rating.selectOption('hard')
  // A rating goes into the lesson box the way typing does, so undo there takes it back.
  await textBox.focus()
  await editor.keyboard.press('ControlOrMeta+z')
  await expect(textBox).toHaveValue(rows.replace('vertex\tCorner', '[medium] vertex\tCorner'))
  await expect(rating).toHaveValue('medium')
  await rating.selectOption('hard')
  // A note is the comment above a row. Like everything pasted, it is shown as text.
  const note = 'Ask for the <i>plural</i> too'
  const audited = rows.replace('vertex\tCorner', '# ' + note + '\n[hard] vertex\tCorner')
  await textBox.fill(audited)
  const noted = editor.locator('#key li', { hasText: 'Corner of a polygon' })
  await expect(noted.locator('.note')).toHaveText('Note: ' + note)
  await expect(editor.locator('#key i')).toHaveCount(0)
  await expect(rating).toHaveValue('hard')
  // Edit row, on a phone too, where the lesson box is above the answer key and out of sight.
  // "Back to question 6" by the lesson box then returns to that question in the answer key.
  const editRow = editor.getByRole('button', { name: 'Edit row for question 6', exact: true })
  const backToRow = button('Back to question 6')
  await expect(editor.locator('#back')).toBeHidden()
  for (const size of [{ width: 390, height: 844 }, { width: 1280, height: 720 }]) {
    await editor.setViewportSize(size)
    // The Difficulty list and Edit row follow the answers and the words never credited, and the
    // note comes last: under them on a phone, and in a wide window with the list beside the answers.
    const at = await noted.evaluate((item) => {
      const edges = ['.accepted', '.never', '.note', 'select', '.tools button'].map((part) => {
        const box = item.querySelector(part)!.getBoundingClientRect()
        return { top: box.top, bottom: box.bottom, left: box.left, right: box.right }
      })
      return { answers: edges[0]!, never: edges[1]!, note: edges[2]!, list: edges[3]!, edit: edges[4]! }
    })
    if (size.width === 390) {
      assert(Math.min(at.list.top, at.edit.top) >= at.never.bottom - 0.5 && at.never.top >= at.answers.bottom - 0.5, 'on a phone the Difficulty list and Edit row come after the answers and the words never credited')
      assert(Math.max(at.list.bottom, at.edit.bottom) <= at.note.top + 0.5, 'on a phone the Difficulty list and Edit row end above the note')
    } else {
      assert(at.list.left >= at.answers.right - 0.5 && at.list.top < at.answers.bottom && at.list.bottom > at.answers.top, 'in a wide window the Difficulty list is beside the answers')
      assert(at.note.top >= Math.max(at.list.bottom, at.edit.bottom, at.never.bottom) - 0.5, 'in a wide window the note comes last too')
    }
    await editRow.click()
    await expect(textBox).toBeFocused()
    await expect(textBox).toBeInViewport()
    assert.equal(await textBox.evaluate((box: HTMLTextAreaElement) => box.value.slice(box.selectionStart, box.selectionEnd)), vertex)
    await expect(backToRow).toBeInViewport()
    await backToRow.click()
    await expect(editRow).toBeFocused()
    await expect(editRow).toBeInViewport({ ratio: 1 })
    await expect(editor.locator('#back')).toBeHidden()
    // A click or a tap leaves no focus ring, so the question itself is marked, and no other.
    await expect(noted).toHaveClass('returned')
    await expect(editor.locator('#key li.returned')).toHaveCount(1)
  }
  // The mark goes when the list is drawn again, here after typing in the lesson box.
  await textBox.fill(audited)
  await expect(editor.locator('#key li')).toHaveCount(7)
  await expect(editor.locator('#key li.returned')).toHaveCount(0)
  // The page holds the parts of a question in the order they are seen, at every width. So a
  // screen reader reads them in that order too. The line a re-rated row gets is under its list.
  const parts = () => noted.evaluate(item => Array.from(item.firstElementChild!.children, part => part.className.split(' ')[0]))
  assert.deepEqual(await parts(), ['ask', 'accepted', 'never', 'tools', 'note'])
  await filter('Hard 1').click()
  await rating.selectOption('easy')
  await expect(shown.locator('.moved')).toHaveCount(1)
  assert.deepEqual(await parts(), ['ask', 'accepted', 'never', 'tools', 'moved', 'note'])
  await rating.selectOption('hard')
  await filter('All 7').click()
  await expect(editor.locator('#key .moved')).toHaveCount(0)
  await expect(textBox).toHaveValue(audited)
  const kept = await getDownload('Save lesson')
  await button('Clear').click()
  await expect(textBox).toHaveValue('')
  await editor.locator('#file').setInputFiles(kept)
  await expect(textBox).toHaveValue(audited)
  await button('Answer key').click()
  await expect(rating).toHaveValue('hard')
  await expect(noted.locator('.note')).toHaveText('Note: ' + note)
  await expect(noted).toContainText('Never credited: vortex')

  // A long lesson, where the answer key and the lesson box both scroll. A rating must leave the
  // list where it was, and Edit row must bring its row into view inside the box.
  const long = await context.newPage()
  await long.goto(url('Offbeat Teacher Kit.html'))
  const longBox = long.locator('#lesson')
  const many = Array.from({ length: 40 }, (_, i) => `After ${i + 100}? | ${i + 101}`)
  await longBox.fill(many.join('\n'))
  await long.getByRole('button', { name: 'Answer key', exact: true }).click()
  await expect(long.locator('#key li')).toHaveCount(40)
  // Nothing is rated yet. The filters already hold their place, so the first rating moves nothing.
  await expect(long.locator('#filters')).toBeHidden()
  await expect(long.locator('#filter-hint')).toBeVisible()
  const pick = long.getByLabel('Difficulty of question 35', { exact: true })
  const place = () => long.evaluate(() => ({
    list: document.getElementById('key')!.scrollTop,
    page: Math.round(scrollY),
    onScreen: Math.round(document.getElementById('rate-35')!.getBoundingClientRect().top),
  }))
  for (const [size, level] of [[{ width: 1280, height: 720 }, 'hard'], [{ width: 390, height: 844 }, 'easy']] as const) {
    const wide = size.width > 930
    await long.setViewportSize(size)
    await pick.scrollIntoViewIfNeeded()
    const before = await place()
    // On a wide page the list scrolls in its own box; on a narrow one it is part of the page.
    assert(wide ? before.list > 0 : before.list === 0 && before.page > 0, 'the answer key is scrolled down to question 35')
    await pick.selectOption(level)
    await expect(pick).toHaveValue(level)
    await expect(pick).toBeFocused()
    assert.deepEqual(await place(), before, 'a rating leaves the answer key where it was')
    await expect(long.locator('#filters')).toBeVisible()
    await long.getByRole('button', { name: 'Edit row for question 35', exact: true }).click()
    await expect(longBox).toBeFocused()
    // These rows are too short to wrap, so a row's place in the box is its line times the line height.
    const row = await longBox.evaluate((box: HTMLTextAreaElement) => {
      const style = getComputedStyle(box)
      const top = parseFloat(style.paddingTop) + (box.value.slice(0, box.selectionStart).split('\n').length - 1) * parseFloat(style.lineHeight)
      return {
        text: box.value.slice(box.selectionStart, box.selectionEnd),
        top,
        bottom: top + parseFloat(style.lineHeight),
        scrolled: box.scrollTop,
        height: box.clientHeight,
        onScreen: box.getBoundingClientRect().top + top - box.scrollTop,
        screen: innerHeight,
      }
    })
    assert.equal(row.text, `[${level}] After 134? | 135`)
    assert(row.scrolled > 0 && row.top >= row.scrolled && row.bottom <= row.scrolled + row.height, 'Edit row scrolls the lesson box to its row')
    // In the middle, with the rows around it. Chromium also centres a selection when a box takes
    // the focus, so this proves the result, not that the kit's own scrolling produced it.
    assert(row.top - row.scrolled > row.height * 0.2 && row.bottom - row.scrolled < row.height * 0.8, 'Edit row shows the row in the middle of the lesson box')
    assert(row.onScreen >= 0 && row.onScreen < row.screen - 24, 'Edit row brings the row onto the screen')
  }
  // A double-click on Edit row in a window where the answer key is under the editor: the page has
  // moved by the second click, which must do nothing. The row stays selected and nothing downloads.
  let saves = 0
  long.on('download', () => saves++)
  const selection = () => longBox.evaluate((box: HTMLTextAreaElement) => box.value.slice(box.selectionStart, box.selectionEnd))
  for (const size of [{ width: 930, height: 800 }, { width: 800, height: 900 }, { width: 1280, height: 720 }]) {
    await long.setViewportSize(size)
    for (const number of [3, 20, 38]) {
      await long.getByRole('button', { name: `Edit row for question ${number}`, exact: true }).dblclick()
      await expect(longBox).toBeFocused()
      assert.match(await selection(), new RegExp(`After ${number + 99}\\? \\| ${number + 100}$`), `a double-click on Edit row ${number} at ${size.width} px keeps its row selected`)
    }
  }
  assert.equal(saves, 0, 'a double-click on Edit row downloads nothing')
  // A reworded question has a new id. "Back to question" still finds it, by its line.
  await long.setViewportSize({ width: 390, height: 844 })
  await long.getByRole('button', { name: 'Edit row for question 20', exact: true }).click()
  await long.keyboard.type('What comes after 119, reworded? | 120')
  const backToTwenty = long.getByRole('button', { name: 'Back to question 20', exact: true })
  await backToTwenty.click()
  const twenty = long.getByRole('button', { name: 'Edit row for question 20', exact: true })
  await expect(twenty).toBeFocused()
  await expect(twenty).toBeInViewport({ ratio: 1 })
  await expect(long.locator('#key li').nth(19)).toContainText('What comes after 119, reworded?')
  await expect(long.locator('#key li')).toHaveCount(40)
  // A row that cannot be read is missing from the answer key. The key says so and leads to it.
  await longBox.fill([...many, 'No answer on this row'].join('\n'))
  await expect(long.locator('#key li')).toHaveCount(40)
  await expect(long.locator('#problem')).toHaveText('1 row could not be read and is not listed here. The messages under Lesson say why.')
  await long.getByRole('button', { name: 'Go to line 41', exact: true }).click()
  await expect(longBox).toBeFocused()
  assert.equal(await longBox.evaluate((box: HTMLTextAreaElement) => box.value.slice(box.selectionStart, box.selectionEnd)), 'No answer on this row')
  // A row of column names the kit does not know stops the lesson, but it is read as a question and
  // listed. So the key counts no missing row for it: it says what is wrong and leads to that line.
  const names = 'Question | Difficulty | Answer 1'
  const named = [names, ...many.slice(0, 8).map((line, i) => line.replace(' | ', ` | ${['easy', 'medium', 'hard'][i % 3]} | `))]
  await longBox.fill(named.join('\n'))
  await expect(long.locator('#key li')).toHaveCount(9)
  await expect(long.locator('#key li').first()).toContainText('Question')
  await expect(long.locator('#problem')).toHaveText('This lesson is not ready for students. Line 1 names a column "Difficulty", but its other column names are not ones the kit knows, so this row is read as a question and the ratings below it as answers. Name the other columns Question and Answer, or Term and Definition.')
  await long.getByRole('button', { name: 'Go to line 1', exact: true }).click()
  await expect(longBox).toBeFocused()
  assert.equal(await selection(), names)
  // With a row that cannot be read as well, that row is the one counted and led to.
  await longBox.fill([...named, 'No answer on this row'].join('\n'))
  await expect(long.locator('#key li')).toHaveCount(9)
  await expect(long.locator('#problem')).toHaveText('1 row could not be read and is not listed here. The messages under Lesson say why.')
  await long.getByRole('button', { name: 'Go to line 10', exact: true }).click()
  assert.equal(await selection(), 'No answer on this row')
  // The help by the lesson box follows the lesson: a table with a Difficulty column is typed differently.
  await expect(long.locator('#syntax')).toHaveText('Question | Answer | Another accepted answer')
  await longBox.fill(['Difficulty | Question | Answer', ...many.map((line, i) => (i % 2 ? 'easy' : '') + ' | ' + line)].join('\n'))
  await expect(long.locator('#syntax')).toHaveText('easy | Question | Answer | Another accepted answer')
  await expect(long.locator('#extras')).toContainText('This lesson has a Difficulty column')
  await expect(long.locator('#problems')).toBeHidden()
  await expect(long.getByLabel('Difficulty of question 2', { exact: true })).toHaveValue('easy')
  // Characters that do not show, pasted inside an answer: a soft hyphen, a zero-width space, a
  // byte-order mark. The answer key shows the answer without them, and two spellings that differ
  // only by them are one answer. The lesson box keeps the text as it was pasted. The mark stands
  // inside the word behind the !, where trimming the cell does not take it away.
  const pasted = ['What is a particle of light called? | pho\u00ADton | pho\u200Bton | light\u2028quantum | !pro\uFEFFton', ...many.slice(0, 7)].join('\n')
  await longBox.fill(pasted)
  await expect(long.locator('#key li')).toHaveCount(8)
  const light = long.locator('#key li').first()
  assert.equal(await light.locator('.accepted').evaluate(node => node.textContent), 'photon · light quantum', 'the answer key shows an answer without the characters that do not show')
  assert.equal(await light.locator('.never').evaluate(node => node.textContent), 'Never credited: proton')
  await expect(long.locator('#feedback')).toContainText('Line 1 repeats an answer.')
  assert.equal(await longBox.inputValue(), pasted, 'the lesson box keeps the pasted text')
  await long.close()

  const downloaded = await getDownload('Download game')
  const html = readFileSync(downloaded, 'utf8')
  // Ratings and notes are for the teacher: the student file is the same with and without them.
  assert.equal(html, unrated, 'a rating or a note must not change the student game')
  assert(!html.includes('[hard]') && !html.includes('Ask for the') && !/difficulty/i.test(html))
  // Isolation: no practice question, no part of the kit's own example and no editor page.
  assert.deepEqual(leakedPractice(html), [])
  assert(!html.includes(example.title) && lesson.questions.every(q => !html.includes(q.prompt)))
  assert(!html.includes('Offbeat Teacher Kit') && !html.includes('Review </script>'))
  assert(html.includes('"typoExclusions":["vortex"]'), 'the never-credit cell reaches the student game')
  const student = await context.newPage()
  await student.setViewportSize({ width: 390, height: 844 })
  // Playwright stores downloads under random extensionless names. Give the
  // local copy its normal HTML extension for the file:// navigation.
  copyFileSync(downloaded, downloaded + '.html')
  await student.goto(pathToFileURL(downloaded + '.html').href)
  const item = (id: string) => student.getByTestId(id)
  await expect(student.locator('.tagline')).toHaveText(title)
  await item('start').click()
  const seen = new Set<string>()
  for (let i = 0; i < 7; i++) {
    await expect(item('round-counter')).toHaveText('Round ' + (i + 1) + ' of 7')
    const prompt = (await item('prompt').textContent())!.trim()
    const pair = pairs.find(row => row[1] === prompt)
    assert(pair && !seen.has(prompt), 'expected a distinct teacher prompt')
    seen.add(prompt)
    const answer = pair[0]!
    await item('answer-input').fill(answer === 'triangle' ? 'triangel' : answer)
    await item('submit').click()
    await expect(item('result-outcome')).toHaveText(answer)
    await expect(item('result-points')).toHaveText('+100 pts')
    if (answer === 'triangle') await expect(item('result-correction')).toContainText('triangel')
    if (i === 0) {
      await student.reload()
      await expect(item('result-outcome')).toHaveText(answer)
    }
    await student.waitForTimeout(350) // preserve the Next double-activation guard
    await item('next').click()
  }
  await expect(item('total')).toHaveText('700 pts')
  await expect(item('recap-row')).toHaveCount(7)
  await expect(item('recap-correction')).toHaveCount(1)
  await expect(student.locator('.ticket__title')).toHaveText('Offbeat - Classroom')
  await expect(student.locator('.ticket__slip')).not.toContainText(title)
  await student.goto(url('Sample game.html'))
  await expect(item('start')).toBeVisible()
  await expect(student.locator('.tagline')).toHaveText(example.title)
  await student.goto(url('Teacher Guide.html'))
  const guideTitle = readFileSync('docs/TEACHER_HANDOFF.md', 'utf8').split(/\r?\n/)[0]!.replace(/^# /, '')
  await expect(student.getByRole('heading', { level: 1 })).toHaveText(guideTitle)
  assert.deepEqual(faults, [])
  console.log('Offline preview, answer-key audit, lesson import and export, seven rounds, 700 points, typo, reload, recap and guide passed.')
} finally {
  await browser.close()
}
