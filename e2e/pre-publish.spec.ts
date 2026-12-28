// Layout and saved-game faults found by the check before publishing: each test is one of them.
import { expect, test } from '@playwright/test'
import {
  STORAGE_KEY,
  TIERS,
  boundingBoxOf,
  byId,
  expectRecognized,
  expectRoundScreen,
  loadQuestions,
  openFresh,
  pickAnswer,
  playRound,
  presidentsQuestion,
  startNewGame,
  startWithQuestion,
  submitAnswer,
} from './helpers'

test('the depth line never touches the badge, the score or the verdict on the first scoring answer', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const question = presidentsQuestion()
  for (const tier of TIERS) {
    await page.setViewportSize({ width: 1280, height: 800 })
    await startWithQuestion(page, question)
    const answer = pickAnswer(question, tier)
    await submitAnswer(page, answer.displayName)
    await expectRecognized(page, answer.displayName, answer.points, tier)
    for (const [width, height] of [[640, 900], [768, 1024], [900, 700], [1280, 800], [1920, 1080]] as const) {
      await page.setViewportSize({ width, height })
      // The drawn text, not its box: a line that cannot wrap spills out of a box that still fits.
      const line = await page.locator('.result__dive').evaluate((el) => {
        const range = document.createRange()
        range.selectNodeContents(el)
        const { x, y, width, height } = range.getBoundingClientRect()
        return { x, y, width, height }
      })
      const card = await boundingBoxOf(page.locator('.result'), 'card')
      expect(line.x + line.width).toBeLessThanOrEqual(card.x + card.width)
      for (const selector of ['.result .badge', '.result__score', '.result__verdict', '.result__outcome']) {
        const box = await boundingBoxOf(page.locator(selector), selector)
        const apart =
          line.x + line.width <= box.x + 0.5 || box.x + box.width <= line.x + 0.5 || line.y + line.height <= box.y + 0.5 || box.y + box.height <= line.y + 0.5
        expect(apart, `${tier} at ${width}: ${selector}`).toBe(true)
      }
    }
  }
})

test('on the smallest landscape phone an Exceptional score stays on one line, clear of its verdict', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 568, height: 320 })
  await startNewGame(page)
  await playRound(page, { kind: 'answer', tier: 'exceptional' }, 0)
  const points = await boundingBoxOf(page.locator('.result__points'), 'points')
  const verdict = await boundingBoxOf(page.locator('.result__verdict'), 'verdict')
  expect(points.height).toBeLessThan(45)
  expect(points.x + points.width).toBeLessThanOrEqual(verdict.x)
})

test('the instrument row keeps its height at the default text size and grows with enlarged text', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await startNewGame(page)
  // Lantern Dark, the longest zone name.
  await playRound(page, { kind: 'answer', tier: 'exceptional' }, 0)
  const hud = page.locator('.hud')
  for (const [width, height, expected] of [[1280, 800, 56], [390, 844, 56], [390, 600, 48], [320, 568, 48], [360, 400, 44], [568, 320, 44]] as const) {
    await page.setViewportSize({ width, height })
    expect((await boundingBoxOf(hud, 'hud')).height, `${width}x${height}`).toBe(expected)
  }
  for (const size of ['24px', '32px']) {
    await page.evaluate((value) => { document.documentElement.style.fontSize = value }, size)
    for (const [width, height] of [[320, 568], [390, 844], [640, 400], [1280, 800]] as const) {
      await page.setViewportSize({ width, height })
      const counter = await boundingBoxOf(byId(page, 'round-counter'), 'counter')
      const zone = await boundingBoxOf(page.locator('.depth__zone'), 'zone')
      const prompt = await boundingBoxOf(byId(page, 'prompt'), 'prompt')
      const log = await boundingBoxOf(page.locator('.hud__log [role="img"]'), 'dive log')
      const over = log.x + log.width > zone.x + 0.5 && log.y < zone.y + zone.height - 0.5 && zone.y < log.y + log.height - 0.5
      expect(over, `${size} at ${width}: the zone name over the dive log`).toBe(false)
      expect(counter.y, `${size} at ${width}`).toBeGreaterThanOrEqual(0)
      expect(zone.y + zone.height, `${size} at ${width}`).toBeLessThanOrEqual(prompt.y)
    }
  }
})

test('Bobbin is whole in the shortest portrait windows', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 320, height: 568 })
  await startNewGame(page)
  await playRound(page, { kind: 'answer', tier: 'uncommon' }, 0)
  for (const [width, height] of [[320, 427], [320, 440], [340, 455], [320, 460], [360, 400]] as const) {
    await page.setViewportSize({ width, height })
    const dive = await boundingBoxOf(page.locator('.dive'), 'dive')
    const bobbin = await boundingBoxOf(page.locator('.dive__bobbin'), 'bobbin')
    expect(bobbin.y, `${width}x${height}`).toBeGreaterThanOrEqual(dive.y)
    expect(bobbin.y + bobbin.height, `${width}x${height}`).toBeLessThanOrEqual(dive.y + dive.height + 0.5)
  }
})

