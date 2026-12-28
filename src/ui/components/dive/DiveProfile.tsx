// The summary's dive profile (docs/UI_BRIEF.md 3.9, 6.10): the window zoomed out to the whole
// dive, not following anyone. Vertical positions are percentages of its inner height, so
// nothing is measured: the sky strip is the top 12 %, and the water maps 0 m .. spanM onto
// 12..92 %. The cable runs from the surface to the final depth, with repeated holds counted together,
// and Bobbin rides a track whose end is the final depth. With `reveal` (first visit, motion
// allowed) the CSS grows the cable, Bobbin rides its end, the stops pop as it passes them, the
// lamp comes on at 1,000 m, and he cheers with two gold rings on arrival. Without it the base
// styles are the finished drawing.
import type { CSSProperties, ReactNode } from 'react'
import type { RoundState } from '../../../engine'
import { cssVars } from '../../css'
import { FLOOR_M, LAMP_ON_M, METRES_PER_POINT, PALE_WATER_M, ZONES, crossingDelayMs, describeProfile, zoneFor } from '../../depth'
import type { Zone } from '../../depth'
import { Bobbin } from '../Bobbin'
import { TierMark } from '../TierMark'
import { LANDMARK_ART, PLACES, PROFILE_PLACES } from './landmarks'
import type { Place } from './landmarks'

export interface DiveProfileProps {
  rounds: readonly RoundState[]
  /** The final depth: totalPoints(attempt) times 10 m. */
  finalM: number
  /** Play the cable-grow reveal (first visit and motion allowed). */
  reveal: boolean
}

/** The reveal's length: the cable, the ride and the hero count share it (3.9). */
export const REVEAL_MS = 1200
/** Landmarks are drawn at 60 % of their size in the profile. */
const SCALE = 0.6
/** A full plate needs a band of at least 9.5 % of the profile below its line; a compact one fits 5.1 %. */
const FULL_BAND_PCT = 9.5
const COMPACT_BAND_PCT = 5.1

/** The depth the profile spans: always 500 to 600 m of water below the final depth, 1,500 to 7,600 m (3.9). */
export function profileSpan(finalM: number): number {
  return Math.min(7600, Math.max(1500, Math.ceil((finalM + 600) / 500) * 500))
}

const round2 = (n: number): number => Math.round(n * 100) / 100

export interface ProfilePlate {
  zone: Zone
  /** The line's position, % of the profile's height. */
  topPct: number
  compact: boolean
}

/**
 * The zone lines inside the span, each with its name plate (full where the band below the line, up to the next line
 * or the frame's bottom, is at least 9.5 % of the height, else compact), and the surface's plate while the 0..200 m
 * band is at least 5.1 % of it. `lines` excludes the surface, which is not a zone line.
 */
export function profilePlates(finalM: number): { lines: ProfilePlate[]; plates: ProfilePlate[] } {
  const span = profileSpan(finalM)
  const f = (m: number): number => round2(12 + (80 * m) / span)
  const zones = ZONES.filter((z) => z.from > 0 && z.from <= span)
  const lines = zones.map((zone, i) => {
    const next = zones[i + 1]
    const below = (next !== undefined ? f(next.from) : 100) - f(zone.from)
    return { zone, topPct: f(zone.from), compact: below < FULL_BAND_PCT }
  })
  const plates = [...lines]
  const shallows = ZONES[0]
  const surfaceBand = f(200) - f(0)
  if (shallows !== undefined && surfaceBand >= COMPACT_BAND_PCT) {
    plates.unshift({ zone: shallows, topPct: f(0), compact: surfaceBand < FULL_BAND_PCT })
  }
  return { lines, plates }
}

/** A stop's plate, and the step between two plates side by side (px). */
const STOP_PX = 18
const SLOT_PX = 20
/**
 * The slots a stop tries, right of the cable only (the lamp's cone and the left-hand landmarks keep
 * the left): a scoring stop on the cable first, a zero stop beside the stop it shares a depth with.
 */
