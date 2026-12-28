import { useId } from 'react'

export type BobbinPose = 'idle' | 'dive' | 'cheer' | 'shrug' | 'carry-dive' | 'carry-cheer'

interface BobbinProps {
  /** Lamp on: from 1,000 m down, for the rest of the game. */
  lit: boolean
  pose: BobbinPose
  /** Hint count of the current round; each new value replays the glance (idle and carried poses only). */
  glance: number
  /** The answer box holds text: his pupils look up toward it (a held pose). */
  watch?: boolean
}

function classesFor(lit: boolean, pose: BobbinPose, watch: boolean): string {
  const cls = ['bobbin']
  if (lit) cls.push('bobbin--lit')
  if (pose === 'dive' || pose === 'cheer') cls.push('bobbin--dive')
  if (pose === 'cheer') cls.push('bobbin--cheer')
  if (pose === 'carry-dive' || pose === 'carry-cheer') cls.push('bobbin--carry-dive')
  if (pose === 'carry-cheer') cls.push('bobbin--carry-cheer')
  if (pose === 'shrug') cls.push('bobbin--shrug')
  if (watch) cls.push('bobbin--watch')
  return cls.join(' ')
}

/**
 * Bobbin, the brass bathysphere: src/ui/assets/bobbin.svg transcribed into JSX
 * (docs/UI_BRIEF.md 3.7, 6.9). Every named group of the drawing is a `bobbin__*` class
 * that the stylesheet animates with transform and opacity only; the resting style is the
 * idle, finished state. The drawing's idle bubbles and shrug bubble are drawn by the rig
 * around him, not here. No state and no effects: the pose and the lamp are classes, and
 * changing them never remounts the svg (the lamp's opacity transition depends on that).
 */
