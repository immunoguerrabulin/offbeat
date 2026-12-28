// The landmarks and fillers of the dive window (docs/UI_BRIEF.md 3.8), transcribed from
// src/ui/assets/landmarks.svg. Each component returns the inner shapes of one nested
// <svg id="lm-*"> of that drawing; the window wraps them in an <svg class="dive__lm"> sized
// 1:1 in CSS px. Fixed illustration colours in both schemes, Bobbin's #2a2420 outline at 1.5
// units, no filters, one gradient (the anglerfish's lure). Everything here is static: PLACES is
// a module constant and placesInSlice is pure.
import { useId } from 'react'
import type { ComponentType } from 'react'
import { FLOOR_M, PX_PER_M, SLICE_MARGIN_PX, sliceFor } from '../../depth'

const INK = '#2a2420'

function Moon() {
  return (
    <>
      <path
        d="M26 4 C14 4 6 12 6 22 C6 32 14 38 24 38 C16 34 12 28 12 21 C12 13 18 6 26 4 Z"
        fill="#f7efe0"
        stroke={INK}
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M30 10 l1 3 3 1 -3 1 -1 3 -1 -3 -3 -1 3 -1 Z M36 24 l0.8 2 2 0.8 -2 0.8 -0.8 2 -0.8 -2 -2 -0.8 2 -0.8 Z"
        fill="#f7efe0"
      />
    </>
  )
}

function Sun() {
  return (
    <>
      <circle cx="20" cy="20" r="12" fill="#ffd166" stroke={INK} strokeWidth="1.5" />
      <path
        d="M20 2 V5 M20 35 V38 M2 20 H5 M35 20 H38 M7 7 l2 2 M31 31 l2 2 M33 7 l-2 2 M7 33 l2 -2"
        stroke="#c98a1a"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </>
  )
}

/** The support ship's stern and A-frame: waterline at y 70, the pulley at (6, 8). */
function Ship() {
  return (
    <g stroke={INK} strokeWidth="1.5" strokeLinejoin="round">
      <path d="M6 8 L44 8 L58 58" fill="none" strokeWidth="5" strokeLinecap="round" />
      <path d="M6 8 L44 8 L58 58" fill="none" stroke="#8d8a86" strokeWidth="3" strokeLinecap="round" />
      <rect x="84" y="30" width="38" height="24" rx="3" fill="#f7efe0" />
      <path d="M90 38 h6 M102 38 h6 M114 38 h4" fill="none" stroke="#16324a" strokeWidth="3" />
      <path d="M40 56 L150 56 L150 78 L54 78 Z" fill="#f7efe0" />
      <path d="M44 66 L150 66 L150 72 L50 72 Z" fill="#e4572e" />
      <circle cx="6" cy="8" r="4" fill={INK} />
    </g>
  )
}

function Kelp() {
  return (
    <g stroke={INK} strokeWidth="1.5" strokeLinejoin="round">
      <path
        d="M10 76 C4 62 14 54 9 42 C5 32 13 24 9 12 C8 8 10 3 13 0 C17 8 15 16 17 24 C20 36 12 44 16 54 C20 64 14 70 16 76 Z"
        fill="#3f8f5a"
      />
      <path
        d="M20 76 C24 66 18 58 23 48 C27 40 22 32 26 22 C28 16 30 12 33 9 C35 16 32 24 31 30 C29 40 33 48 29 56 C26 64 28 70 27 76 Z"
        fill="#4fa36a"
      />
      <path d="M2 80 C4 72 12 70 18 72 C24 68 32 72 34 80 Z" fill="#59606b" />
    </g>
  )
}

