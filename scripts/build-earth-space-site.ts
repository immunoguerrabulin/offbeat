// Publish only student games from the public Earth and Space Science question banks.
// Source PDFs, planning documents and teacher-pack output are never inputs or outputs here.
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { makeGame } from '../classroom/export'
import { audit, reportLines } from './audit-release'
import { readPack, studentIndex } from './build-lesson-pack'
import { buildGameShell, read } from './kit-lib'

const output = 'dist/earth-space'

async function main() {
  if (!existsSync('dist') || !lstatSync('dist').isDirectory() || !existsSync('dist/index.html')) {
    throw new Error('Build the practice site before building Earth and Space Science.')
  }
  const pack = readPack('classroom/question-banks/earth-space')
  const warnings = pack.lessons.flatMap(lesson => lesson.warnings)
  if (warnings.length) throw new Error(warnings.join('\n'))
  const shell = await buildGameShell()
  const pages = new Map<string, string>([
    ['index.html', studentIndex(pack)],
    ['LICENSE.txt', read('LICENSE')],
    ['THIRD_PARTY_NOTICES.txt', read('public/THIRD_PARTY_NOTICES.txt')],
  ])
  for (const lesson of pack.lessons) pages.set(lesson.slug + '.html', makeGame(shell, lesson.title, lesson.questions))
  if (pack.review) pages.set(pack.review.slug + '.html', makeGame(shell, pack.review.title, pack.review.questions))

  // Only replace this builder's known, flat output. Do not copy any input directory.
  function checkDestination() {
    if (!existsSync(output)) return
    if (!lstatSync(output).isDirectory()) throw new Error(output + ' must be a generated directory.')
    for (const name of readdirSync(output)) {
      if (!pages.has(name) || !lstatSync(join(output, name)).isFile()) {
        throw new Error('Refusing to replace unexpected content in ' + output + ': ' + name)
      }
    }
  }
  checkDestination()
  const scratch = 'node_modules/.tmp'
  mkdirSync(scratch, { recursive: true })
  const stage = mkdtempSync(join(scratch, 'earth-space-site-'))
  try {
    for (const [name, html] of pages) writeFileSync(join(stage, name), html)
    const findings = audit(stage)
    if (findings.length) throw new Error('Earth and Space Science release audit failed:\n' + reportLines(findings, []).join('\n'))
    checkDestination()
    rmSync(output, { recursive: true, force: true })
    renameSync(stage, output)
    const count = pack.lessons.reduce((total, lesson) => total + lesson.questions.length, 0)
    console.log('Published Earth and Space Science: ' + pack.lessons.length + ' units, ' + count + ' questions, and cumulative review.')
  } finally {
    rmSync(stage, { recursive: true, force: true })
  }
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = 1
})
