// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  MAX_CARDS, MAX_FILE_BYTES, MAX_SETS, MAX_TEXT, MAX_TITLE, STORAGE_KEY,
  exportSet, importSet, loadLibrary, makeId, parseLibrary, parsePastedCards, saveLibrary,
  type StudyLibrary, type StudySet,
} from '../../src/study/model'

function exampleSet(id = 'set-1'): StudySet {
  return {
    id,
    title: 'Revision',
    cards: [
      { id: `${id}-1`, question: 'First question?', answer: 'First answer', rating: 'new' },
      { id: `${id}-2`, question: 'Second question?', answer: 'Second answer', rating: 'again' },
      { id: `${id}-3`, question: 'Third question?', answer: 'Third answer', rating: 'known' },
    ],
  }
}

function library(...sets: StudySet[]): StudyLibrary {
  return { version: 1, sets }
}

function read(value: unknown): StudyLibrary {
  return parseLibrary(JSON.stringify(value))
}

beforeEach(() => window.localStorage.clear())
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  window.localStorage.clear()
})

describe('study library validation', () => {
  it('accepts an empty library and retains set/card order and ratings', () => {
    expect(read(library())).toEqual(library())
    const original = library(exampleSet('first'), exampleSet('second'))
    expect(read(original)).toEqual(original)
  })

  it('trims outside whitespace while preserving multiline text and literal markup', () => {
    const set = exampleSet()
    set.title = '  Revision  '
    set.cards[0]!.question = '  Line one\nLine two  '
    set.cards[0]!.answer = '  <script>alert("example")</script>  '
    const parsed = read(library(set)).sets[0]!
    expect(parsed.title).toBe('Revision')
    expect(parsed.cards[0]!.question).toBe('Line one\nLine two')
    expect(parsed.cards[0]!.answer).toBe('<script>alert("example")</script>')
  })

  it.each(['null', '[]', 'not JSON', '{', '{"version":2,"sets":[]}', '{"version":1}', '{"version":1,"sets":[],"extra":1}'])('rejects malformed or unsupported libraries: %s', (raw) => {
    expect(() => parseLibrary(raw)).toThrow(Error)
  })

  it('allows exactly the set and card limits and rejects the next record', () => {
    const sets = Array.from({ length: MAX_SETS }, (_, index) => exampleSet(`set-${index}`))
    expect(read(library(...sets)).sets).toHaveLength(MAX_SETS)
    expect(() => read(library(...sets, exampleSet('extra')))).toThrow(/50 sets/)
    const set = exampleSet()
    set.cards = Array.from({ length: MAX_CARDS }, (_, index) => ({ ...set.cards[0]!, id: `card-${index}` }))
    expect(read(library(set)).sets[0]!.cards).toHaveLength(MAX_CARDS)
    set.cards.push({ ...set.cards[0]!, id: 'extra' })
    expect(() => read(library(set))).toThrow(/200 cards/)
    expect(() => read(library({ ...set, cards: [] }))).toThrow(/1 and 200/)
  })

  it('accepts exact text limits and rejects long or blank titles, questions, and answers', () => {
    const set = exampleSet()
    set.title = 'T'.repeat(MAX_TITLE)
    set.cards[0]!.question = 'Q'.repeat(MAX_TEXT)
    set.cards[0]!.answer = 'A'.repeat(MAX_TEXT)
    expect(read(library(set)).sets[0]).toEqual(set)
    for (const title of [' ', 'T'.repeat(MAX_TITLE + 1)]) {
      expect(() => read(library({ ...set, title }))).toThrow(/title/)
    }
    for (const field of ['question', 'answer'] as const) {
      for (const value of ['\n\t', 'X'.repeat(MAX_TEXT + 1), 12, null]) {
        const broken = structuredClone(set)
        Object.assign(broken.cards[0]!, { [field]: value })
        expect(() => read(library(broken))).toThrow(new RegExp(field))
      }
    }
  })

  it('rejects invalid IDs, ratings, and unexpected card fields', () => {
    for (const changes of [{ id: '' }, { id: 'x'.repeat(101) }, { rating: 'easy' }, { rating: null }, { answer: undefined }, { extra: 'value' }]) {
      const set = exampleSet()
      Object.assign(set.cards[0]!, changes)
      expect(() => read(library(set))).toThrow(Error)
    }
    expect(() => read(library({ ...exampleSet(), id: ' ' }))).toThrow(/ID/)
  })

  it('rejects duplicate set IDs and card IDs, including across sets', () => {
    expect(() => read(library(exampleSet(), exampleSet()))).toThrow(/duplicate set IDs/)
    const sameSet = exampleSet()
    sameSet.cards[1]!.id = sameSet.cards[0]!.id
    expect(() => read(library(sameSet))).toThrow(/duplicate card IDs/)
    const otherSet = exampleSet('other')
    otherSet.cards[0]!.id = 'set-1-1'
    expect(() => read(library(exampleSet(), otherSet))).toThrow(/duplicate card IDs/)
  })
})