function Fish() {
  return (
    <>
      <g stroke={INK} strokeWidth="1.5" strokeLinejoin="round" fill="#f2a65a">
        <path d="M4 8 C8 3 16 3 20 8 C16 13 8 13 4 8 Z M20 8 L26 3 L26 13 Z" />
        <path d="M30 4 C34 -1 42 -1 46 4 C42 9 34 9 30 4 Z M46 4 L52 -1 L52 9 Z" />
        <path d="M20 22 C24 17 32 17 36 22 C32 27 24 27 20 22 Z M36 22 L42 17 L42 27 Z" />
      </g>
      <path d="M8 7.4 h0.01 M34 3.4 h0.01 M24 21.4 h0.01" stroke={INK} strokeWidth="2.6" strokeLinecap="round" />
    </>
  )
}

function Jelly() {
  return (
    <>
      <path
        d="M9 20 C7 28 11 34 8 42 M17 21 C19 30 15 36 17 46 M25 20 C27 28 23 34 26 42"
        fill="none"
        stroke="#c96ea3"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M2 20 C2 6 32 6 32 20 C28 18 25 22 21 19 C17 22 13 18 9 21 C6 18 4 22 2 20 Z"
        fill="#e48fbf"
        stroke={INK}
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path d="M8 13 C10 9 14 8 17 8" fill="none" stroke="#f7d0e3" strokeWidth="2" strokeLinecap="round" />
    </>
  )
}

function Wreck() {
  return (
    <>
      <g stroke={INK} strokeWidth="1.5" strokeLinejoin="round">
        <path d="M54 10 L60 36" fill="none" stroke={INK} strokeWidth="4" strokeLinecap="round" />
        <path d="M54 10 L60 36" fill="none" stroke="#9a7a55" strokeWidth="2" strokeLinecap="round" />
        <path d="M30 22 L33 34" fill="none" stroke={INK} strokeWidth="4" strokeLinecap="round" />
        <path d="M30 22 L33 34" fill="none" stroke="#9a7a55" strokeWidth="2" strokeLinecap="round" />
        <path d="M56 14 C66 16 72 22 74 30 L60 30 Z" fill="#d8ccb0" />
        <path d="M6 36 L94 28 L86 46 C66 52 30 53 14 49 Z" fill="#7a5a3c" />
        <path d="M10 41 L90 34 M13 46 L84 40" fill="none" stroke="#5b422c" strokeWidth="1.5" />
        <path d="M0 60 C8 50 26 50 44 54 C62 50 86 46 100 56 L100 60 Z" fill="#4a505c" />
      </g>
      <path d="M28 43.5 h0.01 M44 42 h0.01" stroke={INK} strokeWidth="4" strokeLinecap="round" />
    </>
  )
}

function Chest() {
  return (
    <g stroke={INK} strokeWidth="1.5" strokeLinejoin="round">
      <path d="M0 44 C6 36 20 36 32 38 C44 35 58 36 64 44 Z" fill="#4a505c" />
      <path d="M14 12 C14 4 50 4 50 12 L50 18 L14 18 Z" fill="#b8743f" />
      <rect x="14" y="18" width="36" height="20" rx="2" fill="#9a6236" />
      <path d="M22 18 V38 M42 18 V38 M22 12 V7 M42 12 V7" fill="none" stroke="#d9a63a" strokeWidth="3" />
      <rect x="29" y="20" width="6" height="7" rx="1.5" fill="#f2c14e" />
      <circle cx="10" cy="38" r="3.2" fill="#ffd166" />
      <circle cx="55" cy="37" r="3.2" fill="#ffd166" />
    </g>
  )
}

/** Two lanternfish with glowing photophores (v3.1 filler). */
function FishPair() {
  return (
    <>
      <path
        d="M2 7 C7 1 16 2 20 5 L26 1 L24.5 7 L26 13 L20 9 C16 12 7 13 2 7 Z M22 17 C27 11 36 12 40 15 L46 11 L44.5 17 L46 23 L40 19 C36 22 27 23 22 17 Z"
        fill="#5a6f8a"
        stroke={INK}
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M8 9 h0.01 M12 9.6 h0.01 M16 9 h0.01 M28 19 h0.01 M32 19.6 h0.01 M36 19 h0.01"
        stroke="#fff3bf"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path d="M6.5 6 h0.01 M26.5 16 h0.01" stroke="#1b1a1a" strokeWidth="2.6" strokeLinecap="round" />
    </>
  )
}

