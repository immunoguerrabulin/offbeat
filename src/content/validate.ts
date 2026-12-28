import { TIERS, TIER_POINTS, isTier, type QuestionFile, type Tier } from '../engine/types'
import { normalizeAnswer } from '../engine/normalize'

export interface ValidationSummary {
  answers: number
  aliases: number
  ambiguous: number
  byTier: Record<Tier, number>
}

export interface ValidationReport {
  file: string
  errors: string[]
  warnings: string[]
  summary: ValidationSummary | null
}

const KEBAB = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/
const KNOWN_TOP_LEVEL = new Set([
  'id',
  'version',
  'prompt',
  'scope',
  'normalization',
  'abbreviationPolicy',
  'ambiguityPolicy',
  'expectedAnswerCount',
  'sources',
  'review',
  'answers',
  'ambiguousAliases',
  'typoAliases',
  'typoExclusions',
  'notes',
])
const KNOWN_ANSWER_FIELDS = new Set(['id', 'displayName', 'aliases', 'tier', 'points', 'note'])

function isRecord(x: unknown): x is Record<string, unknown> {
  return typeof x === 'object' && x !== null && !Array.isArray(x)
}
function isNonEmptyString(x: unknown): x is string {
  return typeof x === 'string' && x.trim().length > 0
}
function baseName(fileName: string): string {
  return fileName.replace(/\\/g, '/').split('/').pop()!.replace(/\.json$/i, '')
}

/**
 * Validate one question file. Errors make the file unusable; warnings are
 * editorial reminders. Pass the file name to also check that it matches `id`.
 */
