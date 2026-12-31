import { expect, test } from '@playwright/test'
import {
  MIXED_GAME,
  NEXT_GUARD_MS,
  ROUND_MS,
  boundingBoxOf,
  byId,
  clickNext,
  currentQuestion,
  expectRecognized,
  expectRoundCounter,
  expectRoundScreen,
  installFrozenClock,
  pickAnswer,
  playGame,
  readRecapRows,
  readTimerSeconds,
  readTotal,
  startNewGame,
  submitAnswer,
  tabUntilFocused,
} from './helpers'

// Navigation must preserve game state independently of the score/reveal animations.
test.use({ reducedMotion: 'reduce' })

test('Home preserves a result and an active round, stays home after reload, and is reachable with the keyboard', async ({ page }) => {
  await installFrozenClock(page)
  await startNewGame(page)
  const answer = pickAnswer(await currentQuestion(page))
  await submitAnswer(page, answer.displayName)
  await expectRecognized(page, answer.displayName, answer.points)

  // Leaving a result must not discard it or advance to the next question.
  await byId(page, 'home').click()
  await expect(page.getByRole('heading', { name: 'Offbeat', exact: true })).toBeVisible()
  await expect(byId(page, 'resume')).toBeVisible()
  await expectRoundCounter(page, 1)
  await expect(byId(page, 'result')).toHaveCount(0)
  await page.reload()
  await expect(byId(page, 'resume')).toBeVisible()
  await expect(byId(page, 'result')).toHaveCount(0)
  await byId(page, 'resume').click()
  await expectRecognized(page, answer.displayName, answer.points)
  await expectRoundCounter(page, 1)
  await expect(byId(page, 'score')).toHaveText(String(answer.points))

  await page.clock.runFor(NEXT_GUARD_MS + 100)
  await clickNext(page)
  const prompt = await expectRoundScreen(page, 2)
  await expect(byId(page, 'answer-input')).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(byId(page, 'home')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(byId(page, 'resume')).toBeVisible()
  await expectRoundCounter(page, 2)
  await expect(byId(page, 'answer-input')).toHaveCount(0)

  // Going home preserves the original deadline; it does not grant a fresh timer.
  await page.clock.runFor(3_000)
  await page.reload()
  await expect(byId(page, 'resume')).toBeVisible()
  await expectRoundCounter(page, 2)
  await expect(byId(page, 'answer-input')).toHaveCount(0)
  await tabUntilFocused(page, 'resume')
  await page.keyboard.press('Enter')
  expect(await expectRoundScreen(page, 2)).toBe(prompt)
  await expect(byId(page, 'score')).toHaveText(String(answer.points))
  expect(await readTimerSeconds(page)).toBe(ROUND_MS / 1000 - 3)
})

test('a completed game returns home and View last results restores the same total and recap', async ({ page }) => {
  test.setTimeout(60_000)
  await startNewGame(page)
  await playGame(page, MIXED_GAME)
  const total = await readTotal(page)
  const recap = await readRecapRows(page)

  await byId(page, 'home').click()
  await expect(page.getByRole('heading', { name: 'Offbeat', exact: true })).toBeVisible()
  await expect(byId(page, 'view-results')).toBeVisible()
  await expect(byId(page, 'resume')).toHaveCount(0)
  await expect(byId(page, 'recap')).toHaveCount(0)
  await page.reload()
  await expect(byId(page, 'view-results')).toBeVisible()
  await expect(byId(page, 'recap')).toHaveCount(0)
  await byId(page, 'view-results').click()
  expect(await readTotal(page)).toBe(total)
  expect(await readRecapRows(page)).toEqual(recap)

  // Opening the saved results clears the Home preference for subsequent reloads.
  await page.reload()
  expect(await readTotal(page)).toBe(total)
  expect(await readRecapRows(page)).toEqual(recap)
  await expect(byId(page, 'answer-input')).toHaveCount(0)
})

test('mobile Home and saved-game controls have 44px targets and fit narrow screens', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile-chromium', 'Mobile navigation layout')
  await installFrozenClock(page)
  await startNewGame(page)

  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 })
    for (const screen of ['round', 'home'] as const) {
      if (screen === 'home') await byId(page, 'home').click()
      const controls = screen === 'round' ? ['home'] : ['resume', 'start-over']
      for (const id of controls) {
        const box = await boundingBoxOf(byId(page, id), id)
        expect(box.width, `${width}px: ${id} width`).toBeGreaterThanOrEqual(44)
        expect(box.height, `${width}px: ${id} height`).toBeGreaterThanOrEqual(44)
        expect(box.x, `${width}px: ${id} left edge`).toBeGreaterThanOrEqual(0)
        expect(box.x + box.width, `${width}px: ${id} right edge`).toBeLessThanOrEqual(width)
      }
      const size = await page.evaluate(() => ({ content: document.documentElement.scrollWidth, viewport: window.innerWidth }))
      expect(size.content, `${width}px: ${screen} has no horizontal overflow`).toBeLessThanOrEqual(size.viewport)
    }
    await byId(page, 'resume').click()
    await expectRoundScreen(page, 1)
  }
})
