// Smoke test: one complete practice game in each configured project, with
// screenshots of the four screens. The full end-to-end suite lives elsewhere.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from '@playwright/test'
import type { Page, TestInfo } from '@playwright/test'

interface Answer {
  displayName: string
  tier: string
  points: number
}
interface Question {
  id: string
  prompt: string
  answers: Answer[]
}

// The practice game shuffles the questions, so inputs are chosen by prompt from the real content files.
const QUESTIONS_DIR = fileURLToPath(new URL('../src/content/questions/', import.meta.url))
const SCREENSHOTS_DIR = fileURLToPath(new URL('./screenshots/', import.meta.url))
const ROUNDS = 7
const UNKNOWN_ANSWER = 'zzzz not a thing'
/** Next ignores a press within this many ms of the result appearing (so a double Enter cannot skip it). */
const NEXT_GUARD_MS = 300

const byPrompt = new Map<string, Question>()
for (const file of fs.readdirSync(QUESTIONS_DIR)) {
  if (!file.endsWith('.json')) continue
  const question = JSON.parse(fs.readFileSync(path.join(QUESTIONS_DIR, file), 'utf8')) as Question
  byPrompt.set(question.prompt, question)
}

type Step = { kind: 'answer'; tier: string } | { kind: 'skip' } | { kind: 'unknown' }
const PLAN: readonly Step[] = [
  { kind: 'answer', tier: 'familiar' },
  { kind: 'answer', tier: 'exceptional' },
  { kind: 'skip' },
  { kind: 'answer', tier: 'uncommon' },
  { kind: 'unknown' },
  { kind: 'answer', tier: 'obscure' },
  { kind: 'answer', tier: 'less-obvious' },
]

function firstNumber(text: string): number {
  const match = text.match(/-?\d+/)
  if (match === null) throw new Error(`No number in ${JSON.stringify(text)}`)
  return Number(match[0])
}

async function shoot(page: Page, testInfo: TestInfo, screen: string): Promise<string> {
  fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true })
  const file = path.join(SCREENSHOTS_DIR, `${testInfo.project.name}-${screen}.png`)
  await page.screenshot({ path: file, fullPage: true })
  return file
}

/** Prompt, timer, input and Submit must sit in the top 55% of the viewport; nothing may scroll sideways. */
async function expectRoundLayout(page: Page) {
  const viewport = page.viewportSize()
  expect(viewport).not.toBeNull()
  const limit = viewport!.height * 0.55
  for (const id of ['prompt', 'timer', 'answer-input', 'submit']) {
    const box = await page.getByTestId(id).boundingBox()
    expect(box, `${id} has a bounding box`).not.toBeNull()
    expect(box!.y + box!.height, `${id} bottom edge within 55% of ${viewport!.height}`).toBeLessThanOrEqual(limit)
  }
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow, 'no horizontal scroll').toBeLessThanOrEqual(0)
}

/** Screenshot the current screen in the designed-for dark scheme and once more in the light scheme. */
async function shootBothSchemes(page: Page, testInfo: TestInfo, screen: string) {
  await shoot(page, testInfo, screen)
  await page.emulateMedia({ colorScheme: 'light' })
  await shoot(page, testInfo, `${screen}-light`)
  await page.emulateMedia({ colorScheme: 'dark' })
}

