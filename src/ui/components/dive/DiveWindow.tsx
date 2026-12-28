// The dive window (docs/UI_BRIEF.md 3.4 to 3.8, 6.10, 6.13): a framed, aria-hidden view of
// the dive. The camera stays on Bobbin at a fixed fraction of the window's height while the
// water column, a 1,400 px slice anchored at the depth this window mounted at, scrolls past
// him by translateY at 0.5 px per metre. CSS does all of the motion: the column's transform
// changes only on the commit that lands a round, and every effect is a keyframe whose resting
// style is its finished or invisible state. No rAF, no timer, no listener, nothing measured.
import { memo } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { TIER_POINTS } from '../../../engine'
import type { Tier } from '../../../engine'
import { cssVars } from '../../css'
import {
  CHEERS,
  DIVE_MS,
  LAMP_ON_M,
  METRES_PER_POINT,
  PALE_WATER_M,
  PULLEY_ABOVE_SURFACE_PX,
  PX_PER_M,
  RUSH,
  RUSH_LEN,
  RUSH_X,
  SLICE_ABOVE_PX,
  SLICE_MARGIN_PX,
  SONAR_RINGS,
  SPIN_MS,
  SPLASH_DX,
  TILT_DEG,
  WAKE,
  WAKE_BUBBLES,
  ZONES,
  crossingDelayMs,
  formatMetres,
  isTier,
  sliceFor,
  zoneFor,
} from '../../depth'
import { aliveAt } from '../../landing'
import { useReducedMotion } from '../../useReducedMotion'
import { Bobbin } from '../Bobbin'
import type { BobbinPose } from '../Bobbin'
import { TierMark } from '../TierMark'
import type { TimerBand } from '../Timer'
import { LANDMARK_ART, placesInSlice } from './landmarks'

export type DiveLanding = 'none' | 'scored' | 'held'

export interface DiveWindowProps {
  mode: 'start' | 'round'
  /** Depth when this window mounted: anchors the slice. */
  baseM: number
  /** Current depth; equals baseM until the round lands. */
  depthM: number
  /** stopsKey(attempt.rounds): one entry per finalized round. */
  stops: string
  /**
   * stopDepthsKey(attempt.rounds): each finalized round's cumulative depth from the engine's
   * round.points. The screens always pass it; a window rendered on its own without it (the unit
   * tests' synthetic dives) places each scoring stop by its tier's table points instead.
   */
  stopsM?: string
  /** The round that just landed while mounted, else 'none'. */
  landing: DiveLanding
  /** The landed tier when landing === 'scored'. */
  tier: Tier | null
  /** Hint count of the current round. */
  glance: number
  /** The answer box holds text while the round is active (4.2). */
  watching?: boolean
  /** bandFor(remainingMs) while active, else 'calm' (4.2). */
  band?: TimerBand
  /** The carried descent's metres, 0 for none (3.6). Fixed for the window's life. */
  carryM?: number
  carryTier?: Tier | null
  /** Milliseconds into the carried descent at mount. */
  carryElapsed?: number
}

/** The sky body keeps this far inside the window's inner top, and this far above the waterline. */
const SKY_INSET_PX = 8
const SKY_BODY_PX = 40

function ring(key: string, i: number): ReactNode {
  return <span key={key} className="dive__ring" style={cssVars({ '--i': i })} />
}

function wake(key: string, i: number): ReactNode {
  const w = WAKE[i] ?? WAKE[0]
  return <span key={key} className="dive__wake" style={cssVars({ '--i': i, '--x': `${w.x}px`, '--s': `${w.s}px`, '--dx': `${w.dx}px` })} />
}

function streak(key: string, i: number): ReactNode {
  return (
    <span
      key={key}
      className="dive__streak"
      style={cssVars({ '--i': i, '--x': `${RUSH_X[i] ?? 50}%`, '--len': `${RUSH_LEN[i] ?? 20}px` })}
    />
  )
}

function splash(key: string, top: number): ReactNode {
  return (
    <div key={key} className="dive__splash" style={{ top }}>
      <span className="dive__splash-ring" />
      {SPLASH_DX.map((dx, i) => (
        <span key={i} className="dive__drop" style={cssVars({ '--i': i, '--dx': `${dx}px` })} />
      ))}
    </div>
  )
}

/**
 * The variables that drive a descent of `tier` (3.5, 3.6). The rings take the window's own ring
 * hue for the tier (--ring-*), bright on the navy water of both schemes (styles.css).
 */
