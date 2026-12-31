import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { SHARE_TITLE, buildShareText, isTypoCorrection, totalPoints } from '../../engine'
import type { AttemptState } from '../../engine'
import { LESSON, QUESTIONS_BY_ID } from '../../content'
import { CountUp } from '../components/CountUp'
import { DiveProfile, REVEAL_MS } from '../components/dive/DiveProfile'
import { HomeButton } from '../components/HomeButton'
import { ShareButton } from '../components/ShareButton'
import { ShareTicket } from '../components/ShareTicket'
import { TierBadge } from '../components/TierBadge'
import { TypoCorrection } from '../components/TypoCorrection'
import { METRES_PER_POINT, depthFor, formatMetres, goalHint, nextGoal, zoneFor } from '../depth'
import { outcomeLabel, pointsLabel, truncateQuote } from '../labels'
import { readRevealed, writeRevealed } from '../storage'
import type { GameActions } from '../useAttempt'
import { useReducedMotion } from '../useReducedMotion'

interface SummaryScreenProps {
  attempt: AttemptState
  notice: ReactNode
  actions: GameActions
}

/**
 * The dive card (docs/UI_BRIEF.md 4.4): the depth reached is the hero, then the zone, the title,
 * the next goal and the points; the profile draws the whole dive; the ticket shows the share
 * text; the recap lists every round with its depth change. On the first visit (and with motion
 * allowed) the profile's cable grows back down while the hero counts, then Bobbin cheers and the
 * title stamps in. A reload shows the finished screen: the session guard is read once.
 */
export function SummaryScreen({ attempt, notice, actions }: SummaryScreenProps) {
  const total = totalPoints(attempt)
  const finalM = depthFor(total)
  const zone = zoneFor(finalM)
  // A class game has no tiers to choose between, so its goal line is the distance alone.
  const hint = LESSON ? null : goalHint(attempt.rounds, finalM)
  // The ticket and clipboard keep the lesson title private.
  const share = buildShareText(attempt)
  const shareText = LESSON ? share.replace(SHARE_TITLE, 'Offbeat - Classroom') : share

  // The reveal plays once per completion: read once, so `played` never changes while mounted.
  const reducedMotion = useReducedMotion()
  const [played] = useState(() => readRevealed() === attempt.id)
  useEffect(() => {
    writeRevealed(attempt.id)
  }, [attempt.id])
  const reveal = !played && !reducedMotion

  // The summary replaces the round under the player's focus (or opens straight from a
  // reload): the heading takes focus so the screen is announced, with the total as its
  // description. It is not interactive, so it shows no focus ring (.no-ring).
  const headingRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true })
  }, [])

  return (
    <>
      <header className="topbar">
        {LESSON ? <p className="wordmark">Offbeat</p> : <HomeButton onHome={actions.home} />}
        <p className="topbar__sub">{LESSON ? <>Classroom · <bdi>{LESSON.title}</bdi></> : 'Practice game'}</p>
      </header>
      <main className="summary">
        {notice}
        <h1 ref={headingRef} className="summary__title no-ring" tabIndex={-1} aria-describedby="total">
          Game complete
        </h1>
        <div className={reveal ? 'divecard divecard--reveal' : 'divecard'}>
          <p className="divecard__depth">
            <span className="visually-hidden">Depth reached </span>
            <CountUp testId="depth" target={finalM} from={0} durationMs={reveal ? REVEAL_MS : 0} format={formatMetres} />
            <span className="divecard__unit"> m</span>
          </p>
          <p className="divecard__zone" data-testid="rank">
            You reached {zone.name}
          </p>
          <p className="divecard__title">
            <small>
              Title<span className="visually-hidden">: </span>
            </small>
            {zone.title}
          </p>
          <p className="divecard__next">
            {nextGoal(finalM)}
            {hint !== null ? `. ${hint}` : null}
          </p>
          {/* Plain text, final from the first frame: it describes the heading ("315 pts"). */}
          <p className="total" id="total" data-testid="total">
            <span className="total__number">{total}</span>
            <span className="total__unit"> pts</span>
          </p>
        </div>

        <div className="dive-wrap dive-wrap--profile">
          <DiveProfile rounds={attempt.rounds} finalM={finalM} reveal={reveal} />
        </div>

        {/* Share and replay sit under the ticket, live from the first frame; the recap follows. */}
        <ShareTicket text={shareText}>
          <ShareButton text={shareText} />
          <button type="button" className="btn btn--secondary" data-testid="play-again" onClick={actions.playAgain}>
            Play again
          </button>
        </ShareTicket>

        <section className="recap-section" aria-labelledby="recap-title">
          <h2 id="recap-title" className="recap-title">
            Round by round
          </h2>
          <ol className="recap" data-testid="recap">
            {attempt.rounds.map((round) => {
              const question = QUESTIONS_BY_ID.get(round.questionId)
              const scored = round.outcome === 'recognized' && round.tier !== null
              return (
                <li key={round.index} className="recap__row" data-testid="recap-row" data-points={round.points}>
                  <span className="recap__index" aria-hidden="true">
                    {round.index + 1}
                  </span>
                  <div className="recap__body">
                    <p className="recap__prompt">
                      <span className="visually-hidden">Round {round.index + 1}: </span>
                      {question?.prompt ?? round.questionId}
                    </p>
                    <p className="recap__outcome">
                      {outcomeLabel(round)}
                      {round.outcome === 'unrecognized' && round.submittedText !== null ? (
                        <span className="recap__quote">
                          {' '}
                          (<q>{truncateQuote(round.submittedText)}</q>)
                        </span>
                      ) : null}
                    </p>
                    {scored && round.tier !== null ? <TierBadge tier={round.tier} /> : null}
                    {question && round.submittedText !== null && isTypoCorrection(round, question) ? (
                      <TypoCorrection context="recap" submittedText={round.submittedText} />
                    ) : null}
                  </div>
                  <div className="recap__score">
                    <p className={scored ? 'recap__points' : 'recap__points recap__points--zero'} data-testid="recap-points">
                      {pointsLabel(round.points)}
                    </p>
                    {/* After the points, so a row's first "N pts" is still its points. */}
                    <p className="recap__depth">
                      {round.points > 0 ? `+${formatMetres(round.points * METRES_PER_POINT)} m` : 'Stayed put'}
                    </p>
                  </div>
                </li>
              )
            })}
          </ol>
        </section>
      </main>
    </>
  )
}
