// Shared helpers for the Offbeat end-to-end suite.
//
// Two halves:
//  1. The content table: the question files are read with node:fs at test
//     time and keyed by prompt, so tests follow the real content and never go
//     stale when answers, aliases or tiers change.
//  2. Page helpers written against docs/UI_BRIEF.md (data-testid hooks, copy,
//     storage key, 250 ms tick). Nothing here reads src/ui.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, type Locator, type Page } from '@playwright/test'
import { ROUNDS_PER_GAME, ROUND_MS, SUBMIT_GRACE_MS, TIERS, TIER_LABELS, TIER_POINTS } from '../src/engine/types'
import type { AnswerEntry, QuestionFile, Tier } from '../src/engine/types'
import { createAttempt } from '../src/engine/game'
import { serializeAttempt } from '../src/engine/storage'
import { SHARE_TITLE, TIER_GLYPHS, ZERO_GLYPH } from '../src/engine/share'

export { ROUNDS_PER_GAME, ROUND_MS, SHARE_TITLE, SUBMIT_GRACE_MS, TIERS, TIER_GLYPHS, TIER_LABELS, TIER_POINTS, ZERO_GLYPH }
export type { Tier }

// ---------------------------------------------------------------------------
// Contract constants (docs/UI_BRIEF.md)
// ---------------------------------------------------------------------------

/** The single localStorage key the interface uses. */
export const STORAGE_KEY = 'offbeat.attempt.v1'
/** The interface reads the clock this often while a round is active. */
export const TICK_MS = 250
/**
 * Next ignores activations within this many ms of the result appearing, so a second Enter
 * or a double tap cannot skip the result unseen. Tests wait it out before pressing Next.
 */
export const NEXT_GUARD_MS = 300
/** Text that is in no answer bank. */
export const UNKNOWN_ANSWER = 'zzzz not a thing'

