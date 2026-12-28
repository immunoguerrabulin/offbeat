import type { ReactNode } from 'react'
import type { RoundState } from '../../engine'
import { COUNT_MS, VERDICT, diveLine, formatMetres } from '../depth'
import { outcomeLabel, pointsLabel, truncateQuote } from '../labels'
import { CountUp } from './CountUp'
import { TierBadge } from './TierBadge'
import { TierMark } from './TierMark'
import { TypoCorrection } from './TypoCorrection'

interface ResultCardProps {
  round: RoundState
  /** The depth after this round (the engine's total times 10 m). */
  depthM: number
  /** The round landed while its screen was mounted: the numeral counts. A reload shows it final. */
  counting: boolean
  /** A typo was accepted. Other recognized spellings keep the ordinary eyebrow. */
  corrected?: boolean
}

/**
 * "+50 pts" as a number span and a half-size unit span; the element's text is exactly
 * pointsLabel(points), so the `result-points` test id reads the same string as before.
 */
function formatPoints(points: number): ReactNode {
  const label = pointsLabel(points)
  const number = label.slice(0, -' pts'.length)
  return (
    <>
      <span className="result__points-number">{number}</span>
      <span className="result__points-unit"> pts</span>
    </>
  )
}

/**
 * The card's dive line (4.3): "Down 500 m to 1,400 m · now in Lantern Dark", or "Holding at
 * 900 m" for a zero round. The first plunge says where it started instead of repeating the
 * number: "Down 100 m from the surface · The Shallows". The middle dot is hidden from screen
 * readers, which hear a comma. It never contains the player's text and never the word "wrong".
 */
function DiveLineText({ round, depthM }: { round: RoundState; depthM: number }) {
  const line = diveLine(round, depthM)
  if (line.kind === 'hold') {
    return (
      <p className="result__dive">
        Holding at <b>{formatMetres(line.atM)} m</b>
      </p>
    )
  }
  const fromSurface = line.toM === line.deltaM
  return (
    <p className="result__dive">
      Down <b>{formatMetres(line.deltaM)} m</b>
      {fromSurface ? (
        ' from the surface'
      ) : (
        <>
          {' to '}
          <b>{formatMetres(line.toM)} m</b>
        </>
      )}
      <span aria-hidden="true"> · </span>
      <span className="visually-hidden">, </span>
      {line.entered ? `now in ${line.zone.name}` : line.zone.name}
    </p>
  )
}

/**
 * A finalized round's card, inside the result's polite live region (6.8). A screen reader hears,
 * in DOM order: "Your answer. Oganesson. +100 pts. Exceptional. Full fathom. Down 1,000 m to
 * 1,900 m, now in Lantern Dark." The tier shows as a mark, a numeral that grows with rarity, a
 * badge and a verdict word, never by colour alone. Zero outcomes get the zero rule, a muted
 * numeral and the hold line, with no mark, badge, verdict or count.
 */
export function ResultCard({ round, depthM, counting, corrected = false }: ResultCardProps) {
  const tier = round.outcome === 'recognized' ? round.tier : null
  // Both graded outcomes show what the player's answer came to; the other two describe the round.
  const eyebrow = round.outcome === 'recognized' || round.outcome === 'unrecognized' ? 'Your answer' : 'This round'
  const quoted = round.outcome === 'unrecognized' && round.submittedText !== null
  const original = corrected && round.outcome === 'recognized' ? round.submittedText : null
  const classes = ['result', tier !== null ? `result--${tier}` : 'result--zero']
  if (quoted) classes.push('result--quoted')
  if (original !== null) classes.push('result--corrected')
  return (
    <div className={classes.join(' ')} data-testid="result">
      <span className="result__rule" aria-hidden="true" />
      {original !== null ? (
        <TypoCorrection context="result" submittedText={original} />
      ) : (
        <p className="result__eyebrow">{eyebrow}</p>
      )}
      <p className="result__outcome" data-testid="result-outcome">
        {outcomeLabel(round)}
      </p>
      {quoted && round.submittedText !== null ? (
        <p className="result__quote">
          You wrote <q>{truncateQuote(round.submittedText)}</q>
        </p>
      ) : null}
      <div className="result__score">
        {tier !== null ? <TierMark kind={tier} size={28} /> : null}
        <CountUp
          as="p"
          testId="result-points"
          className="result__points"
          target={round.points}
          from={0}
          durationMs={counting && tier !== null ? COUNT_MS[tier] : 0}
          format={formatPoints}
        />
      </div>
      {tier !== null ? <TierBadge tier={tier} /> : null}
      {tier !== null ? <p className="result__verdict">{VERDICT[tier]}</p> : null}
      <DiveLineText round={round} depthM={depthM} />
    </div>
  )
}
