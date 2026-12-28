// Test plan #4 (timeout), #5 (refresh mid-round), #6 (double submission), #7 (submit vs timeout race),
// plus the guard against a second Enter skipping a result.
//
// Clock tests freeze Playwright's fake clock before navigation (installFrozenClock),
// so Date.now() and the app's 250 ms setInterval tick move only when a test says so.
// #5 and #6 run on the real clock.
import { expect, test, type Locator, type Page } from '@playwright/test'
import {
  COPY,
  INSIDE_GRACE_MS,
  NEXT_GUARD_MS,
  PAST_GRACE_MS,
  ROUNDS_PER_GAME,
  ROUND_MS,
  byId,
  clickNext,
  expectRecognized,
  expectRoundCounter,
  expectZeroPointResult,
  installFrozenClock,
  normalizeText,
  parsePoints,
  pickAnswer,
  playGame,
  questionForPrompt,
  readRecapRows,
  readTimerSeconds,
  readTotal,
  startNewGame,
  submitAnswer,
  type AnswerEntry,
  type Strategy,
} from './helpers'

test.describe('timeout (plan #4)', () => {
  test('fast-forwarding 26 s times the round out exactly once: "Time\'s up", 0 pts, the form is gone and Next moves on', async ({ page }) => {
    await installFrozenClock(page)
    const prompt = await startNewGame(page)
    const answer = pickAnswer(questionForPrompt(prompt))

    // The display is driven by the 250 ms tick: a full second later the timer reads one less.
    await expect.poll(() => readTimerSeconds(page), { message: 'timer at round start' }).toBe(ROUND_MS / 1000)
    await page.clock.runFor(1_000)
    await expect.poll(() => readTimerSeconds(page), { message: 'timer after 1 s' }).toBe(ROUND_MS / 1000 - 1)

    // Text typed but never submitted does not count.
    await byId(page, 'answer-input').fill(answer.displayName)
    await page.clock.fastForward(ROUND_MS + 1_000)

    await expectZeroPointResult(page, COPY.timedOut)
    await expect(byId(page, 'result')).not.toContainText(answer.displayName)
    await expect(byId(page, 'answer-input')).toBeHidden()
    await expect(byId(page, 'submit')).toBeHidden()

    // Further ticks must not finalize the round a second time.
    await page.clock.runFor(1_000)
    await expect(byId(page, 'result')).toHaveCount(1)

    await expect(byId(page, 'next')).toBeEnabled()
    expect(await clickNext(page)).toBe('round')
    await expectRoundCounter(page, 2)
  })
})

test.describe('refresh mid-round (plan #5)', () => {
  test('reloading 3 s into a round keeps the same prompt, shows at most 22 s remaining (never 25), and the round can still be answered', async ({ page }) => {
    const prompt = await startNewGame(page)
    const answer = pickAnswer(questionForPrompt(prompt))

    await page.waitForTimeout(3_000) // deliberate: real time has to pass on the real clock
    await page.reload()

    // An active round reopens directly on the round screen, with no Resume card in between
    // (smoke.spec.ts asserts that). The start screen's Resume button is shown only for a saved
    // round that was never displayed (pending); the tolerant branch below merely keeps this
    // test meaningful if that ever changes.
    const resume = byId(page, 'resume')
    await expect(resume.or(byId(page, 'prompt'))).toBeVisible()
    if (await resume.isVisible()) await resume.click()

    await expectRoundCounter(page, 1)
    await expect(byId(page, 'prompt'), 'the same prompt after the reload').toHaveText(prompt)
    await expect(byId(page, 'timer')).toBeVisible()
    const remaining = await readTimerSeconds(page)
    expect(remaining, 'remaining seconds right after the reload (the deadline must not move)').toBeLessThanOrEqual(22)
    expect(remaining).toBeGreaterThan(0)

    await submitAnswer(page, answer.displayName)
    await expectRecognized(page, answer.displayName, answer.points)
  })
})

/** A click that may legitimately fail because the first click already removed the button. */
function tolerantClick(locator: Locator): Promise<boolean> {
  return locator.click({ timeout: 1_500 }).then(
    () => true,
    () => false,
  )
}

/**
 * After two near-simultaneous submit actions: either the round's result is on
 * screen (exactly one), or the second action landed on the Next button that
 * replaced Submit and the next round is already showing. Both are consistent
 * with a single finalization; the recap check afterwards proves it.
 */
async function settleDoubleAction(page: Page, roundNumber: number, answer: AnswerEntry): Promise<void> {
  const result = byId(page, 'result')
  const nextRound = byId(page, 'round-counter').filter({ hasText: COPY.roundCounter(roundNumber + 1) })
  await expect(result.or(nextRound)).toBeVisible()
  if ((await result.count()) > 0) {
    await expectRecognized(page, answer.displayName, answer.points)
    expect(await clickNext(page)).toBe('round')
  } else {
    test.info().annotations.push({
      type: 'note',
      description: `The second action landed on Next and advanced to round ${roundNumber + 1}; the round itself was finalized once (verified via the recap).`,
    })
  }
  await expectRoundCounter(page, roundNumber + 1)
}

/** Skip the remaining rounds, then prove the double-submitted round appears once in the recap with its points counted once. */
async function finishAndCheckSingleRow(page: Page, prompt: string, answer: AnswerEntry): Promise<void> {
  const skips: Strategy[] = Array.from({ length: ROUNDS_PER_GAME - 1 }, () => ({ kind: 'skip' }))
  await playGame(page, skips, 1)

  const rows = await readRecapRows(page)
  const matching = rows.filter((row) => row.includes(normalizeText(prompt)))
  expect(matching, `recap rows for "${prompt}"`).toHaveLength(1)
  expect(matching[0] ?? '').toContain(answer.displayName)
  expect(parsePoints(matching[0] ?? ''), 'points in the recap row').toBe(answer.points)
  expect(await readTotal(page), 'points counted once in the total').toBe(answer.points)
}

