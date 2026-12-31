import { expect, test, type Page } from '@playwright/test'
import { boundingBoxOf } from './helpers'

interface StudyCard {
  question: string
  answer: string
}

const CARDS: readonly StudyCard[] = [
  { question: 'Which planet is known as the Red Planet?', answer: 'Mars' },
  { question: 'How many sides does a triangle have?', answer: 'Three' },
]

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const setCard = (page: Page, title: string) => page.getByRole('article', { name: title, exact: true })

async function createSet(page: Page, title: string, cards: readonly StudyCard[] = CARDS): Promise<void> {
  await button(page, 'Create a set').click()
  await page.getByLabel('Set title', { exact: true }).fill(title)
  for (const [index, card] of cards.entries()) {
    if (index > 0) await button(page, 'Add question').click()
    await page.getByLabel(`Question ${index + 1}`, { exact: true }).fill(card.question)
    await page.getByLabel(`Answer ${index + 1}`, { exact: true }).fill(card.answer)
  }
  await button(page, 'Save set').click()
  await expect(page.getByRole('heading', { name: 'Your study sets', exact: true })).toBeVisible()
  await expect(setCard(page, title)).toBeVisible()
}

async function expectMobileLayout(page: Page): Promise<void> {
  const size = await page.evaluate(() => ({ content: document.documentElement.scrollWidth, viewport: window.innerWidth }))
  expect(size.content, 'the study page has no horizontal overflow').toBeLessThanOrEqual(size.viewport)
  const controls = page.locator('button:visible, a:visible')
  expect(await controls.count()).toBeGreaterThan(0)
  for (const control of await controls.all()) {
    const label = (await control.textContent())?.trim() || 'control'
    const box = await boundingBoxOf(control, label)
    expect(box.width, `${label}: target width`).toBeGreaterThanOrEqual(44)
    expect(box.height, `${label}: target height`).toBeGreaterThanOrEqual(44)
    expect(box.x, `${label}: left edge`).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width, `${label}: right edge`).toBeLessThanOrEqual(size.viewport)
  }
}

test.use({ reducedMotion: 'reduce' })

