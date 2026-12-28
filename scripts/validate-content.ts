// Usage: npm run validate:content [-- --summary] [path ...]
// Validates every question file (default: src/content/questions). Exit code 1 on any error.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { validateQuestionSet } from '../src/content/validate'
import { TIERS } from '../src/engine/types'

const argv = process.argv.slice(2)
const showSummary = argv.includes('--summary')
const targets = argv.filter((a) => !a.startsWith('--')).map((p) => resolve(process.cwd(), p))
if (targets.length === 0) targets.push(resolve(process.cwd(), 'src', 'content', 'questions'))

const files: string[] = []
for (const t of targets) {
  if (statSync(t).isDirectory()) {
    for (const f of readdirSync(t).sort()) if (f.toLowerCase().endsWith('.json')) files.push(join(t, f))
  } else {
    files.push(t)
  }
}
if (files.length === 0) {
  console.error('No question files found.')
  process.exit(1)
}

type Loaded = { fileName: string; data: unknown; parseError?: string }
const loaded: Loaded[] = files.map((fileName) => {
  try {
    return { fileName, data: JSON.parse(readFileSync(fileName, 'utf8').replace(/^﻿/, '')) as unknown }
  } catch (e) {
    return { fileName, data: undefined, parseError: (e as Error).message }
  }
})

let failed = false
for (const f of loaded) {
  if (f.parseError) {
    console.log(`FAIL ${f.fileName}: invalid JSON: ${f.parseError}`)
    failed = true
  }
}
const { reports, crossErrors } = validateQuestionSet(loaded.filter((f) => !f.parseError))
for (const r of reports) {
  const ok = r.errors.length === 0
  const counts = r.summary
    ? ` (${r.summary.answers} answers, ${r.summary.aliases} aliases, ${r.summary.ambiguous} ambiguous terms)`
    : ''
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${r.file}${counts}`)
  for (const e of r.errors) console.log(`      error:   ${e}`)
  for (const w of r.warnings) console.log(`      warning: ${w}`)
  if (showSummary && r.summary) {
    const s = r.summary
    console.log(`      tiers:   ${TIERS.map((t) => `${t}=${s.byTier[t]}`).join('  ')}`)
  }
  if (!ok) failed = true
}
for (const e of crossErrors) {
  console.log(`FAIL ${e}`)
  failed = true
}
console.log(
  failed
    ? '\nContent validation FAILED.'
    : `\nContent validation passed (${reports.length} question file${reports.length === 1 ? '' : 's'}).`,
)
process.exit(failed ? 1 : 0)
