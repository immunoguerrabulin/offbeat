// @vitest-environment jsdom
// The start screen and the summary of a class game (LESSON): every accepted answer is worth 100
// points and only one tier exists, so neither the ladder nor the goal line compares tiers.
import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { QUESTIONS, QUESTIONS_BY_ID } from '../../src/content'
import { totalPoints } from '../../src/engine'
import { advance, createAttempt, skipRound, startRound, submitAnswer } from '../../src/engine/game'
import App from '../../src/ui/App'
import { depthFor } from '../../src/ui/depth'
import { T0, answerOfTier, identityRng, save } from './helpers'

vi.mock('../../src/content', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/content')>()
  return { ...actual, LESSON: { id: 'lesson-test', title: 'Cells', questions: actual.QUESTIONS } }
})

/** A finished class game with `correct` answers out of seven. */
function classGame(correct: number) {
  let attempt = createAttempt(QUESTIONS, { id: `class-${correct}`, now: T0, rng: identityRng })
  for (let i = 0; i < attempt.rounds.length; i++) {
    const t = T0 + i * 60_000
    attempt = startRound(attempt, t)
    const id = attempt.rounds[i]?.questionId ?? ''
    attempt =
      i < correct
        ? submitAnswer(attempt, QUESTIONS_BY_ID, answerOfTier(id, 'exceptional').displayName, t + 1_000).attempt
        : skipRound(attempt, t + 1_000)
    attempt = advance(attempt, t + 2_000)
  }
  return attempt
}

describe('a class game', () => {
  afterEach(() => {
    cleanup()
    localStorage.clear()
    sessionStorage.clear()
  })

  it('lists its one tier with the leader and no bar', () => {
    render(<App />)
    const ladder = screen.getByRole('list', { name: 'Tiers and points' })
    expect(Array.from(ladder.querySelectorAll('li')).map((li) => li.textContent)).toEqual(['Exceptional100 pts · 1,000 m'])
    expect(ladder.querySelector('.badge__leader')).not.toBeNull()
    expect(ladder.querySelector('.badge__bar')).toBeNull()
  })

  it.each([
    [0, '200 m short of The Gloaming'],
    [2, '500 m short of The Quiet'],
    [4, '1,000 m short of The Trench'],
    [5, '2,000 m short of the floor'],
    [7, 'You touched the floor'],
  ])('%i correct answers: the goal line is the distance alone, with no tier named', (correct, line) => {
    const attempt = classGame(correct)
    expect(depthFor(totalPoints(attempt))).toBe(correct * 1000)
    save(attempt)
    render(<App />)
    expect(document.querySelector('.divecard__next')?.textContent).toBe(line)
  })
})
