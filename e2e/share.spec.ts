// Test plan #11 (share text): Copy results with a stubbed clipboard.
import { expect, test } from '@playwright/test'
import {
  COPY,
  MIXED_GAME,
  ROUNDS_PER_GAME,
  SHARE_TITLE,
  TIER_GLYPHS,
  ZERO_GLYPH,
  allPrompts,
  byId,
  expectedGlyphLine,
  installClipboardStub,
  playGame,
  readCopied,
  readTotal,
  startNewGame,
} from './helpers'

test.describe('share text (plan #11)', () => {
  test('a small phone shows the full dive profile and both summary actions without scrolling', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await startNewGame(page)
    await playGame(page, MIXED_GAME)

    await expect(page.getByRole('heading', { name: 'Game complete' })).toBeInViewport({ ratio: 1 })
    await expect(page.getByRole('img', { name: /^Dive profile/ })).toBeInViewport({ ratio: 1 })
    await expect(byId(page, 'copy-results')).toBeInViewport({ ratio: 1 })
    await expect(byId(page, 'play-again')).toBeInViewport({ ratio: 1 })
    expect(await page.evaluate(() => window.scrollY)).toBe(0)
  })

  test('a small phone still shows both actions when the goal line names the answer that would have reached the next zone', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await startNewGame(page)
    await playGame(page, [
      { kind: 'answer', tier: 'exceptional' },
      { kind: 'answer', tier: 'exceptional' },
      { kind: 'skip' },
      { kind: 'skip' },
      { kind: 'skip' },
      { kind: 'skip' },
      { kind: 'skip' },
    ])
    await expect(page.locator('.divecard__next')).toHaveText('500 m short of The Quiet. Uncommon in round 3 would have reached it.')
    // The heights around the short-phone limit (799 px) are checked on the widest phone, whose full layout is the tallest.
    for (const size of [{ width: 320, height: 568 }, { width: 360, height: 740 }, { width: 390, height: 780 }, { width: 412, height: 790 }, { width: 412, height: 800 }]) {
      await page.setViewportSize(size)
      await expect(page.getByRole('img', { name: /^Dive profile/ })).toBeInViewport({ ratio: 1 })
      await expect(byId(page, 'copy-results')).toBeInViewport({ ratio: 1 })
      await expect(byId(page, 'play-again')).toBeInViewport({ ratio: 1 })
      expect(await page.evaluate(() => window.scrollY)).toBe(0)
    }
  })

  test('a failed copy retry reveals the whole textarea and keeps the manual copy instructions', async ({ page }) => {
    test.setTimeout(60_000)
    await page.setViewportSize({ width: 390, height: 844 })
    await page.clock.install()
    await installClipboardStub(page)
    await startNewGame(page)
    await playGame(page, MIXED_GAME)

    const button = byId(page, 'copy-results')
    await button.click()
    await expect(button).toHaveText('Copied')
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', { value: undefined })
      document.execCommand = () => false
    })
    await button.click()
    const area = byId(page, 'share-text')
    await expect(area).toBeFocused()
    await expect(area).toBeInViewport({ ratio: 1 })

    // The previous success timer must not clear the instructions for manual copying.
    await page.clock.fastForward(2_000)
    await expect(button).toHaveText('Copy failed. Select the text below')
    await expect(page.locator('#share-status')).toHaveText('Copy failed. Select the text below.')
  })

  test('Copy results writes a three-line, spoiler-free summary (title, "<total> pts", seven glyphs) to the clipboard and shows "Copied"', async ({ page }) => {
    test.setTimeout(60_000)
    await installClipboardStub(page)
    await startNewGame(page)
    const records = await playGame(page, MIXED_GAME)
    const total = await readTotal(page)

    await byId(page, 'copy-results').click()
    await expect(page.getByText(COPY.copied).first(), 'the "Copied" confirmation').toBeVisible()
    await expect.poll(() => readCopied(page), { message: 'navigator.clipboard.writeText was called' }).not.toBeNull()
    const text = (await readCopied(page)) ?? ''

    const lines = text.split('\n')
    expect(lines, 'exactly three lines').toHaveLength(3)
    const [title = '', pts = '', glyphs = ''] = lines

    expect(title, "line 1 is the engine's share title").toBe(SHARE_TITLE)
    expect(pts, 'line 2 is "<total> pts"').toMatch(/^\d+ pts$/)
    expect(pts).toBe(`${total} pts`)

    const glyphList = Array.from(glyphs)
    expect(glyphList, 'line 3 has exactly one glyph per round').toHaveLength(ROUNDS_PER_GAME)
    const known = new Set<string>([...Object.values(TIER_GLYPHS), ZERO_GLYPH])
    for (const glyph of glyphList) expect(known.has(glyph), `"${glyph}" is a tier glyph or the zero glyph`).toBe(true)
    expect(glyphs, 'glyphs follow the tiers reached, in play order').toBe(expectedGlyphLine(records))

    // Spoiler-free: no prompt, display name or typed text from this game.
    const forbidden = [
      ...allPrompts(),
      ...records.flatMap((r) => [r.displayName, r.submitted]).filter((s): s is string => s !== null),
    ]
    for (const spoiler of forbidden) expect(text, `share text must not contain "${spoiler}"`).not.toContain(spoiler)
  })
})