describe('study persistence', () => {
  it('uses its own key and round-trips the library without touching game storage', () => {
    window.localStorage.setItem('offbeat.attempt.v1', 'existing game')
    expect(loadLibrary()).toEqual({ library: library(), error: null })
    const original = library(exampleSet())
    expect(STORAGE_KEY).toBe('offbeat.study.v1')
    expect(saveLibrary(original)).toBe(true)
    expect(loadLibrary()).toEqual({ library: original, error: null })
    expect(window.localStorage.getItem('offbeat.attempt.v1')).toBe('existing game')
  })

  it.each(['not JSON', '{"version":2,"sets":[]}', '{"version":1,"sets":[{}]}'])('reports an unreadable save without changing its bytes: %s', (raw) => {
    window.localStorage.setItem(STORAGE_KEY, raw)
    expect(loadLibrary()).toEqual({ library: library(), error: expect.any(String) })
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe(raw)
  })

  it('does not overwrite a good save with an invalid library', () => {
    expect(saveLibrary(library(exampleSet()))).toBe(true)
    const before = window.localStorage.getItem(STORAGE_KEY)
    expect(saveLibrary(library({ ...exampleSet(), cards: [] }))).toBe(false)
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe(before)
  })

  it('reports a full storage area and leaves the prior save intact', () => {
    saveLibrary(library(exampleSet()))
    const before = window.localStorage.getItem(STORAGE_KEY)
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('Full', 'QuotaExceededError') })
    expect(saveLibrary(library(exampleSet('replacement')))).toBe(false)
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe(before)
  })

  it('handles blocked storage getters and read operations without throwing', () => {
    const getter = vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => { throw new Error('Blocked') })
    expect(loadLibrary()).toEqual({ library: library(), error: expect.any(String) })
    expect(saveLibrary(library(exampleSet()))).toBe(false)
    getter.mockRestore()
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('Blocked') })
    expect(loadLibrary()).toEqual({ library: library(), error: expect.any(String) })
  })

  it('handles a non-browser environment', () => {
    vi.stubGlobal('window', undefined)
    expect(loadLibrary()).toEqual({ library: library(), error: expect.any(String) })
    expect(saveLibrary(library(exampleSet()))).toBe(false)
  })
})

