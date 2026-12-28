import { describe, expect, it } from 'vitest'
import { parseAttempt, serializeAttempt } from '../../src/engine/storage'
import { currentRound, reconcile, startRound, submitAnswer } from '../../src/engine/game'
import { ATTEMPT_SCHEMA_VERSION, ROUNDS_PER_GAME, ROUND_MS, SUBMIT_GRACE_MS } from '../../src/engine/types'
import type { AttemptState } from '../../src/engine/types'
import { BANK_BY_ID, PLANETS, T0, clone, deepFreeze } from '../fixtures/questions'
import { FULL_GAME_SCRIPT, attemptStartingWith, completedAttempt, freshAttempt, playRounds } from '../fixtures/attempts'

type Json = Record<string, unknown>

/** A plain JSON object copy of an attempt, ready to be corrupted field by field. */
function json(attempt: AttemptState): Json {
  return JSON.parse(serializeAttempt(attempt)) as Json
}
function withTop(attempt: AttemptState, patch: Json): Json {
  return { ...json(attempt), ...patch }
}
function withRound(attempt: AttemptState, index: number, patch: Json): Json {
  const data = json(attempt)
  const rounds = (data.rounds as Json[]).map((r, i) => (i === index ? { ...r, ...patch } : r))
  return { ...data, rounds }
}

const inProgress = (): AttemptState => playRounds(freshAttempt(2), FULL_GAME_SCRIPT.slice(0, 3))
const activeRound = (): AttemptState => deepFreeze(startRound(inProgress(), T0 + 500_000))

describe('serializeAttempt', () => {
  it('is plain JSON of the attempt', () => {
    const complete = completedAttempt()
    const text = serializeAttempt(complete)
    expect(typeof text).toBe('string')
    expect(JSON.parse(text)).toEqual(complete)
  })
})

describe('parseAttempt round trips', () => {
  it.each([
    ['fresh', freshAttempt()],
    ['in progress, pending current round', inProgress()],
    ['in progress, active current round', activeRound()],
    ['complete', completedAttempt()],
  ])('restores a %s attempt from its JSON string as a fresh, equal object', (_label, attempt) => {
    const parsed = parseAttempt(serializeAttempt(attempt))
    expect(parsed).toEqual(attempt)
    expect(parsed).not.toBe(attempt)
    expect(parsed?.rounds).not.toBe(attempt.rounds)
    expect(Object.getPrototypeOf(parsed)).toBe(Object.prototype)
  })

  it('accepts an already-parsed value and returns a copy that does not alias the input', () => {
    const complete = completedAttempt()
    const data = json(complete)
    const parsed = parseAttempt(data)
    expect(parsed).toEqual(complete)
    expect(parsed).not.toBe(data)
    expect(parsed?.rounds[0]).not.toBe((data.rounds as Json[])[0])
    ;(data.rounds as Json[])[0]!.points = 999
    expect(parsed?.rounds[0]?.points).toBe(complete.rounds[0]?.points)
    expect(parseAttempt(complete)).toEqual(complete)
  })

  it('keeps a resumed active round\'s deadline: startRound after parse is a no-op and reconcile only expires when due', () => {
    const active = activeRound()
    const deadline = currentRound(active).deadline as number
    const resumed = deepFreeze(parseAttempt(serializeAttempt(active)) as AttemptState)
    expect(resumed).not.toBeNull()
    expect(startRound(resumed, deadline - 1)).toBe(resumed)
    expect(reconcile(resumed, deadline + SUBMIT_GRACE_MS - 1)).toBe(resumed)
    const expired = reconcile(resumed, deadline + SUBMIT_GRACE_MS)
    expect(currentRound(expired)).toMatchObject({ outcome: 'timed-out', deadline })
    expect(deadline).toBe(T0 + 500_000 + ROUND_MS)
  })

  it('restores a state the engine can keep playing', () => {
    const active = deepFreeze(startRound(attemptStartingWith(PLANETS), T0))
    const resumed = deepFreeze(parseAttempt(serializeAttempt(active)) as AttemptState)
    const { result } = submitAnswer(resumed, BANK_BY_ID, 'Eris', T0 + 2_000)
    expect(result).toMatchObject({ kind: 'recognized', points: 100 })
  })
})

