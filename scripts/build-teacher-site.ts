// Publish the reusable kit from the public example only. Saved lessons and existing
// teacher-kit/ output are never inputs to this build.
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { audit, reportLines } from './audit-release'
import { buildKit, read } from './kit-lib'
import { writeChecked } from './zip-lib'

const output = 'dist/teacher-kit'
const zipName = 'offbeat-teacher-kit.zip'
const webFiles = ['index.html', 'sample.html', 'guide.html', 'LICENSE.txt', 'THIRD_PARTY_NOTICES.txt', zipName]

function checkDestination() {
  if (!existsSync('dist') || !lstatSync('dist').isDirectory() || !existsSync('dist/index.html')) {
    throw new Error('Build the practice site before building its Teacher Kit.')
  }
  if (!existsSync(output)) return
  if (!lstatSync(output).isDirectory()) throw new Error(output + ' must be a generated directory.')
  for (const name of readdirSync(output)) {
    if (!webFiles.includes(name) || !lstatSync(join(output, name)).isFile()) {
      throw new Error('Refusing to replace unexpected content in ' + output + ': ' + name)
    }
  }
}

function checked(dir: string) {
  const findings = audit(dir)
  if (findings.length) throw new Error('Teacher Kit release audit failed:\n' + reportLines(findings, []).join('\n'))
}

async function main() {
  checkDestination()
  const example = read('classroom/example.txt').trimEnd()
  const kit = await buildKit(example)
  const license = read('LICENSE')
  const notices = read('public/THIRD_PARTY_NOTICES.txt')
  const offlineFiles: Record<string, string> = {
    'Offbeat Teacher Kit.html': kit.editor,
    'Sample game.html': kit.sample,
    'Teacher Guide.html': kit.guide,
    'example.txt': example + '\n',
    'LICENSE.txt': license,
    'THIRD_PARTY_NOTICES.txt': notices,
  }
  const pages: Record<string, string> = {
    'index.html': kit.editor,
    'sample.html': kit.sample,
    'guide.html': kit.guide,
    'LICENSE.txt': license,
    'THIRD_PARTY_NOTICES.txt': notices,
  }

  // Keep staging inside the checkout and separate from both existing kit exports
  // and the site artifact. Nothing is published until both audits have passed.
  const scratch = 'node_modules/.tmp'
  mkdirSync(scratch, { recursive: true })
  const stage = mkdtempSync(join(scratch, 'teacher-site-'))
  try {
    const archive = join(stage, 'archive')
    const published = join(stage, 'published')
    const unpacked = join(stage, 'unpacked')
    mkdirSync(archive)
    mkdirSync(published)
    for (const [name, text] of Object.entries(offlineFiles)) writeFileSync(join(archive, name), text)
    for (const [name, text] of Object.entries(pages)) writeFileSync(join(published, name), text)
    writeChecked(archive, join(published, zipName), unpacked, () => checked(unpacked))
    checked(published)
    checkDestination()
    rmSync(output, { recursive: true, force: true })
    renameSync(published, output)
    console.log('Reusable Teacher Kit, sample game, guide and audited offline ZIP published to ' + output + '/')
  } finally {
    rmSync(stage, { recursive: true, force: true })
  }
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = 1
})
