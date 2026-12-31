import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { LESSON } from '../../content'
import { ROUND_MS, TIERS, TIER_POINTS, totalPoints } from '../../engine'
import type { AttemptState, RoundState } from '../../engine'
import { DiveWindow } from '../components/dive/DiveWindow'
import { TierBadge } from '../components/TierBadge'
import { METRES_PER_POINT, depthFor, formatMetres, stopDepthsKey, stopsKey } from '../depth'
import type { GameActions } from '../useAttempt'

interface StartScreenProps {
  attempt: AttemptState | null
  round: RoundState | null
  notice: ReactNode
  actions: GameActions
}

/**
 * The start screen (docs/UI_BRIEF.md 4.1): the title, the tagline, one line of rules and Play,
 * then the closed "How scoring works" details, then the dive window with Bobbin bobbing at the
 * surface. A saved game whose current round has never been displayed (so its clock has not
 * started), or a game left through Home, is offered through the "Game in progress" card
 * in Play's place. Returning Home preserves the original round deadline.
 */
export function StartScreen({ attempt, round, notice, actions }: StartScreenProps) {
  const [confirming, setConfirming] = useState(false)
  const seconds = Math.round(ROUND_MS / 1000)
  const tiers = LESSON ? (['exceptional'] as const) : TIERS
  const headingRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    // A Teacher Kit preview must never take focus away from its lesson editor.
    if (!LESSON) headingRef.current?.focus({ preventScroll: true })
  }, [])

  // The inline confirmation replaces the Start over button under the keyboard user's
  // focus: focus follows it onto "Yes, start over" and comes back on "Keep my game".
  const confirmRef = useRef<HTMLButtonElement>(null)
  const startOverRef = useRef<HTMLButtonElement>(null)
  const wasConfirming = useRef(false)
  useEffect(() => {
    if (confirming) confirmRef.current?.focus()
    else if (wasConfirming.current) startOverRef.current?.focus()
    wasConfirming.current = confirming
  }, [confirming])

  const inProgress = attempt !== null && round !== null && attempt.status === 'in-progress' ? { attempt, round } : null
  const completed = attempt?.status === 'complete' ? attempt : null
  // The window shows Bobbin at the saved game's depth, with its stops, while the saved card is shown (4.1).
  const savedPoints = inProgress !== null ? totalPoints(inProgress.attempt) : 0
  const startM = depthFor(savedPoints)
  const startStops = inProgress !== null ? stopsKey(inProgress.attempt.rounds) : ''
  const startStopsM = inProgress !== null ? stopDepthsKey(inProgress.attempt.rounds) : ''

  return (
    <>
      <header className="start__head">
        <h1 ref={headingRef} className="title no-ring" tabIndex={-1}>
          Offbeat
        </h1>
        <p className="tagline">{LESSON ? <bdi>{LESSON.title}</bdi> : 'Trivia that rewards the less obvious answer.'}</p>
      </header>
      <main className="start">
        {notice}
        <p className="start__line">
          {LESSON
            ? `Seven random questions · ${seconds} seconds each · ${TIER_POINTS.exceptional} points per correct answer`
            : `Seven rounds · ${seconds} seconds · the rarer your answer, the deeper Bobbin dives`}
        </p>
        {inProgress !== null ? (
          <div className="saved" role="group" aria-labelledby="saved-title">
            <p id="saved-title" className="saved__title">
              Game in progress
            </p>
            <p className="saved__detail" data-testid="round-counter">
              Round {inProgress.round.index + 1} of {inProgress.attempt.rounds.length}
            </p>
            <p className="saved__score">
              {savedPoints} pts · {formatMetres(startM)} m
            </p>
            {inProgress.round.status === 'active' && (
              <p className="saved__timer">Your game is saved. The current round&apos;s timer keeps running.</p>
            )}
            <div className="saved__actions">
              <button type="button" className="btn btn--primary" data-testid="resume" onClick={actions.resume}>
                Resume game
              </button>
              {confirming ? (
                <div className="confirm" role="group" aria-labelledby="confirm-title">
                  <p id="confirm-title" className="confirm__text">
                    Discard this game and start a new one?
                  </p>
                  <button
                    ref={confirmRef}
                    type="button"
                    className="btn btn--secondary"
                    data-testid="start-over-confirm"
                    onClick={actions.startOver}
                  >
                    Yes, start over
                  </button>
                  <button type="button" className="btn btn--text" data-testid="start-over-cancel" onClick={() => setConfirming(false)}>
                    Keep my game
                  </button>
                </div>
              ) : (
                <button
                  ref={startOverRef}
                  type="button"
                  className="btn btn--text"
                  data-testid="start-over"
                  onClick={() => setConfirming(true)}
                >
                  Start over
                </button>
              )}
            </div>
          </div>
        ) : completed !== null ? (
          <div className="saved" role="group" aria-labelledby="saved-title">
            <p id="saved-title" className="saved__title">Last game</p>
            <p className="saved__score">{totalPoints(completed)} pts · {formatMetres(depthFor(totalPoints(completed)))} m</p>
            <div className="saved__actions">
              <button type="button" className="btn btn--primary" data-testid="start" onClick={actions.start}>
                Play a new game
              </button>
              <button type="button" className="btn btn--text" data-testid="view-results" onClick={actions.resume}>
                View last results
              </button>
            </div>
          </div>
        ) : (
          <button type="button" className="btn btn--primary btn--large start__play" data-testid="start" onClick={actions.start}>
            Play
          </button>
        )}
        {/* Closed on every visit: it never carries `open` on mount and nothing about it is stored. */}
        <details className="rules">
          <summary>How scoring works</summary>
          <div className="rules__body">
            <h2 className="rules__label">How to play</h2>
            <ol className="rules__steps">
              <li>Seven rounds, {seconds} seconds each.</li>
              <li>{LESSON ? 'Type one answer and press Submit or Enter.' : 'Type one answer for the category shown.'}</li>
              <li>
                {LESSON
                  ? 'If the game corrects a typo, you still earn full points.'
                  : `Every point sinks Bobbin ${METRES_PER_POINT} metres: the rarer your answer, the deeper he dives.`}
              </li>
            </ol>
            <h2 className="rules__label">Scoring</h2>
            <ul className="ladder" aria-label="Tiers and points">
              {tiers.map((tier) => (
                <li key={tier}>
                  {/* A class game lists one tier, and a lone bar compares nothing. */}
                  <TierBadge tier={tier} withPoints metres variant="row" bar={tiers.length > 1} />
                </li>
              ))}
            </ul>
            <p className="scoring__note">Skip, time&apos;s up or not in our bank: 0 pts, and Bobbin holds his depth.</p>
            <p className="rules__sub">
              {LESSON ? 'Classroom' : 'Practice'} game · about 3 minutes · {LESSON?.preview ? 'preview only' : 'saved on this device'}
            </p>
          </div>
        </details>
        {/* The window's layout box, the last child of main: Bobbin bobbing at the surface under the ship (4.1). */}
        <div className="dive-wrap">
          <DiveWindow mode="start" baseM={startM} depthM={startM} stops={startStops} stopsM={startStopsM} landing="none" tier={null} glance={0} />
        </div>
      </main>
      {!LESSON && (
        <footer className="start__resources">
          <a className="start__study" href="./study/">Study your own questions</a>
          <a href="./teacher-kit/">Make a class game</a>
          <a href="./teacher-kit/offbeat-teacher-kit.zip" download>Download Teacher Kit (ZIP)</a>
        </footer>
      )}
    </>
  )
}