const SCORING_SLOTS = [0, 1, 2, 3] as const
const ZERO_SLOTS = [1, 2, 3, 0] as const
/** The widest slot a stop normally takes. Crowded rows can use the spare slots below. */
export const PROFILE_SLOT_MAX = 3
/** Minimum clearance for the right-hand landmarks: the usual outer plate's edge plus 4 px. */
export const PROFILE_SLOT_CLEAR_PX = PROFILE_SLOT_MAX * SLOT_PX + STOP_PX / 2 + 4
/** Where other stops, the hull or the flag fill the usual slots, step further right inside the frame. */
const SPARE_SLOTS = [4, 5, 6] as const
/** The flag at 60 %: 24 x 33.6 px, its base on the floor, its left edge at the profile's lane edge. */
const FLAG_W = 40 * 0.6
const FLAG_H = 56 * 0.6
/** Bobbin's hull radius as a share of his box (r 39 of the 120 viewBox). */
const HULL_SHARE = 0.33
/** The smallest inner height and the Bobbin of each profile layout: phones (240 or 280 px tall) and the desktop panel. */
const PHONE = { heightPx: 236, bobbinPx: 56 } as const
const PANEL = { heightPx: 440, bobbinPx: 72 } as const

export interface ProfileStop {
  /** Cumulative depth after the round (the engine's points). */
  m: number
  zero: boolean
}

/**
 * Lateral slots for the profile's stops: slot k puts a plate's centre k x 20 px right of the cable,
 * and a 2 px tick joins an offset plate to the cable, so the trail stays one line. On the compressed
 * scale rounds a few hundred metres apart would pile up, so a stop steps right when it would overlap
 * an earlier stop, half-hide behind Bobbin's hull or stand on the flag; never left, where the lamp's
 * cone and the left-hand landmarks are. The scoring stop at the final depth stays behind him, as the
 * newest stop does in the round window; a zero round held at the final depth sits beside him, clear
 * of his hull, so a game that ends on zero rounds still shows them. Display arithmetic on the
 * percentage scale for the smallest height the layout can have, so nothing is measured (6.16 rule 7).
 */
export function profileSlots(stops: readonly ProfileStop[], finalM: number, heightPx: number, bobbinPx: number): number[] {
  const span = profileSpan(finalM)
  const px = (m: number): number => ((12 + (80 * m) / span) / 100) * heightPx
  const bobbinY = px(finalM)
  const reach = bobbinPx / 2 + STOP_PX / 2
  const hull = bobbinPx * HULL_SHARE + STOP_PX / 2
  const half = STOP_PX / 2
  // The flag stands on the floor beside his lane (spans that reach 7,000 m), base at the profile's keel.
  const flagBase = px(FLOOR_M) + bobbinPx * 0.465
  const flag =
    span >= FLOOR_M ? { top: flagBase - FLAG_H, bottom: flagBase, left: bobbinPx / 2 + 4, right: bobbinPx / 2 + 4 + FLAG_W } : null
  const placed: { m: number; y: number; k: number; zero: boolean }[] = []
  return stops.map(({ m, zero }) => {
    const y = px(m)
    let k = 0
    // A 0 m game draws Bobbin idle at the surface beside the ship with every stop behind him (3.9).
    if (finalM > 0 && (zero || m !== finalM)) {
      const clear = (slot: number): boolean => {
        const x = slot * SLOT_PX
        if (Math.abs(y - bobbinY) < reach && x < hull) return false
        return flag === null || !(y + half > flag.top && y - half < flag.bottom && x + half > flag.left && x - half < flag.right)
      }
      const free = (slot: number): boolean => clear(slot) && !placed.some((p) => p.k === slot && Math.abs(p.y - y) < SLOT_PX)
      const order = zero ? ZERO_SLOTS : SCORING_SLOTS
      // Consecutive holds share one counted marker. Keep nearby depths in distinct slots.
      const group = zero ? placed.find((p) => p.zero && p.m === m) : undefined
      k = group?.k ?? order.find(free) ?? SPARE_SLOTS.find(free) ?? order.find(clear) ?? 0
    }
    placed.push({ m, y, k, zero })
    return k
  })
}

