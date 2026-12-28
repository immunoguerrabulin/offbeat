// Runs before every test file (vitest.config.ts setupFiles).
//
// jsdom 31 implements window.matchMedia and answers prefers-reduced-motion with
// "no-preference". The interface brief (docs/UI_BRIEF.md 6.2) relies on the unit tests running
// without matchMedia, so that useReducedMotion() is true there and no count-up frame, sonar
// ring or timeout leaks into the fake-timer suites. Restore that environment. A test that wants
// motion installs its own window.matchMedia stub before rendering (useReducedMotion reads it
// lazily) and deletes it afterwards.
if (typeof window !== 'undefined') {
  delete (window as { matchMedia?: unknown }).matchMedia
}