export function validateQuestionFile(data: unknown, fileName = '<memory>'): ValidationReport {
  const errors: string[] = []
  const warnings: string[] = []
  const err = (m: string) => {
    errors.push(m)
  }
  const warn = (m: string) => {
    warnings.push(m)
  }

  if (!isRecord(data)) {
    err('root must be a JSON object')
    return { file: fileName, errors, warnings, summary: null }
  }

  for (const k of Object.keys(data)) if (!KNOWN_TOP_LEVEL.has(k)) err(`unknown top-level field "${k}"`)

  if (!isNonEmptyString(data.id) || !KEBAB.test(data.id)) {
    err(`"id" must be a non-empty kebab-case string (got ${JSON.stringify(data.id)})`)
  } else if (fileName !== '<memory>' && baseName(fileName) !== data.id) {
    err(`"id" (${data.id}) must match the file name (${baseName(fileName)}.json)`)
  }
  if (typeof data.version !== 'number' || !Number.isInteger(data.version) || data.version < 1) {
    err('"version" must be a positive integer')
  }
  if (!isNonEmptyString(data.prompt)) err('"prompt" must be a non-empty string')
  if (!isNonEmptyString(data.scope)) {
    err('"scope" must be a non-empty string that defines exactly what counts as an accepted answer')
  }
  if (data.notes !== undefined && typeof data.notes !== 'string') err('"notes" must be a string when present')
  for (const k of ['abbreviationPolicy', 'ambiguityPolicy'] as const) {
    if (data[k] !== undefined && !isNonEmptyString(data[k])) err(`"${k}" must be a non-empty string when present`)
  }

  let stripLeadingArticles = false
  if (data.normalization !== undefined) {
    if (!isRecord(data.normalization)) err('"normalization" must be an object')
    else {
      for (const k of Object.keys(data.normalization)) {
        if (k !== 'stripLeadingArticles') err(`unknown normalization option "${k}"`)
      }
      const v = data.normalization.stripLeadingArticles
      if (v !== undefined) {
        if (typeof v !== 'boolean') err('"normalization.stripLeadingArticles" must be a boolean')
        else stripLeadingArticles = v
      }
    }
  }
  const normOpts = { stripLeadingArticles }

  if (!Array.isArray(data.sources) || data.sources.length === 0) err('"sources" must be a non-empty array')
  else {
    data.sources.forEach((s, i) => {
      if (!isRecord(s)) {
        err(`sources[${i}] must be an object`)
        return
      }
      if (!isNonEmptyString(s.title)) err(`sources[${i}].title must be a non-empty string`)
      if (s.url !== undefined && (typeof s.url !== 'string' || !/^https?:\/\//.test(s.url))) {
        err(`sources[${i}].url must be an http(s) URL`)
      }
      if (!isNonEmptyString(s.accessed) || !ISO_DATE.test(s.accessed)) {
        err(`sources[${i}].accessed must be a YYYY-MM-DD date`)
      }
      if (s.note !== undefined && typeof s.note !== 'string') err(`sources[${i}].note must be a string`)
    })
  }

  if (!isRecord(data.review)) err('"review" must be an object')
  else {
    const st = data.review.status
    if (st !== 'draft' && st !== 'needs-review' && st !== 'reviewed') {
      err('"review.status" must be "draft", "needs-review" or "reviewed"')
    } else if (st !== 'reviewed') {
      warn(`review.status is "${st}": this bank has not been reviewed`)
    }
    if (typeof data.review.complete !== 'boolean') err('"review.complete" must be a boolean')
    else if (!data.review.complete) warn('review.complete is false: this answer bank is known to be incomplete')
    if (
      data.review.reviewedOn !== undefined &&
      (typeof data.review.reviewedOn !== 'string' || !ISO_DATE.test(data.review.reviewedOn))
    ) {
      err('"review.reviewedOn" must be a YYYY-MM-DD date')
    }
    if (data.review.reviewedBy !== undefined && typeof data.review.reviewedBy !== 'string') {
      err('"review.reviewedBy" must be a string')
    }
    if (data.review.notes !== undefined && typeof data.review.notes !== 'string') err('"review.notes" must be a string')
  }

  const byTier = Object.fromEntries(TIERS.map((t) => [t, 0])) as Record<Tier, number>
  const ids = new Set<string>()
  const keyOwners = new Map<string, { answerId: string; raw: string }>()
  const displayKeys = new Set<string>()
  const rawAliases = new Set<string>()
  let aliasCount = 0

  if (!Array.isArray(data.answers) || data.answers.length === 0) err('"answers" must be a non-empty array')
  else {
    data.answers.forEach((a, i) => {
      const where = `answers[${i}]`
      if (!isRecord(a)) {
        err(`${where} must be an object`)
        return
      }
      const label = isNonEmptyString(a.id) ? a.id : `#${i}`
      for (const k of Object.keys(a)) {
        if (!KNOWN_ANSWER_FIELDS.has(k)) err(`${where} (${label}) has unknown field "${k}"`)
      }
      if (!isNonEmptyString(a.id) || !KEBAB.test(a.id)) err(`${where}.id must be a non-empty kebab-case string`)
      else if (ids.has(a.id)) err(`duplicate answer id "${a.id}"`)
      else ids.add(a.id)
      if (!isNonEmptyString(a.displayName)) err(`${where} (${label}).displayName must be a non-empty string`)
      if (!isTier(a.tier)) err(`${where} (${label}).tier must be one of: ${TIERS.join(', ')}`)
      else {
        byTier[a.tier]++
        if (a.points !== TIER_POINTS[a.tier]) {
          err(
            `${where} (${label}).points must be ${TIER_POINTS[a.tier]} for tier "${a.tier}" (got ${JSON.stringify(a.points)})`,
          )
        }
      }
      if (a.note !== undefined && typeof a.note !== 'string') err(`${where} (${label}).note must be a string`)
      if (!Array.isArray(a.aliases)) {
        err(`${where} (${label}).aliases must be an array (use [] for none)`)
        return
      }

      const seenHere = new Set<string>()
      const addKey = (raw: string, kind: 'displayName' | 'alias') => {
        const key = normalizeAnswer(raw, normOpts)
        if (!key) {
          err(`${where} (${label}) ${kind} ${JSON.stringify(raw)} normalizes to an empty string`)
          return
        }
        if (kind === 'displayName') displayKeys.add(key)
        else rawAliases.add(raw)
        if (seenHere.has(key)) {
          warn(
            `${where} (${label}) ${kind} ${JSON.stringify(raw)} is redundant: it normalizes to the same key as another alias or the display name`,
          )
          return
        }
        seenHere.add(key)
        const owner = keyOwners.get(key)
        if (owner && owner.answerId !== label) {
          err(
            `alias collision: ${JSON.stringify(raw)} (${label}) and ${JSON.stringify(owner.raw)} (${owner.answerId}) both normalize to "${key}". If the term is genuinely ambiguous, remove it from both answers and list it under "ambiguousAliases"`,
          )
        } else {
          keyOwners.set(key, { answerId: label, raw })
        }
      }
      if (isNonEmptyString(a.displayName)) {
        addKey(a.displayName, 'displayName')
        if (!stripLeadingArticles && /^(the|a|an)\s/i.test(a.displayName.trim())) {
          warn(
            `${where} (${label}).displayName starts with an article but normalization.stripLeadingArticles is not enabled`,
          )
        }
      }
      a.aliases.forEach((al, j) => {
        if (!isNonEmptyString(al)) {
          err(`${where} (${label}).aliases[${j}] must be a non-empty string`)
          return
        }
        aliasCount++
        addKey(al, 'alias')
      })
    })

    if (data.expectedAnswerCount !== undefined) {
      if (
        typeof data.expectedAnswerCount !== 'number' ||
        !Number.isInteger(data.expectedAnswerCount) ||
        data.expectedAnswerCount < 1
      ) {
        err('"expectedAnswerCount" must be a positive integer')
      } else if (data.expectedAnswerCount !== data.answers.length) {
        err(`expectedAnswerCount is ${data.expectedAnswerCount} but there are ${data.answers.length} answers`)
      }
    } else {
      warn('no expectedAnswerCount: the validator cannot check that the bank is complete')
    }
    if (data.answers.length >= 15) for (const t of TIERS) if (byTier[t] === 0) warn(`no answers in tier "${t}"`)
  }

  let ambiguousCount = 0
  const seenAmb = new Set<string>()
  if (data.ambiguousAliases !== undefined) {
    if (!Array.isArray(data.ambiguousAliases)) err('"ambiguousAliases" must be an array')
    else {
      data.ambiguousAliases.forEach((x, i) => {
        const where = `ambiguousAliases[${i}]`
        if (!isRecord(x)) {
          err(`${where} must be an object`)
          return
        }
        for (const k of Object.keys(x)) {
          if (!['alias', 'answerIds', 'hint'].includes(k)) err(`${where} has unknown field "${k}"`)
        }
        if (!isNonEmptyString(x.alias)) {
          err(`${where}.alias must be a non-empty string`)
          return
        }
        ambiguousCount++
        const key = normalizeAnswer(x.alias, normOpts)
        if (!key) err(`${where}.alias normalizes to an empty string`)
        if (seenAmb.has(key)) err(`${where}.alias ${JSON.stringify(x.alias)} is listed twice`)
        seenAmb.add(key)
        const owner = keyOwners.get(key)
        if (owner) {
          err(
            `${where}.alias ${JSON.stringify(x.alias)} is also an alias or display name of answer "${owner.answerId}". An ambiguous term must not be attached to any single answer`,
          )
        }
        if (!Array.isArray(x.answerIds) || x.answerIds.length < 2) {
          err(`${where}.answerIds must list at least two answer ids`)
        } else {
          if (new Set(x.answerIds).size !== x.answerIds.length) err(`${where}.answerIds contains duplicates`)
          for (const id of x.answerIds) {
            if (typeof id !== 'string' || !ids.has(id)) {
              err(`${where}.answerIds references unknown answer id ${JSON.stringify(id)}`)
            }
          }
        }
        if (x.hint !== undefined && !isNonEmptyString(x.hint)) err(`${where}.hint must be a non-empty string when present`)
      })
    }
  }

  for (const field of ['typoAliases', 'typoExclusions'] as const) {
    const entries = data[field]
    if (entries === undefined) continue
    if (!Array.isArray(entries)) {
      err(`"${field}" must be an array`)
      continue
    }
    const seen = new Set<string>()
    entries.forEach((raw, i) => {
      const where = `${field}[${i}]`
      if (!isNonEmptyString(raw)) {
        err(`${where} must be a non-empty string`)
        return
      }
      const key = normalizeAnswer(raw, normOpts)
      if (!key) err(`${where} normalizes to an empty string`)
      else if (seen.has(key)) err(`${where} ${JSON.stringify(raw)} is listed twice after normalization`)
      else if (field === 'typoAliases') {
        if (displayKeys.has(key)) err(`${where} must not match a display name`)
        else if (!rawAliases.has(raw)) err(`${where} ${JSON.stringify(raw)} must be an existing alias`)
      } else if (keyOwners.has(key) || seenAmb.has(key)) {
        err(`${where} ${JSON.stringify(raw)} conflicts with a display name, alias or ambiguous term`)
      }
      seen.add(key)
    })
  }

  const summary: ValidationSummary | null = Array.isArray(data.answers)
    ? { answers: data.answers.length, aliases: aliasCount, ambiguous: ambiguousCount, byTier }
    : null
  return { file: fileName, errors, warnings, summary }
}

/** Validate a set of files together (adds cross-file checks such as duplicate question ids). */
export function validateQuestionSet(files: Array<{ fileName: string; data: unknown }>): {
  reports: ValidationReport[]
  crossErrors: string[]
} {
  const reports = files.map((f) => validateQuestionFile(f.data, f.fileName))
  const crossErrors: string[] = []
  const seen = new Map<string, string>()
  for (const f of files) {
    if (isRecord(f.data) && typeof f.data.id === 'string') {
      const prev = seen.get(f.data.id)
      if (prev) crossErrors.push(`question id "${f.data.id}" is used by both ${prev} and ${f.fileName}`)
      else seen.set(f.data.id, f.fileName)
    }
  }
  return { reports, crossErrors }
}

export function isValidQuestionFile(data: unknown): data is QuestionFile {
  return validateQuestionFile(data).errors.length === 0
}