/** The anglerfish facing left with its lure. The lure's glow is the drawing's one gradient (ids per instance). */
function Angler() {
  const glow = `${useId().replace(/[^a-zA-Z0-9_-]/g, '')}-lure`
  return (
    <>
      {/* A gradient needs no <defs> wrapper: one node fewer against the window's node cap. */}
      <radialGradient id={glow} gradientUnits="userSpaceOnUse" cx="8" cy="10" r="12">
        <stop offset="0" stopColor="#fff3bf" stopOpacity="0.9" />
        <stop offset="1" stopColor="#fff3bf" stopOpacity="0" />
      </radialGradient>
      <circle cx="8" cy="10" r="12" fill={`url(#${glow})`} />
      <g stroke={INK} strokeWidth="1.5" strokeLinejoin="round">
        <path d="M8 10 C16 4 26 6 30 16" fill="none" strokeWidth="2" />
        <path d="M72 30 L84 18 L84 44 Z" fill="#3d4060" />
        <path d="M22 30 C22 14 40 10 56 14 C68 18 74 24 74 30 C74 38 66 44 52 46 C38 48 26 44 22 36 Z" fill="#4b4e6d" />
        <path d="M22 30 L30 34 L26 38 L34 39 L30 43 L40 44 L22 36 Z" fill="#f7efe0" />
        <circle cx="38" cy="22" r="5" fill="#f7efe0" />
        <circle cx="37" cy="23" r="2.2" fill="#1b1a1a" stroke="none" />
        <circle cx="8" cy="10" r="3.2" fill="#fff3bf" />
      </g>
    </>
  )
}

/** Three sea pens on a mound (v3.1 filler). The chevrons are open subpaths: their fill is the plume's own colour. */
function Pens() {
  return (
    <>
      <path
        d="M9 51 L9 44 C4 37 5 27 10 20 C15 27 16 37 11 44 L11 51 Z M7.5 30 L10 32 L12.5 30 M7 37 L10 39 L13 37 M19 51 L19 42 C13 33 14 18 20 6 C26 18 27 33 21 42 L21 51 Z M17.5 17 L20 19 L22.5 17 M16.5 25 L20 27 L23.5 25 M16 33 L20 35 L24 33 M30 51 L30 43 C25 36 25 25 31 16 C37 25 37 36 32 43 L32 51 Z M28.5 26 L31 28 L33.5 26 M28 34 L31 36 L34 34"
        fill="#e4572e"
        stroke={INK}
        strokeWidth="1.5"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <path d="M0 56 C4 48 14 47 20 49 C27 47 36 48 40 56 Z" fill="#4a505c" stroke={INK} strokeWidth="1.5" strokeLinejoin="round" />
    </>
  )
}

/** A seep with a static column of five bubbles in --bubble (v3.1 filler; the bubbles never move). */
function BubbleColumn() {
  return (
    <>
      <path
        d="M13 53 a2 2 0 1 0 4 0 a2 2 0 1 0 -4 0 M10.5 43 a2.5 2.5 0 1 0 5 0 a2.5 2.5 0 1 0 -5 0 M13 32 a3 3 0 1 0 6 0 a3 3 0 1 0 -6 0 M9.5 20 a3.5 3.5 0 1 0 7 0 a3.5 3.5 0 1 0 -7 0 M12 6 a4 4 0 1 0 8 0 a4 4 0 1 0 -8 0"
        fill="none"
        stroke="#f6fbfb"
        strokeWidth="1.5"
        style={{ stroke: 'var(--bubble)' }}
      />
      <path d="M2 70 C4 62 10 59 15 60 C20 59 26 62 28 70 Z" fill="#3b342c" stroke={INK} strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M11.5 61.5 C12.5 59.8 17.5 59.8 18.5 61.5 C17 62.6 13 62.6 11.5 61.5 Z" fill="#1b1a1a" />
    </>
  )
}

