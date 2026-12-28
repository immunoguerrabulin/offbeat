// Scan an unpacked release for anything that must not be published.
//
//   npm run audit:release -- <dir> [<dir> ...] [--deny <file>]
//
// Built-in checks: files and folders that only belong in a private checkout, local user
// and temp-folder paths, and e-mail addresses. --deny adds one literal string per line
// (blank lines and lines starting with # are ignored). Keep that list outside the
// project: it names exactly what must stay private.
//
// A denied marker is looked for in every line, whatever its case. A marker of four characters
// or more is also found in the name of a file or folder, behind HTML character references,
// JavaScript or JSON string escapes and percent-escapes, across a line break or other white
// space, and with typographic quotation marks for straight ones or the other way round.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const PRIVATE_PATHS: Array<[RegExp, string]> = [
  [/(^|\/)\.git(\/|$)/, 'git metadata or history'],
  [/(^|\/)docs\/HANDOFF\.md$/, 'the private development handoff'],
  [/(^|\/)docs\/design(\/|$)/, 'the design-process archive'],
  [/(^|\/)e2e\/(review|screenshots)(\/|$)/, 'scratch test output'],
  [/(^|\/)(test-results|playwright-report|node_modules)(\/|$)/, 'build or test output'],
  [/(^|\/)\.env(\.|$)/, 'an environment file'],
  [/\.pdf$/i, 'a PDF (curriculum sources are never published)'],
]

