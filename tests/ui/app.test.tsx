// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ROUND_MS, SUBMIT_GRACE_MS } from '../../src/engine/types'
import { currentRound, startRound as engineStartRound, submitAnswer as engineSubmitAnswer, totalPoints } from '../../src/engine/game'
import {
  createAttempt as spiedCreateAttempt,
  startRound as spiedStartRound,
  submitAnswer as spiedSubmitAnswer,
} from '../../src/engine'
import { QUESTIONS, QUESTIONS_BY_ID, getQuestion } from '../../src/content'
import App from '../../src/ui/App'
import { QUOTE_MAX_CHARS } from '../../src/ui/labels'
import { ANSWER_MAX_LENGTH, EMPTY_BOX_HINT, NEXT_GUARD_MS } from '../../src/ui/screens/RoundScreen'
import { NOTICE_NOT_SAVING, NOTICE_QUESTIONS_UPDATED, NOTICE_SAVED_GAME_DISCARDED } from '../../src/ui/storage'
import { TICK_MS, useAttempt } from '../../src/ui/useAttempt'
import { T0, answerOfTier, attemptStartingWith, completedAttempt, readSaved, readSavedRaw, save, saveRaw } from './helpers'

// The interface reaches the engine through its index; wrap the calls whose timing
// the brief pins down so the tests can count them. Fixtures in ./helpers import the
// engine modules directly and therefore never touch these counters.
vi.mock('../../src/engine', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/engine')>()
  return {
    ...actual,
    createAttempt: vi.fn(actual.createAttempt),
    startRound: vi.fn(actual.startRound),
    submitAnswer: vi.fn(actual.submitAnswer),
  }
})

const createAttempt = vi.mocked(spiedCreateAttempt)
const startRound = vi.mocked(spiedStartRound)
const submitAnswer = vi.mocked(spiedSubmitAnswer)

/** With this rng the shuffle keeps file order: round 1 is QUESTIONS[0]. */
const FIRST = QUESTIONS[0]!

function tick(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms)
  })
}

function typeAnswer(text: string) {
  fireEvent.change(screen.getByTestId('answer-input'), { target: { value: text } })
}

function clickSubmit() {
  fireEvent.click(screen.getByTestId('submit'))
}

/**
 * Press Next the way a player who has seen the result does. Next ignores activations within
 * NEXT_GUARD_MS of the result appearing (a second Enter, a double tap); under the fake clock
 * that window only passes when the test advances it.
 */
function clickNext() {
  tick(NEXT_GUARD_MS)
  fireEvent.click(screen.getByTestId('next'))
}

function startGame() {
  render(<App />)
  fireEvent.click(screen.getByTestId('start'))
}