/** Copy the tests depend on. Case-sensitive on purpose: the brief states the exact wording. */
export const COPY = {
  notInBank: /Not in our answer bank/,
  skipped: /Skipped/,
  timedOut: /Time['’]s up/,
  seeResults: /See results/,
  copied: /Copied/,
  roundCounter: (n: number): RegExp => new RegExp(`Round\\s+${n}\\s+of\\s+${ROUNDS_PER_GAME}`),
} as const

/** Deadline + 500 ms: inside the grace window (SUBMIT_GRACE_MS = 750). */
export const INSIDE_GRACE_MS = ROUND_MS + Math.min(500, SUBMIT_GRACE_MS - 1)
/** Deadline + 1000 ms: past the grace window. */
export const PAST_GRACE_MS = ROUND_MS + SUBMIT_GRACE_MS + 250

// ---------------------------------------------------------------------------
// Content table
// ---------------------------------------------------------------------------

export type { AnswerEntry, AmbiguousAlias } from '../src/engine/types'
export type Question = QuestionFile

const QUESTIONS_DIR = fileURLToPath(new URL('../src/content/questions/', import.meta.url))
let questionsCache: Question[] | undefined

/** Every question file, read from disk once per worker. */
export function loadQuestions(): Question[] {
  if (questionsCache !== undefined) return questionsCache
  const files = readdirSync(QUESTIONS_DIR)
    .filter((file) => file.endsWith('.json'))
    .sort()
  const questions = files.map((file) => {
    const parsed: unknown = JSON.parse(readFileSync(join(QUESTIONS_DIR, file), 'utf8'))
    return asQuestion(parsed, file)
  })
  if (questions.length < ROUNDS_PER_GAME) {
    throw new Error(`Expected at least ${ROUNDS_PER_GAME} question files in ${QUESTIONS_DIR}, found ${questions.length}`)
  }
  questionsCache = questions
  return questions
}

function asQuestion(value: unknown, file: string): Question {
  const q = value as Partial<Question> | null
  if (q === null || typeof q !== 'object' || typeof q.id !== 'string' || typeof q.prompt !== 'string' || !Array.isArray(q.answers)) {
    throw new Error(`${file} does not look like a question file (id, prompt and answers are required)`)
  }
  return q as Question
}

/** Collapse whitespace so rendered text and file text compare equal. */
export function normalizeText(text: string): string {
  return text.replace(/\s+/g, ' ').trim()
}

export function allPrompts(): string[] {
  return loadQuestions().map((q) => q.prompt)
}

export function questionForPrompt(prompt: string): Question {
  const wanted = normalizeText(prompt)
  const found = loadQuestions().find((q) => normalizeText(q.prompt) === wanted)
  if (found === undefined) {
    throw new Error(`No question file has the prompt "${prompt}". Known prompts:\n  ${allPrompts().join('\n  ')}`)
  }
  return found
}

export function questionById(id: string): Question {
  const found = loadQuestions().find((q) => q.id === id)
  if (found === undefined) throw new Error(`No question file has id "${id}"`)
  return found
}

/** The element question (test plan #2), by id with a fallback on the prompt wording. */
export function elementsQuestion(): Question {
  return loadQuestions().find((q) => q.id === 'chemical-elements') ?? loadQuestions().find((q) => /element/i.test(q.prompt)) ?? failNoQuestion('chemical element')
}

/** The presidents question (test plan #8), by id with a fallback on the prompt wording. */
export function presidentsQuestion(): Question {
  return loadQuestions().find((q) => q.id === 'us-presidents') ?? loadQuestions().find((q) => /president/i.test(q.prompt)) ?? failNoQuestion('U.S. president')
}

function failNoQuestion(what: string): never {
  throw new Error(`No question about "${what}" in the content files; known prompts:\n  ${allPrompts().join('\n  ')}`)
}

/** Tiers that occur in a question, rarest first. */
export function tiersOf(q: Question): Tier[] {
  const present = new Set(q.answers.map((a) => a.tier))
  return [...TIERS].reverse().filter((tier) => present.has(tier))
}

/** The first answer of the given tier (or the first answer at all). Deterministic, so failures reproduce. */
export function pickAnswer(q: Question, tier?: Tier): AnswerEntry {
  const pool = tier === undefined ? q.answers : q.answers.filter((a) => a.tier === tier)
  const answer = pool[0]
  if (answer === undefined) throw new Error(`Question "${q.id}" has no answer${tier === undefined ? '' : ` of tier "${tier}"`}`)
  return answer
}

/** Like pickAnswer, but falls back to any answer when the tier is absent from this question. */
export function pickAnswerPreferring(q: Question, tier: Tier | undefined): AnswerEntry {
  if (tier !== undefined && q.answers.some((a) => a.tier === tier)) return pickAnswer(q, tier)
  return pickAnswer(q)
}

export function answerByDisplayName(q: Question, displayName: string): AnswerEntry | undefined {
  const wanted = normalizeText(displayName).toLowerCase()
  return q.answers.find((a) => normalizeText(a.displayName).toLowerCase() === wanted)
}

/** The alias at `index` of the named answer (throws when the answer has fewer aliases). */
export function pickAlias(q: Question, displayName: string, index = 0): string {
  const answer = answerByDisplayName(q, displayName)
  if (answer === undefined) throw new Error(`Question "${q.id}" has no answer "${displayName}"`)
  const alias = answer.aliases[index]
  if (alias === undefined) throw new Error(`Answer "${displayName}" of "${q.id}" has no alias at index ${index}`)
  return alias
}

/** An answer with at least `minAliases` explicit aliases, preferring `preferredDisplayName` when it qualifies. */
export function pickAliasedAnswer(q: Question, preferredDisplayName: string, minAliases = 2): AnswerEntry {
  const preferred = answerByDisplayName(q, preferredDisplayName)
  if (preferred !== undefined && preferred.aliases.length >= minAliases) return preferred
  const fallback = q.answers.find((a) => a.aliases.length >= minAliases)
  if (fallback === undefined) throw new Error(`Question "${q.id}" has no answer with ${minAliases} aliases`)
  return fallback
}

export interface AmbiguousPick {
  /** The term to submit, exactly as listed in the content. */
  alias: string
  /** The hint the content provides (the engine generates one when this is undefined). */
  hint: string | undefined
  /** The answers the term could mean, in content order. */
  candidates: AnswerEntry[]
}

/** An ambiguous term of the question, preferring `preferredAlias` (case-insensitive) when the content lists it. */
export function pickAmbiguous(q: Question, preferredAlias?: string): AmbiguousPick {
  const list = q.ambiguousAliases ?? []
  const preferred =
    preferredAlias === undefined ? undefined : list.find((e) => e.alias.toLowerCase() === preferredAlias.toLowerCase())
  const entry = preferred ?? list[0]
  if (entry === undefined) throw new Error(`Question "${q.id}" lists no ambiguous aliases`)
  const candidates = entry.answerIds.map((id) => {
    const answer = q.answers.find((a) => a.id === id)
    if (answer === undefined) throw new Error(`Ambiguous alias "${entry.alias}" of "${q.id}" references unknown answer id "${id}"`)
    return answer
  })
  return { alias: entry.alias, hint: entry.hint, candidates }
}

/** The points the content promises for a display name. */
export function expectedPoints(q: Question, displayName: string): number {
  const answer = answerByDisplayName(q, displayName)
  if (answer === undefined) throw new Error(`Question "${q.id}" has no answer "${displayName}"`)
  return answer.points
}

// ---------------------------------------------------------------------------
// Parsing rendered text
// ---------------------------------------------------------------------------

/** "+50 pts" -> 50, "0 pts" -> 0. Without a unit, the last integer in the text. */
export function parsePoints(text: string): number {
  const withUnit = text.match(/([+-]?\d+)\s*p(?:ts?|oints?)\b/i)
  if (withUnit !== null) return Number(withUnit[1])
  const numbers = text.match(/[+-]?\d+/g)
  if (numbers === null || numbers.length === 0) throw new Error(`No points found in "${text}"`)
  return Number(numbers[numbers.length - 1])
}

/** "18 s" -> 18; a "0:18" style display is accepted as well. */
export function parseTimerSeconds(text: string): number {
  const clock = text.match(/(\d+)\s*:\s*(\d{1,2})/)
  if (clock !== null) return Number(clock[1]) * 60 + Number(clock[2])
  const n = text.match(/\d+/)
  if (n === null) throw new Error(`Timer text "${text}" has no number`)
  return Number(n[0])
}

// ---------------------------------------------------------------------------
// Page helpers
// ---------------------------------------------------------------------------

export function byId(page: Page, testId: string): Locator {
  return page.getByTestId(testId)
}

/** Text content of a locator, '' when it is not there within `timeout` (keeps expect.poll callbacks from hanging). */
export async function readText(locator: Locator, timeout = 2_000): Promise<string> {
  const text = await locator.textContent({ timeout }).catch(() => null)
  return text ?? ''
}

/** Load the app, wipe its saved game and reload, so the start screen shows "Play". */
export async function openFresh(page: Page): Promise<void> {
  await page.goto('/')
  await page.evaluate(() => {
    try {
      localStorage.clear()
    } catch {
      // Storage may be unavailable; the app must still show the start screen.
    }
  })
  await page.reload()
  await expect(byId(page, 'start')).toBeVisible()
}

/** Wait until a round is on screen and return its prompt. */
export async function expectRoundScreen(page: Page, roundNumber: number): Promise<string> {
  await expect(byId(page, 'round-counter')).toHaveText(COPY.roundCounter(roundNumber))
  await expect(byId(page, 'prompt')).toBeVisible()
  await expect(byId(page, 'answer-input')).toBeVisible()
  return readPrompt(page)
}

/** Fresh game from a cleared localStorage; resolves with the first prompt once round 1 of 7 is on screen. */
export async function startNewGame(page: Page): Promise<string> {
  await openFresh(page)
  await byId(page, 'start').click()
  return expectRoundScreen(page, 1)
}

export async function readPrompt(page: Page): Promise<string> {
  const text = await byId(page, 'prompt').textContent()
  return normalizeText(text ?? '')
}

export async function currentQuestion(page: Page): Promise<Question> {
  return questionForPrompt(await readPrompt(page))
}

export async function expectRoundCounter(page: Page, roundNumber: number): Promise<void> {
  await expect(byId(page, 'round-counter')).toHaveText(COPY.roundCounter(roundNumber))
}

export async function readTimerSeconds(page: Page): Promise<number> {
  const text = await byId(page, 'timer').textContent({ timeout: 5_000 })
  return parseTimerSeconds(text ?? '')
}

/** Type into the answer input and press the Submit button. */
export async function submitAnswer(page: Page, text: string): Promise<void> {
  const input = byId(page, 'answer-input')
  await input.fill(text)
  await byId(page, 'submit').click()
}

export async function skipRound(page: Page): Promise<void> {
  await byId(page, 'skip').click()
}

export async function readResultPoints(page: Page): Promise<number> {
  return parsePoints(await readText(byId(page, 'result-points')))
}

/** The result screen for a recognized answer: one result, the canonical display name, the points (and the tier label when given). */
export async function expectRecognized(page: Page, displayName: string, points: number, tier?: Tier): Promise<void> {
  await expect(byId(page, 'result')).toHaveCount(1)
  await expect(byId(page, 'result-outcome')).toContainText(displayName)
  await expect.poll(() => readResultPoints(page), { message: `points shown for "${displayName}"` }).toBe(points)
  if (tier !== undefined) await expect(byId(page, 'result')).toContainText(TIER_LABELS[tier])
}

/** The result screen for a zero-point outcome ("Not in our answer bank", "Skipped", "Time's up"). */
export async function expectZeroPointResult(page: Page, outcome: RegExp): Promise<void> {
  await expect(byId(page, 'result')).toHaveCount(1)
  await expect(byId(page, 'result-outcome')).toContainText(outcome)
  await expect.poll(() => readResultPoints(page), { message: `points shown for ${outcome}` }).toBe(0)
}

/** Press Next (or "See results") and report which screen follows. */
export async function clickNext(page: Page): Promise<'round' | 'summary'> {
  // The result has usually just appeared; Next ignores a press inside NEXT_GUARD_MS of that.
  await page.waitForTimeout(NEXT_GUARD_MS + 50)
  await byId(page, 'next').click()
  await expect(byId(page, 'result')).toHaveCount(0)
  await expect(byId(page, 'answer-input').or(byId(page, 'recap'))).toBeVisible()
  return (await byId(page, 'recap').count()) > 0 ? 'summary' : 'round'
}

export async function readTotal(page: Page): Promise<number> {
  await expect(byId(page, 'total')).toBeVisible()
  return parsePoints(await readText(byId(page, 'total'), 5_000))
}

/** A random draw may omit a specific category. Resume a fresh pending attempt with it first. */
export async function startWithQuestion(page: Page, first: Question): Promise<void> {
  const bank = [first, ...loadQuestions().filter((q) => q.id !== first.id)]
  const attempt = createAttempt(bank, { id: `test-${first.id}`, now: Date.now(), rng: () => 0.999_999 })
  await page.goto('/')
  await page.evaluate(([key, value]) => localStorage.setItem(key, value), [STORAGE_KEY, serializeAttempt(attempt)] as const)
  await page.reload()
  await byId(page, 'resume').click()
  expect(await expectRoundScreen(page, 1)).toBe(first.prompt)
}

// ---------------------------------------------------------------------------
// Playing rounds and whole games
// ---------------------------------------------------------------------------

export type Strategy =
  | { kind: 'answer'; tier?: Tier } // a recognized answer, of the tier when the question has one
  | { kind: 'unknown' } // text that is in no bank
  | { kind: 'skip' }

export interface RoundRecord {
  /** 0-based play order. */
  index: number
  prompt: string
  questionId: string
  strategy: Strategy
  /** What was typed, null for a skip. */
  submitted: string | null
  outcome: 'recognized' | 'unrecognized' | 'skipped'
  displayName: string | null
  tier: Tier | null
  /** What the content promises. */
  expectedPoints: number
  /** What the result screen showed (asserted equal to expectedPoints). */
  displayedPoints: number
}

/** Play the round on screen with `strategy` and verify its result screen. Leaves the result on screen (does not press Next). */
export async function playRound(page: Page, strategy: Strategy, index: number): Promise<RoundRecord> {
  const prompt = await readPrompt(page)
  const question = questionForPrompt(prompt)
  const base = { index, prompt, questionId: question.id, strategy }

  switch (strategy.kind) {
    case 'answer': {
      const answer = pickAnswerPreferring(question, strategy.tier)
      await submitAnswer(page, answer.displayName)
      await expectRecognized(page, answer.displayName, answer.points, answer.tier)
      return {
        ...base,
        submitted: answer.displayName,
        outcome: 'recognized',
        displayName: answer.displayName,
        tier: answer.tier,
        expectedPoints: answer.points,
        displayedPoints: await readResultPoints(page),
      }
    }
    case 'unknown': {
      await submitAnswer(page, UNKNOWN_ANSWER)
      await expectZeroPointResult(page, COPY.notInBank)
      return { ...base, submitted: UNKNOWN_ANSWER, outcome: 'unrecognized', displayName: null, tier: null, expectedPoints: 0, displayedPoints: 0 }
    }
    case 'skip': {
      await skipRound(page)
      await expectZeroPointResult(page, COPY.skipped)
      return { ...base, submitted: null, outcome: 'skipped', displayName: null, tier: null, expectedPoints: 0, displayedPoints: 0 }
    }
  }
}

/**
 * Play rounds `from` (0-based) through the last one, pressing Next after each.
 * Verifies the round counter, that the last round's button reads "See results",
 * and that the summary follows. Resolves with one record per round played.
 */
export async function playGame(page: Page, strategies: readonly Strategy[], from = 0): Promise<RoundRecord[]> {
  const records: RoundRecord[] = []
  for (let index = from; index < ROUNDS_PER_GAME; index++) {
    await expectRoundCounter(page, index + 1)
    const strategy = strategies[index - from] ?? { kind: 'answer' }
    records.push(await playRound(page, strategy, index))
    const last = index === ROUNDS_PER_GAME - 1
    if (last) await expect(byId(page, 'next')).toHaveText(COPY.seeResults)
    else await expect(byId(page, 'next')).not.toHaveText(COPY.seeResults)
    const screen = await clickNext(page)
    expect(screen, `screen after round ${index + 1}`).toBe(last ? 'summary' : 'round')
  }
  return records
}

/** A varied full game: five recognized answers across the tiers, one unknown answer, one skip. */
export const MIXED_GAME: readonly Strategy[] = [
  { kind: 'answer', tier: 'exceptional' },
  { kind: 'answer', tier: 'familiar' },
  { kind: 'unknown' },
  { kind: 'answer', tier: 'uncommon' },
  { kind: 'skip' },
  { kind: 'answer', tier: 'obscure' },
  { kind: 'answer', tier: 'less-obvious' },
]

export function sumDisplayedPoints(records: readonly RoundRecord[]): number {
  return records.reduce((sum, r) => sum + r.displayedPoints, 0)
}

/** The glyph line the engine's share text must produce for these rounds. */
export function expectedGlyphLine(records: readonly RoundRecord[]): string {
  return records.map((r) => (r.outcome === 'recognized' && r.tier !== null ? TIER_GLYPHS[r.tier] : ZERO_GLYPH)).join('')
}

/** Text content of every recap row, in DOM order. */
export async function readRecapRows(page: Page): Promise<string[]> {
  const rows = byId(page, 'recap-row')
  await expect(rows).toHaveCount(ROUNDS_PER_GAME)
  return (await rows.allTextContents()).map(normalizeText)
}

// ---------------------------------------------------------------------------
// Keyboard
// ---------------------------------------------------------------------------

/** Press Tab until the element with `testId` has focus (fails after `maxTabs` presses). */
export async function tabUntilFocused(page: Page, testId: string, maxTabs = 12): Promise<void> {
  const focused = (): Promise<boolean> =>
    page.evaluate((id) => document.activeElement?.getAttribute('data-testid') === id, testId)
  for (let i = 0; i < maxTabs; i++) {
    if (await focused()) return
    await page.keyboard.press('Tab')
  }
  await expect(byId(page, testId), `Tab never reached [data-testid="${testId}"] within ${maxTabs} presses`).toBeFocused()
}

/** Drop focus to the document body so Tab order can be exercised from the top. */
export async function blurActiveElement(page: Page): Promise<void> {
  await page.evaluate(() => {
    const active = document.activeElement
    if (active instanceof HTMLElement) active.blur()
  })
}

// ---------------------------------------------------------------------------
// Clipboard stub
// ---------------------------------------------------------------------------

/** Replace navigator.clipboard.writeText before the page loads; the text lands on window.__copied. */
export async function installClipboardStub(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const w = window as unknown as { __copied: string | null }
    w.__copied = null
    const writeText = (text: string): Promise<void> => {
      w.__copied = String(text)
      return Promise.resolve()
    }
    const replaceClipboard = (): void => {
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
    }
    try {
      const clipboard = navigator.clipboard as Clipboard | undefined
      if (clipboard) Object.defineProperty(clipboard, 'writeText', { configurable: true, writable: true, value: writeText })
      else replaceClipboard()
    } catch {
      replaceClipboard()
    }
  })
}

