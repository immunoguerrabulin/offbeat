// Write a release zip and read it back. scripts/package-release.ts makes its two zips with this.
//
// The entries of a zip are named from the top of the archive ("assets/app.js"). An archiver that
// is given the folder as "." names them "./assets/app.js", and Windows Explorer shows such an
// archive as an empty folder. So a zip is read back after it is written: first the names of its
// entries, then the files it unpacks to, which must be the files of the folder it was made from.
// writeChecked does all of this and deletes a zip that fails, so that no zip that failed stays
// in the folder of a release.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { basename, join, relative, resolve } from 'node:path'

// On Windows use the system bsdtar: a GNU tar from Git Bash reads "C:" as a remote host.
const winTar = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe')
export const tarBin = process.platform === 'win32' && existsSync(winTar) ? winTar : 'tar'

let bsd: boolean | undefined
/** True where tar is bsdtar (Windows, macOS), which writes and unpacks zip archives. Elsewhere zip and unzip do. */
export const bsdtar = (): boolean => (bsd ??= /bsdtar/.test(execFileSync(tarBin, ['--version'], { encoding: 'utf8' })))

/** Stop with one line: the archive and what is wrong with it. */
function fail(file: string, problem: string): never {
  throw new Error(`${basename(file)}: ${problem}`)
}

/** A name in quotation marks, on one line whatever it holds. */
const quoted = (name: string) => '"' + name.replace(/[\u0000-\u001F\u007F-\u009F\u2028\u2029]/g, char => '\\u' + char.charCodeAt(0).toString(16).padStart(4, '0')) + '"'

/** Run the archiver. When it fails, the one line also holds the first line the archiver wrote. */
function run(file: string, doing: string, command: string, args: string[], cwd?: string): void {
  try {
    execFileSync(command, args, { cwd, stdio: ['ignore', 'ignore', 'pipe'] })
  } catch (error) {
    const { stderr, message } = error as Error & { stderr?: Uint8Array | null }
    const said = [...String(stderr ?? '').split(/\r?\n/), ...message.split(/\r?\n/)].find(line => line.trim()) ?? 'it gave no reason'
    fail(file, `${basename(command)} could not ${doing} it: ${said.trim()}`)
  }
}

/** Every file and folder under a folder, by its path from there with forward slashes. A folder ends with a slash. */
function tree(dir: string, root = dir, paths: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    const name = relative(root, path).replaceAll('\\', '/')
    if (entry.isDirectory()) {
      paths.push(name + '/')
      tree(path, root, paths)
    } else paths.push(name)
  }
  return paths
}

/**
 * Write the files of the folder `dir` into the new zip `file`. The archiver is given the names
 * inside the folder and not ".", so no entry starts with "./".
 */
export function writeZip(dir: string, file: string): void {
  if (existsSync(file)) fail(file, 'is already there')
  const names = readdirSync(dir).sort()
  if (!names.length) fail(file, 'the folder it is made from is empty')
  // Only the names at the top are handed to the archiver. A name inside a folder is never read this way.
  const misread = names.find(name => /^[-@]/.test(name))
  if (misread !== undefined) fail(file, `cannot hold ${quoted(misread)}: the archiver reads a name that starts with - or @ as an option or as a list of files`)
  if (bsdtar()) run(file, 'write', tarBin, ['-a', '-c', '-f', resolve(file), '-C', resolve(dir), ...names])
  else run(file, 'write', 'zip', ['-r', '-X', '-q', resolve(file), ...names], dir)
}

/**
 * The names of the entries of a zip, read from the list at its end. That list is what a program
 * that opens the archive shows, Windows Explorer among them.
 */