test('with forced colours the main button keeps an outline', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active' })
  await openFresh(page)
  expect(await byId(page, 'start').evaluate((el) => getComputedStyle(el).borderTopWidth)).toBe('2px')
})

test('with enlarged text on phones the score never prints over the verdict', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 390, height: 844 })
  await startNewGame(page)
  await playRound(page, { kind: 'answer', tier: 'exceptional' }, 0)
  for (const size of [16, 18, 20, 24, 28, 32]) {
    await page.evaluate((value) => { document.documentElement.style.fontSize = `${value}px` }, size)
    for (const width of [320, 360, 390, 430]) {
      await page.setViewportSize({ width, height: 844 })
      const over = await page.evaluate(() => {
        const rects = (selector: string) => {
          const range = document.createRange()
          range.selectNodeContents(document.querySelector(selector)!)
          return [...range.getClientRects()].filter((r) => r.width > 0)
        }
        const verdict = rects('.result__verdict')
        return rects('.result__points').some((a) => verdict.some((b) => a.right > b.left + 0.5 && b.right > a.left + 0.5 && a.bottom > b.top + 0.5 && b.bottom > a.top + 0.5))
      })
      expect(over, `${size}px text at ${width}`).toBe(false)
      const label = await page.locator('.result__eyebrow').evaluate((el) => {
        const range = document.createRange()
        range.selectNodeContents(el)
        return range.getBoundingClientRect().right
      })
      const badge = await boundingBoxOf(page.locator('.result .badge'), 'badge')
      expect(label, `${size}px text at ${width}: the label and the badge`).toBeLessThanOrEqual(badge.x + 0.5)
    }
  }
})

test('on a desktop Next lands exactly where Submit was, for every category’s longest name', async ({ page }) => {
  test.slow()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 1280, height: 800 })
  for (const question of loadQuestions()) {
    const longest = question.answers.reduce((a, b) => (b.displayName.length > a.displayName.length ? b : a))
    const best = question.answers.filter((a) => a.tier === 'exceptional').reduce((a, b) => (b.displayName.length > a.displayName.length ? b : a))
    for (const answer of new Set([longest, best])) {
      await startWithQuestion(page, question)
      const submit = await boundingBoxOf(byId(page, 'submit'), 'submit')
      // The 55 % rule of smoke.spec.ts, for every prompt instead of the one drawn there.
      await page.setViewportSize({ width: 1280, height: 720 })
      const low = await boundingBoxOf(byId(page, 'submit'), 'submit')
      expect(low.y + low.height, question.prompt).toBeLessThanOrEqual(0.55 * 720)
      await page.setViewportSize({ width: 1280, height: 800 })
      await submitAnswer(page, answer.displayName)
      const next = await boundingBoxOf(byId(page, 'next'), 'next')
      expect(Math.abs(next.y - submit.y), answer.displayName).toBeLessThan(0.6)
    }
  }
})

test('two tabs follow the same game through every round, and neither falls back to the start screen', async ({ page, context }) => {
  test.setTimeout(60_000)
  await startNewGame(page)
  const other = await context.newPage()
  await other.goto(page.url())
  await expectRoundScreen(other, 1)
  // Any start-screen button that appears in either tab, even for a moment, is counted.
  for (const tab of [page, other]) {
    await tab.evaluate(() => {
      const w = window as unknown as { fellBack: number }
      w.fellBack = 0
      new MutationObserver(() => {
        if (document.querySelector('[data-testid="resume"], [data-testid="start"]')) w.fellBack++
      }).observe(document.body, { childList: true, subtree: true })
    })
  }
  for (let round = 1; round <= 7; round++) {
    const [leads, follows] = round % 2 === 1 ? [page, other] : [other, page]
    await byId(leads, 'skip').click()
    await expect(byId(follows, 'next')).toBeVisible()
    await leads.waitForTimeout(350)
    await byId(leads, 'next').click()
    if (round < 7) for (const tab of [leads, follows]) await expectRoundScreen(tab, round + 1)
  }
  for (const tab of [page, other]) {
    await expect(byId(tab, 'play-again')).toBeVisible()
    expect(await tab.evaluate(() => (window as unknown as { fellBack: number }).fellBack)).toBe(0)
  }
  // A new game in one tab opens in the other.
  await byId(other, 'play-again').click()
  await expectRoundScreen(page, 1)
})

test('a tab leaves a save it does not understand alone', async ({ page, context }) => {
  await startNewGame(page)
  const old = await context.newPage()
  await old.goto(page.url())
  const newer = await page.evaluate((key) => {
    const changed = localStorage.getItem(key)!.replace(/"questionId":"[^"]+"/, '"questionId":"from-a-newer-version"')
    localStorage.setItem(key, changed)
    return changed
  }, STORAGE_KEY)
  await old.waitForTimeout(400)
  expect(await old.evaluate((key) => localStorage.getItem(key), STORAGE_KEY)).toBe(newer)
})
