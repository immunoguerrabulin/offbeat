import { truncateQuote } from '../labels'

interface TypoCorrectionProps {
  submittedText: string
  context: 'result' | 'recap'
}

/** The canonical answer already has its own line. Keep the player's spelling isolated from the label. */
export function TypoCorrection({ submittedText, context }: TypoCorrectionProps) {
  return (
    <p className="correction" data-testid={`${context}-correction`}>
      <strong>Typo corrected</strong> from <q><bdi>{truncateQuote(submittedText)}</bdi></q>
    </p>
  )
}