function Octopus() {
  return (
    <>
      <g stroke={INK} strokeWidth="1.5" strokeLinejoin="round">
        <path
          d="M14 30 C12 10 52 10 50 30 C50 36 46 38 44 38 C50 44 56 46 60 44 C56 52 46 50 40 42 C40 50 44 54 46 56 C38 56 34 50 33 42 C31 50 26 56 18 56 C22 52 24 48 24 42 C18 50 8 52 4 44 C8 46 14 44 20 38 C16 38 14 34 14 30 Z"
          fill="#c4607a"
        />
        <circle cx="25" cy="28" r="4.2" fill="#f7efe0" />
        <circle cx="39" cy="28" r="4.2" fill="#f7efe0" />
      </g>
      <path d="M25.6 28.8 h0.01 M39.6 28.8 h0.01" stroke="#1b1a1a" strokeWidth="4" strokeLinecap="round" />
      <path d="M28 16 h0.01 M36 14 h0.01 M33 20 h0.01" stroke="#a94d66" strokeWidth="3" strokeLinecap="round" />
    </>
  )
}

function Vent() {
  return (
    <>
      <path
        d="M26 46 C16 42 14 32 22 28 C16 22 22 12 30 14 C32 6 44 4 48 12 C56 12 56 22 50 26 C54 32 48 40 40 38 C38 44 32 48 26 46 Z"
        fill="#8f8a84"
        stroke={INK}
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <g stroke={INK} strokeWidth="1.5" strokeLinejoin="round">
        <path d="M20 96 L24 56 C24 50 36 50 36 56 L40 96 Z" fill="#5b5550" />
        <ellipse cx="30" cy="54" rx="7" ry="2.6" fill="#ff9a5a" />
        <path d="M0 96 C4 84 14 80 22 84 L38 84 C46 80 54 86 56 96 Z" fill="#45403c" />
      </g>
    </>
  )
}

/** A sea cucumber (v3.1 filler). */
function Cucumber() {
  return (
    <>
      <path
        d="M6 21 C1 19 1 13 6 11 C11 7 17 9 22 7.5 C28 5.5 35 8 41 7 C48 6 55 10 54 16 C53 21 47 23 40 22 L12 23 C9 23 7.5 22 6 21 Z"
        fill="#b5305a"
        stroke={INK}
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M13 11.5 h0.01 M22 10.5 h0.01 M31 10 h0.01 M40 10 h0.01 M48 12 h0.01 M17 16 h0.01 M26 15.5 h0.01 M35 15 h0.01 M44 16 h0.01"
        stroke="#e98aa8"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </>
  )
}

/** A glass sponge vase on a rock (v3.1 filler). */
function Sponge() {
  return (
    <>
      <path
        d="M11 59 C11.5 48 8.5 36 7.5 24 C6.8 15 6 9 4.5 4 L31.5 4 C30 9 29.2 15 28.5 24 C27.5 36 24.5 48 25 59 Z"
        fill="#f7efe0"
        stroke={INK}
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M7 13 H29 M8 24 H28 M9 35 H27 M10.8 47 H25.2 M12.5 5 L14 58 M18 5 V58 M23.5 5 L22 58 M6 5.5 C11 8 25 8 30 5.5"
        fill="none"
        stroke="#b9ad93"
        strokeWidth="1.2"
      />
      <path d="M2 64 C4 58 11 56 18 57.5 C25 56 32 58 34 64 Z" fill="#4a505c" stroke={INK} strokeWidth="1.5" strokeLinejoin="round" />
    </>
  )
}

