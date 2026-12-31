// Shared by the teacher kit and lesson-pack builds. Everything produced here must run
// from disk: no imports, fetches or external fonts at runtime.
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { build } from 'vite'
import { makeGame, readDraft, scriptData, type GameShell } from '../classroom/export'
import { parseLesson } from '../classroom/lesson'
import { titleFits, type KitPack } from '../classroom/pack'
import type { QuestionFile } from '../src/engine/types'

export const read = (path: string) => readFileSync(path, 'utf8').replaceAll('\r\n', '\n')

export const escapeHtml = (s: string) =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')

export async function bundle(entry: string) {
  const result = await build({
    mode: 'classroom',
    logLevel: 'error',
    publicDir: false,
    define: { 'process.env.NODE_ENV': JSON.stringify('production') },
    build: {
      write: false,
      lib: { entry, formats: ['iife'], name: 'Offbeat' },
      // The public site has multiple HTML entries; each offline file bundles only its own entry.
      rollupOptions: { input: entry },
      cssCodeSplit: false,
    },
  })
  const built = Array.isArray(result) ? result[0] : result
  if (!built || !('output' in built)) throw new Error('Expected an inline game bundle')
  const scripts: string[] = []
  const styles: string[] = []
  for (const asset of built.output) {
    if (asset.type === 'chunk') scripts.push(asset.code)
    else if (asset.fileName.endsWith('.css')) styles.push(String(asset.source))
    else throw new Error('Unexpected external asset ' + asset.fileName)
  }
  if (scripts.length !== 1) throw new Error('The offline kit needs one script per entry')
  return { script: scripts[0]!.replace(/<\/script/gi, '<\\/script'), style: styles.join('\n') }
}

// The handoff uses only headings, lists, fenced examples, bold and inline code.
// Render that small subset once, from the trusted guide, never from pasted lessons.
export function renderGuide(source: string): string {
  const inline = (s: string) => escapeHtml(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\x60([^\x60]+)\x60/g, '<code>$1</code>')
  return source.trim().split(/\n{2,}/).map(block => {
    if (block.startsWith('# ')) return '<h1>' + inline(block.slice(2)) + '</h1>'
    if (block.startsWith('## ')) return '<h2>' + inline(block.slice(3)) + '</h2>'
    if (block.startsWith('\x60\x60\x60')) return '<pre>' + escapeHtml(block.split('\n').slice(1, -1).join('\n')) + '</pre>'
    if (/^(- |\d+\. )/.test(block)) {
      const tag = block.startsWith('-') ? 'ul' : 'ol'
      const rows = block.split('\n').map(line => '<li>' + inline(line.replace(/^(- |\d+\. )/, '')) + '</li>')
      return '<' + tag + '>' + rows.join('') + '</' + tag + '>'
    }
    return '<p>' + inline(block) + '</p>'
  }).join('\n')
}

/**
 * Strings that only the practice bundle carries: every bundled question's id and prompt.
 * A classroom file containing any of them has leaked the general question bank.
 */
export function practiceMarkers(dir = 'src/content/questions'): string[] {
  const markers: string[] = []
  for (const name of readdirSync(dir).filter(f => f.endsWith('.json'))) {
    const q = JSON.parse(read(join(dir, name))) as QuestionFile
    markers.push(q.id, q.prompt)
  }
  if (!markers.length) throw new Error('Found no practice questions to check against')
  return markers
}

export function leakedPractice(html: string, markers = practiceMarkers()): string[] {
  return markers.filter(m => html.includes(m) || html.includes(JSON.stringify(m).slice(1, -1)))
}

export const icon = () => 'data:image/svg+xml;base64,' + Buffer.from(read('public/favicon.svg')).toString('base64')

export const pageHead = (title: string) =>
  '<!doctype html><html lang="en"><head><meta charset="UTF-8">' +
  '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content">' +
  '<link rel="icon" href="' + icon() + '"><title>' + escapeHtml(title) + '</title>'

/** The React, React DOM and Scheduler license, embedded in every file that carries their code. */
export const reactNotice = () => '<!-- React, React DOM and Scheduler\n' + read('node_modules/react/LICENSE') + '\n-->'

/** Offbeat's own license, embedded in every generated page, which travels without the repository. */
export const offbeatNotice = () => '<!-- Offbeat\n' + read('LICENSE') + '\n-->'

/** The student game shell: the classroom build of the real game, waiting for a lesson. */
export async function buildGameShell(): Promise<GameShell> {
  const game = await bundle('src/main.tsx')
  if (!game.style || !game.script.includes('offbeat-lesson')) throw new Error('Classroom build must include the lesson loader')
  const leaked = leakedPractice(game.script)
  if (leaked.length) throw new Error('Classroom build must omit the practice bank; found ' + leaked.slice(0, 3).join(', '))
  return {
    before: pageHead('Offbeat') + '<meta name="color-scheme" content="dark light">' +
      '<style>' + game.style + '</style></head><body><div id="root"></div>' +
      '<script type="application/json" id="offbeat-lesson">',
    after: '</script><script>' + game.script + '</script>\n' + offbeatNotice() + '\n' + reactNotice() + '</body></html>',
  }
}

export interface Kit {
  editor: string
  sample: string
  guide: string
  shell: GameShell
}

/**
 * The teacher's authoring page, a sample student game and the printable guide. With a `pack`,
 * the page opens on the pack's question banks instead of the example, ready to audit.
 */
export async function buildKit(example: string, shell?: GameShell, pack?: KitPack): Promise<Kit> {
  const draft = readDraft(example, 'Sample lesson')
  if (!titleFits(draft.title)) throw new Error('Give the example a title of 1 to 60 characters.')
  const lesson = parseLesson(draft.text, draft.reverse)
  if (lesson.errors.length || lesson.warnings.length) throw new Error([...lesson.errors, ...lesson.warnings].join('\n'))
  if (pack) {
    if (!pack.banks.length) throw new Error('A pack needs at least one question bank.')
    // The kit reads the banks with the pack's date, so its games match the pack's student files.
    if (typeof pack.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(pack.date)) throw new Error('A pack needs a date written as YYYY-MM-DD.')
    // Each bank's game downloads as its slug, so two banks must never share one.
    const slugs = pack.banks.map(bank => bank.slug.toLowerCase())
    const repeated = slugs.find((slug, i) => slugs.indexOf(slug) !== i)
    if (repeated !== undefined) throw new Error('Two question banks share the file name ' + repeated + '.html.')
  }
  const gameShell = shell ?? await buildGameShell()
  const guide = renderGuide(read('docs/TEACHER_HANDOFF.md'))
  const editorScript = await bundle('classroom/editor.ts')
  const style = read('classroom/editor.css')
  const fields = { style, guide, icon: icon(), script: editorScript.script, bundle: scriptData({ shell: gameShell, example, ...(pack ? { pack } : {}) }) }
  const editor = read('classroom/editor.html').replace(/\{\{(\w+)\}\}/g, (_, field: string) => {
    if (!Object.hasOwn(fields, field)) throw new Error('Unexpected placeholder ' + field)
    return fields[field as keyof typeof fields]
  }) + '\n' + offbeatNotice() + '\n'
  const guidePage = pageHead('Offbeat Teacher Guide') + '<style>' + style +
    'article{max-width:740px;margin:20px auto;background:white}@media print{article{margin:0}}</style>' +
    '</head><body><article>' + guide + '</article>\n' + offbeatNotice() + '</body></html>'
  return { editor, sample: makeGame(gameShell, draft.title, lesson.questions), guide: guidePage, shell: gameShell }
}
