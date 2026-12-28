// Test plan #1 (complete game), #9 (skip), #10 (resume a completed attempt), #14 (keyboard).
import { expect, test } from '@playwright/test'
import {
  COPY,
  MIXED_GAME,
  NEXT_GUARD_MS,
  ROUNDS_PER_GAME,
  ROUND_MS,
  blurActiveElement,
  byId,
  clickNext,
  currentQuestion,
  expectRecognized,
  expectRoundCounter,
  expectRoundScreen,
  expectZeroPointResult,
  normalizeText,
  openFresh,
  parsePoints,
  pickAnswer,
  playGame,
  playRound,
  readRecapRows,
  readText,
  readTimerSeconds,
  readTotal,
  startNewGame,
  sumDisplayedPoints,
  tabUntilFocused,
} from './helpers'

test.describe('complete game (plan #1)', () => {
  test('seven rounds of recognized, unknown and skipped answers end on a summary whose total equals the sum of the per-round points, with a seven-row recap in play order', async ({ page }) => {
    test.setTimeout(60_000)
    await startNewGame(page)

    // playGame verifies each result screen, that rounds 1-6 say Next and round 7 says "See results".
    const records = await playGame(page, MIXED_GAME)
    expect(records).toHaveLength(ROUNDS_PER_GAME)
    for (const r of records) {
      expect(r.displayedPoints, `points shown in round ${r.index + 1} (${r.prompt})`).toBe(r.expectedPoints)
    }
    expect(records.filter((r) => r.outcome === 'recognized').length).toBeGreaterThanOrEqual(5)
    expect(records.some((r) => r.outcome === 'unrecognized')).toBe(true)
    expect(records.some((r) => r.outcome === 'skipped')).toBe(true)

    const total = await readTotal(page)
    expect(total, 'total equals the sum of the per-round points shown').toBe(sumDisplayedPoints(records))
    expect(total).toBeGreaterThan(0)

    const rows = await readRecapRows(page)
    expect(rows).toHaveLength(ROUNDS_PER_GAME)
    records.forEach((r, i) => {
      const row = rows[i] ?? ''
      expect(row, `recap row ${i + 1} lists the prompt played in round ${i + 1}`).toContain(normalizeText(r.prompt))
      if (r.outcome === 'recognized' && r.displayName !== null) expect(row).toContain(r.displayName)
      else if (r.outcome === 'unrecognized') expect(row).toMatch(COPY.notInBank)
      else expect(row).toMatch(COPY.skipped)
      expect(parsePoints(row), `points in recap row ${i + 1}`).toBe(r.displayedPoints)
    })
  })
  test('the HUD score and depth follow the engine after every result, and the summary shows the depth and the zone', async ({ page }) => {
    test.setTimeout(60_000)
    await openFresh(page)
    await startNewGame(page)

    // Its own loop (playGame presses Next internally): read the HUD while each result is on screen.
    let running = 0
    let lastScore = ''
    for (let index = 0; index < ROUNDS_PER_GAME; index++) {
      const record = await playRound(page, MIXED_GAME[index] ?? { kind: 'answer' }, index)
      running += record.displayedPoints
      const score = await readText(byId(page, 'score'))
      const depth = await readText(byId(page, 'depth'))
      expect(Number(score), `HUD score after round ${index + 1}`).toBe(running)
      expect(Number(depth.replace(/,/g, '')), `HUD depth after round ${index + 1} is the score times 10 m`).toBe(Number(score) * 10)
      lastScore = score
      await clickNext(page)
    }

    const total = await readTotal(page)
    expect(Number(lastScore), 'the last HUD score equals the summary total').toBe(total)
    const depth = await readText(byId(page, 'depth'))
    expect(Number(depth.replace(/,/g, '')), 'the summary depth is the total times 10 m').toBe(total * 10)
    await expect(byId(page, 'rank')).toHaveText(/^You reached (The Shallows|The Gloaming|Lantern Dark|The Quiet|The Trench)$/)
  })
})