describe('portable study sets', () => {
  it('exports canonical JSON without IDs and imports every card with fresh IDs', () => {
    const original = exampleSet()
    const raw = exportSet(original)
    expect(raw).toBe(exportSet(structuredClone(original)))
    expect(raw.endsWith('\n')).toBe(true)
    expect(JSON.parse(raw)).toEqual({
      format: 'offbeat-study', version: 1,
      set: { title: original.title, cards: original.cards.map(({ question, answer, rating }) => ({ question, answer, rating })) },
    })
    const first = importSet(raw)
    const second = importSet(raw)
    expect(first.title).toBe(original.title)
    expect(first.cards.map(({ question, answer, rating }) => ({ question, answer, rating }))).toEqual(JSON.parse(raw).set.cards)
    const ids = [original, first, second].flatMap((set) => [set.id, ...set.cards.map((card) => card.id)])
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('never writes storage during an import, including when the import is invalid', () => {
    saveLibrary(library(exampleSet()))
    const saved = window.localStorage.getItem(STORAGE_KEY)
    importSet(exportSet(exampleSet()))
    expect(() => importSet('{')).toThrow(/JSON/)
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe(saved)
  })

  it('rejects unrelated formats, unsupported versions, unexpected IDs, and bad card data', () => {
    const source = JSON.parse(exportSet(exampleSet()))
    for (const changes of [{ format: 'other' }, { version: 2 }, { set: [] }, { set: { ...source.set, id: 'old-id' } }]) {
      expect(() => importSet(JSON.stringify({ ...source, ...changes }))).toThrow(Error)
    }
    for (const changes of [{ question: '' }, { answer: '' }, { rating: 'easy' }, { id: 'old-card' }]) {
      const broken = structuredClone(source)
      Object.assign(broken.set.cards[0], changes)
      expect(() => importSet(JSON.stringify(broken))).toThrow(Error)
    }
    expect(() => importSet(JSON.stringify({ ...source, set: { ...source.set, cards: [] } }))).toThrow(/cards/)
  })

  it('checks file size in UTF-8 bytes before parsing', () => {
    expect(() => importSet(' '.repeat(MAX_FILE_BYTES + 1))).toThrow(/5 MB/)
    const raw = `{"format":"offbeat-study","version":1,"set":{"title":"${'é'.repeat(MAX_FILE_BYTES / 2)}","cards":[]}}`
    expect(raw.length).toBeLessThan(MAX_FILE_BYTES)
    expect(() => importSet(raw)).toThrow(/5 MB/)
  })

  it('exports and imports a maximum-size set even when every text character needs a JSON escape', () => {
    const set = exampleSet()
    set.title = '\u0001'.repeat(MAX_TITLE)
    set.cards = Array.from({ length: MAX_CARDS }, (_, index) => ({
      id: `card-${index}`, question: '\u0001'.repeat(MAX_TEXT), answer: '\u0002'.repeat(MAX_TEXT), rating: 'new',
    }))
    const raw = exportSet(set)
    expect(new TextEncoder().encode(raw).byteLength).toBeLessThanOrEqual(MAX_FILE_BYTES)
    const imported = importSet(raw)
    expect(imported.title).toBe(set.title)
    expect(imported.cards.map(({ question, answer, rating }) => ({ question, answer, rating }))).toEqual(
      set.cards.map(({ question, answer, rating }) => ({ question, answer, rating })),
    )
  })
})

describe('pasted question and answer pairs', () => {
  it('accepts pipe or tab pairs, blank lines, and different line endings in order', () => {
    const cards = parsePastedCards('  One? | First answer  \r\n\r\nTwo?\tSecond answer\rThree? | Third answer\n')
    expect(cards.map(({ question, answer, rating }) => ({ question, answer, rating }))).toEqual([
      { question: 'One?', answer: 'First answer', rating: 'new' },
      { question: 'Two?', answer: 'Second answer', rating: 'new' },
      { question: 'Three?', answer: 'Third answer', rating: 'new' },
    ])
    expect(new Set(cards.map((card) => card.id)).size).toBe(3)
  })

  it('allows a literal pipe inside a tab-separated answer', () => {
    expect(parsePastedCards('Operator?\tA | B')[0]!.answer).toBe('A | B')
  })

  it.each(['No separator', 'Q | A | Extra', 'Q\tA\tExtra', ' | Answer', 'Question | '])('rejects the entire paste and identifies the original bad line: %s', (badLine) => {
    expect(() => parsePastedCards(`Valid? | Yes\n\n${badLine}\nOther? | No`)).toThrow(/Line 3\b/)
  })

  it('rejects empty, oversized, and overfull pastes without returning partial cards', () => {
    expect(() => parsePastedCards(' \n\t\n')).toThrow(/at least one/)
    expect(() => parsePastedCards(`Question? | ${'a'.repeat(MAX_TEXT + 1)}`)).toThrow(/Line 1 answer/)
    expect(() => parsePastedCards('Q | A\n'.repeat(MAX_CARDS + 1))).toThrow(/200 cards/)
    expect(() => parsePastedCards(' '.repeat(MAX_FILE_BYTES + 1))).toThrow(/5 MB/)
    expect(parsePastedCards('Q | A\n'.repeat(MAX_CARDS))).toHaveLength(MAX_CARDS)
  })
})

describe('local IDs', () => {
  it('creates distinct nonblank IDs', () => {
    const ids = Array.from({ length: 100 }, () => makeId())
    expect(new Set(ids).size).toBe(ids.length)
    for (const id of ids) expect(id.length).toBeGreaterThan(8)
  })

  it('keeps fallback IDs distinct even with the same clock and random value', () => {
    vi.stubGlobal('crypto', { randomUUID: () => { throw new Error('Blocked') } })
    vi.spyOn(Date, 'now').mockReturnValue(1)
    vi.spyOn(Math, 'random').mockReturnValue(0.5)
    expect(new Set(Array.from({ length: 100 }, () => makeId())).size).toBe(100)
  })
})