/** Space between a held landmark and the zone line below it, and between two landmarks (px). */
const LANDMARK_GAP_PX = 2

export interface ProfilePlacement {
  /** CSS `top` of the drawing. */
  top: string
  /** The drawing's top edge (px) in a profile `heightPx` tall. */
  topPx: (heightPx: number) => number
  /** Held on the short phone profile, it would touch the landmark above it on its side: CSS hides it there. */
  tight: boolean
}

/**
 * Where a side landmark is drawn in the profile. Drawings keep a fixed size while the depth scale
 * shrinks, so a deep dive would push the anglerfish or the vent through the next zone line. Each
 * is held above that line wherever its zone's band has room for it, at the smallest height.
 */
export function profilePlacement(place: Place, finalM: number): ProfilePlacement {
  const span = profileSpan(finalM)
  const pct = (m: number): number => round2(12 + (80 * m) / span)
  const at = (p: Place): Omit<ProfilePlacement, 'tight'> & { held: boolean } => {
    const h = round2(p.h * SCALE)
    const anchor = round2(p.anchorY * SCALE)
    const next = ZONES.find((zone) => zone.from > p.m)
    const own = zoneFor(p.m)
    const natural = `${pct(p.m)}% - ${anchor}px`
    const naturalPx = (heightPx: number): number => (pct(p.m) / 100) * heightPx - anchor
    if (next === undefined) return { top: `calc(${natural})`, topPx: naturalPx, held: false }
    const lift = round2(h + LANDMARK_GAP_PX)
    const roomPx = ((pct(next.from) - pct(own.from)) / 100) * PHONE.heightPx
    if (roomPx < lift) return { top: `calc(${natural})`, topPx: naturalPx, held: false }
    const heldPx = (heightPx: number): number => (pct(next.from) / 100) * heightPx - lift
    return {
      top: `min(${natural}, ${pct(next.from)}% - ${lift}px)`,
      topPx: (heightPx) => Math.min(naturalPx(heightPx), heldPx(heightPx)),
      held: heldPx(PHONE.heightPx) < naturalPx(PHONE.heightPx),
    }
  }
  const { top, topPx, held } = at(place)
  const tight =
    held &&
    PROFILE_PLACES.some(
      (p) =>
        p.side === place.side &&
        p.m < place.m &&
        at(p).topPx(PHONE.heightPx) + p.h * SCALE + LANDMARK_GAP_PX > topPx(PHONE.heightPx),
    )
  return { top, topPx, tight }
}

const placeOf = (key: string): Place => {
  const place = PLACES.find((p) => p.key === key)
  if (place === undefined) throw new Error(`Unknown landmark place: ${key}`)
  return place
}

function art(key: string, id: Place['id'], w: number, h: number, box: CSSProperties, full = false, tight = false): ReactNode {
  const Art = LANDMARK_ART[id]
  return (
    <svg
      key={key}
      className={`dive__lm dive__lm--${id}${tight ? ' profile__lm--tight' : ''}`}
      style={box}
      viewBox={`0 0 ${w} ${h}`}
      preserveAspectRatio={full ? 'none' : undefined}
      aria-hidden="true"
      focusable="false"
    >
      <Art />
    </svg>
  )
}

