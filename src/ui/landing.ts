// The carry across Next (docs/UI_BRIEF.md 3.6, 6.1b).
//
// When Next is pressed while a descent is still playing, the next round's window finishes it
// with negative animation delays. The round that lands records its descent here (module state
// only: no storage, no listener), and the next round reads it once, when it mounts live. A
// reload, Resume, reduced motion and jsdom never carry, because the record dies with the page
// and carryFor refuses it without motion.
import type { Tier } from '../engine'
import { DIVE_MS } from './depth'

/** A scoring landing, recorded on the commit that started its descent. */
export interface LandingRecord {
  attemptId: string
  roundIndex: number
  fromM: number
  toM: number
  tier: Tier
  /** performance.now() within a frame of that commit. */
  at: number
}

/** A descent the next round's window continues: from, to, its tier, and how far into it the window mounts. */
export interface Carry {
  fromM: number
  toM: number
  tier: Tier
  elapsedMs: number
}

/** The last ring ends DIVE_MS + 1,190 ms in; a carry is offered up to DIVE_MS + 1,100 ms. */
const CARRY_TAIL_MS = 1100

/** The surface splash ends by then: the ring is 600 ms, the last droplet 80 + 500 ms. */
const SPLASH_END_MS = 620

let last: LandingRecord | null = null

/** Record the landing that just committed (null for a zero round, so nothing carries past it). */
export function recordLanding(rec: LandingRecord | null): void {
  last = rec
}

/** The last record, unchanged. Read-only, so StrictMode's double initializer call is harmless. */
export function readLanding(): LandingRecord | null {
  return last
}

/** The carry for the round `roundIndex` of `attemptId`, or null unless the record is its predecessor's, motion is on and the descent is still playing. */
export function carryFor(
  rec: LandingRecord | null,
  o: { attemptId: string; roundIndex: number; now: number; motion: boolean },
): Carry | null {
  if (rec === null || !o.motion) return null
  if (rec.attemptId !== o.attemptId || rec.roundIndex !== o.roundIndex - 1) return null
  const elapsedMs = o.now - rec.at
  if (!(elapsedMs >= 0) || elapsedMs >= DIVE_MS[rec.tier] + CARRY_TAIL_MS) return null
  return { fromM: rec.fromM, toM: rec.toM, tier: rec.tier, elapsedMs }
}

/** Whether a landing effect is still running `elapsedMs` into a dive of `tier` (3.6, step 4). */
export function aliveAt(kind: 'ring' | 'wake' | 'streak' | 'splash', i: number, tier: Tier, elapsedMs: number): boolean {
  const dive = DIVE_MS[tier]
  switch (kind) {
    case 'ring':
      return dive - 150 + 110 * i + 900 > elapsedMs
    case 'wake':
      return 70 * i + 0.8 * dive > elapsedMs
    case 'streak':
      return 60 * i + 0.7 * dive > elapsedMs
    case 'splash':
      return elapsedMs < SPLASH_END_MS
  }
}
