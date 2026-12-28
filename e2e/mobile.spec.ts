// Test plan #12 (mobile layout): Pixel 7 project only.
import { expect, test, type Page } from '@playwright/test'
import { ROUNDS_PER_GAME, boundingBoxOf, byId, clickNext, currentQuestion, expectRecognized, startNewGame, submitAnswer } from './helpers'

const MOBILE_PROJECT = 'mobile-chromium'
/** The round controls must sit inside the top 55% of the viewport so the keyboard never covers them. */
const TOP_FRACTION = 0.55
/** Minimum tap target, CSS px. */
const MIN_TAP_PX = 44
const ROUND_CONTROLS = ['prompt', 'timer', 'answer-input', 'submit', 'skip'] as const

async function expectRoundControlsInTopPortion(page: Page): Promise<void> {
  const viewport = page.viewportSize()
  if (viewport === null) throw new Error('This test needs a fixed viewport')
  const limit = viewport.height * TOP_FRACTION
  for (const id of ROUND_CONTROLS) {
    const box = await boundingBoxOf(byId(page, id), id)
    expect(box.y, `${id} top edge is on screen`).toBeGreaterThanOrEqual(0)
    expect(
      box.y + box.height,
      `${id} bottom edge within the top ${TOP_FRACTION * 100}% of ${viewport.width}x${viewport.height} (limit ${limit.toFixed(0)} px)`,
    ).toBeLessThanOrEqual(limit)
  }
}

async function expectNoHorizontalScroll(page: Page): Promise<void> {
  const [scrollWidth, innerWidth] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth])
  expect(scrollWidth, 'document.documentElement.scrollWidth <= window.innerWidth').toBeLessThanOrEqual(innerWidth)
}

async function expectTapTargets(page: Page): Promise<void> {
  const buttons = page.locator('button:visible')
  const count = await buttons.count()
  expect(count, 'visible buttons on the round screen').toBeGreaterThan(0)
  for (let i = 0; i < count; i++) {
    const button = buttons.nth(i)
    const label = ((await button.textContent()) ?? '').trim() || `button #${i + 1}`
    const box = await boundingBoxOf(button, label)
    expect(box.width, `"${label}" width`).toBeGreaterThanOrEqual(MIN_TAP_PX)
    expect(box.height, `"${label}" height`).toBeGreaterThanOrEqual(MIN_TAP_PX)
  }
  const input = await boundingBoxOf(byId(page, 'answer-input'), 'answer-input')
  expect(input.width, 'input width').toBeGreaterThanOrEqual(MIN_TAP_PX)
  expect(input.height, 'input height').toBeGreaterThanOrEqual(MIN_TAP_PX)
}

test.describe('mobile layout (plan #12)', () => {
  test.beforeEach(async ({}, testInfo) => {
    test.skip(testInfo.project.name !== MOBILE_PROJECT, 'Pixel 7 emulation only')
  })

  test('on the Pixel 7 the prompt, timer, input, Submit and Skip all sit in the top 55% of the viewport and nothing scrolls horizontally', async ({ page }) => {
    await startNewGame(page)
    await expectRoundControlsInTopPortion(page)
    await expectNoHorizontalScroll(page)
  })

  test('the scoring bars keep the 10:30:50:75:100 proportions at 320 px, from one left edge, with no horizontal scroll', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 })
    await page.goto('/')
    await page.getByText('How scoring works').click()
    const bars = await page.locator('.badge__bar').evaluateAll((els) => els.map((el) => el.getBoundingClientRect()).map(({ x, width }) => ({ x, width })))
    expect(bars).toHaveLength(5)
    const full = bars[4]?.width ?? 0
    expect(full).toBeGreaterThan(200)
    ;[10, 30, 50, 75, 100].forEach((points, i) => {
      expect(bars[i]?.x).toBe(bars[0]?.x)
      expect(Math.abs((bars[i]?.width ?? 0) - (full * points) / 100), `${points} pts`).toBeLessThan(0.1)
    })
    await expectNoHorizontalScroll(page)
  })

  test('with text at 200 % no tier name in the scoring ladder meets its points, at 320 and 390 px', async ({ page }) => {
    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 844 })
      await page.goto('/')
      await page.addStyleTag({ content: ':root { font-size: 32px !important; }' })
      await page.getByText('How scoring works').click()
      const gaps = await page.locator('.badge--bar').evaluateAll((rows) =>
        rows.map((row) => {
          const [name, points] = ['.badge__label', '.badge__points'].map((selector) => {
            const range = document.createRange()
            range.selectNodeContents(row.querySelector(selector) as Element)
            return range.getBoundingClientRect()
          })
          return (points?.left ?? 0) - (name?.right ?? 0)
        }),
      )
      expect(gaps).toHaveLength(5)
      for (const gap of gaps) expect(gap, `${width} px: ${gaps.join(', ')}`).toBeGreaterThanOrEqual(4)
      await expectNoHorizontalScroll(page)
    }
  })

  test('on the Pixel 7 every visible button and the input are at least 44x44 CSS px', async ({ page }) => {
    await startNewGame(page)
    await expectTapTargets(page)
  })

  test.describe('at the 390x844 viewport from the brief', () => {
    test.use({ viewport: { width: 390, height: 844 } })

    test('the round controls still sit in the top 55% and nothing scrolls horizontally', async ({ page }) => {
      await startNewGame(page)
      await expectRoundControlsInTopPortion(page)
      await expectNoHorizontalScroll(page)
    })
  })

  test('at 320 px wide nothing scrolls horizontally on the start screen or a round', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 })
    await page.goto('/')
    await expectNoHorizontalScroll(page)
    await startNewGame(page)
    await expectNoHorizontalScroll(page)
  })

  test('while a round is in play, elementFromPoint at the centre of the input and of Submit returns them: the dive window is never under the controls', async ({ page }) => {
    await startNewGame(page)
    await byId(page, 'answer-input').fill('a')
    for (const id of ['answer-input', 'submit'] as const) {
      const hit = await byId(page, id).evaluate((el) => {
        const r = el.getBoundingClientRect()
        const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
        return at === el
      })
      expect(hit, `elementFromPoint at the centre of ${id}`).toBe(true)
    }
  })

  test('answering every round with the longest name of its category, Next lands exactly where Submit was', async ({ page }) => {
    test.setTimeout(60_000)
    await startNewGame(page)
    for (let index = 0; index < ROUNDS_PER_GAME; index++) {
      const question = await currentQuestion(page)
      const longest = question.answers.reduce((a, b) => (b.displayName.length > a.displayName.length ? b : a))
      const submitTop = await byId(page, 'submit').evaluate((el) => el.getBoundingClientRect().top)
      await submitAnswer(page, longest.displayName)
      await expectRecognized(page, longest.displayName, longest.points)
      const nextTop = await byId(page, 'next').evaluate((el) => el.getBoundingClientRect().top)
      expect(nextTop, `round ${index + 1} (${longest.displayName}): Next's top equals Submit's`).toBeCloseTo(submitTop, 0)
      await clickNext(page)
    }
  })
})
