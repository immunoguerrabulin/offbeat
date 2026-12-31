interface HomeButtonProps {
  onHome: () => void
}

/** Return to the welcome screen without discarding the saved game. */
export function HomeButton({ onHome }: HomeButtonProps) {
  return (
    <button type="button" className="btn btn--text home-button" data-testid="home" onClick={onHome}>
      <span aria-hidden="true">←</span> Home
    </button>
  )
}
