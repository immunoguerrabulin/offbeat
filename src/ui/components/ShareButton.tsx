import { useEffect, useRef, useState } from 'react'

interface ShareButtonProps {
  /** The engine's spoiler-free share text. */
  text: string
}

/**
 * idle: "Copy results". copied: "Copied", for COPIED_MS. fallback: the clipboard API was
 * missing or refused; the text is being revealed and the legacy command tried. failed:
 * that did not copy either, so the button says to select the revealed text.
 */
type CopyState = 'idle' | 'copied' | 'fallback' | 'failed'

const COPIED_MS = 2000
/** The button's text once nothing could copy; the status region announces it too. */
export const COPY_FAILED_LABEL = 'Copy failed. Select the text below'

/**
 * Copies the share text. When the clipboard API is missing or refuses, the text is
 * revealed in a read-only textarea, selected, and the legacy copy command is tried.
 */
export function ShareButton({ text }: ShareButtonProps) {
  const [state, setState] = useState<CopyState>('idle')
  const [showText, setShowText] = useState(false)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  // "Copied" shows for two seconds, then the button reads "Copy results" again.
  useEffect(() => {
    if (state !== 'copied') return
    const resetTimer = window.setTimeout(() => setState('idle'), COPIED_MS)
    return () => window.clearTimeout(resetTimer)
  }, [state])

  const copy = async () => {
    try {
      const clipboard = typeof navigator !== 'undefined' ? navigator.clipboard : undefined
      if (clipboard === undefined || typeof clipboard.writeText !== 'function') throw new Error('Clipboard API unavailable')
      await clipboard.writeText(text)
      setState('copied')
    } catch {
      setShowText(true)
      setState('fallback')
    }
  }

  // Fallback: select the revealed text and try the legacy command once. When that fails
  // as well, the button says so (and stays usable: a later click tries again).
  useEffect(() => {
    if (state !== 'fallback') return
    const area = textareaRef.current
    if (area === null) return
    area.focus({ preventScroll: true })
    area.select()
    let ok = false
    try {
      ok = typeof document.execCommand === 'function' && document.execCommand('copy')
    } catch {
      ok = false
    }
    setState(ok ? 'copied' : 'failed')
  }, [state])

  // Wait for the final button label to wrap before revealing the whole selection.
  useEffect(() => {
    if (state !== 'failed' && state !== 'copied') return
    const area = textareaRef.current
    if (area !== null && area === document.activeElement) area.scrollIntoView?.({ block: 'nearest' })
  }, [state])

  const label = state === 'copied' ? 'Copied' : state === 'failed' ? COPY_FAILED_LABEL : 'Copy results'
  const status = state === 'copied' ? 'Results copied to the clipboard.' : state === 'failed' ? `${COPY_FAILED_LABEL}.` : ''

  return (
    <div className="share">
      <button
        type="button"
        className="btn btn--primary"
        onClick={() => void copy()}
        data-testid="copy-results"
        aria-describedby="share-status"
      >
        {label}
      </button>
      <span id="share-status" className="visually-hidden" aria-live="polite">
        {status}
      </span>
      {showText ? (
        <label className="share__fallback">
          <span className="share__fallback-label">Select and copy your results:</span>
          <textarea
            ref={textareaRef}
            className="share__text"
            data-testid="share-text"
            readOnly
            rows={3}
            value={text}
            onFocus={(e) => e.currentTarget.select()}
          />
        </label>
      ) : null}
    </div>
  )
}