const PATTERNS: Array<[RegExp, string]> = [
  [/\b[A-Za-z]:[\\/]{1,2}Users[\\/]{1,2}[^\\/\s'"`<>]+/, 'a Windows user path'],
  [/\/(?:mnt\/)?c\/Users\/[^/\s'"`<>]+/i, 'a user path'],
  [/(?<![\w.])\/(?:home|Users)\/[A-Za-z][\w.-]*\//, 'a user home path'],
  [/AppData[\\/]+Local[\\/]+Temp/i, 'a temp-folder path'],
  [/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/, 'an e-mail address'],
]
// Addresses that are part of tooling metadata rather than a person's contact details.
const ALLOWED_EMAILS = new Set(['git@github.com'])

const BINARY = /\.(png|jpe?g|gif|ico|webp|woff2?|ttf|gz|tgz|zip|pdf)$/i

function walk(dir: string, root = dir, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    out.push(relative(root, path).replaceAll('\\', '/') + (statSync(path).isDirectory() ? '/' : ''))
    if (statSync(path).isDirectory()) walk(path, root, out)
  }
  return out
}

const MARKER = 'a denied private marker'

/** How a marker was found in a file when no line of the file holds it as it is written. */
export type How = 'in the name' | 'across lines or spaces' | 'with other quotation marks' | 'in an escaped form'

export interface Finding { file: string; line?: number; why: string; text?: string; how?: How }

/** A text as a marker is compared with it: in lower case, with every run of white space as one space. */
const spaced = (text: string) => text.toLowerCase().replace(/\s+/g, ' ')
/** The same, with straight apostrophes and quotation marks for typographic ones. */
const normal = (text: string) => spaced(text.replace(/[\u2018\u2019\u201A\u201B\u02BC]/g, "'").replace(/[\u201C\u201D\u201E\u201F]/g, '"'))

const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00A0' }
const SIMPLE: Record<string, string> = { n: '\n', r: '\r', t: '\t' }
/** The character with this number. A number that names no character leaves the escape as it is. */
const point = (code: number, escape: string) => (code > 0x10FFFF ? escape : String.fromCodePoint(code))

/** HTML character references: the six a page is usually escaped with, and the numeric ones. */
const fromHtml = (text: string) => text.replace(/&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|(amp|lt|gt|quot|apos|nbsp));/gi,
  (all: string, decimal?: string, hex?: string, name?: string) => (name ? NAMED[name.toLowerCase()]! : point(decimal ? Number(decimal) : parseInt(hex!, 16), all)))

/** The escapes of a JavaScript or JSON string. */
const fromScript = (text: string) => text.replace(/\\(?:u\{([0-9a-fA-F]{1,6})\}|u([0-9a-fA-F]{4})|x([0-9a-fA-F]{2})|(["'\\/nrt]))/g,
  (all: string, wide?: string, four?: string, two?: string, one?: string) => (one ? SIMPLE[one] ?? one : point(parseInt(wide ?? four ?? two!, 16), all)))

/** Percent-escapes, read as UTF-8. A sequence that is not UTF-8 stays as it is. */
const fromPercent = (text: string) => text.replace(/(?:%[0-9a-fA-F]{2})+/g, (run) => {
  try { return decodeURIComponent(run) } catch { /* Some of it is not UTF-8: take it one character at a time. */ }
  let out = ''
  for (let i = 0; i < run.length;) {
    const lead = parseInt(run.slice(i + 1, i + 3), 16)
    const size = 3 * (lead < 0x80 ? 1 : lead < 0xC0 ? 0 : lead < 0xE0 ? 2 : lead < 0xF0 ? 3 : 4)
    let piece = ''
    if (size) try { piece = decodeURIComponent(run.slice(i, i + size)) } catch { /* keep this escape */ }
    out += piece || run.slice(i, i + 3)
    i += piece ? size : 3
  }
  return out
})

/**
 * The texts that `text` stands for once its escapes are read: each kind alone, and all of them
 * together and again, as for a page that is kept in a string of a script. Only texts that differ.
 */
function unescaped(text: string): string[] {
  const html = fromHtml(text)
  let all = fromPercent(fromScript(html))
  for (let round = 1; round < 4; round++) {
    const next = fromPercent(fromScript(fromHtml(all)))
    if (next === all) break
    all = next
  }
  const forms: string[] = []
  for (const form of [html, fromScript(text), fromPercent(text), all]) if (form !== text && !forms.includes(form)) forms.push(form)
  return forms
}

/**
 * Which of many keys a text holds, with the text read once. Looking for each key in turn takes
 * too long with a long list and a line of half a megabyte. A table says for any four characters
 * in a row whether a key can start with them. Where one can, the text is followed through a tree
 * of the keys, a character at a time, so keys that start alike cost no more than one key.
 */
function finder(keys: Array<[at: number, key: string]>): (text: string) => number[] {
  const table = new Uint8Array(65536)
  const slot = (a: number, b: number, c: number, d: number) => (((a * 31 + b) * 31 + c) * 31 + d) & 0xFFFF
  // The tree: a place in it and a character lead to the next place. Place 0 is where every key starts.
  const next = new Map<number, number>()
  const ends = new Map<number, number[]>()
  const short = keys.filter(([, key]) => key.length < 4)
  for (const [at, key] of keys) {
    if (key.length < 4) continue
    table[slot(key.charCodeAt(0), key.charCodeAt(1), key.charCodeAt(2), key.charCodeAt(3))] = 1
    let place = 0
    for (let i = 0; i < key.length; i++) {
      const step = place * 65536 + key.charCodeAt(i)
      let to = next.get(step)
      if (to === undefined) next.set(step, to = next.size + 1)
      place = to
    }
    ends.set(place, [...(ends.get(place) ?? []), at])
  }
  return (text) => {
    const found: number[] = []
    let a = text.charCodeAt(0), b = text.charCodeAt(1), c = text.charCodeAt(2)
    for (let i = 0; i < text.length - 3; i++) {
      const d = text.charCodeAt(i + 3)
      if (table[slot(a, b, c, d)]) {
        let place: number | undefined = 0
        for (let j = i; j < text.length; j++) {
          place = next.get(place * 65536 + text.charCodeAt(j))
          if (place === undefined) break
          const here = ends.get(place)
          if (here) found.push(...here)
        }
      }
      a = b
      b = c
      c = d
    }
    for (const [at, key] of short) if (text.includes(key)) found.push(at)
    return found.length > 1 ? [...new Set(found)].sort((x, y) => x - y) : found
  }
}

/** The denied markers, ready to be looked for in many lines, texts and names. */
function prepare(deny: string[]) {
  const onLine = finder(deny.map((word, at): [number, string] => [at, word.toLowerCase()]))
  // A short marker would be found by chance once escapes are read and white space is folded.
  const long = deny.map((word, at): [number, string] => [at, normal(word)]).filter(([at, key]) => [...deny[at]!].length >= 4 && key.trim())
  const inText = finder(long)
  /** The markers of four characters or more that a name holds, read in every way. */
  const inName = (name: string) => new Set([name, ...unescaped(name)].flatMap(form => inText(normal(form))))
  return {
    /** The markers a line holds as it is written, whatever its case: their places in the list. */
    onLine: (line: string) => onLine(line.toLowerCase()),
    inName,
    /** The markers of four characters or more that a text holds in another way than as written, each with the way. */
    otherwise(text: string, known: Set<number>): Map<number, How> {
      const ways = new Map<number, How>()
      let loose: string | undefined
      for (const at of inText(normal(text))) {
        if (known.has(at)) continue
        loose ??= spaced(text)
        ways.set(at, loose.includes(spaced(deny[at]!)) ? 'across lines or spaces' : 'with other quotation marks')
      }
      for (const form of unescaped(text)) {
        for (const at of inText(normal(form))) if (!known.has(at) && !ways.has(at)) ways.set(at, 'in an escaped form')
      }
      return ways
    },
    /** True when a text that the report is about to print holds a marker in any way. */
    holds: (text: string) => onLine(text.toLowerCase()).length > 0 || inName(text).size > 0,
  }
}

export function audit(dir: string, deny: string[] = []): Finding[] {
  const root = resolve(dir)
  const findings: Finding[] = []
  const marks = deny.length ? prepare(deny) : null
  for (const entry of walk(root)) {
    const file = entry.replace(/\/$/, '')
    for (const [pattern, why] of PRIVATE_PATHS) if (pattern.test(file)) findings.push({ file, why })
    const named = marks ? marks.inName(file) : new Set<number>()
    // One more finding for each marker that no line of the file holds as it is written.
    const more = (ways: Map<number, How>) => {
      for (const at of [...new Set([...named, ...ways.keys()])].sort((x, y) => x - y)) {
        findings.push({ file, why: MARKER, text: deny[at]!, how: named.has(at) ? 'in the name' : ways.get(at)! })
      }
    }
    const bytes = entry.endsWith('/') || BINARY.test(file) ? null : readFileSync(join(root, file))
    if (!bytes || bytes.subarray(0, 8192).includes(0)) {
      more(new Map())
      continue
    }
    const content = bytes.toString('utf8')
    const plain = new Set<number>()
    content.split(/\r?\n/).forEach((text, i) => {
      for (const [pattern, why] of PATTERNS) {
        const match = text.match(pattern)
        if (match && !(why === 'an e-mail address' && ALLOWED_EMAILS.has(match[0]))) {
          findings.push({ file, line: i + 1, why, text: match[0] })
        }
      }
      if (marks) for (const at of marks.onLine(text)) {
        findings.push({ file, line: i + 1, why: MARKER, text: deny[at]! })
        plain.add(at)
      }
    })
    if (marks) {
      for (const at of plain) named.delete(at)
      more(marks.otherwise(content, plain))
    }
  }
  return findings
}

/**
 * What the report prints in place of a path or a found text: `***` stands for each part between
 * slashes that holds a denied marker, so the report can be shared.
 */
export function masker(deny: string[]): (text: string) => string {
  if (!deny.length) return text => text
  const marks = prepare(deny)
  return (text) => {
    if (!marks.holds(text)) return text
    const shown = text.split('/').map(part => (marks.holds(part) ? '***' : part)).join('/')
    return marks.holds(shown) ? '***' : shown
  }
}

/**
 * The findings as a report lists them, one line each: the path, the line number, what was found
 * and, for a marker, the way it was found. No line holds a marker: a part of a path that holds
 * one reads `***`. With `echo`, the text that a built-in check found follows in brackets, masked
 * in the same way. This report and the packaging script's both print these lines.
 */
export function reportLines(findings: Finding[], deny: string[], echo = false): string[] {
  const mask = masker(deny)
  return findings.map(f => `${mask(f.file)}${f.line ? ':' + f.line : ''}: ${f.why}${f.how ? ', ' + f.how : ''}${echo && f.text && f.why !== MARKER ? ` (${mask(f.text)})` : ''}`)
}

/**
 * A folder as a report names it: as it was typed while no part of it holds a marker. Otherwise
 * each part that holds one reads `***`, and the path is then written with forward slashes.
 * `mask` is what `masker` gives for the list. This report names the folder it was given in this
 * way, and the packaging script the folder it writes to. That script also passes every line it
 * prints through here. A part is what stands between two slashes, so in a line the words beside
 * a marker read `***` with it: a folder is named alone before it is put into a line.
 */
export function asTyped(text: string, mask: (text: string) => string): string {
  return mask(text) === text ? text : mask(text.replaceAll('\\', '/'))
}

export function readDeny(file: string): string[] {
  return readFileSync(file, 'utf8').split(/\r?\n/).map(s => s.trim()).filter(s => s && !s.startsWith('#'))
}

/**
 * The command line. Prints the report and returns the exit code: 0 clean, 1 findings, 2 wrong use.
 * Each line starts with the folder it is about, as it was typed. A part of that path that holds a
 * marker reads `***` like any other, and the path is then written with forward slashes.
 */
export function main(args: string[], print: (line: string) => void = console.log, complain: (line: string) => void = console.error): number {
  const at = args.indexOf('--deny')
  const deny = at >= 0 && args[at + 1] ? readDeny(args[at + 1]!) : []
  const dirs = args.filter((a, i) => !a.startsWith('--') && (at < 0 || i !== at + 1))
  if (!dirs.length || dirs.some(d => !existsSync(d))) {
    complain('Usage: npm run audit:release -- <unpacked-release-dir> [...] [--deny <private-list>]')
    return 2
  }
  const mask = masker(deny)
  let total = 0
  for (const dir of dirs) {
    const findings = audit(dir, deny)
    total += findings.length
    // Never echo a denied marker itself, not in a path either: the report may be shared. So the
    // folder is named as it was typed only while no part of it holds a marker.
    const named = asTyped(dir, mask)
    for (const line of reportLines(findings, deny, true)) print(`${named}: ${line}`)
    print(`${named}: ${findings.length ? findings.length + ' finding(s)' : 'clean'}${deny.length ? ` (with ${deny.length} private markers)` : ''}`)
  }
  return total ? 1 : 0
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(main(process.argv.slice(2)))