export function zipEntries(file: string): string[] {
  if (!existsSync(file)) fail(file, 'is not there')
  const bytes = readFileSync(file)
  // The end record: 22 bytes and a comment. It holds the number of entries and where their list starts.
  let end = bytes.length - 22
  while (end >= 0 && !(bytes.readUInt32LE(end) === 0x06054B50 && end + 22 + bytes.readUInt16LE(end + 20) === bytes.length)) end--
  if (end < 0) fail(file, 'is not a zip archive')
  const count = bytes.readUInt16LE(end + 10)
  let at = bytes.readUInt32LE(end + 16)
  if (count === 0xFFFF || at === 0xFFFFFFFF) fail(file, 'is too large for this check, which reads no zip64 archive')
  const names: string[] = []
  for (let i = 0; i < count; i++) {
    if (at + 46 > end || bytes.readUInt32LE(at) !== 0x02014B50) fail(file, 'has a damaged list of entries')
    const length = bytes.readUInt16LE(at + 28)
    names.push(bytes.toString('utf8', at + 46, at + 46 + length))
    at += 46 + length + bytes.readUInt16LE(at + 30) + bytes.readUInt16LE(at + 32)
  }
  if (at !== end) fail(file, 'has a damaged list of entries')
  return names
}

/**
 * Read back the zip `file`, which was made from the folder `dir`. No entry name may start with
 * "./" or "/", hold a backslash or have a ".." part. Unpacked into the new folder `into`, the
 * archive must give the files and folders of `dir`: the same paths, the same bytes, nothing more
 * and nothing less. Stops with one line that names the archive and the first problem. Returns
 * the names of the entries. The unpacked copy stays in `into`, for the release audit.
 */
export function readBack(file: string, dir: string, into: string): string[] {
  const entries = zipEntries(file)
  for (const entry of entries) {
    const named = `the entry ${quoted(entry)}`
    if (entry.startsWith('./')) fail(file, `${named} starts with "./", and Windows Explorer shows an archive with such names as an empty folder`)
    if (entry.startsWith('/')) fail(file, `${named} starts with "/", and an entry is named from the top of its archive`)
    if (entry.includes('\\')) fail(file, `${named} holds a backslash, and the folders of an entry are separated by "/"`)
    if (entry.split('/').includes('..')) fail(file, `${named} has a ".." part, which leads out of the folder an archive is unpacked into`)
  }
  if (existsSync(into)) fail(file, 'the folder to unpack it into is already there')
  mkdirSync(into, { recursive: true })
  if (bsdtar()) run(file, 'unpack', tarBin, ['-x', '-f', resolve(file), '-C', resolve(into)])
  else run(file, 'unpack', 'unzip', ['-q', resolve(file), '-d', resolve(into)])
  const [made, unpacked] = [tree(dir).sort(), tree(into).sort()]
  const lacking = made.find(path => !unpacked.includes(path))
  if (lacking !== undefined) fail(file, `lacks ${quoted(lacking)}, which is in the folder it was made from`)
  const added = unpacked.find(path => !made.includes(path))
  if (added !== undefined) fail(file, `holds ${quoted(added)}, which is not in the folder it was made from`)
  const changed = made.find(path => !path.endsWith('/') && !readFileSync(join(dir, path)).equals(readFileSync(join(into, path))))
  if (changed !== undefined) fail(file, `holds ${quoted(changed)} with other bytes than the file it was made from`)
  return entries
}

/**
 * Write the zip `file` from the folder `dir`, read it back into the new folder `into` and
 * run `check` with the names of its entries, while the unpacked copy is in `into`. A zip that
 * fails is deleted again: when the archiver cannot write it, when its read-back fails and when
 * `check` fails. The failure then goes on as it is. Returns the names of the entries.
 */
export function writeChecked(dir: string, file: string, into: string, check: (entries: string[]) => void): string[] {
  // A file that is already there is refused first. So the file that is deleted below was written here.
  if (existsSync(file)) fail(file, 'is already there')
  try {
    writeZip(dir, file)
    const entries = readBack(file, dir, into)
    check(entries)
    return entries
  } catch (error) {
    rmSync(file, { force: true })
    throw error
  }
}