/** A tripod fish standing on its fin rays (v3.1 filler). */
function Tripod() {
  return (
    <>
      <path
        d="M3 13 C9 6 22 5 32 9 L44 4 L42 13 L45 21 L32 17 C22 21 9 20 3 13 Z"
        fill="#8d8a86"
        stroke={INK}
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path d="M16 19 L10 40 M22 19.5 L27 40 M40 19.5 L50 40 M8.5 12 h0.01" fill="none" stroke={INK} strokeWidth="2" strokeLinecap="round" />
    </>
  )
}

/** The seabed's top edge, stretched to the window's width (preserveAspectRatio none). */
function Floor() {
  return (
    <>
      <path
        d="M0 8 C40 0 80 10 120 6 C170 1 210 10 250 6 C290 2 330 10 360 4 L360 60 L0 60 Z"
        fill="#3b342c"
        stroke={INK}
        strokeWidth="1.5"
      />
      <path d="M30 8 C34 0 50 -2 56 6 Z M286 5 C292 -3 310 -2 314 6 Z" fill="#59606b" stroke={INK} strokeWidth="1.5" />
    </>
  )
}

/** The gold flag on the floor at 7,000 m. */
function Flag() {
  return (
    <g stroke={INK} strokeWidth="1.5" strokeLinejoin="round">
      <path d="M10 4 V52" fill="none" strokeWidth="4" strokeLinecap="round" />
      <path d="M10 4 V52" fill="none" stroke="#c9ced1" strokeWidth="2" strokeLinecap="round" />
      <path d="M11 5 L36 12 L11 20 Z" fill="#ffd166" />
      <path d="M0 56 C4 50 16 50 20 56 Z" fill="#5a5148" />
    </g>
  )
}

export type LandmarkId =
  | 'moon'
  | 'sun'
  | 'ship'
  | 'kelp'
  | 'fish'
  | 'jelly'
  | 'wreck'
  | 'chest'
  | 'fishpair'
  | 'angler'
  | 'pens'
  | 'bubblecol'
  | 'octo'
  | 'vent'
  | 'cucumber'
  | 'sponge'
  | 'tripod'
  | 'floor'
  | 'flag'

/** The art for each landmark id: the inner shapes of its <svg id="lm-*"> in landmarks.svg. */
export const LANDMARK_ART: Record<LandmarkId, ComponentType> = {
  moon: Moon,
  sun: Sun,
  ship: Ship,
  kelp: Kelp,
  fish: Fish,
  jelly: Jelly,
  wreck: Wreck,
  chest: Chest,
  fishpair: FishPair,
  angler: Angler,
  pens: Pens,
  bubblecol: BubbleColumn,
  octo: Octopus,
  vent: Vent,
  cucumber: Cucumber,
  sponge: Sponge,
  tripod: Tripod,
  floor: Floor,
  flag: Flag,
}

export interface Place {
  /** Unique per place (the two jellyfish share an id). */
  key: string
  id: LandmarkId
  /** The depth of the anchor point. */
  m: number
  /** The anchor point's y inside the art box (px). */
  anchorY: number
  /** Which edge `inset` measures from; 'center' places are positioned from the left edge. */
  side: 'left' | 'right' | 'center'
  /** The CSS value of that edge: lane-clamped for the side landmarks (3.8). */
  inset: string
  /** A side landmark's inset from its frame edge, % of the window's width, before the lane clamp. */
  percent?: number
  w: number
  h: number
  /** Drawn --bobbin-keel below its line, so a 7,000 m Bobbin's propeller touches the floor. */
  keel?: boolean
  /** Spans the window's width (the floor). */
  full?: boolean
  /** Round window only: the profile omits it at its 60 % scale (kelp, fish and the six fillers). */
  roundOnly?: boolean
}

/** A side inset that never enters Bobbin's lane: the percentage in a wide window, the lane's edge in a narrow one (3.8). */
const lane = (percent: number, w: number): string => `min(${percent}%, calc(50% - var(--lane-half) - ${w}px))`

