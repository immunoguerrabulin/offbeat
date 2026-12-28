// Adversarial tests for the persistence / resume / share-text surface of the
// engine (storage.ts, share.ts and the resume-related parts of game.ts).
// Every test encodes a line of the specification; failures are engine bugs
// unless the test itself misreads the spec. Nothing here imports src/content.
import { describe, expect, it } from 'vitest'
import * as engine from '../../src/engine'
import {
  advance,
  createAttempt,
  currentRound,
  expireRound,
  isSubmissionWindowOpen,
  reconcile,
  remainingMs,
  skipRound,
  startRound,
  submitAnswer,
  totalPoints,
} from '../../src/engine/game'
import { SHARE_TITLE, TIER_GLYPHS, ZERO_GLYPH, buildShareText, roundGlyph } from '../../src/engine/share'
import { parseAttempt, serializeAttempt } from '../../src/engine/storage'
import { ATTEMPT_SCHEMA_VERSION, ROUNDS_PER_GAME, ROUND_MS, SUBMIT_GRACE_MS, TIERS, TIER_POINTS } from '../../src/engine/types'
import type { AttemptState, QuestionFile, RoundState } from '../../src/engine/types'
import { BANK_BY_ID, FILLERS, PLANETS, T0, answer, answerOfTier, deepFreeze, makeQuestion } from '../fixtures/questions'
import { FULL_GAME_SCRIPT, attemptStartingWith, completedAttempt, freshAttempt, playRounds, roundStart } from '../fixtures/attempts'
import type { RoundScript } from '../fixtures/attempts'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

type Json = Record<string, unknown>

const ATTEMPT_KEYS = ['schemaVersion', 'id', 'mode', 'createdAt', 'rounds', 'currentRound', 'status', 'completedAt'] as const
const ROUND_KEYS = [
  'index',
  'questionId',
  'questionVersion',
  'status',
  'startedAt',
  'deadline',
  'submittedText',
  'outcome',
  'answerId',
  'displayName',
  'tier',
  'points',
  'finalizedAt',
] as const

const codePoints = (s: string): string[] => Array.from(s)

/** A plain, mutable JSON copy of an attempt, ready to be corrupted field by field. */
function json(attempt: AttemptState): Json {
  return JSON.parse(serializeAttempt(attempt)) as Json
}
function roundsOf(data: Json): Json[] {
  return data.rounds as Json[]
}
function roundJson(data: Json, index: number): Json {
  const r = roundsOf(data)[index]
  if (r === undefined) throw new Error(`fixture: no round ${index} in json`)
  return r
}
function withTop(attempt: AttemptState, patch: Json): Json {
  return { ...json(attempt), ...patch }
}
function withRound(attempt: AttemptState, index: number, patch: Json): Json {
  const data = json(attempt)
  return { ...data, rounds: roundsOf(data).map((r, i) => (i === index ? { ...r, ...patch } : r)) }
}
function roundAt(attempt: AttemptState, index: number): RoundState {
  const r = attempt.rounds[index]
  if (r === undefined) throw new Error(`fixture: no round ${index}`)
  return r
}
function questionOf(attempt: AttemptState): QuestionFile {
  const q = BANK_BY_ID.get(currentRound(attempt).questionId)
  if (q === undefined) throw new Error('fixture: unknown question')
  return q
}
function pendingRoundJson(index: number, questionId: string): Json {
  return {
    index,
    questionId,
    questionVersion: 1,
    status: 'pending',
    startedAt: null,
    deadline: null,
    submittedText: null,
    outcome: null,
    answerId: null,
    displayName: null,
    tier: null,
    points: 0,
    finalizedAt: null,
  }
}

/** parseAttempt must neither throw nor accept `value`. */
function expectRejected(value: unknown, label: string): void {
  let result: AttemptState | null | undefined
  expect(() => {
    result = parseAttempt(value)
  }, label).not.toThrow()
  expect(result, label).toBeNull()
}

/** parseAttempt must accept `value`; the result is deep-frozen so later engine calls cannot mutate it unnoticed. */
function parsed(value: unknown): AttemptState {
  const p = parseAttempt(value)
  if (p === null) throw new Error('expected parseAttempt to accept this value')
  return deepFreeze(p)
}

// Saved-state fixtures. Round RESUME_INDEX of `activeAttempt()` has been running since RESUME_START.
const RESUME_INDEX = 3
const RESUME_START = roundStart(RESUME_INDEX)
const RESUME_DEADLINE = RESUME_START + ROUND_MS

/** Rounds 0-2 played (recognized, recognized, skipped); round 3 is pending. */
const partialAttempt = (): AttemptState => playRounds(freshAttempt(2), FULL_GAME_SCRIPT.slice(0, 3))
/** Round 3 active since RESUME_START. */
const activeAttempt = (): AttemptState => deepFreeze(startRound(partialAttempt(), RESUME_START))
/** Round 3 answered (uncommon, 50 pts) but Next not pressed yet. */
const answeredAttempt = (): AttemptState => {
  const active = activeAttempt()
  const text = answerOfTier(questionOf(active), 'uncommon').displayName
  return deepFreeze(submitAnswer(active, BANK_BY_ID, text, RESUME_START + 1_000).attempt)
}
/** Six rounds played; the last round is pending. */
const lastPendingAttempt = (): AttemptState => playRounds(freshAttempt(2), FULL_GAME_SCRIPT.slice(0, 6))

/** Every state a full game passes through: fresh, then (started, finalized, advanced) for each round. */
function allStates(): AttemptState[] {
  const states: AttemptState[] = []
  let a = freshAttempt(3)
  states.push(a)
  FULL_GAME_SCRIPT.forEach((step, i) => {
    const t = roundStart(i)
    a = deepFreeze(startRound(a, t))
    states.push(a)
    switch (step.kind) {
      case 'tier':
        a = deepFreeze(submitAnswer(a, BANK_BY_ID, answerOfTier(questionOf(a), step.tier).displayName, t + 1_000).attempt)
        break
      case 'text':
        a = deepFreeze(submitAnswer(a, BANK_BY_ID, step.text, t + 1_000).attempt)
        break
      case 'skip':
        a = deepFreeze(skipRound(a, t + 1_000))
        break
      case 'expire':
        a = deepFreeze(expireRound(a, t + ROUND_MS + SUBMIT_GRACE_MS))
        break
    }
    states.push(a)
    a = deepFreeze(advance(a, t + ROUND_MS + SUBMIT_GRACE_MS + 1_000))
    states.push(a)
  })
  return states
}
function labelOf(state: AttemptState, i: number): string {
  return `state #${i}: attempt ${state.status}, round ${state.currentRound} ${currentRound(state).status}/${currentRound(state).outcome}`
}

// A question whose every text field carries a distinctive marker, to prove the share text leaks nothing.
const MARKER: QuestionFile = makeQuestion({
  id: 'zzquestionzz',
  version: 9,
  prompt: 'ZZPROMPTZZ name a marker thing.',
  scope: 'ZZSCOPEZZ',
  notes: 'ZZNOTESZZ',
  abbreviationPolicy: 'ZZABBRZZ',
  ambiguityPolicy: 'ZZAMBPOLZZ',
  answers: [
    answer('zzanswerzz', 'ZZDISPLAYZZ', 'familiar', ['ZZALIASZZ'], 'ZZNOTEZZ'),
    answer('zzsecondzz', 'ZZSECONDZZ', 'exceptional'),
    answer('zzthirdzz', 'ZZTHIRDZZ', 'obscure'),
  ],
  ambiguousAliases: [{ alias: 'ZZAMBIGZZ', answerIds: ['zzsecondzz', 'zzthirdzz'], hint: 'ZZHINTZZ' }],
})

