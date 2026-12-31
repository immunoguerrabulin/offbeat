// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { QUESTIONS, QUESTIONS_BY_ID } from '../../src/content'
import { advance, createAttempt, currentRound, skipRound, startRound, submitAnswer, totalPoints } from '../../src/engine/game'
import { ROUND_MS, SUBMIT_GRACE_MS, type AttemptState } from '../../src/engine/types'
import App from '../../src/ui/App'
import { STORAGE_KEY } from '../../src/ui/storage'
import { TICK_MS } from '../../src/ui/useAttempt'
import { T0, attemptStartingWith, completedAttempt, identityRng, readSaved, save } from './helpers'

function tick(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms)
  })
}

/** An unfinished second round with points already earned in the first. */
function activeGameWithScore(): AttemptState {
  let attempt = startRound(attemptStartingWith('chemical-elements', 'navigation-game'), T0 - 10_000)
  attempt = submitAnswer(attempt, QUESTIONS_BY_ID, 'Aluminium', T0 - 9_000).attempt
  return startRound(advance(attempt, T0 - 5_000), T0 - 5_000)
}

function expectHome() {
  expect(screen.getByRole('heading', { level: 1, name: 'Offbeat' })).toHaveFocus()
  expect(document.title).toBe('Offbeat')
  expect(screen.queryByTestId('prompt')).not.toBeInTheDocument()
  expect(screen.queryByTestId('home')).not.toBeInTheDocument()
}

/** Browsers notify the other tabs after their shared storage has changed. */
function saveInAnotherTab(attempt: AttemptState) {
  act(() => {
    const oldValue = localStorage.getItem(STORAGE_KEY)
    save(attempt)
    window.dispatchEvent(new StorageEvent('storage', {
      key: STORAGE_KEY,
      oldValue,
      newValue: localStorage.getItem(STORAGE_KEY),
      storageArea: localStorage,
    }))
  })
}