/** The timer's polite live region (the only aria-live element that is also visually hidden on the round screen). */
function announcer() {
  return document.querySelector('[aria-live="polite"].visually-hidden')
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * React reports an error it recovers from or hands to a boundary through console.error and
 * reportError / the window error event; keep that noise out of the test output.
 */
function quietErrors(): () => void {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const swallow = (event: Event) => event.preventDefault()
  window.addEventListener('error', swallow)
  const reportError = 'reportError' in globalThis ? vi.spyOn(globalThis, 'reportError').mockImplementation(() => {}) : null
  return () => {
    window.removeEventListener('error', swallow)
    reportError?.mockRestore()
  }
}

describe('browser adapter', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(T0)
    vi.spyOn(Math, 'random').mockReturnValue(0.999_999)
    window.localStorage.clear()
    createAttempt.mockClear()
    startRound.mockClear()
    submitAnswer.mockClear()
  })

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    vi.restoreAllMocks()
    window.localStorage.clear()
  })

  describe('restoring a saved game', () => {
    it('reopens an active saved round directly, with the same deadline and no Resume card', () => {
      const active = engineStartRound(attemptStartingWith('chemical-elements'), T0 - 3_000)
      const deadline = currentRound(active).deadline
      save(active)

      render(<App />)
      expect(screen.queryByTestId('resume')).not.toBeInTheDocument()
      expect(screen.queryByTestId('start')).not.toBeInTheDocument()
      expect(screen.getByTestId('round-counter')).toHaveTextContent('Round 1 of 7')
      expect(screen.getByTestId('prompt')).toHaveTextContent(getQuestion('chemical-elements').prompt)
      expect(screen.getByTestId('timer')).toHaveTextContent('22 s')
      expect(screen.getByTestId('answer-input')).toHaveFocus()
      expect(document.title).toBe('Round 1 of 7 - Offbeat')
      expect(startRound).not.toHaveBeenCalled()
      expect(currentRound(readSaved()!).deadline).toBe(deadline)
      expect(currentRound(readSaved()!).startedAt).toBe(T0 - 3_000)

      tick(1_000)
      expect(screen.getByTestId('timer')).toHaveTextContent('21 s')
      expect(currentRound(readSaved()!).deadline).toBe(deadline)

      typeAnswer('Aluminium')
      clickSubmit()
      expect(screen.getByTestId('result-outcome')).toHaveTextContent('Aluminium')
      expect(currentRound(readSaved()!)).toMatchObject({ outcome: 'recognized', deadline, finalizedAt: T0 + 1_000 })
    })

    it('reopens a finalized round that was never advanced on its result, with Next focused', () => {
      const graded = engineSubmitAnswer(
        engineStartRound(attemptStartingWith('chemical-elements'), T0 - 10_000),
        QUESTIONS_BY_ID,
        'Aluminium',
        T0 - 5_000,
      ).attempt
      save(graded)
      render(<App />)
      expect(screen.queryByTestId('resume')).not.toBeInTheDocument()
      expect(screen.getByTestId('result-outcome')).toHaveTextContent('Aluminium')
      expect(screen.getByTestId('next')).toHaveFocus()
      expect(startRound).not.toHaveBeenCalled()
      clickNext()
      expect(screen.getByTestId('round-counter')).toHaveTextContent('Round 2 of 7')
      expect(startRound).toHaveBeenCalledTimes(1)
    })

    it('shows the Resume card only for a saved round that was never displayed (pending), and starts it on Resume', () => {
      save(attemptStartingWith('chemical-elements')) // Next was pressed and the page died before the clock started
      render(<App />)
      expect(screen.getByTestId('resume')).toBeInTheDocument()
      expect(screen.getByTestId('start-over')).toBeInTheDocument()
      expect(screen.getByTestId('round-counter')).toHaveTextContent(/^Round 1 of 7$/)
      expect(screen.queryByTestId('start')).not.toBeInTheDocument()
      expect(screen.queryByTestId('prompt')).not.toBeInTheDocument()
      expect(startRound).not.toHaveBeenCalled()

      vi.setSystemTime(T0 + 30_000)
      fireEvent.click(screen.getByTestId('resume'))
      expect(startRound).toHaveBeenCalledTimes(1)
      expect(screen.getByTestId('prompt')).toHaveTextContent(getQuestion('chemical-elements').prompt)
      expect(screen.getByTestId('timer')).toHaveTextContent('25 s')
      expect(currentRound(readSaved()!)).toMatchObject({ status: 'active', startedAt: T0 + 30_000, deadline: T0 + 30_000 + ROUND_MS })
    })

    it('moves focus onto the inline Start over confirmation and back on cancel; confirming starts a new game', () => {
      save(attemptStartingWith('chemical-elements', 'old-game'))
      render(<App />)
      fireEvent.click(screen.getByTestId('start-over'))
      expect(screen.getByTestId('start-over-confirm')).toHaveFocus()
      expect(screen.getByTestId('resume')).toBeInTheDocument()
      fireEvent.click(screen.getByTestId('start-over-cancel'))
      expect(screen.queryByTestId('start-over-confirm')).not.toBeInTheDocument()
      expect(screen.getByTestId('start-over')).toHaveFocus()
      expect(readSaved()!.id).toBe('old-game')

      fireEvent.click(screen.getByTestId('start-over'))
      fireEvent.click(screen.getByTestId('start-over-confirm'))
      expect(screen.getByTestId('answer-input')).toBeInTheDocument()
      expect(screen.getByTestId('round-counter')).toHaveTextContent('Round 1 of 7')
      expect(readSaved()!.id).not.toBe('old-game')
    })

    it('finalizes an overdue saved round as timed out exactly once and shows the result directly', () => {
      save(engineStartRound(attemptStartingWith('chemical-elements'), T0 - ROUND_MS - SUBMIT_GRACE_MS - 5_000))
      render(<App />)
      expect(screen.queryByTestId('resume')).not.toBeInTheDocument()
      expect(screen.getByTestId('result-outcome')).toHaveTextContent("Time's up")
      expect(screen.getByTestId('result-points')).toHaveTextContent('0 pts')
      expect(screen.getByTestId('next')).toHaveFocus()
      expect(currentRound(readSaved()!).finalizedAt).toBe(T0)
      tick(2_000)
      expect(currentRound(readSaved()!).finalizedAt).toBe(T0)
    })

    it('discards a corrupt saved value and shows the start screen', () => {
      saveRaw('{"schemaVersion":1,"rounds":"nope"}')
      render(<App />)
      expect(screen.getByTestId('start')).toBeInTheDocument()
      expect(screen.queryByTestId('resume')).not.toBeInTheDocument()
      expect(screen.queryByTestId('notice')).not.toBeInTheDocument()
      expect(readSavedRaw()).toBeNull()
    })

    it('shows the summary for a completed saved attempt and focuses its heading', () => {
      const complete = completedAttempt()
      save(complete)
      render(<App />)
      expect(screen.getByTestId('total')).toHaveTextContent(`${totalPoints(complete)} pts`)
      expect(screen.getAllByTestId('recap-row')).toHaveLength(7)
      expect(screen.getByTestId('play-again')).toBeInTheDocument()
      expect(screen.queryByTestId('start')).not.toBeInTheDocument()
      expect(document.title).toBe('Results - Offbeat')
      const heading = screen.getByRole('heading', { level: 1, name: 'Game complete' })
      expect(heading).toHaveFocus()
      expect(heading).toHaveAccessibleDescription(new RegExp(`^${totalPoints(complete)}\\s*pts$`))
      // Focused programmatically, not interactive: it carries the class that suppresses the focus ring.
      expect(heading).toHaveClass('no-ring')
      expect(heading).toHaveAttribute('tabindex', '-1')
    })

    it('discards an attempt that names a missing question and says so', () => {
      const attempt = attemptStartingWith('us-states')
      save({ ...attempt, rounds: attempt.rounds.map((r, i) => (i === 2 ? { ...r, questionId: 'gone' } : r)) })
      render(<App />)
      expect(screen.getByTestId('start')).toBeInTheDocument()
      expect(screen.getByTestId('notice')).toHaveTextContent(NOTICE_SAVED_GAME_DISCARDED)
      expect(readSavedRaw()).toBeNull()
    })

    it('keeps the version-change notice through the Resume card and into the round', () => {
      const attempt = attemptStartingWith('us-states')
      save({ ...attempt, rounds: attempt.rounds.map((r, i) => (i === 0 ? { ...r, questionVersion: 99 } : r)) })
      render(<App />)
      expect(screen.getByTestId('notice')).toHaveTextContent(NOTICE_QUESTIONS_UPDATED)
      fireEvent.click(screen.getByTestId('resume'))
      expect(screen.getByTestId('prompt')).toHaveTextContent(getQuestion('us-states').prompt)
      expect(screen.getByTestId('notice')).toBeInTheDocument()
      fireEvent.click(screen.getByText('Dismiss'))
      expect(screen.queryByTestId('notice')).not.toBeInTheDocument()
    })

    it('shows the version-change notice on a directly reopened round, below the form, and dismissing it moves focus to the prompt', () => {
      const active = engineStartRound(attemptStartingWith('us-states'), T0 - 2_000)
      save({ ...active, rounds: active.rounds.map((r, i) => (i === 0 ? { ...r, questionVersion: 99 } : r)) })
      render(<App />)
      const notice = screen.getByTestId('notice')
      expect(notice).toHaveTextContent(NOTICE_QUESTIONS_UPDATED)
      expect(screen.getByTestId('prompt')).toHaveTextContent(getQuestion('us-states').prompt)
      expect(screen.getByTestId('answer-input')).toHaveFocus()
      // Inside <main>, after the answer form: it never pushes the prompt, timer, input or Submit down.
      expect(notice.closest('main')).not.toBeNull()
      const form = screen.getByTestId('answer-input').closest('form')!
      expect(form.compareDocumentPosition(notice) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      // The announcement is filled a frame after mount (within a couple of frames under the fake
      // clock, still well before the first 250 ms tick), as a change to the live region.
      expect(screen.getByRole('status')).toBeEmptyDOMElement()
      tick(100)
      expect(screen.getByRole('status')).toHaveTextContent(NOTICE_QUESTIONS_UPDATED)

      fireEvent.click(screen.getByText('Dismiss'))
      expect(screen.queryByTestId('notice')).not.toBeInTheDocument()
      expect(screen.getByTestId('prompt')).toHaveFocus()
      expect(screen.getByTestId('prompt')).toHaveClass('no-ring')
      expect(currentRound(readSaved()!).questionVersion).toBe(99)
    })

    it('tells the player once when the browser refuses to save, and keeps the game going in memory', () => {
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new Error('QuotaExceededError')
      })
      startGame()
      expect(screen.getByTestId('answer-input')).toBeInTheDocument()
      expect(screen.getAllByTestId('notice')).toHaveLength(1)
      expect(screen.getByTestId('notice')).toHaveTextContent(NOTICE_NOT_SAVING)
      expect(readSavedRaw()).toBeNull()
      fireEvent.click(screen.getByTestId('skip'))
      expect(screen.getByTestId('result-outcome')).toHaveTextContent('Skipped')
      expect(screen.getAllByTestId('notice')).toHaveLength(1)
    })
  })

  describe('starting rounds', () => {
    it('calls startRound once when a pending round is displayed and never on re-render', () => {
      startGame()
      expect(startRound).toHaveBeenCalledTimes(1)
      const deadline = currentRound(readSaved()!).deadline
      expect(deadline).toBe(T0 + ROUND_MS)

      tick(TICK_MS * 8) // eight clock ticks, eight re-renders
      typeAnswer('something') // and one more
      expect(startRound).toHaveBeenCalledTimes(1)
      expect(currentRound(readSaved()!).deadline).toBe(deadline)

      typeAnswer(answerOfTier(FIRST.id, 'familiar').displayName)
      clickSubmit()
      expect(startRound).toHaveBeenCalledTimes(1)
      clickNext()
      expect(startRound).toHaveBeenCalledTimes(2)
      expect(screen.getByTestId('round-counter')).toHaveTextContent('Round 2 of 7')
      expect(currentRound(readSaved()!).startedAt).toBe(T0 + TICK_MS * 8 + NEXT_GUARD_MS)
    })

    it('focuses the input when a round starts and Next when a result appears; the title follows', () => {
      startGame()
      expect(document.title).toBe('Round 1 of 7 - Offbeat')
      expect(screen.getByTestId('answer-input')).toHaveFocus()
      fireEvent.click(screen.getByTestId('skip'))
      expect(screen.getByTestId('result-outcome')).toHaveTextContent('Skipped')
      expect(screen.getByTestId('next')).toHaveFocus()
      clickNext()
      expect(document.title).toBe('Round 2 of 7 - Offbeat')
      expect(screen.getByTestId('answer-input')).toHaveFocus()
    })

    it('describes the input with the prompt, so a screen reader hears the question when focus lands in the field', () => {
      startGame()
      const input = screen.getByTestId('answer-input')
      expect(screen.getByTestId('prompt')).toHaveAttribute('id', 'prompt')
      expect(input).toHaveAccessibleName('Your answer')
      expect(input).toHaveAccessibleDescription(new RegExp(escapeRegExp(FIRST.prompt)))
    })

    it('routes a failure to build the attempt into the error boundary instead of a dead Start button', () => {
      const restore = quietErrors()
      try {
        createAttempt.mockImplementationOnce(() => {
          throw new Error('bank too small')
        })
        render(<App />)
        fireEvent.click(screen.getByTestId('start'))
        expect(screen.getByRole('heading', { name: 'Something went wrong' })).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Start over' })).toBeInTheDocument()
        expect(screen.queryByTestId('start')).not.toBeInTheDocument()
      } finally {
        restore()
      }
    })
  })

  describe('persistence', () => {
    it('saves every state change to localStorage', () => {
      startGame()
      let saved = readSaved()!
      expect(currentRound(saved)).toMatchObject({ index: 0, status: 'active', startedAt: T0, deadline: T0 + ROUND_MS })

      tick(2_000)
      const answer = answerOfTier(FIRST.id, 'uncommon')
      typeAnswer(answer.displayName)
      clickSubmit()
      saved = readSaved()!
      expect(currentRound(saved)).toMatchObject({
        status: 'finalized',
        outcome: 'recognized',
        displayName: answer.displayName,
        points: answer.points,
        finalizedAt: T0 + 2_000,
      })

      clickNext()
      saved = readSaved()!
      expect(saved.currentRound).toBe(1)
      expect(currentRound(saved)).toMatchObject({ index: 1, status: 'active', startedAt: T0 + 2_000 + NEXT_GUARD_MS })

      fireEvent.click(screen.getByTestId('skip'))
      expect(currentRound(readSaved()!)).toMatchObject({ outcome: 'skipped', points: 0 })

      clickNext()
      tick(ROUND_MS + SUBMIT_GRACE_MS)
      expect(currentRound(readSaved()!)).toMatchObject({ index: 2, outcome: 'timed-out', points: 0 })
      expect(screen.getByTestId('result-outcome')).toHaveTextContent("Time's up")
    })

    it('shows the saved summary after a completed game and clears it on Play again', () => {
      const complete = completedAttempt()
      save(complete)
      render(<App />)
      fireEvent.click(screen.getByTestId('play-again'))
      expect(screen.getByTestId('round-counter')).toHaveTextContent('Round 1 of 7')
      const saved = readSaved()!
      expect(saved.id).not.toBe(complete.id)
      expect(saved.status).toBe('in-progress')
    })
  })

  describe('submitting', () => {
    it('keeps Submit disabled while the input is empty or holds only invisible format characters', () => {
      startGame()
      expect(screen.getByTestId('submit')).toBeDisabled()
      typeAnswer('   ')
      expect(screen.getByTestId('submit')).toBeDisabled()
      typeAnswer('​­⁠')
      expect(screen.getByTestId('submit')).toBeDisabled()
      typeAnswer('x')
      expect(screen.getByTestId('submit')).toBeEnabled()
    })

    it('ignores a second submit while the first is being processed', () => {
      const { result } = renderHook(() => useAttempt())
      act(() => result.current.actions.start())
      const first = answerOfTier(FIRST.id, 'familiar')
      const second = answerOfTier(FIRST.id, 'exceptional')
      act(() => {
        result.current.actions.submit(first.displayName)
        result.current.actions.submit(second.displayName)
      })
      expect(submitAnswer).toHaveBeenCalledTimes(1)
      const round = currentRound(result.current.attempt!)
      expect(round).toMatchObject({ status: 'finalized', displayName: first.displayName, points: first.points })
      expect(result.current.retry).toBeNull()
      expect(totalPoints(result.current.attempt!)).toBe(first.points)

      // Once the result has been committed, a further submit is simply refused by the engine.
      act(() => result.current.actions.submit(second.displayName))
      expect(submitAnswer).toHaveBeenCalledTimes(2)
      expect(currentRound(result.current.attempt!).displayName).toBe(first.displayName)
    })

    it('shows the hint for an ambiguous answer, keeps the text selected and the clock running', () => {
      save(attemptStartingWith('us-presidents'))
      render(<App />)
      fireEvent.click(screen.getByTestId('resume'))
      const bush = getQuestion('us-presidents').ambiguousAliases?.find((a) => a.alias === 'Bush')
      expect(bush?.hint).toBeTruthy()

      tick(1_000)
      typeAnswer('Bush')
      clickSubmit()
      expect(screen.getByTestId('hint')).toHaveTextContent(bush!.hint!)
      expect(screen.queryByTestId('result')).not.toBeInTheDocument()
      const input = screen.getByTestId<HTMLInputElement>('answer-input')
      expect(input).toHaveValue('Bush')
      expect(input).toHaveFocus()
      expect([input.selectionStart, input.selectionEnd]).toEqual([0, 4])
      expect(currentRound(readSaved()!).status).toBe('active')

      expect(screen.getByTestId('timer')).toHaveTextContent('24 s')
      tick(3_000)
      expect(screen.getByTestId('timer')).toHaveTextContent('21 s')
      expect(screen.getByTestId('hint')).toBeInTheDocument()

      typeAnswer('George W. Bush')
      clickSubmit()
      expect(screen.getByTestId('result-outcome')).toHaveTextContent('George W. Bush')
      expect(screen.getByTestId('result-points')).toHaveTextContent(/\+\d+ pts/)
    })

    it('labels an unknown answer "Not in our answer bank" with the text quoted, never "wrong"', () => {
      startGame()
      typeAnswer('zzzz not a thing')
      clickSubmit()
      expect(screen.getByTestId('result-outcome')).toHaveTextContent('Not in our answer bank')
      expect(screen.getByTestId('result')).toHaveTextContent('zzzz not a thing')
      expect(screen.getByTestId('result')).not.toHaveTextContent(/wrong/i)
      expect(screen.getByTestId('result-points')).toHaveTextContent('0 pts')
    })

    it('treats punctuation-only input as empty with a gentle message', () => {
      startGame()
      typeAnswer('...')
      clickSubmit()
      expect(screen.getByTestId('hint')).toHaveTextContent('Use letters or numbers in your answer.')
      expect(screen.queryByTestId('result')).not.toBeInTheDocument()
    })

    it('hands a lone "&" to the engine as empty instead of letting it consume the round as "and"', () => {
      startGame()
      typeAnswer('&')
      expect(screen.getByTestId('submit')).toBeEnabled()
      clickSubmit()
      expect(submitAnswer).toHaveBeenLastCalledWith(expect.anything(), expect.anything(), '', T0)
      expect(screen.getByTestId('hint')).toHaveTextContent('Use letters or numbers in your answer.')
      expect(screen.queryByTestId('result')).not.toBeInTheDocument()
      expect(currentRound(readSaved()!).status).toBe('active')
      expect(screen.getByTestId('answer-input')).toHaveFocus()
    })

    it('strips invisible format characters (zero-width space, soft hyphen) before grading', () => {
      const cases: Array<[string, string, string]> = [
        ['us-presidents', 'Lin​coln', 'Abraham Lincoln'],
        ['us-states', 'Massa­chusetts', 'Massachusetts'],
        ['chemical-elements', '﻿Alu⁠minium‍', 'Aluminium'],
      ]
      for (const [questionId, typed, displayName] of cases) {
        save(engineStartRound(attemptStartingWith(questionId), T0))
        render(<App />)
        typeAnswer(typed)
        clickSubmit()
        expect(screen.getByTestId('result-outcome')).toHaveTextContent(displayName)
        expect(screen.getByTestId('result-points')).toHaveTextContent(/\+\d+ pts/)
        cleanup()
        window.localStorage.clear()
      }
    })

    it('submits on Enter, reads "See results" on the last round and lands focus on the summary heading', async () => {
      // user-event drives real keyboard semantics (implicit form submission); it needs real timers.
      vi.useRealTimers()
      const user = userEvent.setup()
      startGame()
      const answer = answerOfTier(FIRST.id, 'obscure')
      await user.type(screen.getByTestId('answer-input'), `${answer.displayName}{Enter}`)
      expect(screen.getByTestId('result-outcome')).toHaveTextContent(answer.displayName)
      expect(screen.getByTestId('result-points')).toHaveTextContent(`+${answer.points} pts`)
      expect(screen.getByTestId('next')).toHaveTextContent('Next')

      // Next ignores activations within NEXT_GUARD_MS of the result; on real timers that means really waiting.
      const pastGuard = () => new Promise<void>((resolve) => setTimeout(resolve, NEXT_GUARD_MS + 50))
      for (let i = 1; i < 7; i++) {
        await pastGuard()
        fireEvent.click(screen.getByTestId('next'))
        fireEvent.click(screen.getByTestId('skip'))
      }
      expect(screen.getByTestId('next')).toHaveTextContent('See results')
      await pastGuard()
      fireEvent.click(screen.getByTestId('next'))
      expect(screen.getByTestId('total')).toHaveTextContent(`${answer.points} pts`)
      expect(screen.getByRole('heading', { level: 1, name: 'Game complete' })).toHaveFocus()
      expect(readSaved()!.status).toBe('complete')
    })

    it('says "Type an answer, or skip this round." for Enter on an empty or whitespace-only box, and submits nothing', () => {
      startGame()
      const input = screen.getByTestId('answer-input')
      expect(screen.getByTestId('submit')).toBeDisabled()

      fireEvent.keyDown(input, { key: 'Enter' })
      const hint = screen.getByTestId('hint')
      expect(hint).toHaveTextContent(EMPTY_BOX_HINT)
      // The same polite hint region (and styling) as the engine's hints.
      expect(document.getElementById('answer-hint')).toHaveAttribute('aria-live', 'polite')
      expect(document.getElementById('answer-hint')).toContainElement(hint)
      expect(hint).toHaveClass('hint')
      // Nothing was finalized or even sent: the round is open, Submit stays disabled, focus stays put.
      expect(submitAnswer).not.toHaveBeenCalled()
      expect(screen.queryByTestId('result')).not.toBeInTheDocument()
      expect(currentRound(readSaved()!).status).toBe('active')
      expect(screen.getByTestId('submit')).toBeDisabled()
      expect(input).toHaveFocus()

      typeAnswer('   ')
      fireEvent.keyDown(input, { key: 'Enter' })
      expect(screen.getByTestId('hint')).toHaveTextContent(EMPTY_BOX_HINT)
      expect(submitAnswer).not.toHaveBeenCalled()
      tick(1_000)
      expect(screen.getByTestId('timer')).toHaveTextContent('24 s')

      // Typing clears the hint; a real answer then submits as usual.
      const answer = answerOfTier(FIRST.id, 'familiar')
      typeAnswer(answer.displayName)
      expect(screen.queryByTestId('hint')).not.toBeInTheDocument()
      clickSubmit()
      expect(screen.getByTestId('result-outcome')).toHaveTextContent(answer.displayName)
    })

    it('caps the input at 120 characters and quotes a long unknown answer cut to 60 characters plus an ellipsis, keeping the full text in storage', () => {
      startGame()
      expect(ANSWER_MAX_LENGTH).toBe(120)
      expect(QUOTE_MAX_CHARS).toBe(60)
      expect(screen.getByTestId('answer-input')).toHaveAttribute('maxlength', String(ANSWER_MAX_LENGTH))

      const long = `zzzz ${'abcdefghij'.repeat(10)}` // 105 characters, in no answer bank
      const shown = `${long.slice(0, QUOTE_MAX_CHARS)}…`
      typeAnswer(long)
      clickSubmit()
      expect(screen.getByTestId('result-outcome')).toHaveTextContent('Not in our answer bank')
      const quote = screen.getByTestId('result').querySelector('q')
      expect(quote?.textContent).toBe(shown)
      expect(screen.getByTestId('result')).not.toHaveTextContent(long)
      expect(currentRound(readSaved()!).submittedText).toBe(long)

      for (let i = 1; i < 7; i++) {
        clickNext()
        fireEvent.click(screen.getByTestId('skip'))
      }
      clickNext()
      const row = screen.getAllByTestId('recap-row')[0]!
      expect(row.querySelector('q')?.textContent).toBe(shown)
      expect(row).not.toHaveTextContent(long)
      expect(readSaved()!.rounds[0]!.submittedText).toBe(long)
    })
  })

  describe('advancing past a result', () => {
    it('ignores Next within 300 ms of the result appearing (a second Enter, a double tap) and advances after that', () => {
      startGame()
      fireEvent.click(screen.getByTestId('skip'))
      expect(screen.getByTestId('result-outcome')).toHaveTextContent('Skipped')
      const next = screen.getByTestId('next')
      expect(next).toHaveFocus()
      expect(next, 'never disabled: focus must still land on it').toBeEnabled()
      expect(NEXT_GUARD_MS).toBe(300)

      tick(100)
      fireEvent.click(next)
      expect(screen.getByTestId('result')).toBeInTheDocument()
      expect(screen.getByTestId('round-counter')).toHaveTextContent('Round 1 of 7')
      expect(readSaved()!.currentRound).toBe(0)
      expect(next).toHaveFocus()

      tick(300) // 400 ms after the result appeared
      fireEvent.click(next)
      expect(screen.queryByTestId('result')).not.toBeInTheDocument()
      expect(screen.getByTestId('round-counter')).toHaveTextContent('Round 2 of 7')
      expect(readSaved()!.currentRound).toBe(1)
    })

    it('guards a finalized round reopened from storage the same way, from the moment its result renders', () => {
      const graded = engineSubmitAnswer(
        engineStartRound(attemptStartingWith('chemical-elements'), T0 - 10_000),
        QUESTIONS_BY_ID,
        'Aluminium',
        T0 - 5_000,
      ).attempt
      save(graded)
      render(<App />)
      fireEvent.click(screen.getByTestId('next'))
      expect(screen.getByTestId('result-outcome')).toHaveTextContent('Aluminium')
      expect(screen.getByTestId('round-counter')).toHaveTextContent('Round 1 of 7')
      tick(NEXT_GUARD_MS)
      fireEvent.click(screen.getByTestId('next'))
      expect(screen.getByTestId('round-counter')).toHaveTextContent('Round 2 of 7')
    })
  })

  describe('the clock', () => {
    it('expires the round when the submission window closes, not at the deadline', () => {
      startGame()
      tick(ROUND_MS)
      expect(screen.getByTestId('timer')).toHaveTextContent('0 s')
      expect(screen.queryByTestId('result')).not.toBeInTheDocument()
      tick(SUBMIT_GRACE_MS - TICK_MS)
      expect(screen.queryByTestId('result')).not.toBeInTheDocument()
      tick(TICK_MS)
      expect(screen.getByTestId('result-outcome')).toHaveTextContent("Time's up")
      expect(currentRound(readSaved()!)).toMatchObject({ outcome: 'timed-out', finalizedAt: T0 + ROUND_MS + SUBMIT_GRACE_MS })
    })

    it('ticks immediately when the tab becomes visible again', () => {
      startGame()
      // The clock jumps while the (throttled) interval never fires.
      vi.setSystemTime(T0 + ROUND_MS + SUBMIT_GRACE_MS + 10_000)
      expect(screen.queryByTestId('result')).not.toBeInTheDocument()
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' })
      act(() => {
        document.dispatchEvent(new Event('visibilitychange'))
      })
      expect(screen.getByTestId('result-outcome')).toHaveTextContent("Time's up")
    })

    it('records Skip on an overdue round whose tick has not fired yet as "Time\'s up", not "Skipped"', () => {
      startGame()
      // The interval stalls (long task, throttled timer) while the clock passes the window.
      vi.setSystemTime(T0 + ROUND_MS + SUBMIT_GRACE_MS + 100)
      fireEvent.click(screen.getByTestId('skip'))
      expect(screen.getByTestId('result-outcome')).toHaveTextContent("Time's up")
      expect(currentRound(readSaved()!)).toMatchObject({ outcome: 'timed-out', points: 0 })
    })

    it('turns amber and announces at 10 and 5 seconds only', () => {
      startGame()
      expect(announcer()).toBeEmptyDOMElement()
      tick(ROUND_MS - 11_000)
      expect(announcer()).toBeEmptyDOMElement()
      tick(1_000)
      expect(screen.getByTestId('timer')).toHaveTextContent('10 s')
      expect(announcer()).toHaveTextContent('10 seconds left')
      expect(screen.getByTestId('timer')).not.toHaveClass('timer--urgent')
      tick(5_000)
      expect(screen.getByTestId('timer')).toHaveTextContent('5 s')
      expect(announcer()).toHaveTextContent('5 seconds left')
      expect(screen.getByTestId('timer')).toHaveClass('timer--urgent')
    })

    it('announces the real remaining time when a round reopens inside the last ten seconds', () => {
      save(engineStartRound(attemptStartingWith('chemical-elements'), T0 - ROUND_MS + 8_000))
      render(<App />)
      expect(screen.getByTestId('timer')).toHaveTextContent('8 s')
      expect(announcer()).toHaveTextContent('8 seconds left')
      tick(3_000)
      expect(announcer()).toHaveTextContent('5 seconds left')
    })
  })
})