test.describe('double submission (plan #6)', () => {
  test('two clicks on Submit dispatched back to back finalize the round once: one result, points counted once, one recap row', async ({ page }) => {
    test.setTimeout(60_000)
    const prompt = await startNewGame(page)
    const answer = pickAnswer(questionForPrompt(prompt))
    const submit = byId(page, 'submit')
    await byId(page, 'answer-input').fill(answer.displayName)
    await expect(submit).toBeEnabled()

    // Two clicks in the same task: the fastest a second click can possibly arrive.
    await submit.evaluate((element) => {
      const button = element as HTMLButtonElement
      button.click()
      button.click()
    })

    await expectRecognized(page, answer.displayName, answer.points)
    await expect(byId(page, 'result')).toHaveCount(1)
    expect(await clickNext(page)).toBe('round')
    await finishAndCheckSingleRow(page, prompt, answer)
  })

  test('two overlapping pointer clicks on Submit count the round once: at most one result and a single recap row with the points once', async ({ page }) => {
    test.setTimeout(60_000)
    const prompt = await startNewGame(page)
    const answer = pickAnswer(questionForPrompt(prompt))
    const submit = byId(page, 'submit')
    await byId(page, 'answer-input').fill(answer.displayName)
    await expect(submit).toBeEnabled()

    const landed = await Promise.all([tolerantClick(submit), tolerantClick(submit)])
    expect(landed.some(Boolean), 'at least one of the two clicks reaches Submit').toBe(true)

    await settleDoubleAction(page, 1, answer)
    await finishAndCheckSingleRow(page, prompt, answer)
  })

  test('Enter and a Submit click arriving together count the round once: at most one result and a single recap row with the points once', async ({ page }) => {
    test.setTimeout(60_000)
    const prompt = await startNewGame(page)
    const answer = pickAnswer(questionForPrompt(prompt))
    const input = byId(page, 'answer-input')
    const submit = byId(page, 'submit')
    await input.fill(answer.displayName)
    await input.focus()
    await expect(submit).toBeEnabled()

    await Promise.all([page.keyboard.press('Enter'), tolerantClick(submit)])

    await settleDoubleAction(page, 1, answer)
    await finishAndCheckSingleRow(page, prompt, answer)
  })
})

test.describe('submit vs timeout race (plan #7)', () => {
  test('a submission 500 ms after the deadline is inside the grace window and is recognized with its points', async ({ page }) => {
    await installFrozenClock(page)
    const prompt = await startNewGame(page)
    const answer = pickAnswer(questionForPrompt(prompt))

    await page.clock.fastForward(INSIDE_GRACE_MS)
    // The display already shows 0 s, but the engine has not expired the round yet.
    await expect.poll(() => readTimerSeconds(page), { message: 'timer at the deadline' }).toBe(0)
    await expect(byId(page, 'result')).toHaveCount(0)
    await expect(byId(page, 'submit')).toBeVisible()

    await submitAnswer(page, answer.displayName)
    await expectRecognized(page, answer.displayName, answer.points)

    // Later ticks must not turn the recognized round into a timeout.
    await page.clock.runFor(1_000)
    await expect(byId(page, 'result')).toHaveCount(1)
    await expect(byId(page, 'result-outcome')).toContainText(answer.displayName)
    expect(await clickNext(page)).toBe('round')
  })

  test('a submission that reaches the engine 1000 ms after the deadline is late: "Time\'s up" and 0 pts', async ({ page }) => {
    const frozenAt = await installFrozenClock(page)
    const prompt = await startNewGame(page)
    const answer = pickAnswer(questionForPrompt(prompt))
    await byId(page, 'answer-input').fill(answer.displayName)

    // Move the wall clock past deadline + grace WITHOUT firing the tick, so the form is still on screen when Submit is pressed.
    await page.clock.setSystemTime(frozenAt + PAST_GRACE_MS)
    await expect(byId(page, 'submit')).toBeEnabled()
    await byId(page, 'submit').click()

    await expectZeroPointResult(page, COPY.timedOut)
    await expect(byId(page, 'result')).not.toContainText(answer.displayName)

    // The tick that follows must not add a second result.
    await page.clock.runFor(1_000)
    await expect(byId(page, 'result')).toHaveCount(1)
    expect(await clickNext(page)).toBe('round')
  })
})

test.describe('a second Enter must not skip the result', () => {
  test('Enter on the freshly focused Next within 300 ms of the result is ignored; once the window has passed it advances', async ({ page }) => {
    await installFrozenClock(page)
    await startNewGame(page)
    await byId(page, 'skip').click()
    await expectZeroPointResult(page, COPY.skipped)
    const next = byId(page, 'next')
    await expect(next, 'Next takes focus (it is never disabled for the guard)').toBeFocused()
    await expect(next).toBeEnabled()

    // The page clock is paused at the instant the result appeared, so this Enter is "immediate"
    // no matter how long the test harness took to get here.
    await page.keyboard.press('Enter')
    await page.waitForTimeout(250) // real time, so a wrongful advance would have rendered
    await expect(byId(page, 'result'), 'the result is still on screen').toHaveCount(1)
    await expectRoundCounter(page, 1)
    await expect(next).toBeFocused()

    await page.clock.runFor(NEXT_GUARD_MS + 100)
    await page.keyboard.press('Enter')
    await expect(byId(page, 'result')).toHaveCount(0)
    await expectRoundCounter(page, 2)
    await expect(byId(page, 'answer-input')).toBeFocused()
  })
})
