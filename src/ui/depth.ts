// Depth: the score made visible (docs/UI_BRIEF.md 3.1 to 3.6, 6.1).
//
// Pure display arithmetic on the engine's numbers. Depth is totalPoints(attempt) times
// METRES_PER_POINT; a round's own depth change is round.points times the same factor. Nothing
// here decides an outcome, a score or a round boundary.
import { TIERS, TIER_LABELS, TIER_POINTS } from '../engine'
import type { RoundState, Tier } from '../engine'

export const METRES_PER_POINT = 10
/** The window's fixed scale: CSS px per metre, never viewport units (3.3). */
export const PX_PER_M = 0.5
export const LAMP_ON_M = 1000
/** A perfect game; the floor is drawn --bobbin-keel below this line (3.8). */
export const FLOOR_M = 7000
/** 3.5; plus carryM / 2 on a carried window. */
export const SLICE_ABOVE_PX = 260
/** Plus carryM / 2 on a carried window. */
export const SLICE_HEIGHT_PX = 1400
export const PULLEY_ABOVE_SURFACE_PX = 62
/** A box this close outside the slice is still drawn, so nothing pops in at the slice's edge. */
export const SLICE_MARGIN_PX = 40
/**
 * Shallower than this, the light scheme's water is pale and the window's sonar and arrival rings
 * take the light tier hues; from here down the water is navy and they keep the bright ones.
 */
export const PALE_WATER_M = 500

/**
 * The column slice of a window mounted at `baseM` (3.5): its top depth and its height in px. It
 * starts 260 px above the camera line, plus half the carried distance on a carried window.
 */
export function sliceFor(baseM: number, carryM = 0): { topM: number; heightPx: number } {
  return { topM: baseM - SLICE_ABOVE_PX / PX_PER_M - carryM, heightPx: SLICE_HEIGHT_PX + carryM * PX_PER_M }
}

export type ZoneKey = 'shallows' | 'gloaming' | 'lantern-dark' | 'quiet' | 'trench'
export interface Zone {
  key: ZoneKey
  name: string
  /** The zone owns its lower bound: 200 m is The Gloaming. */
  from: number
  /** The summary's title for a dive that ends in this zone. */
  title: string
}

export const ZONES: readonly Zone[] = [
  { key: 'shallows', name: 'The Shallows', from: 0, title: 'Snorkeler' },
  { key: 'gloaming', name: 'The Gloaming', from: 200, title: 'Free diver' },
  { key: 'lantern-dark', name: 'Lantern Dark', from: 1000, title: 'Lamp bearer' },
  { key: 'quiet', name: 'The Quiet', from: 2500, title: 'Pressure proof' },
  { key: 'trench', name: 'The Trench', from: 5000, title: 'Trench keeper' },
]

const SHALLOWS: Zone = ZONES[0] as Zone

export const depthFor = (totalPoints: number): number => totalPoints * METRES_PER_POINT

/** The last zone whose lower bound is at or below `m` (anything shallower than 0 m: The Shallows). */
export function zoneFor(m: number): Zone {
  let zone = SHALLOWS
  for (const z of ZONES) if (z.from <= m) zone = z
  return zone
}

/** "1,400": the en-US thousands separator whatever the device locale. */
export const formatMetres = (m: number): string => Math.round(m).toLocaleString('en-US')

export const COUNT_MS: Record<Tier, number> = { familiar: 300, 'less-obvious': 400, uncommon: 500, obscure: 650, exceptional: 850 }
export const DIVE_MS: Record<Tier, number> = { familiar: 700, 'less-obvious': 900, uncommon: 1100, obscure: 1400, exceptional: 1800 }
export const TILT_DEG: Record<Tier, number> = { familiar: 16, 'less-obvious': 16, uncommon: 18, obscure: 20, exceptional: 24 }
export const WAKE_BUBBLES: Record<Tier, number> = { familiar: 2, 'less-obvious': 3, uncommon: 4, obscure: 5, exceptional: 8 }
export const SONAR_RINGS: Record<Tier, number> = { familiar: 1, 'less-obvious': 2, uncommon: 3, obscure: 4, exceptional: 5 }
export const SPIN_MS: Record<Tier, number> = { familiar: 240, 'less-obvious': 240, uncommon: 240, obscure: 240, exceptional: 150 }
export const CHEERS: Record<Tier, boolean> = { familiar: false, 'less-obvious': false, uncommon: false, obscure: true, exceptional: true }
export const RUSH: Record<Tier, number> = { familiar: 0, 'less-obvious': 2, uncommon: 4, obscure: 6, exceptional: 10 }
/** % of the window width; every x is outside Bobbin's lane in the narrowest panel (3.7). */
export const RUSH_X = [8, 88, 20, 76, 14, 82, 26, 70, 4, 94] as const
/** px */
export const RUSH_LEN = [22, 16, 28, 18, 14, 26, 20, 24, 16, 28] as const
/** px */
export const SPLASH_DX = [-14, 4, 16] as const
export const VERDICT: Record<Tier, string> = {
  familiar: 'Wading in',
  'less-obvious': 'Nice drop',
  uncommon: 'Going under',
  obscure: 'Deep cut',
  exceptional: 'Full fathom',
}
export const WAKE = [
  { x: -22, s: 7, dx: -10 },
  { x: 14, s: 5, dx: 8 },
  { x: -8, s: 9, dx: -4 },
  { x: 24, s: 6, dx: 12 },
  { x: -30, s: 5, dx: -14 },
  { x: 4, s: 8, dx: 2 },
  { x: 18, s: 6, dx: 10 },
  { x: -16, s: 7, dx: -8 },
] as const

/** The JS twin of --ease-dive, so the counted depth and the moving water agree frame by frame. */
export const easeOutCubic = (p: number): number => 1 - Math.pow(1 - p, 3)

