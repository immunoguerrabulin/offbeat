import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { crc32 } from 'node:zlib'
import { afterAll, describe, expect, it } from 'vitest'
import { bsdtar, readBack, tarBin, writeChecked, writeZip, zipEntries } from '../../scripts/zip-lib'

// These tests write and unpack with the archiver of the machine they run on, as the packaging
// script does: bsdtar on Windows and macOS, zip and unzip elsewhere. A test that starts the
// archiver has a limit of 60 seconds, like the tests that start a script: on a busy machine
// fifteen runs of the archiver took longer than the five seconds that a test has otherwise.
const B = '\\'
const made: string[] = []
afterAll(() => {
  for (const dir of made) rmSync(dir, { recursive: true, force: true })
})

/** A new, empty folder for one test. */
function room(): string {
  const dir = mkdtempSync(join(tmpdir(), 'offbeat-zip-test-'))
  made.push(dir)
  return dir
}

/** The folder `dir`, made with these files in it. */
function fill(dir: string, files: Record<string, string | Uint8Array>): string {
  mkdirSync(dir, { recursive: true })
  for (const [name, content] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true })
    writeFileSync(join(dir, name), content)
  }
  return dir
}

/** The one line a refusal is made of, or what came back when nothing was refused. */
function refusal(run: () => unknown): unknown {
  try {
    return run()
  } catch (error) {
    return (error as Error).message
  }
}

/** The entries that are files, in order. */
const files = (entries: string[]) => entries.filter(name => !name.endsWith('/')).sort()

/**
 * A zip written by hand, each entry stored as it is. It can name an entry in ways that no
 * archiver writes when it is given the names of files.
 */
function zipOf(entries: Record<string, string>): Buffer {
  const parts: Buffer[] = []
  const list: Buffer[] = []
  let offset = 0
  for (const [name, text] of Object.entries(entries)) {
    const [path, data] = [Buffer.from(name), Buffer.from(text)]
    // What the entry's own header and its line in the list share: the method (stored), a time and
    // a date (the first day of 1980), the checksum, both sizes and the length of the name.
    const shared = Buffer.alloc(22)
    shared.writeUInt16LE(0x21, 4)
    shared.writeUInt32LE(crc32(data), 6)
    shared.writeUInt32LE(data.length, 10)
    shared.writeUInt32LE(data.length, 14)
    shared.writeUInt16LE(path.length, 18)
    const head = Buffer.alloc(8)
    head.writeUInt32LE(0x04034B50, 0)
    head.writeUInt16LE(20, 4)
    head.writeUInt16LE(0x0800, 6)
    const line = Buffer.alloc(10)
    line.writeUInt32LE(0x02014B50, 0)
    line.writeUInt16LE(20, 4)
    line.writeUInt16LE(20, 6)
    line.writeUInt16LE(0x0800, 8)
    const rest = Buffer.alloc(14)
    rest.writeUInt32LE(offset, 10)
    parts.push(head, shared, path, data)
    list.push(line, shared, rest, path)
    offset += 30 + path.length + data.length
  }
  const directory = Buffer.concat(list)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054B50, 0)
  end.writeUInt16LE(Object.keys(entries).length, 8)
  end.writeUInt16LE(Object.keys(entries).length, 10)
  end.writeUInt32LE(directory.length, 12)
  end.writeUInt32LE(offset, 16)
  return Buffer.concat([...parts, directory, end])
}

// A small release: a page whose name has spaces, a file in a folder, a file in a folder inside
// that one, a file that is no text and an empty file.
const SITE: Record<string, string | Uint8Array> = {
  'Offbeat Teacher Kit.html': '<!doctype html><title>Kit</title>\n',
  'assets/app.js': 'console.log("app")\n',
  'assets/icons and marks/mark.svg': '<svg xmlns="http://www.w3.org/2000/svg"/>\n',
  'bytes.bin': new Uint8Array([0, 1, 2, 254, 255, 13, 10, 26]),
  'empty.txt': '',
}

