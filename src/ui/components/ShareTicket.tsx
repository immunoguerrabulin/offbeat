import type { ReactNode } from 'react'

interface ShareTicketProps {
  /** buildShareText(attempt): three lines, rendered verbatim. */
  text: string
  /** The ticket's buttons: Copy results (ShareButton) and Play again. */
  children: ReactNode
}

/**
 * The engine's share text made physical (docs/UI_BRIEF.md 4.4, 6.11): a paper slip with its
 * three lines exactly as they paste (the title, "N pts" and the glyph line), then the buttons.
 * The slip is aria-hidden: it is a preview, and the recap carries the same information.
 */
export function ShareTicket({ text, children }: ShareTicketProps) {
  const [title = '', points = '', glyphs = ''] = text.split('\n')
  return (
    <div className="ticket">
      <div className="ticket__slip" aria-hidden="true">
        <p className="ticket__title">{title}</p>
        <p className="ticket__points">{points}</p>
        <p className="ticket__glyphs">{glyphs}</p>
      </div>
      <div className="ticket__actions">{children}</div>
    </div>
  )
}