export async function readCopied(page: Page): Promise<string | null> {
  return page.evaluate(() => (window as unknown as { __copied?: string | null }).__copied ?? null)
}

// ---------------------------------------------------------------------------
// Fake clock
// ---------------------------------------------------------------------------

/** A fixed instant the fake clock is installed at (any value works; fixed so failures reproduce). */
export const CLOCK_START = Date.UTC(2026, 11, 10, 12, 0, 0)
/** The instant the page clock is paused at; rounds started under the frozen clock start exactly here. */
export const FROZEN_AT = CLOCK_START + 60_000

/**
 * Install Playwright's fake clock and pause it, BEFORE any navigation. Time then
 * moves only through page.clock.runFor / fastForward / setSystemTime, so the
 * app's 250 ms tick fires exactly when a test says so. Resolves with the paused time.
 */
export async function installFrozenClock(page: Page): Promise<number> {
  await page.clock.install({ time: CLOCK_START })
  await page.clock.pauseAt(FROZEN_AT)
  return FROZEN_AT
}

// ---------------------------------------------------------------------------
// Layout and motion probes
// ---------------------------------------------------------------------------

export interface Box {
  x: number
  y: number
  width: number
  height: number
}

export async function boundingBoxOf(locator: Locator, label: string): Promise<Box> {
  await expect(locator, label).toBeVisible()
  const box = await locator.boundingBox()
  if (box === null) throw new Error(`${label} has no bounding box`)
  return box
}

/** Sample document.getAnimations() for `durationMs`; resolves with the distinct animations seen (empty when none ran). */
export async function sampleRunningAnimations(page: Page, durationMs = 600, everyMs = 100): Promise<string[]> {
  return page.evaluate(
    async ([duration, every]) => {
      const seen = new Set<string>()
      const describe = (a: Animation): string => {
        const target = (a.effect as KeyframeEffect | null)?.target as Element | null | undefined
        const where = target ? `${target.tagName.toLowerCase()}${target.className ? '.' + String(target.className).split(' ')[0] : ''}` : '?'
        const anim = a as Animation & { animationName?: string; transitionProperty?: string }
        return `${anim.animationName ?? anim.transitionProperty ?? a.constructor.name}@${where}`
      }
      const start = performance.now()
      for (;;) {
        for (const a of document.getAnimations()) seen.add(describe(a))
        if (performance.now() - start >= duration) break
        await new Promise((resolve) => setTimeout(resolve, every))
      }
      return [...seen]
    },
    [durationMs, everyMs] as const,
  )
}
