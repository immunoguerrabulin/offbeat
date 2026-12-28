// Test plan #2 (aliases), #3 (unknown answer), #8 (ambiguous input), plus typo correction.
import { expect, test, type Locator } from '@playwright/test'
import {
  COPY,
  ROUNDS_PER_GAME,
  UNKNOWN_ANSWER,
  byId,
  clickNext,
  elementsQuestion,
  expectRecognized,
  expectRoundCounter,
  expectZeroPointResult,
  pickAliasedAnswer,
  pickAmbiguous,
  playGame,
  presidentsQuestion,
  questionById,
  readResultPoints,
  readTimerSeconds,
  readTotal,
  startNewGame,
  startWithQuestion,
  submitAnswer,
} from './helpers'

test.describe('aliases (plan #2)', () => {
  test('"aluminum", "Al" and "ALUMINIUM" are each recognized as "Aluminium" with the same tier and points, one fresh game per spelling', async ({ page }) => {
    test.setTimeout(90_000)
    const question = elementsQuestion()
    const answer = pickAliasedAnswer(question, 'Aluminium')
    const spellings = [
      answer.aliases[0] ?? answer.displayName.toLowerCase(), // "aluminum"
      answer.aliases[1] ?? answer.displayName, // "Al"
      answer.displayName.toUpperCase(), // "ALUMINIUM"
    ]

    const seen: Array<{ spelling: string; points: number }> = []
    for (const spelling of spellings) {
      await startWithQuestion(page, question)
      await submitAnswer(page, spelling)
      await expectRecognized(page, answer.displayName, answer.points, answer.tier)
      await expect(byId(page, 'result-correction')).toHaveCount(0)
      seen.push({ spelling, points: await readResultPoints(page) })
    }

    expect(new Set(seen.map((s) => s.points)).size, `identical points for ${spellings.join(', ')}`).toBe(1)
    expect(seen[0]?.points).toBe(answer.points)
  })
})

test.describe('typo correction', () => {
  test('a misspelled film earns full points and keeps its correction through reload and recap', async ({ page }) => {
    test.setTimeout(60_000)
    const question = questionById('pixar-features')
    const film = pickAliasedAnswer(question, 'Monsters University')
    const typed = 'Monsters Universty'
    const expectCorrection = async (correction: Locator) => {
      await expect(correction).toBeVisible()
      await expect(correction).toContainText('Typo corrected')
      await expect(correction.locator('q')).toHaveText(typed)
    }

    await startWithQuestion(page, question)
    await submitAnswer(page, typed)
    await expectRecognized(page, film.displayName, film.points, film.tier)
    await expectCorrection(byId(page, 'result-correction'))

    await page.reload()
    await expectRecognized(page, film.displayName, film.points, film.tier)
    await expectCorrection(byId(page, 'result-correction'))

    expect(await clickNext(page)).toBe('round')
    const skips = Array.from({ length: ROUNDS_PER_GAME - 1 }, () => ({ kind: 'skip' } as const))
    await playGame(page, skips, 1)
    expect(await readTotal(page)).toBe(film.points)
    const firstRow = byId(page, 'recap-row').first()
    await expect(firstRow).toContainText(film.displayName)
    await expectCorrection(firstRow.getByTestId('recap-correction'))
    await expect(byId(page, 'recap-correction')).toHaveCount(1)
  })

  test('Iceland does not earn points for Ireland on the EU question', async ({ page }) => {
    await startWithQuestion(page, questionById('eu-members'))
    await submitAnswer(page, 'Iceland')
    await expectZeroPointResult(page, COPY.notInBank)
    await expect(byId(page, 'result-correction')).toHaveCount(0)
  })
})

test.describe('unknown answer (plan #3)', () => {
  test('"zzzz not a thing" shows "Not in our answer bank" with 0 pts, never the word "wrong", and Next is enabled', async ({ page }) => {
    await startNewGame(page)
    await submitAnswer(page, UNKNOWN_ANSWER)
    await expectZeroPointResult(page, COPY.notInBank)
    await expect(byId(page, 'result')).not.toContainText(/wrong/i)
    await expect(byId(page, 'next')).toBeEnabled()
    expect(await clickNext(page)).toBe('round')
    await expectRoundCounter(page, 2)
  })
})

test.describe('ambiguous input (plan #8)', () => {
  test('an ambiguous Pixar title can be clarified with a short title in the same round', async ({ page }) => {
    const question = questionById('pixar-features')
    await startWithQuestion(page, question)
    await submitAnswer(page, 'Monsters')
    await expect(byId(page, 'hint')).toContainText('Which Monsters film?')
    await expect(byId(page, 'result')).toHaveCount(0)
    await submitAnswer(page, 'Monsters U')
    const film = pickAliasedAnswer(question, 'Monsters University')
    await expectRecognized(page, 'Monsters University', film.points, film.tier)
    await expect(byId(page, 'result-correction')).toHaveCount(0)
    await expectRoundCounter(page, 1)
  })

  test('"Bush" on the presidents prompt shows a hint without finalizing the round while the timer keeps running, and "George W. Bush" is then recognized', async ({ page }) => {
    test.setTimeout(60_000)
    const question = presidentsQuestion()
    const ambiguous = pickAmbiguous(question, 'Bush')
    const target = ambiguous.candidates.find((c) => c.id === 'george-w-bush') ?? ambiguous.candidates[0]
    if (target === undefined) throw new Error(`"${ambiguous.alias}" has no candidate answers`)

    await startWithQuestion(page, question)

    await submitAnswer(page, ambiguous.alias)
    const hint = byId(page, 'hint')
    await expect(hint).toBeVisible()
    await expect(hint).not.toBeEmpty()
    if (ambiguous.hint !== undefined) await expect(hint, "the engine's hint is shown verbatim").toContainText(ambiguous.hint)

    // Not finalized: no result, the form is still there with the text kept.
    await expect(byId(page, 'result')).toHaveCount(0)
    await expect(byId(page, 'answer-input')).toHaveValue(ambiguous.alias)
    await expect(byId(page, 'submit')).toBeVisible()

    // The timer keeps running.
    const afterHint = await readTimerSeconds(page)
    await expect
      .poll(() => readTimerSeconds(page), { timeout: 5_000, message: 'the timer keeps counting down after the hint' })
      .toBeLessThan(afterHint)

    await submitAnswer(page, target.displayName)
    await expectRecognized(page, target.displayName, target.points, target.tier)
    await expect(hint).toBeHidden()
  })
})
