import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties, ChangeEvent, FormEvent, KeyboardEvent, ReactNode } from 'react'
import { LESSON } from '../../content'
import { ROUND_MS, isTypoCorrection, totalPoints } from '../../engine'
import type { AttemptState, QuestionFile, RoundState } from '../../engine'
import { DepthReadout } from '../components/DepthReadout'
import { DiveLog } from '../components/DiveLog'
import { DiveWindow } from '../components/dive/DiveWindow'
import { HomeButton } from '../components/HomeButton'
import { ResultCard } from '../components/ResultCard'
import { ScoreLine } from '../components/ScoreLine'
import { Timer, bandFor } from '../components/Timer'
import { COUNT_MS, DIVE_MS, METRES_PER_POINT, depthFor, slotsKey, stopDepthsKey, stopsKey } from '../depth'
import { cssVars } from '../css'
import { stripFormatChars } from '../input'
import { carryFor, readLanding, recordLanding } from '../landing'
import type { GameActions, RetryResult } from '../useAttempt'
import { useReducedMotion } from '../useReducedMotion'

/** Longest answer the input accepts. Whatever is submitted is kept in full by the engine. */
export const ANSWER_MAX_LENGTH = 120

/**
 * A Next activation this soon after the result appeared is ignored. The button takes
 * focus as soon as the result renders, so a second Enter (or a double tap) arriving a
 * few hundred milliseconds after the first would otherwise advance past the result
 * before the player has seen it. Next is not disabled for this, so focus still lands on it.
 */
export const NEXT_GUARD_MS = 300

/** Shown when Enter is pressed on an empty or whitespace-only box: Submit is disabled, so nothing was sent. */
export const EMPTY_BOX_HINT = 'Type an answer, or skip this round.'

interface RoundScreenProps {
  attempt: AttemptState
  round: RoundState
  question: QuestionFile
  remainingMs: number
  retry: RetryResult | null
  notice: ReactNode
  actions: GameActions
}

/**
 * One round: the HUD, the prompt, and the stage with the timer, the answer form and Submit;
 * then, in the same two rows, the result card and a single Next in Submit's place. The dive
 * window follows. Mounted with a key per round, so local state resets.
 */
