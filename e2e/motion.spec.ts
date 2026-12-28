// Test plan #13 (reduced motion): with prefers-reduced-motion: reduce nothing animates, on the start
// screen, a round in play, a result and the summary (docs/UI_BRIEF.md 8).
import { expect, test } from '@playwright/test'
import {
  MIXED_GAME,
  byId,
  expectRecognized,
  openFresh,
  pickAnswer,
  playGame,
  questionForPrompt,
  readTimerSeconds,
  sampleRunningAnimations,
  startNewGame,
  submitAnswer,
} from './helpers'

test.describe('reduced motion (plan #13)', () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
  })

  test('on a round screen no CSS animation, transition or web animation is running, while the timer still counts down', async ({ page }) => {
    await startNewGame(page)
    expect(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches), 'media emulation is active').toBe(true)

    const running = await sampleRunningAnimations(page)
    expect(running, 'animations seen on the round screen (document.getAnimations())').toEqual([])

    const first = await readTimerSeconds(page)
    await expect.poll(() => readTimerSeconds(page), { timeout: 5_000, message: 'the timer still updates' }).toBeLessThan(first)
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0)
  })

  test('after a result appears no animation is running (the new star and the result must not animate)', async ({ page }) => {
    const prompt = await startNewGame(page)
    const answer = pickAnswer(questionForPrompt(prompt))
    await submitAnswer(page, answer.displayName)
    await expectRecognized(page, answer.displayName, answer.points)

    const running = await sampleRunningAnimations(page)
    expect(running, 'animations seen after the result (document.getAnimations())').toEqual([])
  })

  test('on the start screen nothing animates, with the rules closed or open, and Bobbin is drawn at the surface', async ({ page }) => {
    await openFresh(page)
    expect(await sampleRunningAnimations(page), 'animations seen on the start screen').toEqual([])
    await expect(page.locator('.dive svg.bobbin'), 'Bobbin is drawn at rest').toBeVisible()

    await page.locator('.rules > summary').click()
    await expect(page.locator('.rules')).toHaveAttribute('open', '')
    expect(await sampleRunningAnimations(page), 'animations seen with the rules open').toEqual([])
  })

  test('on the summary nothing animates on the first visit or after a reload, and every part is drawn finished', async ({ page }) => {
    test.setTimeout(60_000)
    await startNewGame(page)
    await playGame(page, MIXED_GAME)

    const finished = async (when: string): Promise<void> => {
      expect(await sampleRunningAnimations(page), `animations seen on the summary (${when})`).toEqual([])
      await expect(page.locator('.dive--reveal, .divecard--reveal'), `no reveal classes (${when})`).toHaveCount(0)
      await expect(page.locator('.count__twin, .dive__ring'), `no count twin or ring (${when})`).toHaveCount(0)
      // Nothing is left invisible: the badge and every stop are at full opacity.
      const opacities = await page.locator('.divecard__title, .profile__stop').evaluateAll((els) => els.map((e) => getComputedStyle(e).opacity))
      expect(opacities.length, `the badge and seven stops (${when})`).toBe(8)
      expect(new Set(opacities), `all at opacity 1 (${when})`).toEqual(new Set(['1']))
    }
    await finished('first visit')
    await page.reload()
    await expect(byId(page, 'total')).toBeVisible()
    await finished('after a reload')
  })
})