test('a student creates and edits a local set, keeps it after reload, and returns through Offbeat home', async ({ page }) => {
  const requests: string[] = []
  page.on('request', (request) => {
    if (['fetch', 'xhr'].includes(request.resourceType())) requests.push(`${request.method()} ${request.url()}`)
  })
  await page.goto('/')
  await page.getByRole('link', { name: 'Study your own questions', exact: true }).click()
  await expect(page).toHaveURL(/\/study\/$/)
  await createSet(page, 'My first set')

  await setCard(page, 'My first set').getByRole('button', { name: 'Edit', exact: true }).click()
  await page.getByLabel('Answer 1', { exact: true }).fill('An unsaved change')
  page.once('dialog', (dialog) => dialog.accept())
  await button(page, 'Cancel').click()
  await setCard(page, 'My first set').getByRole('button', { name: 'Edit', exact: true }).click()
  await expect(page.getByLabel('Answer 1', { exact: true })).toHaveValue(CARDS[0]!.answer)
  await page.getByLabel('Set title', { exact: true }).fill('My revised set')
  await page.getByLabel('Answer 1', { exact: true }).fill('The planet Mars')
  await button(page, 'Save set').click()
  await page.reload()
  await expect(setCard(page, 'My revised set')).toBeVisible()
  await expect(setCard(page, 'My first set')).toHaveCount(0)
  await setCard(page, 'My revised set').getByRole('button', { name: 'Edit', exact: true }).click()
  await expect(page.getByLabel('Set title', { exact: true })).toHaveValue('My revised set')
  await expect(page.getByLabel('Answer 1', { exact: true })).toHaveValue('The planet Mars')
  await expect(page.getByLabel('Question 2', { exact: true })).toHaveValue(CARDS[1]!.question)
  await expect(page.getByLabel('Answer 2', { exact: true })).toHaveValue(CARDS[1]!.answer)
  await button(page, 'Cancel').click()

  await page.getByRole('link', { name: 'Offbeat home', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Offbeat', exact: true })).toBeVisible()
  await page.getByRole('link', { name: 'Study your own questions', exact: true }).click()
  await expect(setCard(page, 'My revised set')).toBeVisible()
  expect(requests, 'editing and saving study sets makes no fetch/XHR requests').toEqual([])
})

test('revealing and self-rating two cards saves a difficult-only review across reloads', async ({ page }) => {
  await page.goto('/study/')
  await createSet(page, 'Daily review')
  await setCard(page, 'Daily review').getByRole('button', { name: 'Study all', exact: true }).click()
  const seen = new Set<string>()
  for (let index = 0; index < CARDS.length; index++) {
    const first = page.getByText(CARDS[0]!.question, { exact: true })
    const second = page.getByText(CARDS[1]!.question, { exact: true })
    await expect(first.or(second)).toBeVisible()
    const card = (await first.isVisible()) ? CARDS[0]! : CARDS[1]!
    expect(seen.has(card.question), 'each question appears once in the session').toBe(false)
    seen.add(card.question)
    await expect(page.getByText(card.answer, { exact: true })).toHaveCount(0)
    await page.getByLabel('Your answer', { exact: true }).fill('My recalled answer')
    await button(page, 'Show answer').click()
    await expect(page.getByRole('heading', { name: 'Answer', exact: true })).toBeVisible()
    await expect(page.getByText(card.answer, { exact: true })).toBeVisible()
    await button(page, card.question === CARDS[0]!.question ? 'Study again' : 'Got it').click()
  }
  expect(seen.size).toBe(2)
  await expect(page.getByRole('heading', { name: 'Session complete', exact: true })).toBeVisible()
  await button(page, 'Back to my sets').click()
  await page.reload()

  await setCard(page, 'Daily review').getByRole('button', { name: 'Review difficult', exact: true }).click()
  await expect(page.getByText(CARDS[0]!.question, { exact: true })).toBeVisible()
  await expect(page.getByText(CARDS[1]!.question, { exact: true })).toHaveCount(0)
  await button(page, 'Show answer').click()
  await expect(page.getByText(CARDS[0]!.answer, { exact: true })).toBeVisible()
  await button(page, 'Got it').click()
  await expect(page.getByRole('heading', { name: 'Session complete', exact: true })).toBeVisible()
  await button(page, 'Back to my sets').click()
  await expect(setCard(page, 'Daily review').getByRole('button', { name: 'Review difficult', exact: true })).toBeDisabled()
})

test('a downloaded JSON set can be imported after the local copy is deleted', async ({ page }) => {
  await page.goto('/study/')
  await createSet(page, 'Portable science set')
  const downloadReady = page.waitForEvent('download')
  await setCard(page, 'Portable science set').getByRole('button', { name: 'Download', exact: true }).click()
  const download = await downloadReady
  expect(download.suggestedFilename()).toMatch(/\.json$/)
  const stream = await download.createReadStream()
  if (stream === null) throw new Error('The study-set download has no readable data')
  const chunks: Buffer[] = []
  for await (const chunk of stream) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
  const data = Buffer.concat(chunks)
  const exported = data.toString('utf8')
  expect(() => JSON.parse(exported)).not.toThrow()
  for (const value of ['Portable science set', ...CARDS.flatMap((card) => [card.question, card.answer])]) {
    expect(exported).toContain(value)
  }

  page.once('dialog', (dialog) => dialog.accept())
  await setCard(page, 'Portable science set').getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(setCard(page, 'Portable science set')).toHaveCount(0)
  await page.reload()
  await expect(setCard(page, 'Portable science set')).toHaveCount(0)
  await page.getByLabel('Import a set', { exact: true }).setInputFiles({
    name: download.suggestedFilename(),
    mimeType: 'application/json',
    buffer: data,
  })
  await expect(setCard(page, 'Portable science set')).toBeVisible()
  await setCard(page, 'Portable science set').getByRole('button', { name: 'Edit', exact: true }).click()
  for (const [index, card] of CARDS.entries()) {
    await expect(page.getByLabel(`Question ${index + 1}`, { exact: true })).toHaveValue(card.question)
    await expect(page.getByLabel(`Answer ${index + 1}`, { exact: true })).toHaveValue(card.answer)
  }
  await button(page, 'Cancel').click()
  await page.reload()
  await expect(setCard(page, 'Portable science set')).toBeVisible()
})

test('the library, editor, and review fit a 320px mobile screen with 44px controls', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile-chromium', 'Mobile study layout')
  await page.setViewportSize({ width: 320, height: 844 })
  await page.goto('/study/')
  await expectMobileLayout(page)
  await createSet(page, 'A long study-set title that must wrap on a narrow screen')
  await expectMobileLayout(page)
  await setCard(page, 'A long study-set title that must wrap on a narrow screen').getByRole('button', { name: 'Edit', exact: true }).click()
  await expectMobileLayout(page)
  await button(page, 'Cancel').click()
  await setCard(page, 'A long study-set title that must wrap on a narrow screen').getByRole('button', { name: 'Study all', exact: true }).click()
  await expectMobileLayout(page)
  await button(page, 'Show answer').click()
  await expectMobileLayout(page)
})
