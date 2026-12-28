import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, describe, expect, it } from 'vitest'
import { asTyped, audit, main, masker, readDeny, reportLines, type Finding } from '../../scripts/audit-release'

// Every marker here is made up. A backslash is written as B, and an address or a user path is put
// together from pieces, so that this file holds nothing the auditor itself reports.
const B = '\\'
const MARKER = 'a denied private marker'
const ACADEMY = 'Quillfeather Academy'
const TEACHER = "Mx. O'Zorblat"
const SHOP = 'Glimmerwick & Sons'
const QUOTED = 'Thimble "Vex" Burrow'
const CLEF = String.fromCodePoint(0x1D11E)

const made: string[] = []
afterAll(() => {
  for (const dir of made) rmSync(dir, { recursive: true, force: true })
})

/** A new folder that holds these files. */
function folder(files: Record<string, string | Uint8Array>): string {
  let dir = mkdtempSync(join(tmpdir(), 'offbeat-audit-test-'))
  made.push(dir)
  // The report masks a part of the folder's own path that holds a marker. The random end of the
  // name must not hold the made-up marker of three characters by chance.
  while (/zq9/i.test(dir.slice(tmpdir().length))) made.push(dir = mkdtempSync(join(tmpdir(), 'offbeat-audit-test-')))
  for (const [name, content] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true })
    writeFileSync(join(dir, name), content)
  }
  return dir
}

/** The findings file by file, whatever order the folder is read in. */
const sorted = (findings: Finding[]) => [...findings].sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : 0))

/** What the auditor always did: each marker is looked for in each line, whatever its case. */
const lineByLine = (file: string, content: string, deny: string[]): Finding[] => content.split(/\r?\n/).flatMap((text, i) =>
  deny.filter(word => text.toLowerCase().includes(word.toLowerCase())).map(word => ({ file, line: i + 1, why: MARKER, text: word })))

