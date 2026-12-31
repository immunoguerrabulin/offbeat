import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import {
  exportSet, importSet, loadLibrary, makeId, MAX_CARDS, MAX_FILE_BYTES, MAX_SETS,
  MAX_TEXT, MAX_TITLE, parseLibrary, parsePastedCards, saveLibrary, STORAGE_KEY,
} from './model'
import type { StudyCard, StudyLibrary, StudySet } from './model'

const TEMPORARY = 'Changes are kept for this visit only. Download your sets before leaving.'
const messageOf = (error: unknown) => error instanceof Error ? error.message : 'Something went wrong. Please try again.'
const blankCard = (): StudyCard => ({ id: makeId(), question: '', answer: '', rating: 'new' })

function rawSaved(): string | null | undefined {
  try { return window.localStorage.getItem(STORAGE_KEY) } catch { return undefined }
}

function download(set: StudySet) {
  const blob = new Blob([exportSet(set)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = (set.title.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').slice(0, 70) || 'study-set') + '.offbeat.json'
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000)
}

interface Session { setId: string; cards: StudyCard[]; key: number }

/** Personal study data is independent of timed games and is never sent to a server. */
export default function StudyApp() {
  const [initial] = useState(loadLibrary)
  const [library, setLibrary] = useState(initial.library)
  const latestLibrary = useRef(initial.library)
  const [storageWarning, setStorageWarning] = useState(initial.error ? `${initial.error} ${TEMPORARY}` : '')
  const [error, setError] = useState('')
  const [editor, setEditor] = useState<StudySet | null>(null)
  const [dirty, setDirty] = useState(false)
  const dirtyRef = useRef(dirty)
  dirtyRef.current = dirty
  const [session, setSession] = useState<Session | null>(null)
  const stored = useRef(rawSaved())
  const blocked = useRef(initial.error !== null)
  const sessionKey = useRef(0)
  const heading = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    if (!editor && !session) {
      document.title = 'Your study sets - Offbeat'
      heading.current?.focus()
    }
  }, [editor, session])

  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => {
      if (dirtyRef.current) { event.preventDefault(); event.returnValue = '' }
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  function persist(next: StudyLibrary) {
    // Never replace an unreadable save or another tab's newer work with a stale copy.
    if (!blocked.current && rawSaved() !== stored.current) {
      blocked.current = true
      setStorageWarning(`Another tab changed your saved sets. Reload to see those changes. ${TEMPORARY}`)
    }
    if (!blocked.current) {
      if (saveLibrary(next)) stored.current = rawSaved()
      else {
        blocked.current = true
        setStorageWarning(`This browser could not save your sets. ${TEMPORARY}`)
      }
    }
    latestLibrary.current = next
    setLibrary(next)
  }

  function backToLibrary() {
    if (dirty && !window.confirm('Discard your unsaved changes?')) return
    setDirty(false)
    setEditor(null)
    setSession(null)
    setError('')
  }

  function start(set: StudySet, difficult = false) {
    const cards = set.cards.filter(card => !difficult || card.rating === 'again')
    if (!cards.length) return
    setError('')
    setSession({ setId: set.id, cards, key: ++sessionKey.current })
  }

  function saveSet(set: StudySet) {
    const sets = library.sets.some(item => item.id === set.id)
      ? library.sets.map(item => item.id === set.id ? set : item)
      : [...library.sets, set]
    try {
      persist(parseLibrary(JSON.stringify({ version: 1, sets })))
      setDirty(false)
      setEditor(null)
      setError('')
    } catch (error) { setError(messageOf(error)) }
  }

  async function openFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    try {
      if (library.sets.length >= MAX_SETS) throw new Error(`You can keep up to ${MAX_SETS} sets. Download and remove a set before importing another.`)
      if (file.size > MAX_FILE_BYTES) throw new Error('Choose an Offbeat study set smaller than 5 MB.')
      const set = importSet(await file.text())
      const latest = latestLibrary.current
      if (latest.sets.length >= MAX_SETS) throw new Error(`You can keep up to ${MAX_SETS} sets. Download and remove a set before importing another.`)
      persist({ ...latest, sets: [...latest.sets, set] })
      setError('')
    } catch (error) { setError(messageOf(error)) }
  }

  function downloadSet(set: StudySet) {
    try { download(set); setError('') } catch (error) { setError(messageOf(error)) }
  }

  const currentSet = session ? library.sets.find(set => set.id === session.setId) : undefined

  return (
    <div className="study-app">
      <nav className="study-nav" aria-label="Study navigation">
        <a href="../" onClick={event => {
          if (dirty && !window.confirm('Discard your unsaved changes?')) { event.preventDefault(); return }
          dirtyRef.current = false
          // A saved timed game must not bypass the welcome screen on the way home.
          try { sessionStorage.setItem('offbeat.at-home.v1', '1') } catch { /* Navigation still works. */ }
        }}><span aria-hidden="true">←</span> Offbeat home</a>
        <span>Offbeat / Study</span>
      </nav>
      {storageWarning && <p className="study-notice" role="status">{storageWarning}</p>}
      {error && <p className="study-notice" role="alert">{error}</p>}
      {editor ? (
        <SetEditor key={editor.id} original={editor} onSave={saveSet} onCancel={backToLibrary} onDirty={setDirty} />
      ) : session && currentSet ? (
        <StudySession key={session.key} set={currentSet} cards={session.cards}
          onRate={(id, rating) => persist({ ...library, sets: library.sets.map(set => set.id === currentSet.id
            ? { ...set, cards: set.cards.map(card => card.id === id ? { ...card, rating } : card) } : set) })}
          onBack={backToLibrary} onRestart={difficult => start(currentSet, difficult)} />
      ) : (
        <main>
          <header className="study-heading">
            <p className="study-eyebrow">Your pace. Your questions.</p>
            <h1 ref={heading} tabIndex={-1}>Your study sets</h1>
            <p>Make a set, try each question, then reveal the answer. Revisit what needs more practice. No timer or account.</p>
          </header>
          <div className="study-actions">
            <button className="btn btn--primary" type="button" disabled={library.sets.length >= MAX_SETS}
              onClick={() => { setError(''); setEditor({ id: makeId(), title: '', cards: [blankCard()] }) }}>Create a set</button>
            <label className="btn btn--secondary study-file">
              Import a set
              <input type="file" accept=".json,application/json" onChange={event => { void openFile(event) }} />
            </label>
          </div>
          {library.sets.length === 0 && (
            <section className="study-empty">
              <h2>Start with something you want to remember</h2>
              <p>Add questions one at a time, or paste a list of questions and answers. One card is enough to begin.</p>
              <p>Already have a downloaded Offbeat study set? Choose <strong>Import a set</strong>.</p>
            </section>
          )}
          <div className="study-library">
            {library.sets.map(set => {
              const difficult = set.cards.filter(card => card.rating === 'again').length
              const known = set.cards.filter(card => card.rating === 'known').length
              return (
                <article className="study-set" key={set.id} aria-labelledby={`set-${set.id}`}>
                  <h2 id={`set-${set.id}`}>{set.title}</h2>
                  <p className="study-meta">{set.cards.length} {set.cards.length === 1 ? 'question' : 'questions'} · {known} got it · {difficult} to revisit</p>
                  <div className="study-actions">
                    <button className="btn btn--primary" type="button" onClick={() => start(set)}>Study all</button>
                    <button className="btn btn--secondary" type="button" disabled={!difficult} onClick={() => start(set, true)}>Review difficult</button>
                  </div>
                  <div className="study-actions study-actions--quiet">
                    <button className="btn btn--text" type="button" onClick={() => { setError(''); setEditor(set) }}>Edit</button>
                    <button className="btn btn--text" type="button" onClick={() => downloadSet(set)}>Download</button>
                    <button className="btn btn--text" type="button" onClick={() => {
                      if (window.confirm(`Delete “${set.title}” from this browser? Download a copy first if you want to keep it.`)) {
                        persist({ ...library, sets: library.sets.filter(item => item.id !== set.id) })
                      }
                    }}>Delete</button>
                  </div>
                </article>
              )
            })}
          </div>
          <p className="study-footnote">{storageWarning ? 'Sets are available for this visit.' : 'Sets and review progress are saved in this browser.'} Your questions are not uploaded. Download a copy to keep it or use another device; clearing browser data removes saved sets.</p>
        </main>
      )}
      <footer className="study-footer"><a href="../teacher-kit/">Teacher Kit</a><a href="../earth-space/">Earth and Space Science games</a><a href="../LICENSE.txt">License</a></footer>
    </div>
  )
}