describe('returning home', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(T0)
    localStorage.clear()
    sessionStorage.clear()
  })

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    vi.useRealTimers()
    localStorage.clear()
    sessionStorage.clear()
  })

  it('preserves the current game and focuses Home, then resumes with its original deadline', () => {
    const attempt = activeGameWithScore()
    const deadline = currentRound(attempt).deadline
    expect(totalPoints(attempt)).toBeGreaterThan(0)
    save(attempt)
    render(<App />)
    expect(screen.getByTestId('timer')).toHaveTextContent('20 s')

    fireEvent.click(screen.getByTestId('home'))
    expectHome()
    expect(screen.getByTestId('resume')).toBeVisible()
    expect(screen.getByTestId('round-counter')).toHaveTextContent('Round 2 of 7')
    expect(readSaved()).toEqual(attempt)

    tick(2_000)
    fireEvent.click(screen.getByTestId('resume'))
    expect(screen.getByTestId('answer-input')).toHaveFocus()
    expect(screen.getByTestId('timer')).toHaveTextContent('18 s')
    expect(readSaved()).toEqual(attempt)
    expect(currentRound(readSaved()!).deadline).toBe(deadline)
  })

  it('expires a round exactly once while remaining Home and resumes on its result', () => {
    const attempt = activeGameWithScore()
    save(attempt)
    render(<App />)
    fireEvent.click(screen.getByTestId('home'))

    tick(ROUND_MS + SUBMIT_GRACE_MS + TICK_MS)
    expectHome()
    expect(screen.getByTestId('resume')).toBeVisible()
    const expired = readSaved()!
    expect(expired.id).toBe(attempt.id)
    expect(expired.currentRound).toBe(attempt.currentRound)
    expect(totalPoints(expired)).toBe(totalPoints(attempt))
    expect(currentRound(expired)).toMatchObject({
      status: 'finalized',
      outcome: 'timed-out',
      deadline: currentRound(attempt).deadline,
      points: 0,
    })
    expect(currentRound(expired).finalizedAt).not.toBeNull()

    tick(5_000)
    expect(readSaved()).toEqual(expired)
    expectHome()
    fireEvent.click(screen.getByTestId('resume'))
    expect(screen.getByTestId('result-outcome')).toHaveTextContent("Time's up")
    expect(screen.getByTestId('next')).toHaveFocus()
    expect(readSaved()).toEqual(expired)
  })

  it('remembers Home across reloads until Resume restores ordinary game reopening', () => {
    const attempt = startRound(attemptStartingWith('chemical-elements'), T0 - 3_000)
    save(attempt)
    let page = render(<App />)
    fireEvent.click(screen.getByTestId('home'))
    page.unmount()

    tick(1_000)
    page = render(<App />)
    expectHome()
    expect(screen.getByTestId('resume')).toBeVisible()
    fireEvent.click(screen.getByTestId('resume'))
    expect(screen.getByTestId('timer')).toHaveTextContent('21 s')
    page.unmount()

    tick(1_000)
    render(<App />)
    expect(screen.queryByTestId('resume')).not.toBeInTheDocument()
    expect(screen.getByTestId('answer-input')).toHaveFocus()
    expect(screen.getByTestId('timer')).toHaveTextContent('20 s')
    expect(readSaved()).toEqual(attempt)
  })

  it('preserves a finalized round when going Home and resuming without advancing', () => {
    const attempt = skipRound(startRound(attemptStartingWith('chemical-elements'), T0 - 2_000), T0 - 1_000)
    save(attempt)
    render(<App />)
    fireEvent.click(screen.getByTestId('home'))
    expectHome()
    tick(2_000)
    fireEvent.click(screen.getByTestId('resume'))
    expect(screen.getByTestId('result-outcome')).toHaveTextContent('Skipped')
    expect(screen.getByTestId('next')).toHaveFocus()
    expect(readSaved()).toEqual(attempt)
  })

  it('keeps a finished game available through View results after going Home', () => {
    const attempt = completedAttempt()
    save(attempt)
    render(<App />)
    fireEvent.click(screen.getByTestId('home'))
    expectHome()
    expect(screen.getByTestId('start')).toHaveTextContent('Play a new game')
    expect(screen.getByTestId('view-results')).toBeVisible()
    expect(readSaved()).toEqual(attempt)

    fireEvent.click(screen.getByTestId('view-results'))
    expect(screen.getByRole('heading', { level: 1, name: 'Game complete' })).toHaveFocus()
    expect(screen.getByTestId('total')).toHaveTextContent(`${totalPoints(attempt)} pts`)
    expect(screen.getAllByTestId('recap-row')).toHaveLength(7)
    expect(readSaved()).toEqual(attempt)
  })

  it('clears the Home preference when starting a new game after viewing old results', () => {
    const completed = completedAttempt()
    save(completed)
    const page = render(<App />)
    fireEvent.click(screen.getByTestId('home'))
    fireEvent.click(screen.getByTestId('start'))
    const fresh = readSaved()!
    expect(fresh.id).not.toBe(completed.id)
    expect(fresh.status).toBe('in-progress')
    page.unmount()

    render(<App />)
    expect(screen.queryByTestId('resume')).not.toBeInTheDocument()
    expect(screen.getByTestId('answer-input')).toHaveFocus()
    expect(readSaved()).toEqual(fresh)
  })

  it('accepts another tab advancing the game without pulling this tab away from Home', () => {
    const attempt = startRound(attemptStartingWith('chemical-elements'), T0)
    save(attempt)
    render(<App />)
    fireEvent.click(screen.getByTestId('home'))
    tick(2_000)

    const other = startRound(advance(skipRound(attempt, T0 + 500), T0 + 1_000), T0 + 1_000)
    saveInAnotherTab(other)
    expectHome()
    expect(screen.getByTestId('round-counter')).toHaveTextContent('Round 2 of 7')
    expect(readSaved()).toEqual(other)

    fireEvent.click(screen.getByTestId('resume'))
    expect(screen.getByTestId('round-counter')).toHaveTextContent('Round 2 of 7')
    expect(screen.getByTestId('timer')).toHaveTextContent('24 s')
    expect(readSaved()).toEqual(other)
  })

  it('accepts another tab starting a newer game while preserving this tab\'s Home choice', () => {
    const attempt = startRound(attemptStartingWith('chemical-elements', 'older-game'), T0)
    save(attempt)
    render(<App />)
    fireEvent.click(screen.getByTestId('home'))
    tick(1_000)

    const other = startRound(createAttempt(QUESTIONS, { id: 'newer-game', now: Date.now(), rng: identityRng }), Date.now())
    saveInAnotherTab(other)
    expectHome()
    expect(screen.getByTestId('resume')).toBeVisible()
    expect(readSaved()).toEqual(other)

    fireEvent.click(screen.getByTestId('resume'))
    expect(screen.getByTestId('answer-input')).toHaveFocus()
    expect(screen.getByTestId('round-counter')).toHaveTextContent('Round 1 of 7')
    expect(readSaved()).toEqual(other)
  })

  it.each(['getter', 'operations'] as const)('works in memory when session storage %s are blocked', (blocked) => {
    const attempt = startRound(attemptStartingWith('chemical-elements'), T0 - 3_000)
    save(attempt)
    if (blocked === 'getter') {
      vi.spyOn(window, 'sessionStorage', 'get').mockImplementation(() => {
        throw new Error('Session storage is blocked')
      })
    } else {
      const area = window.sessionStorage
      const get = Storage.prototype.getItem
      const set = Storage.prototype.setItem
      const remove = Storage.prototype.removeItem
      vi.spyOn(Storage.prototype, 'getItem').mockImplementation(function (this: Storage, key: string) {
        if (this === area) throw new Error('Session storage is blocked')
        return get.call(this, key)
      })
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key: string, value: string) {
        if (this === area) throw new Error('Session storage is blocked')
        set.call(this, key, value)
      })
      vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(function (this: Storage, key: string) {
        if (this === area) throw new Error('Session storage is blocked')
        remove.call(this, key)
      })
    }

    render(<App />)
    fireEvent.click(screen.getByTestId('home'))
    expectHome()
    tick(2_000)
    fireEvent.click(screen.getByTestId('resume'))
    expect(screen.getByTestId('answer-input')).toHaveFocus()
    expect(screen.getByTestId('timer')).toHaveTextContent('20 s')
    expect(readSaved()).toEqual(attempt)
  })
})
