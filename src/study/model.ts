export type StudyRating = 'new' | 'again' | 'known'

export interface StudyCard {
  id: string
  question: string
  answer: string
  rating: StudyRating
}

export interface StudySet {
  id: string
  title: string
  cards: StudyCard[]
}

export interface StudyLibrary {
  version: 1
  sets: StudySet[]
}

export const STORAGE_KEY = 'offbeat.study.v1'
export const MAX_SETS = 50
export const MAX_CARDS = 200
export const MAX_TITLE = 100
export const MAX_TEXT = 2000
export const MAX_FILE_BYTES = 5_000_000
const MAX_ID = 100
let fallbackSequence = 0

/** IDs identify local records; importing a set always creates new records. */
export function makeId(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  } catch {
    // A blocked crypto getter must not prevent studying locally.
  }
  fallbackSequence += 1
  return `study-${Date.now().toString(36)}-${fallbackSequence.toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

function object(value: unknown, keys: readonly string[], label: string): Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`${label} must be an object.`)
  }
  if (Object.keys(value).some((key) => !keys.includes(key)) || keys.some((key) => !Object.hasOwn(value, key))) {
    throw new Error(`${label} has missing or unrecognized fields.`)
  }
  return value as Record<string, unknown>
}

function text(value: unknown, maximum: number, label: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) throw new Error(`${label} must not be blank.`)
  const trimmed = value.trim()
  if (trimmed.length > maximum) throw new Error(`${label} must be ${maximum} characters or fewer.`)
  return trimmed
}

function rating(value: unknown, label: string): StudyRating {
  if (value !== 'new' && value !== 'again' && value !== 'known') {
    throw new Error(`${label} must be new, again, or known.`)
  }
  return value
}

function json(raw: string): unknown {
  try {
    return JSON.parse(raw) as unknown
  } catch {
    throw new Error('This is not valid JSON. Choose an Offbeat study-set export.')
  }
}

function checkFileSize(raw: string): void {
  if (new TextEncoder().encode(raw).byteLength > MAX_FILE_BYTES) {
    throw new Error('This study file is too large. The limit is 5 MB.')
  }
}

function readSet(value: unknown, withIds: boolean, label: string): StudySet {
  const source = object(value, withIds ? ['id', 'title', 'cards'] : ['title', 'cards'], label)
  const title = text(source.title, MAX_TITLE, `${label} title`)
  if (!Array.isArray(source.cards) || source.cards.length === 0 || source.cards.length > MAX_CARDS) {
    throw new Error(`${label} must contain between 1 and ${MAX_CARDS} cards.`)
  }
  const cards = source.cards.map((value, index): StudyCard => {
    const at = `${label}, card ${index + 1}`
    const card = object(value, withIds ? ['id', 'question', 'answer', 'rating'] : ['question', 'answer', 'rating'], at)
    return {
      id: withIds ? text(card.id, MAX_ID, `${at} ID`) : makeId(),
      question: text(card.question, MAX_TEXT, `${at} question`),
      answer: text(card.answer, MAX_TEXT, `${at} answer`),
      rating: rating(card.rating, `${at} rating`),
    }
  })
  return { id: withIds ? text(source.id, MAX_ID, `${label} ID`) : makeId(), title, cards }
}

/** Strict parsing keeps unsupported or damaged saves from silently losing data. */
export function parseLibrary(raw: string): StudyLibrary {
  const source = object(json(raw), ['version', 'sets'], 'Study library')
  if (source.version !== 1) throw new Error('This study library version is not supported.')
  if (!Array.isArray(source.sets) || source.sets.length > MAX_SETS) {
    throw new Error(`A study library can contain at most ${MAX_SETS} sets.`)
  }
  const sets = source.sets.map((set, index) => readSet(set, true, `Set ${index + 1}`))
  const setIds = new Set<string>()
  const cardIds = new Set<string>()
  for (const set of sets) {
    if (setIds.has(set.id)) throw new Error('The study library contains duplicate set IDs.')
    setIds.add(set.id)
    for (const card of set.cards) {
      if (cardIds.has(card.id)) throw new Error('The study library contains duplicate card IDs.')
      cardIds.add(card.id)
    }
  }
  return { version: 1, sets }
}

function storageArea(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null
  } catch {
    return null
  }
}

/** Loading never clears or overwrites an unreadable save. */
export function loadLibrary(): { library: StudyLibrary; error: string | null } {
  const empty: StudyLibrary = { version: 1, sets: [] }
  const storage = storageArea()
  if (storage === null) return { library: empty, error: 'This browser cannot access saved study sets. Export your work to keep it.' }
  try {
    const raw = storage.getItem(STORAGE_KEY)
    if (raw === null) return { library: empty, error: null }
    try {
      return { library: parseLibrary(raw), error: null }
    } catch {
      return { library: empty, error: 'Your saved study library could not be read. The saved data has been left unchanged.' }
    }
  } catch {
    return { library: empty, error: 'This browser cannot read saved study sets. Export your work to keep it.' }
  }
}

/** Failed validation or storage writes leave the previous library intact. */
export function saveLibrary(library: StudyLibrary): boolean {
  const storage = storageArea()
  if (storage === null) return false
  try {
    const checked = parseLibrary(JSON.stringify(library))
    storage.setItem(STORAGE_KEY, JSON.stringify(checked))
    return true
  } catch {
    return false
  }
}

/** Portable exports omit local IDs and keep card order and self-ratings. */
export function exportSet(set: StudySet): string {
  const checked = parseLibrary(JSON.stringify({ version: 1, sets: [set] })).sets[0]!
  const raw = `${JSON.stringify({
    format: 'offbeat-study',
    version: 1,
    set: {
      title: checked.title,
      cards: checked.cards.map(({ question, answer, rating }) => ({ question, answer, rating })),
    },
  }, null, 2)}\n`
  checkFileSize(raw)
  return raw
}

/** Importing only returns a new set; the caller chooses when to save it. */
export function importSet(raw: string): StudySet {
  checkFileSize(raw)
  const source = object(json(raw), ['format', 'version', 'set'], 'Study file')
  if (source.format !== 'offbeat-study' || source.version !== 1) {
    throw new Error('Choose an Offbeat study-set export with version 1.')
  }
  return readSet(source.set, false, 'Imported set')
}

/** Every nonblank line must be a complete pair; a bad line rejects the whole paste. */
export function parsePastedCards(raw: string): StudyCard[] {
  checkFileSize(raw)
  const cards: StudyCard[] = []
  for (const [index, line] of raw.split(/\r\n?|\n/).entries()) {
    if (line.trim().length === 0) continue
    const columns = line.split(line.includes('\t') ? '\t' : '|')
    if (columns.length !== 2) throw new Error(`Line ${index + 1}: use exactly one question and answer, separated by a tab or |.`)
    cards.push({
      id: makeId(),
      question: text(columns[0], MAX_TEXT, `Line ${index + 1} question`),
      answer: text(columns[1], MAX_TEXT, `Line ${index + 1} answer`),
      rating: 'new',
    })
    if (cards.length > MAX_CARDS) throw new Error(`A study set can contain at most ${MAX_CARDS} cards.`)
  }
  if (cards.length === 0) throw new Error('Add at least one question and answer.')
  return cards
}
