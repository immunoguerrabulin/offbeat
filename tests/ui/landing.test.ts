// The carry's module state and pure helpers (docs/UI_BRIEF.md 3.6, 6.1b): the landing record,
// carryFor, which decides whether the next round's window continues a descent, and aliveAt,
// which says which landing effects are still running a given time into a dive.
import { afterEach, describe, expect, it } from 'vitest'
import { aliveAt, carryFor, readLanding, recordLanding } from '../../src/ui/landing'
import type { LandingRecord } from '../../src/ui/landing'
import { DIVE_MS } from '../../src/ui/depth'

const REC: LandingRecord = { attemptId: 'a1', roundIndex: 2, fromM: 900, toM: 1900, tier: 'exceptional', at: 10_000 }
const NEXT = { attemptId: 'a1', roundIndex: 3, now: 10_400, motion: true }

describe('recordLanding and readLanding', () => {
  afterEach(() => recordLanding(null))

  it('readLanding returns the last record unchanged, and null once a zero landing is recorded', () => {
    recordLanding(REC)
    expect(readLanding()).toBe(REC)
    expect(readLanding()).toEqual({ attemptId: 'a1', roundIndex: 2, fromM: 900, toM: 1900, tier: 'exceptional', at: 10_000 })
    recordLanding(null)
    expect(readLanding()).toBeNull()
  })
})

describe('carryFor', () => {
  it('carries into the next round of the same attempt while the descent is still playing', () => {
    expect(carryFor(REC, NEXT)).toEqual({ fromM: 900, toM: 1900, tier: 'exceptional', elapsedMs: 400 })
  })

  it('is null for another attempt, a round that is not the next one, or a null record', () => {
    expect(carryFor(REC, { ...NEXT, attemptId: 'a2' })).toBeNull()
    expect(carryFor(REC, { ...NEXT, roundIndex: 4 })).toBeNull()
    expect(carryFor(REC, { ...NEXT, roundIndex: 2 })).toBeNull()
    expect(carryFor(null, NEXT)).toBeNull()
  })

  it('is null from DIVE_MS + 1,100 ms after the landing', () => {
    const end = REC.at + DIVE_MS.exceptional + 1100
    expect(carryFor(REC, { ...NEXT, now: end - 1 })).not.toBeNull()
    expect(carryFor(REC, { ...NEXT, now: end })).toBeNull()
    const familiar = { ...REC, tier: 'familiar' as const, toM: 1000 }
    expect(carryFor(familiar, { ...NEXT, now: REC.at + DIVE_MS.familiar + 1099 })).not.toBeNull()
    expect(carryFor(familiar, { ...NEXT, now: REC.at + DIVE_MS.familiar + 1100 })).toBeNull()
  })

  it('is null with reduced motion', () => {
    expect(carryFor(REC, { ...NEXT, motion: false })).toBeNull()
  })
})

describe('aliveAt', () => {
  it('keeps the last Exceptional ring alive until it ends (1,650 + 440 + 900 ms)', () => {
    expect(aliveAt('ring', 4, 'exceptional', 2900)).toBe(true)
    expect(aliveAt('ring', 4, 'exceptional', 2990)).toBe(false)
  })

  it('drops a Familiar wake bubble once its 560 ms rise is over', () => {
    expect(aliveAt('wake', 0, 'familiar', 600)).toBe(false)
    expect(aliveAt('wake', 0, 'familiar', 500)).toBe(true)
  })

  it('times the streaks by 0.7 of the dive and the splash by its 620 ms', () => {
    expect(aliveAt('streak', 9, 'exceptional', 1799)).toBe(true)
    expect(aliveAt('streak', 9, 'exceptional', 1800)).toBe(false)
    expect(aliveAt('splash', 0, 'uncommon', 619)).toBe(true)
    expect(aliveAt('splash', 0, 'uncommon', 620)).toBe(false)
  })
})
