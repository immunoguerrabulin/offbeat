import type { QuestionFile } from '../src/engine/types'

export interface Draft {
  title: string
  text: string
  reverse: boolean
}

export function readDraft(text: string, fallbackTitle: string): Draft {
  const lines = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n')
  let title = fallbackTitle
  let reverse = false
  if (/^# Title:/i.test(lines[0] ?? '')) {
    title = lines.shift()!.slice(8).trim()
    if (/^# Term first: (yes|no)$/i.test(lines[0] ?? '')) {
      reverse = lines.shift()!.toLowerCase().endsWith('yes')
    }
  }
  return { title, reverse, text: lines.join('\n') }
}

export function saveDraft(draft: Draft): string {
  return ['# Title: ' + draft.title, '# Term first: ' + (draft.reverse ? 'yes' : 'no'), draft.text].join('\n')
}

// JSON in a script data block must never contain a literal HTML closing tag.
export function scriptData(value: unknown): string {
  return JSON.stringify(value).replaceAll('<', '\\u003c')
}

// Separate browser saves by playable content. Changing a comment or the build
// date must not change the identity. This is a storage key, not a secret.
function lessonId(title: string, questions: QuestionFile[]): string {
  const data = JSON.stringify([title, questions.map(q => [q.prompt, q.answers])])
  let hash = 0xcbf29ce484222325n
  for (let i = 0; i < data.length; i++) {
    hash = BigInt.asUintN(64, (hash ^ BigInt(data.charCodeAt(i))) * 0x100000001b3n)
  }
  return hash.toString(36)
}

export interface GameShell { before: string; after: string }

export function makeGame(shell: GameShell, title: string, questions: QuestionFile[], preview = false): string {
  const id = (preview ? 'preview-' : '') + lessonId(title, questions)
  return shell.before + scriptData({ title, id, questions, preview }) + shell.after
}
