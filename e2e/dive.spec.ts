// The carry across Next (docs/UI_BRIEF.md 3.6 and section 10): pressing Next while a descent is
// still playing keeps it going in the next round's window, and that round's own landing then
// plays in full (a fresh swing, sonar rings equal to its tier index). Real clock, motion
// allowed: the carry reads performance.now(), which Playwright's frozen clock would stop.
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import {
  NEXT_GUARD_MS,
  TIERS,
  boundingBoxOf,
  byId,
  clickNext,
  currentQuestion,
  expectRecognized,
  expectRoundScreen,
  loadQuestions,
  pickAnswerPreferring,
  playRound,
  questionById,
  readText,
  startNewGame,
  startWithQuestion,
  submitAnswer,
} from './helpers'
import type { Strategy } from './helpers'

/** Round 1 answered with an Exceptional answer, Next pressed 400 ms later; resolves with its points. */
async function exceptionalThenNext(page: Page): Promise<number> {
  await startNewGame(page)
  const answer = pickAnswerPreferring(await currentQuestion(page), 'exceptional')
  expect(answer.tier, 'every bank has an Exceptional answer').toBe('exceptional')
  await submitAnswer(page, answer.displayName)
  await expectRecognized(page, answer.displayName, answer.points, answer.tier)
  // Past the 300 ms guard; the only delay before Next.
  await page.waitForTimeout(NEXT_GUARD_MS + 100)
  await byId(page, 'next').click()
  await expectRoundScreen(page, 2)
  return answer.points
}

const animationNames = (page: Page, selector: string, subtree = false): Promise<string[]> =>
  page.locator(selector).evaluate((el, sub) => el.getAnimations({ subtree: sub }).map((a) => (a as CSSAnimation).animationName), subtree)

test.describe('the dive carries across Next', () => {
  test('a descent continues in the next window, and that round lands with its own swing and rings', async ({ page }) => {
    const firstPoints = await exceptionalThenNext(page)

    // The new round is live at once: the input has the focus and takes typing.
    const input = byId(page, 'answer-input')
    await expect(input).toBeFocused()
    await page.keyboard.type('a')
    await expect(input).toHaveValue('a')

    // The previous descent is still playing in this window (presence only: under load its
    // remainder may already have finished, and its `both` fill keeps it listed until the landing).
    expect(await animationNames(page, '.dive__column'), 'animations on the column').toContain('dive-carry')

    const record = await playRound(page, { kind: 'answer' }, 1)
    expect(record.tier).not.toBeNull()
    const svgNames = await animationNames(page, '.dive svg.bobbin')
    expect(svgNames, 'the landing swings afresh').toContain('swing')
    expect(svgNames, 'the carried swing is gone').not.toContain('swing-c')
    const sonar = (await animationNames(page, '.dive', true)).filter((n) => n === 'sonar')
    const tier = record.tier
    if (tier === null) throw new Error('the landing round must be recognized')
    expect(sonar, 'sonar rings equal the tier index').toHaveLength(TIERS.indexOf(tier) + 1)
    const depth = await readText(byId(page, 'depth'))
    expect(Number(depth.replace(/,/g, '')), 'the depth is final').toBe((firstPoints + record.displayedPoints) * 10)
  })

  test('the arrival tag never covers a stop and sits inside the window', async ({ page }) => {
    // At rest (reduced motion): a Familiar lands 50 px under the stop before it, and a zero stop sits beside him.
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await startNewGame(page)
    const plan: Strategy[] = [{ kind: 'answer', tier: 'familiar' }, { kind: 'skip' }, { kind: 'answer', tier: 'familiar' }, { kind: 'answer', tier: 'familiar' }]
    for (const [i, strategy] of plan.entries()) {
      const record = await playRound(page, strategy, i)
      if (record.outcome === 'recognized') {
        const geometry = await page.evaluate(() => {
          const box = (el: Element) => el.getBoundingClientRect()
          const tag = document.querySelector('.dive__arrive')
          const dive = document.querySelector('.dive')
          if (tag === null || dive === null) return null
          const t = box(tag)
          const d = box(dive)
          const covered = Array.from(document.querySelectorAll('.dive__stop')).filter((s) => {
            const b = box(s)
            return b.left < t.right && b.right > t.left && b.top < t.bottom && b.bottom > t.top
          }).length
          return { covered, stops: document.querySelectorAll('.dive__stop').length, inside: t.top >= d.top && t.bottom <= d.bottom }
        })
        expect(geometry, `round ${i + 1}: the tag is drawn`).not.toBeNull()
        expect(geometry?.stops, `round ${i + 1}: one stop per round played`).toBe(i + 1)
        expect(geometry?.covered, `round ${i + 1}: stops under the tag`).toBe(0)
        expect(geometry?.inside, `round ${i + 1}: the tag is inside the window`).toBe(true)
      }
      await clickNext(page)
    }
  })

  test('with reduced motion nothing carries and nothing animates', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await exceptionalThenNext(page)
    await expect(byId(page, 'answer-input')).toBeFocused()
    expect(await page.evaluate(() => document.getAnimations().map((a) => (a as CSSAnimation).animationName ?? a.id))).toEqual([])
  })
})