/** Numbers from 0 up to 1 that are the same on every run. */
function dice(seed: number) {
  return () => {
    seed = (seed + 0x6D2B79F5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

describe('audit: a marker as it is written', () => {
  it('is reported once for each line that holds it, whatever its case, with the fields it always had', () => {
    const dir = folder({ 'a.txt': `First line.\nSeen at QUILLFEATHER academy.\nNothing.\n${SHOP}, ${ACADEMY} and quillfeather academy again.\r\nLast: ${SHOP.toLowerCase()}` })
    expect(audit(dir, [ACADEMY, SHOP])).toStrictEqual([
      { file: 'a.txt', line: 2, why: MARKER, text: ACADEMY },
      { file: 'a.txt', line: 4, why: MARKER, text: ACADEMY },
      { file: 'a.txt', line: 4, why: MARKER, text: SHOP },
      { file: 'a.txt', line: 5, why: MARKER, text: SHOP },
    ])
  })

  it('gives what looking for each marker in each line gives', () => {
    // Markers that start alike, repeat, hold one another, are very short, or change length in lower case.
    const deny = [ACADEMY, SHOP, TEACHER, 'quillfeather', 'Quill', 'ill', 'q', 'Zq9', 'Zq', 'Érable Zorblatín', 'ÉRABLE', 'İkiz Vexton', 'ΟΔΟΣ Quindle',
      'Straße 9', 'feather academy and', ACADEMY, 'academy  quill', 'a.b', '& Sons', 'ons', 'Glimmerwick & Sons and']
    const words = ['the', 'lesson', 'was', 'at', 'Sons', '&', 'and', 'academy', 'ACADEMY', 'Quillfeather', 'quillfeather', 'QUILLFEATHER', 'Glimmerwick', 'glimmerwick',
      'Mx.', "O'Zorblat", "o'zorblat", 'Zq9', 'zq', '9', 'érable', 'ÉRABLE', 'Zorblatín', 'ZORBLATÍN', 'İKİZ', 'İkiz', 'ikiz', 'vexton', 'VEXTON', 'ΟΔΟΣ', 'οδος', 'οδοσ',
      'quindle', 'STRASSE', 'straße', 'a.b', 'A.B', 'feather']
    const gaps = [' ', ' ', ' ', ' ', '  ', '\t', '']
    let found = 0
    for (const seed of [1, 2, 3]) {
      const next = dice(seed)
      const pick = (list: string[]) => list[Math.floor(next() * list.length)]!
      let content = ''
      for (let line = 0; line < 400; line++) {
        for (let word = Math.floor(next() * 12); word > 0; word--) content += pick(words) + pick(gaps)
        content += next() < 0.3 ? '\r\n' : '\n'
      }
      const findings = audit(folder({ 'f.txt': content }), deny)
      const expected = lineByLine('f.txt', content, deny)
      expect(findings.filter(f => f.line)).toStrictEqual(expected)
      // What is found in another way is no marker that a line of the file holds as written.
      const plain = new Set(expected.map(f => f.text))
      for (const f of findings.filter(f => !f.line)) expect([f.why, typeof f.how, plain.has(f.text!)]).toStrictEqual([MARKER, 'string', false])
      found += expected.length
    }
    expect(found).toBeGreaterThan(2000)
  })

  it('compares a marker of fewer than four characters only as it is written', () => {
    const dir = folder({ 'zq9.txt': 'Z&#113;9 and Z%719\nZ\n9 and Z  9\n', 'plain.txt': 'the code zq9 here\n' })
    expect(sorted(audit(dir, ['Zq9', 'Z 9']))).toStrictEqual([{ file: 'plain.txt', line: 1, why: MARKER, text: 'Zq9' }])
    // One character more, and every other way is looked at too.
    expect(audit(folder({ 'four.txt': 'Z&#113;9x\n' }), ['Zq9x'])).toStrictEqual([{ file: 'four.txt', why: MARKER, text: 'Zq9x', how: 'in an escaped form' }])
    // Such a marker is found where a text starts and where it ends.
    expect(audit(folder({ 'ends.txt': 'zq9x is the code\nand the code is ZQ9X' }), ['Zq9x'])).toStrictEqual([
      { file: 'ends.txt', line: 1, why: MARKER, text: 'Zq9x' }, { file: 'ends.txt', line: 2, why: MARKER, text: 'Zq9x' },
    ])
    for (const content of ['Z&#113;9x is the code', 'The code\nis Z&#113;9x']) {
      expect(audit(folder({ 'ends.txt': content }), ['Zq9x'])).toStrictEqual([{ file: 'ends.txt', why: MARKER, text: 'Zq9x', how: 'in an escaped form' }])
    }
    // The characters are counted in the marker as it is written.
    expect(audit(folder({ 'four.txt': 'Z\n9\n' }), ['Z  9'])).toStrictEqual([{ file: 'four.txt', why: MARKER, text: 'Z  9', how: 'across lines or spaces' }])
  })
})

describe('audit: a marker in another form', () => {
  it('is found in the name of a file or a folder', () => {
    const dir = folder({
      'notes/Quillfeather academy/plan.txt': 'Nothing here.\n',
      'notes/clean.txt': 'Nothing here.\n',
      'img/scan of GLIMMERWICK & sons.png': new Uint8Array([0x89, 0x50, 0x4E, 0x47, 0, 1, 2]),
    })
    expect(sorted(audit(dir, [ACADEMY, SHOP]))).toStrictEqual([
      { file: 'img/scan of GLIMMERWICK & sons.png', why: MARKER, text: SHOP, how: 'in the name' },
      { file: 'notes/Quillfeather academy', why: MARKER, text: ACADEMY, how: 'in the name' },
      { file: 'notes/Quillfeather academy/plan.txt', why: MARKER, text: ACADEMY, how: 'in the name' },
    ])
    // Only the path inside the audited folder counts.
    expect(audit(join(dir, 'notes/Quillfeather academy'), [ACADEMY])).toStrictEqual([])
  })

  it('is found in a name that is escaped or typeset', () => {
    const dir = folder({ 'a/Quillfeather%20Academy.md': 'x\n', 'b/Glimmerwick &amp; Sons.html': 'x\n', 'c/Mx. O\u2019Zorblat.txt': 'x\n', 'd/Quillfeather  Academy.txt': 'x\n' })
    expect(sorted(audit(dir, [ACADEMY, SHOP, TEACHER])).map(f => [f.file.slice(0, 1), f.line, f.text, f.how])).toStrictEqual([
      ['a', undefined, ACADEMY, 'in the name'], ['b', undefined, SHOP, 'in the name'], ['c', undefined, TEACHER, 'in the name'], ['d', undefined, ACADEMY, 'in the name'],
    ])
  })

  const escaped: Array<[form: string, content: string, marker: string]> = [
    ['the reference for an ampersand', 'Glimmerwick &amp; Sons', SHOP],
    ['the references for angle brackets', 'Vexton &lt;Quindle&gt; Marblat', 'Vexton <Quindle> Marblat'],
    ['the reference for a quotation mark', 'Thimble &quot;Vex&quot; Burrow', QUOTED],
    ['the reference for an apostrophe', 'Mx. O&apos;Zorblat', TEACHER],
    ['the reference for a space that does not break', 'Quillfeather&nbsp;Academy', ACADEMY],
    ['a decimal reference', 'Mx. O&#39;Zorblat', TEACHER],
    ['a hexadecimal reference', 'Glimmerwick &#x26; Sons', SHOP],
    ['a hexadecimal reference in capitals', 'Glimmerwick &#X26; Sons', SHOP],
    ['a backslash and a quotation mark', `{"t":"Thimble ${B}"Vex${B}" Burrow"}`, QUOTED],
    ['a backslash and an apostrophe', `const t = 'Mx. O${B}'Zorblat'`, TEACHER],
    ['two backslashes', `Burrow${B}${B}Kettle`, `Burrow${B}Kettle`],
    ['a backslash and a slash', `Lantern${B}/Pebble`, 'Lantern/Pebble'],
    ['a backslash with n, r and t', `Meadow${B}nTunnel${B}r${B}n${B}tFeather`, 'Meadow Tunnel Feather'],
    ['a backslash, u and four digits', `Glimmerwick ${B}u0026 Sons`, SHOP],
    ['a backslash, u and braces', `Glimmerwick ${B}u{26} Sons`, SHOP],
    ['a backslash, x and two digits', `Glimmerwick ${B}x26 Sons`, SHOP],
    ['two escapes for the halves of one character', `Clef ${B}uD834${B}uDD1E Compass`, `Clef ${CLEF} Compass`],
    ['one escape in braces for the same character', `Clef ${B}u{1D11E} Compass`, `Clef ${CLEF} Compass`],
    ['a percent-escape for a space', 'https://example.org/Quillfeather%20Academy', ACADEMY],
    ['percent-escapes for a space and an ampersand', 'q=Glimmerwick%20%26%20Sons', SHOP],
    ['percent-escapes for a letter of two bytes', 'Caf%C3%A9%20Thimble', 'Café Thimble'],
    ['percent-escapes in small letters', 'Caf%c3%a9%20Thimble', 'Café Thimble'],
    ['a percent-escape for a percent sign', '100%25%20Meadow', '100% Meadow'],
    ['a percent-escape that is not UTF-8, which stays', 'Pocket%20%FF%20Whistle', 'Pocket %FF Whistle'],
    ['a percent-escape that is cut short, which stays', 'Barrel%20%C3%20Ripple', 'Barrel %C3 Ripple'],
    ['an escape inside an escape', `<script>const page = "<p>Glimmerwick ${B}${B}u0026amp; Sons</p>"</script>`, SHOP],
    ['a percent-escape that is escaped itself', 'Quillfeather%2520Academy', ACADEMY],
  ]
  it.each(escaped)('is found behind %s', (_form, content, marker) => {
    const dir = folder({ 'page.html': 'One line.\n' + content + '\nLast line.\n' })
    expect(audit(dir, [marker])).toStrictEqual([{ file: 'page.html', why: MARKER, text: marker, how: 'in an escaped form' }])
  })

  it('leaves an escape that names no character as it is', () => {
    const dir = folder({ 'page.html': `Glimmerwick &#1114112; Sons, Glimmerwick &bogus; Sons, Glimmerwick ${B}u{110000} Sons and Glimmerwick %ZZ Sons\n` })
    expect(audit(dir, [SHOP, 'Glimmerwick &#1114112; Sons'])).toStrictEqual([{ file: 'page.html', line: 1, why: MARKER, text: 'Glimmerwick &#1114112; Sons' }])
  })

  const split: Array<[form: string, content: string, marker: string]> = [
    ['a line break', 'It was at Quillfeather\nAcademy that year.', ACADEMY],
    ['a line break of two characters', 'It was at Quillfeather\r\nAcademy that year.', ACADEMY],
    ['a line break and an indent', '<p>\n  Glimmerwick &\n      Sons\n</p>', SHOP],
    ['a tab', 'Quillfeather\tAcademy', ACADEMY],
    ['two spaces', 'Quillfeather  Academy', ACADEMY],
    ['a space that does not break', 'Quillfeather\u00A0Academy', ACADEMY],
    ['one space where the marker has two', 'Quillfeather Academy', 'Quillfeather  Academy'],
  ]
  it.each(split)('is found across %s', (_form, content, marker) => {
    const dir = folder({ 'page.md': 'One line.\n' + content + '\nLast line.\n' })
    expect(audit(dir, [marker])).toStrictEqual([{ file: 'page.md', why: MARKER, text: marker, how: 'across lines or spaces' }])
  })

  const typeset: Array<[form: string, content: string, marker: string]> = [
    ...['\u2018', '\u2019', '\u201A', '\u201B', '\u02BC'].map((mark): [string, string, string] => ['the apostrophe U+' + mark.charCodeAt(0).toString(16), `Ask Mx. O${mark}Zorblat.`, TEACHER]),
    ...['\u201C', '\u201D', '\u201E', '\u201F'].map((mark): [string, string, string] => ['the quotation mark U+' + mark.charCodeAt(0).toString(16), `Thimble ${mark}Vex${mark} Burrow`, QUOTED]),
    ['a straight apostrophe where the marker has a typographic one', "Ask Mx. O'Zorblat.", 'Mx. O\u2019Zorblat'],
    ['straight quotation marks where the marker has typographic ones', 'Thimble "Vex" Burrow', 'Thimble \u201CVex\u201D Burrow'],
    ['typographic marks and a line break at once', 'Thimble \u201CVex\u201D\nBurrow', QUOTED],
  ]
  it.each(typeset)('is found with %s', (_form, content, marker) => {
    const dir = folder({ 'page.md': 'One line.\n' + content + '\nLast line.\n' })
    expect(audit(dir, [marker])).toStrictEqual([{ file: 'page.md', why: MARKER, text: marker, how: 'with other quotation marks' }])
  })

  it('gives one finding for a file and a marker, and none where a line holds the marker as written', () => {
    const dir = folder({
      'a.html': 'Glimmerwick &amp; Sons\nGlimmerwick &#38; Sons\nGlimmerwick\n& Sons\n',
      'b.html': 'Glimmerwick &amp; Sons\nglimmerwick & sons\nGlimmerwick\n& Sons\n',
      'c/Glimmerwick & Sons.txt': 'Glimmerwick & Sons\n',
      'd.html': 'Glimmerwick &amp; Sons\nGlimmerwick &#38; Sons and Quillfeather\nAcademy\n',
    })
    expect(sorted(audit(dir, [SHOP, ACADEMY, SHOP]))).toStrictEqual([
      { file: 'a.html', why: MARKER, text: SHOP, how: 'across lines or spaces' },
      { file: 'a.html', why: MARKER, text: SHOP, how: 'across lines or spaces' },
      { file: 'b.html', line: 2, why: MARKER, text: SHOP },
      { file: 'b.html', line: 2, why: MARKER, text: SHOP },
      { file: 'c/Glimmerwick & Sons.txt', line: 1, why: MARKER, text: SHOP },
      { file: 'c/Glimmerwick & Sons.txt', line: 1, why: MARKER, text: SHOP },
      { file: 'd.html', why: MARKER, text: SHOP, how: 'in an escaped form' },
      { file: 'd.html', why: MARKER, text: ACADEMY, how: 'across lines or spaces' },
      { file: 'd.html', why: MARKER, text: SHOP, how: 'in an escaped form' },
    ])
  })

  it('keeps the built-in checks as they were, with a list of markers and without one', () => {
    const address = 'someone' + '@' + 'example.org'
    const home = 'C:' + B + 'Users' + B + 'zorblat'
    const dir = folder({
      'a.txt': `Write to ${address}.\nSaved in ${home}${B}notes and in /home` + `/zorblat/notes.\nSent by git` + `@github.com as usual.\n`,
      'docs/HANDOFF.md': 'x\n',
      '.env.local': 'x\n',
      'pic.png': 'Write to ' + address + '\n',
    })
    const expected = [
      { file: '.env.local', why: 'an environment file' },
      { file: 'a.txt', line: 1, why: 'an e-mail address', text: address },
      { file: 'a.txt', line: 2, why: 'a Windows user path', text: home },
      { file: 'a.txt', line: 2, why: 'a user home path', text: '/home' + '/zorblat/' },
      { file: 'docs/HANDOFF.md', why: 'the private development handoff' },
    ]
    expect(sorted(audit(dir))).toStrictEqual(expected)
    expect(sorted(audit(dir, [ACADEMY, 'Zq9']))).toStrictEqual(expected)
  })

  // The release audit is timed with 850 markers. Here the list is ten times as long, so that a
  // search that takes longer with every marker fails, whatever the machine.
  it('reads a long list of markers, a long line and many lines fast', () => {
    const next = dice(4)
    const pick = (list: string[]) => list[Math.floor(next() * list.length)]!
    const word = () => pick(['zor', 'quin', 'mar', 'bel', 'thu', 'vex', 'dral', 'fim', 'gos', 'hul']) + pick(['blat', 'dle', 'ton', 'rim', 'wick', 'gard', 'sen', 'moth'])
    const other = () => pick(['Ka', 'pe', 'ni', 'So', 'lu', 'wy', 'ja', 'cho']) + pick(['rra', 'xo', 'ffi', 'ppu', 'zze', 'cky'])
    const words = (count: number, make = word) => Array.from({ length: count }, make).join(' ')
    // Markers of 20 to 200 characters, each with a number of its own.
    const deny = Array.from({ length: 8500 }, (_, i) => (words(3 + (i % 21)) + ' no. ' + i).slice(-200))
    const cut = deny[3]!.indexOf(' ')
    const [first, second] = [deny[3]!.slice(0, cut), deny[3]!.slice(cut + 1)]
    const dir = folder({
      'bundle.js': words(70000, other) + ' ' + deny[8499],
      'notes.md': Array.from({ length: 40000 }, (_, i) => (i === 20000 ? words(3) + ' ' + first : i === 20001 ? second + ' ' + words(3) : words(6, other))).join('\n'),
    })
    const start = performance.now()
    const findings = audit(dir, deny)
    const took = performance.now() - start
    expect(sorted(findings)).toStrictEqual([
      { file: 'bundle.js', line: 1, why: MARKER, text: deny[8499] },
      { file: 'notes.md', why: MARKER, text: deny[3], how: 'across lines or spaces' },
    ])
    expect(took).toBeLessThan(5000)
  }, 60000)
})

describe('the report of the audit', () => {
  const report = (args: string[]) => {
    const lines: string[] = []
    const errors: string[] = []
    const code = main(args, line => lines.push(line), line => errors.push(line))
    return { code, lines: lines.sort(), errors }
  }
  const address = 'zorblat' + '@' + 'quillfeather.example'
  const deny = () => join(folder({ 'deny.txt': `# made-up markers\n${ACADEMY}\n\n  ${SHOP}  \r\n${address}\nZq9\n` }), 'deny.txt')

  it('never prints a marker: not in a path and not in an address it found', () => {
    const dir = folder({
      'a.txt': `One.\nSeen at ${ACADEMY}.\n`,
      'page.html': '<p>Glimmerwick &amp; Sons</p>\n',
      'notes/Quillfeather Academy/plan.txt': 'Write to ' + address + ' first.\n',
      'notes/Quillfeather%20Academy.md': 'x\n',
      'zq9/list.txt': ACADEMY + '\n',
    })
    const { code, lines } = report([dir, '--deny', deny()])
    expect(code).toBe(1)
    expect(lines).toStrictEqual([
      `${dir}: ***/list.txt:1: a denied private marker`,
      `${dir}: 8 finding(s) (with 4 private markers)`,
      `${dir}: a.txt:2: a denied private marker`,
      `${dir}: notes/***/plan.txt: a denied private marker, in the name`,
      `${dir}: notes/***/plan.txt:1: a denied private marker`,
      `${dir}: notes/***/plan.txt:1: an e-mail address (***)`,
      `${dir}: notes/***: a denied private marker, in the name`,
      `${dir}: notes/***: a denied private marker, in the name`,
      `${dir}: page.html: a denied private marker, in an escaped form`,
    ].sort())
    for (const line of lines) {
      for (const marker of [ACADEMY, SHOP, address, 'Zq9', 'Quillfeather%20Academy', 'Glimmerwick &amp; Sons']) expect(line.slice(dir.length).toLowerCase()).not.toContain(marker.toLowerCase())
    }
  })

  it('gives the packaging script the same lines, without the text that a built-in check found', () => {
    const list = readDeny(deny())
    const dir = folder({
      'a.txt': 'Seen at ' + ACADEMY + '.',
      'notes/Quillfeather Academy/plan.txt': 'Write to ' + address + ' first.',
      'page.html': '<p>Glimmerwick &amp; Sons</p>',
    })
    const lines = reportLines(audit(dir, list), list).sort()
    expect(lines).toStrictEqual([
      'a.txt:1: a denied private marker',
      'notes/***/plan.txt: a denied private marker, in the name',
      'notes/***/plan.txt:1: a denied private marker',
      'notes/***/plan.txt:1: an e-mail address',
      'notes/***: a denied private marker, in the name',
      'page.html: a denied private marker, in an escaped form',
    ])
    for (const line of lines) for (const marker of list) expect(line.toLowerCase()).not.toContain(marker.toLowerCase())
    // With the found text in brackets, they are the lines of the audit's own report.
    const echoed = lines.map(line => (line.endsWith('an e-mail address') ? line + ' (***)' : line))
    expect(reportLines(audit(dir, list), list, true).sort()).toStrictEqual(echoed)
    expect(report([dir, '--deny', deny()]).lines).toStrictEqual([...echoed, '6 finding(s) (with 4 private markers)'].map(line => `${dir}: ${line}`).sort())
  })

  it('shows a path part by part, with *** for each part that holds a marker', () => {
    const mask = masker([ACADEMY, 'notes/zorblat-list', 'Zq9'])
    expect(mask('docs/guide.md')).toBe('docs/guide.md')
    expect(mask('docs/Quillfeather Academy/week 1/plan.txt')).toBe('docs/***/week 1/plan.txt')
    expect(mask('docs/QUILLFEATHER%20ACADEMY.md')).toBe('docs/***')
    expect(mask('zq9.txt')).toBe('***')
    // A marker that runs over two parts leaves nothing to show.
    expect(mask('all/notes/zorblat-list/a.txt')).toBe('***')
    expect(masker([])('docs/Quillfeather Academy/plan.txt')).toBe('docs/Quillfeather Academy/plan.txt')
  })

  it('names the folder it was given as it was typed, with *** for each part of it that holds a marker', () => {
    const base = folder({
      'Quillfeather Academy/site/a.txt': `Seen at ${SHOP}.\n`,
      'zq9 copy/a.txt': 'Nothing here.\n',
      'plain/a.txt': 'Nothing here.\n',
    })
    const list = deny()
    const shown = base.replaceAll(B, '/')
    const site = join(base, 'Quillfeather Academy', 'site')
    // A marker in the folder's own path is no finding, since the folder is not a part of what is
    // released, but the report does not print it.
    const found = {
      code: 1,
      lines: [`${shown}/***/site: 1 finding(s) (with 4 private markers)`, `${shown}/***/site: a.txt:1: a denied private marker`].sort(),
      errors: [],
    }
    expect(report([site, '--deny', list])).toStrictEqual(found)
    expect(report([`${shown}/Quillfeather Academy/site`, '--deny', list])).toStrictEqual(found)
    expect(report([join(base, 'zq9 copy'), '--deny', list])).toStrictEqual({ code: 0, lines: [`${shown}/***: clean (with 4 private markers)`], errors: [] })
    for (const line of [...found.lines, `${shown}/***: clean (with 4 private markers)`]) {
      for (const marker of readDeny(list)) expect(line.toLowerCase()).not.toContain(marker.toLowerCase())
    }
    // A folder without a marker in its path, and any folder when there is no list, is printed as it was typed.
    const plain = join(base, 'plain')
    expect(report([plain, '--deny', list])).toStrictEqual({ code: 0, lines: [`${plain}: clean (with 4 private markers)`], errors: [] })
    expect(report([site])).toStrictEqual({ code: 0, lines: [`${site}: clean`], errors: [] })
  })

  it('masks a line part by part too, so the packaging script names its folder before it puts it into a line', () => {
    const mask = masker([ACADEMY, 'Zq9'])
    const typed = ['..', 'Quillfeather Academy', 'rc 3'].join(B)
    expect(asTyped(typed, mask)).toBe('../***/rc 3')
    expect(asTyped(`Offbeat Community 0.1.0 (commit 0a1b2c3) written to ${typed}`, mask)).toBe('Offbeat Community 0.1.0 (commit 0a1b2c3) written to ../***/rc 3')
    expect(asTyped('C:/work/zq9 copy/out must be empty or new', mask)).toBe('C:/work/***/out must be empty or new')
    // A part is what stands between two slashes. Masked with the line, the words after a folder
    // whose last part holds a marker go with that part, and so does a whole line around a folder
    // that is one name.
    const last = ['..', 'releases', 'zq9 rc 3'].join(B)
    expect(asTyped(`${last} must be empty or new`, mask)).toBe('../releases/***')
    expect(asTyped('Offbeat Community 0.1.0 (commit 0a1b2c3) written to zq9-rc3', mask)).toBe('***')
    // So the folder is named alone and its name is put into the line, which then stays as it is.
    expect(asTyped(last, mask)).toBe('../releases/***')
    expect(asTyped(`${asTyped(last, mask)} must be empty or new`, mask)).toBe('../releases/*** must be empty or new')
    expect(asTyped(`Offbeat Community 0.1.0 (commit 0a1b2c3) written to ${asTyped('zq9-rc3', mask)}`, mask)).toBe('Offbeat Community 0.1.0 (commit 0a1b2c3) written to ***')
    // Without a marker in it, and without a list, a line stays as it is, backslashes included.
    const plain = ['..', 'releases', 'rc 3'].join(B)
    expect(asTyped(`written to ${plain}`, mask)).toBe(`written to ${plain}`)
    expect(asTyped(`written to ${typed}`, masker([]))).toBe(`written to ${typed}`)
  })

  it('lets the packaging script refuse a folder in one line, named as it was typed after --out', () => {
    const base = folder({ 'Quillfeather Academy/out/earlier.txt': 'x\n', 'plain/out/earlier.txt': 'x\n' })
    const list = deny()
    const root = fileURLToPath(new URL('../..', import.meta.url))
    // The folder holds a file, so the script stops before it looks at the checkout or writes anything.
    const run = (args: string[]) => {
      const { status, stdout, stderr } = spawnSync(process.execPath, ['--import', 'tsx', 'scripts/package-release.ts', ...args], { cwd: root, encoding: 'utf8' })
      return { status, stdout, lines: stderr.split(/\r?\n/).filter(Boolean) }
    }
    const marked = join(base, 'Quillfeather Academy', 'out')
    expect(run(['--out', marked, '--deny', list])).toStrictEqual({ status: 1, stdout: '', lines: [`${base.replaceAll(B, '/')}/***/out must be empty or new`] })
    expect(run(['--out', marked])).toStrictEqual({ status: 1, stdout: '', lines: [`${marked} must be empty or new`] })
    // The words of the line stay when the last part of the folder holds the marker.
    expect(run(['--out', join(base, 'Quillfeather Academy'), '--deny', list])).toStrictEqual({ status: 1, stdout: '', lines: [`${base.replaceAll(B, '/')}/*** must be empty or new`] })
    // A path that was typed from the checkout stays that path: the script does not print where it leads.
    const typed = relative(root, join(base, 'plain', 'out'))
    expect(run(['--out', typed, '--deny', list])).toStrictEqual({ status: 1, stdout: '', lines: [`${typed} must be empty or new`] })
  }, 60000)

  it('lets the packaging script name a private list that it cannot read as it was typed', () => {
    const base = folder({ 'plain/keep.txt': 'x\n' })
    const root = fileURLToPath(new URL('../..', import.meta.url))
    const run = (list: string) => {
      const { status, stdout, stderr } = spawnSync(process.execPath, ['--import', 'tsx', 'scripts/package-release.ts', '--out', join(base, 'new'), '--deny', list], { cwd: root, encoding: 'utf8' })
      return { status, stdout, lines: stderr.split(/\r?\n/).filter(Boolean) }
    }
    // Without the list there is no mask, and the file system names a file by its whole path. The
    // script says in one line which list it could not read, with the path that was typed.
    const absent = relative(root, join(base, 'plain', 'absent.txt'))
    expect(run(absent)).toStrictEqual({ status: 1, stdout: '', lines: [`${absent} cannot be read as the private list`] })
    // A folder is no list either.
    const dir = relative(root, join(base, 'plain'))
    expect(run(dir)).toStrictEqual({ status: 1, stdout: '', lines: [`${dir} cannot be read as the private list`] })
    // The script stopped before it wrote anything: the folder after --out is still not there.
    expect(existsSync(join(base, 'new'))).toBe(false)
  }, 60000)

  // The packaging script asks git for the state of the checkout, so it needs git to get this far.
  const gitThere = spawnSync('git', ['--version']).status === 0

  it.skipIf(!gitThere)('lets the packaging script print through the mask what git says when it fails', () => {
    const base = folder({ 'plain/keep.txt': 'x\n' })
    const list = deny()
    const root = fileURLToPath(new URL('../..', import.meta.url))
    // git is sent to a repository that is not there, in a folder whose name is a marker, and says
    // so with that path. The script prints git's words once, masked, and git prints nothing itself.
    const shown = base.replaceAll(B, '/')
    const { status, stdout, stderr } = spawnSync(process.execPath, ['--import', 'tsx', 'scripts/package-release.ts', '--out', join(base, 'new'), '--deny', list],
      { cwd: root, encoding: 'utf8', env: { ...process.env, GIT_DIR: `${shown}/${ACADEMY}/none.git` } })
    expect({ status, stdout }).toStrictEqual({ status: 1, stdout: '' })
    const lines = stderr.split(/\r?\n/).filter(Boolean)
    expect(lines[0]).toBe('Command failed: git status --porcelain')
    expect(lines.filter(line => line.includes(`${shown}/***/none.git`))).toHaveLength(1)
    expect(stderr.toLowerCase()).not.toContain(ACADEMY.toLowerCase())
    // The script stopped before it wrote anything: the folder after --out is still not there.
    expect(existsSync(join(base, 'new'))).toBe(false)
  }, 60000)

  it('prints what it printed before when no marker is in the way', () => {
    const plain = 'someone' + '@' + 'example.org'
    const dir = folder({ 'a.txt': 'Write to ' + plain + '.\n', 'docs/HANDOFF.md': 'x\n' })
    const lines = [`${dir}: a.txt:1: an e-mail address (${plain})`, `${dir}: docs/HANDOFF.md: the private development handoff`]
    expect(report([dir])).toStrictEqual({ code: 1, lines: [...lines, `${dir}: 2 finding(s)`].sort(), errors: [] })
    expect(report([dir, '--deny', deny()])).toStrictEqual({ code: 1, lines: [...lines, `${dir}: 2 finding(s) (with 4 private markers)`].sort(), errors: [] })
  })

  it('returns 0 for clean folders, 1 for a finding and 2 for a call it cannot follow', () => {
    const clean = folder({ 'a.txt': 'Nothing here.\n' })
    const marked = folder({ 'a.txt': ACADEMY + '\n' })
    const list = deny()
    expect(report([clean])).toStrictEqual({ code: 0, lines: [`${clean}: clean`], errors: [] })
    expect(report([clean, '--deny', list])).toStrictEqual({ code: 0, lines: [`${clean}: clean (with 4 private markers)`], errors: [] })
    expect(report([marked])).toStrictEqual({ code: 0, lines: [`${marked}: clean`], errors: [] })
    expect(report(['--deny', list, clean, marked])).toStrictEqual({
      code: 1,
      lines: [`${clean}: clean (with 4 private markers)`, `${marked}: 1 finding(s) (with 4 private markers)`, `${marked}: a.txt:1: a denied private marker`].sort(),
      errors: [],
    })
    const usage = 'Usage: npm run audit:release -- <unpacked-release-dir> [...] [--deny <private-list>]'
    expect(report([])).toStrictEqual({ code: 2, lines: [], errors: [usage] })
    expect(report([join(clean, 'missing')])).toStrictEqual({ code: 2, lines: [], errors: [usage] })
  })

  it('runs from the command line with the same report and exit codes', () => {
    const marked = folder({ 'notes/Quillfeather Academy.txt': 'Glimmerwick &amp; Sons\n' })
    const run = (args: string[]) => spawnSync(process.execPath, ['--import', 'tsx', 'scripts/audit-release.ts', ...args], { cwd: fileURLToPath(new URL('../..', import.meta.url)), encoding: 'utf8' })
    const found = run([marked, '--deny', deny()])
    expect([found.status, found.stdout.split(/\r?\n/).filter(Boolean).sort()]).toStrictEqual([1, [
      `${marked}: 2 finding(s) (with 4 private markers)`,
      `${marked}: notes/***: a denied private marker, in an escaped form`,
      `${marked}: notes/***: a denied private marker, in the name`,
    ]])
    const wrong = run([])
    expect([wrong.status, wrong.stdout]).toStrictEqual([2, ''])
    expect(wrong.stderr).toContain('Usage: npm run audit:release -- <unpacked-release-dir> [...] [--deny <private-list>]')
  }, 60000)
})