export function Bobbin({ lit, pose, glance, watch = false }: BobbinProps) {
  // Two Bobbins can share a page, so the gradient ids are per instance.
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const halo = `${uid}-halo`
  const cone = `${uid}-cone`
  const glanceOn = glance > 0 && (pose === 'idle' || pose === 'carry-dive' || pose === 'carry-cheer')
  return (
    <svg className={classesFor(lit, pose, watch)} viewBox="0 0 120 120" overflow="visible" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id={halo} gradientUnits="userSpaceOnUse" cx="24" cy="52" r="16">
          <stop offset="0" stopColor="#fff3bf" stopOpacity="1" />
          <stop offset="0.45" stopColor="#fff3bf" stopOpacity="0.7" />
          <stop offset="1" stopColor="#fff3bf" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={cone} gradientUnits="userSpaceOnUse" x1="22" y1="54" x2="-20" y2="118">
          <stop offset="0" stopColor="#fff1b8" stopOpacity="0.8" />
          <stop offset="1" stopColor="#fff1b8" stopOpacity="0" />
        </linearGradient>
      </defs>
      <g>
        <g className="bobbin__lamp">
          <polygon className="bobbin__lamp-cone" points="22,54 -34,112 -2,124" fill={`url(#${cone})`} opacity="0" />
          <circle className="bobbin__lamp-halo" cx="24" cy="52" r="16" fill={`url(#${halo})`} opacity="0" />
        </g>
        <g className="bobbin__limbs" stroke="#2a2420" strokeWidth="2.5" strokeLinejoin="round">
          <path className="bobbin__fin-left" d="M28 70 C14 70 10 80 14 86 C20 84 26 80 30 76 Z" fill="#e4572e" />
          <path className="bobbin__fin-right" d="M92 70 C106 70 110 80 106 86 C100 84 94 80 90 76 Z" fill="#e4572e" />
        </g>
        <g className="bobbin__prop" stroke="#2a2420" strokeWidth="2.5" strokeLinejoin="round">
          <rect x="56" y="98" width="8" height="8" rx="2" fill="#8d8a86" />
          <g className="bobbin__prop-blades">
            <ellipse cx="60" cy="111" rx="13" ry="3.5" fill="#cfd6d8" />
            <circle cx="60" cy="111" r="2.2" fill="#2a2420" stroke="none" />
          </g>
        </g>
        <g className="bobbin__body" stroke="#2a2420" strokeWidth="2.5" strokeLinejoin="round">
          <rect x="49" y="10" width="22" height="12" rx="4" fill="#e4572e" />
          <rect x="44" y="18" width="32" height="7" rx="3" fill="#d9a63a" />
          <circle cx="60" cy="9" r="4" fill="none" strokeWidth="2.5" />
          <circle cx="60" cy="62" r="38" fill="#f2c14e" />
          <path d="M34 40 A30 30 0 0 1 50 29" fill="none" stroke="#fbe7a6" strokeWidth="4" strokeLinecap="round" opacity="0.9" />
          <path d="M26.5 72 A38 38 0 0 0 93.5 72 A46 46 0 0 1 26.5 72 Z" fill="#d9a63a" stroke="none" />
          <path d="M22.3 60 H97.7" fill="none" strokeWidth="2.5" />
          <g className="bobbin__rivets" fill="#2a2420" stroke="none">
            <circle cx="33" cy="42" r="1.8" />
            <circle cx="46" cy="31" r="1.8" />
            <circle cx="74" cy="31" r="1.8" />
            <circle cx="87" cy="42" r="1.8" />
            <circle cx="31" cy="82" r="1.8" />
            <circle cx="44" cy="92" r="1.8" />
            <circle cx="76" cy="92" r="1.8" />
            <circle cx="89" cy="82" r="1.8" />
          </g>
          <rect x="15" y="44" width="16" height="14" rx="4" fill="#8d8a86" />
          <circle className="bobbin__lamp-lens" cx="24" cy="52" r="4.5" fill="#fff3bf" />
          <circle cx="60" cy="62" r="22" fill="#f7efe0" />
          <circle className="bobbin__glass" cx="60" cy="62" r="16" fill="#16324a" />
          <circle className="bobbin__glass-lit" cx="60" cy="62" r="16" fill="#fbd38d" opacity="0" stroke="none" />
          <path d="M48 54 A15 15 0 0 1 56 48" fill="none" stroke="#f7efe0" strokeWidth="2" strokeLinecap="round" opacity="0.8" />
          <g className="bobbin__porthole-bolts" fill="#2a2420" stroke="none">
            <circle cx="60" cy="38.5" r="1.6" />
            <circle cx="83.5" cy="62" r="1.6" />
            <circle cx="60" cy="85.5" r="1.6" />
            <circle cx="36.5" cy="62" r="1.6" />
          </g>
        </g>
        <g className="bobbin__face" stroke="none">
          <g className="bobbin__eyes">
            <ellipse cx="53" cy="60" rx="4.2" ry="5" fill="#fbfdfd" />
            <ellipse cx="67" cy="60" rx="4.2" ry="5" fill="#fbfdfd" />
            <g className={glanceOn ? 'bobbin__pupils bobbin__pupils--glance' : 'bobbin__pupils'} key={glance} fill="#1b1a1a">
              <circle cx="54" cy="61" r="2.7" />
              <circle cx="68" cy="61" r="2.7" />
              <circle cx="55" cy="59.6" r="0.9" fill="#fbfdfd" />
              <circle cx="69" cy="59.6" r="0.9" fill="#fbfdfd" />
            </g>
          </g>
          <g className="bobbin__cheeks" fill="#f28c7d" opacity="0.85">
            <circle cx="49" cy="67" r="2.2" />
            <circle cx="71" cy="67" r="2.2" />
          </g>
          <g className="bobbin__mouth">
            <path className="bobbin__mouth-line" d="M55 69 Q60 73 65 69" fill="none" stroke="#fbfdfd" strokeWidth="2" strokeLinecap="round" />
            <path className="bobbin__mouth-lit" d="M55 69 Q60 73 65 69" fill="none" stroke="#7a3418" strokeWidth="2" strokeLinecap="round" opacity="0" />
          </g>
        </g>
      </g>
    </svg>
  )
}
