// Write the public Offbeat Community archives from a clean, committed checkout.
//
//   npm run package:community -- --out <dir> [--label <name>] [--deny <private-list>]
//
// <dir>/offbeat-community-source-<label>.tar.gz   tracked files at HEAD, minus export-ignore paths, no history
// <dir>/offbeat-community-site-<label>.zip        the static site built with --base=./ and its notices
// <dir>/offbeat-community-teacher-kit-<label>.zip the offline teacher kit and its notices
// <dir>/SHA256SUMS.txt
// Every archive is unpacked into a staging folder and audited before this script succeeds. A zip
// is read back first (scripts/zip-lib.ts): its entries are named from the top, and unpacked it
// gives the files of the folder it was made from, byte for byte. A zip that fails is deleted
// again. A run that fails writes no SHA256SUMS.txt.
//
// No line that this script prints holds a marker of the private list. The folder is named as it
// was typed after --out, and a part of a path that holds a marker reads ***. What git, the
// archiver and the two builds write is printed by this script, in the same way. A list that
// cannot be read stops the script, which names it as it was typed after --deny.
import { execFileSync, spawnSync, type ExecFileSyncOptionsWithStringEncoding } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { asTyped, audit, masker, readDeny, reportLines } from './audit-release'
import { tarBin, writeChecked } from './zip-lib'

const args = process.argv.slice(2)
const flag = (name: string) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined }
const outArg = flag('--out')
if (!outArg) {
  console.error('Usage: npm run package:community -- --out <dir> [--label <name>] [--deny <private-list>]')
  process.exit(2)
}

// Every line of this script goes through the mask of the private list, as the folder does in the
// audit's report. That holds for the line of a failure too, which can name a path of this machine.
// A part is what stands between two slashes, so the words beside a marker read *** with it.
let mask = (line: string) => line
const say = (line: string) => console.log(asTyped(line, mask))
const complain = (line: string) => console.error(asTyped(line, mask))
// git and the archiver write nothing to the console themselves. What one of them says when it
// fails is in the message of its error, which is printed through the mask like any other line.
const quiet: ExecFileSyncOptionsWithStringEncoding = { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }

/**
 * Run a build of this project. What it writes is printed when it has ended, line by line through
 * the mask: a build that fails names paths of this machine.
 */
function build(command: string) {
  const { status, stdout, stderr } = spawnSync(command, { shell: true, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  if (stdout?.trim()) for (const line of stdout.trimEnd().split(/\r?\n/)) say(line)
  if (stderr?.trim()) for (const line of stderr.trimEnd().split(/\r?\n/)) complain(line)
  if (status !== 0) throw new Error(`Command failed: ${command}`)
}

/**
 * Read the private list. Without it there is no mask, and the file system names a file that it
 * cannot read by its whole path. So this names the list as it was typed after --deny.
 */
function privateList(typed: string | undefined): string[] {
  if (!typed) return []
  try {
    return readDeny(typed)
  } catch {
    throw new Error(`${typed} cannot be read as the private list`)
  }
}

function main(outArg: string) {
  const out = resolve(outArg)
  const deny = privateList(flag('--deny'))
  mask = masker(deny)
  // The folder is masked alone and then put into a line. Masked with the line, the words after a
  // folder whose last part holds a marker would read *** with that part.
  const named = asTyped(outArg, mask)
  const git = (...a: string[]) => execFileSync('git', a, quiet).trim()

  if (existsSync(out) && readdirSync(out).length) throw new Error(`${named} must be empty or new`)
  if (git('status', '--porcelain')) throw new Error('Commit every change first: the source archive must equal a commit')
  const commit = git('rev-parse', '--short', 'HEAD')
  const version = JSON.parse(readFileSync('package.json', 'utf8')).version as string
  const label = flag('--label') ?? `${version}-${commit}`
  mkdirSync(out, { recursive: true })
  const stage = mkdtempSync(join(tmpdir(), 'offbeat-release-'))

  /** Audit an unpacked archive. A finding stops the script. */
  function checked(dir: string, what: string) {
    const findings = audit(dir, deny)
    if (findings.length) {
      // The lines of the audit's own report: a path that holds a private marker shows *** in its place.
      for (const line of reportLines(findings, deny)) complain(`${what}: ${line}`)
      throw new Error(`${what} failed the release audit`)
    }
    say(`${what}: audit clean${deny.length ? ` (${deny.length} private markers)` : ''}`)
  }

  /**
   * Write a zip from a folder, read it back, and audit the copy that was unpacked from it. A zip
   * that fails one of these is deleted again: it does not stay in the folder of the release.
   */
  function zipped(dir: string, what: string) {
    const unpacked = join(stage, what + '.unpacked')
    writeChecked(dir, join(out, what), unpacked, (entries) => {
      say(`${what}: read back, ${entries.length} entries named from the top, the same files as its folder`)
      checked(unpacked, what)
    })
  }

  try {
    const names = {
      source: `offbeat-community-source-${label}.tar.gz`,
      site: `offbeat-community-site-${label}.zip`,
      kit: `offbeat-community-teacher-kit-${label}.zip`,
    }
    // Source: git archive honours export-ignore in .gitattributes and carries no history.
    git('archive', '--format=tar.gz', '--prefix=offbeat-community/', '-o', join(out, names.source), 'HEAD')
    mkdirSync(join(stage, 'source'))
    execFileSync(tarBin, ['-xzf', join(out, names.source), '-C', join(stage, 'source')], quiet)
    checked(join(stage, 'source'), names.source)

    build('npm run build -- --base=./')
    if (!existsSync('dist/THIRD_PARTY_NOTICES.txt')) throw new Error('The site build lost its notices')
    if (!existsSync('dist/LICENSE.txt')) throw new Error('The site build lost its license')
    cpSync('dist', join(stage, 'site'), { recursive: true })
    zipped(join(stage, 'site'), names.site)

    build('npm run build:teacher')
    cpSync('teacher-kit', join(stage, 'kit'), { recursive: true })
    cpSync('public/THIRD_PARTY_NOTICES.txt', join(stage, 'kit', 'THIRD_PARTY_NOTICES.txt'))
    cpSync('LICENSE', join(stage, 'kit', 'LICENSE.txt'))
    zipped(join(stage, 'kit'), names.kit)

    // The checksums come last: they are written only when every archive passed.
    const sums = Object.values(names).map(name =>
      createHash('sha256').update(readFileSync(join(out, name))).digest('hex') + '  ' + name)
    writeFileSync(join(out, 'SHA256SUMS.txt'), sums.join('\n') + '\n')
    say(`Offbeat Community ${label} (commit ${commit}) written to ${named}`)
  } finally {
    rmSync(stage, { recursive: true, force: true })
  }
}

try {
  main(outArg)
} catch (error) {
  // The message alone, without the stack, whose lines name the folders of this machine.
  complain(error instanceof Error ? error.message : String(error))
  process.exitCode = 1
}