test('plays a complete practice game through to the summary', async ({ page }, testInfo) => {
  // Dark is the scheme the identity is designed around; the light variant is captured alongside.
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto('/')
  await expect(page.getByTestId('start')).toBeVisible()
  await expect(page).toHaveTitle('Offbeat')
  await shootBothSchemes(page, testInfo, 'start')
  await page.getByTestId('start').click()

  const shownPoints: number[] = []
  let expectedTotal = 0

  for (let i = 0; i < ROUNDS; i++) {
    await expect(page.getByTestId('round-counter')).toHaveText(`Round ${i + 1} of ${ROUNDS}`)
    await expect(page).toHaveTitle(`Round ${i + 1} of ${ROUNDS} - Offbeat`)
    const prompt = ((await page.getByTestId('prompt').textContent()) ?? '').trim()
    const question = byPrompt.get(prompt)
    expect(question, `prompt is one of the content files: ${prompt}`).toBeDefined()
    await expect(page.getByTestId('timer')).toHaveText(/\d+ s/)

    if (i === 0) await expectRoundLayout(page)
    if (i === 1) await shootBothSchemes(page, testInfo, 'round')

    const step = PLAN[i]
    if (step === undefined) throw new Error('plan too short')
    if (step.kind === 'skip') {
      await page.getByTestId('skip').click()
      await expect(page.getByTestId('result-outcome')).toHaveText('Skipped')
    } else if (step.kind === 'unknown') {
      await page.getByTestId('answer-input').fill(UNKNOWN_ANSWER)
      await page.getByTestId('submit').click()
      await expect(page.getByTestId('result-outcome')).toHaveText('Not in our answer bank')
      await expect(page.getByTestId('result')).toContainText(UNKNOWN_ANSWER)
    } else {
      const answer = question!.answers.find((a) => a.tier === step.tier)
      expect(answer, `${question!.id} has a ${step.tier} answer`).toBeDefined()
      await page.getByTestId('answer-input').fill(answer!.displayName)
      await page.getByTestId('submit').click()
      await expect(page.getByTestId('result-outcome')).toHaveText(answer!.displayName)
      expectedTotal += answer!.points
    }

    const points = firstNumber(await page.getByTestId('result-points').innerText())
    shownPoints.push(points)
    if (step.kind === 'answer') {
      expect(points).toBeGreaterThan(0)
    } else {
      expect(points).toBe(0)
    }
    await expect(page.getByTestId('result')).not.toContainText(/wrong/i)

    if (i === 1) await shoot(page, testInfo, 'result')

    const next = page.getByTestId('next')
    await expect(next).toHaveText(i === ROUNDS - 1 ? 'See results' : 'Next')
    await expect(next).toBeFocused()
    await page.waitForTimeout(NEXT_GUARD_MS + 50) // the result has just appeared; an earlier press is ignored
    await next.click()
  }

  await expect(page.getByTestId('total')).toBeVisible()
  await expect(page).toHaveTitle('Results - Offbeat')
  const total = firstNumber(await page.getByTestId('total').innerText())
  await expect(page.getByTestId('recap-row')).toHaveCount(ROUNDS)
  const recapPoints = (await page.getByTestId('recap-points').allInnerTexts()).map(firstNumber)
  expect(recapPoints).toEqual(shownPoints)
  expect(total).toBe(recapPoints.reduce((sum, p) => sum + p, 0))
  expect(total).toBe(expectedTotal)
  await expect(page.getByTestId('copy-results')).toBeVisible()
  await expect(page.getByTestId('play-again')).toBeVisible()

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow, 'no horizontal scroll on the summary').toBeLessThanOrEqual(0)
  await shootBothSchemes(page, testInfo, 'summary')
})

test('a reload during a round drops the player straight back into it', async ({ page }) => {
  await page.goto('/')
  await page.getByTestId('start').click()
  await expect(page.getByTestId('timer')).toHaveText(/\d+ s/)
  const prompt = ((await page.getByTestId('prompt').textContent()) ?? '').trim()
  await page.waitForTimeout(3_000)
  await page.reload()

  // No Resume card: the same prompt, the saved deadline (so at most 22 s), the input focused.
  await expect(page.getByTestId('prompt')).toHaveText(prompt)
  await expect(page.getByTestId('resume')).toHaveCount(0)
  await expect(page.getByTestId('round-counter')).toHaveText(`Round 1 of ${ROUNDS}`)
  const remaining = firstNumber(await page.getByTestId('timer').innerText())
  expect(remaining, 'remaining seconds right after the reload').toBeLessThanOrEqual(22)
  expect(remaining).toBeGreaterThan(0)
  await expect(page.getByTestId('answer-input')).toBeFocused()

  // The round continues and can be finished.
  await page.getByTestId('skip').click()
  await expect(page.getByTestId('result-outcome')).toHaveText('Skipped')
  await expect(page.getByTestId('next')).toBeFocused()
})