test.describe('skip (plan #9)', () => {
  test('pressing Skip shows "Skipped" with 0 pts, removes the form, and Next moves on to round 2', async ({ page }) => {
    await startNewGame(page)
    await byId(page, 'skip').click()
    await expectZeroPointResult(page, COPY.skipped)
    await expect(byId(page, 'answer-input')).toBeHidden()
    await expect(byId(page, 'next')).toBeEnabled()
    expect(await clickNext(page)).toBe('round')
    await expectRoundCounter(page, 2)
  })
})

test.describe('resume a completed attempt (plan #10)', () => {
  test('reloading after the last round shows the same summary again, not a new game, and Play again starts a fresh attempt at round 1 of 7', async ({ page }) => {
    test.setTimeout(60_000)
    await startNewGame(page)
    await playGame(page, MIXED_GAME)
    const totalBefore = await readTotal(page)
    const rowsBefore = await readRecapRows(page)

    await page.reload()

    // The brief allows the start screen to offer "See results" for a finished game; the summary must follow either way.
    const seeResults = page.getByRole('button', { name: COPY.seeResults })
    await expect(byId(page, 'total').or(seeResults)).toBeVisible()
    if (await seeResults.isVisible()) await seeResults.click()

    expect(await readTotal(page), 'the same total after the reload').toBe(totalBefore)
    expect(await readRecapRows(page), 'the same recap after the reload').toEqual(rowsBefore)
    await expect(byId(page, 'answer-input'), 'no new round was started').toHaveCount(0)
    await expect(byId(page, 'start'), 'no "Play" button').toHaveCount(0)

    await byId(page, 'play-again').click()
    await expectRoundScreen(page, 1)
    await expect(byId(page, 'recap')).toHaveCount(0)
    expect(await readTimerSeconds(page), 'a fresh round has the full time').toBeGreaterThanOrEqual(ROUND_MS / 1000 - 1)
  })
})

test.describe('keyboard (plan #14)', () => {
  test('the game can be played without a pointer: Tab reaches the input, Enter on an empty box only hints, Enter submits, Next is focused after a result and the input after Next', async ({ page }) => {
    await openFresh(page)

    // Start with the keyboard.
    await blurActiveElement(page)
    await tabUntilFocused(page, 'start')
    await page.keyboard.press('Enter')
    await expectRoundScreen(page, 1)

    const input = byId(page, 'answer-input')
    await expect(input, 'the input receives focus when the round starts').toBeFocused()

    // Enter on the empty box: Submit is disabled, so nothing is sent; the hint says what to do instead.
    await page.keyboard.press('Enter')
    await expect(byId(page, 'hint'), 'the empty-box hint').toHaveText(/Type an answer, or skip this round\./)
    await expect(byId(page, 'result'), 'nothing was finalized').toHaveCount(0)
    await expect(input).toBeFocused()

    const answer = pickAnswer(await currentQuestion(page))
    await page.keyboard.type(answer.displayName)
    await expect(byId(page, 'hint'), 'typing clears the empty-box hint').toHaveCount(0)

    // Tab order follows the visual order: the controls come right after the input, and Shift+Tab returns to it.
    await page.keyboard.press('Tab')
    const afterInput = await page.evaluate(() => document.activeElement?.getAttribute('data-testid') ?? null)
    expect(['submit', 'skip'], 'Tab from the input lands on Submit or Skip').toContain(afterInput)
    await page.keyboard.press('Shift+Tab')
    await expect(input).toBeFocused()

    await page.keyboard.press('Enter')
    await expectRecognized(page, answer.displayName, answer.points)
    await expect(byId(page, 'next'), 'Next receives focus when the result appears').toBeFocused()

    // A second Enter inside NEXT_GUARD_MS of the result is ignored on purpose (it must not skip the result unseen).
    await page.waitForTimeout(NEXT_GUARD_MS + 50)
    await page.keyboard.press('Enter')
    await expectRoundScreen(page, 2)
    await expect(byId(page, 'answer-input'), 'the input receives focus when the next round starts').toBeFocused()
  })
})