describe('a release zip, written and read back', () => {
  it('names its entries from the top and unpacks to the files of its folder: a file in a folder, a file whose name has spaces', () => {
    const work = room()
    const dir = fill(join(work, 'site'), SITE)
    const zip = join(work, 'site.zip')
    writeZip(dir, zip)
    const entries = readBack(zip, dir, join(work, 'unpacked'))
    expect(files(entries)).toStrictEqual(Object.keys(SITE).sort())
    expect(entries).toStrictEqual(zipEntries(zip))
    for (const name of entries) expect(name).not.toMatch(/^\.?\/|\\|(^|\/)\.\.(\/|$)/)
    // The copy that was unpacked stays, for the release audit: the bytes of the folder.
    for (const [name, content] of Object.entries(SITE)) expect(readFileSync(join(work, 'unpacked', name)).equals(Buffer.from(content))).toBe(true)
  }, 60000)

  it('keeps a folder that is empty, and a name that starts with a full stop', () => {
    const work = room()
    const dir = fill(join(work, 'site'), { '.nojekyll': '', 'index.html': '<!doctype html>\n' })
    mkdirSync(join(dir, 'empty folder'))
    writeZip(dir, join(work, 'site.zip'))
    expect(readBack(join(work, 'site.zip'), dir, join(work, 'unpacked')).sort()).toStrictEqual(['.nojekyll', 'empty folder/', 'index.html'])
    expect(existsSync(join(work, 'unpacked', 'empty folder'))).toBe(true)
  }, 60000)

  it('refuses an archive written the old way, with the folder given as "."', () => {
    const work = room()
    const dir = fill(join(work, 'site'), SITE)
    const zip = join(work, 'old.zip')
    if (bsdtar()) execFileSync(tarBin, ['-a', '-c', '-f', zip, '-C', dir, '.'])
    else execFileSync('zip', ['-r', '-X', '-q', zip, '.'], { cwd: dir })
    if (bsdtar()) {
      // bsdtar names every entry "./...", the folder itself among them.
      expect(zipEntries(zip).filter(name => !name.startsWith('./'))).toStrictEqual([])
      expect(refusal(() => readBack(zip, dir, join(work, 'unpacked')))).toMatch(/^old\.zip: the entry "\.\/[^"]*" starts with "\.\/", and Windows Explorer shows an archive with such names as an empty folder$/)
      // It is refused for its names, before anything is unpacked.
      expect(existsSync(join(work, 'unpacked'))).toBe(false)
    } else {
      // zip leaves the "./" out by itself, so with it the old way gave the same names as the new one.
      expect(files(readBack(zip, dir, join(work, 'unpacked')))).toStrictEqual(Object.keys(SITE).sort())
    }
  }, 60000)

  it('refuses an archive that lacks a file, has one more, or holds a changed byte', () => {
    const work = room()
    const dir = fill(join(work, 'site'), SITE)
    // The archive of a copy of the folder that differs in one thing.
    const zipOfCopy = (name: string, change: (copy: string) => void) => {
      const copy = join(work, name)
      cpSync(dir, copy, { recursive: true })
      change(copy)
      writeZip(copy, join(work, name + '.zip'))
      return join(work, name + '.zip')
    }
    const against = (zip: string, folder: string, into: string) => refusal(() => readBack(zip, folder, join(work, into)))
    const lacking = zipOfCopy('lacking', copy => rmSync(join(copy, 'assets', 'app.js')))
    expect(against(lacking, dir, '1')).toBe('lacking.zip: lacks "assets/app.js", which is in the folder it was made from')
    const more = zipOfCopy('more', copy => writeFileSync(join(copy, 'assets', 'more.js'), ''))
    expect(against(more, dir, '2')).toBe('more.zip: holds "assets/more.js", which is not in the folder it was made from')
    const changed = zipOfCopy('changed', copy => writeFileSync(join(copy, 'bytes.bin'), new Uint8Array([0, 1, 2, 254, 255, 13, 11, 26])))
    expect(against(changed, dir, '3')).toBe('changed.zip: holds "bytes.bin" with other bytes than the file it was made from')
    // A folder counts like a file: one that is missing, and one too many.
    const bare = zipOfCopy('bare', copy => rmSync(join(copy, 'assets', 'icons and marks'), { recursive: true }))
    expect(against(bare, dir, '4')).toBe('bare.zip: lacks "assets/icons and marks/", which is in the folder it was made from')
    const roomy = zipOfCopy('roomy', copy => mkdirSync(join(copy, 'drafts')))
    expect(against(roomy, dir, '5')).toBe('roomy.zip: holds "drafts/", which is not in the folder it was made from')
    // Each of them is the archive of the copy it was made from.
    for (const name of ['lacking', 'more', 'changed', 'bare', 'roomy']) expect(Array.isArray(against(join(work, name + '.zip'), join(work, name), name + '-again'))).toBe(true)
  }, 60000)

  it('refuses a name at the top that starts with - or @, which the archiver would read as an option or as a list of files', () => {
    for (const name of ['-x.txt', '--help', '-', '@names.txt', '@']) {
      const work = room()
      const dir = fill(join(work, 'site'), { ...SITE, [name]: 'assets/app.js\n' })
      expect(refusal(() => writeZip(dir, join(work, 'site.zip')))).toBe(`site.zip: cannot hold "${name}": the archiver reads a name that starts with - or @ as an option or as a list of files`)
      expect(existsSync(join(work, 'site.zip'))).toBe(false)
    }
    // A folder at the top is an argument of the archiver too.
    const work = room()
    expect(refusal(() => writeZip(fill(join(work, 'site'), { '-old/page.html': 'x\n' }), join(work, 'site.zip')))).toBe(
      'site.zip: cannot hold "-old": the archiver reads a name that starts with - or @ as an option or as a list of files')
    // Inside a folder such a name is no argument: it is archived and read back like any other.
    const dir = fill(join(work, 'inside'), { 'notes/-x.txt': 'one\n', 'notes/--help': 'two\n', 'notes/@names.txt': 'three\n', 'notes/-old/@': 'four\n' })
    writeZip(dir, join(work, 'inside.zip'))
    expect(files(readBack(join(work, 'inside.zip'), dir, join(work, 'unpacked')))).toStrictEqual(['notes/--help', 'notes/-old/@', 'notes/-x.txt', 'notes/@names.txt'])
  }, 60000)

  it('writes a new archive only: not over a file that is there, and not from an empty folder', () => {
    const work = room()
    const dir = fill(join(work, 'site'), SITE)
    writeFileSync(join(work, 'site.zip'), 'an earlier file\n')
    expect(refusal(() => writeZip(dir, join(work, 'site.zip')))).toBe('site.zip: is already there')
    expect(readFileSync(join(work, 'site.zip'), 'utf8')).toBe('an earlier file\n')
    mkdirSync(join(work, 'nothing'))
    expect(refusal(() => writeZip(join(work, 'nothing'), join(work, 'nothing.zip')))).toBe('nothing.zip: the folder it is made from is empty')
    expect(existsSync(join(work, 'nothing.zip'))).toBe(false)
  })

  it('unpacks into a new folder only', () => {
    const work = room()
    const dir = fill(join(work, 'site'), SITE)
    writeZip(dir, join(work, 'site.zip'))
    mkdirSync(join(work, 'unpacked'))
    expect(refusal(() => readBack(join(work, 'site.zip'), dir, join(work, 'unpacked')))).toBe('site.zip: the folder to unpack it into is already there')
  }, 60000)
})

