import type { CSSProperties } from 'react'

/** Inline custom properties for a style prop (React's CSSProperties has no index signature for them). */
export const cssVars = (v: Record<string, string | number>): CSSProperties => v as CSSProperties