export function DiveProfile({ rounds, finalM, reveal }: DiveProfileProps) {
  const span = profileSpan(finalM)
  const f = (m: number): number => round2(12 + (80 * m) / span)
  const { lines, plates } = profilePlates(finalM)
  const cheer = reveal && finalM > 0

  const played = rounds.filter((round) => round.status === 'finalized')
  let m = 0
  const entries = played.map((round) => {
    m += round.points * METRES_PER_POINT
    const scored = round.outcome === 'recognized' && round.tier !== null && round.points > 0
    return { round, m, scored, zero: !scored }
  })
  const slots = profileSlots(entries, finalM, PHONE.heightPx, PHONE.bobbinPx)
  const slotsWide = profileSlots(entries, finalM, PANEL.heightPx, PANEL.bobbinPx)

  const water = `linear-gradient(to bottom, var(--sky-top) 0%, var(--sky-horizon) ${f(0)}%, var(--w0) ${f(0)}%, var(--w200) ${f(200)}%, var(--w1000) ${f(1000)}%, var(--w2500) ${f(2500)}%, var(--w5000) ${f(5000)}%, var(--w7000) ${f(7000)}%)`

  // Mirror the ship so the hull clears every stop to the right of the cable. In the 150 x 84
  // drawing the pulley is at x=6 and the keel is at y=78. Anchor those to the cable and the
  // waterline respectively, scaling down as needed to fit the whole ship in the 12 % sky.
  const sky = placeOf('moon')
  const ship = placeOf('ship')
  const pulleyPct = 100 - (6 / ship.w) * 100
  const keelPct = (78 / ship.h) * 100
  const scene: ReactNode[] = [
    art('moon', 'moon', sky.w, sky.h, { top: `calc(6% - ${(sky.h * SCALE) / 2}px)`, right: '12%', width: sky.w * SCALE, height: sky.h * SCALE }),
    art('sun', 'sun', sky.w, sky.h, { top: `calc(6% - ${(sky.h * SCALE) / 2}px)`, right: '12%', width: sky.w * SCALE, height: sky.h * SCALE }),
    art('ship', 'ship', ship.w, ship.h, {
      top: `${f(0)}%`,
      left: '50%',
      height: `min(12cqh, ${round2(ship.h * SCALE)}px)`,
      transform: `translate(-${pulleyPct}%, -${keelPct}%) scaleX(-1)`,
    }),
  ]
  for (const p of PROFILE_PLACES) {
    if (p.m > span) continue
    const w = round2(p.w * SCALE)
    const placement = profilePlacement(p, finalM)
    const box: CSSProperties = { top: placement.top, width: w, height: round2(p.h * SCALE) }
    if (p.side === 'right') {
      // Allow for spare slots only where a stop is level with this landmark, at either
      // layout's smallest height (a held landmark sits at a different depth in each).
      let clear = PROFILE_SLOT_CLEAR_PX
      entries.forEach((entry, i) => {
        const level = [PHONE.heightPx, PANEL.heightPx].some((heightPx) => {
          const y = (f(entry.m) / 100) * heightPx - placement.topPx(heightPx)
          return y >= -STOP_PX / 2 && y <= p.h * SCALE + STOP_PX / 2
        })
        if (!level) return
        const k = Math.max(slots[i] ?? 0, slotsWide[i] ?? 0)
        clear = Math.max(clear, k * SLOT_PX + STOP_PX / 2 + 4)
      })
      box.right = `clamp(2px, 50% - ${clear + w}px, ${p.percent ?? 4}%)`
      box.maxWidth = `calc(50% - ${clear + 2}px)`
    } else {
      // The narrow profile's compact labels occupy the first 74 px. Save at least
      // 24 px for the chest and octopus even in a panel narrowed by a scrollbar.
      box.right = 'min(50% + var(--lane-half), 100% - 100px)'
      box.maxWidth = 'max(24px, 50% - var(--lane-half) - 76px)'
    }
    scene.push(art(p.key, p.id, p.w, p.h, box, false, placement.tight))
  }
  if (span >= FLOOR_M) {
    const floor = placeOf('floor')
    const flag = placeOf('flag')
    const at = `${f(FLOOR_M)}%`
    scene.push(
      art('floor', 'floor', floor.w, floor.h, { top: `calc(${at} - ${round2(floor.anchorY * SCALE)}px + var(--profile-keel))`, left: 0, width: '100%', height: round2(floor.h * SCALE) }, true),
      <div key="seabed" className="profile__seabed" style={{ top: `calc(${at} + ${round2(40 * SCALE)}px + var(--profile-keel))` }} />,
      art('flag', 'flag', flag.w, flag.h, {
        top: `calc(${at} - ${round2(flag.anchorY * SCALE)}px + var(--profile-keel))`,
        left: 'calc(50% + var(--lane-half))',
        width: round2(flag.w * SCALE),
        height: round2(flag.h * SCALE),
      }),
    )
  }

  // Each stop pops as the growing cable passes its cumulative depth. A run of holds at
  // the same depth shares a single ×N marker. At 0 m the stops stay behind Bobbin.
  const stops = entries.map(({ round, m: at, scored }, i) => {
    const held = !scored && finalM > 0
    if (held && entries[i - 1]?.zero) return null
    const count = held ? entries.filter((entry) => entry.zero && entry.m === at).length : 1
    const classes = ['profile__stop']
    if (!scored) classes.push('profile__stop--zero')
    if (count > 1) classes.push('profile__stop--group')
    const style: CSSProperties = { top: `${f(at)}%`, ...cssVars({ '--slot': slots[i] ?? 0, '--slot-wide': slotsWide[i] ?? 0 }) }
    if (reveal) style.animationDelay = `${crossingDelayMs(0, finalM, at, REVEAL_MS)}ms`
    return (
      <span key={round.index} className={classes.join(' ')} style={style} aria-hidden="true">
        {count > 1 ? `×${count}` : <TierMark kind={scored && round.tier !== null ? round.tier : 'zero'} size={12} />}
      </span>
    )
  })

  const reach = `${round2(f(finalM) - f(0))}%`
  const classes = ['dive', 'dive--profile']
  if (reveal) classes.push('dive--reveal')
  // The arrival rings play at the final depth: in pale (light-scheme) water they take the darker gold.
  if (finalM < PALE_WATER_M) classes.push('dive--pale')
  const style = finalM >= LAMP_ON_M ? cssVars({ '--lamp-at': `${crossingDelayMs(0, finalM, LAMP_ON_M, REVEAL_MS)}ms` }) : undefined

  // The drawing is the image's content, its one label says it all: every plate is aria-hidden too, so an
  // accessibility tree that does not prune an image's children still reads only the label (3.10).
  return (
    <div className={classes.join(' ')} role="img" aria-label={describeProfile(rounds, finalM)} style={style}>
      <div className="profile__water" style={{ background: water }} />
      <div className="profile__surface" style={{ top: `${f(0)}%` }} />
      {/* Before the scene, so a landmark that reaches over a line is not struck through by it. */}
      {lines.map((line) => (
        <div
          key={`line-${line.zone.key}`}
          className={line.zone.from >= LAMP_ON_M ? 'profile__zone profile__zone--deep' : 'profile__zone'}
          style={{ top: `${line.topPct}%` }}
        />
      ))}
      {scene}
      {plates.map((plate) => (
        <div
          key={`plate-${plate.zone.key}`}
          className={plate.compact ? 'profile__plate profile__plate--compact' : 'profile__plate'}
          style={{ top: `${plate.topPct}%` }}
          aria-hidden="true"
        >
          {plate.zone.name}
        </div>
      ))}
      {finalM > 0 ? <div className="profile__cable" style={{ top: `${f(0)}%`, height: reach }} /> : null}
      {stops}
      <div className="profile__track" style={{ top: `${f(0)}%`, height: reach }}>
        <div className="profile__rig">
          <div className="dive__bobbin">
            <div className={cheer ? 'dive__pose dive__pose--cheer' : 'dive__pose'}>
              <Bobbin lit={finalM >= LAMP_ON_M} pose={cheer ? 'cheer' : 'idle'} glance={0} />
            </div>
          </div>
          <svg className="dive__bubbles" viewBox="66 2 26 26" aria-hidden="true" focusable="false">
            <circle cx="78" cy="14" r="3" />
            <circle cx="88" cy="24" r="2" />
            <circle cx="70" cy="6" r="1.6" />
          </svg>
          {cheer ? (
            <>
              <span key="ring-0" className="dive__ring" style={cssVars({ '--i': 0 })} />
              <span key="ring-1" className="dive__ring" style={cssVars({ '--i': 1 })} />
            </>
          ) : null}
        </div>
      </div>
    </div>
  )
}