describe('a release zip that is written, read back and checked in one step', () => {
  it('stays when it passes: the check runs once, after the read-back, with the unpacked copy in its folder', () => {
    const work = room()
    const dir = fill(join(work, 'site'), SITE)
    const seen: unknown[] = []
    const entries = writeChecked(dir, join(work, 'site.zip'), join(work, 'unpacked'), (names) => {
      seen.push(names, readFileSync(join(work, 'unpacked', 'assets', 'app.js'), 'utf8'))
    })
    expect(seen).toStrictEqual([entries, SITE['assets/app.js']])
    expect(files(entries)).toStrictEqual(Object.keys(SITE).sort())
    expect(zipEntries(join(work, 'site.zip'))).toStrictEqual(entries)
  }, 60000)

  it('is deleted again when it fails, so no zip that failed stays where a release is put', () => {
    const work = room()
    const dir = fill(join(work, 'site'), SITE)
    // In its check, as when the release audit finds a private marker in the unpacked copy. The
    // failure of the check comes out as it is.
    const failure = new Error('site.zip failed the release audit')
    let thrown: unknown
    try {
      writeChecked(dir, join(work, 'site.zip'), join(work, '1'), () => { throw failure })
    } catch (error) {
      thrown = error
    }
    expect(thrown).toBe(failure)
    expect(existsSync(join(work, 'site.zip'))).toBe(false)
    // In its read-back: here the folder to unpack it into is already there. The check does not run.
    mkdirSync(join(work, '2'))
    let checks = 0
    expect(refusal(() => writeChecked(dir, join(work, 'late.zip'), join(work, '2'), () => { checks++ }))).toBe('late.zip: the folder to unpack it into is already there')
    expect([checks, existsSync(join(work, 'late.zip'))]).toStrictEqual([0, false])
    // While it is written. tar.exe on Windows cannot write a name that the code page of the
    // machine lacks, and leaves the part of an archive that it wrote before. Where the archiver
    // writes this name, the zip passes and stays.
    const greek = fill(join(work, 'greek'), { 'a.txt': 'one\n', '\u03B1\u03B2\u03B3.txt': 'two\n' })
    const said = refusal(() => writeChecked(greek, join(work, 'greek.zip'), join(work, '3'), () => { checks++ }))
    if (Array.isArray(said)) expect([checks, existsSync(join(work, 'greek.zip'))]).toStrictEqual([1, true])
    else {
      expect(said).toMatch(/^greek\.zip: \S.*$/)
      expect([checks, existsSync(join(work, 'greek.zip'))]).toStrictEqual([0, false])
    }
  }, 60000)

  it('refuses a file that is already there, and leaves it as it is', () => {
    const work = room()
    const dir = fill(join(work, 'site'), SITE)
    writeFileSync(join(work, 'site.zip'), 'an earlier file\n')
    let checks = 0
    expect(refusal(() => writeChecked(dir, join(work, 'site.zip'), join(work, 'unpacked'), () => { checks++ }))).toBe('site.zip: is already there')
    expect([checks, readFileSync(join(work, 'site.zip'), 'utf8'), existsSync(join(work, 'unpacked'))]).toStrictEqual([0, 'an earlier file\n', false])
  })
})

