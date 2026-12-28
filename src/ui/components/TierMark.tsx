import type { Tier } from '../../engine'

export type MarkKind = Tier | 'zero' | 'pending' | 'current'

/** Fill height of the tank per tier, in viewBox units: quarters of the 11-unit inside (2.5). */
const FILL: Partial<Record<MarkKind, number>> = {
  familiar: 2.75,
  'less-obvious': 5.5,
  uncommon: 8.25,
  obscure: 11,
}
/** The tank's inside floor (y), so each fill grows up from it. */
const FLOOR_Y = 15.5

const STAR =
  'M10.00 1.40 L12.29 7.64 L18.94 7.90 L13.71 12.01 L15.53 18.40 L10.00 14.70 L4.47 18.40 L6.29 12.01 L1.06 7.90 L7.71 7.64 Z'

interface TierMarkProps {
  kind: MarkKind
  size: number
  /** Only when nested inside another svg (the dive log). */
  x?: number
  y?: number
}

/**
 * A tank that fills by quarters, a star for Exceptional, a level bar for a zero round, an
 * empty box for a round not played yet (gold for the current one). Matches the engine's
 * share glyphs and reads without colour. Decorative: always beside text or inside a label.
 */
export function TierMark({ kind, size, x, y }: TierMarkProps) {
  const fill = FILL[kind]
  return (
    <svg
      className={`mark mark--${kind}`}
      viewBox="0 0 20 20"
      width={size}
      height={size}
      x={x}
      y={y}
      aria-hidden="true"
      focusable="false"
    >
      {kind === 'exceptional' ? (
        <path className="mark__star" d={STAR} />
      ) : (
        <>
          <rect className="mark__box" x="1.5" y="1.5" width="17" height="17" rx="3" />
          {fill !== undefined ? <rect className="mark__fill" x="4.5" y={FLOOR_Y - fill} width="11" height={fill} rx="0.5" /> : null}
          {kind === 'zero' ? <rect className="mark__fill" x="5" y="9" width="10" height="2" /> : null}
        </>
      )}
    </svg>
  )
}