/** Round 0 (MARKER) recognized via the alias, round 1 unrecognized with typed text, round 2 skipped; round 3 pending. */
function markerAttempt(): AttemptState {
  const bank: QuestionFile[] = [MARKER, ...FILLERS.slice(0, ROUNDS_PER_GAME - 1)]
  const lookup = new Map<string, QuestionFile>(bank.map((q): [string, QuestionFile] => [q.id, q]))
  let a = deepFreeze(createAttempt(bank, { id: 'ZZATTEMPTZZ', now: T0, rng: () => 0.999_999 }))
  expect(currentRound(a).questionId).toBe('zzquestionzz')
  a = deepFreeze(startRound(a, T0))
  const ambiguous = submitAnswer(a, lookup, 'zzambigzz', T0 + 500)
  expect(ambiguous.result.kind).toBe('ambiguous')
  expect(ambiguous.attempt).toBe(a)
  a = deepFreeze(submitAnswer(a, lookup, 'ZZALIASZZ', T0 + 1_000).attempt)
  expect(currentRound(a)).toMatchObject({
    outcome: 'recognized',
    answerId: 'zzanswerzz',
    displayName: 'ZZDISPLAYZZ',
    submittedText: 'ZZALIASZZ',
    points: 10,
  })
  a = deepFreeze(advance(a, T0 + 2_000))
  a = deepFreeze(startRound(a, T0 + 3_000))
  a = deepFreeze(submitAnswer(a, lookup, 'ZZTYPEDZZ is what I typed', T0 + 4_000).attempt)
  expect(currentRound(a)).toMatchObject({ outcome: 'unrecognized', submittedText: 'ZZTYPEDZZ is what I typed' })
  a = deepFreeze(advance(a, T0 + 5_000))
  a = deepFreeze(startRound(a, T0 + 6_000))
  a = deepFreeze(skipRound(a, T0 + 7_000))
  a = deepFreeze(advance(a, T0 + 8_000))
  return a
}

// ---------------------------------------------------------------------------
// parseAttempt: hostile input
// ---------------------------------------------------------------------------

