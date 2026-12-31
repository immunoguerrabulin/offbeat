// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import StudyApp from '../../src/study/StudyApp'

interface CardInput {
  question: string
  answer: string
}

const CARDS: CardInput[] = [
  { question: 'Which planet has prominent rings?', answer: 'Saturn' },
  { question: 'What is the largest ocean?', answer: 'Pacific Ocean' },
]

function createSet(title = 'My science revision', cards = CARDS) {
  fireEvent.click(screen.getByRole('button', { name: 'Create a set' }))
  fireEvent.change(screen.getByLabelText('Set title'), { target: { value: title } })
  cards.forEach((card, index) => {
    if (index > 0) fireEvent.click(screen.getByRole('button', { name: 'Add question' }))
    fireEvent.change(screen.getByLabelText(`Question ${index + 1}`), { target: { value: card.question } })
    fireEvent.change(screen.getByLabelText(`Answer ${index + 1}`), { target: { value: card.answer } })
  })
  fireEvent.click(screen.getByRole('button', { name: 'Save set' }))
  return screen.getByRole('article', { name: title })
}

function startSet(title = 'My science revision', label = 'Study all') {
  fireEvent.click(within(screen.getByRole('article', { name: title })).getByRole('button', { name: label }))
}

function revealAndRate(label: 'Got it' | 'Study again') {
  fireEvent.click(screen.getByRole('button', { name: 'Show answer' }))
  fireEvent.click(screen.getByRole('button', { name: label }))
}

async function importFile(contents: string) {
  const file = new File([contents], 'study-set.json', { type: 'application/json' })
  // File.text is not supplied in every jsdom version; keep the file-input path real.
  Object.defineProperty(file, 'text', { value: async () => contents })
  await act(async () => {
    fireEvent.change(screen.getByLabelText('Import a set'), { target: { files: [file] } })
  })
}