test('both labels fit at the lower edge of the dive window before and after the first plunge', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 1280, height: 800 })
  await startNewGame(page)

  const plates = page.locator('.dive__plate')
  const name = plates.filter({ hasText: 'Lantern Dark' })
  const depth = plates.filter({ hasText: '1,000 m' })
  await expect(name).toBeInViewport({ ratio: 1 })
  await expect(depth).toBeInViewport({ ratio: 1 })

  await playRound(page, { kind: 'answer', tier: 'familiar' }, 0)
  await page.setViewportSize({ width: 1280, height: 720 })
  await expect(name).toBeInViewport({ ratio: 1 })
  await expect(depth).toBeInViewport({ ratio: 1 })
})

test('the dive stays clear of the controls in landscape and fits after the keyboard opens', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 568, height: 320 })
  await startNewGame(page)

  const dive = page.locator('.dive')
  await expect(dive).toBeInViewport({ ratio: 1 })
  const panel = await boundingBoxOf(dive, 'dive')
  for (const id of ['answer-input', 'submit', 'skip']) {
    const box = await boundingBoxOf(byId(page, id), id)
    expect(box.x + box.width, id).toBeLessThanOrEqual(panel.x)
  }

  await playRound(page, { kind: 'answer', tier: 'exceptional' }, 0)
  for (const [width, height] of [[568, 320], [390, 400], [360, 400]] as const) {
    await page.setViewportSize({ width, height })
    await expect(byId(page, 'next')).toBeInViewport({ ratio: 1 })
    await expect(dive).toBeInViewport({ ratio: 1 })
    await expect(page.locator('.dive__arrive')).toBeInViewport({ ratio: 1 })
  }
})

test('the keyboard-height result fits the whole dive window with every category’s longest answer', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 464 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await startNewGame(page)
  do {
    const question = await currentQuestion(page)
    const longest = question.answers.reduce((a, b) => (b.displayName.length > a.displayName.length ? b : a))
    await submitAnswer(page, longest.displayName)
    await expectRecognized(page, longest.displayName, longest.points, longest.tier)
    await expect(page.locator('.dive'), question.prompt).toBeInViewport({ ratio: 1 })
    await expect(page.locator('.dive__arrive')).toBeInViewport({ ratio: 1 })
  } while ((await clickNext(page)) === 'round')
})

test('on the shortest phones Next and the whole dive window fit with every category’s longest answer', async ({ page }) => {
  test.slow()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  for (const question of loadQuestions()) {
    await page.setViewportSize({ width: 568, height: 320 })
    await startWithQuestion(page, question)
    const longest = question.answers.reduce((a, b) => (b.displayName.length > a.displayName.length ? b : a))
    await submitAnswer(page, longest.displayName)
    await expectRecognized(page, longest.displayName, longest.points, longest.tier)
    for (const [width, height] of [[568, 320], [360, 400]] as const) {
      await page.setViewportSize({ width, height })
      const at = `${question.id} at ${width}x${height}`
      await expect(byId(page, 'next'), at).toBeInViewport({ ratio: 1 })
      await expect(page.locator('.dive'), at).toBeInViewport({ ratio: 1 })
      await expect(page.locator('.dive__arrive'), at).toBeInViewport({ ratio: 1 })
    }
  }
})

test('on the shortest phones a corrected long film title still leaves Next and the whole dive window on the screen', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 568, height: 320 })
  await startWithQuestion(page, questionById('best-picture-winners'))
  const question = await currentQuestion(page)
  const longest = question.answers.reduce((a, b) => (b.displayName.length > a.displayName.length ? b : a)).displayName
  // Drop a letter from inside its first word of five letters or more.
  const at = longest.search(/[a-z]{5}/) + 2
  await submitAnswer(page, longest.slice(0, at) + longest.slice(at + 1))
  await expect(page.locator('.result--corrected')).toBeVisible()
  for (const [width, height] of [[568, 320], [360, 400], [390, 400]] as const) {
    await page.setViewportSize({ width, height })
    await expect(byId(page, 'next'), `${width}x${height}`).toBeInViewport({ ratio: 1 })
    await expect(page.locator('.dive'), `${width}x${height}`).toBeInViewport({ ratio: 1 })
    await expect(page.locator('.dive__arrive'), `${width}x${height}`).toBeInViewport({ ratio: 1 })
  }
})
