import { memo } from 'react'
import { describeDive, isTier } from '../depth'
import { TierMark } from './TierMark'
import type { MarkKind } from './TierMark'

/** A slot string's mark: a tier, or one of the log's own kinds; anything else reads as pending. */
function asKind(slot: string): MarkKind {
  return isTier(slot) || slot === 'zero' || slot === 'current' ? slot : 'pending'
}

/**
 * Seven tank slots that fill with the dive, in play order: a played round shows its tier
 * mark (a held bar for no points), the current round a gold box with a caret, later rounds
 * an empty box. The round screen's one role="img"; its label lists every played round.
 * Memoised on the `slots` string (slotsKey), so a clock tick never re-renders it.
 */
export const DiveLog = memo(function DiveLog({ slots }: { slots: string }) {
  const kinds = slots === '' ? [] : slots.split(',').map(asKind)
  return (
    <svg className="divelog" role="img" aria-label={describeDive(slots)} viewBox="0 0 108 18" width="108" height="18">
      {kinds.map((kind, i) => (
        <TierMark key={i} kind={kind} size={12} x={16 * i} y={0} />
      ))}
      {kinds.map((kind, i) =>
        kind === 'current' ? (
          <path key={`caret-${i}`} className="divelog__caret" d={`M${16 * i + 2} 18 L${16 * i + 6} 14 L${16 * i + 10} 18 Z`} />
        ) : null,
      )}
    </svg>
  )
})