function SetEditor({ original, onSave, onCancel, onDirty }: {
  original: StudySet; onSave: (set: StudySet) => void; onCancel: () => void; onDirty: (dirty: boolean) => void
}) {
  const [title, setTitle] = useState(original.title)
  const [cards, setCards] = useState(original.cards)
  const [pasted, setPasted] = useState('')
  const [error, setError] = useState('')
  const [pasteStatus, setPasteStatus] = useState('')
  const heading = useRef<HTMLHeadingElement>(null)
  const focusCard = useRef<string | null>(null)
  const dirty = title !== original.title || JSON.stringify(cards) !== JSON.stringify(original.cards) || pasted.trim() !== ''
  useEffect(() => { onDirty(dirty) }, [dirty, onDirty])
  useEffect(() => {
    document.title = 'Edit study set - Offbeat'
    heading.current?.focus()
  }, [])
  useEffect(() => {
    if (focusCard.current) {
      document.getElementById(`question-${focusCard.current}`)?.focus()
      focusCard.current = null
    }
  }, [cards])

  function change(id: string, key: 'question' | 'answer', value: string) {
    setCards(cards => cards.map(card => card.id === id ? { ...card, [key]: value } : card))
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    if (pasted.trim()) { setError('Choose Add pasted questions before saving, or clear the paste box.'); return }
    try {
      const next = { ...original, title, cards: cards.map(card => {
        const before = original.cards.find(item => item.id === card.id)
        return { ...card, rating: before && before.question === card.question.trim() && before.answer === card.answer.trim() ? before.rating : 'new' }
      }) }
      const checked = parseLibrary(JSON.stringify({ version: 1, sets: [next] })).sets[0]!
      setError('')
      onSave(checked)
    } catch (error) { setError(messageOf(error)) }
  }

  return (
    <main>
      <header className="study-heading">
        <h1 ref={heading} tabIndex={-1}>{original.title ? 'Edit your set' : 'Create a study set'}</h1>
        <p>Write the question on one side and the answer on the other. Use your own words, short answers or explanations.</p>
      </header>
      <form onSubmit={submit}>
        <label className="study-field">Set title<input required maxLength={MAX_TITLE} value={title} onChange={event => setTitle(event.target.value)} placeholder="e.g. My biology review" /></label>
        <details className="study-paste">
          <summary>Paste several questions</summary>
          <p>One question and answer per line, separated by a vertical bar (<code>|</code>) or a tab. You can paste two columns from a spreadsheet without its header.</p>
          <label className="study-field">Questions to paste<textarea rows={5} value={pasted} onChange={event => setPasted(event.target.value)} placeholder={'What is the closest star to Earth? | The Sun\nWhat force keeps planets in orbit? | Gravity'} /></label>
          <button type="button" className="btn btn--secondary" onClick={() => {
            try {
              const added = parsePastedCards(pasted)
              const kept = cards.length === 1 && !cards[0]!.question.trim() && !cards[0]!.answer.trim() ? [] : cards
              if (kept.length + added.length > MAX_CARDS) throw new Error(`Keep each set to ${MAX_CARDS} questions or fewer.`)
              focusCard.current = added[0]!.id
              setCards([...kept, ...added]); setPasted(''); setError('')
              setPasteStatus(`Added ${added.length} ${added.length === 1 ? 'question' : 'questions'}. Review them below before saving.`)
            } catch (error) { setError(messageOf(error)) }
          }}>Add pasted questions</button>
          <p role="status">{pasteStatus}</p>
        </details>
        <p className="study-meta">{cards.length} of {MAX_CARDS} questions · up to {MAX_TEXT.toLocaleString('en-US')} characters per side</p>
        <div className="study-edit-cards">
          {cards.map((card, index) => (
            <fieldset className="study-edit-card" key={card.id}>
              <legend>Card {index + 1}</legend>
              <div className="study-field"><label htmlFor={`question-${card.id}`}>Question {index + 1}</label><textarea id={`question-${card.id}`} required rows={2} maxLength={MAX_TEXT} value={card.question} onChange={event => change(card.id, 'question', event.target.value)} /></div>
              <div className="study-field"><label htmlFor={`answer-${card.id}`}>Answer {index + 1}</label><textarea id={`answer-${card.id}`} required rows={3} maxLength={MAX_TEXT} value={card.answer} onChange={event => change(card.id, 'answer', event.target.value)} /></div>
              <button className="btn btn--text" type="button" aria-label={`Remove question ${index + 1}`} disabled={cards.length === 1} onClick={() => {
                focusCard.current = (cards[index + 1] ?? cards[index - 1])?.id ?? null
                setCards(cards.filter(item => item.id !== card.id))
              }}>Remove question</button>
            </fieldset>
          ))}
        </div>
        <button className="btn btn--secondary" type="button" disabled={cards.length >= MAX_CARDS} onClick={() => {
          const card = blankCard()
          focusCard.current = card.id
          setCards([...cards, card])
        }}>Add question</button>
        {error && <p className="study-notice" role="alert">{error}</p>}
        <div className="study-actions study-save">
          <button className="btn btn--primary" type="submit">Save set</button>
          <button className="btn btn--text" type="button" onClick={onCancel}>Cancel</button>
          {dirty && <span className="study-meta">Unsaved changes</span>}
        </div>
      </form>
    </main>
  )
}