function descentVars(tier: Tier): Record<string, string | number> {
  const ms = DIVE_MS[tier]
  return {
    '--dive-ms': `${ms}ms`,
    '--tilt': `${TILT_DEG[tier]}deg`,
    '--spin-ms': `${SPIN_MS[tier]}ms`,
    '--spins': Math.ceil(ms / SPIN_MS[tier]),
    '--ring-colour': `var(--ring-${tier})`,
  }
}

/** Cumulative depths of the stops: the engine's (stopsM) when given, else each tier's table points. */
function stopDepths(kinds: readonly string[], stopsM: string | undefined): number[] {
  const given = stopsM === undefined || stopsM === '' ? [] : stopsM.split(',').map(Number)
  if (given.length === kinds.length && given.every(Number.isFinite)) return given
  let m = 0
  return kinds.map((kind) => {
    if (isTier(kind)) m += TIER_POINTS[kind] * METRES_PER_POINT
    return m
  })
}

function DiveWindowView({
  mode,
  baseM,
  depthM,
  stops,
  stopsM,
  landing,
  tier,
  glance,
  watching = false,
  band = 'calm',
  carryM = 0,
  carryTier = null,
  carryElapsed = 0,
}: DiveWindowProps) {
  const motion = !useReducedMotion()
  const scored = landing === 'scored' && tier !== null ? tier : null
  // A carried window keeps its extended slice for life; the carried motion stops when its own round lands.
  const carried = landing === 'none' && carryM > 0 && carryTier !== null ? carryTier : null

  // The slice (3.5): y(m) is a depth's offset from the slice's top, in px.
  const extraPx = carryM * PX_PER_M
  const slice = sliceFor(baseM, carryM)
  const y = (m: number): number => (m - slice.topM) * PX_PER_M
  const inSlice = (top: number, h: number): boolean => top + h > -SLICE_MARGIN_PX && top < slice.heightPx + SLICE_MARGIN_PX

  // The cable pays out from the A-frame's pulley; its lower end is always on the camera line.
  const cableTop = Math.max(y(0) - PULLEY_ABOVE_SURFACE_PX, -SLICE_MARGIN_PX)
  const cableLen = y(depthM) - cableTop
  const shift = (depthM - baseM) * PX_PER_M

  const classes = ['dive', `dive--${mode}`]
  if (band === 'warn') classes.push('dive--warn')
  else if (band === 'urgent') classes.push('dive--urgent')
  // Rings play where he arrives: in pale (light-scheme) water they take the darker tier hues.
  if (depthM < PALE_WATER_M) classes.push('dive--pale')
  let style: Record<string, string | number> = { '--dive-ms': '0ms' }
  let pose: BobbinPose = 'idle'
  if (scored !== null) {
    classes.push('dive--landing')
    style = { ...descentVars(scored), '--lamp-delay': `${crossingDelayMs(baseM, depthM, LAMP_ON_M, DIVE_MS[scored])}ms` }
    pose = CHEERS[scored] ? 'cheer' : 'dive'
  } else if (landing === 'held') {
    pose = 'shrug'
  } else if (carried !== null) {
    const fromM = baseM - carryM
    classes.push('dive--carry')
    style = {
      ...descentVars(carried),
      '--elapsed': `${carryElapsed}ms`,
      '--carry-y': `${extraPx}px`,
      '--cable-from': cableLen - extraPx,
    }
    if (fromM < LAMP_ON_M && baseM >= LAMP_ON_M) {
      classes.push('dive--carry-lamp')
      style['--lamp-delay'] = `${crossingDelayMs(fromM, baseM, LAMP_ON_M, DIVE_MS[carried])}ms`
    }
    pose = CHEERS[carried] ? 'carry-cheer' : 'carry-dive'
  }
  const poseClass =
    pose === 'cheer'
      ? 'dive__pose dive__pose--cheer'
      : pose === 'carry-cheer'
        ? 'dive__pose dive__pose--carry-cheer'
        : pose === 'shrug'
          ? 'dive__pose dive__pose--shrug'
          : 'dive__pose'

  // Stops: one plate per played round at its cumulative depth, the trail of the dive.
  const kinds = stops === '' ? [] : stops.split(',')
  const depths = stopDepths(kinds, stopsM)
  const stopNodes = kinds.map((kind, i) => {
    const scoring = isTier(kind)
    const stopM = depths[i] ?? 0
    const top = y(stopM)
    if (!inSlice(top - 9, 18)) return null
    // The newest stop waits for him: it pops in behind his hull when he arrives (3.5).
    const isNew = i === kinds.length - 1 && (scored !== null || carried !== null)
    const stopClasses = ['dive__stop']
    if (!scoring) stopClasses.push('dive__stop--zero')
    if (!scoring && stopM === 0) stopClasses.push('dive__stop--surface')
    if (isNew) stopClasses.push('dive__stop--new')
    return (
      <span key={i} className={stopClasses.join(' ')} style={{ top }}>
        <TierMark kind={scoring ? kind : 'zero'} size={12} />
      </span>
    )
  })

  const places = placesInSlice(baseM, carryM)
  // Zone lines in the column; their plates in the plates layer, which moves with the column in
  // lockstep and paints above the speed streaks and the frame's inner shade (styles.css).
  const zoneLines: ReactNode[] = []
  const zonePlates: ReactNode[] = []
  for (const zone of ZONES) {
    const top = y(zone.from)
    if (!inSlice(top, 30)) continue
    if (zone.from > 0) {
      zoneLines.push(
        <div key={`line-${zone.key}`} className={zone.from >= LAMP_ON_M ? 'dive__zone dive__zone--deep' : 'dive__zone'} style={{ top }} />,
      )
    }
    // The surface labels also leave room for the ship's keel and a held stop at 0 m.
    const plateStyle = cssVars({
      top,
      '--line-offset': `${(zone.from - depthM) * PX_PER_M}px`,
      '--plate-gap': zone.from === 0 ? '12px' : '6px',
    })
    zonePlates.push(
      <div key={`plate-${zone.key}`} className="dive__plate" style={plateStyle}>
        {zone.name}
      </div>,
      <div key={`tag-${zone.key}`} className="dive__plate dive__tag" style={plateStyle}>
        {formatMetres(zone.from)} m
      </div>,
    )
  }

  // Motion-only children: a landing's (keys l-*) or, while carrying, the carried ones still alive (keys c-*).
  const rig: ReactNode[] = []
  const streaks: ReactNode[] = []
  let splashNode: ReactNode = null
  if (motion && scored !== null) {
    for (let i = 0; i < SONAR_RINGS[scored]; i++) rig.push(ring(`l-ring-${i}`, i))
    for (let i = 0; i < WAKE_BUBBLES[scored]; i++) rig.push(wake(`l-wake-${i}`, i))
    for (let i = 0; i < RUSH[scored]; i++) streaks.push(streak(`l-streak-${i}`, i))
    if (baseM === 0) splashNode = splash('l-splash', y(0))
  } else if (motion && landing === 'held') {
    rig.push(<span key="l-sigh" className="dive__sigh" />)
  } else if (motion && carried !== null) {
    const at = carryElapsed
    for (let i = 0; i < SONAR_RINGS[carried]; i++) if (aliveAt('ring', i, carried, at)) rig.push(ring(`c-ring-${i}`, i))
    for (let i = 0; i < WAKE_BUBBLES[carried]; i++) if (aliveAt('wake', i, carried, at)) rig.push(wake(`c-wake-${i}`, i))
    for (let i = 0; i < RUSH[carried]; i++) if (aliveAt('streak', i, carried, at)) streaks.push(streak(`c-streak-${i}`, i))
    if (baseM - carryM === 0 && aliveAt('splash', 0, carried, at)) splashNode = splash('c-splash', y(0))
  }
  if (motion && band === 'urgent') rig.push(<span key="sweat" className="dive__sigh dive__sigh--sweat" />)
  // The arrival tag is the result moment's: present at rest under reduced motion, never carried.
  if (scored !== null) {
    const tagClasses = ['dive__arrive']
    if (CHEERS[scored]) tagClasses.push('dive__arrive--large')
    const boundary = ZONES.find((zone) => zone.from >= depthM)
    const linePx = boundary ? (boundary.from - depthM) * PX_PER_M : Infinity
    if (linePx <= 75) style['--next-line'] = `${linePx}px`

    // Short windows put the tag beside the rig. At a boundary or just before it the
    // plate can be on the same row, so the reward sits higher.
    // If a right-hand landmark occupies that row, use the clear side of the cable.
    let shortTop = 3
    if (linePx <= 25) shortTop = -26
    else if (linePx === 50) shortTop = -3
    style['--short-tag-top'] = `${shortTop}px`
    const tagTop = y(depthM) + shortTop
    const rightBusy = places.some((place) => {
      if (place.id === 'flag' && depthM === place.m) return true
      if (place.side !== 'right') return false
      const top = y(place.m) - place.anchorY
      // A 22px pill plus 4px of clearance at either edge for its rim and overshoot.
      return top < tagTop + 22 + 4 && top + place.h > tagTop - 4
    })
    if (rightBusy) tagClasses.push('dive__arrive--left')
    rig.push(
      <span key="l-arrive" className={tagClasses.join(' ')}>
        +{formatMetres(depthM - baseM)} m
      </span>,
    )
  }

  // The sky body at -250 m. While the window sits at or just under the surface, it is held inside
  // the window's top (8 px in, never closer than 8 px to the waterline), so a short window never
  // cuts it in half; 30cqh is the camera's 30 % of the window (.dive is a size container).
  const skyTop = (natural: number): number | string =>
    baseM > 100
      ? natural
      : `max(${natural}px, min(calc(${SLICE_ABOVE_PX + extraPx + SKY_INSET_PX}px - var(--dive-anchor)), ${y(0) - SKY_BODY_PX - SKY_INSET_PX}px))`

  const water = `linear-gradient(to bottom, var(--sky-top) ${y(-520)}px, var(--sky-horizon) ${y(0)}px, var(--w0) ${y(0)}px, var(--w200) ${y(200)}px, var(--w1000) ${y(1000)}px, var(--w2500) ${y(2500)}px, var(--w5000) ${y(5000)}px, var(--w7000) ${y(7000)}px)`
  const snowTop = Math.max(y(200), -SLICE_MARGIN_PX)
  const deepTop = Math.max(y(LAMP_ON_M), -SLICE_MARGIN_PX)
  const showFloor = places.some((p) => p.id === 'floor')
  // The column and the plates layer share their box and their transform, so they move as one.
  const columnBox: CSSProperties = {
    top: -(SLICE_ABOVE_PX + extraPx),
    height: slice.heightPx,
    transform: shift !== 0 ? `translateY(${-shift}px)` : undefined,
  }

  return (
    <div className={classes.join(' ')} aria-hidden="true" data-zone={zoneFor(depthM).key} style={cssVars(style)}>
      <div className="dive__camera">
        <div className="dive__column" style={columnBox}>
          <div className="dive__water" style={{ inset: 0, background: water }} />
          <div className="dive__shade" />
          {deepTop - snowTop > 0 ? <div className="dive__snow" style={{ top: snowTop, height: deepTop - snowTop }} /> : null}
          <div className="dive__snow dive__snow--deep" style={{ top: deepTop, bottom: 0 }} />
          {inSlice(y(0) - 1, 2) ? <div className="dive__surface" style={{ top: y(0) - 1 }} /> : null}
          {places.map((p) => {
            const Art = LANDMARK_ART[p.id]
            const top = y(p.m) - p.anchorY
            const sky = p.id === 'moon' || p.id === 'sun'
            const box: CSSProperties = {
              top: p.keel ? `calc(${top}px + var(--bobbin-keel))` : sky ? skyTop(top) : top,
              width: p.full ? '100%' : p.w,
              height: p.h,
            }
            if (p.side === 'right') box.right = p.inset
            else box.left = p.inset
            return (
              <svg
                key={p.key}
                className={`dive__lm dive__lm--${p.id}`}
                style={box}
                viewBox={`0 0 ${p.w} ${p.h}`}
                preserveAspectRatio={p.full ? 'none' : undefined}
                aria-hidden="true"
                focusable="false"
              >
                <Art />
              </svg>
            )
          })}
          {showFloor ? <div className="dive__seabed" style={{ top: `calc(${y(7000) + 40}px + var(--bobbin-keel))`, bottom: -SLICE_MARGIN_PX }} /> : null}
          {zoneLines}
          <div className="dive__cable" style={{ top: cableTop, transform: `scaleY(${cableLen})` }} />
          {stopNodes}
          {splashNode}
        </div>
        <div className="dive__plates" style={{ ...columnBox, ...cssVars({ '--travel': `${carried ? extraPx : shift}px` }) }}>
          {zonePlates}
        </div>
        <div className="dive__rig">
          <div className="dive__bobbin">
            <div className={poseClass}>
              <Bobbin lit={depthM >= LAMP_ON_M} pose={pose} glance={glance} watch={watching} />
            </div>
          </div>
          <svg className="dive__bubbles" viewBox="66 2 26 26" aria-hidden="true" focusable="false">
            <circle cx="78" cy="14" r="3" />
            <circle cx="88" cy="24" r="2" />
            <circle cx="70" cy="6" r="1.6" />
          </svg>
          {rig}
        </div>
      </div>
      {streaks.length > 0 ? <div className="dive__rush">{streaks}</div> : null}
    </div>
  )
}

/** Memoised on primitives only, so the round screen's 250 ms clock ticks never re-render it (6.13). */
export const DiveWindow = memo(DiveWindowView)