/** Milliseconds into an ease-out-cubic move from `from` to `to` lasting `durationMs` at which it passes `at` (0 if it does not cross it). */
export function crossingDelayMs(from: number, to: number, at: number, durationMs: number): number {
  if (!(from < at && to >= at)) return 0
  return Math.round(durationMs * (1 - Math.cbrt(1 - (at - from) / (to - from))))
}

/** A played round's mark: its tier when it scored, 'zero' otherwise. */
function playedKind(round: RoundState): Tier | 'zero' {
  return round.outcome === 'recognized' && round.tier !== null ? round.tier : 'zero'
}

/** "less-obvious,zero,uncommon": one entry per finalized round, in play order (a primitive for memo; advance() reuses the rounds array). */
export function stopsKey(rounds: readonly RoundState[]): string {
  return rounds
    .filter((round) => round.status === 'finalized')
    .map(playedKind)
    .join(',')
}

/**
 * "300,300,800": the cumulative depth in metres after each finalized round, in play order, from
 * the engine's round.points (a primitive for memo, beside stopsKey). The window places its stops
 * on these depths, so its trail always agrees with the HUD depth and the summary profile.
 */
export function stopDepthsKey(rounds: readonly RoundState[]): string {
  let m = 0
  return rounds
    .filter((round) => round.status === 'finalized')
    .map((round) => {
      m += round.points * METRES_PER_POINT
      return String(m)
    })
    .join(',')
}

/** "familiar,zero,current,pending,...": one entry per round for the dive log ('current' only for `activeIndex`, which the caller passes only while that round is active). */
export function slotsKey(rounds: readonly RoundState[], activeIndex: number | null): string {
  return rounds
    .map((round) => {
      if (round.status === 'finalized') return playedKind(round)
      return round.index === activeIndex ? 'current' : 'pending'
    })
    .join(',')
}

/** Whether a stops, slots or mark string names one of the engine's tiers. */
export function isTier(kind: string): kind is Tier {
  return Object.prototype.hasOwnProperty.call(TIER_LABELS, kind)
}

/** Dive log label: "Dive log: n of 7 rounds played. Round 1: Familiar. Round 2: no points." */
export function describeDive(slots: string): string {
  const kinds = slots === '' ? [] : slots.split(',')
  const parts: string[] = []
  kinds.forEach((kind, i) => {
    if (isTier(kind)) parts.push(`Round ${i + 1}: ${TIER_LABELS[kind]}`)
    else if (kind === 'zero') parts.push(`Round ${i + 1}: no points`)
  })
  const head = `Dive log: ${parts.length} of ${kinds.length} rounds played.`
  return parts.length > 0 ? `${head} ${parts.join('. ')}.` : head
}

/** Profile label: "Dive profile: 3,150 metres, The Quiet. Round 1: Less obvious, down to 300 metres. Round 2: no points, held at 300 metres. ..." */
export function describeProfile(rounds: readonly RoundState[], finalM: number): string {
  const parts: string[] = []
  let m = 0
  for (const round of rounds) {
    if (round.status !== 'finalized') continue
    const kind = playedKind(round)
    m += round.points * METRES_PER_POINT
    parts.push(
      kind === 'zero'
        ? `Round ${round.index + 1}: no points, held at ${formatMetres(m)} metres`
        : `Round ${round.index + 1}: ${TIER_LABELS[kind]}, down to ${formatMetres(m)} metres`,
    )
  }
  const head = `Dive profile: ${formatMetres(finalM)} metres, ${zoneFor(finalM).name}.`
  return parts.length > 0 ? `${head} ${parts.join('. ')}.` : head
}

export type DiveLine =
  | { kind: 'down'; deltaM: number; toM: number; zone: Zone; entered: boolean }
  | { kind: 'hold'; atM: number }

/** The card's dive line (4.3): `depthM` is the depth after this round. */
export function diveLine(round: RoundState, depthM: number): DiveLine {
  if (round.points <= 0) return { kind: 'hold', atM: depthM }
  const deltaM = round.points * METRES_PER_POINT
  const zone = zoneFor(depthM)
  return { kind: 'down', deltaM, toM: depthM, zone, entered: zoneFor(depthM - deltaM).key !== zone.key }
}

/** The summary's goal line: "350 m short of The Quiet"; in the Trench "N m short of the floor"; at 7,000 m "You touched the floor". */
export function nextGoal(finalM: number): string {
  const next = ZONES.find((zone) => zone.from > finalM)
  if (next !== undefined) return `${formatMetres(next.from - finalM)} m short of ${next.name}`
  if (finalM < FLOOR_M) return `${formatMetres(FLOOR_M - finalM)} m short of the floor`
  return 'You touched the floor'
}

/**
 * The goal line's second sentence: "Uncommon in round 3 would have reached it.", or null
 * when no single answer would have. All seven rounds are used, so the answer is counted in place of
 * the game's lowest-scoring round (the first one on a tie), never on top of the total. It names the
 * least rare tier that is enough.
 */
export function goalHint(rounds: readonly RoundState[], finalM: number): string | null {
  if (finalM >= FLOOR_M) return null
  const goalM = ZONES.find((zone) => zone.from > finalM)?.from ?? FLOOR_M
  let low: RoundState | null = null
  for (const round of rounds) {
    if (round.status === 'finalized' && (low === null || round.points < low.points)) low = round
  }
  if (low === null) return null
  const withoutLowM = finalM - depthFor(low.points)
  const tier = TIERS.find((t) => withoutLowM + depthFor(TIER_POINTS[t]) >= goalM)
  return tier === undefined ? null : `${TIER_LABELS[tier]} in round ${low.index + 1} would have reached it.`
}