describe('parseAttempt never throws and returns null for hostile input', () => {
  it('returns null for malformed JSON strings without throwing', () => {
    const good = serializeAttempt(completedAttempt())
    const malformed = [
      '',
      ' ',
      '\n',
      '{',
      '}',
      ']',
      '{"schemaVersion":1,}',
      '{"a":}',
      'undefined',
      'NaN',
      'Infinity',
      '-Infinity',
      'nul',
      '{} {}',
      "{'schemaVersion':1}",
      '﻿{}',
      '// comment\n{}',
      '{"id":"x"',
      `${good}x`,
      good.slice(0, -1),
      good.slice(1),
      good.replace(/"/g, "'"),
    ]
    for (const raw of malformed) expectRejected(raw, JSON.stringify(raw.slice(0, 40)))
  })

  it('returns null for JSON whose root is not an object: primitives, null, arrays, double-encoded attempts', () => {
    const good = serializeAttempt(completedAttempt())
    const roots = ['null', 'true', 'false', '0', '-1', '1.5', '"practice"', '""', '[]', '[1,2,3]', '[{}]', `[${good}]`, JSON.stringify(good)]
    for (const raw of roots) expectRejected(raw, raw.slice(0, 40))
  })

  it('returns null for already-parsed values that are not plain attempt objects', () => {
    const hostile: unknown[] = [
      null,
      undefined,
      0,
      -0,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      true,
      false,
      '',
      'practice',
      Symbol('attempt'),
      10n,
      () => completedAttempt(),
      class Attempt {},
      [],
      new Array(ROUNDS_PER_GAME),
      [completedAttempt()],
      new Int8Array(ATTEMPT_KEYS.length),
      new Map(Object.entries(json(completedAttempt()))),
      new Set(),
      new Date(T0),
      /attempt/,
      new Error('attempt'),
      Promise.resolve(completedAttempt()),
      new ArrayBuffer(8),
      Object.create(null),
      {},
      { schemaVersion: ATTEMPT_SCHEMA_VERSION },
      new Proxy(
        {},
        {
          ownKeys() {
            throw new Error('no keys')
          },
        },
      ),
      {
        get schemaVersion(): number {
          throw new Error('boom')
        },
      },
    ]
    const cyclic: Json = { schemaVersion: 1 }
    cyclic.self = cyclic
    hostile.push(cyclic)
    hostile.forEach((value, i) => expectRejected(value, `hostile #${i} (${typeof value})`))
  })

  it('returns null for an empty object and for an attempt or round missing any single key', () => {
    const complete = completedAttempt()
    expectRejected({}, 'empty object')
    for (const key of ATTEMPT_KEYS) {
      const data = json(complete)
      delete data[key]
      expectRejected(data, `attempt missing ${key}`)
      expectRejected(JSON.stringify(data), `attempt missing ${key} (string)`)
    }
    for (const key of ROUND_KEYS) {
      const data = json(complete)
      delete roundJson(data, 3)[key]
      expectRejected(data, `round missing ${key}`)
    }
  })

  it('returns null for any extra top-level or round key, even one whose value is undefined', () => {
    const complete = completedAttempt()
    expectRejected({ ...json(complete), extra: undefined }, 'extra undefined')
    expectRejected(withTop(complete, { version: 1 }), 'version')
    expectRejected(withTop(complete, { updatedAt: T0 }), 'updatedAt')
    expectRejected(withTop(complete, { score: 235 }), 'score')
    expectRejected(withRound(complete, 0, { hint: 'x' }), 'round hint')
    expectRejected(withRound(complete, 0, { score: undefined }), 'round score undefined')
    expectRejected(withRound(complete, 6, { prompt: 'Name a planet.' }), 'round prompt')
  })

  it('returns null for a wrong schemaVersion of any type', () => {
    const complete = completedAttempt()
    for (const bad of [0, 2, -1, 1.5, '1', null, undefined, true, [1], {}, Number.NaN, 1n]) {
      expectRejected(withTop(complete, { schemaVersion: bad }), `schemaVersion ${String(bad)}`)
    }
    expectRejected(serializeAttempt(complete).replace('"schemaVersion":1', '"schemaVersion":2'), 'schemaVersion 2 (string)')
  })

  it('returns null for a wrong mode or an empty or non-string id', () => {
    const complete = completedAttempt()
    for (const bad of ['daily', 'Practice', 'PRACTICE', '', null, undefined, 0, true, ['practice'], {}]) {
      expectRejected(withTop(complete, { mode: bad }), `mode ${String(bad)}`)
    }
    for (const bad of ['', 1, 0, true, null, undefined, ['id'], {}, Symbol('id')]) {
      expectRejected(withTop(complete, { id: bad }), `id ${String(bad)}`)
    }
  })

  it('returns null for rounds arrays of length 0, 1, 6 or 8 and for non-array rounds', () => {
    const complete = completedAttempt()
    const rounds = roundsOf(json(complete))
    expectRejected(withTop(complete, { rounds: [] }), '0 rounds')
    expectRejected(withTop(complete, { rounds: rounds.slice(0, 1) }), '1 round')
    expectRejected(withTop(complete, { rounds: rounds.slice(0, ROUNDS_PER_GAME - 1) }), '6 rounds')
    expectRejected(withTop(complete, { rounds: [...rounds, pendingRoundJson(ROUNDS_PER_GAME, 'extra-question')] }), '8 rounds')
    const partial = partialAttempt()
    expectRejected(withTop(partial, { rounds: roundsOf(json(partial)).slice(0, ROUNDS_PER_GAME - 1) }), '6 rounds in progress')
    expectRejected(withTop(complete, { rounds: Object.assign({}, rounds, { length: ROUNDS_PER_GAME }) }), 'array-like')
    for (const bad of ['rounds', null, undefined, 7, true, {}, new Set(rounds)]) {
      expectRejected(withTop(complete, { rounds: bad }), `rounds ${String(bad)}`)
    }
  })

  it('returns null when any round index does not equal its position', () => {
    const complete = completedAttempt()
    for (let i = 0; i < ROUNDS_PER_GAME; i++) expectRejected(withRound(complete, i, { index: i + 1 }), `index ${i} -> ${i + 1}`)
    expectRejected(withRound(complete, 3, { index: 2 }), 'index 3 -> 2')
    for (const bad of [-1, '0', 0.5, null, undefined, true, [0]]) expectRejected(withRound(complete, 0, { index: bad }), `index ${String(bad)}`)
    const rounds = roundsOf(json(complete))
    expectRejected(withTop(complete, { rounds: [rounds[1], rounds[0], ...rounds.slice(2)] }), 'swapped 0/1')
    expectRejected(withTop(complete, { rounds: [...rounds].reverse() }), 'reversed')
    expectRejected(withTop(complete, { rounds: rounds.map(() => rounds[0]) }), 'same round repeated')
  })

  it('returns null for a currentRound that is out of range or not an integer', () => {
    const complete = completedAttempt()
    const bad = [-1, ROUNDS_PER_GAME, ROUNDS_PER_GAME + 1, 100, 0.5, 6.5, 1e-9, -0.5, 6.000000001, '0', '6', null, undefined, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, true, [6], {}, 6n]
    for (const v of bad) expectRejected(withTop(complete, { currentRound: v }), `currentRound ${String(v)}`)
    expectRejected(serializeAttempt(complete).replace('"currentRound":6', '"currentRound":7'), 'currentRound 7 (string)')
    expectRejected(serializeAttempt(complete).replace('"currentRound":6', '"currentRound":6.5'), 'currentRound 6.5 (string)')
  })

  it('returns null for NaN or infinite numbers in any timestamp or points field of an already-parsed value', () => {
    const complete = completedAttempt()
    const active = activeAttempt()
    const nonFinite = [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]
    for (const v of nonFinite) {
      expectRejected(withTop(complete, { createdAt: v }), `createdAt ${v}`)
      expectRejected(withTop(complete, { completedAt: v }), `completedAt ${v}`)
      for (const field of ['startedAt', 'deadline', 'finalizedAt', 'points']) {
        expectRejected(withRound(complete, 0, { [field]: v }), `${field} ${v}`)
      }
      expectRejected(withRound(active, RESUME_INDEX, { deadline: v }), `active deadline ${v}`)
      expectRejected(withRound(active, RESUME_INDEX, { startedAt: v }), `active startedAt ${v}`)
    }
  })

  it('returns null for 1e999 (Infinity after JSON.parse) in any numeric field of a JSON string', () => {
    const s = serializeAttempt(completedAttempt())
    const mutate = (needle: string, replacement: string): string => {
      expect(s).toContain(needle)
      return s.replace(needle, replacement)
    }
    expectRejected(mutate(`"createdAt":${T0}`, '"createdAt":1e999'), 'createdAt')
    expectRejected(mutate(`"createdAt":${T0}`, '"createdAt":-1e999'), 'createdAt negative')
    expectRejected(mutate('"points":10,"finalizedAt"', '"points":1e999,"finalizedAt"'), 'points')
    expectRejected(mutate(`"startedAt":${roundStart(0)}`, '"startedAt":1e999'), 'startedAt')
    expectRejected(mutate(`"deadline":${roundStart(0) + ROUND_MS}`, '"deadline":1e999'), 'deadline')
    expectRejected(s.replace(/"finalizedAt":\d+/, '"finalizedAt":1e999'), 'finalizedAt')
    expectRejected(s.replace(/"completedAt":\d+/, '"completedAt":1e999'), 'completedAt')
  })

  it('returns null for negative points in any round', () => {
    const complete = completedAttempt()
    for (const v of [-1, -10, -0.001, -1e-320, Number.NEGATIVE_INFINITY]) {
      expectRejected(withRound(complete, 0, { points: v }), `recognized points ${v}`)
      expectRejected(withRound(complete, 2, { points: v }), `skipped points ${v}`)
      expectRejected(withRound(complete, 4, { points: v }), `unrecognized points ${v}`)
      expectRejected(withRound(complete, 5, { points: v }), `timed-out points ${v}`)
      expectRejected(withRound(freshAttempt(), 0, { points: v }), `pending points ${v}`)
      expectRejected(withRound(activeAttempt(), RESUME_INDEX, { points: v }), `active points ${v}`)
    }
  })

  it('returns null for tier strings outside the five tiers (including case and whitespace variants)', () => {
    const complete = completedAttempt()
    expect(roundAt(complete, 0).tier).toBe('familiar')
    const bad = ['Familiar', 'FAMILIAR', ' familiar', 'familiar ', 'legendary', 'less_obvious', 'lessobvious', 'Less obvious', 'common', '', 0, 10, true, {}, ['familiar'], undefined]
    for (const v of bad) expectRejected(withRound(complete, 0, { tier: v }), `tier ${String(v)}`)
  })

  it('returns null for attempt and round status values outside their enums', () => {
    const complete = completedAttempt()
    const attemptBad = ['done', 'In-Progress', 'in_progress', 'inprogress', 'complete ', 'completed', 'finished', '', 'pending', null, undefined, 0, true, {}, ['complete']]
    for (const v of attemptBad) expectRejected(withTop(complete, { status: v }), `attempt status ${String(v)}`)
    const roundBad = ['done', 'Finalized', 'finalised', 'completed', 'complete', '', 'in-progress', null, undefined, 1, true, {}, ['finalized']]
    for (const v of roundBad) expectRejected(withRound(complete, 0, { status: v }), `round status ${String(v)}`)
    for (const v of ['Pending', 'waiting', 'idle']) expectRejected(withRound(freshAttempt(), 0, { status: v }), `pending status ${v}`)
    for (const v of ['Active', 'running', 'open']) expectRejected(withRound(activeAttempt(), RESUME_INDEX, { status: v }), `active status ${v}`)
  })

  it('returns null for outcome values outside the enum', () => {
    const complete = completedAttempt()
    const bad = ['won', 'Recognized', 'RECOGNIZED', 'recognised', 'correct', '', 0, true, {}, ['recognized'], undefined]
    for (const v of bad) expectRejected(withRound(complete, 0, { outcome: v }), `outcome ${String(v)}`)
    for (const v of ['timed_out', 'timedout', 'expired', 'late', 'Timed-out']) expectRejected(withRound(complete, 5, { outcome: v }), `outcome ${v}`)
    for (const v of ['skip', 'Skipped', 'passed']) expectRejected(withRound(complete, 2, { outcome: v }), `outcome ${v}`)
    for (const v of ['Unrecognized', 'wrong', 'unknown', 'miss']) expectRejected(withRound(complete, 4, { outcome: v }), `outcome ${v}`)
  })

  it('returns null for wrongly typed scalar fields: strings for numbers, numbers for strings, booleans, objects, arrays', () => {
    const complete = completedAttempt()
    for (const v of [`${T0}`, true, {}, [], null, undefined, [T0]]) expectRejected(withTop(complete, { createdAt: v }), `createdAt ${String(v)}`)
    for (const v of ['123', true, {}, [], undefined, [T0]]) expectRejected(withTop(complete, { completedAt: v }), `completedAt ${String(v)}`)
    for (const v of [1, true, {}, '', null, undefined, ['planets']]) expectRejected(withRound(complete, 0, { questionId: v }), `questionId ${String(v)}`)
    for (const v of ['1', true, null, undefined, [1], {}]) expectRejected(withRound(complete, 0, { questionVersion: v }), `questionVersion ${String(v)}`)
    for (const v of [1, true, {}, [], ['x']]) expectRejected(withRound(complete, 4, { submittedText: v }), `submittedText ${String(v)}`)
    for (const v of [1, true, {}, '', ['x'], undefined]) expectRejected(withRound(complete, 0, { displayName: v }), `displayName ${String(v)}`)
    for (const v of [1, true, {}, '', ['x'], undefined]) expectRejected(withRound(complete, 0, { answerId: v }), `answerId ${String(v)}`)
    for (const v of ['10', true, [10], {}, null, undefined]) expectRejected(withRound(complete, 0, { points: v }), `points ${String(v)}`)
    for (const field of ['startedAt', 'deadline', 'finalizedAt']) {
      for (const v of [`${T0}`, true, {}, [], undefined, [T0], 'yesterday']) {
        expectRejected(withRound(complete, 0, { [field]: v }), `${field} ${String(v)}`)
      }
    }
  })

  it('returns null for an invalid questionVersion and for duplicate questionIds across rounds', () => {
    const complete = completedAttempt()
    for (const v of [0, -1, 1.5, 1e-300, Number.NaN, Number.POSITIVE_INFINITY, -0.5]) {
      expectRejected(withRound(complete, 2, { questionVersion: v }), `questionVersion ${v}`)
    }
    const data = json(complete)
    roundJson(data, 1).questionId = roundJson(data, 0).questionId
    expectRejected(data, 'duplicate questionId 0/1')
    const data2 = json(complete)
    roundJson(data2, 6).questionId = roundJson(data2, 3).questionId
    expectRejected(data2, 'duplicate questionId 3/6')
  })

  it('rejects prototype-polluting payloads and leaves Object.prototype untouched', () => {
    const s = serializeAttempt(completedAttempt())
    const payloads = [
      s.replace(/^\{/, '{"__proto__":{"pollutedTop":true},'),
      s.replace(/^\{/, '{"constructor":{"prototype":{"pollutedCtor":true}},'),
      s.replace(/,"completedAt":\d+\}$/, ',"__proto__":{"pollutedTop":true}}'),
      s.replace('"index":0,', '"index":0,"__proto__":{"pollutedRound":true},'),
      s.replace('"index":0,', '"index":0,"constructor":{"prototype":{"pollutedRound":true}},'),
      s.replace(/"finalizedAt":\d+\}/, '"__proto__":{"pollutedRound":true}}'),
    ]
    for (const p of payloads) {
      expect(p).not.toBe(s)
      expectRejected(p, p.slice(0, 60))
      expectRejected(JSON.parse(p), `${p.slice(0, 60)} (parsed)`)
    }
    const probe = {} as Json
    expect(probe.pollutedTop).toBeUndefined()
    expect(probe.pollutedCtor).toBeUndefined()
    expect(probe.pollutedRound).toBeUndefined()
    expect(Object.prototype).not.toHaveProperty('pollutedTop')
    expect(Object.prototype).not.toHaveProperty('pollutedRound')
    expect(Object.prototype).not.toHaveProperty('pollutedCtor')
  })

  it('rejects data that is only inherited, but accepts own data regardless of a junk prototype', () => {
    const complete = completedAttempt()
    expectRejected(Object.create(json(complete)) as unknown, 'inherited only')
    const junkProto = { junk: true, schemaVersion: 99, rounds: 'not an array' }
    const withJunk = Object.assign(Object.create(junkProto) as Json, json(complete))
    const back = parseAttempt(withJunk)
    expect(back).toStrictEqual(complete)
    expect(Object.getPrototypeOf(back)).toBe(Object.prototype)
    expect('junk' in (back as object)).toBe(false)
  })

  it('rejects rounds whose fields contradict their status or outcome', () => {
    const fresh = freshAttempt()
    const active = activeAttempt()
    const complete = completedAttempt()
    // pending rounds carry nothing
    const pendingBad: Json[] = [
      { startedAt: T0 },
      { deadline: T0 + ROUND_MS },
      { finalizedAt: T0 },
      { outcome: 'skipped' },
      { outcome: 'recognized' },
      { submittedText: '' },
      { submittedText: 'x' },
      { points: 1 },
      { points: 10 },
      { tier: 'familiar' },
      { answerId: 'x' },
      { displayName: 'x' },
    ]
    for (const patch of pendingBad) expectRejected(withRound(fresh, 0, patch), `pending ${JSON.stringify(patch)}`)
    // active rounds have exactly a start and a deadline
    const activeBad: Json[] = [
      { startedAt: null },
      { deadline: null },
      { startedAt: null, deadline: null },
      { finalizedAt: RESUME_START },
      { outcome: 'recognized' },
      { outcome: 'timed-out' },
      { submittedText: 'x' },
      { submittedText: '' },
      { points: 10 },
      { tier: 'familiar' },
      { answerId: 'x' },
      { displayName: 'x' },
    ]
    for (const patch of activeBad) expectRejected(withRound(active, RESUME_INDEX, patch), `active ${JSON.stringify(patch)}`)
    // finalized rounds need their timestamps and an outcome
    expect(roundAt(complete, 0)).toMatchObject({ outcome: 'recognized', tier: 'familiar' })
    for (const patch of [{ outcome: null }, { finalizedAt: null }, { startedAt: null }, { deadline: null }] as Json[]) {
      expectRejected(withRound(complete, 0, patch), `finalized ${JSON.stringify(patch)}`)
    }
    // recognized needs an answer, a tier and the typed text
    for (const patch of [{ tier: null }, { answerId: null }, { displayName: null }, { submittedText: null }, { answerId: null, displayName: null, tier: null, points: 0 }] as Json[]) {
      expectRejected(withRound(complete, 0, patch), `recognized ${JSON.stringify(patch)}`)
    }
    // unrecognized: text but no answer and 0 points
    expect(roundAt(complete, 4).outcome).toBe('unrecognized')
    for (const patch of [{ points: 10 }, { points: 1 }, { tier: 'familiar' }, { answerId: 'x' }, { displayName: 'x' }, { submittedText: null }] as Json[]) {
      expectRejected(withRound(complete, 4, patch), `unrecognized ${JSON.stringify(patch)}`)
    }
    // skipped and timed-out: nothing at all
    expect(roundAt(complete, 2).outcome).toBe('skipped')
    expect(roundAt(complete, 5).outcome).toBe('timed-out')
    for (const patch of [{ submittedText: 'x' }, { submittedText: '' }, { points: 10 }, { points: 0.5 }, { tier: 'obscure' }, { answerId: 'x' }, { displayName: 'x' }] as Json[]) {
      expectRejected(withRound(complete, 2, patch), `skipped ${JSON.stringify(patch)}`)
      expectRejected(withRound(complete, 5, patch), `timed-out ${JSON.stringify(patch)}`)
    }
  })

  it('rejects attempts whose rounds contradict currentRound or status', () => {
    const partial = partialAttempt()
    expect(partial.currentRound).toBe(RESUME_INDEX)
    const partialData = json(partial)
    // a round before the current one that is not finalized
    expectRejected(withRound(partial, 1, pendingRoundJson(1, roundJson(partialData, 1).questionId as string)), 'pending before current')
    expectRejected(withRound(partial, 1, { status: 'active', outcome: null, finalizedAt: null, submittedText: null, answerId: null, displayName: null, tier: null, points: 0 }), 'active before current')
    // a round after the current one that is not pending
    expectRejected(withRound(partial, 5, { status: 'active', startedAt: T0, deadline: T0 + ROUND_MS }), 'active after current')
    expectRejected(withRound(partial, 5, { ...roundJson(partialData, 0), index: 5, questionId: roundJson(partialData, 5).questionId }), 'finalized after current')
    // two active rounds
    const active = activeAttempt()
    expectRejected(withRound(active, RESUME_INDEX + 1, { status: 'active', startedAt: RESUME_START, deadline: RESUME_DEADLINE }), 'two active rounds')
    // currentRound pointing past a pending round
    expectRejected(withTop(partial, { currentRound: RESUME_INDEX + 1 }), 'currentRound skips a pending round')
    // complete requires completedAt, currentRound 6 and all rounds finalized
    expectRejected(withTop(partial, { status: 'complete', completedAt: T0 }), 'complete with pending rounds')
    const complete = completedAttempt()
    expectRejected(withTop(complete, { currentRound: 5 }), 'complete with currentRound 5')
    expectRejected(withTop(complete, { currentRound: 0 }), 'complete with currentRound 0')
    expectRejected(withTop(complete, { completedAt: null }), 'complete without completedAt')
    expectRejected(withTop(complete, { status: 'in-progress' }), 'in-progress with completedAt')
    expectRejected(withRound(complete, 6, { status: 'active', outcome: null, finalizedAt: null, submittedText: null, answerId: null, displayName: null, tier: null, points: 0 }), 'complete with active last round')
    expectRejected(withTop(partial, { completedAt: T0 }), 'in-progress with completedAt')
    expectRejected(withTop(lastPendingAttempt(), { status: 'complete', completedAt: T0 }), 'complete with pending last round')
  })
})

// ---------------------------------------------------------------------------
// parseAttempt: everything the engine produces must be accepted
// ---------------------------------------------------------------------------

describe('parseAttempt accepts every state the engine produces', () => {
  it('accepts extremely long strings in id, questionId, answerId, displayName and submittedText', () => {
    const complete = completedAttempt()
    const long = 'x'.repeat(300_000)
    const data = withTop(complete, { id: long })
    const rounds = roundsOf(data)
    rounds[0] = { ...roundJson(data, 0), displayName: `${long}display`, answerId: `${long}answer`, submittedText: `${long}typed` }
    rounds[4] = { ...roundJson(data, 4), submittedText: 'y'.repeat(1_000_000) }
    rounds[6] = { ...roundJson(data, 6), questionId: 'q'.repeat(100_000) }
    const text = JSON.stringify(data)
    expect(text.length).toBeGreaterThan(2_000_000)
    const back = parseAttempt(text)
    expect(back).not.toBeNull()
    expect(back?.id).toHaveLength(300_000)
    expect(back?.rounds[4]?.submittedText).toHaveLength(1_000_000)
    expect(back?.rounds[6]?.questionId).toHaveLength(100_000)
    expect(back).toStrictEqual(data)
    expect(parseAttempt(data)).toStrictEqual(data)
  })

  it('accepts pretty-printed JSON, shuffled key order, unicode escapes and exponent number spellings', () => {
    const complete = completedAttempt()
    expect(parseAttempt(JSON.stringify(complete, null, 2))).toStrictEqual(complete)
    expect(parseAttempt(JSON.stringify(complete, null, '\t'))).toStrictEqual(complete)
    const data = json(complete)
    const shuffled: Json = {}
    for (const k of [...ATTEMPT_KEYS].reverse()) shuffled[k] = data[k]
    shuffled.rounds = roundsOf(data).map((r) => {
      const o: Json = {}
      for (const k of [...ROUND_KEYS].reverse()) o[k] = r[k]
      return o
    })
    expect(Object.keys(shuffled)[0]).toBe('completedAt')
    expect(parseAttempt(JSON.stringify(shuffled))).toStrictEqual(complete)
    expect(parseAttempt(shuffled)).toStrictEqual(complete)
    const escaped = serializeAttempt(complete)
      .replace('"mode":"practice"', '"mode":"\\u0070ractice"')
      .replace(`"createdAt":${T0}`, '"createdAt":1.796904E12')
      .replace('"status":"complete"', '"status":"compl\\u0065te"')
    expect(escaped).toContain('\\u0070ractice')
    expect(escaped).toContain('1.796904E12')
    expect(parseAttempt(escaped)).toStrictEqual(complete)
  })

  it('accepts epoch-zero and negative timestamps (no truthiness checks on numbers)', () => {
    const atZero = deepFreeze(createAttempt(FILLERS, { id: '0', now: 0, rng: () => 0.5 }))
    const started = deepFreeze(startRound(atZero, 0))
    expect(currentRound(started)).toMatchObject({ status: 'active', startedAt: 0, deadline: ROUND_MS })
    expect(parseAttempt(serializeAttempt(atZero))).toStrictEqual(atZero)
    expect(parseAttempt(serializeAttempt(started))).toStrictEqual(started)
    const answered = deepFreeze(submitAnswer(started, BANK_BY_ID, 'Alpha', 0).attempt)
    expect(currentRound(answered)).toMatchObject({ status: 'finalized', outcome: 'recognized', finalizedAt: 0, points: 10 })
    expect(parseAttempt(serializeAttempt(answered))).toStrictEqual(answered)
    expect(remainingMs(currentRound(started), 0)).toBe(ROUND_MS)
    const negative = deepFreeze(startRound(deepFreeze(createAttempt(FILLERS, { id: 'neg', now: -86_400_000, rng: () => 0.5 })), -86_400_000))
    expect(currentRound(negative)).toMatchObject({ startedAt: -86_400_000, deadline: -86_400_000 + ROUND_MS })
    expect(parseAttempt(serializeAttempt(negative))).toStrictEqual(negative)
  })

  it('accepts a finalized current round that has not been advanced yet, and a pending or finalized last round', () => {
    const answered = answeredAttempt()
    expect(currentRound(answered).status).toBe('finalized')
    expect(answered.currentRound).toBe(RESUME_INDEX)
    expect(parseAttempt(serializeAttempt(answered))).toStrictEqual(answered)
    const firstAnswered = deepFreeze(submitAnswer(deepFreeze(startRound(attemptStartingWith(PLANETS), T0)), BANK_BY_ID, 'Mars', T0 + 1).attempt)
    expect(firstAnswered.currentRound).toBe(0)
    expect(parseAttempt(serializeAttempt(firstAnswered))).toStrictEqual(firstAnswered)
    const lastPending = lastPendingAttempt()
    expect(lastPending.currentRound).toBe(ROUNDS_PER_GAME - 1)
    expect(currentRound(lastPending).status).toBe('pending')
    expect(parseAttempt(serializeAttempt(lastPending))).toStrictEqual(lastPending)
    const t = roundStart(ROUNDS_PER_GAME - 1)
    const lastFinalized = deepFreeze(skipRound(deepFreeze(startRound(lastPending, t)), t + 1_000))
    expect(lastFinalized).toMatchObject({ status: 'in-progress', completedAt: null, currentRound: ROUNDS_PER_GAME - 1 })
    expect(currentRound(lastFinalized).status).toBe('finalized')
    const back = parsed(serializeAttempt(lastFinalized))
    expect(back).toStrictEqual(lastFinalized)
    expect(advance(back, t + 2_000)).toMatchObject({ status: 'complete', completedAt: t + 2_000, currentRound: ROUNDS_PER_GAME - 1 })
  })

  it('returns a fresh plain object graph with exactly the engine keys and no aliasing of the input', () => {
    const complete = completedAttempt()
    const data = json(complete)
    const back = parseAttempt(data)
    expect(back).not.toBeNull()
    if (back === null) return
    expect(back).not.toBe(data)
    expect(back.rounds).not.toBe(data.rounds)
    back.rounds.forEach((r, i) => expect(r).not.toBe(roundJson(data, i)))
    expect(Object.getPrototypeOf(back)).toBe(Object.prototype)
    expect(Array.isArray(back.rounds)).toBe(true)
    expect(Object.getPrototypeOf(back.rounds)).toBe(Array.prototype)
    for (const r of back.rounds) expect(Object.getPrototypeOf(r)).toBe(Object.prototype)
    expect(Object.keys(back).sort()).toEqual([...ATTEMPT_KEYS].sort())
    for (const r of back.rounds) expect(Object.keys(r).sort()).toEqual([...ROUND_KEYS].sort())
    // later mutation of the input must not leak into the parsed attempt
    roundJson(data, 0).points = 999
    roundsOf(data).push({})
    data.status = 'hacked'
    expect(back).toStrictEqual(complete)
    // the engine's own (frozen) live object is accepted and copied, never aliased
    const fromLive = parseAttempt(complete)
    expect(fromLive).toStrictEqual(complete)
    expect(fromLive).not.toBe(complete)
    expect(fromLive?.rounds).not.toBe(complete.rounds)
    expect(fromLive?.rounds[0]).not.toBe(complete.rounds[0])
    expect(Object.isFrozen(fromLive)).toBe(false)
  })
})

// ---------------------------------------------------------------------------
// Round trips
// ---------------------------------------------------------------------------

describe('serializeAttempt -> parseAttempt round trips', () => {
  it('every one of the 22 intermediate states of a full game survives serialize -> parse unchanged', () => {
    const states = allStates()
    expect(states).toHaveLength(1 + 3 * ROUNDS_PER_GAME)
    const statuses = new Set(states.map((s) => currentRound(s).status))
    expect([...statuses].sort()).toEqual(['active', 'finalized', 'pending'])
    expect(states.at(-1)?.status).toBe('complete')
    states.forEach((state, i) => {
      const label = labelOf(state, i)
      const text = serializeAttempt(state)
      expect(typeof text, label).toBe('string')
      const back = parseAttempt(text)
      expect(back, label).not.toBeNull()
      expect(back, label).toStrictEqual(state)
      expect(back, label).not.toBe(state)
      expect(parseAttempt(JSON.parse(text)), label).toStrictEqual(state)
    })
  })

  it('restores every outcome and tier of a complete game field for field', () => {
    const complete = completedAttempt()
    const back = parsed(serializeAttempt(complete))
    expect(back.rounds.map((r) => r.outcome)).toEqual(['recognized', 'recognized', 'skipped', 'recognized', 'unrecognized', 'timed-out', 'recognized'])
    expect(back.rounds.map((r) => r.tier)).toEqual(['familiar', 'exceptional', null, 'uncommon', null, null, 'obscure'])
    expect(back.rounds.map((r) => r.points)).toEqual([10, 100, 0, 50, 0, 0, 75])
    expect(back.rounds.map((r) => r.status)).toEqual(Array<string>(ROUNDS_PER_GAME).fill('finalized'))
    back.rounds.forEach((r, i) => {
      expect(r).toStrictEqual(roundAt(complete, i))
      expect(r.index).toBe(i)
      expect(r.startedAt).toBe(roundStart(i))
      expect(r.deadline).toBe(roundStart(i) + ROUND_MS)
    })
    expect(back).toMatchObject({
      schemaVersion: ATTEMPT_SCHEMA_VERSION,
      id: complete.id,
      mode: 'practice',
      createdAt: T0,
      currentRound: ROUNDS_PER_GAME - 1,
      status: 'complete',
      completedAt: complete.completedAt,
    })
    expect(totalPoints(back)).toBe(235)
  })

  it('preserves JSON-hostile submitted text exactly (quotes, backslashes, control characters, U+2028, lone surrogates, emoji)', () => {
    const active = deepFreeze(startRound(attemptStartingWith(PLANETS), T0))
    const typed = '  Venus "quoted" \\back\\slash\ttab\nnewline ls\ud800lone é emoji \u{1F600} nbsp inside end  '
    const { attempt: after, result } = submitAnswer(active, BANK_BY_ID, typed, T0 + 1_000)
    expect(result).toEqual({ kind: 'unrecognized' })
    const stored = currentRound(after).submittedText
    expect(stored).toBe(typed.trim())
    expect(stored).toContain(' ')
    expect(stored).toContain('\ud800')
    const text = serializeAttempt(after)
    expect(() => JSON.parse(text)).not.toThrow()
    const back = parsed(text)
    expect(currentRound(back).submittedText).toBe(stored)
    expect(back).toStrictEqual(after)
    // a recognized answer keeps the raw trimmed spelling, not the canonical display name
    const spelled = submitAnswer(active, BANK_BY_ID, '\t134340   PLUTO\n', T0 + 1_000).attempt
    expect(currentRound(spelled)).toMatchObject({ outcome: 'recognized', displayName: 'Pluto', submittedText: '134340   PLUTO' })
    expect(parseAttempt(serializeAttempt(spelled))).toStrictEqual(spelled)
  })

  it('re-serializes to the identical string and parsing is idempotent', () => {
    const states = [freshAttempt(), partialAttempt(), activeAttempt(), answeredAttempt(), lastPendingAttempt(), completedAttempt()]
    for (const state of states) {
      const once = serializeAttempt(state)
      const back = parsed(once)
      expect(serializeAttempt(back)).toBe(once)
      expect(parseAttempt(serializeAttempt(back))).toStrictEqual(back)
      expect(parseAttempt(back)).toStrictEqual(back)
      expect(parseAttempt(parseAttempt(once))).toStrictEqual(state)
    }
  })

  it('round-trips completed games from several seeds (different question orders)', () => {
    const orders = new Set<string>()
    for (const seed of [1, 2, 3, 4, 5, 11, 42, 1234]) {
      const complete = completedAttempt(seed)
      orders.add(complete.rounds.map((r) => r.questionId).join(','))
      const back = parseAttempt(serializeAttempt(complete))
      expect(back, `seed ${seed}`).toStrictEqual(complete)
      expect(back?.rounds.map((r) => r.questionId), `seed ${seed}`).toEqual(complete.rounds.map((r) => r.questionId))
      expect(back?.rounds.map((r) => r.questionVersion), `seed ${seed}`).toEqual(complete.rounds.map((r) => r.questionVersion))
    }
    expect(orders.size).toBeGreaterThan(1)
  })

  it('preserves the share text and the total across a round trip for every game state', () => {
    allStates().forEach((state, i) => {
      const back = parsed(serializeAttempt(state))
      expect(buildShareText(back), labelOf(state, i)).toBe(buildShareText(state))
      expect(totalPoints(back), labelOf(state, i)).toBe(totalPoints(state))
    })
  })
})

// ---------------------------------------------------------------------------
// Resume semantics
// ---------------------------------------------------------------------------

describe('resume semantics after parseAttempt', () => {
  it('restores an active round with its original startedAt and deadline; startRound at any later time is a no-op', () => {
    const saved = activeAttempt()
    const resumed = parsed(serializeAttempt(saved))
    expect(resumed).toStrictEqual(saved)
    expect(currentRound(resumed)).toMatchObject({ status: 'active', startedAt: RESUME_START, deadline: RESUME_DEADLINE })
    const laterTimes = [RESUME_START, RESUME_START + 1, RESUME_START + 10_000, RESUME_DEADLINE, RESUME_DEADLINE + SUBMIT_GRACE_MS, RESUME_DEADLINE + 1_000_000]
    for (const later of laterTimes) {
      expect(startRound(resumed, later), `startRound at +${later - RESUME_START}`).toBe(resumed)
    }
    expect(currentRound(resumed).deadline).toBe(RESUME_DEADLINE)
    expect(currentRound(resumed).startedAt).toBe(RESUME_START)
  })

  it('derives the remaining time and the submission window from the saved deadline, not from the resume time', () => {
    const resumed = parsed(serializeAttempt(activeAttempt()))
    const round = currentRound(resumed)
    expect(remainingMs(round, RESUME_START)).toBe(ROUND_MS)
    expect(remainingMs(round, RESUME_START + 10_000)).toBe(ROUND_MS - 10_000)
    expect(remainingMs(round, RESUME_DEADLINE - 1)).toBe(1)
    expect(remainingMs(round, RESUME_DEADLINE)).toBe(0)
    expect(remainingMs(round, RESUME_DEADLINE + 500)).toBe(0)
    expect(remainingMs(round, RESUME_DEADLINE + 10 * ROUND_MS)).toBe(0)
    expect(isSubmissionWindowOpen(round, RESUME_START)).toBe(true)
    expect(isSubmissionWindowOpen(round, RESUME_DEADLINE)).toBe(true)
    expect(isSubmissionWindowOpen(round, RESUME_DEADLINE + SUBMIT_GRACE_MS)).toBe(true)
    expect(isSubmissionWindowOpen(round, RESUME_DEADLINE + SUBMIT_GRACE_MS + 1)).toBe(false)
  })

  it('reconcile within the grace window returns the same reference and changes nothing', () => {
    const resumed = parsed(serializeAttempt(activeAttempt()))
    for (const t of [RESUME_START, RESUME_START + 12_345, RESUME_DEADLINE - 1, RESUME_DEADLINE, RESUME_DEADLINE + 1, RESUME_DEADLINE + SUBMIT_GRACE_MS - 1]) {
      expect(reconcile(resumed, t), `reconcile at +${t - RESUME_START}`).toBe(resumed)
      expect(expireRound(resumed, t), `expireRound at +${t - RESUME_START}`).toBe(resumed)
    }
    expect(currentRound(resumed)).toMatchObject({ status: 'active', deadline: RESUME_DEADLINE })
  })

  it('reconcile expires an overdue round as timed-out at the resume time without moving its deadline', () => {
    const resumed = parsed(serializeAttempt(activeAttempt()))
    const t = RESUME_DEADLINE + SUBMIT_GRACE_MS
    const expired = reconcile(resumed, t)
    expect(expired).not.toBe(resumed)
    expect(currentRound(expired)).toStrictEqual({
      ...currentRound(resumed),
      status: 'finalized',
      outcome: 'timed-out',
      points: 0,
      submittedText: null,
      answerId: null,
      displayName: null,
      tier: null,
      finalizedAt: t,
    })
    expect(currentRound(expired).deadline).toBe(RESUME_DEADLINE)
    expect(currentRound(expired).startedAt).toBe(RESUME_START)
    expect(expired).toMatchObject({ currentRound: RESUME_INDEX, status: 'in-progress', completedAt: null })
    expired.rounds.forEach((r, i) => {
      if (i !== RESUME_INDEX) expect(r, `round ${i} identity`).toBe(resumed.rounds[i])
    })
    expect(expired).toStrictEqual(expireRound(resumed, t))
    // the expired state persists and reconciles idempotently
    const frozen = deepFreeze(expired)
    expect(parseAttempt(serializeAttempt(frozen))).toStrictEqual(frozen)
    expect(reconcile(frozen, t)).toBe(frozen)
    expect(reconcile(frozen, t + 3_600_000)).toBe(frozen)
    // hours later the same thing happens, with finalizedAt = the (late) resume time
    const muchLater = reconcile(resumed, RESUME_DEADLINE + 3_600_000)
    expect(currentRound(muchLater)).toMatchObject({ outcome: 'timed-out', deadline: RESUME_DEADLINE, finalizedAt: RESUME_DEADLINE + 3_600_000 })
    expect(currentRound(resumed).status).toBe('active')
  })

  it('after an expiry on resume, Next moves to a pending round whose timer starts only when it is displayed', () => {
    const resumed = parsed(serializeAttempt(activeAttempt()))
    const t = RESUME_DEADLINE + 90_000
    const expired = deepFreeze(reconcile(resumed, t))
    const next = deepFreeze(advance(expired, t + 1))
    expect(next.currentRound).toBe(RESUME_INDEX + 1)
    expect(next.status).toBe('in-progress')
    expect(currentRound(next)).toMatchObject({ status: 'pending', startedAt: null, deadline: null })
    expect(remainingMs(currentRound(next), t + 1)).toBe(0)
    expect(reconcile(next, t + 10 * ROUND_MS)).toBe(next)
    const displayed = startRound(next, t + 5_000)
    expect(currentRound(displayed)).toMatchObject({ status: 'active', startedAt: t + 5_000, deadline: t + 5_000 + ROUND_MS })
    expect(remainingMs(currentRound(displayed), t + 5_000)).toBe(ROUND_MS)
    expect(parseAttempt(serializeAttempt(displayed))).toStrictEqual(displayed)
  })

  it('a pending current round is never auto-started by parse or reconcile, however late the resume', () => {
    const resumed = parsed(serializeAttempt(partialAttempt()))
    expect(currentRound(resumed)).toMatchObject({ status: 'pending', startedAt: null, deadline: null })
    const muchLater = RESUME_START + 100 * ROUND_MS
    expect(reconcile(resumed, muchLater)).toBe(resumed)
    expect(expireRound(resumed, muchLater)).toBe(resumed)
    expect(advance(resumed, muchLater)).toBe(resumed)
    expect(skipRound(resumed, muchLater)).toBe(resumed)
    expect(remainingMs(currentRound(resumed), muchLater)).toBe(0)
    const { attempt: unchanged, result } = submitAnswer(resumed, BANK_BY_ID, 'Alpha', muchLater)
    expect(result).toEqual({ kind: 'not-active' })
    expect(unchanged).toBe(resumed)
    const started = startRound(resumed, muchLater)
    expect(currentRound(started)).toMatchObject({ status: 'active', startedAt: muchLater, deadline: muchLater + ROUND_MS })
  })

  it('a finalized current round that was not advanced resumes as finalized: submit and skip are refused, Next advances', () => {
    const saved = answeredAttempt()
    const resumed = parsed(serializeAttempt(saved))
    expect(resumed).toStrictEqual(saved)
    expect(currentRound(resumed)).toMatchObject({ status: 'finalized', outcome: 'recognized', points: 50 })
    expect(reconcile(resumed, RESUME_DEADLINE + 10 * ROUND_MS)).toBe(resumed)
    expect(startRound(resumed, RESUME_START + 2_000)).toBe(resumed)
    expect(expireRound(resumed, RESUME_DEADLINE + 10 * ROUND_MS)).toBe(resumed)
    const { attempt: after, result } = submitAnswer(resumed, BANK_BY_ID, 'anything', RESUME_START + 2_000)
    expect(result).toEqual({ kind: 'already-finalized' })
    expect(after).toBe(resumed)
    expect(skipRound(resumed, RESUME_START + 2_000)).toBe(resumed)
    expect(totalPoints(resumed)).toBe(10 + 100 + 50)
    const next = advance(resumed, RESUME_START + 3_000)
    expect(next.currentRound).toBe(RESUME_INDEX + 1)
    expect(currentRound(next).status).toBe('pending')
    expect(next.rounds[RESUME_INDEX]).toBe(resumed.rounds[RESUME_INDEX])
  })

  it('a saved complete attempt stays complete and inert under every engine call', () => {
    const complete = completedAttempt()
    const resumed = parsed(serializeAttempt(complete))
    expect(resumed.status).toBe('complete')
    expect(resumed.completedAt).toBe(complete.completedAt)
    expect(resumed.rounds.every((r) => r.status === 'finalized')).toBe(true)
    const later = (complete.completedAt as number) + 86_400_000
    expect(reconcile(resumed, later)).toBe(resumed)
    expect(startRound(resumed, later)).toBe(resumed)
    expect(advance(resumed, later)).toBe(resumed)
    expect(skipRound(resumed, later)).toBe(resumed)
    expect(expireRound(resumed, later)).toBe(resumed)
    const sub = submitAnswer(resumed, BANK_BY_ID, 'Alpha', later)
    expect(sub.result).toEqual({ kind: 'already-finalized' })
    expect(sub.attempt).toBe(resumed)
    expect(totalPoints(resumed)).toBe(totalPoints(complete))
    expect(buildShareText(resumed)).toBe(buildShareText(complete))
    expect(remainingMs(currentRound(resumed), later)).toBe(0)
    expect(parseAttempt(serializeAttempt(resumed))).toStrictEqual(complete)
  })

  it('a resumed active round can be played: a recognized answer scores and the new state persists again', () => {
    const saved = deepFreeze(startRound(attemptStartingWith(PLANETS), T0))
    const resumed = parsed(serializeAttempt(saved))
    const { attempt: after, result } = submitAnswer(resumed, BANK_BY_ID, '  Makemake ', T0 + 20_000)
    expect(result).toEqual({ kind: 'recognized', answerId: 'makemake', displayName: 'Makemake', tier: 'exceptional', points: 100 })
    expect(currentRound(after)).toMatchObject({
      status: 'finalized',
      outcome: 'recognized',
      submittedText: 'Makemake',
      points: 100,
      finalizedAt: T0 + 20_000,
      startedAt: T0,
      deadline: T0 + ROUND_MS,
    })
    expect(totalPoints(after)).toBe(100)
    const again = parsed(serializeAttempt(after))
    expect(again).toStrictEqual(after)
    expect(buildShareText(again).split('\n')[1]).toBe('100 pts')
    expect(codePoints(buildShareText(again).split('\n')[2] ?? '')[0]).toBe(TIER_GLYPHS.exceptional)
  })

  it('a late submission after resume expires the round and discards the typed text', () => {
    const saved = deepFreeze(startRound(attemptStartingWith(PLANETS), T0))
    const resumed = parsed(serializeAttempt(saved))
    const t = T0 + ROUND_MS + SUBMIT_GRACE_MS + 1
    const { attempt: after, result } = submitAnswer(resumed, BANK_BY_ID, 'Eris', t)
    expect(result).toEqual({ kind: 'late' })
    expect(after).not.toBe(resumed)
    expect(currentRound(after)).toMatchObject({
      status: 'finalized',
      outcome: 'timed-out',
      points: 0,
      submittedText: null,
      answerId: null,
      displayName: null,
      tier: null,
      finalizedAt: t,
      deadline: T0 + ROUND_MS,
      startedAt: T0,
    })
    expect(parseAttempt(serializeAttempt(after))).toStrictEqual(after)
    expect(serializeAttempt(after)).not.toContain('Eris')
  })

  it('a clock that jumped backwards never shows more than ROUND_MS and never expires or restarts the round', () => {
    const resumed = parsed(serializeAttempt(activeAttempt()))
    const past = RESUME_START - 3_600_000
    expect(remainingMs(currentRound(resumed), past)).toBe(ROUND_MS)
    expect(remainingMs(currentRound(resumed), RESUME_START - 1)).toBe(ROUND_MS)
    expect(reconcile(resumed, past)).toBe(resumed)
    expect(startRound(resumed, past)).toBe(resumed)
    expect(isSubmissionWindowOpen(currentRound(resumed), past)).toBe(true)
    const { attempt: after, result } = submitAnswer(resumed, BANK_BY_ID, answerOfTier(questionOf(resumed), 'familiar').displayName, past)
    expect(result.kind).toBe('recognized')
    expect(currentRound(after)).toMatchObject({ status: 'finalized', finalizedAt: past, deadline: RESUME_DEADLINE })
  })

  it('the engine barrel exposes the same persistence, resume and share functions', () => {
    expect(engine.parseAttempt).toBe(parseAttempt)
    expect(engine.serializeAttempt).toBe(serializeAttempt)
    expect(engine.buildShareText).toBe(buildShareText)
    expect(engine.roundGlyph).toBe(roundGlyph)
    expect(engine.reconcile).toBe(reconcile)
    expect(engine.startRound).toBe(startRound)
    expect(engine.remainingMs).toBe(remainingMs)
    expect(engine.TIER_GLYPHS).toBe(TIER_GLYPHS)
    expect(engine.ZERO_GLYPH).toBe(ZERO_GLYPH)
    expect(engine.SHARE_TITLE).toBe(SHARE_TITLE)
    expect(engine.ATTEMPT_SCHEMA_VERSION).toBe(ATTEMPT_SCHEMA_VERSION)
  })
})

// ---------------------------------------------------------------------------
// Share text
// ---------------------------------------------------------------------------

describe('buildShareText', () => {
  it('is exactly three LF-separated lines for every game state, with no CR and no leading or trailing newline', () => {
    allStates().forEach((state, i) => {
      const label = labelOf(state, i)
      const text = buildShareText(state)
      expect(text.includes('\r'), label).toBe(false)
      expect(text.startsWith('\n'), label).toBe(false)
      expect(text.endsWith('\n'), label).toBe(false)
      const lines = text.split('\n')
      expect(lines, label).toHaveLength(3)
      expect(lines[0], label).toBe(SHARE_TITLE)
      expect(lines[0], label).toBe('Offbeat - Practice')
      expect(lines[1], label).toMatch(/^\d+ pts$/)
      for (const line of lines) expect(line, label).toBe(line.trim())
    })
  })

  it('line two is "<total> pts" with the integer sum of the round points', () => {
    allStates().forEach((state, i) => {
      const expected = state.rounds.reduce((sum, r) => sum + r.points, 0)
      expect(Number.isInteger(expected)).toBe(true)
      expect(buildShareText(state).split('\n')[1], labelOf(state, i)).toBe(`${expected} pts`)
      expect(totalPoints(state), labelOf(state, i)).toBe(expected)
    })
    const complete = completedAttempt()
    const byTier = complete.rounds.reduce((sum, r) => sum + (r.outcome === 'recognized' && r.tier !== null ? TIER_POINTS[r.tier] : 0), 0)
    expect(buildShareText(complete).split('\n')[1]).toBe(`${byTier} pts`)
    expect(byTier).toBe(235)
    expect(buildShareText(freshAttempt()).split('\n')[1]).toBe('0 pts')
    expect(buildShareText(activeAttempt()).split('\n')[1]).toBe('110 pts')
    expect(buildShareText(answeredAttempt()).split('\n')[1]).toBe('160 pts')
  })

  it('line three has exactly ROUNDS_PER_GAME glyphs counted by code point, each a tier glyph or ZERO_GLYPH', () => {
    const allowed = new Set([ZERO_GLYPH, ...TIERS.map((t) => TIER_GLYPHS[t])])
    allStates().forEach((state, i) => {
      const line = buildShareText(state).split('\n')[2] ?? ''
      const glyphs = codePoints(line)
      expect(glyphs, labelOf(state, i)).toHaveLength(ROUNDS_PER_GAME)
      for (const g of glyphs) expect(allowed.has(g), `${labelOf(state, i)} glyph ${g}`).toBe(true)
      expect(glyphs, labelOf(state, i)).toEqual(state.rounds.map(roundGlyph))
    })
  })

  it('uses ZERO_GLYPH for unrecognized, skipped, timed-out, pending and active rounds', () => {
    const complete = completedAttempt()
    const glyphs = codePoints(buildShareText(complete).split('\n')[2] ?? '')
    expect(roundAt(complete, 2).outcome).toBe('skipped')
    expect(glyphs[2]).toBe(ZERO_GLYPH)
    expect(roundAt(complete, 4).outcome).toBe('unrecognized')
    expect(glyphs[4]).toBe(ZERO_GLYPH)
    expect(roundAt(complete, 5).outcome).toBe('timed-out')
    expect(glyphs[5]).toBe(ZERO_GLYPH)
    const partial = partialAttempt()
    const partialGlyphs = codePoints(buildShareText(partial).split('\n')[2] ?? '')
    for (let i = RESUME_INDEX; i < ROUNDS_PER_GAME; i++) {
      expect(roundAt(partial, i).status).toBe('pending')
      expect(partialGlyphs[i], `pending round ${i}`).toBe(ZERO_GLYPH)
    }
    const active = activeAttempt()
    expect(roundAt(active, RESUME_INDEX).status).toBe('active')
    expect(codePoints(buildShareText(active).split('\n')[2] ?? '')[RESUME_INDEX]).toBe(ZERO_GLYPH)
    expect(buildShareText(active)).toBe(buildShareText(partial))
    for (const r of [roundAt(complete, 2), roundAt(complete, 4), roundAt(complete, 5), roundAt(partial, RESUME_INDEX), roundAt(active, RESUME_INDEX)]) {
      expect(roundGlyph(r)).toBe(ZERO_GLYPH)
    }
    expect(buildShareText(freshAttempt())).toBe(`${SHARE_TITLE}\n0 pts\n${ZERO_GLYPH.repeat(ROUNDS_PER_GAME)}`)
  })

  it('uses the tier glyph of each recognized round, in round order, one per tier', () => {
    const script: RoundScript[] = TIERS.map((tier): RoundScript => ({ kind: 'tier', tier }))
    const played = playRounds(freshAttempt(4), script)
    expect(played.rounds.slice(0, TIERS.length).map((r) => r.tier)).toEqual([...TIERS])
    const lines = buildShareText(played).split('\n')
    expect(codePoints(lines[2] ?? '')).toEqual([...TIERS.map((t) => TIER_GLYPHS[t]), ZERO_GLYPH, ZERO_GLYPH])
    expect(lines[1]).toBe(`${TIERS.reduce((sum, t) => sum + TIER_POINTS[t], 0)} pts`)
    TIERS.forEach((tier, i) => expect(roundGlyph(roundAt(played, i))).toBe(TIER_GLYPHS[tier]))
    // the glyph line of a complete game matches its outcomes position by position
    const complete = completedAttempt()
    expect(buildShareText(complete).split('\n')[2]).toBe(
      [TIER_GLYPHS.familiar, TIER_GLYPHS.exceptional, ZERO_GLYPH, TIER_GLYPHS.uncommon, ZERO_GLYPH, ZERO_GLYPH, TIER_GLYPHS.obscure].join(''),
    )
  })

  it('has five distinct single-code-point emoji tier glyphs, all different from ZERO_GLYPH, and an ASCII-only title', () => {
    expect(Object.keys(TIER_GLYPHS).sort()).toEqual([...TIERS].sort())
    const glyphs = TIERS.map((t) => TIER_GLYPHS[t])
    expect(new Set(glyphs).size).toBe(TIERS.length)
    expect(glyphs).not.toContain(ZERO_GLYPH)
    for (const g of [...glyphs, ZERO_GLYPH]) {
      expect(codePoints(g), g).toHaveLength(1)
      expect(g.codePointAt(0) ?? 0, g).toBeGreaterThan(0x7f)
      expect(/\s|\d|[a-z]/i.test(g), g).toBe(false)
    }
    expect(SHARE_TITLE).toBe('Offbeat - Practice')
    expect(/^[\x20-\x7e]+$/.test(SHARE_TITLE)).toBe(true)
    expect(SHARE_TITLE.charCodeAt(SHARE_TITLE.indexOf('-'))).toBe(0x2d)
    expect(SHARE_TITLE.includes('\n')).toBe(false)
  })

  it('leaks no marker string from the question, its answers, hint, notes, the typed text or the attempt id', () => {
    const a = markerAttempt()
    const text = buildShareText(a)
    const lower = text.toLowerCase()
    const markers = [
      'zzprompt',
      'zzscope',
      'zznotes',
      'zzabbr',
      'zzambpol',
      'zzanswer',
      'zzdisplay',
      'zzalias',
      'zznote',
      'zzsecond',
      'zzthird',
      'zzambig',
      'zzhint',
      'zzquestion',
      'zztyped',
      'zzattempt',
      'zz',
      'filler',
      'alpha',
      'alfa',
      'beta',
      'gamma',
      'delta',
      'epsilon',
      'name a',
      'marker',
    ]
    for (const m of markers) expect(lower, m).not.toContain(m)
    expect(lower).not.toContain(MARKER.prompt.toLowerCase())
    for (const r of a.rounds) {
      expect(lower, r.questionId).not.toContain(r.questionId.toLowerCase())
      if (r.submittedText !== null) expect(lower, r.submittedText).not.toContain(r.submittedText.toLowerCase())
      if (r.displayName !== null) expect(lower, r.displayName).not.toContain(r.displayName.toLowerCase())
      if (r.answerId !== null) expect(lower, r.answerId).not.toContain(r.answerId.toLowerCase())
    }
    expect(lower).not.toContain(a.id.toLowerCase())
    expect(text).not.toContain(String(a.createdAt))
    expect(text).not.toContain(String(MARKER.version))
    const [title, pts, glyphLine] = text.split('\n')
    expect(title).toBe(SHARE_TITLE)
    expect(pts).toBe('10 pts')
    expect(codePoints(glyphLine ?? '')).toEqual([TIER_GLYPHS.familiar, ...Array<string>(ROUNDS_PER_GAME - 1).fill(ZERO_GLYPH)])
    // the serialized state does contain the markers, so the share text is a genuine redaction
    const serialized = serializeAttempt(a).toLowerCase()
    for (const m of ['zzquestionzz', 'zzanswerzz', 'zzdisplayzz', 'zzaliaszz', 'zztypedzz', 'zzattemptzz']) expect(serialized).toContain(m)
    expect(buildShareText(parsed(serializeAttempt(a)))).toBe(text)
  })

  it('contains nothing but the title, digits, " pts", newlines and glyphs, for in-progress states too', () => {
    const allowed = new Set([...codePoints(SHARE_TITLE), ...codePoints(' pts\n0123456789'), ZERO_GLYPH, ...TIERS.map((t) => TIER_GLYPHS[t])])
    for (const state of [...allStates(), markerAttempt(), answeredAttempt(), activeAttempt()]) {
      for (const cp of codePoints(buildShareText(state))) expect(allowed.has(cp), `code point U+${(cp.codePointAt(0) ?? 0).toString(16)}`).toBe(true)
    }
  })

  it('does not mutate the attempt and does not depend on object identity', () => {
    const complete = completedAttempt()
    const before = serializeAttempt(complete)
    const text = buildShareText(complete)
    expect(serializeAttempt(complete)).toBe(before)
    expect(buildShareText(JSON.parse(before) as AttemptState)).toBe(text)
    expect(buildShareText(parsed(before))).toBe(text)
    expect(buildShareText(structuredClone(complete))).toBe(text)
  })
})
