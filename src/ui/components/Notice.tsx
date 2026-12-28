import { useEffect, useState } from 'react'

interface NoticeProps {
  text: string
  onDismiss: () => void
}

/**
 * One-line message about saved state (content updated, saved game cleared, not saving).
 * The text is visible at once. The polite announcement beside it is filled one frame
 * later, because live regions announce changes, not the content they are born with.
 */
export function Notice({ text, onDismiss }: NoticeProps) {
  const [announced, setAnnounced] = useState('')
  useEffect(() => {
    const id = window.requestAnimationFrame(() => setAnnounced(text))
    return () => window.cancelAnimationFrame(id)
  }, [text])

  return (
    <>
      <div className="notice" data-testid="notice">
        <p className="notice__text">{text}</p>
        <button type="button" className="btn btn--text notice__dismiss" onClick={onDismiss}>
          Dismiss
        </button>
      </div>
      <span role="status" className="visually-hidden">
        {announced}
      </span>
    </>
  )
}