function side(key: string, id: LandmarkId, m: number, anchorY: number, s: 'left' | 'right', percent: number, w: number, h: number, roundOnly = false): Place {
  return { key, id, m, anchorY, side: s, inset: lane(percent, w), percent, w, h, ...(roundOnly ? { roundOnly } : {}) }
}

/** Every landmark and filler at its true depth (3.8). Positions never change at runtime. */
export const PLACES: readonly Place[] = [
  { key: 'moon', id: 'moon', m: -250, anchorY: 20, side: 'left', inset: '12%', w: 40, h: 40 },
  { key: 'sun', id: 'sun', m: -250, anchorY: 20, side: 'left', inset: '12%', w: 40, h: 40 },
  // The pulley at (6, 8) sits over the cable, 62 px above the waterline.
  { key: 'ship', id: 'ship', m: 0, anchorY: 70, side: 'center', inset: 'calc(50% - 6px)', w: 150, h: 84 },
  side('fish', 'fish', 110, 15, 'right', 8, 60, 30, true),
  side('kelp', 'kelp', 180, 80, 'left', 4, 36, 80, true),
  side('jelly-420', 'jelly', 420, 14, 'right', 14, 34, 48),
  side('jelly-780', 'jelly', 780, 14, 'left', 10, 34, 48),
  side('wreck', 'wreck', 1300, 30, 'right', 2, 100, 60),
  side('chest', 'chest', 1800, 22, 'left', 3, 64, 44),
  // Lantern Dark's signature creature: its whole box is above the 2,500 m line.
  side('angler', 'angler', 2430, 26, 'right', 3, 84, 52),
  side('fishpair', 'fishpair', 2900, 12, 'right', 10, 48, 24, true),
  side('pens', 'pens', 3300, 56, 'left', 6, 40, 56, true),
  side('bubblecol', 'bubblecol', 3800, 70, 'right', 8, 30, 70, true),
  side('octo', 'octo', 4300, 28, 'left', 4, 64, 56),
  side('vent', 'vent', 4900, 54, 'right', 5, 56, 96),
  // The sponge stands on The Trench's line, on the left because the vent fills the right.
  side('sponge', 'sponge', 5000, 64, 'left', 6, 36, 64, true),
  side('cucumber', 'cucumber', 5400, 24, 'left', 6, 56, 24, true),
  side('tripod', 'tripod', 6600, 40, 'left', 8, 52, 40, true),
  { key: 'floor', id: 'floor', m: FLOOR_M, anchorY: 4, side: 'center', inset: '0', w: 360, h: 60, keel: true, full: true },
  { key: 'flag', id: 'flag', m: FLOOR_M, anchorY: 54, side: 'center', inset: 'calc(50% + var(--lane-half))', w: 40, h: 56, keel: true },
]

/** The keel offset can push the floor and the flag up to 61 px (122 m) below their line: count 130 m. */
const KEEL_REACH_PX = 130 * PX_PER_M

/**
 * The places whose box intersects the slice of a window mounted at `baseM` (3.5): from 260 px
 * above the camera line (plus half the carried distance) to 1,140 px below it.
 */
export function placesInSlice(baseM: number, carryM = 0): Place[] {
  const slice = sliceFor(baseM, carryM)
  return PLACES.filter((p) => {
    const top = (p.m - slice.topM) * PX_PER_M - p.anchorY
    const bottom = top + p.h + (p.keel ? KEEL_REACH_PX : 0)
    return bottom > -SLICE_MARGIN_PX && top < slice.heightPx + SLICE_MARGIN_PX
  })
}

/** The side landmarks the summary profile draws at 60 %: no sky body, and none of the round-window-only kelp, fish and fillers (3.9). */
export const PROFILE_PLACES: readonly Place[] = PLACES.filter((p) => p.side !== 'center' && p.m > 0 && p.roundOnly !== true)
