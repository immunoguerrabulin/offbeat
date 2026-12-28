import type { QuestionFile } from '../engine/types'

interface Lesson {
  id: string
  title: string
  preview?: boolean
  questions: readonly QuestionFile[]
}

// Choose at build time. The exported classroom game carries its own validated
// lesson, and importing the practice banks in Node never needs a document.
function loadContent() {
  if (import.meta.env.MODE === 'classroom') {
    const source = document.getElementById('offbeat-lesson')?.textContent
    if (!source) throw new Error('Missing classroom lesson')
    const lesson = JSON.parse(source) as Lesson
    return { lesson, questions: lesson.questions }
  }

  const modules = import.meta.glob<QuestionFile>('./questions/*.json', { eager: true, import: 'default' })
  const questions = Object.keys(modules).sort().map((key) => modules[key]!)
  return { lesson: null, questions }
}

export const { lesson: LESSON, questions: QUESTIONS } = loadContent()

export const QUESTIONS_BY_ID: ReadonlyMap<string, QuestionFile> = new Map(QUESTIONS.map((q) => [q.id, q]))

export function getQuestion(id: string): QuestionFile {
  const q = QUESTIONS_BY_ID.get(id)
  if (!q) throw new Error(`Unknown question id: ${id}`)
  return q
}
