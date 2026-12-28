import { describe, expect, it } from 'vitest'
import { TIERS, TIER_LABELS, TIER_POINTS, totalPoints } from '../../src/engine'
import type { RoundState, Tier } from '../../src/engine'
import {
  CHEERS,
  DIVE_MS,
  RUSH,
  RUSH_LEN,
  RUSH_X,
  SONAR_RINGS,
  SPIN_MS,
  WAKE,
  WAKE_BUBBLES,
  ZONES,
  crossingDelayMs,
  depthFor,
  describeDive,
  describeProfile,
  diveLine,
  easeOutCubic,
  formatMetres,
  goalHint,
  nextGoal,
  sliceFor,
  slotsKey,
  stopDepthsKey,
  stopsKey,
  zoneFor,
} from '../../src/ui/depth'
import { freshAttempt, playRounds } from '../fixtures/attempts'

function round(rounds: readonly RoundState[], i: number): RoundState {
  const r = rounds[i]
  if (r === undefined) throw new Error(`no round ${i}`)
  return r
}

describe('depth.ts', () => {
  it('zoneFor: each zone owns its lower bound', () => {
    const at = (m: number) => zoneFor(m).key
    expect(at(0)).toBe('shallows')
    expect(at(199)).toBe('shallows')
    expect(at(200)).toBe('gloaming')
    expect(at(999)).toBe('gloaming')
    expect(at(1000)).toBe('lantern-dark')
    expect(at(2499)).toBe('lantern-dark')
    expect(at(2500)).toBe('quiet')
    expect(at(4999)).toBe('quiet')
    expect(at(5000)).toBe('trench')
    expect(at(7000)).toBe('trench')
    expect(at(-50)).toBe('shallows')
    expect(ZONES.map((z) => z.title)).toEqual(['Snorkeler', 'Free diver', 'Lamp bearer', 'Pressure proof', 'Trench keeper'])
  })

  it('formatMetres uses the en-US separator; depthFor is ten metres a point', () => {
    expect(formatMetres(1400)).toBe('1,400')
    expect(formatMetres(0)).toBe('0')
    expect(formatMetres(7000)).toBe('7,000')
    expect(formatMetres(899.6)).toBe('900')
    expect(depthFor(315)).toBe(3150)
  })

  it('crossingDelayMs inverts the ease-out cubic', () => {
    expect(crossingDelayMs(900, 1400, 1000, 1100)).toBe(79)
    expect(crossingDelayMs(500, 1500, 1000, 1800)).toBe(371)
    expect(crossingDelayMs(1200, 1700, 1000, 900)).toBe(0)
    // The eased curve really is at the boundary at that moment.
    const t = crossingDelayMs(500, 1500, 1000, 1800) / 1800
    expect(500 + 1000 * easeOutCubic(t)).toBeCloseTo(1000, -1)
  })

  it('the per-tier dials are monotone and the effect tables are complete', () => {
    expect(DIVE_MS.familiar).toBeLessThan(DIVE_MS.exceptional)
    expect(SONAR_RINGS).toEqual({ familiar: 1, 'less-obvious': 2, uncommon: 3, obscure: 4, exceptional: 5 })
    expect(Object.values(RUSH)).toEqual([0, 2, 4, 6, 10])
    expect(RUSH_X).toHaveLength(RUSH.exceptional)
    expect(RUSH_LEN).toHaveLength(RUSH.exceptional)
    expect(WAKE).toHaveLength(WAKE_BUBBLES.exceptional)
    expect(SPIN_MS.exceptional).toBeLessThan(SPIN_MS.familiar)
    expect(CHEERS.obscure && CHEERS.exceptional && !CHEERS.uncommon).toBe(true)
  })

  it('describeDive reads the dive log slots, and slotsKey / stopsKey follow the engine state', () => {
    const one = playRounds(freshAttempt(), [{ kind: 'tier', tier: 'familiar' }])
    // playRounds advances after the round, so round 2 is pending (not yet displayed).
    expect(stopsKey(one.rounds)).toBe('familiar')
    expect(slotsKey(one.rounds, null)).toBe('familiar,pending,pending,pending,pending,pending,pending')
    expect(slotsKey(one.rounds, 1)).toBe('familiar,current,pending,pending,pending,pending,pending')
    const label = describeDive(slotsKey(one.rounds, 1))
    expect(label).toContain('1 of 7 rounds played')
    expect(label).toContain('Round 1: Familiar')
    expect(label).toBe('Dive log: 1 of 7 rounds played. Round 1: Familiar.')

    expect(describeDive('current,pending,pending,pending,pending,pending,pending')).toBe('Dive log: 0 of 7 rounds played.')
    expect(describeDive('less-obvious,zero,exceptional,pending,pending,pending,pending')).toBe(
      'Dive log: 3 of 7 rounds played. Round 1: Less obvious. Round 2: no points. Round 3: Exceptional.',
    )
  })

  it('a zero round is a zero slot and a held stop', () => {
    const a = playRounds(freshAttempt(), [{ kind: 'tier', tier: 'uncommon' }, { kind: 'skip' }, { kind: 'text', text: 'zzzz not a thing' }])
    expect(stopsKey(a.rounds)).toBe('uncommon,zero,zero')
    expect(describeProfile(a.rounds, depthFor(totalPoints(a)))).toBe(
      'Dive profile: 500 metres, The Gloaming. Round 1: Uncommon, down to 500 metres. Round 2: no points, held at 500 metres. Round 3: no points, held at 500 metres.',
    )
  })

  it('diveLine: same zone, entered zone and a zero round', () => {
    const a = playRounds(freshAttempt(), [
      { kind: 'tier', tier: 'less-obvious' }, // 0 -> 300 m: enters The Gloaming
      { kind: 'tier', tier: 'familiar' }, // 300 -> 400 m: same zone
      { kind: 'skip' }, // holds at 400 m
    ])
    expect(diveLine(round(a.rounds, 0), 300)).toEqual({ kind: 'down', deltaM: 300, toM: 300, zone: zoneFor(300), entered: true })
    expect(diveLine(round(a.rounds, 1), 400)).toMatchObject({ kind: 'down', deltaM: 100, toM: 400, entered: false })
    expect(diveLine(round(a.rounds, 1), 400)).toMatchObject({ zone: { name: 'The Gloaming' } })
    expect(diveLine(round(a.rounds, 2), 400)).toEqual({ kind: 'hold', atM: 400 })
    expect(depthFor(totalPoints(a))).toBe(400)
  })

  it('nextGoal names what lies deeper', () => {
    expect(nextGoal(0)).toBe('200 m short of The Gloaming')
    expect(nextGoal(2150)).toBe('350 m short of The Quiet')
    expect(nextGoal(2500)).toBe('2,500 m short of The Trench')
    expect(nextGoal(3150)).toBe('1,850 m short of The Trench')
    expect(nextGoal(4990)).toBe('10 m short of The Trench')
    expect(nextGoal(6500)).toBe('500 m short of the floor')
    expect(nextGoal(7000)).toBe('You touched the floor')
    expect(nextGoal(5000)).toBe('2,000 m short of the floor')
  })

  describe('goalHint: the one answer that would have reached the goal', () => {
    const E = 'exceptional'
    const O = 'obscure'
    const U = 'uncommon'
    const L = 'less-obvious'
    const F = 'familiar'
    const hintFor = (game: readonly (Tier | 0)[]): [number, string | null] => {
      const a = playRounds(freshAttempt(), game.map((tier) => (tier === 0 ? { kind: 'skip' } : { kind: 'tier', tier })))
      const finalM = depthFor(totalPoints(a))
      return [finalM, goalHint(a.rounds, finalM)]
    }
    const one = (tier: Tier, n: number) => `${TIER_LABELS[tier]} in round ${n} would have reached it.`

    it('names the least rare tier that is enough, in the lowest-scoring round', () => {
      expect(hintFor([0, 0, 0, 0, 0, 0, 0])).toEqual([0, one(L, 1)])
      expect(hintFor([E, O, 0, F, 0, 0, 0])).toEqual([1850, one(O, 3)])
      // The gap is 500 m: exactly an Uncommon is enough, because a zone owns its lower bound.
      expect(hintFor([E, E, 0, 0, 0, 0, 0])).toEqual([2000, one(U, 3)])
      expect(hintFor([E, E, E, E, E, E, U])).toEqual([6500, one(E, 7)])
    })

    it('counts the uplift over a round that already scored, not the full worth of the tier', () => {
      // 700 m short, but an Obscure in round 7 would add only 450 m to its Less obvious.
      expect(hintFor([E, E, E, E, E, E, L])).toEqual([6300, one(E, 7)])
      // 100 m short with a Familiar in every low round: a Less obvious adds 200 m.
      expect(hintFor([E, E, F, F, F, F, 0])).toEqual([2400, one(F, 7)])
      expect(hintFor([O, O, U, F, F, F, F])).toEqual([2400, one(L, 4)])
    })

    it('says nothing when no single answer would have been enough, or at the floor', () => {
      expect(hintFor([E, 0, 0, 0, 0, 0, 0])).toEqual([1000, null])
      expect(hintFor([E, E, U, 0, 0, 0, 0])).toEqual([2500, null])
      expect(hintFor([E, E, E, E, E, 0, 0])).toEqual([5000, null])
      expect(hintFor([E, E, E, E, E, E, E])).toEqual([7000, null])
      expect(goalHint(freshAttempt().rounds, 0)).toBeNull()
      // A 1,000 m gap is an Exceptional only where a round scored nothing.
      expect(hintFor([E, E, E, E, E, E, 0])).toEqual([6000, one(E, 7)])
      expect(hintFor([U, U, L, F, F, F, F])).toEqual([1700, one(E, 4)])
      expect(hintFor([L, L, L, L, L, L, L])).toEqual([2100, one(O, 1)])
    })

    it('is always true: that answer reaches the goal and the next tier down does not', () => {
      const kinds: readonly (Tier | 0)[] = [0, ...TIERS]
      let checked = 0
      // Every multiset of seven outcomes, once each.
      const walk = (game: (Tier | 0)[], from: number): void => {
        if (game.length === 7) {
          const points = game.map((k) => (k === 0 ? 0 : TIER_POINTS[k]))
          const base = freshAttempt().rounds
          const rounds = base.map((r, i): RoundState => ({ ...r, status: 'finalized', points: points[i] ?? 0 }))
          const finalM = depthFor(points.reduce((a, b) => a + b, 0))
          const goalM = ZONES.find((z) => z.from > finalM)?.from ?? 7000
          const reaches = (tier: Tier): boolean => finalM + depthFor(TIER_POINTS[tier] - Math.min(...points)) >= goalM
          const named = finalM >= 7000 ? undefined : TIERS.find(reaches)
          const hint = goalHint(rounds, finalM)
          if (named === undefined) expect(hint, game.join()).toBeNull()
          else expect(hint, game.join()).toBe(one(named, points.indexOf(Math.min(...points)) + 1))
          checked++
          return
        }
        for (let i = from; i < kinds.length; i++) walk([...game, kinds[i] as Tier | 0], i)
      }
      walk([], 0)
      expect(checked).toBe(792)
    })
  })

  it('stopDepthsKey carries each finalized round cumulative depth from the engine points', () => {
    const a = playRounds(freshAttempt(), [{ kind: 'tier', tier: 'less-obvious' }, { kind: 'skip' }, { kind: 'tier', tier: 'uncommon' }])
    expect(stopDepthsKey(a.rounds)).toBe('300,300,800')
    expect(stopDepthsKey(a.rounds).split(',').map(Number).pop()).toBe(depthFor(totalPoints(a)))
    expect(stopDepthsKey(freshAttempt().rounds)).toBe('')
  })

  it('sliceFor is the one slice geometry: 260 px above the camera, 1,400 px tall, extended by a carry', () => {
    expect(sliceFor(900)).toEqual({ topM: 380, heightPx: 1400 })
    expect(sliceFor(1000, 1000)).toEqual({ topM: -520, heightPx: 1900 })
  })
})
