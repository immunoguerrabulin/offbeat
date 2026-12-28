import { TIER_LABELS, TIER_POINTS } from '../../engine'
import type { Tier } from '../../engine'
import { METRES_PER_POINT, formatMetres } from '../depth'
import { TierMark } from './TierMark'

interface TierBadgeProps {
  tier: Tier
  /** Also show the tier's points ("Uncommon 50 pts"). */
  withPoints?: boolean
  /** With the points, also the depth they are worth ("50 pts · 500 m"). */
  metres?: boolean
  /** 'pill' (default): a compact badge. 'row': a ladder line with a dotted leader before the points. */
  variant?: 'pill' | 'row'
  /** Row only: in place of the leader, a second line with the points as a bar, on one linear scale from zero. */
  bar?: boolean
}

/** A tier's colour is never shown alone: the mark (a tank level or a star) always sits next to the tier's name. */
export function TierBadge({ tier, withPoints = false, metres = false, variant = 'pill', bar = false }: TierBadgeProps) {
  const points = TIER_POINTS[tier]
  const row = variant === 'row'
  const bars = row && bar
  return (
    <span className={row ? `badge badge--row${bars ? ' badge--bar' : ''} badge--${tier}` : `badge badge--${tier}`}>
      <TierMark kind={tier} size={row ? 16 : 14} />
      <span className="badge__label">{TIER_LABELS[tier]}</span>
      {row && !bars ? <span className="badge__leader" aria-hidden="true" /> : null}
      {withPoints ? (
        <span className="badge__points">
          {points} pts{metres ? ` · ${formatMetres(points * METRES_PER_POINT)} m` : null}
        </span>
      ) : null}
      {bars ? (
        <span className={`badge__bar mark--${tier}`} aria-hidden="true" style={{ width: `${(points / TIER_POINTS.exceptional) * 100}%` }} />
      ) : null}
    </span>
  )
}