function StudySession({ set, cards, onRate, onBack, onRestart }: {
  set: StudySet; cards: StudyCard[]; onRate: (id: string, rating: 'known' | 'again') => void
  onBack: () => void; onRestart: (difficult: boolean) => void
}) {
  const [index, setIndex] = useState(0)
  const [revealed, setRevealed] = useState(false)
  const [answer, setAnswer] = useState('')
  const [known, setKnown] = useState(0)
  const heading = useRef<HTMLHeadingElement>(null)
  const answerHeading = useRef<HTMLHeadingElement>(null)
  const card = cards[index]
  const difficult = set.cards.filter(card => card.rating === 'again').length
  useEffect(() => {
    document.title = `${card ? 'Study' : 'Session complete'} · ${set.title} - Offbeat`
    heading.current?.focus()
  }, [index, card, set.title])
  useEffect(() => { if (revealed) answerHeading.current?.focus() }, [revealed])

  function rate(rating: 'known' | 'again') {
    if (!card || !revealed) return
    onRate(card.id, rating)
    if (rating === 'known') setKnown(count => count + 1)
    setIndex(index + 1); setRevealed(false); setAnswer('')
  }

  return (
    <main>
      <button className="btn btn--text study-back" type="button" onClick={onBack}><span aria-hidden="true">←</span> Back to my sets</button>
      {card ? (
        <>
          <header className="study-heading">
            <h1>{set.title}</h1>
            <p className="study-meta">Question {index + 1} of {cards.length} · Untimed study</p>
            <progress value={index} max={cards.length} aria-label="Questions reviewed" />
          </header>
          <section className="study-flashcard" aria-labelledby="study-question">
            <p className="study-eyebrow">Think it through</p>
            <h2 id="study-question" ref={heading} tabIndex={-1}>{card.question}</h2>
            <label className="study-field">Your answer<textarea rows={3} value={answer} onChange={event => setAnswer(event.target.value)} placeholder="Try recalling it before you reveal the answer (optional)." /></label>
            {!revealed ? <button className="btn btn--primary" type="button" onClick={() => setRevealed(true)}>Show answer</button> : (
              <div className="study-reveal">
                <h3 ref={answerHeading} tabIndex={-1}>Answer</h3>
                <p className="study-answer">{card.answer}</p>
                <p className="study-meta">Compare with your answer, then choose how it went. You decide; there is no automatic grading.</p>
                <div className="study-actions">
                  <button className="btn btn--secondary" type="button" onClick={() => rate('again')}>Study again</button>
                  <button className="btn btn--primary" type="button" onClick={() => rate('known')}>Got it</button>
                </div>
              </div>
            )}
          </section>
        </>
      ) : (
        <section className="study-complete">
          <p className="study-eyebrow">A little further along</p>
          <h1 ref={heading} tabIndex={-1}>Session complete</h1>
          <p>You reviewed {cards.length} {cards.length === 1 ? 'question' : 'questions'}: {known} got it, {cards.length - known} to study again.</p>
          <p>{difficult ? `${difficult} ${difficult === 1 ? 'question in this set needs' : 'questions in this set need'} another look.` : 'You have no questions marked for another look.'}</p>
          <div className="study-actions">
            <button className="btn btn--primary" type="button" disabled={!difficult} onClick={() => onRestart(true)}>Review difficult</button>
            <button className="btn btn--secondary" type="button" onClick={() => onRestart(false)}>Study all</button>
          </div>
        </section>
      )}
    </main>
  )
}
