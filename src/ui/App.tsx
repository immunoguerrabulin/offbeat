import { Component, createRef, useEffect } from 'react'
import type { ErrorInfo, ReactNode } from 'react'
import { LESSON, QUESTIONS_BY_ID } from '../content'
import { Notice } from './components/Notice'
import { RoundScreen } from './screens/RoundScreen'
import { StartScreen } from './screens/StartScreen'
import { SummaryScreen } from './screens/SummaryScreen'
import { clearAttempt } from './storage'
import { useAttempt } from './useAttempt'

export default function App() {
  return (
    <ErrorBoundary>
      <Game />
    </ErrorBoundary>
  )
}

/** Picks the screen from the attempt state; every rule behind it lives in the engine. */
function Game() {
  const game = useAttempt()
  const { attempt, round, view, notice, actions } = game

  // Dismissing unmounts the button that holds focus; the screen's heading takes it rather than <body>.
  const dismissNotice = () => {
    actions.dismissNotice()
    document.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true })
  }
  // Each screen places the notice inside its <main>: the round puts it under the answer
  // form, where it can never push the prompt, timer, input or Submit down.
  const noticeNode = notice !== null ? <Notice text={notice} onDismiss={dismissNotice} /> : null

  let screen: ReactNode
  let title: string
  if (attempt === null || round === null || view === 'start') {
    screen = <StartScreen attempt={attempt} round={round} notice={noticeNode} actions={actions} />
    title = 'Offbeat'
  } else if (attempt.status === 'complete') {
    screen = <SummaryScreen attempt={attempt} notice={noticeNode} actions={actions} />
    title = 'Results - Offbeat'
  } else {
    const question = QUESTIONS_BY_ID.get(round.questionId)
    if (question === undefined) throw new Error(`Unknown question id: ${round.questionId}`)
    screen = (
      <RoundScreen
        key={`${attempt.id}:${round.index}`}
        attempt={attempt}
        round={round}
        question={question}
        remainingMs={game.remainingMs}
        retry={game.retry}
        notice={noticeNode}
        actions={actions}
      />
    )
    title = `Round ${round.index + 1} of ${attempt.rounds.length} - Offbeat`
  }

  useEffect(() => {
    document.title = LESSON ? `${title} · ${LESSON.title}` : title
  }, [title])

  return <div className={LESSON ? 'app app--classroom' : 'app'}>{screen}</div>
}

interface ErrorBoundaryState {
  failed: boolean
}

/** The error screen's document title: the screen that crashed no longer sets one. */
export const ERROR_TITLE = 'Something went wrong - Offbeat'

/** Last line of defence: an unexpected error shows a way out that clears storage. */
export class ErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  override state: ErrorBoundaryState = { failed: false }

  private heading = createRef<HTMLHeadingElement>()

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { failed: true }
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Offbeat: unexpected error', error, info.componentStack)
  }

  // The control that held focus was unmounted with the crashed screen: the heading takes focus, so a
  // screen reader announces the new screen, and the title stops naming the screen that crashed.
  override componentDidMount(): void {
    if (this.state.failed) this.announceFailure()
  }

  override componentDidUpdate(_props: unknown, previous: ErrorBoundaryState): void {
    if (!previous.failed && this.state.failed) this.announceFailure()
  }

  private announceFailure(): void {
    document.title = ERROR_TITLE
    this.heading.current?.focus({ preventScroll: true })
  }

  private startOver = (): void => {
    clearAttempt()
    window.location.reload()
  }

  override render(): ReactNode {
    if (!this.state.failed) return this.props.children
    return (
      <div className="app">
        <main className="error">
          <h1 ref={this.heading} className="no-ring" tabIndex={-1}>
            Something went wrong
          </h1>
          <p>Your saved game may be damaged. Starting over clears it and reloads the page.</p>
          <button type="button" className="btn btn--primary" onClick={this.startOver}>
            Start over
          </button>
        </main>
      </div>
    )
  }
}