describe('parseAttempt rejects', () => {
  it('invalid JSON and JSON that is not an object', () => {
    for (const raw of ['', '{', '{"a":', 'undefined', 'null', '[]', '[1,2]', '42', '"text"', 'true', '{}']) {
      expect(parseAttempt(raw)).toBeNull()
    }
  })

  it('non-object values', () => {
    for (const raw of [null, undefined, 42, Number.NaN, true, [], [completedAttempt()], new Date(T0), () => completedAttempt(), Symbol('x'), 10n]) {
      expect(parseAttempt(raw)).toBeNull()
    }
  })

  it('an attempt with an unknown, missing or prototype-polluting key', () => {
    const complete = completedAttempt()
    expect(parseAttempt(withTop(complete, { extra: 1 }))).toBeNull()
    const missing = json(complete)
    delete missing.completedAt
    expect(parseAttempt(missing)).toBeNull()
    const polluted = serializeAttempt(complete).replace(/^\{/, '{"__proto__":{"polluted":true},')
    expect(parseAttempt(polluted)).toBeNull()
    expect(({} as Json).polluted).toBeUndefined()
    const ctor = serializeAttempt(complete).replace(/^\{/, '{"constructor":{"prototype":{"polluted":true}},')
    expect(parseAttempt(ctor)).toBeNull()
    expect(({} as Json).polluted).toBeUndefined()
    expect(parseAttempt(Object.assign(Object.create({ schemaVersion: 1 }), json(complete), { schemaVersion: undefined }))).toBeNull()
  })

  it('a wrong schemaVersion, id or mode', () => {
    const complete = completedAttempt()
    expect(parseAttempt(withTop(complete, { schemaVersion: ATTEMPT_SCHEMA_VERSION + 1 }))).toBeNull()
    expect(parseAttempt(withTop(complete, { schemaVersion: String(ATTEMPT_SCHEMA_VERSION) }))).toBeNull()
    expect(parseAttempt(withTop(complete, { id: '' }))).toBeNull()
    expect(parseAttempt(withTop(complete, { id: 42 }))).toBeNull()
    expect(parseAttempt(withTop(complete, { id: null }))).toBeNull()
    expect(parseAttempt(withTop(complete, { mode: 'daily' }))).toBeNull()
  })

  it('a createdAt or completedAt that is not a finite number (or null for completedAt)', () => {
    const complete = completedAttempt()
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, '123', null, undefined, true]) {
      expect(parseAttempt(withTop(complete, { createdAt: bad }))).toBeNull()
    }
    for (const bad of [Number.NaN, Number.NEGATIVE_INFINITY, 'x', true, {}]) {
      expect(parseAttempt(withTop(complete, { completedAt: bad }))).toBeNull()
    }
    expect(parseAttempt(withTop(complete, { completedAt: null }))).toBeNull()
    expect(parseAttempt(withTop(inProgress(), { completedAt: T0 }))).toBeNull()
  })

  it('a rounds array of the wrong shape or length', () => {
    const complete = completedAttempt()
    const rounds = json(complete).rounds as Json[]
    expect(parseAttempt(withTop(complete, { rounds: 'seven' }))).toBeNull()
    expect(parseAttempt(withTop(complete, { rounds: {} }))).toBeNull()
    expect(parseAttempt(withTop(complete, { rounds: rounds.slice(0, ROUNDS_PER_GAME - 1) }))).toBeNull()
    expect(parseAttempt(withTop(complete, { rounds: [...rounds, { ...rounds[0], index: ROUNDS_PER_GAME, questionId: 'x' }] }))).toBeNull()
    expect(parseAttempt(withTop(complete, { rounds: rounds.map((r, i) => (i === 3 ? null : r)) }))).toBeNull()
    expect(parseAttempt(withTop(complete, { rounds: [rounds[1], rounds[0], ...rounds.slice(2)] }))).toBeNull()
    expect(parseAttempt(withRound(complete, 2, { index: 3 }))).toBeNull()
    expect(parseAttempt(withRound(complete, 2, { extra: true }))).toBeNull()
    const roundMissingTier = { ...(rounds[4] as Json) }
    delete roundMissingTier.tier
    expect(parseAttempt(withTop(complete, { rounds: rounds.map((r, i) => (i === 4 ? roundMissingTier : r)) }))).toBeNull()
    const dup = withRound(complete, 1, { questionId: rounds[0]?.questionId })
    expect(parseAttempt(dup)).toBeNull()
  })

  it('a currentRound or status out of range', () => {
    const complete = completedAttempt()
    for (const bad of [-1, ROUNDS_PER_GAME, 1.5, '6', Number.NaN, null]) {
      expect(parseAttempt(withTop(complete, { currentRound: bad }))).toBeNull()
    }
    expect(parseAttempt(withTop(complete, { status: 'done' }))).toBeNull()
    expect(parseAttempt(withTop(complete, { status: null }))).toBeNull()
  })

  it('round fields of the wrong type: question, status, outcome, tier, points, texts and timestamps', () => {
    const complete = completedAttempt()
    expect(parseAttempt(withRound(complete, 0, { questionId: '' }))).toBeNull()
    expect(parseAttempt(withRound(complete, 0, { questionId: 7 }))).toBeNull()
    for (const bad of [0, -1, 1.5, '1', null]) expect(parseAttempt(withRound(complete, 0, { questionVersion: bad }))).toBeNull()
    expect(parseAttempt(withRound(complete, 0, { status: 'done' }))).toBeNull()
    expect(parseAttempt(withRound(complete, 0, { outcome: 'won' }))).toBeNull()
    expect(parseAttempt(withRound(complete, 0, { tier: 'legendary' }))).toBeNull()
    expect(parseAttempt(withRound(complete, 0, { tier: 10 }))).toBeNull()
    for (const bad of [-1, Number.NaN, Number.POSITIVE_INFINITY, '10', null]) {
      expect(parseAttempt(withRound(complete, 0, { points: bad }))).toBeNull()
    }
    expect(parseAttempt(withRound(complete, 0, { submittedText: 42 }))).toBeNull()
    expect(parseAttempt(withRound(complete, 0, { answerId: '' }))).toBeNull()
    expect(parseAttempt(withRound(complete, 0, { displayName: 3 }))).toBeNull()
    for (const field of ['startedAt', 'deadline', 'finalizedAt']) {
      for (const bad of [Number.NaN, 'yesterday', true, Number.NEGATIVE_INFINITY]) {
        expect(parseAttempt(withRound(complete, 0, { [field]: bad }))).toBeNull()
      }
    }
  })

  it('rounds whose fields contradict their status', () => {
    const complete = completedAttempt()
    const active = activeRound()
    const fresh = freshAttempt()
    // finalized rounds
    expect(parseAttempt(withRound(complete, 0, { outcome: null }))).toBeNull()
    expect(parseAttempt(withRound(complete, 0, { finalizedAt: null }))).toBeNull()
    expect(parseAttempt(withRound(complete, 0, { startedAt: null }))).toBeNull()
    expect(parseAttempt(withRound(complete, 0, { deadline: null }))).toBeNull()
    // recognized needs an answer, a tier and the text
    expect(parseAttempt(withRound(complete, 0, { tier: null }))).toBeNull()
    expect(parseAttempt(withRound(complete, 0, { answerId: null }))).toBeNull()
    expect(parseAttempt(withRound(complete, 0, { displayName: null }))).toBeNull()
    expect(parseAttempt(withRound(complete, 0, { submittedText: null }))).toBeNull()
    // skipped / timed-out / unrecognized carry no answer and 0 points
    expect(parseAttempt(withRound(complete, 2, { points: 10 }))).toBeNull()
    expect(parseAttempt(withRound(complete, 2, { tier: 'familiar' }))).toBeNull()
    expect(parseAttempt(withRound(complete, 2, { submittedText: 'x' }))).toBeNull()
    expect(parseAttempt(withRound(complete, 5, { answerId: 'mars' }))).toBeNull()
    expect(parseAttempt(withRound(complete, 4, { submittedText: null }))).toBeNull()
    expect(parseAttempt(withRound(complete, 4, { points: 1 }))).toBeNull()
    // active rounds
    expect(parseAttempt(withRound(active, 3, { deadline: null }))).toBeNull()
    expect(parseAttempt(withRound(active, 3, { startedAt: null }))).toBeNull()
    expect(parseAttempt(withRound(active, 3, { outcome: 'skipped' }))).toBeNull()
    expect(parseAttempt(withRound(active, 3, { finalizedAt: T0 }))).toBeNull()
    expect(parseAttempt(withRound(active, 3, { points: 10 }))).toBeNull()
    // pending rounds
    expect(parseAttempt(withRound(fresh, 0, { startedAt: T0 }))).toBeNull()
    expect(parseAttempt(withRound(fresh, 0, { deadline: T0 }))).toBeNull()
    expect(parseAttempt(withRound(fresh, 0, { points: 10 }))).toBeNull()
    expect(parseAttempt(withRound(fresh, 0, { submittedText: '' }))).toBeNull()
    expect(parseAttempt(withRound(fresh, 0, { outcome: 'skipped' }))).toBeNull()
  })

  it('attempts whose rounds contradict currentRound or status', () => {
    const partial = inProgress()
    expect(partial.currentRound).toBe(3)
    const pendingRound1 = (json(freshAttempt(2)).rounds as Json[])[1] as Json
    expect(parseAttempt(withRound(partial, 1, pendingRound1))).toBeNull()
    expect(parseAttempt(withRound(partial, 5, { status: 'active', startedAt: T0, deadline: T0 + ROUND_MS }))).toBeNull()
    // A finalized current round that has not been advanced yet is a legal state.
    expect(parseAttempt(withTop(partial, { currentRound: 2 }))).not.toBeNull()
    expect(parseAttempt(withTop(partial, { currentRound: 4 }))).toBeNull()
    expect(parseAttempt(withTop(partial, { status: 'complete', completedAt: T0 }))).toBeNull()
    const complete = completedAttempt()
    expect(parseAttempt(withTop(complete, { currentRound: 5 }))).toBeNull()
    expect(parseAttempt(withTop(complete, { status: 'in-progress' }))).toBeNull()
  })

  it('never throws, even for hostile objects', () => {
    const hostile = {
      get schemaVersion(): number {
        throw new Error('boom')
      },
    }
    expect(parseAttempt(hostile)).toBeNull()
    const cyclic: Json = { schemaVersion: 1 }
    cyclic.self = cyclic
    expect(parseAttempt(cyclic)).toBeNull()
    expect(parseAttempt(Object.create(null))).toBeNull()
    const proxy = new Proxy(
      {},
      {
        ownKeys() {
          throw new Error('no keys for you')
        },
      },
    )
    expect(parseAttempt(proxy)).toBeNull()
    expect(parseAttempt(clone(json(completedAttempt())))).not.toBeNull()
  })
})