export function RoundScreen({ attempt, round, question, remainingMs, retry, notice, actions }: RoundScreenProps) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  // The empty-box hint (Enter with nothing to send); cleared by typing and by the engine's next hint.
  const [nudge, setNudge] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const nextRef = useRef<HTMLButtonElement>(null)
  // Epoch ms at which the result was rendered; Next ignores activations within NEXT_GUARD_MS of it.
  const resultShownAt = useRef<number | null>(null)

  const finalized = round.status === 'finalized'
  // A pending round is displayed for one render before the adapter starts its clock;
  // the form (and its timer) appears once the engine has set the deadline.
  const active = round.status === 'active'
  const isLast = round.index === attempt.rounds.length - 1

  // The dive (docs/UI_BRIEF.md 3.6, 6.12). Depth is the engine's total times 10 m. A round that
  // finalizes while this screen is mounted is a landing: the window descends by round.points
  // (or Bobbin shrugs on zero). A reload onto a finalized round mounts at the final depth.
  const total = totalPoints(attempt)
  const depthM = depthFor(total)
  const [mountedLive] = useState(() => round.status !== 'finalized')
  const landing = finalized && mountedLive ? (round.points > 0 ? 'scored' : 'held') : 'none'
  const scored = landing === 'scored'
  const tier = scored ? round.tier : null
  const baseM = scored ? depthM - round.points * METRES_PER_POINT : depthM
  // One more for every hint shown in this round: Bobbin glances up at each.
  const [glance, setGlance] = useState(0)

  // The carry (3.6): a descent still playing when Next was pressed finishes in this window. Read
  // once, only when this screen mounts live; reduced motion, a reload and Resume never carry. The
  // three primitives it yields are fixed for the window's life, so memo still skips every tick.
  const reduced = useReducedMotion()
  const [carry] = useState(() =>
    mountedLive
      ? carryFor(readLanding(), { attemptId: attempt.id, roundIndex: round.index, now: performance.now(), motion: !reduced })
      : null,
  )
  const carried = carry !== null && landing === 'none' ? carry : null
  // Record this round's landing for the next round, within a frame of the commit that starts the descent.
  useLayoutEffect(() => {
    if (landing === 'scored' && round.tier !== null) {
      recordLanding({ attemptId: attempt.id, roundIndex: round.index, fromM: baseM, toM: depthM, tier: round.tier, at: performance.now() })
    } else if (landing === 'held') {
      recordLanding(null)
    }
    // Keyed on the landing only: it changes once per round, on the commit that finalizes it.
  }, [landing])

  // The input takes focus when the round starts; Next takes it when the result appears.
  useEffect(() => {
    if (active) inputRef.current?.focus()
  }, [active])
  useEffect(() => {
    if (!finalized) return
    resultShownAt.current = Date.now()
    nextRef.current?.focus()
  }, [finalized])

  // A non-finalizing submission leaves the text in place, selected, ready to refine.
  // Its hint replaces an empty-box hint shown earlier (the most recent message wins).
  useEffect(() => {
    setBusy(false)
    setNudge(null)
    if (retry === null) return
    setGlance((g) => g + 1)
    const input = inputRef.current
    if (input === null) return
    input.focus()
    if (retry.kind === 'ambiguous') input.select()
  }, [retry])

  // Invisible format characters never count as content. Submit stays enabled for visible
  // text with no letter or digit (a lone "&", "..."), which the adapter hands to the engine
  // as empty so the player gets the hint below instead of losing the round.
  const blank = stripFormatChars(text).trim() === ''
  // While a submission is in flight the form ignores another one, but Submit keeps its face: a
  // hint answers within a frame, and dropping to the disabled outline and back made it blink.
  const canSubmit = active && !busy && !blank

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!canSubmit) return
    setBusy(true)
    actions.submit(text)
  }

  const onChange = (event: ChangeEvent<HTMLInputElement>) => {
    const value = event.target.value
    setText(value)
    if (nudge !== null && stripFormatChars(value).trim() !== '') setNudge(null)
  }

  // Enter on an empty or whitespace-only box: Submit is disabled, so the browser never
  // submits the form and nothing would happen. Say so in the hint region instead. The
  // round is untouched; nothing reaches the engine.
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing || !blank) return
    event.preventDefault()
    setNudge(EMPTY_BOX_HINT)
    setGlance((g) => g + 1)
  }

  const onNext = () => {
    const shownAt = resultShownAt.current
    if (shownAt !== null && Date.now() - shownAt < NEXT_GUARD_MS) return
    actions.next()
  }

  const engineHint = retry === null ? null : retry.kind === 'ambiguous' ? retry.hint : 'Use letters or numbers in your answer.'
  const hint = nudge ?? engineHint

  return (
    <>
      {!LESSON && (
        <nav className="game-nav" aria-label="Game navigation">
          <HomeButton onHome={actions.home} />
        </nav>
      )}
      {/* The HUD (4.2): 56 px (48 compact) at the default text size, taller with enlarged text. Plain text, no live
          region: the round, the running score, the depth with its zone word, and the dive log. */}
      <header className="hud">
        <p className="round-counter" data-testid="round-counter">
          Round {round.index + 1} of {attempt.rounds.length}
        </p>
        <div className="hud__log">
          <ScoreLine total={total} delta={scored ? round.points : 0} durationMs={scored && tier !== null ? COUNT_MS[tier] : 0} />
          {/* The round screen's one role="img": a primitive slots string, so a clock tick never re-renders it. */}
          <DiveLog slots={slotsKey(attempt.rounds, active ? round.index : null)} />
        </div>
        {/* A carried window that has not landed continues the previous round's count where it was (3.6 step 6). */}
        <DepthReadout
          depthM={depthM}
          deltaM={scored ? round.points * METRES_PER_POINT : carried !== null ? carried.toM - carried.fromM : 0}
          durationMs={scored && tier !== null ? DIVE_MS[tier] : carried !== null ? DIVE_MS[carried.tier] : 0}
          skipMs={carried !== null ? Math.round(carried.elapsedMs) : 0}
        />
      </header>
      <main className="round">
        {/* The input describes itself with the prompt, so focus landing in the field reads the question.
            The heading only ever takes focus programmatically (dismissing a notice), hence no focus ring. */}
        <h1 className="prompt no-ring" id="prompt" data-testid="prompt" tabIndex={-1}>
          {question.prompt}
        </h1>

        {/* The stage (4.3): two rows shared by the form and the result. The form is transparent to
            the grid (display: contents); the timer row and hint track fill row 1, Submit and Skip
            row 2. On the result the card fills row 1 and Next takes Submit's place in row 2. */}
        <div className="stage">
          {active ? (
            <form className="answer" onSubmit={onSubmit} noValidate>
              <div className="answer__top">
                <div className="answer__row">
                  <Timer remainingMs={remainingMs} />
                  <label htmlFor="answer-input" className="visually-hidden">
                    Your answer
                  </label>
                  {/* The fuse: a line inside the box that shortens with the time left, banded with the timer. */}
                  <div className="answer__input-wrap" data-band={bandFor(remainingMs)} style={fuse(remainingMs)}>
                    <input
                      ref={inputRef}
                      id="answer-input"
                      className="answer__input"
                      data-testid="answer-input"
                      type="text"
                      value={text}
                      onChange={onChange}
                      onKeyDown={onKeyDown}
                      maxLength={ANSWER_MAX_LENGTH}
                      placeholder="Type one answer"
                      autoFocus
                      autoComplete="off"
                      autoCorrect="off"
                      autoCapitalize="off"
                      spellCheck={false}
                      enterKeyHint="send"
                      aria-describedby="prompt answer-hint"
                    />
                  </div>
                </div>
                <div id="answer-hint" className="hint-region" aria-live="polite">
                  {hint !== null ? (
                    <p className="hint" data-testid="hint">
                      {hint}
                    </p>
                  ) : null}
                </div>
              </div>
              <div className="answer__actions">
                <button type="submit" className="btn btn--primary" data-testid="submit" disabled={blank}>
                  Submit
                </button>
                <button type="button" className="btn btn--text" data-testid="skip" onClick={actions.skip}>
                  Skip
                </button>
              </div>
            </form>
          ) : null}

          <div className="result-region" aria-live="polite" aria-atomic="true">
            {finalized ? (
              <ResultCard round={round} depthM={depthM} counting={scored} corrected={isTypoCorrection(round, question)} />
            ) : null}
          </div>
          {finalized ? (
            <div className="result-actions">
              <button ref={nextRef} type="button" className="btn btn--primary" data-testid="next" onClick={onNext}>
                {isLast ? 'See results' : 'Next'}
              </button>
            </div>
          ) : null}
        </div>
        {notice}
        {/* The window's layout box, last in main after the notice: never behind or between the controls (3.4).
            Every prop is a primitive, so the 250 ms clock ticks never re-render the window (6.13). */}
        <div className="dive-wrap">
          <DiveWindow
            mode="round"
            baseM={baseM}
            depthM={depthM}
            stops={stopsKey(attempt.rounds)}
            stopsM={stopDepthsKey(attempt.rounds)}
            landing={landing}
            tier={tier}
            glance={glance}
            watching={active && !blank}
            band={active ? bandFor(remainingMs) : 'calm'}
            carryM={carry !== null ? carry.toM - carry.fromM : 0}
            carryTier={carry !== null ? carry.tier : null}
            carryElapsed={carry !== null ? Math.round(carry.elapsedMs) : 0}
          />
        </div>
      </main>
    </>
  )
}

/** The fuse's length, the share of the round left (the engine's remainingMs over ROUND_MS). */
function fuse(remainingMs: number): CSSProperties {
  return cssVars({ '--t': Math.min(1, Math.max(0, remainingMs / ROUND_MS)) })
}
