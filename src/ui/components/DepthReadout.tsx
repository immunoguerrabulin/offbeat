import { formatMetres, zoneFor } from '../depth'
import { useCountUp } from '../useCountUp'

interface DepthReadoutProps {
  /** The engine's total times 10 m. */
  depthM: number
  /** Metres this landing (or a carried descent) added; 0 shows the depth at once. */
  deltaM: number
  /** The descent's duration, so the digits and the water agree frame by frame. */
  durationMs: number
  /** Start the eased count this far in (a descent carried across Next, 3.6). */
  skipMs?: number
}

/**
 * The HUD's depth and zone word (4.2, 6.4): two paragraphs, plain text, no live region. The
 * `depth` test-id element holds the final formatted metres from the first frame; while a landing
 * counts, an aria-hidden twin shows the eased value, and the zone word follows that eased value,
 * so "LANTERN DARK" appears on the frame the 1,000 m line passes behind Bobbin. It uses
 * useCountUp directly (not CountUp) because the zone word needs the live value.
 */
export function DepthReadout({ depthM, deltaM, durationMs, skipMs = 0 }: DepthReadoutProps) {
  const { value, counting } = useCountUp(depthM, { from: depthM - deltaM, durationMs, skipMs })
  const shown = counting ? value : depthM
  return (
    <>
      <p className="depth">
        <span className="visually-hidden">Depth </span>
        <span className={counting ? 'count count--counting' : 'count'}>
          <span data-testid="depth">{formatMetres(depthM)}</span>
          {counting ? (
            <span className="count__twin" aria-hidden="true">
              {formatMetres(value)}
            </span>
          ) : null}
        </span>{' '}
        <span className="depth__unit">m</span>
      </p>
      <p className="depth__zone">{zoneFor(shown).name}</p>
    </>
  )
}