describe('personal study sets', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
  })

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    vi.useRealTimers()
    localStorage.clear()
    sessionStorage.clear()
  })

  it('creates and edits a set that survives reopening the page', () => {
    let page = render(<StudyApp />)
    createSet()
    page.unmount()
    page = render(<StudyApp />)

    const saved = screen.getByRole('article', { name: 'My science revision' })
    fireEvent.click(within(saved).getByRole('button', { name: 'Edit' }))
    expect(screen.getByLabelText('Question 1')).toHaveValue(CARDS[0]!.question)
    expect(screen.getByLabelText('Answer 2')).toHaveValue(CARDS[1]!.answer)
    fireEvent.change(screen.getByLabelText('Set title'), { target: { value: 'Friday revision' } })
    fireEvent.change(screen.getByLabelText('Answer 2'), { target: { value: 'The Pacific Ocean' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save set' }))
    page.unmount()
    render(<StudyApp />)

    expect(screen.queryByRole('article', { name: 'My science revision' })).not.toBeInTheDocument()
    fireEvent.click(within(screen.getByRole('article', { name: 'Friday revision' })).getByRole('button', { name: 'Edit' }))
    expect(screen.getByLabelText('Answer 2')).toHaveValue('The Pacific Ocean')
  })

  it('requires a complete question and answer but allows a one-card set', () => {
    render(<StudyApp />)
    fireEvent.click(screen.getByRole('button', { name: 'Create a set' }))
    fireEvent.change(screen.getByLabelText('Set title'), { target: { value: 'One thing to remember' } })
    fireEvent.change(screen.getByLabelText('Question 1'), { target: { value: 'What is H2O?' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save set' }))
    expect(screen.getByLabelText('Question 1')).toHaveValue('What is H2O?')
    expect(screen.queryByRole('article')).not.toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Answer 1'), { target: { value: 'Water' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save set' }))
    startSet('One thing to remember')
    expect(screen.getByText('What is H2O?')).toBeVisible()
    revealAndRate('Got it')
    expect(screen.getByRole('heading', { name: 'Session complete' })).toBeVisible()
  })

  it('keeps keyboard focus with added or removed cards and pastes only complete lists', () => {
    render(<StudyApp />)
    fireEvent.click(screen.getByRole('button', { name: 'Create a set' }))
    fireEvent.change(screen.getByLabelText('Set title'), { target: { value: 'Pasted review' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add question' }))
    expect(screen.getByLabelText('Question 2')).toHaveFocus()
    fireEvent.click(screen.getByRole('button', { name: 'Remove question 2' }))
    expect(screen.getByLabelText('Question 1')).toHaveFocus()
    fireEvent.click(screen.getByText('Paste several questions'))
    fireEvent.change(screen.getByLabelText('Questions to paste'), { target: { value: 'First question | First answer\nIncomplete' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add pasted questions' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Line 2')
    expect(screen.getByLabelText('Question 1')).toHaveValue('')
    expect(screen.queryByLabelText('Question 2')).not.toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Questions to paste'), { target: { value: 'First question | First answer\nSecond question\tSecond answer' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add pasted questions' }))
    expect(screen.getByLabelText('Question 1')).toHaveFocus()
    expect(screen.getByLabelText('Answer 2')).toHaveValue('Second answer')
    expect(screen.getByLabelText('Questions to paste')).toHaveValue('')
    fireEvent.click(screen.getByRole('button', { name: 'Save set' }))
    expect(screen.getByRole('article', { name: 'Pasted review' })).toHaveTextContent('2 questions')
  })

  it('keeps study untimed and hides the answer until the student chooses to reveal it', () => {
    vi.useFakeTimers()
    render(<StudyApp />)
    createSet('Take your time', [CARDS[0]!])
    startSet('Take your time')
    expect(screen.getByRole('heading', { name: CARDS[0]!.question })).toHaveFocus()
    expect(screen.queryByText('Saturn')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Got it' })).not.toBeInTheDocument()
    expect(screen.queryByRole('timer')).not.toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Your answer'), { target: { value: 'I am still thinking' } })
    act(() => { vi.advanceTimersByTime(60 * 60 * 1000) })
    expect(screen.getByText(CARDS[0]!.question)).toBeVisible()
    expect(screen.getByLabelText('Your answer')).toHaveValue('I am still thinking')
    expect(screen.queryByText('Saturn')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Show answer' }))
    expect(screen.getByText('Saturn')).toBeVisible()
    expect(screen.getByRole('heading', { name: 'Answer' })).toHaveFocus()
    expect(screen.getByRole('button', { name: 'Study again' })).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Got it' }))
    expect(screen.getByRole('heading', { name: 'Session complete' })).toHaveFocus()
  })

  it('revisits only difficult cards and remembers the rating across reopening', () => {
    let page = render(<StudyApp />)
    createSet()
    startSet()
    expect(screen.getByText(CARDS[0]!.question)).toBeVisible()
    revealAndRate('Got it')
    expect(screen.getByText(CARDS[1]!.question)).toBeVisible()
    revealAndRate('Study again')
    expect(screen.getByRole('heading', { name: 'Session complete' })).toBeVisible()
    page.unmount()
    page = render(<StudyApp />)

    startSet('My science revision', 'Review difficult')
    expect(screen.getByText(CARDS[1]!.question)).toBeVisible()
    expect(screen.queryByText(CARDS[0]!.question)).not.toBeInTheDocument()
    revealAndRate('Got it')
    expect(screen.getByRole('heading', { name: 'Session complete' })).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: /Back to my sets/ }))
    expect(within(screen.getByRole('article', { name: 'My science revision' })).getByRole('button', { name: 'Review difficult' })).toBeDisabled()
    page.unmount()
  })

  it('keeps the saved set when an edited draft is cancelled', () => {
    render(<StudyApp />)
    createSet()
    fireEvent.click(within(screen.getByRole('article', { name: 'My science revision' })).getByRole('button', { name: 'Edit' }))
    fireEvent.change(screen.getByLabelText('Set title'), { target: { value: 'Unfinished title' } })
    vi.mocked(window.confirm).mockReturnValueOnce(false)
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.getByLabelText('Set title')).toHaveValue('Unfinished title')

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.getByRole('article', { name: 'My science revision' })).toBeVisible()
    expect(screen.queryByRole('article', { name: 'Unfinished title' })).not.toBeInTheDocument()
  })

  it('does not alter the existing practice game or its Home preference', () => {
    const savedGame = '{"preserved":"existing practice game"}'
    localStorage.setItem('offbeat.attempt.v1', savedGame)
    sessionStorage.setItem('offbeat.at-home.v1', '1')
    render(<StudyApp />)
    createSet('Independent revision', [CARDS[0]!])
    startSet('Independent revision')
    revealAndRate('Study again')
    expect(localStorage.getItem('offbeat.attempt.v1')).toBe(savedGame)
    expect(sessionStorage.getItem('offbeat.at-home.v1')).toBe('1')
  })

  it.each([
    '{"this is":"unfinished JSON"',
    JSON.stringify({ format: 'offbeat-study', version: 1, set: { title: 'Broken import', cards: [
      { question: 'Complete first card', answer: 'A valid answer', rating: 'new' },
      { question: 'Incomplete second card', rating: 'new' },
    ] } }),
  ])('rejects an invalid import without replacing or partly adding to the saved library (%#)', async (contents) => {
    render(<StudyApp />)
    createSet()
    const beforeImport = localStorage.getItem('offbeat.study.v1')
    await importFile(contents)

    expect(screen.getByRole('article', { name: 'My science revision' })).toBeVisible()
    expect(screen.getAllByRole('article')).toHaveLength(1)
    expect(screen.queryByRole('article', { name: 'Broken import' })).not.toBeInTheDocument()
    expect(localStorage.getItem('offbeat.study.v1')).toBe(beforeImport)
    expect(screen.getByRole('alert')).toHaveTextContent(/JSON|fields|answer|import/i)
  })

  it('imports a backup alongside existing sets and displays its content as plain text', async () => {
    render(<StudyApp />)
    createSet()
    await importFile(JSON.stringify({
      format: 'offbeat-study',
      version: 1,
      set: { title: 'HTML revision', cards: [
        { question: 'How do you write a paragraph element?', answer: '<p>Hello</p>', rating: 'again' },
      ] },
    }))

    expect(screen.getByRole('article', { name: 'My science revision' })).toBeVisible()
    expect(screen.getByRole('article', { name: 'HTML revision' })).toBeVisible()
    startSet('HTML revision', 'Review difficult')
    expect(screen.getByText('How do you write a paragraph element?')).toBeVisible()
    expect(screen.queryByText('<p>Hello</p>')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Show answer' }))
    expect(screen.getByText('<p>Hello</p>')).toBeVisible()
    expect(screen.queryByText('Hello', { exact: true })).not.toBeInTheDocument()
  })

  it('preserves both sets when two selected files finish reading in a different order', async () => {
    render(<StudyApp />)
    createSet()
    let finishFirst!: (value: string) => void
    const firstRead = new Promise<string>(resolve => { finishFirst = resolve })
    const first = new File(['pending'], 'first.json', { type: 'application/json' })
    Object.defineProperty(first, 'text', { value: () => firstRead })
    fireEvent.change(screen.getByLabelText('Import a set'), { target: { files: [first] } })

    const backup = (title: string) => JSON.stringify({
      format: 'offbeat-study', version: 1,
      set: { title, cards: [{ question: 'A question', answer: 'An answer', rating: 'new' }] },
    })
    await importFile(backup('Second import'))
    expect(screen.getByRole('article', { name: 'Second import' })).toBeVisible()
    await act(async () => { finishFirst(backup('First import')) })

    expect(screen.getByRole('article', { name: 'My science revision' })).toBeVisible()
    expect(screen.getByRole('article', { name: 'First import' })).toBeVisible()
    expect(screen.getByRole('article', { name: 'Second import' })).toBeVisible()
    expect(screen.getAllByRole('article')).toHaveLength(3)
  })

  it('allows creating and studying in memory when browser storage is blocked', () => {
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => { throw new Error('Storage blocked') })
    render(<StudyApp />)
    expect(screen.getByText(/cannot access saved study sets/i)).toBeVisible()
    createSet('Temporary revision', [CARDS[0]!])
    startSet('Temporary revision')
    expect(screen.getByText(CARDS[0]!.question)).toBeVisible()
    revealAndRate('Got it')
    expect(screen.getByRole('heading', { name: 'Session complete' })).toBeVisible()
  })

  it('preserves unreadable saved data while allowing a temporary set', () => {
    const unreadable = '{"version":99,"sets":[]}'
    localStorage.setItem('offbeat.study.v1', unreadable)
    render(<StudyApp />)
    expect(screen.getByRole('status')).toHaveTextContent(/saved study library could not be read/i)
    createSet('Temporary set', [CARDS[0]!])
    expect(screen.getByRole('article', { name: 'Temporary set' })).toBeVisible()
    expect(localStorage.getItem('offbeat.study.v1')).toBe(unreadable)
    expect(screen.getByRole('status')).toHaveTextContent(/Download your sets before leaving/i)
  })

  it('does not overwrite another tab\'s saved changes with an older local edit', () => {
    render(<StudyApp />)
    createSet()
    fireEvent.click(within(screen.getByRole('article', { name: 'My science revision' })).getByRole('button', { name: 'Edit' }))
    fireEvent.change(screen.getByLabelText('Set title'), { target: { value: 'My local edit' } })
    const newerSave = localStorage.getItem('offbeat.study.v1')!.replace('My science revision', 'Another tab edit')
    localStorage.setItem('offbeat.study.v1', newerSave)
    fireEvent.click(screen.getByRole('button', { name: 'Save set' }))

    expect(localStorage.getItem('offbeat.study.v1')).toBe(newerSave)
    expect(screen.getByRole('article', { name: 'My local edit' })).toBeVisible()
    expect(screen.getByRole('status')).toHaveTextContent(/Another tab changed your saved sets/i)
    expect(screen.getByRole('status')).toHaveTextContent(/Download your sets before leaving/i)
  })
})