describe('the names of the entries of a zip', () => {
  const PAGES = { 'a.txt': 'one\n', 'sub/b.txt': 'two\n' }
  /** Read back a zip that was written by hand with these names for a.txt and sub/b.txt. */
  const withNames = (first: string, second: string) => {
    const work = room()
    const dir = fill(join(work, 'pages'), PAGES)
    writeFileSync(join(work, 'pages.zip'), zipOf({ [first]: PAGES['a.txt'], [second]: PAGES['sub/b.txt'] }))
    return refusal(() => readBack(join(work, 'pages.zip'), dir, join(work, 'unpacked')))
  }

  it('are read from the archive itself, and a zip written by hand is read back like any other', () => {
    expect(withNames('a.txt', 'sub/b.txt')).toStrictEqual(['a.txt', 'sub/b.txt'])
    // Two full stops inside a name are no ".." part.
    const work = room()
    const dir = fill(join(work, 'pages'), { 'a..txt': 'one\n', '..b/c.txt': 'two\n' })
    writeFileSync(join(work, 'pages.zip'), zipOf({ 'a..txt': 'one\n', '..b/c.txt': 'two\n' }))
    expect(refusal(() => readBack(join(work, 'pages.zip'), dir, join(work, 'unpacked')))).toStrictEqual(['a..txt', '..b/c.txt'])
  }, 60000)

  it.each([
    ['./a.txt', 'sub/b.txt', 'the entry "./a.txt" starts with "./", and Windows Explorer shows an archive with such names as an empty folder'],
    ['a.txt', './sub/b.txt', 'the entry "./sub/b.txt" starts with "./", and Windows Explorer shows an archive with such names as an empty folder'],
    ['/a.txt', 'sub/b.txt', 'the entry "/a.txt" starts with "/", and an entry is named from the top of its archive'],
    ['a.txt', `sub${B}b.txt`, `the entry "sub${B}b.txt" holds a backslash, and the folders of an entry are separated by "/"`],
    ['../a.txt', 'sub/b.txt', 'the entry "../a.txt" has a ".." part, which leads out of the folder an archive is unpacked into'],
    ['a.txt', 'sub/../b.txt', 'the entry "sub/../b.txt" has a ".." part, which leads out of the folder an archive is unpacked into'],
    ['a.txt', 'sub/..', 'the entry "sub/.." has a ".." part, which leads out of the folder an archive is unpacked into'],
  ])('refuse an archive with the entries %j and %j', (first, second, why) => {
    expect(withNames(first, second)).toBe('pages.zip: ' + why)
  })

  it('show a line break in a name as its number, so a refusal stays one line', () => {
    expect(withNames('./a\n.txt', 'sub/b.txt')).toBe('pages.zip: the entry "./a\\u000a.txt" starts with "./", and Windows Explorer shows an archive with such names as an empty folder')
  })

  it('are not read from a file that is not there or is no zip archive, or whose list of entries is damaged', () => {
    const work = room()
    const zip = zipOf(PAGES)
    const named = (name: string, bytes: Uint8Array | string) => {
      writeFileSync(join(work, name), bytes)
      return refusal(() => zipEntries(join(work, name)))
    }
    expect(named('whole.zip', zip)).toStrictEqual(['a.txt', 'sub/b.txt'])
    expect(named('text.zip', 'This is a page, not an archive.\n')).toBe('text.zip: is not a zip archive')
    expect(named('none.zip', '')).toBe('none.zip: is not a zip archive')
    expect(refusal(() => zipEntries(join(work, 'absent.zip')))).toBe('absent.zip: is not there')
    expect(named('cut.zip', zip.subarray(0, zip.length - 3))).toBe('cut.zip: is not a zip archive')
    // The list starts where the end record says. Here that place holds something else.
    const moved = Buffer.from(zip)
    moved.writeUInt32LE(moved.readUInt32LE(moved.length - 6) + 1, moved.length - 6)
    expect(named('moved.zip', moved)).toBe('moved.zip: has a damaged list of entries')
    // Here the end record counts one entry more than the list holds, and one fewer.
    for (const [name, count] of [['more.zip', 3], ['fewer.zip', 1]] as const) {
      const counted = Buffer.from(zip)
      counted.writeUInt16LE(count, counted.length - 12)
      expect(named(name, counted)).toBe(name + ': has a damaged list of entries')
    }
    // A zip64 archive keeps the number of its entries and the place of its list in another record,
    // and says so here with every bit set. This check does not read that record.
    const many = Buffer.from(zip)
    many.writeUInt16LE(0xFFFF, many.length - 12)
    expect(named('many.zip', many)).toBe('many.zip: is too large for this check, which reads no zip64 archive')
    const large = Buffer.from(zip)
    large.writeUInt32LE(0xFFFFFFFF, large.length - 6)
    expect(named('large.zip', large)).toBe('large.zip: is too large for this check, which reads no zip64 archive')
  })

  it('stop the read-back in one line when the archiver cannot unpack the archive', () => {
    const work = room()
    const dir = fill(join(work, 'pages'), PAGES)
    // The list is whole, but the bytes of the first file are not the ones its checksum was made of.
    const zip = zipOf(PAGES)
    zip.write('ONE', 30 + 'a.txt'.length)
    writeFileSync(join(work, 'pages.zip'), zip)
    expect(refusal(() => readBack(join(work, 'pages.zip'), dir, join(work, 'unpacked')))).toMatch(/^pages\.zip: \S+ could not unpack it: \S.*$/)
  }, 60000)
})
