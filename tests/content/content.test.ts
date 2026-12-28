import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { validateQuestionSet } from '../../src/content/validate'
import { QUESTIONS } from '../../src/content'
import { createAttempt } from '../../src/engine/game'
import { ROUNDS_PER_GAME, TIERS } from '../../src/engine/types'
import { seededRng } from '../fixtures/questions'

const dir = fileURLToPath(new URL('../../src/content/questions/', import.meta.url))
const files = readdirSync(dir)
  .filter((f) => f.toLowerCase().endsWith('.json'))
  .sort()
const loaded = files.map((f) => ({
  fileName: join(dir, f),
  data: JSON.parse(readFileSync(join(dir, f), 'utf8').replace(/^﻿/, '')) as unknown,
}))
const { reports, crossErrors } = validateQuestionSet(loaded)

describe('question bank content', () => {
  it(`has at least ${ROUNDS_PER_GAME} question files`, () => {
    expect(files.length).toBeGreaterThanOrEqual(ROUNDS_PER_GAME)
  })
  it('has unique question ids', () => {
    expect(crossErrors).toEqual([])
  })
  it('bundles each file with a distinct prompt and a choice at every tier', () => {
    expect(QUESTIONS.map((q) => q.id).sort()).toEqual(files.map((file) => file.slice(0, -5)).sort())
    expect(new Set(QUESTIONS.map((q) => q.prompt.trim().toLowerCase())).size).toBe(files.length)
    for (const q of QUESTIONS) {
      expect(new Set(q.answers.map((a) => a.tier)), q.id).toEqual(new Set(TIERS))
    }
  })
  it('draws seven distinct questions per game and reaches the whole pool across games', () => {
    const seen = new Set<string>()
    for (let seed = 1; seed <= 100; seed++) {
      const { rounds } = createAttempt(QUESTIONS, { id: String(seed), now: 0, rng: seededRng(seed) })
      expect(rounds).toHaveLength(ROUNDS_PER_GAME)
      expect(new Set(rounds.map((round) => round.questionId)).size).toBe(ROUNDS_PER_GAME)
      for (const round of rounds) seen.add(round.questionId)
    }
    expect(seen.size).toBeGreaterThan(ROUNDS_PER_GAME)
    expect(seen).toEqual(new Set(QUESTIONS.map((q) => q.id)))
  })
  for (const r of reports) {
    describe(r.file, () => {
      it('passes structural and alias validation', () => {
        expect(r.errors).toEqual([])
      })
      it('is marked reviewed and complete', () => {
        const data = loaded.find((l) => l.fileName === r.file)!.data as {
          review?: { status?: string; complete?: boolean }
        }
        expect(data.review?.status).toBe('reviewed')
        expect(data.review?.complete).toBe(true)
      })
    })
  }
})
