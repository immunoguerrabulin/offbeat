# Interface brief (v3.3): the dive

This is the design contract for `src/ui/`. The engine (`src/engine/`) owns every rule; the
interface renders state, collects input, keeps the clock and the storage, and never
re-implements a rule. `src/engine/**` and `src/content/**` do not change.

v3 replaces the identity of v2.2 (the night-sky instrument) with **the dive**: the owner asked
for "it should be like a game" and "the cartoon going down the water". The engineering that
v2.2 designed and three critic passes measured is kept and is restated here where the new
identity touches it: the two-row `.stage` grid that keeps Next on Submit's row, the
`ResultCard` numeral ladder and verdict mechanism, `CountUp` / `useCountUp` with the final
text always in the test-id element, `useReducedMotion` (true without `matchMedia`), the HUD
`ScoreLine`, the Timer bands and the fuse, the closed `<details>` start screen, the
`ShareTicket`, the summary session guard, the standing implementation rules, persistence and
the clock, the accessibility checklist, the test hooks and the test-change policy. The copy of
v2.2 is `docs/design/archive/UI_BRIEF.v2-night-sky.md`.
`Sky`, `Constellation` and `StarGlyph` are gone; their places are taken by the `DiveWindow`
scene, the `Bobbin` character, the depth readout and dive log, and the tier marks. The sky
moods become depth zones plus the timer bands; the rank word becomes the zone reached.

**v3.1** answers the two critics of v3 (Appendix D lists every item and where it is resolved).
The primary pill draws its edge as a static `box-shadow`, so the face renders in its own colour
(2.4). From 900 px the stage column stays 568 px and the side panel narrows to fit, so the panel
is 268 to 320 px wide (3.4). The window sits in a `.dive-wrap` layout box from the first build,
and the sound toggle draws its focus ring inside its own disc (6.10). Five game-feel changes join
the must list:

- A descent keeps playing across Next (the carry, 3.6).
- The light scheme's water goes dark by Lantern Dark (2.1).
- The descent reads as travel: a surface splash, speed streaks by tier, filler life in the
  empty stretches and an arrival tag (3.6, 3.8).
- Bobbin watches the typing and reacts to the timer bands (3.7, 4.2).
- The finish celebrates with an arrival cheer, a title stamp and a next-zone goal line, and the
  summary is mocked before it is built (3.9, 4.4).

The v3 copy is `v31/UI_BRIEF.v3.md` in the brief folder.

**v3.2** answers the test-compatibility critic of v3.1 (Appendix E lists every item and where it is
resolved). A descent carried across Next now runs on pose classes and keyframe names of its own,
and the landing that follows mounts fresh motion children, so that landing replays its swing, its
sonar rings (still equal to the tier index) and its cheer (3.6, 3.7). The pupils have one ordered
cascade, so watching, glancing and looking down never mask each other (3.7). The camera anchor is
the same fraction of the window at every width, as D2 asks: v3.1's fixed 136 px phone anchor is
withdrawn (3.4). The compact stage row is scoped to phones, the desktop panel has a 268 px floor,
the shrug's droop takes D1's 400 ms, every profile zone line carries its name, and the node cap,
the e2e assertions and the game-spec addition are specified so they can be written as stated (3.9,
10). The v3.1 copy is `v32/UI_BRIEF.v31.md` in the brief folder.

**v3.3** makes the scoring curve visible. The Quiet starts at 2,500 m and The Trench at 5,000 m,
with the water colours on the same lines (2.1, 3.2); the anglerfish, the lanternfish and the glass
sponge moved with them (3.8); the start ladder draws each tier's points as a bar on one linear scale
(4.1, 6.5); and the goal line names the single answer that would have reached the next zone (4.4,
6.1). Points, metres per point, storage and share text are unchanged. The mocks and the
measurements below that predate v3.3 show the old boundaries.

Every contrast ratio and every figure called measured in this document was produced by a script in
`docs/design/dive/brief/`, called **the brief folder** below. `docs/design/` is a private design
record that is not part of the public project, so its scripts and mocks are named here for reference only:

| File | What it is |
|---|---|
| `tokens.cjs` | the colour tokens of section 2 for both schemes, including the water column |
| `contrast.cjs` -> `contrast-report.md` | every contrast ratio printed in 2.2 (68 pairs x 2 schemes, 0 failures; v3.1 added the toggle focus ring, the rendered pill face, the arrival tag, the goal line, the title badge, the deep zone lines, the two-tone cable and the shaded water) |
| `dive.css` | the reference stylesheet: every rule this brief quotes, exercised by the mocks (v3.1 rules in its last section, "v3.1: carry across Next, travel, attention, arrival"; v3.2's edits applied by `v32/patch-dive-css.cjs`, the v3.1 file kept as `v31/dive.v31.css`) |
| `build-mock.cjs`, `shoot-mock.cjs` | the round-result mock built from the real art and `dive.css`; `window.finalize()` applies the finalized-round state exactly as React will, then the script freezes every animation at a chosen millisecond and shoots |
| `build-play.cjs` | the in-play mock, its screenshots (`mock-play-*.png`) and the in-play stack measurements of 4.2 (Submit's bottom edge, `elementFromPoint` over the input and Submit, the window's box and the stage column's right edge), at 320 to 1280 px including 900, 916, 931, 951 and 952 px |
| `measure-cards.cjs` -> `measure-cards.json` | every result-card variant at 320 to 1280 px (including 900 to 951 px) with the longest names in the bank (4.3 height table) |
| `measure-widths.cjs`, `measure-dive-cell.cjs`, `v31/measure-dive-cell-widths.cjs` | text widths behind the HUD and eyebrow-row budgets; the width the desktop dive line gets beside each badge, at 900, 916, 931, 951 and 1280 px |
| `v31/pill-pixel.cjs` | reads the rendered primary pill's face and edge pixels from screenshots, both schemes |
| `v31/lane-check.cjs` | landmark boxes against Bobbin's box at 320, 390, 900, 916, 931, 951 and 1280 px |
| `v31/count-v31.cjs` | the node budget: the slice (extended by a carried descent), the fillers, the splash, the streaks and the arrival tag (3.8); v3.2 added the carried window that has not landed yet |
| `v32/measure-anchor.cjs` | the camera line and Bobbin's box inside the window with the v3.2 anchor, the stage row and Submit's bottom on short desktops (3.4, 4.3) |
| `v32/measure-scrollbar.cjs` | the desktop panel with a classic, space-taking scrollbar at 900 and 916 px (3.4) |
| `v32/carry-cascade.cjs` | the carried pose and pupils cascade of `dive.css`, checked in Chromium (3.6, 3.7) |
| `render-bobbin.cjs` -> `bobbin-renders.png` | Bobbin at 64 / 120 / 240 px and in every state on the lightest and darkest water of both schemes |
| `render-landmarks.cjs` -> `landmarks-render.png` | the landmark art on six water samples |
| `shoot-surface.cjs` -> `mock-start-*.png` | the start-screen window (Bobbin at the surface) |
| `count-nodes.cjs`, `count-slices.cjs` | DOM node counts of the v3 window at several depths (superseded for the budget by `v31/count-v31.cjs`) |

Art in the project: `src/ui/assets/bobbin.svg` (Bobbin, the art reference for `Bobbin.tsx`)
and `src/ui/assets/landmarks.svg` (the landmarks, the art reference for `dive/landmarks.tsx`).
Both are references that the components transcribe into JSX; neither file is fetched at runtime.

Column: `max-width: 600px` below 900 px wide (16 px gutters, `100dvh`, safe-area padding, no
fixed bars). Every screen is `<header>` + `<main>`. The dive window's layout box, `.dive-wrap`,
is inside `<main>`: its last child on the start and round screens, right after the dive card on
the summary. Below 900 px it is in the flow (under the stage on phones). From 900 px wide `.app`
widens to 952 px and the header and main are always 568 px wide. The window becomes a panel
fixed in the right-hand column, 36 px from the top and `clamp(268px, 100% - 632px, 320px)` wide:
268 px at 900 (also with a classic scrollbar), 320 px from 952.

---

## 1. Identity

**Concept.** Offbeat is a dive. A brass bathysphere called **Bobbin** hangs on a cable from a
little support ship, bobbing at the surface when you press Play. Every answer you give pays out
cable by its points, ten metres a point, so a Familiar answer lets him down a visible nudge and
an Exceptional one sweeps a whole window of water past him. The camera stays on Bobbin while
the water column scrolls up behind him: kelp and small fish in the Shallows, jellyfish in the
Gloaming, a wreck at 1,300 m, a chest at 1,800 m, an anglerfish at 2,430 m, an octopus at
4,300 m, a smoking vent at 4,900 m, and a gold flag on the floor at 7,000 m that only a perfect
game reaches. The water darkens zone by zone, in the daylight scheme too; at 1,000 m his cabin
lamp clicks on and stays on. His first plunge splashes, streaks rush past him on the big dives,
and an arrival tag says how far he went. While you type he watches the box, and when the clock
runs low the water dims around him. Pressing Next never cuts a dive short: it finishes in the
next round's window. The HUD reads the round, the score, the depth and the zone, and seven
tank-shaped slots fill with the dive. The game ends on a dive card: the depth as the hero number, the zone you
reached with its title stamped as a badge, how far the next zone lies, the whole dive drawn as
a profile in which the cable grows back down to where you stopped and Bobbin cheers on arrival,
and the engine's share text on a paper ticket.

**Why this direction.** Three designers proposed an ocean identity (O1 storybook sub, O2
bathysphere instrument, O3 pixel arcade) and a game-feel judge scored them. The orchestrator
decided (D1 to D10, Appendix B): O2's **Bobbin** is the character (best by a distance: the
2.5-unit dark outline keeps him legible on pale and black water, and his face acts); O3's
**framed dive window** with **landmarks at true depths** is the stage for him; O1's
**camera-pinned, water-scrolls** mechanic with its per-tier duration, tilt and bubble dials is
the motion; O1's **zone names and titles** name the depths; O2's **lamp at 1,000 m**, **dial
face**, **sonar rings** and **cable-grow finish** and O3's **dive line**, **filling dive log**
and **"You reached ..." rank** are grafted in. Every concern the judge raised is answered in
Appendix A.

**The target.** These screenshots are the mock in the brief folder, built from the real
`bobbin.svg`, `landmarks.svg` and `dive.css` with the tokens of section 2, the animations frozen
at a chosen moment. Builders match them. v3.1 regenerated every mock with the corrected pill
(edge as a `box-shadow`, so the face is gold in dark and navy in light; `v31/pill-pixel.cjs`
reads face `#ffd166` / `#1b2a44` and edge `#a8781a` / `#0a1220` from the pixels) and the new
light water. The previous screenshots are in `v1-shots/`. The summary has no mock yet; it is
built and shot first in stage 3 (11, item 12a).

| Screenshot (brief folder) | What it shows |
|---|---|
| `mock-result-390x844-dark.png` | **The round result on a phone, dark, 200 ms after Bobbin arrives**: Round 4, an Uncommon (*Ytterbium*, +50 pts, GOING UNDER) took him from 900 m to 1,400 m; the card's dive line reads *Down 500 m to 1,400 m · now in Lantern Dark*; the HUD reads 140 pts and 1,400 m · LANTERN DARK with four slots filled; in the window three violet sonar rings expand from Bobbin, his lamp is lit, the wreck has just passed above-right and the chest waits below; Next sits exactly where Submit was |
| `mock-result-1280x800-dark.png` | **The same moment on desktop, dark**: the 568 px stage column with the four-column card (the dive line in the eyebrow row, the verdict under the numeral), the 320 x 744 window on the right with the 1,000 m line and its plates still in view |
| `mock-result-exceptional-mid-390x844-dark.png` | An Exceptional 520 ms into its 1,800 ms descent: Bobbin swung 24 deg on his cable, eight wake bubbles streaming up, the wreck sweeping out of the top of the window |
| `mock-result-390x844-light.png` | The result moment in the light scheme: at 1,400 m the water is already navy (`#1c4a6b`), so the lit lamp reads |
| `mock-play-390x844-dark.png`, `-light.png` | Round 4 in play at 900 m (timer dial, fuse, Submit filled because the box holds text) |
| `mock-play-390x464-dark.png`, `-light.png` | The same with the keyboard open (viewport 390 x 464): prompt, timer, input and Submit at the top, the window below with Bobbin whole and, under the v3.2 anchor (100 px), the 1,000 m line and its plates in view below him |
| `mock-start-390x844-dark.png`, `-light.png`, `mock-start-1280x800-*.png` | The start screen's window: Bobbin at the surface under the A-frame of the support ship, moon (dark) or sun (light) in the sky strip |
| `bobbin-renders.png`, `bobbin-states-240.png` | Bobbin at 64 / 120 / 240 px and in every state on the extreme waters of both schemes |
| `landmarks-render.png` | The landmark set on six water samples |

**Principles.**

1. **The depth is the score made visible.** Depth is `totalPoints(attempt) x 10` metres, read
   from the engine; nothing else moves Bobbin. A zero round moves nothing and says so
   (*Holding at 900 m*). Rarer answers are physically bigger: ten times the travel, two and a
   half times the duration, more tilt, more bubbles, more sonar rings, and from Obscure up a
   cheer when he arrives.
2. **The camera follows the character.** Bobbin stays at a fixed fraction of the window's height
   (30 %, 3.4); the water column, its landmarks, its zone lines and the cable's previous stops
   scroll past him. The scale is a fixed 0.5 px per metre, independent of the viewport, so
   opening or closing the keyboard never starts a dive or a transition.
3. **The dive never sits on the reading.** The window is its own framed panel: below the stage
   on phones, beside it on desktop. The prompt, timer, input, hint, Submit, the card and Next
   sit on the page surface, never on water.
4. **Motion is spent where the eye is and never blocks.** The card lands and counts; the HUD
   counts the score and the depth; the descent plays in the window. Nothing delays the clock,
   the focus or typing; Next is live and focused on the result's commit, and pressing it early
   starts the next round at once while the descent finishes in the new round's window (the
   carry, 3.6), so a fast player still sees what an Exceptional earns.
5. **Finished by construction.** Every effect's base style is its finished or invisible state;
   keyframes only play from a start state. Reduced motion and jsdom are correct without gating
   every element in JavaScript: Bobbin simply appears at his new depth, lamp lit when deep.
6. **Quiet by default.** Sound exists (should), is synthesized, is soft, and is off until the
   player turns it on.
7. **Original.** Bobbin, the zones (The Shallows, The Gloaming, Lantern Dark, The Quiet, The
   Trench), the titles, the verdicts and every landmark are drawn and named for Offbeat. The
   name stays Offbeat.

---

## 2. Visual system

### 2.1 Colour tokens

Dark is primary (a night dive under a moon); light is a day dive under a sun that **still goes
dark**: pale aqua at the surface, navy by Lantern Dark, near-black in the Trench, as sunlight
fades in real water (v3.1; in v3 the light water stopped at a mid blue and the lamp lit up in
daylight). The **page is fixed**: `--bg` never changes with depth in either scheme, so every stage text and control has
one background to be measured against. The water lives only inside the dive window, painted by
the window's moving column (3.5). D2 allowed the page outside the window to deepen subtly by
zone; it is **kept fixed**, for two reasons: in the light scheme a darker page lowers the
contrast of every dark ink on it, and an animated page tint would need one more full-viewport
compositor layer for an opacity crossfade (a `background-color` transition is not allowed).

| Token | Dark | Light | Used for |
|---|---|---|---|
| `--bg` | `#0b1424` | `#f3f0e8` | `body` background (the page); `theme-color` metas change to these two values |
| `--surface` | `#13213a` | `#fffdf8` | result card, input, timer dial face, saved card, zone plates and stop plates in the window, textarea, the sound toggle face |
| `--surface-2` | `#1c2e4c` | `#e8e3d6` | badges, notice, secondary button on cards |
| `--text` | `#f3f5f8` | `#141b2b` | text |
| `--muted` | `#a8b5c8` | `#4b5567` | round counter, zone word, eyebrows, tagline, one-liner, Skip, dive line, quote, placeholder, zero points, plate depth tags, the summary title badge's label (on surface-2) and goal line, recap prompt and recap depth |
| `--accent` | `#ffd166` | `#ffd166` | primary button face (dark) |
| `--accent-ink` | `#ffd166` | `#7a4e00` | gold as ink: score, depth readout, hint, hero depth, total, recap points, calm ring, calm fuse, current dive-log slot and its caret, the window's arrival tag, the summary's arrival rings |
| `--btn-primary-bg` / `--btn-primary-text` | `#ffd166` / `#0b1424` | `#1b2a44` / `#f3f5f8` | Play, Submit, Next, Copy results (Share when present) |
| `--btn-primary-edge` | `#a8781a` | `#0a1220` | 3 px edge under the primary face, drawn as a static `box-shadow: 0 3px 0` (decorative) |
| `--btn-secondary-border` | `#a8b5c8` | `#4b5567` | secondary button border (Play again, Yes start over) |
| `--focus` | `#ffd166` | `#7a4e00` | focus rings |
| `--focus-primary` | `#f3f5f8` | `#7a4e00` | focus ring around the primary button |
| `--warn` | `#ffb547` | `#8a4600` | timer 10 to 6 s: ring, digits, fuse, input border |
| `--urgent` | `#ff7a59` | `#b0380f` | timer 5 to 0 s: the same set plus the halo |
| `--line` | `#2a3b58` | `#d5cfc1` | hairlines: card border, recap rules, timer track (decorative) |
| `--line-strong` | `#7083a3` | `#6b7488` | input border (calm), unplayed dive-log slots, disabled-primary border, textarea border |
| `--tier-familiar` | `#9fb3c8` | `#4a6479` | |
| `--tier-less-obvious` | `#6cc6ff` | `#0b6ea6` | |
| `--tier-uncommon` | `#b388ff` | `#6a3fbf` | |
| `--tier-obscure` | `#ffb547` | `#9a5500` | |
| `--tier-exceptional` | `#ff8fab` | `#b5305a` | |
| `--tier-zero` | `#7d889c` | `#6b7280` | zero dive-log slot, zero card rule, zero stop |
| `--paper` / `--paper-ink` / `--paper-muted` / `--paper-rule` | `#fbf5e6` / `#1d1a14` / `#5b5240` / `#a8781a` | `#fffaf0` / `#1d1a14` / `#5b5240` / `#7a4e00` | the share ticket slip (a paper slip in both schemes, so the engine's emoji glyphs, including the black square, read as they will when pasted) |
| `--frame` | `#b8913f` | `#a7802c` | the dive window's 2 px brass frame and its four rivets (decorative) |
| `--zone-line` | `#e6edf5` | `#14202e` | the dashed 200 m zone line in the window, drawn at opacity 0.55 (decorative: the plate names the zone) |
| `--zone-line-deep` | `#e6edf5` | `#e6edf5` | the dashed 1,000, 2,500 and 5,000 m lines (class `dive__zone--deep`), opacity 0.55 (decorative) |
| `--cable-dark` / `--cable-pale` | `#2b3e50` / `#c9d3dc` | same | Bobbin's cable: 2 px, the left pixel dark and the right pixel pale (a static `linear-gradient`), opacity 0.85, so one half reads on pale and on black water (decorative) |
| `--bubble` | `#f6fbfb` | `#ffffff` | idle and wake bubbles, the surface highlight, the splash, the speed streaks, the sweat bubble (decorative) |
| `--snow` | `rgba(230,240,250,0.28)` | `rgba(20,40,60,0.16)` | marine snow from 200 m to 1,000 m (decorative) |
| `--snow-deep` | `rgba(230,240,250,0.28)` | same | marine snow from 1,000 m down, a second element `dive__snow--deep` (decorative) |
| `--shade` | `#000` | `#000` | the clock shade over the water: opacity 0.12 in the warn band, 0.24 in the urgent band (4.2; decorative) |
| `--sky-top` / `--sky-horizon` | `#0d1a31` / `#1d3a5e` | `#f6e7c8` / `#e6f4f5` | the sky strip above the surface in the window |
| `--w0` / `--w200` / `--w1000` / `--w2500` / `--w5000` / `--w7000` | `#1f7092` / `#175d7e` / `#0e3b5c` / `#072039` / `#041428` / `#020b18` | `#bfe7f1` / `#74b4cf` / `#1e4f70` / `#0c2b47` / `#071d34` / `#04121f` | water colour at 0, 200, 1,000, 2,500, 5,000 and 7,000 m (the zone boundaries); sRGB-interpolated between them, flat below 7,000 m |
| `--shadow-card` | `0 1px 0 rgba(255,255,255,.05) inset, 0 16px 40px -20px rgba(0,0,0,.7)` | `0 1px 2px rgba(20,27,43,.06), 0 12px 32px -18px rgba(20,27,43,.35)` | the one card shadow |
| `--ease-out` | `cubic-bezier(0.2, 0.8, 0.2, 1)` | same | entrances |
| `--ease-pop` | `cubic-bezier(0.34, 1.3, 0.5, 1)` | same | pops, the cheer hop, stop pops |
| `--ease-flare` | `cubic-bezier(0.1, 0.7, 0.3, 1)` | same | sonar rings |
| `--ease-dive` | `cubic-bezier(0.33, 1, 0.68, 1)` | same | the descent, the cable, the summary cable-grow: the CSS form of ease-out cubic, so the water, the cable and the depth count-up (`1 - (1 - p)^3`) agree frame by frame |
| `--ease-swing` | `cubic-bezier(0.45, 0, 0.55, 1)` | same | Bobbin's pendulum swing on the cable |

Water column samples (sRGB interpolation, as the CSS gradient paints them; the full list is in
`contrast-report.md`):

| Depth | Dark | Light |
|---|---|---|
| sky top (-520 m) / horizon (0 m) | `#0d1a31` / `#1d3a5e` | `#f6e7c8` / `#e6f4f5` |
| 0 m / 100 m / 200 m | `#1f7092` / `#1b6788` / `#175d7e` | `#bfe7f1` / `#9acee0` / `#74b4cf` |
| 600 m / 1,000 m | `#134c6d` / `#0e3b5c` | `#4982a0` / `#1e4f70` |
| 2,500 m / 4,000 m | `#072039` / `#05192f` | `#0c2b47` / `#09233c` |
| 5,000 m / 6,000 m / 7,000 m | `#041428` / `#031020` / `#020b18` | `#071d34` / `#06182a` / `#04121f` |

Bobbin and the landmarks keep fixed illustration colours in both schemes (Bobbin: hull
`#f2c14e`, keel `#d9a63a`, coral `#e4572e`, cream `#f7efe0`, glass `#16324a`, steel `#8d8a86`,
outline `#2a2420`; landmarks as drawn in `landmarks.svg`). They carry no information alone.

### 2.2 Measured contrast

WCAG 2.x relative-luminance ratios produced by `contrast.cjs` in the brief folder
(`contrast-report.md`; **68 pairs per scheme, 0 failures**). Text needs 4.5:1, components and
meaningful graphics 3:1; rows marked *dec.* are decorative and reported for information. The
page is a single colour, so "on bg" is exact. Rows that sit on water are the **minimum over
every 10 m sample of the column** from the surface to 7,600 m (and over the sky strip where
stated); the worst sample is named.

| Pair | Min | Dark | Light |
|---|---|---|---|
| text on bg (prompt, title, recap outcome, summary zone sentence) | 4.5 | 16.87 | 15.10 |
| muted on bg (round counter, zone word, tagline, one-liner, Skip, summary goal line, recap prompt and recap depth) | 4.5 | 8.87 | 6.60 |
| accent-ink on bg (score, depth readout, hint, hero depth, total, recap points) | 4.5 | 12.78 | 6.32 |
| text on surface (card outcome, input text, zone plate names, saved card) | 4.5 | 14.72 | 16.91 |
| muted on surface (card eyebrow, quote, dive line, placeholder, zero points, plate depth tags, toggle icon) | 4.5 | 7.74 | 7.39 |
| accent-ink on surface (calm timer digits on the dial face) | 4.5 | 11.15 | 7.08 |
| text on surface-2 (badge label, notice) | 4.5 | 12.45 | 13.42 |
| muted on surface-2 (ladder points and metres) | 4.5 | 6.54 | 5.87 |
| warn digits on the dial face (10 to 6 s) | 4.5 | 9.15 | 6.99 |
| urgent digits on the dial face (5 to 0 s) | 4.5 | 6.26 | 6.04 |
| primary button text on its face, **as rendered** (face pixels read by `v31/pill-pixel.cjs`: `#ffd166` dark, `#1b2a44` light; the edge is a `box-shadow` below the face, 2.4) | 4.5 | 12.78 | 13.16 |
| arrival tag "+500 m" in the window (accent-ink on its `--surface` plate) | 4.5 | 11.15 | 7.08 |
| summary title badge (text on surface-2) | 4.5 | 12.45 | 13.42 |
| summary next-zone goal line (muted on bg) | 4.5 | 8.87 | 6.60 |
| familiar numeral / verdict on surface | 4.5 | 7.47 | 6.09 |
| less-obvious numeral / verdict on surface | 4.5 | 8.54 | 5.44 |
| uncommon numeral / verdict on surface | 4.5 | 6.03 | 6.72 |
| obscure numeral / verdict on surface | 4.5 | 9.15 | 5.62 |
| exceptional numeral / verdict on surface | 4.5 | 7.48 | 5.84 |
| ticket ink on paper (title, points) | 4.5 | 15.95 | 16.68 |
| ticket muted on paper | 4.5 | 7.08 | 7.41 |
| line-strong on bg (input border calm, unplayed slots, disabled primary border) | 3 | 4.79 | 4.12 |
| line-strong on surface (textarea) | 3 | 4.18 | 4.61 |
| accent-ink on bg (calm ring, current slot and caret) | 3 | 12.78 | 6.32 |
| warn ring and input border on bg | 3 | 10.49 | 6.24 |
| urgent ring and input border on bg | 3 | 7.18 | 5.39 |
| accent-ink / warn / urgent fuse on surface | 3 | 11.15 / 9.15 / 6.26 | 7.08 / 6.99 / 6.04 |
| dial face edge (surface on bg) | dec. | 1.15 | 1.12 |
| primary button face on bg / on surface | 3 | 12.78 / 11.15 | 12.62 / 14.14 |
| secondary button border on bg / on surface | 3 | 8.87 / 7.74 | 6.60 / 7.39 |
| focus ring on bg / on surface | 3 | 12.78 / 11.15 | 6.32 / 7.08 |
| focus-primary ring on bg | 3 | 16.87 | 6.32 |
| focus ring on the sound toggle: drawn **inside** its own `--surface` disc (`outline-offset: -6px`), so both neighbouring colours are `--surface` at every depth (6.10) | 3 | 11.15 | 7.08 |
| familiar / less-obvious / uncommon / obscure / exceptional mark on bg (dive log) | 3 | 8.56 / 9.79 / 6.92 / 10.49 / 8.57 | 5.44 / 4.86 / 5.99 / 5.02 / 5.22 |
| tier-zero mark on bg (zero slot) | 3 | 5.15 | 4.25 |
| familiar / less-obvious / uncommon / obscure / exceptional mark and rule on surface (card glyph, card rule, stop plate) | 3 | 7.47 / 8.54 / 6.03 / 9.15 / 7.48 | 6.09 / 5.44 / 6.72 / 5.62 / 5.84 |
| tier-zero rule / stop on surface | 3 | 4.50 | 4.76 |
| familiar / less-obvious / uncommon / obscure / exceptional swatch on surface-2 (badge) | 3 | 6.32 / 7.23 / 5.10 / 7.74 / 6.32 | 4.83 / 4.32 / 5.33 / 4.46 / 4.64 |
| tier-zero on surface-2 | 3 | 3.80 | 3.77 |
| ticket rule on paper | 3 | 3.60 | 6.92 |
| plate / stop-plate surface on water (plate edge) | dec. | 1.00 (3,730 m) | 1.30 (0 m) |
| the 200 m zone line (`--zone-line`) on water at 200 m | dec. | 6.13 | 7.19 |
| the deep zone lines (`--zone-line-deep`, 1,000 m and deeper) on water | dec. | 9.89 (1,000 m) | 7.39 (1,000 m) |
| two-tone cable = max(dark half, pale half) on water | dec. | 3.65 (0 m) | 2.70 (580 m) |
| Bobbin hull on water | dec. | 3.30 (0 m) | 1.00 (90 m) |
| Bobbin outline on water | dec. | 1.00 (3,280 m) | 1.00 (4,650 m) |
| **Bobbin silhouette** = max(hull, outline) on water | dec. | **3.30** (0 m) | **3.04** (710 m) |
| Bobbin silhouette on water under the urgent clock shade (24 % black, 4.2) | dec. | 4.87 (0 m) | 3.03 (410 m) |
| Bobbin silhouette on the sky strip | dec. | 6.97 | 12.53 |

Rules that follow:

- **Nothing informative sits on water.** Every text in the window (zone names, depth tags) sits
  on an opaque `--surface` plate; every stop mark sits on an 18 px `--surface` plate. So the
  window's text and marks are measured against `--surface`, at every depth, in both schemes.
  The water, the snow, the zone lines, the cable, the bubbles, the rings, the frame and the
  landmarks are decorative.
- **Bobbin is legible at every depth in both schemes**, which is what the 2.5-unit outline is
  for: on dark water the mustard hull carries him (3.30:1 at the brightest dark water), on pale
  water the dark outline does. In the light scheme the water now passes from pale to navy, and
  the two ranges overlap: the hull (luminance 0.576) holds 3:1 on any water of luminance up to
  0.158, and the outline (0.0186) on any water from 0.156. The worst light sample is 3.04:1 at
  710 m, where they cross; under the urgent clock shade it is 3.03:1 at 410 m. His silhouette
  never drops below 3:1 anywhere in the column or the sky. `bobbin-renders.png` shows him at 64,
  120 and 240 px on the extreme waters of v3; stage 4 re-renders him on the v3.1 light stops at
  0, 410, 710 and 7,000 m.
- Tier colours are text in exactly two places, both on `--surface`: the card numeral and the
  verdict word. Score, depth, total and recap points stay `--accent-ink` (gold = your dive;
  tier colour = this find).
- Decorative only (no 3:1 duty): `--line`, the primary button's edge, `--frame` and its rivets,
  `--zone-line`, `--zone-line-deep`, the cable, `--bubble`, `--snow`, `--snow-deep`, `--shade`,
  the sonar rings, wake bubbles, splash and speed streaks, the card glow, the plate edges
  against water.
- **The sound toggle (should) sits on water**, so its focus ring is drawn inside its own disc
  and never touches the water. Drawn outside the disc, the light `--focus` would fall below 3:1
  on most of the light water (1.49:1 on the v3 stops; about 1.7:1 at 600 m on the v3.1 stops).
- Surfaces on the page are hairline objects (`--surface` on `--bg` 1.15 / 1.12): cards carry a
  1 px `--line` border and `--shadow-card`; the timer's dial face is bounded by its ring.

### 2.3 Typography

System stacks only; **no font file in must or should** (constraint 7).

- `--sans: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif` for everything readable.
- `--mono: ui-monospace, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace` at weight
  **700** for instrument readouts only: round counter, score, depth, zone word, timer digits,
  card eyebrow, verdict, zone plates and tags, summary section labels, ticket title.
- `--emoji: "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif` for the
  ticket's glyph line only (system emoji fonts; nothing is shipped).

| Element | Family | Size | Weight | Tracking | Line height |
|---|---|---|---|---|---|
| Title "Offbeat" (start) | sans | `clamp(2.75rem, 11vw, 3.75rem)`; `clamp(2.25rem, 10vw, 3rem)` under `max-height: 640px` | 800 | -0.02em | 1 |
| Tagline | sans | 1.0625rem | 400 | 0 | 1.45 |
| Start one-liner | sans, `--muted` | 0.9375rem | 400 | 0 | 1.4 |
| Details summary "How scoring works" | sans | 0.9375rem | 600 | 0 | 1.2 |
| Round counter, card eyebrow, verdict, section labels | mono caps | 0.8125rem | 700 | 0.12em | 1.2 |
| Score / depth readout (HUD) | mono, tabular | 1.0625rem; unit ("pts", "m") 0.75rem sans 600 `--muted` | 700 | 0.02em | 1.2 |
| Zone word (HUD) | mono caps, `--muted` | 0.6875rem | 700 | 0.12em | 1.2 |
| Prompt (h1) | sans | `clamp(1.5rem, 5vw, 2.25rem)`; `clamp(1.375rem, 5vw, 2.25rem)` compact | 700 | -0.01em | 1.2, `text-wrap: balance` |
| Timer number / unit | mono, tabular | 1.375rem (1.25rem compact) / 0.75rem | 700 / 600 | 0 | 1 |
| Result outcome | sans | 1.25rem below 640 px, 1.5rem at 640 px and wider | 700 | 0 | 1.2, `overflow-wrap: anywhere` |
| Result points (number span) | sans, tabular | phone ladder 1.75 / 1.875 / 2 / 2.25 / 2.5rem; desktop 2 / 2.125 / 2.25 / 2.5 / 2.75rem; zero 1.5rem; capped at 2rem below 360 px wide and under `max-height: 640px` | 800 | -0.02em | 1 |
| Result points (unit span " pts") | sans | 0.5em of the number span | 700 | 0 | 1 |
| Dive line (card) | sans, tabular, `--muted`; the two depths in `<b>` `--text` 700 | 0.8125rem | 600 | 0 | 16px |
| Zone plate / depth tag (window) | mono caps | 0.625rem | 700 | 0.1em | 1.2 |
| Zone plate, compact (profile only, a thin band; v3.2, 3.9) | mono caps | 0.5625rem | 700 | 0.06em | 10px |
| Hero depth (summary) | sans, tabular, `--accent-ink` | `clamp(3rem, 14vw, 4.5rem)`; unit " m" 0.34em `--muted` | 800 | -0.03em | 1 |
| Zone sentence "You reached Lantern Dark" | sans | 1.25rem | 700 | 0 | 1.3 |
| Title badge (v3.1): label *TITLE* / "Lamp bearer" | mono caps `--muted` / sans `--text`, on a `--surface-2` pill (`padding: 6px 14px`) | 0.625rem / 1rem | 700 / 700 | 0.12em / 0 | 1.2 / 1.4 |
| Goal line "350 m short of The Quiet" (v3.1) | sans, tabular, `--muted` | 0.9375rem | 400 | 0 | 1.45 |
| Summary total "315 pts" | sans, tabular, `--accent-ink` | 1.5rem; unit 0.6em `--muted` | 800 | 0 | 1.2 |
| Ticket title / points / glyphs | mono caps 0.75rem `--paper-muted` / sans 1.25rem 800 `--paper-ink` / emoji 1.375rem, `letter-spacing: 0.12em` | | | | 1.2 |
| Recap prompt / outcome / points / depth | sans 0.875rem / 1.0625rem 700 / 1rem 700 gold / mono 0.75rem 700 `--muted` | | | | 1.45 |
| Buttons | sans | 1rem (large 1.125rem) | 600 | 0 | 1.2 |
| Badge | sans | 0.875rem (ladder, recap); 0.8125rem with `padding: 2px 8px 2px 5px` on the card (22 px row) | 600 | 0 | 1.2 |
| Hint | sans, `--accent-ink` | 0.9375rem (0.875rem compact) | 600 | 0 | 1.35 |

`font-variant-numeric: tabular-nums` everywhere a number changes (timer, points, score, depth,
hero depth, total, recap points), so a count-up twin and its final text are the same width.
Depths are written with the en-US thousands separator everywhere they are shown ("1,400 m");
`formatMetres` uses `toLocaleString('en-US')` so the device locale never changes the string.

### 2.4 Shape, depth, surfaces

- Radii: cards 16 px; the dive window 16 px (14 px inside the 2 px frame); input, notice and
  ticket 12 px; zone plates 6 px; stop plates 5 px; buttons, badges and the toggle 999 px.
- Surfaces are flat `--surface` fills with a 1 px `--line` hairline and `--shadow-card`. One
  shadow token for every card; the only other shadows are the Obscure / Exceptional card glow
  (below), the primary pill's edge (below) and the window's inner shade (`inset 0 0 0 1px
  rgba(0,0,0,.25), inset 0 10px 24px -12px rgba(0,0,0,.45)`, static, on the window's `::after`).
  None of them is ever animated or transitioned.
- The result card's tier is an **inset top rule**: 3 px tall (4 px Exceptional), 16 px in from
  each corner, radius `0 0 3px 3px`, in the tier colour, drawn left to right.
- Obscure and Exceptional cards carry a static glow on `::after` (`inset: -1px; border-radius:
  inherit; box-shadow: 0 0 32px -6px var(--result-colour)`, then the `color-mix` 1 px ring
  version for browsers that support it); only its **opacity** animates.
- Primary button: the pressable pill, with its edge drawn as a **static box-shadow** (v3.1). In
  v3 the edge was a `z-index: -1` `::after` inside an `isolation: isolate` button; that put the
  edge on top of the button's own background, so every primary pill rendered in the edge colour.
  The rule now:

  ```css
  .btn--primary { background: var(--btn-primary-bg); color: var(--btn-primary-text);
    box-shadow: 0 3px 0 var(--btn-primary-edge);
    transition: transform 90ms var(--ease-out), background-color 160ms ease; }   /* box-shadow is not transitioned */
  .btn--primary:active { transform: translateY(2px); box-shadow: 0 1px 0 var(--btn-primary-edge); }
  .btn--primary:disabled { background: transparent; border: 1px solid var(--line-strong); color: var(--muted); box-shadow: none; }
  ```

  No pseudo-element, no `isolation`, no `position`. The press is the approved 90 ms transform;
  the shadow switches between 3 px and 1 px with no transition (rule 4 forbids animating or
  transitioning `box-shadow`, not a static change of it). The approved 160 ms
  `background-color` transition stays on the button itself. `v31/pill-pixel.cjs` reads the face
  pixel 12 px inside the left end of Submit and Next in both schemes (`#ffd166` / `#1b2a44`) and
  the edge band under it (`#a8781a` / `#0a1220`).
- The answer box carries the fuse (`.answer__input-wrap::after`, 2 px, `left: 12px; right:
  12px; bottom: 5px`, `transform: scaleX(var(--t))`).
- **The dive window** is a framed panel: `.dive { position: absolute; inset: 0; border: 2px solid
  var(--frame); border-radius: 16px; overflow: hidden; isolation: isolate; contain: paint }`,
  four 2 px rivets 8 px in from each corner (radial gradients on the static `::after`), and the
  inner shade. It fills its layout box `.dive-wrap`, which is inside `<main>`: **the last child
  of `<main>`, after the stage and the notice**, on the start and round screens, and right after
  the dive card on the summary. It never covers the stage.
- `.app { position: relative; overflow-x: clip }`: nothing the scene or a ring does can widen
  the document (measured `scrollWidth - innerWidth = 0` at 320 to 1280 px in every mock).

### 2.5 Iconography

Inline SVG only, `aria-hidden="true"`, beside visible text or inside a labelled button.

**Tier marks** (`TierMark`, replaces `StarGlyph`). A tank that fills by quarters, and a star on
top. They match what the engine pastes (four coloured squares, a star, a black square) and they
read without colour. `viewBox="0 0 20 20"`:

| Kind | Drawing (viewBox units) | Colour (`--mark`) |
|---|---|---|
| `familiar` | box `rect x=1.5 y=1.5 w=17 h=17 rx=3`, stroke 3, no fill; fill `rect x=4.5 w=11 rx=0.5` height **2.75** from y 12.75 | `--tier-familiar` |
| `less-obvious` | box + fill height **5.5** (y 10) | `--tier-less-obvious` |
| `uncommon` | box + fill height **8.25** (y 7.25) | `--tier-uncommon` |
| `obscure` | box + fill height **11** (y 4.5): full | `--tier-obscure` |
| `exceptional` | a five-point star, no box: outer radius 9.4, inner 3.9, centre (10, 10.8), first point straight up, fill and 1.5 stroke in the tier colour, round joins | `--tier-exceptional` |
| `zero` | box + a level bar `rect x=5 y=9 w=10 h=2` ("held") | `--tier-zero` |
| `pending` | box only | `--line-strong` |
| `current` | box only (stroke 3) plus, in the dive log, a gold caret under the slot | `--accent-ink` |

Star path (for copy): `M10.00 1.40 L12.29 7.64 L18.94 7.90 L13.71 12.01 L15.53 18.40 L10.00 14.70
L4.47 18.40 L6.29 12.01 L1.06 7.90 L7.71 7.64 Z`.

Sizes: 12 px (dive log, window stops), 14 px (badge swatch), 16 px (start ladder), 28 px
(result card). At 12 px the fill steps are 1.65 / 3.3 / 4.95 / 6.6 px; at 28 px 3.9 / 7.7 /
11.6 / 15.4 px.

**UI glyphs**, 20 x 20 viewBox, 1.75 px stroke, round caps, `currentColor`: `speaker-on`,
`speaker-off`, `copy`, `check`, `replay`, `share` (as v2.2; only `speaker-*` is new in the
should list, the rest are should item 25). No other icons. The `<details>` keeps its native
disclosure marker. No emoji in the interface except the ticket's glyph line, which is the
engine's share text rendered verbatim.

### 2.6 Fonts (constraint 7)

Must and should ship **zero** font files. The one could item is unchanged from v2.2:
Instrument Serif Regular, latin subset under 20 kB, `font-display: swap`, applied to the title
and the result outcome only; the prompt never changes family.

---

## 3. Depth and Bobbin

### 3.1 The formula

`depthM = totalPoints(attempt) * 10` (`depthFor(total)` in `src/ui/depth.ts`), computed in the
interface from the engine's `totalPoints`. A perfect game (700 points) reaches 7,000 m. A zero
round adds nothing and moves nothing. The UI's only other depth arithmetic is display arithmetic
on that number: the zone lookup, the dive line's delta (`round.points * 10`), the window's pixel
offsets and the easing inverse that times the lamp. No rule is re-implemented.

### 3.2 Zones (decided, D4)

Original names. A zone owns its lower bound: 200 m is The Gloaming, 1,000 m is Lantern Dark. The
200 and 1,000 m boundaries are the real ocean's. The Quiet and The Trench start at 2,500 and
5,000 m (4,000 and 6,000 m until v3.3), so that ordinary games end in different zones: the
points and the 10 m per point did not change.

| Depth | Zone (`ZoneKey`) | Title (summary) | In the window |
|---|---|---|---|
| 0 to 199 m | **The Shallows** (`shallows`) | **Snorkeler** | bright water, kelp, a school of fish, the support ship and its A-frame on the surface, moon or sun in the sky strip |
| 200 to 999 m | **The Gloaming** (`gloaming`) | **Free diver** | jellyfish at 420 m and 780 m; marine snow begins |
| 1,000 to 2,499 m | **Lantern Dark** (`lantern-dark`) | **Lamp bearer** | the wreck at 1,300 m, the chest at 1,800 m, the anglerfish at 2,430 m; Bobbin's lamp is on from 1,000 m |
| 2,500 to 4,999 m | **The Quiet** (`quiet`) | **Pressure proof** | the octopus at 4,300 m, the smoking vent at 4,900 m |
| 5,000 m and deeper | **The Trench** (`trench`) | **Trench keeper** | the glass sponge on its line; the floor with the gold flag, drawn so that a 7,000 m Bobbin's propeller touches it: its top is `--bobbin-keel` below the 7,000 m line (3.8) |

Each zone boundary in the window (200, 1,000, 2,500 and 5,000 m) is a dashed line across the
window with the zone's **name on a plate at its left end** and its depth on a plate at its right
end ("LANTERN DARK" ... "1,000 M"); the surface carries "THE SHALLOWS" ... "0 M". The water's
colour is interpolated between the zone-boundary stops of 2.1, so it deepens continuously and
every boundary passes Bobbin at its true depth.

### 3.3 The scale

**0.5 px per metre** (`PX_PER_M = 0.5`, i.e. 5 px per point), fixed, in CSS pixels, never in
viewport units. The whole 7,000 m column is 3,500 px.

| Tier | Points | Metres | Travel past Bobbin | Share of the phone window (459 px) | Share of the desktop window (744 px) |
|---|---|---|---|---|---|
| Familiar | 10 | 100 | 50 px | 11 % (a visible nudge) | 7 % |
| Less obvious | 30 | 300 | 150 px | 33 % | 20 % |
| Uncommon | 50 | 500 | 250 px | 54 % | 34 % |
| Obscure | 75 | 750 | 375 px | 82 % | 50 % |
| Exceptional | 100 | 1,000 | 500 px | **109 %: every landmark in view sweeps out of the top** | 67 % |

Why 0.5: at that scale a Familiar is a nudge you see, an Exceptional replaces the phone
window's whole contents, and the true-depth landmarks sit at readable intervals (the wreck and
the chest are 250 px apart, so a dive through Lantern Dark shows both). Because the unit is a
CSS pixel, the keyboard opening or closing never changes the column's transform.

### 3.4 The window's geometry

The window's layout box `.dive-wrap` lives inside `<main>`: the last child on the start and
round screens (after the stage and the notice), right after the dive card on the summary. The
framed `.dive` fills it (`position: absolute; inset: 0`), and the sound toggle (should) is the
wrap's second child. Every layout rule is on `.dive-wrap`, from the first build. Below 900 px
wide the wrap is in the flow and, on the start and round screens, fills the rest of the column:
`flex: 1 1 auto; min-height: 180px; max-height: 760px; margin-top: 16px` (`min-height: 160px;
margin-top: 12px` under `max-height: 640px`, scoped to `max-width: 899px`); `.dive` itself never
takes a margin or a min-height. `main.start` and
`main.round` are `display: flex; flex-direction: column; flex: 1` so it can. On the summary it
is `.dive-wrap--profile`, `flex: none; height: 280px` below 900 px.

From 900 px wide `.app` widens to `max-width: 952px`. The header and main are **always 568 px
wide**, the same column as at 1280 px, so every stage measurement of 4.2 and 4.3 holds from
900 px up. The side panel absorbs the shortfall between 900 and 951 px. (v3 used `calc(100% -
352px)` for the column, which made it 516 px at 900 px and pushed the desktop dive line under
the badge.)

```css
@media (min-width: 900px) {
  .app { max-width: 952px; }
  .app > header, .app > main { width: 568px; max-width: 100%; }
}
@media (min-width: 900px) {   /* placed after the base .dive-wrap rule so it wins */
  .dive-wrap { position: fixed; top: 36px; right: max(16px, calc(50% - 460px));
    width: clamp(268px, calc(100% - 632px), 320px); /* a fixed box's % is the viewport, scrollbar excluded */
    height: min(calc(100dvh - 56px), 760px); min-height: 0; max-height: none; margin-top: 0; }
}
```

The panel is 268 px wide at 900 px, 284 at 916, 299 at 931, 319 at 951 and 320 from 952; its
left edge is always 32 px right of the stage column (x 616 while the viewport is under 952 px;
x 780..1100 at 1280 px beside the stage's x 180..748). A fixed panel is not a bar and is never
over content. **With a classic scrollbar** (Windows, and the summary always scrolls) a 900 px
viewport lays out at 885 px. The 268 px floor (v3.2) keeps the panel at the width that
`lane-check.cjs` and `RUSH_X` were measured at: x 601..869, 17 px right of the stage column instead
of 32, no horizontal scroll, no landmark in Bobbin's lane (`v32/measure-scrollbar.cjs`). At 916 px
the layout width is 901 and the panel is 269 px, 32 px from the column again.

Measured in Chromium (`build-play.cjs`, `shoot-mock.cjs`, `v32/measure-anchor.cjs`), one-line
prompt unless stated:

| Viewport | Window box (top..bottom, height; x when beside) | Camera line from the window's inner top | Bobbin (box from the inner top) |
|---|---|---|---|
| 390 x 844, in play and on the result | 365..824, 459 px (455 inside) | 136.5 px (30 %) | 72 px, 113..185 |
| 390 x 844, three-line prompt (*Best Picture*) | 422..824, 402 px | 119.3 px | 72 px, 95..167 |
| 412 x 839 (Pixel 7) | 365..819, 454 px | 135 px | 72 px, 111..183 |
| 390 x 464 (keyboard open) | 234..444, 210 px (206 inside) | 100 px (the clamp's floor; 30 % would be 62) | 72 px, whole: 76..148, keel 145.5 |
| 320 x 568 | 312..548, 236 px | 100 px | 72 px, 76..148 |
| 320 x 568, three-line prompt (*Best Picture*) | 365..548, 183 px (Submit's bottom 353) | 100 px | 72 px, whole: 76..148 of 179 (v3.1's fixed anchor clipped his propeller here) |
| 320 x 300 (keyboard open) | 234..394, 160 px (156 inside) | 100 px | 72 px, whole: keel 145.5 of 156 |
| 900 x 800 | panel x 616..884, 36..780, 268 x 744 | 222 px (30 %) | 96 px |
| 916 / 931 / 951 x 800 | panel x 616..900 / 915 / 935, 284 / 299 / 319 px wide | 222 px | 96 px |
| 900 x 700 | panel x 616..884, 36..680, 268 x 644 | 192 px | 96 px |
| 1280 x 800 | right-hand panel x 780..1100, 36..780, 744 px | 222 px (30 %) | 96 px |
| 1280 x 720 | right-hand panel, 36..700, 664 px | 198 px (30 %) | 96 px |
| 1280 x 600 and 1024 x 600 (short desktop) | right-hand panel, 36..580, 544 px | 162 px | 96 px |

In the 268 px panel the landmarks keep out of Bobbin's lane by the clamp of 3.8:
`v31/lane-check.cjs` finds no landmark box crossing Bobbin's box at 320, 390, 900, 916, 931, 951
or 1280 px. Between 900 and about 935 px the wreck's stern runs up to 20 px past the frame and is
clipped by it; the anglerfish's tail loses up to 4 px.

**The camera anchor (D2, at every width; v3.2).** The camera sits at a fixed fraction of the
window's inner height on every screen size: `--dive-anchor: clamp(100px, 30%, 240px)` on `:root`.
v3.1 used a fixed 136 px below 900 px, a departure from D2 that the orchestrator had not ratified;
v3.2 withdraws it. The floor keeps Bobbin whole in the shortest windows (the keyboard-open 206 px
inside at 390 x 464 and the 156 px of 320 x 300: his keel is 145.5 px below the inner top), and
the ceiling keeps the slice's 260 px above the camera sufficient (3.5). The anchor is never
transitioned and never touches the column's transform, so D2's keyboard clause holds: opening or
closing the keyboard never fires a transition or a dive. Bobbin sits 12 px (desktop 16 px) below
the camera line, so at 0 m he floats with his hatch above the waterline.

**What the keyboard moves (accepted).** On phones the window's height changes when the keyboard
opens or closes, and the keyboard closes as a result lands (the form unmounts and Next takes the
focus). At 390 x 844 the compact block (`max-height: 640px` and `max-width: 899px`, 4.3) makes the
HUD 48 px, the stage row 66 px and the window's top margin 12 px. When the keyboard closes, the
window's top edge goes from y 234 to y 365 (131 px), its height from 210 to 459 px, and the camera
line from 100 to 136.5 px inside it. The OS dismisses the keyboard asynchronously, so this
happens during the first 200 to 300 ms of the descent. It is one rigid move: the camera carries
both the column and Bobbin's rig, so the whole scene drops 131 px with the frame and a further
36.5 px inside it, while the water keeps scrolling past him. The column's transform is not
touched, so no transition fires and the descent's geometry (travel, cable, rings, timing) is
unchanged. The same rigid move happens, the other way, when the keyboard opens during a carried
descent (Next focuses the input, 3.6), and on Next when the new prompt has a different number of
lines (the window starts lower and the camera sits at 30 % of its new height). The only way to
avoid these moves would be to keep the compact layout after the keyboard has closed, and that
would hide the card's room.

**Tablets (900 px and wider).** A tablet keyboard that resizes the viewport
(`interactive-widget=resizes-content`) changes the panel's height, and the camera line moves by
30 % of the change with no transition, exactly as on phones. A desktop keyboard never resizes the
viewport.

### 3.5 The camera, the column slice and the cable

Inside the window, a zero-height **camera** element sits at the anchor. Bobbin's **rig** is
fixed on the camera line at the window's horizontal centre. The **column** hangs from the camera
and is the only thing that moves: `transform: translateY(-(depthM - baseM) * 0.5px)`.

**The slice (bounded layer).** The column is not the whole ocean. It is a slice 1,400 px tall
that starts 260 px above the camera line: the depths from `baseM - 520 m` to `baseM + 2,280 m`,
where `baseM` is the depth at which this window was mounted (the start of the round). 260 px
covers the largest anchor (240 px); 1,140 px below covers the most window below the anchor
(529 px: a 760 px window, 756 px inside, below its 30 % anchor of 227 px) plus the largest
descent (500 px), with 111 px to spare. `RoundScreen` is keyed per round, so each round
mounts a new slice anchored at its starting depth with `transform: none`, finalization moves it
once, and Next mounts the next slice at the new depth (no re-anchoring logic, no
`transitionend`). Positions inside the slice: `y(m) = (m - sliceTopM) * 0.5` px with
`sliceTopM = baseM - 520 - carryM`.

**The carried slice (v3.1).** When Next is pressed while the previous round's descent is still
playing, the new window mounts with a carry (3.6). It must show the water above its own start
while it finishes the move, so its slice is extended upwards by the carried distance:
`carryM = toM - fromM` of the carried descent (0 without a carry, at most 1,000 m = 500 px). The
column's `top` becomes `-(260 + 0.5 * carryM)` px and its height `1400 + 0.5 * carryM` px (at
most 1,900 px). Below the camera nothing changes, so this round's own landing still fits. That
works because the window always mounts with `transform: none` at its own `baseM`.

The slice's water is one static gradient computed in JS from the zone stops, with stop
positions that may fall outside the slice (the browser draws the visible part correctly):

```ts
const y = (m: number) => (m - sliceTopM) * 0.5          // sliceTopM = baseM - 520 - carryM
background = `linear-gradient(to bottom, var(--sky-top) ${y(-520)}px, var(--sky-horizon) ${y(0)}px,
  var(--w0) ${y(0)}px, var(--w200) ${y(200)}px, var(--w1000) ${y(1000)}px, var(--w2500) ${y(2500)}px,
  var(--w5000) ${y(5000)}px, var(--w7000) ${y(7000)}px)`
```

**The cable pays out.** Bobbin hangs from the pulley of the support ship's A-frame, 62 px above
the surface. The cable is a 2 px element **inside the column**, `top: cableTop; height: 1px;
transform-origin: top; transform: scaleY(L)`, with `cableTop = max(y(0) - 62, -40)` and
`L = y(depthM) - cableTop`. Its lower end lies on the camera line, behind Bobbin's hull, and it
passes through his hatch ring. When the round finalizes, the column's translate changes by
`-0.5 * delta` px and the cable's scale grows by `0.5 * delta` px, both with the same duration
and easing: both are affine in the eased progress, so the cable's lower end stays on Bobbin at
every frame while the cable visibly pays out from the surface.

**Stops.** One 18 x 18 `--surface` plate per played round sits on the cable at that round's
cumulative depth, holding a 12 px `TierMark` (scoring rounds centred on the cable; zero rounds
nudged 14 px right with the `zero` mark). As Bobbin descends, earlier stops slide up the cable
above him: the trail of the dive.

**The newest stop waits for him (decided, v3.1).** `stopsKey` includes the round that has just
finalized, so on the landing commit its stop is already in the column at the destination depth,
250 to 500 px below Bobbin. Drawn at once, it would ride up the cable to meet him like a target
marker. Instead the landing round's stop gets `dive__stop--new`: `animation: stop-pop 300ms
var(--ease-pop) calc(var(--dive-ms) - var(--elapsed, 0ms)) both`. It is invisible (the first
keyframe is opacity 0) until he arrives, then pops in behind his hull at `DIVE_MS`, so the
trail never shows a marker ahead of him. The
same class is used in a carried window (3.6). Under reduced motion, on a reload and in jsdom it is
simply present.

DOM (round and start modes; `aria-hidden` on the whole window; the `.dive-wrap` is rendered by the
screen around `DiveWindow`, whose root is `.dive`, and the sound toggle of should item 18 is the
wrap's second child, see 6.10):

```html
<div class="dive-wrap">                                <!-- rendered by StartScreen / RoundScreen -->
<div class="dive dive--round [dive--warn | dive--urgent] [dive--carry] [dive--carry-lamp]" aria-hidden="true" data-zone="lantern-dark"
     style="--dive-ms:1100ms; --tilt:18deg; --spins:5; --spin-ms:240ms; --lamp-delay:79ms; --ring-colour:var(--tier-uncommon)
            [; --elapsed:640ms; --carry-y:500px; --cable-from:<L - 500>]">       <!-- the bracketed variables only on a carried window -->
  <div class="dive__camera">
    <div class="dive__column" style="top: <-(260 + carryM / 2)>px; height: <1400 + carryM / 2>px; transform: translateY(-250px)">
      <div class="dive__water" style="inset:0; background: linear-gradient(...)"></div>
      <div class="dive__shade"></div>                                              <!-- the clock shade, 4.2 -->
      <div class="dive__snow" style="top: <max(y(200), -40)>px; height: <y(1000) - top>px"></div>   <!-- when y(1000) is in the slice -->
      <div class="dive__snow dive__snow--deep" style="top: <max(y(1000), -40)>px; bottom: 0"></div>
      <div class="dive__surface" style="top: <y(0) - 1>px"></div>                 <!-- when in the slice -->
      <svg class="dive__lm dive__lm--moon" .../> <svg class="dive__lm dive__lm--sun" .../> <!-- 3.8 -->
      <svg class="dive__lm dive__lm--ship" .../> ... one <svg class="dive__lm dive__lm--{id}"> per landmark in the slice
      <div class="dive__zone dive__zone--deep" style="top: <y(1000)>px"></div>   <!-- --deep for 1,000 m and below -->
      <div class="dive__plate" style="top: <y(1000) + 6>px">Lantern Dark</div>
      <div class="dive__plate dive__tag" style="top: <y(1000) + 6>px">1,000 m</div>
      <div class="dive__cable" style="top: <cableTop>px; transform: scaleY(<L>)"></div>
      <span class="dive__stop" style="top: <y(300)>px"><TierMark kind="less-obvious" size=12/></span>  <!-- per played round; dive__stop--new on the landing one -->
      <div class="dive__splash" style="top: <y(0)>px"><span class="dive__splash-ring"></span><span class="dive__drop" style="--i:0; --dx:-14px"></span> x3</div>   <!-- motion only: a scoring landing from 0 m -->
    </div>
    <div class="dive__rig">
      <div class="dive__bobbin"><div class="dive__pose [dive__pose--cheer | dive__pose--carry-cheer]"><Bobbin .../></div></div>
      <svg class="dive__bubbles" viewBox="66 2 26 26">three stroked circles</svg>
      <!-- motion only, landing only (React keys l-ring-i, l-wake-i, ...; a carried window's are c-ring-i, c-wake-i, ..., 3.6): -->
      <span class="dive__ring" style="--i:0"></span> ... one per sonar ring (1 to 5)
      <span class="dive__wake" style="--i:0; --x:-22px; --s:7px; --dx:-10px"></span> ... one per wake bubble (2 to 8)
      <span class="dive__sigh"></span>   <!-- zero outcomes only -->
      <span class="dive__sigh dive__sigh--sweat"></span>   <!-- motion only, in play: once on entering the urgent band -->
      <span class="dive__arrive">+500 m</span>   <!-- a scoring landing (static text; present at rest under reduced motion) -->
    </div>
  </div>
  <div class="dive__rush">                         <!-- motion only, landing only: RUSH[tier] speed streaks -->
    <span class="dive__streak" style="--i:0; --x:8%; --len:22px"></span> ...
  </div>
</div>
</div>
```

The CSS is `dive.css` in the brief folder, sections `dive window` and `bobbin`; the rules this
document depends on are quoted where they are specified. The core:

```css
.dive-wrap { position: relative; flex: 1 1 auto; min-height: 180px; max-height: 760px; margin-top: 16px; }
.dive { position: absolute; inset: 0; --t0: calc(var(--elapsed, 0ms) * -1);
  border: 2px solid var(--frame); border-radius: 16px; overflow: hidden; isolation: isolate; contain: paint;
  background: var(--w0); }
.dive__camera { position: absolute; left: 0; right: 0; top: var(--dive-anchor); height: 0; }
.dive__column { position: absolute; left: 0; right: 0; top: -260px; height: 1400px;
  transition: transform var(--dive-ms, 0ms) var(--ease-dive); }
.dive__column > * { position: absolute; }
.dive__cable { left: calc(50% - 1px); width: 2px; height: 1px; transform-origin: top;
  background: linear-gradient(to right, var(--cable-dark) 50%, var(--cable-pale) 50%);
  opacity: 0.85; transition: transform var(--dive-ms, 0ms) var(--ease-dive); }
.dive__rig { position: absolute; left: 50%; top: 0; width: 0; height: 0; z-index: 2; }
.dive__bobbin { position: absolute; width: var(--bobbin-size); height: var(--bobbin-size);
  left: calc(var(--bobbin-size) / -2); top: calc(var(--bobbin-drop) - var(--bobbin-size) / 2);
  animation: bob 3.2s ease-in-out infinite; }
:root { --bobbin-size: 72px; --bobbin-drop: 12px; --ring-size: 80px;
  --dive-anchor: clamp(100px, 30%, 240px);                                 /* D2: one fraction at every width (3.4) */
  --lane-half: calc(var(--bobbin-size) / 2 + 4px);                         /* 3.8 */
  --bobbin-keel: calc(var(--bobbin-drop) + var(--bobbin-size) * 0.465); }  /* his propeller tips below the camera line */
@media (min-width: 900px) { :root { --bobbin-size: 96px; --bobbin-drop: 16px; --ring-size: 104px; } }
```

`--dive-ms` is `0ms` while the round is active and on every non-landing render, and
`DIVE_MS[tier]` on the commit that finalizes a scoring round; the column's transform changes
only on that commit. Neither the keyboard, nor a resize, nor a clock tick can change the
transform, so no other transition can ever fire. A carried window (3.6) also sets `--dive-ms`
to the carried tier's duration from its mount. That only drives its carried animations
(`dive-carry`, `cable-carry`, the carried pose and the carried children, 3.6), because its
transform does not change until its own landing, which sets the new tier's duration on the same
commit.

### 3.6 The descent, per tier

All five tiers share one mechanism with five dials (`src/ui/depth.ts`; D2 takes duration, tilt
and bubble counts from O1):

| Tier | Travel | `DIVE_MS` | Tilt (`TILT_DEG`) | Wake bubbles | Speed streaks (`RUSH`) | Sonar rings | Propeller | Lamp | Cheer on arrival | Card count (`COUNT_MS`) |
|---|---|---|---|---|---|---|---|---|---|---|
| Familiar | 50 px | 700 ms | 16 deg | 2 | 0 | 1 | 3 spins of 240 ms | on if 1,000 m is crossed | no | 300 ms |
| Less obvious | 150 px | 900 ms | 16 deg | 3 | 2 | 2 | 4 x 240 ms | same | no | 400 ms |
| Uncommon | 250 px | 1,100 ms | 18 deg | 4 | 4 | 3 | 5 x 240 ms | same | no | 500 ms |
| Obscure | 375 px | 1,400 ms | 20 deg | 5 | 6 | 4 | 6 x 240 ms | same | **yes** | 650 ms |
| Exceptional | 500 px | 1,800 ms | 24 deg | 8 | 10 | 5 | 12 x 150 ms (faster) | same | **yes** | 850 ms |

Every tier also gets the **arrival tag** at `DIVE_MS`, and the first plunge from 0 m, whatever
its tier, gets the **surface splash** (both below).

`--spins = ceil(DIVE_MS / spinMs)`. Timeline of a scoring result, t = 0 at the commit that
finalizes the round:

| t | What happens | How |
|---|---|---|
| 0 | The card lands (opacity 0.6 to 1, rise 10 px, 280 ms); Next is focused; the card numeral counts 0 to +N and the HUD score counts `total - N` to `total`, both over `COUNT_MS[tier]` | `result-in`; `CountUp` |
| 0 | **The descent**: the column translates up by `0.5 * delta` px and the cable grows by the same, over `DIVE_MS[tier]` with `--ease-dive`; the HUD depth counts `depth - delta` to `depth` over the same duration with ease-out cubic, so the digits and the water agree | CSS transition; `useCountUp` |
| 0 | Bobbin swings on his cable: rotate to `+tilt` and drop 8 px at 30 %, swing back to `-0.35 * tilt` at 65 %, rest at 100 % (pendulum around the hatch ring); his pupils look down 2 px; the propeller spins | `swing` on the svg, `look-down`, `prop-spin` |
| 0 + 70 i ms | Wake bubble i rises 150 px from beside the hatch, drifting `--dx`, fading in then out over `0.8 * DIVE_MS` (the water rushing past) | `wake` |
| 0 (from 0 m only) | **Surface splash**: a flattened ring on the waterline widens (scaleX 0.4 to 1.6, opacity 0.9 to 0, 600 ms) and three droplets hop on short arcs (500 ms, 40 ms apart). It sits in the column at `y(0)`, so it rises with the surface as he goes under. 4 nodes | `splash`, `drop` |
| 0 + 60 i ms | **Speed streak** i (`RUSH[tier]` of them, 0 / 2 / 4 / 6 / 10) rises from below the window to above it over `0.7 * DIVE_MS`, linear: a 2 px line of `--bubble` at opacity 0.5, 14 to 28 px long, at a fixed x outside Bobbin's lane. It is a foreground layer moving faster than the column, so an Exceptional reads as speed and a Familiar stays a nudge | `rush` |
| when the eased descent crosses 1,000 m | The lamp comes on: the cone, the halo and the warm glass fade in and the mouth turns dark, 600 ms, once; it stays on for the rest of the game | `transition-delay: var(--lamp-delay)` = `round(DIVE_MS * (1 - cbrt(1 - (1000 - from) / (to - from))))` |
| when the eased count crosses a boundary | The HUD zone word changes ("THE GLOAMING" to "LANTERN DARK"), on the same frame the zone line passes behind Bobbin | the zone word is computed from the count's eased value (6.4) |
| `DIVE_MS - 150 + 110 i` ms | Sonar ring i expands from Bobbin in the tier colour (scale 0.5 to 2.1, opacity 0 to 0.9 to 0, 900 ms, `--ease-flare`): rings = tier index, the arrival ping | `sonar` |
| `DIVE_MS` | Obscure and Exceptional: Bobbin **cheers**: hops 8 px with a 4 deg rock (600 ms, `--ease-pop`), his eyes squint into arcs, his fins go up and his smile grows (900 ms) | `hop`, `squint`, `fin-up-*`, `grin` |
| `DIVE_MS` | **Arrival tag**: "+500 m" on an 18 px `--surface` plate beside the rig (`left: size / 2 + 8px`) pops in (opacity 0 to 1, scale 0.8 to 1, 250 ms `--ease-pop`) and stays until Next. `--accent-ink` on `--surface`, 11.15 / 7.08:1. It puts the depth change where the eye is, like a +XP tag; the card's dive line says the same in words. 1 node | `tag-in` |
| `DIVE_MS` | The landing round's stop pops in behind his hull (3.5) | `stop-pop` |

Zero outcomes (not in bank, skipped, timed out): nothing moves and nothing counts. Bobbin
**shrugs**: his fins droop 22 deg and come back (800 ms: the droop takes 400 ms, D1's figure, he
holds it to 70 %, then the fins come back), and one grey bubble rises 22 px and fades (1,100 ms).
The card's dive line says *Holding at 900 m*.

**Next mid-descent: the carry (v3.1, must).** Next is focused on the result's commit and is live
after 300 ms, and many players press Enter twice. In v3 that re-keyed `RoundScreen` and mounted
the next window at the final depth, so the descent jumped to its end. That cut the Exceptional
most of all, because its payoff comes late: most of the 500 px sweep after 600 ms, the rings
from 1,650 ms and the cheer at 1,800 ms. v3.1 keeps the descent going in the next round's
window. It uses negative animation delays, with no rAF and no measuring:

1. **Record.** `src/ui/landing.ts` (new; module state only, no storage, no listener) exports
   `recordLanding(rec)`, `readLanding()` and the pure `carryFor(rec, { attemptId, roundIndex,
   now, motion })`. On the commit that lands a scoring round, `RoundScreen` calls `recordLanding({
   attemptId, roundIndex, fromM, toM, tier, at: performance.now() })` from a `useLayoutEffect`
   keyed on `landing`. It is a layout effect so that `at` falls within a frame of the commit that
   started the CSS transition. A zero landing records `null`. `depth.ts` stays pure.
2. **Read once.** The next `RoundScreen` reads `carryFor(readLanding(), ...)` once, in a
   `useState` initializer, and only when it mounts live (`mountedLive`). `carryFor` returns
   `{ fromM, toM, tier, elapsedMs }` only if the record has the same `attemptId`, its
   `roundIndex` is this round's index minus 1, motion is allowed, and `elapsedMs = now - at` is
   under `DIVE_MS[tier] + 1100` (the last ring ends at `DIVE_MS + 1190`). Otherwise it returns
   `null`. Reduced motion, a reload (the module state is empty), Resume and jsdom therefore never
   carry. The window receives three primitives that never change for its life: `carryM`
   (`toM - fromM`, 0 for none), `carryTier` and `carryElapsed`. `memo` still skips every tick.
3. **Geometry.** The window mounts at its own `baseM` (= `toM`) with `transform: none`, as
   always, and its slice is extended upwards by `carryM` (3.5). It gets `dive--carry` and
   `--elapsed: <carryElapsed>ms`, `--dive-ms`, `--tilt`, `--spin-ms`, `--spins` and
   `--ring-colour` of the carried tier, `--carry-y: <carryM / 2>px` and `--cable-from: <L -
   carryM / 2>`:

   ```css
   .dive { --t0: calc(var(--elapsed, 0ms) * -1); }
   .dive--carry .dive__column { animation: dive-carry var(--dive-ms) var(--ease-dive) var(--t0) both; }
   .dive--carry .dive__cable { animation: cable-carry var(--dive-ms) var(--ease-dive) var(--t0) both; }
   @keyframes dive-carry { from { transform: translateY(var(--carry-y)); } }   /* to: the resting transform, none */
   @keyframes cable-carry { from { transform: scaleY(var(--cable-from)); } }   /* to: the resting scaleY(L) */
   ```

   A negative delay starts the same `--ease-dive` curve part of the way through, so the column
   continues the exact ease-out cubic it had in the previous window: same position, same
   velocity, no visible seam. The cable's lower end stays on Bobbin for the same reason as in
   3.5.
4. **Effects: the carried pose is a state of its own (v3.2).** A CSS animation whose name stays
   the same keeps running when only its timing changes, and a finished one with `both` fill keeps
   applying its last keyframe. So a carried pose written with the landing classes would never
   replay on the landing that follows, and its finished look-down would hold the pupils against
   the watch pose and the glance. The carried window therefore uses classes, keyframe names and
   nodes of its own:
   - **Pose.** Bobbin gets `pose="carry-dive"` (Familiar to Uncommon) or `pose="carry-cheer"`
     (Obscure, Exceptional); `Bobbin` renders `bobbin--carry-dive` for both and
     `bobbin--carry-cheer` for the second, and the pose wrapper gets `dive__pose--carry-cheer`
     (6.9, 6.10). Their rules (3.7) play `swing-c`, `look-down-c`, `prop-spin-c`, `hop-c`,
     `squint-c`, `hide-c`, `fin-up-l-c`, `fin-up-r-c` and `grin-c`, copies of the landing
     keyframes under new names, with delays written `var(--t0)` or `calc(<delay> -
     var(--elapsed))` and **`animation-fill-mode: backwards`**: during a positive delay the first
     keyframe (the rest pose) applies, and once a carried animation ends it stops applying, so
     the watch pupils and the glance take over (3.7).
   - **Children.** It mounts only the motion children still alive at `elapsed`: ring i if
     `DIVE_MS - 150 + 110 i + 900 > elapsed`, wake i if `70 i + 0.8 DIVE_MS > elapsed`, streak i
     if `60 i + 0.7 DIVE_MS > elapsed`, the splash if `fromM === 0` and `elapsed < 620`, from the
     pure `aliveAt(kind, i, tier, elapsed)` in `landing.ts`. They are keyed `c-ring-i`,
     `c-wake-i`, `c-streak-i` and `c-splash`, and their rules subtract `var(--elapsed, 0ms)` from
     their delays. The arrival tag is not carried: it belongs to the result moment. The carried
     round's stop gets `dive__stop--new`.
   - **Landing rules** keep the delays they have (`var(--t0, 0ms)` or `calc(<delay> -
     var(--elapsed, 0ms))`): the term is 0 on every landing, because the landing commit drops
     `--elapsed`.
5. **The lamp.** If the carried move crosses 1,000 m (`fromM < 1000 <= toM`), the window gets
   `dive--carry-lamp` and `--lamp-delay = crossingDelayMs(fromM, toM, 1000, DIVE_MS)`. Bobbin
   mounts lit, so the opacity transition cannot fire; instead the `lamp-on` / `lamp-off`
   keyframes (3.9) run with delay `calc(var(--lamp-delay) - var(--elapsed))` and switch the lamp
   on at the crossing.
6. **HUD.** `DepthReadout` continues the count. It gets `deltaM = carryM`, `durationMs =
   DIVE_MS[carryTier]` and `skipMs = carryElapsed`, and `useCountUp`'s new optional `skipMs`
   starts the eased clock that far in (6.3). The zone word follows the eased value, so the
   numbers and the water still agree. The score shows its final value at once; its count is at
   most 850 ms and the round counter has changed anyway.
7. **End.** When this window's own round lands, the same commit drops `dive--carry`,
   `dive--carry-lamp` and `--elapsed`, swaps the carried pose for the landing pose
   (`bobbin--carry-dive`, `bobbin--carry-cheer` and `dive__pose--carry-cheer` out; `bobbin--dive`,
   `bobbin--cheer` and `dive__pose--cheer`, or `bobbin--shrug`, in) and unmounts the carried
   children (`landing !== 'none'` wins). Because the animation names change, the landing's
   `swing`, `look-down`, `prop-spin` and cheer start fresh. Because the landing's children are
   keyed `l-ring-i`, `l-wake-i`, `l-streak-i`, `l-splash`, `l-sigh` and `l-arrive`, React mounts
   new nodes, so the rings play again and their number equals the landing's tier index (D6).
   The svg is not remounted, so the lamp's opacity transition can still fire. The column's new
   transition starts from its current animated value, because CSS Transitions take the
   before-change style with running animations applied, so a very fast answer during a carry
   does not snap. `v32/carry-cascade.cjs` checks the cascade in Chromium: a carried cheer runs
   `swing-c`, `look-down-c` + `hide-c` and `hop-c`; on landing the same svg node runs a fresh
   `swing` (currentTime 50 ms after the commit, running) and the pupils `look-down`; a finished
   carried pose with the box holding text leaves the pupils at the watch pose
   (`matrix(1, 0, 0, 1, -1, -2)`); a hint during a carry plays `glance`; a landing after a hint
   in the same round plays `look-down`.

What stays the same: the clock still starts at display; typing and the input focus are never
blocked; the prompt is static at t = 0; `NEXT_GUARD_MS` stays 300. Every carried effect is a
finite animation inside the `aria-hidden` window. With reduced motion there is no carry, so
`document.getAnimations()` is still empty.

**Reduced motion.** The global `prefers-reduced-motion: reduce` rule removes every animation
and transition; `useReducedMotion()` keeps the rings, the wake bubbles, the streaks, the splash,
the sigh and the sweat bubble from mounting, and `carryFor` returns `null`. Bobbin simply appears
at his new depth, upright, lamp on when at 1,000 m or deeper; the arrival tag and the newest stop
are present at rest; the HUD numbers are final at once; `document.getAnimations()` is empty on
the round screen and after a result (e2e/motion.spec.ts).

**Landing only.** Every effect in this section plays only when the round finalized while its
`RoundScreen` was mounted (`landing`, 6.12), or continues in the next window through the carry.
A reload onto a finalized round mounts the window already at the final depth, Bobbin upright,
nothing counting, no arrival tag.

### 3.7 Bobbin

**Drawing.** `src/ui/assets/bobbin.svg`, copied from O2's `character.svg` and changed in three
ways (renders: `bobbin-renders.png`, `bobbin-states-240.png`):

1. The `feGaussianBlur` halo is replaced by a **radial gradient** (`bobbin-halo`: centre on the
   lens at (24, 52), r 16, `#fff3bf` at opacity 1 / 0.7 at 45 % / 0 at the rim) on a circle of
   r 16; no filter remains anywhere.
2. The lamp cone is a **linear gradient** (`bobbin-cone`, from the lens (22, 54) at opacity 0.8
   to (-20, 118) at 0), so the beam fades into the water instead of ending in a hard polygon.
3. Two parts are added: `mouth-lit` (the same smile in `#7a3418`, resting opacity 0, which
   replaces the white smile on the warm lit glass; the white one is renamed `mouth-line`, both
   inside the group `mouth`), and `sigh` (the shrug's grey bubble, resting opacity 0; the
   component draws it as the rig's `.dive__sigh` instead).

The 2.5-unit `#2a2420` outline, the palette and the named groups are kept. 120 x 120 viewBox,
`overflow: visible` (the cone reaches x -34, y 124).

**Component.** `Bobbin.tsx` transcribes the drawing into JSX: every `id="x"` becomes
`className="bobbin__x"`; the two gradient ids become `${uid}-halo` and `${uid}-cone` with `uid =
useId().replace(/[^a-zA-Z0-9_-]/g, '')` (two Bobbins can be on a page); the `bubbles` and `sigh`
groups are not rendered inside the svg (the rig draws them as their own elements so their loops
are composited). Parts: `bobbin__lamp`, `bobbin__lamp-cone`, `bobbin__lamp-halo`,
`bobbin__limbs`, `bobbin__fin-left`, `bobbin__fin-right`, `bobbin__prop`, `bobbin__prop-blades`,
`bobbin__body`, `bobbin__rivets`, `bobbin__lamp-lens`, `bobbin__glass`, `bobbin__glass-lit`,
`bobbin__porthole-bolts`, `bobbin__face`, `bobbin__eyes`, `bobbin__pupils`, `bobbin__cheeks`,
`bobbin__mouth`, `bobbin__mouth-line`, `bobbin__mouth-lit`. 64 DOM nodes.

**States** (transform and opacity only; every resting style is the idle, finished state):

| State | When | Class / element | What moves | Timing |
|---|---|---|---|---|
| Idle bob | always (start, round, summary) | `.dive__bobbin` (HTML wrapper, composited) | translateY 0 to -3 px to 0 | `bob` 3.2 s ease-in-out infinite |
| Idle bubbles | always | `.dive__bubbles` (HTML-level svg, composited) | three bubbles rise 20 px and fade | `bubbles` 2.8 s ease-in infinite |
| Sinking | a scoring round lands | `.bobbin--dive` on the svg | svg swings on the hatch ring (`transform-origin: 50% 7.5%`); `bobbin__pupils` translateY 2 px; `bobbin__prop-blades` scaleX 1 to 0.2 to 1 | `swing` `DIVE_MS` `--ease-swing`; `look-down` `DIVE_MS`; `prop-spin` `--spin-ms` x `--spins` |
| Sinking, carried (v3.2) | a descent continues across Next (3.6) | `.bobbin--carry-dive` on the svg | as Sinking | `swing-c`, `look-down-c`, `prop-spin-c`, delays from `--elapsed`, `backwards` fill |
| Lamp on | `depthM >= 1000` | `.bobbin--lit` | `lamp-cone` 0 to 1, `lamp-halo` 0 to 1, `glass-lit` 0 to 0.92, `mouth-lit` 0 to 1, `mouth-line` 1 to 0 | opacity transition 600 ms ease, delay `--lamp-delay`; on mount already lit with no transition |
| Cheer | Obscure or Exceptional lands | `.bobbin--cheer` on the svg + `.dive__pose--cheer` on the pose wrapper | pose wrapper hops; eyes `scaleY(0.3)` (origin 50 % 20 %), pupils hidden; fins rotate 35 deg up; mouth `scale(1.45)` | `hop` 600 ms `--ease-pop` at `DIVE_MS`; `squint`, `hide`, `fin-up-l/r`, `grin` 900 ms at `DIVE_MS` |
| Cheer, carried (v3.2) | a carried Obscure or Exceptional descent (3.6) | `.bobbin--carry-dive.bobbin--carry-cheer` + `.dive__pose--carry-cheer` | as Cheer | `hop-c`, `squint-c`, `hide-c`, `fin-up-l-c` / `-r-c`, `grin-c` at `DIVE_MS - elapsed`, `backwards` fill |
| Shrug | a zero outcome lands | `.bobbin--shrug` + `.dive__sigh` | fins rotate 22 deg down (400 ms, D1), hold, and come back; one grey bubble rises 22 px | `droop-l/r` 800 ms (down by 50 %, held to 70 %, back); `sigh` 1,100 ms |
| Glance | each ambiguity or empty-box hint | `bobbin__pupils--glance` on the pupils group, re-keyed by the hint count; rendered only in the idle and carried poses (6.9) | pupils dip 1 px, look up to translate(0, -3px), and return to their rest pose (the watch pose while the box holds text) | `glance` 400 ms, `backwards` fill |
| Watch (v3.1) | the answer box holds text while the round is active (`watching`) | `.bobbin--watch` on the svg | pupils held at `--pupil-rest: translate(-1px, -2px)`, looking up toward the stage; back when the box is emptied | a 200 ms transform transition; a held state, not a loop |
| Startle (v3.1) | the timer enters the warn band (10 s) | `.dive--warn` on the window | eyes scaleY 1 to 1.15 to 1, once | `startle` 300 ms |
| Sweat (v3.1) | the timer enters the urgent band (5 s); motion only | `.dive__sigh--sweat` in the rig (the sigh element and keyframe, `--bubble` stroke, on the other side of the hull) | one white bubble rises 22 px and fades | `sigh` 1,100 ms |
| Lamp on, carried | a carried descent crosses 1,000 m (3.6) | `.dive--carry-lamp` | the lamp parts as in Lamp on | `lamp-on` / `lamp-off` 600 ms, delay `--lamp-delay - --elapsed` |
| Reduced motion | `prefers-reduced-motion: reduce` | all | nothing; lamp lit when deep; the watch pupils and the clock shade apply at once | 0 |

Three wrappers carry three transforms so animations never fight over one property:
`.dive__bobbin` (bob) > `.dive__pose` (hop) > `svg.bobbin` (swing). Fins use `transform-box:
view-box` with origins (30, 73) and (90, 73); eyes and mouth use `transform-box: fill-box`.

The keyframes (from `dive.css`):

```css
@keyframes bob { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-3px); } }
@keyframes bubbles { 0% { transform: translateY(6px); opacity: 0; } 20% { opacity: 0.9; } 100% { transform: translateY(-14px); opacity: 0; } }
@keyframes swing { 0% { transform: none; } 30% { transform: translateY(8px) rotate(var(--tilt)); }
  65% { transform: translateY(2px) rotate(calc(var(--tilt) * -0.35)); } 100% { transform: none; } }
@keyframes look-down { 0% { transform: none; } 12%, 85% { transform: translateY(2px); } 100% { transform: none; } }
@keyframes prop-spin { 0%, 100% { transform: scaleX(1); } 50% { transform: scaleX(0.2); } }
@keyframes hop { 0% { transform: none; } 40% { transform: translateY(-8px) rotate(4deg); } 100% { transform: none; } }
@keyframes squint { 0% { transform: none; } 15%, 85% { transform: scaleY(0.3); } 100% { transform: none; } }
@keyframes hide { 0%, 100% { opacity: 1; } 15%, 85% { opacity: 0; } }
@keyframes fin-up-l { 0% { transform: none; } 30%, 80% { transform: rotate(35deg); } 100% { transform: none; } }
@keyframes fin-up-r { 0% { transform: none; } 30%, 80% { transform: rotate(-35deg); } 100% { transform: none; } }
@keyframes grin { 0% { transform: none; } 15%, 85% { transform: scale(1.45); } 100% { transform: none; } }
@keyframes droop-l { 0% { transform: none; } 50%, 70% { transform: rotate(-22deg); } 100% { transform: none; } }   /* 800 ms */
@keyframes droop-r { 0% { transform: none; } 50%, 70% { transform: rotate(22deg); } 100% { transform: none; } }
@keyframes glance { 0%, 100% { transform: var(--pupil-rest); } 15% { transform: translate(0, 1px); }
  40%, 75% { transform: translate(0, -3px); } }   /* the pupil's top stays inside the eye white (55.3 against 55) */
@keyframes startle { 0%, 100% { transform: none; } 40% { transform: scaleY(1.15); } }
@keyframes sonar { 0% { opacity: 0; transform: scale(0.5); } 10% { opacity: 0.9; } 100% { opacity: 0; transform: scale(2.1); } }
@keyframes wake { 0% { opacity: 0; transform: translate(0, 0) scale(0.6); } 15% { opacity: 0.9; }
  100% { opacity: 0; transform: translate(var(--dx), -150px) scale(1); } }
@keyframes sigh { 0% { opacity: 0; transform: none; } 20% { opacity: 1; } 100% { opacity: 0; transform: translateY(-22px); } }
```

Every delayed effect (rings, wake, cheer, sigh, streaks, droplets, the newest stop, the arrival
tag) uses `animation-fill-mode: both` and a first keyframe that is invisible or identical to the
rest state, so it shows nothing during its delay (the mock caught a ring keyframe that started
visible; it is fixed above). The carried pose uses `backwards` instead (3.6 step 4), and so does
the glance. Landing delays may subtract `var(--elapsed, 0ms)`: only a carried window sets
`--elapsed`, and the landing commit drops it, so on a landing the delays are as written.

Wake bubble constants (`WAKE`, index 0 to 7): `x` -22 / 14 / -8 / 24 / -30 / 4 / 18 / -16 px,
size 7 / 5 / 9 / 6 / 5 / 8 / 6 / 7 px, drift `dx` -10 / 8 / -4 / 12 / -14 / 2 / 10 / -8 px; a tier
uses the first `WAKE_BUBBLES[tier]` of them. Ring and wake CSS:

```css
.dive__ring { position: absolute; left: calc(var(--ring-size) / -2); top: calc(var(--bobbin-drop) - var(--ring-size) / 2);
  width: var(--ring-size); height: var(--ring-size); border-radius: 50%; border: 2px solid var(--ring-colour);
  opacity: 0; animation: sonar 900ms var(--ease-flare) both;
  animation-delay: calc(var(--dive-ms) - 150ms + var(--i) * 110ms - var(--elapsed, 0ms)); }
.dive__wake { position: absolute; width: var(--s); height: var(--s); left: var(--x); top: calc(var(--bobbin-drop) - var(--bobbin-size) * 0.45);
  border: 1.5px solid var(--bubble); border-radius: 50%; opacity: 0;
  animation: wake calc(var(--dive-ms) * 0.8) var(--ease-out) both; animation-delay: calc(var(--i) * 70ms - var(--elapsed, 0ms)); }
```

The v3.1 effects (from the last section of `dive.css`):

```css
.dive__splash-ring { position: absolute; left: -40px; top: -6px; width: 80px; height: 12px; border: 2px solid var(--bubble);
  border-radius: 50%; opacity: 0; animation: splash 600ms var(--ease-out) var(--t0) both; }
.dive__drop { position: absolute; left: -2px; top: -4px; width: 4px; height: 6px; border-radius: 50%; background: var(--bubble);
  opacity: 0; animation: drop 500ms var(--ease-out) calc(var(--i) * 40ms - var(--elapsed, 0ms)) both; }
.dive__rush { position: absolute; inset: 0; z-index: 1; pointer-events: none; }   /* above the column, below the rig */
.dive__streak { position: absolute; top: 100%; left: var(--x); width: 2px; height: 100%;   /* one window tall: -100% = the window */
  animation: rush calc(var(--dive-ms) * 0.7) linear calc(var(--i) * 60ms - var(--elapsed, 0ms)) both; }
.dive__streak::before { content: ''; position: absolute; top: 0; left: 0; width: 2px; height: var(--len); border-radius: 1px;
  background: var(--bubble); opacity: 0.5; }
.dive__arrive { position: absolute; left: calc(var(--bobbin-size) / 2 + 8px); top: calc(var(--bobbin-drop) - 9px); height: 18px;
  padding: 0 6px; border-radius: 5px; background: var(--surface); color: var(--accent-ink); white-space: nowrap;
  font: 700 0.6875rem/18px var(--mono); letter-spacing: 0.04em; font-variant-numeric: tabular-nums;
  animation: tag-in 250ms var(--ease-pop) var(--dive-ms) both; }
.bobbin__pupils { --pupil-rest: translate(0, 0); transition: transform 200ms ease; }
.bobbin--watch .bobbin__pupils { --pupil-rest: translate(-1px, -2px); transform: var(--pupil-rest); }
svg.bobbin .bobbin__pupils.bobbin__pupils--glance { animation: glance 400ms ease backwards; }   /* v3.2 */
.dive--warn .bobbin__eyes ellipse { transform-box: fill-box; transform-origin: 50% 50%; animation: startle 300ms ease both; }
.dive__sigh--sweat { left: calc(var(--bobbin-size) * -0.3); border-color: var(--bubble); }
@keyframes splash { 0% { opacity: 0.9; transform: scaleX(0.4); } 100% { opacity: 0; transform: scaleX(1.6); } }
@keyframes drop { 0% { opacity: 0; transform: none; } 10% { opacity: 0.9; } 50% { transform: translate(calc(var(--dx) * 0.6), -18px); }
  100% { opacity: 0; transform: translate(var(--dx), 4px); } }
@keyframes rush { from { transform: none; } to { transform: translateY(calc(-100% - 40px)); } }
@keyframes tag-in { from { opacity: 0; transform: scale(0.8); } }
```

**The pupils: one cascade (v3.2).** Four things move the pupils group, in this order of
precedence. (1) The landing's `look-down` (and `hide` in a cheer) under `.bobbin--dive` /
`.bobbin--cheer` (specificity 0,2,0). (2) The glance,
`svg.bobbin .bobbin__pupils.bobbin__pupils--glance` (0,3,1). `Bobbin` renders its class only in
the `idle`, `carry-dive` and `carry-cheer` poses (6.9), so it beats a carried look-down and never
meets a landing's. (3) The carried `look-down-c` (0,2,0, `backwards` fill, so it stops applying
when it ends). (4) The held watch pose, a static style that any running animation overrides and
that shows as soon as none runs. The glance's keyframes start and end at `var(--pupil-rest)` and
it uses `backwards` fill. So a glance while the box holds text starts from the watch pose, dips,
looks up and returns to the watch pose, and Bobbin goes on watching for the rest of the round
(v3.1's `both` fill held the glance's last keyframe and ended the watch). A glance during a carry
replaces the carried look-down for the rest of that carry: the hint is the newer event.

**The carried pose (v3.2, 3.6 step 4)**, in `dive.css`'s v3.1 section after the carry rules:

```css
.bobbin--carry-dive { animation: swing-c var(--dive-ms) var(--ease-swing) var(--t0) backwards; }
.bobbin--carry-dive .bobbin__pupils { animation: look-down-c var(--dive-ms) ease var(--t0) backwards; }
.bobbin--carry-dive .bobbin__prop-blades { transform-box: fill-box; transform-origin: center;
  animation: prop-spin-c var(--spin-ms, 240ms) linear var(--t0) var(--spins, 3) backwards; }
.dive__pose--carry-cheer { animation: hop-c 600ms var(--ease-pop) calc(var(--dive-ms) - var(--elapsed)) backwards; }
.bobbin--carry-cheer .bobbin__eyes ellipse { transform-box: fill-box; transform-origin: 50% 20%;
  animation: squint-c 900ms ease calc(var(--dive-ms) - var(--elapsed)) backwards; }
.bobbin--carry-cheer .bobbin__pupils { animation: look-down-c var(--dive-ms) ease var(--t0) backwards,
  hide-c 900ms ease calc(var(--dive-ms) - var(--elapsed)) backwards; }
.bobbin--carry-cheer .bobbin__fin-left { transform-box: view-box; transform-origin: 30px 73px;
  animation: fin-up-l-c 900ms var(--ease-pop) calc(var(--dive-ms) - var(--elapsed)) backwards; }
.bobbin--carry-cheer .bobbin__fin-right { transform-box: view-box; transform-origin: 90px 73px;
  animation: fin-up-r-c 900ms var(--ease-pop) calc(var(--dive-ms) - var(--elapsed)) backwards; }
.bobbin--carry-cheer .bobbin__mouth { transform-box: fill-box; transform-origin: 50% 0%;
  animation: grin-c 900ms ease calc(var(--dive-ms) - var(--elapsed)) backwards; }
/* swing-c, look-down-c, prop-spin-c, hop-c, squint-c, hide-c, fin-up-l-c, fin-up-r-c, grin-c:
   the keyframes of swing, look-down, prop-spin, hop, squint, hide, fin-up-l, fin-up-r, grin, copied under these names */
```

Constants (`depth.ts`): `RUSH = { familiar: 0, 'less-obvious': 2, uncommon: 4, obscure: 6,
exceptional: 10 }`. `RUSH_X` gives x 8 / 88 / 20 / 76 / 14 / 82 / 26 / 70 / 4 / 94 % and
`RUSH_LEN` gives 22 / 16 / 28 / 18 / 14 / 26 / 20 / 24 / 16 / 28 px. Every x lies outside
Bobbin's lane in the narrowest panel (264 px inside the frame: lane 80..184 px; 26 % is 69 px and 70 % is
185 px). The three splash droplets have `--dx` -14 / 4 / 16 px. Each streak is one element
(its line is the `::before`); its compositing layer is 2 px by the window's height.

### 3.8 Landmarks (D3)

Drawn in `src/ui/assets/landmarks.svg` (one nested `<svg id="lm-*">` per landmark, 1:1 in CSS
px, flat fills with Bobbin's `#2a2420` outline at 1.5 units, which is Bobbin's 2.5 units at the
72 px window size; fixed colours in both schemes; one radial gradient, the anglerfish lure).
`dive/landmarks.tsx` transcribes each into a component that returns its inner shapes, and
`PLACES` is a module constant: positions never change at runtime.

| Id | Depth of the anchor point | Anchor point in the art (y) | Horizontal | Size (px) | DOM nodes |
|---|---|---|---|---|---|
| `moon` (dark) / `sun` (light) | -250 m (in the sky strip) | centre (20) | `left: 12%` | 40 x 40 | 3 / 3 |
| `ship` | 0 m, the waterline | 70 (pulley at (6, 8)) | `left: calc(50% - 6px)` (the pulley sits over the cable) | 150 x 84 | 9 |
| `kelp` | 180 m, its base | 80 (bottom) | left 4% | 36 x 80 | 5 |
| `fish` (a school of three) | 110 m | 15 | right 8% | 60 x 30 | 6 |
| `jelly` | 420 m | 14 (bell) | right 14% | 34 x 48 | 4 |
| `jelly` | 780 m | 14 | left 10% | 34 x 48 | 4 |
| `wreck` | **1,300 m** | 30 | right 2% | 100 x 60 | 11 |
| `chest` | **1,800 m** | 22 | left 3% | 64 x 44 | 9 |
| `angler` | **2,430 m** (its whole box is above the 2,500 m line) | 26 | right 3% | 84 x 52 | 13 |
| `fishpair` (v3.1 filler: two lanternfish) | 2,900 m | 12 | right 10% | 48 x 24 | 4 |
| `pens` (v3.1 filler: three sea pens on a mound) | 3,300 m, the base | 56 | left 6% | 40 x 56 | 3 |
| `bubblecol` (v3.1 filler: a seep with a static column of five bubbles) | 3,800 m, the seep | 70 | right 8% | 30 x 70 | 4 |
| `octo` | **4,300 m** | 28 | left 4% | 64 x 56 | 7 |
| `vent` | **4,900 m**, the chimney mouth | 54 | right 5% | 56 x 96 | 6 |
| `sponge` (v3.1 filler: a glass sponge vase) | 5,000 m, its base on The Trench's line | 64 | left 6% | 36 x 64 | 4 |
| `cucumber` (v3.1 filler: a sea cucumber) | 5,400 m, its belly | 24 | left 6% | 56 x 24 | 3 |
| `tripod` (v3.1 filler: a tripod fish on its fin rays) | 6,600 m, the ray tips | 40 | left 8% | 52 x 40 | 3 |
| `floor` | its top edge at `y(7000) + var(--bobbin-keel)` | 4 | `left: 0; right: 0` (`preserveAspectRatio="none"`), plus a `#3b342c` seabed block from 40 px below it to the slice's end | 100 % x 60 | 4 |
| `flag` | its base on the floor, at `y(7000) + var(--bobbin-keel)` | 54 | `left: calc(50% + var(--lane-half))` (beside Bobbin's lane) | 40 x 56 | 6 |

**The lane clamp (v3.1).** A side inset is written `min(<inset>, calc(50% - var(--lane-half) -
<width>px))` on its side, with `--lane-half: calc(var(--bobbin-size) / 2 + 4px)` (40 px on
phones, 52 px from 900 px). So the right-hand wreck is `right: min(2%, calc(50% -
var(--lane-half) - 100px))`. In a wide window the percentage wins. In a narrow one the landmark
stops at the lane and runs off the frame instead (the 268 px panel crops the wreck's stern by up
to 20 px). No measurement is involved. `v31/lane-check.cjs` confirms that no landmark box crosses
Bobbin's at 320 to 1280 px.

**The floor (v3.1, settling D3's "a flag on the floor at 7,000 m").** `--bobbin-keel:
calc(var(--bobbin-drop) + var(--bobbin-size) * 0.465)` is the distance from the camera line to
his propeller tips (y 115.75 of the 120 viewBox): 45.5 px on phones, 60.6 px from 900 px. The
floor's top and the flag's base are drawn at `calc(<y(7000) - anchorY>px + var(--bobbin-keel))`,
so a 7,000 m Bobbin's propeller touches the floor on every screen size, and the flag stands
beside him at the depth a perfect game reaches. `SEABED_M` is gone; `FLOOR_M = 7000`.
`placesInSlice` treats the floor and the flag as reaching 130 m below 7,000 m (the largest keel
is 61 px = 122 m).

**The fillers (v3.1, game-feel critic).** In v3 nothing stood between 1,800 and 2,700 m,
between 2,700 and 4,300 m, or between 4,900 m and the floor, so in the 1,500 to 3,500 m band
where typical games end, many dives swept only snow. Six small fillers close those gaps. They
are drawn like the landmarks (flat fills, the 1.5-unit `#2a2420` outline, fixed colours: the
lanternfish `#5a6f8a` with `#fff3bf` photophores, the pens `#e4572e`, the bubbles `--bubble` on
a `#3b342c` seep, the cucumber `#b5305a`, the sponge `#f7efe0`, the tripod fish `#8d8a86`). Each
has 2 to 4 nodes, is static, sits in `PLACES` and is placed by `placesInSlice`, at least 200 px
(400 m) from the nearest landmark on its side. They are added to `src/ui/assets/landmarks.svg` in stage 1
item 6 and checked on the six water samples with `render-landmarks.cjs` in both schemes. They
are round-window only: the profile omits them, like the kelp and the fish (3.9). (The gaps above are
v3's. With the zones of v3.3 the anglerfish moved up to 2,430 m, the lanternfish down to 2,900 m
and the sponge to the 5,000 m line, on the left because the vent fills the right.)

Each landmark renders as `<svg class="dive__lm dive__lm--{id}" style="top: {y(depth) - anchorY}px; {horizontal}; width; height" viewBox="0 0 w h" aria-hidden="true">` and only when its box intersects the slice.
Bobbin's lane (the centre `2 * --lane-half`: 80 px on phones, 104 px from 900 px) is kept clear
by construction: every landmark is on the left or the right, behind the lane clamp above; the
landmarks the profile shows alternate sides with depth, so its compressed scale never stacks two
on one side. `.dive__lm--sun` is hidden in dark and `.dive__lm--moon` in light.

**Element budget.** v3 measured 135 nodes in play at 900 m and 148 during an Exceptional landing
(Bobbin's svg 64; the rig with five rings and eight wake bubbles 84; the column 60 with five
landmarks). v3.1 adds the shade (1), the second snow (1), the fillers (up to 3 in one slice, 11
nodes), the splash (4, from 0 m only), ten streaks with their wrapper (11), the arrival tag (1),
and the carried slice's extra 500 px above. `v31/count-v31.cjs` builds the worst case at each
depth: every motion child of an Exceptional landing plus seven stops, without and with a carried
Exceptional above (the carried children are unmounted once this window lands, 3.6). It counts
205 at 0 m, 214 at 300 m, 178 at 900 m, 160 at 2,000 m and 117 to 151 from 4,000 m down without a
carry, and **217 at 1,000 to 1,200 m with a carry** (ten landmarks and two fillers in the
extended slice), 214 at 300 to 750 m, 195 at 2,000 m and at most 151 from 4,000 m down with one.
v3.2 adds the state the cap test had missed: **a carried window that has not landed yet**, with
the carried rings, wake bubbles and streaks, the splash when the carried move started at 0 m, no
arrival tag, and at most six stops (such a window is round 2 to 7, so at most six rounds are
finalized). It counts **217 at 1,000 m carried from 0 m**, 214 at 300 and 750 m, 212 at 1,200 m,
210 at 1,500 m, 190 at 2,000 m and at most 150 from 4,000 m down. The count is of the `.dive`
subtree (`.dive` and its descendants); the `.dive-wrap` and the sound toggle are outside it.
With the v3.3 zones and landmarks a sweep of every reachable score, with an Obscure or Exceptional
carried or not and an Exceptional landing or none, counts **218 at worst** (1,000 m carried and
not landed; 850 to 1,050 m carried by an Obscure, then landed).
**Cap: 220 nodes per window**, asserted by a unit test (10). If a later art change breaks the
cap, drop a filler, not the streaks.

**Loops while the player types: at most three.** In the window: `bob` and `bubbles` (two cheap,
composited transform and opacity loops on two small elements). On the round screen: the timer's
`halo-pulse`, only in the last five seconds. Landmarks and fillers are static (the bubble
column's bubbles do not move); the dive log's current slot is a static caret. v3.1's in-play
reactions are a held state (watch), a 300 ms transition (the shade) and two one-shot animations
(startle, sweat), so they add no loop. No canvas, no `requestAnimationFrame` loop in the scene.

### 3.9 The summary profile (D8)

On the summary the window becomes the **dive profile**: zoomed out to the whole dive, not
following anyone. It is the same frame (`.dive.dive--profile` in a `.dive-wrap.dive-wrap--profile`),
**280 px** tall on phones in the summary flow (v3.1; 240 px in v3, raised because the fold allows
it, 4.4), the right-hand panel on desktop. Vertical positions are percentages of its inner
height, so no measurement is needed:

- The sky strip is the top 12 %; the water maps `0 m .. spanM` onto 12 %..92 %, with
  `spanM = clamp(ceil((finalM + 600) / 500) * 500, 1500, 7600)`; below 92 % the water continues
  (and the floor when the span reaches it, its top at `calc(f(7000)% + var(--profile-keel))`
  with `--profile-keel: calc(var(--profile-bobbin) * 0.465)`, so a 7,000 m Bobbin's propeller
  touches it here too). `f(m) = 12 + 80 * m / spanM` (%).
- Water: the same gradient with percentage stops `f(0)`, `f(200)`, `f(1000)`, ... (the sky from
  0 % to `f(0)`).
- Zone lines at `f(boundary)` for each boundary inside the span, **each with its zone's name
  plate at the left end** (D4; v3.2, which drops v3.1's "only when the band is at least 11.5 % of
  the span"). The plate is the window's (`.profile__plate`, 6 px below the line) when the band
  below the line, up to the next line in the span or to the frame's bottom, is at least 9.5 % of
  the profile's height (26 px at 280 px). Otherwise it is a **compact plate**
  (`.profile__plate--compact`: 12 px tall, 0.5625rem mono caps 700, 2 px below the line), which
  fits any band of 14 px (5.1 %). With the spans the formula produces, The Gloaming's plate goes
  compact on the deepest spans (7,000 to 7,600 m: band 8.4 to 9.1 %, 23 to 25 px at 280 px), and The
  Quiet's and The Trench's where the span ends on their line (2,500 and 5,000 m: band 8 %). Both plates
  keep the window's plate colours, so their contrast is 2.2's. No depth tags. The surface is not a
  zone line: its "THE SHALLOWS" plate is drawn, full or compact by the same rule, while the 0 to
  200 m band is at least 5.1 % of the height (spans up to 3,000 m), and omitted on deeper spans,
  where the ship and the sky strip mark the surface. That is the profile's one departure from the
  window's plates (Appendix B, D4).
- Landmarks inside the span at **60 %** of their size (width and height x 0.6, same viewBox), painted
  over the zone lines, and each held above the next zone line where its zone's band has room for it
  (v3.3, `profilePlacement`: the drawings keep their size while the scale shrinks). On dives too deep
  for the anglerfish to fit under the wreck, the phone profile (any profile under 420 px tall) leaves it out:
  moon or sun, ship, both jellies, wreck, chest, anglerfish, octopus, vent, flag and floor (kelp,
  fish and the six v3.1 fillers are omitted at this scale).
- The **cable** from the surface to `f(finalM)`: `top: f(0)%; height: (f(finalM) - f(0))%`,
  `transform-origin: top`.
- The **stops**: one per round at its cumulative depth, 12 px marks on 18 px plates (zero rounds
  nudged 14 px right), as in the round window.
- **Bobbin** (`--profile-bobbin`: 56 px phone, 72 px desktop; lit when `finalM >= 1000`) rides a track:
  `.profile__track { position: absolute; left: 50%; top: f(0)%; height: (f(finalM) - f(0))% }`
  with Bobbin centred on `top: 100%` of the track, inside `.profile__rig`, a zero-size point at
  the track's end that also holds the arrival rings.

**The cable-grow reveal** (first visit only, behind the session guard of 4.4; must, the first
item of stage 3's motion). All on the same 1,200 ms and `--ease-dive`:

| Element | Animation |
|---|---|
| cable | `cable-grow`: `transform: scaleY(0)` to `none` |
| Bobbin's track | `ride`: `transform: translateY(-100%)` to `none` (a percentage of the track's own height, which equals the cable's length, so Bobbin rides the cable's end at every frame) |
| stop i | `stop-pop` (opacity 0 / scale 0.4 to opacity 1 / scale 1.15 at 60 % to rest, 300 ms `--ease-pop`) with `animation-delay: 1200 * (1 - cbrt(1 - d_i / finalM))` ms, the moment the cable's end passes it |
| lamp | when `finalM >= 1000`: `lamp-on` (`from { opacity: 0 }`, to the resting value) on the cone, halo, warm glass and dark mouth, and `lamp-off` (`from { opacity: 1 }`) on the white mouth, 600 ms, delay `1200 * (1 - cbrt(1 - 1000 / finalM))` ms |
| hero depth | counts 0 to `finalM` over 1,200 ms (ease-out cubic): the number matches Bobbin's position |
| **the ride and the arrival cheer** (v3.1) | under `.dive--reveal` with `finalM > 0` the profile's Bobbin (inside a `.dive__pose` wrapper) gets `pose="cheer"`, and the rules of 3.7 run with `--dive-ms: 1200ms; --tilt: 16deg; --spin-ms: 240ms; --spins: 5` set on the profile: he swings on the growing cable with his pupils down and his propeller spinning, then at 1,200 ms, when the cable finishes, he cheers once (`hop` 600 ms, `squint`, `hide`, `fin-up-*`, `grin` 900 ms) |
| **arrival rings** (v3.1) | two `--accent-ink` rings (`.dive__ring`, `--ring-colour: var(--accent-ink)`, `--i` 0 and 1) pulse from him with the `sonar` keyframe and the ring rule of 3.7 (delays 1,050 and 1,160 ms with `--dive-ms: 1200ms`, so they swell as he arrives); children of `.profile__rig`, with the profile's own ring geometry, `.dive--profile { --bobbin-drop: 0px; --ring-size: calc(var(--profile-bobbin) + 8px) }` (64 / 80 px, centred on him; v3.2); motion only, reveal only; 2 nodes |
| **title stamp** (v3.1) | the dive card's title badge pops in at 1,200 ms (4.4) |

The class `.dive--reveal` (on the profile) and `.divecard--reveal` (on the dive card) are set
only when `!played && !reducedMotion`; without them the base styles are the finished drawing
(Bobbin idle, the badge in place, no rings). A zero-point game shows Bobbin at the surface
beside the ship: a 0 m cable, no stops below the surface, *You reached The Shallows*,
*Snorkeler*, *200 m short of The Gloaming*, with Bobbin idle (no ride, no cheer, no rings).
Every finish below the surface cheers, whatever its depth: finishing is the achievement.

**Profile node count** (constraint 6). Counted from the parts: landmarks at 60 % (moon and sun 6,
ship 9, jellies 8, wreck 11, chest 9, anglerfish 13, octopus 7, vent 6, flag 6, floor 4, seabed
block 1) 80; Bobbin 64 plus track, rig and wrappers 4; seven stops of 4; sky, water, surface, cable,
four zone lines, at most five plates and the frame's children about 14; two arrival rings. That is
**about 192 at the deepest span**, and fewer for shallow spans, where landmarks fall outside it.
The cap test of 10 renders `DiveProfile` at `finalM` 0, 3,150 and 7,000 with seven stops,
motion on and the reveal class set, and asserts at most 220 for the `.dive` subtree.

### 3.10 What a screen reader hears

Nothing is announced by motion; no live region, `role="status"` or `role="img"` is added.

- **The result** (the existing polite, atomic region) reads the card in DOM order: "Your answer.
  Ytterbium. +50 pts. Uncommon. Going under. Down 500 m to 1,400 m, now in Lantern Dark." The
  middle dot is `aria-hidden` with a visually hidden comma beside it; zero outcomes end "...0 pts.
  Holding at 900 m."
- **The HUD** is plain text: "Round 4 of 7", "Score 140 pts", "Depth 1,400 m", "Lantern Dark".
  No live region; the counting twins are `aria-hidden`.
- **The dive log** is the round screen's one `role="img"`: "Dive log: 4 of 7 rounds played.
  Round 1: Less obvious. Round 2: Familiar. Round 3: Uncommon. Round 4: Uncommon."
- **The dive window** is `aria-hidden` on the start and round screens.
- **The summary**: the heading "Game complete" is described by the total ("315 pts"); then
  "Depth reached 3,150 m", "You reached The Quiet", "Title: Pressure proof" (the title badge:
  its small caps label and the title), "1,850 m short of The Trench" (the goal line, plain
  text, not announced); the profile is the summary's one `role="img"`: "Dive profile: 3,150
  metres, The Quiet. Round 1: Less obvious, down to 300 metres. Round 2: no points, held at
  300 metres. ..." Then the sound toggle (should), the ticket buttons and the recap.

---

## 4. Screens

Legend: `[ ]` button, `( )` timer dial, `▸` closed disclosure, `▣` filled dive-log slot, `▢`
empty slot, `⊟` zero slot, `★` Exceptional slot, `^` the current-slot caret, `B` Bobbin, `|`
the cable, `- - -` a zone line, `~~~` the surface. y values are CSS px from the top of the
viewport, measured in Chromium where the brief folder has a mock (`build-play.cjs`,
`shoot-mock.cjs`, `shoot-surface.cjs`), otherwise computed from the same CSS.

### 4.1 Start

The fold is the title, the line of rules and Play; the window under them shows Bobbin bobbing
at the surface under the sky strip, the support ship's A-frame over him. Copy (exact), in DOM
order:

- `<header class="start__head">`: h1 **Offbeat** (`.title no-ring`, `tabIndex={-1}`, focus
  target after a notice is dismissed); tagline *Trivia that rewards the less obvious answer.*
  The sound toggle (should) is on the window's corner (6.10), not here.
- `<main class="start">`: the notice when present; the one line of rules
  `<p class="start__line">` in `--muted`: *Seven rounds · 25 seconds · the rarer your answer,
  the deeper Bobbin dives* (middle dots U+00B7); **Play** (`data-testid="start"`,
  `.btn--primary.btn--large`, full width); should: `<p class="best" data-testid="best">`
  *Deepest dive on this device: 4,200 m · The Quiet* (omitted when nothing is stored).
- `<details class="rules">`, **closed on every visit** (never carries `open` on mount; nothing
  stored about it), `<summary>` **How scoring works** with exactly `summary { display:
  list-item; min-height: 44px; padding-block: 12px; cursor: pointer }` (`display: list-item`
  keeps the native marker; the padding makes the 44 px target real). Inside, in order:
  - Label **HOW TO PLAY** (mono caps) and an ordered list: 1. *Seven rounds, 25 seconds each.*
    2. *Type one answer for the category shown.* 3. *Every point sinks Bobbin 10 metres: the
    rarer your answer, the deeper he dives.*
  - Label **SCORING** and `<ul class="ladder" aria-label="Tiers and points">` with five rows
    (`TierBadge variant="row" withPoints metres bar`): mark 16 px, name, points and metres in
    `--muted`, then on a second line the points as a 6 px bar in the tier's hue (v3.3). All five
    bars start at the name's left edge and share one linear scale from zero, 100 points = the full
    track, so their lengths are 10:30:50:75:100 and show the scoring curve. The bar is `aria-hidden`:
    the numbers stay in the text. With enlarged text the points wrap before they can meet the name. Each hue is at least 4.8:1 on the page. A class game lists one
    tier, where a bar would compare nothing: it keeps the single line with a dotted leader. The rows: *Familiar 10 pts · 100 m*, *Less obvious 30 pts · 300 m*, *Uncommon
    50 pts · 500 m*, *Obscure 75 pts · 750 m*, *Exceptional 100 pts · 1,000 m*. Then, **outside
    the list**, `<p class="scoring__note">` in `--muted`: *Skip, time's up or not in our bank:
    0 pts, and Bobbin holds his depth.*
  - Should (item 22): label **THE ZONES** and a five-row list *The Shallows · 0 m · Snorkeler*,
    *The Gloaming · 200 m · Free diver*, *Lantern Dark · 1,000 m · Lamp bearer*, *The Quiet ·
    2,500 m · Pressure proof*, *The Trench · 5,000 m · Trench keeper*.
  - `<p class="rules__sub">` in `--muted`, 0.875rem: *Practice game · about 3 minutes · saved
    on this device*.
- The **saved-game card** replaces Play (and the best line) when a pending round is saved;
  behaviour unchanged: `<div class="saved" role="group" aria-labelledby="saved-title">`, title
  **Game in progress**, `<p class="saved__detail" data-testid="round-counter">Round 3 of 7</p>`,
  `<p class="saved__score">80 pts · 800 m</p>`, **Resume game** (`resume`), text button
  **Start over** (`start-over`), inline confirmation *Discard this game and start a new one?*
  with **Yes, start over** (`start-over-confirm`) and **Keep my game** (`start-over-cancel`);
  focus moves onto the confirmation and back exactly as today. `--surface`, hairline,
  `--shadow-card`.
- `<DiveWindow mode="start">` in its `.dive-wrap`, the last child of `main`: depth 0 (or the saved game's depth
  and stops when the saved card is shown), idle Bobbin, no landing.

390 x 844 (`mock-start-390x844-dark.png`, `-light.png`):

```
y=12  +------------------------------------------+
      |  Offbeat                                 |  title 44 px, 800
y=60  |  Trivia that rewards the less obvious    |  tagline (one or two lines)
      |  answer.                                 |
y=97  |  Seven rounds · 25 seconds · the rarer   |  muted one-liner, two lines
      |  your answer, the deeper Bobbin dives    |
y=155 |  [               Play                ]   |  52 px gold pill with its 3 px edge
y=219 |  ▸ How scoring works                     |  closed <details>, summary 44 px
y=280 |  +--------------------------------------+|  dive window to 824 (544 px), aria-hidden
      |  |       (moon)                          ||  sky strip: --sky-top to --sky-horizon
      |  |             o---.                     ||  the A-frame's pulley over Bobbin's lane
      |  |             |    \     [==]           ||  the ship's cabin
      |  |~~~~~~~~~~~ B ~~~~~\====[__]===~~~~~~ ||  y≈442: surface; Bobbin bobs with his hatch above it
      |  |THE SHALLOWS                     0 M  ||  plates on the surface line
      |  | kelp                   fish fish     ||
      |  |- - - - - - - - - - - - - - - - - - - ||  200 m line
      |  |THE GLOAMING                   200 M  ||  marine snow from here down
      |  |                          jelly       ||  420 m
      |  +--------------------------------------+|  824
```

Open details (same screen, after a tap): the HOW TO PLAY list, the SCORING ladder with metres and bars,
the note and the sub-line push the window down to its 180 px minimum, then the page scrolls.

320 x 568 (compact block: `.app` top padding 8, title `clamp(2.25rem, 10vw, 3rem)` = 36 px):
title 8..44, tagline (two lines) 48..97, one-liner (two lines) 109..151, Play 167..219, summary
231..275, window 287..548 (261 px). Play is above the fold.

1280 x 800 (`mock-start-1280x800-*.png`): the stage column x 180..748 holds the title (36 px top
padding), tagline, one-liner, Play (y 156..208) and the details; the window is the fixed
320 x 744 panel at x 780..1100 with the camera at 30 % (222 px): a tall sky strip with the
moon (sun in light) over the ship and Bobbin at the surface, the Shallows and the Gloaming with
both jellyfish below. Inside the details the ladder is capped at `max-width: 360px`.

State changes: with a saved pending round the saved card replaces Play; the window shows Bobbin
at the saved depth with the saved stops. Pressing Play presses the pill (translateY 2 px, 90 ms)
and the next commit is Round 1: no transition screen, no "ready?" step. **From 900 px wide** the
window is the same fixed panel on both screens, so Bobbin does not move. **On phones** the HUD
replaces the title block and the window's top moves from y 280 to y 365 (390 x 844), so the
framed scene, with Bobbin in it, drops about 85 px as Round 1 appears (and the camera line goes
from 30 % of the 540 px start window, 162 px, to 30 % of the round window, 136.5 px). This is
accepted: it is one rigid layout change on the same commit as the new screen. Matching the start window's top
would need 85 px of empty space under the details, and that would push the window off the fold
when the details are open.

### 4.2 Round, in play

**HUD** (`<header class="hud">`, `min-height: 56px`, 48 px under `max-height: 640px` below
900 px wide; exactly that at the default text size, taller with enlarged text), a 2 x 2 grid `grid-template-columns: minmax(0, 1fr) auto;
grid-template-rows: auto auto; column-gap: 12px; row-gap: 4px; align-content: center`
(compact: `padding-block: 2px; row-gap: 2px`):

```html
<header class="hud">
  <p class="round-counter" data-testid="round-counter">Round 4 of 7</p>                <!-- row 1, col 1 -->
  <div class="hud__log">                                                                <!-- row 2, col 1: flex, gap 10px -->
    <p class="score"><span class="visually-hidden">Score </span><span class="count"><span data-testid="score">90</span></span> <span class="score__unit">pts</span></p>
    <svg class="divelog" role="img" aria-label="Dive log: 3 of 7 rounds played. Round 1: Less obvious. Round 2: Familiar. Round 3: Uncommon."
         viewBox="0 0 108 18" width="108" height="18">
      <!-- seven nested 12 px TierMarks at x = 16 i, y = 0; the current slot's caret: -->
      <path class="divelog__caret" d="M50 18 L54 14 L58 18 Z"/>                        <!-- x = 16 i + 2 .. 16 i + 10 -->
    </svg>
  </div>
  <p class="depth"><span class="visually-hidden">Depth </span><span class="count"><span data-testid="depth">900</span></span> <span class="depth__unit">m</span></p>   <!-- row 1, col 2, end -->
  <p class="depth__zone">The Gloaming</p>                                               <!-- row 2, col 2, end; CSS uppercase -->
</header>
```

- `round-counter` text stays exactly "Round n of 7". `score` holds only the total's digits
  ("90"); `depth` holds only the formatted metres ("900", "1,400"); units, hidden labels and
  twins are siblings. Neither is a live region; no `aria-label`.
- The dive log is the round screen's **only** `role="img"`. Slot kinds: played scoring round =
  its tier mark; played zero round = `zero`; the current round while active = `current` (gold
  box) plus the caret; later rounds = `pending`. Once the current round is finalized its slot
  shows its result and the caret is gone. The label is `describeDive(rounds)`: "Dive log: n of
  7 rounds played." then "Round i: Tier." or "Round i: no points." for each played round (the
  adversarial-adapter assertions on "1 of 7 rounds played" and "Round 1: Familiar" keep
  passing).
- Widths (`measure-widths.cjs`): counter 104.5 px, "700 pts" 46 px, log 108 px, depth "7,000 m"
  59 px, zone word at most 88 px. At 320 px (288 px of content) row 2 needs 46 + 10 + 108 + 12 +
  88 = 264 px.

**Stage** (unchanged copy from v2.2): prompt (`prompt`, h1, static at t = 0); Timer **18 s**
(`timer`); input placeholder *Type one answer* (`answer-input`, visually hidden label *Your
answer*, `aria-describedby="prompt answer-hint"`, `enterkeyhint="send"`, autocomplete /
autocorrect / autocapitalize off, `spellcheck=false`, `maxLength 120`) in
`.answer__input-wrap` carrying the fuse; hint region (`hint`); **Submit** (`submit`), text
button **Skip** (`skip`). The timer gains the **dial face** (D7): a `--surface` disc
`<circle class="timer__face" cx="32" cy="32" r="25" />` drawn before the track, so the digits
always sit on `--surface`.

**Window**: `<DiveWindow mode="round">` in its `.dive-wrap` after the stage and the notice, at
the round's starting depth, Bobbin idle (bob and bubbles), lamp on if 1,000 m or deeper; or, if
Next was pressed mid-descent, still finishing the previous dive (the carry, 3.6). While the
round is active it also receives `watching` and `band` (below).

390 x 844, round 4 at 900 m (`mock-play-390x844-dark.png`; the layout both Playwright projects
measure):

```
y=12  +------------------------------------------+
      |  ROUND 4 OF 7                    900 m   |  HUD 56: counter | depth (gold mono)
      |  90 pts  ▣ ▣ ▣ ▢ ▢ ▢ ▢     THE GLOAMING  |  score (gold mono) + log 108x18 | zone word
      |                ^                         |  caret under slot 4
y=86  |  Name a chemical element.                |  prompt 24 px / 1.2
y=131 |  (18 s)  [ Ytter                      ]  |  timer 64 with the dial face | input 48, fuse inside
      |          [ ▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬           ]  |
y=205 |          (hint track: 2.75rem + spare)   |  the hint appears at the top of this track
y=305 |  [           Submit           ]   Skip   |  bottom 349 (406 with a three-line prompt; limit 464)
y=365 |  +--------------------------------------+|  window 365..824 (459), camera 136.5 px down (30 %)
      |  |  jelly         |                     ||  the cable runs up to the surface
      |  |                |                     ||
      |  |                B                     ||  Bobbin 72 px, idle bob
      |  |- - - - - - - - - - - - - - - - - - - ||  1,000 m line, 50 px below him
      |  |LANTERN DARK                  1,000 M ||
      |  |                         wreck        ||  1,300 m
      |  +--------------------------------------+|  824
```

390 x 464, the keyboard open (`interactive-widget=resizes-content`; `max-height: 640px`
compact block; `mock-play-390x464-dark.png`): this is the screen the player sees while typing.

```
y=0   +------------------------------------------+
y=8   |  ROUND 4 OF 7                    900 m   |  HUD 48
      |  90 pts  ▣ ▣ ▣ ▢ ▢ ▢ ▢     THE GLOAMING  |
y=66  |  Name a chemical element.                |  22 px
y=102 |  (18 s)  [ Ytter                      ]  |  timer 56 | input 48
y=178 |  [           Submit           ]   Skip   |  bottom 222 (249 two-line, 275 three-line, 260 with a hint)
y=234 |  +--------------------------------------+|  window 234..444 (210): camera 100 px down (the
      |  |   jelly        |                     ||  anchor's floor), Bobbin whole (76..148 of 206)
      |  |                B                     ||
      |  |- - - - - - - - - - - - - - - - - - - ||  the 1,000 m line 50 px below the camera,
      |  |LANTERN DARK                  1,000 M ||  with its plates in view
y=464 |~~~~~~~~~~~~~~~~ keyboard ~~~~~~~~~~~~~~~~|
```

The compact in-play stack has no hint reservation (`--hint-h: 0`), so there is no gap between
the input and Submit while the keyboard is open; a hint pushes Submit down by its lines.

320 x 568 (compact block and the `max-aspect-ratio: 3/4` override, stage row 144): HUD 8..56,
prompt 66..92, timer row 102..158, Submit 256..300 (one-line prompt), window 312..548 (236 px).
With the three-line *Best Picture* prompt Submit's bottom is 353 and the window 365..548
(183 px); the window simply starts lower, because it is in the flow under Submit. In that one
case the 179 px inner height used to clip the lowest 3 px of Bobbin's propeller under v3.1's fixed
136 px anchor; with the v3.2 anchor at its 100 px floor he is whole (76..148, keel 145.5). (v3 quoted a
"limit 312" here; there is no such limit, because the window cannot sit under Submit.) With the
keyboard open on that phone (about 320 x 300) the override no longer applies (aspect 1.07) and
Submit's bottom is 222.

1280 x 800 (`mock-play` measured at 1280 x 720 and 1280 x 800):

```
+--------------------------------------------------------------------------------------------+
|     ROUND 4 OF 7                                   900 m      +--------------------------+ |  y 36: HUD 56 | window 36..780
|     90 pts  ▣ ▣ ▣ ▢ ▢ ▢ ▢                   THE GLOAMING      |  (camera 30 %: 222 px)   | |
|                                                               |  jelly       |           | |
|     Name a chemical element.                                  |              |           | |  y 120..163 (two lines ..206)
|                                                               |              B           | |
|     (18 s)  [ Ytter                                      ]    |- - - - - - - - - - - - - | |  y 179..243
|             (hint 1.5rem + 14 px of row slack)               |LANTERN DARK      1,000 M | |
|     [                  Submit                  ]   Skip       |                 wreck    | |  y 301..345 (two-line prompt ..388; limit 396)
|                                                               |    chest                 | |
|                                                               +--------------------------+ |
+--------------------------------------------------------------------------------------------+
```

**Budgets** (measured, `build-play.cjs`): Submit's bottom edge 349 px at 390 x 844 and 412 x 839
with a one-line prompt, 378 / 406 with two / three lines (limits 464 and 461); 222 px with the
keyboard open (275 with three lines); 345 px at 1280 x 720 with one line and **388 with two**
(55 % of the height is 396, 8 px slack; no prompt in the bank wraps to three lines at 568 px).
Because the stage column is 568 px from 900 px up, the same 345 / 388 hold at 900 x 700, 900 x
800, 916, 931, 951 and 952 x 800 (measured). At 900 x 700 the two-line case ends 3 px past 55 %
of the height (385). That is accepted: the 55 % target is a phone rule (8), and Submit is 312 px
above the fold there. The HUD is 56 px at the default text size. `document.elementFromPoint` at the centre of
the input is the input and at the centre of Submit is Submit at every measured viewport (14 of
them, 320 to 1280 px): the window is below or beside the stage and never under it.

**The gap while typing with the keyboard closed.** On phones the stage row is 164 px (4.3), so
with the keyboard **closed** the hint track between the input and Submit is 90 px tall. It is
accepted, knowingly: it exists only when the keyboard is closed (while typing on a phone the
compact layout has no gap at all), it holds the hint at its top, it sits on the page surface,
not on water, and the only way to shorten it would move Next below Submit whenever an outcome
wraps, which constraint 10 forbids. On desktop the spare track is 38 px.

State changes while playing:

- Entering the round: the prompt is at full opacity at t = 0 (never animated); the input is
  focused on the same commit; the clock was started by the adapter when the pending round was
  displayed. Should (item 24): `form-in` (answer row, hint region and actions rise 6 px from
  opacity 0.6, 160 ms `--ease-out`). The fuse is full (`--t` = 1) in `--accent-ink`. The new
  dive-log slot shows the gold box and the caret (static).
- Typing: Submit swaps from the outline pill to the filled pill on the first letter or digit
  (the existing 160 ms `background-color` transition). **Bobbin watches** (v3.1): while the box
  holds text, `watching` is true and his pupils are held looking up toward the stage
  (`.bobbin--watch`, a 200 ms transform transition); they come back when the box is emptied.
  `watching` is the same blank test that disables Submit, so the window re-renders at most at
  the first character and when the box is cleared, never per keystroke.
- Every tick: the fuse drains (`--t = remainingMs / ROUND_MS`, transition 250 ms linear) and
  the arc drains (`stroke-dashoffset` 250 ms linear). The window does not re-render (6.13).
- Ambiguous or empty hint: the hint appears (should: `hint-in`), the text stays selected, the
  clock runs, and **Bobbin glances up** (his pupils dip, look up 3 px and come back, 400 ms; if the
  box still holds text he goes on watching it afterwards, 3.7). The input never shakes.
- 10 to 6 s: `timer--warn` + `data-band="warn"` on the input wrap: ring stroke 5, ring, digits,
  fuse and input border `--warn`. Should: `band-enter` on the digits (scale 1 to 1.15 to 1,
  300 ms `--ease-pop`). **The window feels it** (v3.1): `band="warn"` sets `.dive--warn`.
  Bobbin's eyes widen once (`startle`, 300 ms), and the clock shade over the water fades to
  opacity 0.12 (300 ms opacity transition).
- 5 to 0 s: `timer--urgent` + `data-band="urgent"`: stroke 6, the same set `--urgent`, and the
  halo ring pulses (`halo-pulse`, opacity 0.2 to 0.6, 1 s infinite). `.dive--urgent`: the shade
  deepens to 0.24 and one white sweat bubble rises from Bobbin (motion only, once).
- **The clock shade** is `.dive__shade`, a column child right after `.dive__water`, so the
  plates, stops, landmarks, Bobbin and the rings all paint above it: no text sits under it and
  no plate contrast changes. Bobbin's silhouette stays at 3.03:1 or better under it (2.2).
  `band` is `bandFor(remainingMs)` only while the round is active and `'calm'` otherwise, so the
  shade clears on the commit that finalizes the round. It fades **in** over 300 ms and clears
  with no transition (`.dive__shade { transition: none }`, `.dive--warn .dive__shade,
  .dive--urgent .dive__shade { transition: opacity 300ms ease }`), so it never animates during a
  descent. It changes at
  most twice per round, so `memo` still skips every tick, and it adds no loop. A new round's
  window mounts calm. Under reduced motion the shade and the watch pupils apply at once, and
  the startle and the sweat do not play.
- Timeout: the ring and the fuse reach empty at 0 s; the form unmounts with the timer and the
  zero card appears (*Time's up*), Bobbin shrugs.

### 4.3 Round, result (same screen; the form is replaced inside `.stage`)

Copy (exact): eyebrow **YOUR ANSWER** (recognized, unrecognized) or **THIS ROUND** (skipped,
timed out); outcome (`result-outcome`): the display name, *Not in our answer bank*, *Skipped*,
*Time's up*; quote *You wrote "..."* (unrecognized only, `truncateQuote`, 60 chars, `<q>`);
points (`result-points`): **+50 pts** or **0 pts** (`pointsLabel`; a number span and a
half-size unit span; the test-id element's `textContent` is exactly that string from the first
frame); badge: mark + tier name (`TierBadge`, compact on the card); verdict
`<p class="result__verdict">` (D6, original): *Wading in* (Familiar) / *Nice drop* (Less
obvious) / *Going under* (Uncommon) / *Deep cut* (Obscure) / *Full fathom* (Exceptional), never
on a zero outcome; **the dive line** `<p class="result__dive">` (new, always, last in the card's
DOM); button (`next`): **Next**, or **See results** on round 7, rendered at full opacity on the
same commit as the card and focused at once, ignoring activations in its first 300 ms
(`NEXT_GUARD_MS`).

**The dive line** (D6), from `diveLine(round, depthM)` in `depth.ts`:

| Case | Text (visible) | DOM |
|---|---|---|
| scoring round, same zone | *Down 300 m to 1,400 m · Lantern Dark* | `Down <b>300 m</b> to <b>1,400 m</b><span aria-hidden="true"> · </span><span class="visually-hidden">, </span>Lantern Dark` |
| scoring round, zone entered | *Down 500 m to 1,400 m · now in Lantern Dark* | as above with `now in Lantern Dark` |
| zero outcome | *Holding at 900 m* | `Holding at <b>900 m</b>` |

"Entered" means `zoneFor(depthM - points * 10).key !== zoneFor(depthM).key`. Depths use
`formatMetres`. The line is inside the result's live region, so a screen reader hears it after
the verdict. It contains no answer text (the adversarial tests assert the card never echoes a
rejected answer) and never the word "wrong".

**Card layout.** Phones (below 640 px): four rows, the dive line on its own row under the
score row. Desktop (640 px and wider): three rows, the dive line **beside the verdict** under
the answer and the numeral. (Up to v3.2 it sat in the eyebrow row, where "Down 1,000 m from the
surface · now in Lantern Dark" ran under the badge.) An unrecognized answer has no badge, so its
short hold line keeps the eyebrow row.

```css
.result { --result-colour: var(--tier-zero); position: relative; display: grid;
  grid-template-columns: minmax(0, 1fr) auto; column-gap: 12px; row-gap: 4px;
  grid-template-areas: 'eyebrow badge' 'outcome outcome' 'score verdict' 'dive dive';
  padding: 12px 16px 10px; border: 1px solid var(--line); border-radius: 16px; background: var(--surface);
  box-shadow: var(--shadow-card); animation: result-in 280ms var(--ease-out) both; }
.result--quoted { grid-template-areas: 'eyebrow badge' 'outcome outcome' 'quote quote' 'score verdict' 'dive dive'; }
.result__dive { grid-area: dive; font-size: 0.8125rem; line-height: 16px; font-weight: 600; color: var(--muted);
  font-variant-numeric: tabular-nums; }
.result__dive b { font-weight: 700; color: var(--text); }
.result__verdict { grid-area: verdict; align-self: end; justify-self: end; text-align: right; color: var(--result-colour);
  font: 700 var(--label-size)/1.2 var(--mono); letter-spacing: 0.12em; text-transform: uppercase; }
@media (min-width: 640px) {
  .result { grid-template-columns: auto minmax(0, 1fr) auto auto; padding: 8px 16px 6px;
    grid-template-areas: 'eyebrow eyebrow eyebrow badge' 'outcome outcome score score' 'dive dive dive verdict'; }
  .result--quoted { grid-template-areas: 'eyebrow dive dive badge' 'outcome outcome score score'
    'outcome outcome verdict verdict' 'quote quote quote quote'; }
  .result__outcome { font-size: 1.5rem; align-self: center; }
  .result__dive { align-self: center; }
  .result__score { justify-self: end; }
  .result__verdict { align-self: start; }
}
```

The other card rules (eyebrow, outcome, quote, score cell, numeral ladder, unit span, badge,
rule, glows, zero variant) are v2.2's, quoted in `dive.css`; the card glyph is a 28 px
`TierMark` (was the 32 px star).

**Stage geometry (constraint 10), unchanged mechanism.** `.stage` is a `<div>` with a two-row
grid shared by the form and the result: the form is a real `<form class="answer">` mounted
only while `round.status === 'active'`, made transparent to the grid with `display: contents`;
`.answer__top` (timer row + hint region) in row 1, `.answer__actions` (Submit + Skip) in row 2;
the result live region in row 1, always in the tree, `align-self: start; pointer-events:
none` (its children `pointer-events: auto`); `.result-actions` (Next) in row 2, rendered only
when finalized. Next therefore occupies Submit's box exactly.

```css
.stage { position: relative; display: grid; grid-template-columns: minmax(0, 1fr);
  grid-template-rows: minmax(var(--stage-h), auto) auto; row-gap: 10px; }
form.answer { display: contents; }
.answer__top { grid-row: 1; grid-column: 1; display: grid; grid-template-rows: var(--timer-h) minmax(var(--hint-h), 1fr); row-gap: 10px; }
.answer__actions { grid-row: 2; grid-column: 1; }
.result-region { grid-row: 1; grid-column: 1; align-self: start; pointer-events: none; }
.result-region > * { pointer-events: auto; }
.result-actions { grid-row: 2; grid-column: 1; }
.hud { min-height: 56px; }

:root { --timer-h: 4rem; --hint-h: 1.5rem; --stage-h: 118px; }                /* 640 px and wider: tallest card, a two-line name, 117.2 */
@media (max-width: 639px) { :root { --hint-h: 2.75rem; --stage-h: 164px; } }  /* phones: tallest card 159.6 */
@media (max-width: 359px) {                                                    /* 320..359 px wide and taller than 640 */
  :root { --stage-h: 172px; }
  .result { padding: 10px 14px 8px; }
  .result .result__points { font-size: 2rem; }
  .result.result--zero .result__points { font-size: 1.5rem; }
}
@media (max-height: 640px) and (max-width: 899px) {                          /* v3.2: keyboard open on a phone; landscape phones */
  :root { --timer-h: 3.5rem; --hint-h: 0px; --stage-h: calc(3.5rem + 10px); }  /* 66 px */
  .hud { min-height: 48px; padding-block: 2px; row-gap: 2px; }
  .result { padding: 10px 14px 8px; }
  .result .result__points { font-size: 2rem; }
  .result.result--zero .result__points { font-size: 1.5rem; }
  .dive-wrap { margin-top: 12px; min-height: 160px; }   /* .dive never takes a margin or a min-height (3.4) */
}
@media (max-height: 640px) and (max-aspect-ratio: 3/4) { :root { --stage-h: 144px; } }   /* 320x568 (0.56), 360x640 (0.56) */
```

Order matters and is measured: the `max-width: 359px` block comes **before** the compact block,
so a 320 px phone with its keyboard open (about 320 x 300, aspect 1.07) gets the 66 px row
(Submit's bottom 222), while 320 x 568 with the keyboard closed gets the 144 px override. The
kept compact rules of today's styles.css (`.app` top padding 8, prompt `clamp(1.375rem, 5vw,
2.25rem)` with margins 10 / 10, title `clamp(2.25rem, 10vw, 3rem)`, timer number 1.25rem, hint
0.875rem) stay in their own `@media (max-height: 640px)` block at every width; they do not touch
the stage row.

**Short desktop viewports (v3.2).** The compact block is scoped to `max-width: 899px`. A desktop
or laptop viewport 640 px tall or less (a 1280 x 720 laptop's browser window is about 600 px
tall) keeps the 56 px HUD, the 4rem timer row and the **118 px stage row**. Its cards are the
desktop column of the height table (at most 107.2 px; card height depends on the width only), so
Next lands on Submit's row there too. Measured at 1280 x 600 and 1024 x 600
(`v32/measure-anchor.cjs`): HUD 56, `--stage-h` 112 px, Submit's bottom 293 / 336 px with a one /
two-line prompt.

**Card heights**, measured by `measure-cards.cjs` in Chromium with every tier, the longest names
in the bank (*Birdman or (The Unexpected Virtue of Ignorance)*, *The Lord of the Rings: The
Return of the King*, *Democratic Republic of the Congo*, *Everything Everywhere All at Once*,
*Massachusetts*, *Phenylalanine*, *Oganesson*), the longest dive lines (*Down 1,000 m to 1,200 m ·
now in Lantern Dark*, *Down 750 m to 1,000 m · now in Lantern Dark*) and a 60-character quote:

| Card | 360, 390 and 412 px (phone, row 164; values by tier, Familiar .. Exceptional) | 900 to 1280 px (desktop, row 112; by tier) | 320 x 700 (narrow, row 172) | compact (320 x 568 and 360 x 640, row 144) |
|---|---|---|---|---|
| Recognized, one-line outcome | 123.6 / 125.6 / 127.6 / 131.6 / **135.6** (Familiar .. Exceptional) | 95.2 / 97.2 / 99.2 / 103.2 / **107.2** | 139.6 (dive line wraps) | 123.6 (360) / 139.6 (320) |
| Recognized, two-line outcome | 147.6 / 149.6 / 151.6 / 155.6 / **159.6** | 101.2 .. **107.2** | 163.6 | 147.6 / 163.6: exception (1) |
| Recognized, three-line outcome | not reached | not reached | 187.6 (*Birdman* only): exception (1) | 187.6: exception (1) |
| Unrecognized with a two-line quote | 159.6 | 92.8 (one-line quote) | 155.6 | 155.6: exception (1) |
| Skipped / Time's up | 115.6 | 68.8 | 111.6 | 111.6 |
| Least slack | **4.4** | **4.8** | 8.4 (except *Birdman*) | 4.4 at 320 x 568 for one-line cards |

(Desktop card heights and the two paragraphs around this one were measured before the dive line
moved beside the verdict in v3.3; `e2e/pre-publish.spec.ts` checks today's layout.)

The desktop dive line did not overflow for the lines measured then (`measure-dive-cell.cjs`, `v31/measure-dive-cell-widths.cjs`):
the stage column is 568 px at every width from 900 px (3.4), so with the four-column grid the
cell is at least 307 px wide beside the widest badge, *Less obvious*, at 900, 916, 931, 951
and 1280 px alike. The longest line, *Down 1,000 m to 1,200 m · now in Lantern Dark*, is 287 px
at 0.8125rem. (In v3 the column shrank to 516 px at 900 px and that line ran 19 px under the
badge.) `measure-cards.cjs` gives the same desktop heights and the same 4.8 px least slack at
900 x 700 and 916, 931 and 951 x 800 as at 1280 x 720. At 360 px and wider the phone dive line is one line; below 360 px it can wrap to two,
which the narrow and override rows include.

**Accepted exceptions, exactly two** (v2.2's, re-measured; (2) restated in v3.2): (1) at 320 px
wide an outcome of three lines (only *Birdman or (The Unexpected Virtue of Ignorance)*) and, under
the `max-aspect-ratio: 3/4` override (320 x 568, 360 x 640), any two-line outcome or two-line
quote: the card is taller than the row and Next moves down with it. (2) The compact 66 px row
(`max-height: 640px` below 900 px wide). In landscape (844 x 390, 667 x 375, 568 x 320) Next lands
at most 36 px (844 x 390, 667 x 375) or 70 px (568 x 320) below Submit's row. On a portrait phone
with the keyboard open, the result commit is also laid out in that row first: the OS closes the
keyboard 200 to 300 ms after the form unmounts (3.4), and until it does, the 124 to 160 px card
pushes Next about 58 to 94 px below Submit's compact row. Then the keyboard closes, the whole page
re-lays out at full height (the HUD, the stage and the window all move, 3.4) and Next sits
exactly in Submit's keyboard-closed box. Nothing in that interval can be activated except Next,
which ignores activations in its first 300 ms anyway. v3.1 said this case was "laid out at full
height in the same commit"; it is not, and the transient is accepted as part of the keyboard
closing. A short desktop viewport is not an exception (above).

390 x 844, Uncommon (`mock-result-390x844-dark.png`, frozen 1,400 ms after the commit):

```
y=12  +------------------------------------------+
      |  ROUND 4 OF 7                  1,400 m   |  depth counted 900 -> 1,400 over 1,100 ms
      |  140 pts ▣ ▣ ▣ ▣ ▢ ▢ ▢     LANTERN DARK  |  score counted 90 -> 140 over 500 ms; slot 4 filled
y=86  |  Name a chemical element.                |
y=131 |  +=====[ ▀▀▀▀ violet rule ▀▀▀▀ ]======+  |  rule draws from the left at +120 ms
      |  |  YOUR ANSWER          (▣ Uncommon) |  |  row 1 (22): eyebrow | compact badge
      |  |  Ytterbium                         |  |  row 2: outcome 1.25rem
      |  |  ▣ +50 pts              GOING UNDER |  |  row 3: mark 28 + numeral 2rem | verdict
      |  |  Down 500 m to 1,400 m · now in La…|  |  row 4 (16): the dive line; one line at 360 px and wider
      |  +------------------------------------+  |  128 px, inside the 164 px row (the diagram is narrower than the card)
y=305 |  [                Next               ]  |  Next's box = Submit's box; focused
y=365 |  +--------------------------------------+|
      |  |               |          ___wreck   ||  1,300 m, passed just above-right
      |  |          ( ( ( B ) ) )               ||  three violet rings; lamp lit; cone down-left
      |  |                                      ||  marine snow
      |  |  chest                               ||  1,800 m below
      |  +--------------------------------------+|
```

Variants (same grid): **Exceptional** (4 px rose rule, rose glow, star mark, 2.5rem rose numeral,
*FULL FATHOM*, *Down 1,000 m to 1,900 m · now in Lantern Dark*; the window sweeps 500 px,
Bobbin swings 24 deg, eight wake bubbles, five rose rings, then he cheers:
`mock-result-exceptional-mid-390x844-dark.png` is t = 520 ms); **Obscure** (amber glow, full
tank mark, *DEEP CUT*, cheer); **not in bank** (`result--zero result--quoted`: *YOUR ANSWER* /
*Not in our answer bank* / *You wrote "unobtainium"* / *0 pts* muted 1.5rem / *Holding at
900 m*; no mark, no badge, no verdict; Bobbin shrugs); **skipped / timed out** (*THIS ROUND* /
*Skipped* or *Time's up* / *0 pts* / *Holding at 900 m*; Bobbin shrugs).

1280 x 800 (`mock-result-1280x800-dark.png`): the card is 568 px wide, 99 px tall for this
outcome; row 1 reads *YOUR ANSWER* · *Down 500 m to 1,400 m · now in Lantern Dark* · [▣
Uncommon]; row 2 *Ytterbium* with the mark and *+50 pts* (2.25rem) right; the verdict *GOING
UNDER* under the numeral. Next at y 301..345, Submit's box. The window on the right shows the
1,000 m line and its plates 45 px from the top, the wreck to Bobbin's right and the chest below.

DOM while active: `main.round > (h1.prompt, .stage > (form.answer > (.answer__top >
(.answer__row, .hint-region#answer-hint), .answer__actions), .result-region[aria-live=polite]
[aria-atomic=true]), [notice], .dive-wrap > .dive)`. DOM once finalized: `.stage > (.result-region >
ResultCard, .result-actions > button[data-testid=next])`; the window loses `dive--warn` /
`dive--urgent`, gains the landing classes, the arrival tag on a scoring landing and, with
motion, the rings, the wake, the streaks, the splash (from 0 m) and the sigh.

### 4.4 Summary

Copy (exact): header `<header class="topbar">` wordmark **OFFBEAT**, right **Practice game**
(unchanged). `<main class="summary">`:

```html
<!-- [notice]: the content-version notice, the first child of main, before the h1, as today -->
<h1 class="summary__title no-ring" tabindex="-1" aria-describedby="total">Game complete</h1>
<div class="divecard [divecard--reveal]">
  <p class="divecard__depth"><span class="visually-hidden">Depth reached </span>
    <span class="count"><span data-testid="depth">3,150</span><!-- twin while counting --></span><span class="divecard__unit"> m</span></p>
  <p class="divecard__zone" data-testid="rank">You reached The Quiet</p>
  <p class="divecard__title"><small>Title<span class="visually-hidden">: </span></small>Pressure proof</p>   <!-- a pill badge, v3.1 -->
  <p class="divecard__next">1,850 m short of The Trench</p>                                                <!-- nextGoal(finalM), v3.1; goalHint(rounds, finalM), v3.3 -->
  <p class="total" id="total" data-testid="total"><span class="total__number">315</span><span class="total__unit"> pts</span></p>
  <!-- should (item 19): <p class="best" data-testid="best">Best on this device: 4,200 m</p> or <span class="stamp">New best</span> -->
</div>
<div class="dive-wrap dive-wrap--profile">                <!-- rendered by SummaryScreen around DiveProfile -->
  <div class="dive dive--profile [dive--reveal]" role="img" aria-label="Dive profile: 3,150 metres, The Quiet. Round 1: ...">...</div>
  <!-- should (item 18): <SoundToggle className="dive__sound" /> -->
</div>
<div class="ticket">
  <div class="ticket__slip" aria-hidden="true">
    <p class="ticket__title">Offbeat - Practice</p>
    <p class="ticket__points">315 pts</p>
    <p class="ticket__glyphs">🟩🟦⬛🟪🟪🟧⭐</p>       <!-- line 3 of buildShareText, verbatim -->
  </div>
  <div class="ticket__actions">[should: Share (share-native)] [Copy results (copy-results)] [Play again (play-again)]</div>
</div>
<section class="recap-section" aria-labelledby="recap-title"> <h2 id="recap-title" class="recap-title">Round by round</h2> <ol class="recap" data-testid="recap">...</ol></section>
```

- The h1 stays **Game complete** (tests/ui/app.test.tsx lines 224 and 528), focused on mount,
  `.no-ring`, described by `#total`, whose text stays "315 pts" (plain text, final from the
  first frame, no count-up, so the accessible description is exactly `^315\s*pts$`).
- **The hero is the depth** (D8): `CountUp` with `testId="depth"`, `target = finalM`, `from 0`,
  `durationMs = played ? 0 : 1200`, `format = formatMetres` (counts with the cable).
- `rank` is the zone sentence *You reached {zone name}*; under it the zone's title is a **pill
  badge** (v3.1): `--surface-2` face, a small mono-caps label *TITLE* in `--muted` over the
  title in `--text` 700 (12.45 / 13.42:1). Under `.divecard--reveal` it stamps in at 1,200 ms,
  when the cable arrives (`title-stamp`: opacity 0 to 1, scale 0.9 to 1, 300 ms `--ease-pop`).
  Otherwise it is simply there. A zero-point game reads *0 m*, *You reached The Shallows*,
  *Snorkeler*.
- **The next goal** (v3.1): `<p class="divecard__next">` from `nextGoal(finalM)` (6.1), `--muted`
  on the page (8.87 / 6.60:1), outside the `rank` element and not announced: *350 m short of The
  Quiet*. In the Trench it reads *N m short of the floor*, and at 7,000 m *You touched the
  floor*. It tells the player what lies deeper, which makes "dive deeper next time" concrete.
  When one answer would have closed the gap, `goalHint` adds which (v3.3): *500 m short of The
  Quiet. Uncommon in round 3 would have reached it.* All seven rounds are used, so it is counted in
  place of the lowest-scoring round (the first on a tie), never on top of the total, and names the
  least rare tier that is enough. With no such answer, at 7,000 m and in a class game (one tier)
  the distance stands alone. The two sentences take two lines on a phone. The short-phone layout
  (up to 799 px tall, the phones of the 240 px profile) and a tighter dive card up to 599 px tall
  keep both buttons in the first screen: Play again ends at 567 of 568 at 320 x 568 and at 627 of
  740 at 360 x 740. In the full layout it ends at 793 px at most (412 px wide), hence the 799.
- The total stays a visible line (`id="total"`, `data-testid="total"`).
- The profile (3.9) is the summary's **one** `role="img"`; its label is `describeProfile(rounds,
  finalM)`. It is 280 px tall on phones (`.dive-wrap--profile`), with a 56 px Bobbin.
- The ticket slip renders `buildShareText(attempt)` split on `\n`, all three lines verbatim; the
  third line is the engine's emoji string (squares and a star) in the `--emoji` stack on
  `--paper`, exactly what gets pasted. `aria-hidden`; it is a preview, the recap carries the
  information.
- Ticket buttons, below the slip on the page: should, only when `typeof navigator.share ===
  'function'`, **Share** (`share-native`, `.btn--primary`); **Copy results** (`copy-results`,
  `.btn--primary` when Share is absent, else `.btn--secondary`; **Copied** for 2 s; on
  failure **Copy failed. Select the text below** and the read-only textarea `share-text`,
  unchanged); **Play again** (`play-again`, `.btn--secondary`). All live and visible at t = 0.
- Recap rows (`recap-row`, `data-points`, seven): index, prompt, outcome (quote for
  unrecognized), badge with mark; on the right `recap-points` (**+50 pts** / **0 pts**, gold /
  muted) and under it `<p class="recap__depth">` **+500 m** or **Stayed put** (mono 0.75rem
  `--muted`). The depth line is a separate element after `recap-points`, so
  `parsePoints(rowText)` still finds the points first.

390 x 844:

```
y=12  +------------------------------------------+
      |  OFFBEAT                   Practice game |  topbar 44
y=78  |  GAME COMPLETE                           |  h1 (mono caps label), focused
y=100 |  3,150 m                                 |  hero depth, gold, clamp(3rem, 14vw, 4.5rem); counts 0 -> 3,150 over 1,200 ms
y=163 |  You reached The Quiet                   |  rank, 1.25rem 700
y=195 |  ( TITLE                 )               |  title badge, surface-2 pill, 48 px; stamps in at 1,200 ms
      |  ( Pressure proof        )               |
y=251 |  1,850 m short of The Trench             |  next goal, muted 0.9375rem
y=281 |  315 pts                                 |  total, gold 1.5rem
y=326 |  +--------------------------------------+|  profile 280 px (role="img"); the sound toggle (should) on its top-right corner
      |  | (moon)        o--.  [ship]           ||  sky strip 12 %
      |  |~~~~~~~~~~~~~~~|~~~~~~~~~~~~~~~~~~~~~~||  surface
      |  |  jelly        ▣ ⊟                    ||  stops on the cable
      |  |- - - - - - - -|- - - - - - - - - - - ||  1,000 m
      |  |LANTERN DARK   ▣     wreck            ||
      |  |  chest        ▣                      ||
      |  |                         angler       ||
      |  |- - - - - - - - - - - - - - - - - - - ||  2,500 m
      |  |THE QUIET      ▣ ★ B                  ||  Bobbin 56 px at 3,150 m, lamp lit; cheers at 1,200 ms, two gold rings
      |  +--------------------------------------+|  606
y=622 |  +--------------------------------------+|  ticket slip (paper), aria-hidden
      |  | OFFBEAT - PRACTICE                   ||
      |  | 315 pts                              ||
      |  | 🟩🟦⬛🟪🟪🟧⭐                          ||  the engine's glyph line, verbatim
      |  +--------------------------------------+|
y=730 |  [ Copy results ]   [ Play again ]       |  live at t = 0; bottom 774, above the 844 fold
y=798 |  ROUND BY ROUND                          |
      |  1  Name a country in Africa.   +10 pts  |  rows: hairline rules
      |     Chad (▣ Familiar)           +100 m   |
      |  2  Name an amino acid ...       0 pts   |
      |     Skipped                 Stayed put   |
      |  ...                                     |
+------------------------------------------------+
```

These y values are computed from the CSS; the summary has never been rendered. **Stage 3 item
12a builds the summary mock first** (`mock-summary-390x844` and `-1280x800`, both schemes, shot
frozen at 0, 600, 1,200 and 1,600 ms of the reveal and once finished). It checks that Copy results
and Play again end above the fold at 390 x 844 and 360 x 740, and that the zone plates do not
collide at 280 px. The decision is 280 px. If the measured bottom of the buttons exceeds the fold
at 390 x 844, the phone profile returns to 240 px with a 48 px Bobbin and the brief's numbers
are updated; nothing else changes.

1280 x 800: the stage column holds the header, h1, dive card, ticket (buttons on one line) and
the recap (badges on the outcome line at 480 px and wider, as today); the profile is the fixed
320 x 744 panel on the right, so it stays in view while the recap scrolls. Bobbin is 72 px.

State changes: the reveal plays **once per completion**. `SummaryScreen` reads
`sessionStorage["offbeat.revealed.v1"]` **once, in a `useState` initializer** (`played = stored
=== attempt.id`) and writes `attempt.id` in a mount effect; `played` never changes for the life
of the mounted screen. When `played` is false and motion is allowed, the profile gets
`.dive--reveal` and the dive card `.divecard--reveal` (3.9), and the hero counts; otherwise
everything is drawn finished. The guard is
keyed on `attempt.id`, so a new attempt always plays it and a reload never replays it. Copy
results -> **Copied** (should: the glyph line stamps, scale 1 to 1.04 to 1, 200 ms). Play
again -> Round 1, no transition screen.

---

## 5. Game feel

### 5.1 Feedback by moment

Every animation is `transform` or `opacity`, plus **exactly three** pre-existing paint
transitions that the owner approved in v2.2 (D1 there, unchanged): the timer arc's
`stroke-dashoffset` (250 ms linear), the Submit face's `background-color` (160 ms) and the
ring's `stroke` colour (200 ms). Nothing else transitions or animates a paint property; the
input's band border colour switches with `transition: none`; the lamp, the glow and the stops
fade by opacity. "RM" is `prefers-reduced-motion: reduce`: the global rule at the end of
`styles.css` removes every animation and transition, and `useReducedMotion()` keeps the
count-up twins, the rings, the wake, the streaks, the splash, the sigh and the sweat bubble from
mounting and turns the carry off. Motion marked **should** is not in the must build.

| Moment | What the player sees and hears | Duration / easing | RM |
|---|---|---|---|
| Start screen | Bobbin bobs at the surface under the ship's A-frame; idle bubbles rise from his hatch; moon or sun in the sky strip; Play; rules closed | `bob` 3.2 s, `bubbles` 2.8 s, infinite | Static Bobbin at the surface |
| Game start (Play / Resume / Play again) | The pill presses 2 px; the next commit is Round 1 with the prompt visible and the input focused; the window remounts at 0 m (in the same place from 900 px; on phones the framed scene drops about 85 px with the new layout, 4.1); the first dive-log slot shows the gold box and caret. Should: the `start` cue | press 90 ms `--ease-out` | Instant press (a static `:active` state) |
| Question appears (every round) | Prompt static at t = 0; the input is focused; the fuse is full; the window shows Bobbin at the round's starting depth. Should (24): `form-in`, the answer row, hint and actions rise 6 px from opacity 0.6 | `form-in` 160 ms `--ease-out` | Everything present |
| Typing | Submit becomes the filled pill on the first letter or digit; **Bobbin looks up at the box** while it holds text and back when it is emptied (a held state; the window re-renders only on those two changes, never per keystroke) | existing 160 ms; pupils 200 ms | Instant |
| Every tick (250 ms) | The fuse shortens under the caret; the arc drains | both 250 ms linear | Both step every 250 ms |
| Submit press | The face moves 2 px over its fixed edge; nothing else until the engine's answer commits | 90 ms | Instant |
| **Familiar** (+10, 100 m) | Card lands (opacity 0.6 to 1, rise 10 px); slate rule draws; numeral counts 0 to 10 beside the quarter-tank mark; *WADING IN*; HUD score +10; **the water rises 50 px past Bobbin** while the HUD depth counts +100 m; he swings 16 deg on his cable, two wake bubbles stream up; one slate sonar ring at arrival; the **+100 m** arrival tag pops beside him; the slot fills a quarter. No speed streaks: a Familiar stays a nudge. If this is the first scoring round (from 0 m, whatever the tier), **the surface splashes** as he goes under. Should: `tier-1` cue (one sonar ping) | count 300 ms; **dive 700 ms `--ease-dive`**; ring 900 ms at 550 ms; tag 250 ms at 700 ms; splash 600 ms | Card, numbers, tag and Bobbin at the new depth at once |
| **Less obvious** (+30, 300 m) | As Familiar one step up: half tank, *NICE DROP*, 150 px of water, 3 bubbles, 2 blue rings | count 400 ms; dive 900 ms | Same |
| **Uncommon** (+50, 500 m) | Three-quarter tank, *GOING UNDER*, 250 px (half the phone window), 4 bubbles, 3 violet rings, 18 deg | count 500 ms; dive 1,100 ms | Same |
| **Obscure** (+75, 750 m) | Full tank, amber card glow fades in and stays, *DEEP CUT*, 375 px, 5 bubbles, 4 amber rings, 20 deg; **on arrival Bobbin cheers** (hop, squinting smile, fins up) | count 650 ms; dive 1,400 ms; cheer at 1,400 ms (hop 600 ms, face 900 ms) | Glow, full tank, numeral, verdict; Bobbin at depth |
| **Exceptional** (+100, 1,000 m) | Rose 4 px rule and glow, the star mark, the largest numeral, *FULL FATHOM*; **500 px of water: everything in the phone window sweeps out of the top** while the HUD depth rolls through hundreds of values; 24 deg swing; the propeller spins twice as fast; eight wake bubbles; **ten speed streaks rush up past him**; five rose rings; usually the lamp comes on mid-descent; then the cheer and the **+1,000 m** tag. Pressing Next early does not cut it: it finishes in the next round's window (the carry). Should: `tier-5` cue (five pings and a low pad) | count 850 ms; dive 1,800 ms; streaks 1,260 ms each, 60 ms apart; rings from 1,650 ms; cheer and tag at 1,800 ms | A different object at rest: glow, 4 px rule, star, largest numeral, verdict, a full window of new water, lamp on |
| Not in bank | Zero card (rule in `--tier-zero`, *Not in our answer bank*, quote, *0 pts* muted, *Holding at 900 m*); the slot becomes the `zero` mark; Bobbin **shrugs** (fins droop and return) and one grey bubble rises; nothing moves or counts. Should: `zero` cue (a soft bubble) | `result-in` 280 ms; shrug 800 ms (droop 400 ms); sigh 1,100 ms | Card and zero slot |
| Ambiguous / empty hint | The hint appears under the input, text stays selected, the clock runs; **Bobbin glances up**. Should (24): `hint-in`; `hint` cue | glance 400 ms; `hint-in` 160 ms | Hint appears |
| Skip | Zero card *THIS ROUND* / *Skipped* / *0 pts* / *Holding at 900 m*; shrug | 280 ms; 800 ms | Instant |
| Timeout | Ring and fuse reach empty at 0 s in urgent; the form unmounts; zero card *Time's up*; shrug | 280 ms | Instant |
| Last ten seconds | `timer--warn`: ring stroke 5, ring, digits (on the dial face), fuse and input border `--warn`; SR hears "10 seconds left" (unchanged). **Bobbin startles** (eyes widen once) and the water dims (clock shade 0.12). Should (24): `band-enter` on the digits | colour via the approved 200 ms `stroke` transition; startle 300 ms; shade 300 ms opacity; `band-enter` 300 ms `--ease-pop` | Colour and stroke; the shade at once |
| Last five seconds | `timer--urgent`: stroke 6, `--urgent`, the halo ring pulses; SR hears "5 seconds left"; the water dims further (shade 0.24) and **a sweat bubble** rises from Bobbin. Should: `tick` cue at 3, 2, 1 | `halo-pulse` 1 s ease-in-out infinite; sweat 1,100 ms once | Colour, stroke, static halo, the shade |
| Next round | Next presses; `RoundScreen` is re-keyed; nothing animates out; the new window mounts at the new depth. **If Next was pressed mid-descent, the descent keeps going** in the new window from where it was (the carry, 3.6): the column, the cable, the swing, the rings, the streaks, the lamp and the HUD depth all continue, while the new prompt is static and the input is focused and typeable at once; the next slot gets the caret. When this new round lands, its own swing, rings (one per tier step) and cheer play in full, even if the carry is still running (3.6 step 7) | 90 ms; the carried remainder of `DIVE_MS` | Instant; no carry |
| Zone crossing (any tier) | The dashed line and its plates slide up past Bobbin; the HUD zone word changes on the frame the eased count crosses the boundary; the card's dive line says *now in ...*; the water keeps darkening | part of the descent | Final zone at once |
| Lamp on (first time past 1,000 m) | The cone, the halo and the warm glass fade in and his smile turns dark: his face is lit from inside; it stays on for the rest of the game, on every later round and on the summary. Should: `lamp` cue (a switch click) | 600 ms ease, delayed to the crossing | Lit at once |
| Final reveal (first visit) | The heading takes focus; the hero depth counts 0 to N while the profile's cable grows from the surface and Bobbin rides its end; each round's stop pops as the cable passes it; the lamp comes on as he crosses 1,000 m; **on arrival he cheers, two gold rings pulse and the title badge stamps in**; the zone sentence, the goal line, the total, the ticket and the buttons are present and live from the first frame. Should (24): recap rows stagger in; (19) the New best stamp; `reveal` cue | count and cable 1,200 ms `--ease-dive`; `stop-pop` 300 ms each; lamp 600 ms; cheer, rings and stamp at 1,200 ms | Everything finished at once |
| Final reveal (reload) | The finished profile, hero, rank, title, total and ticket; no choreography (session guard) | 0 | Same |
| Copy results / Share | **Copied** + check icon for 2 s; should: the glyph line stamps (scale 1 to 1.04 to 1); Share opens the OS sheet; `copied` cue | 200 ms `--ease-pop` | Label and icon only |
| Sound toggle (should) | The icon swaps, `aria-pressed` flips, a blip plays when turning on | 0 | Same |

### 5.2 Rarity escalation

Every channel is monotone, and five of them are visible at rest (with motion off and without
colour):

| Tier | Mark (non-colour) | Numeral (phone / desktop) | Card | Verdict | Water travel | Dive | Tilt | Wake | Streaks | Rings | Arrival |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Familiar | quarter tank | 1.75 / 2rem | rule 3 px | Wading in | 50 px | 700 ms | 16 deg | 2 | 0 | 1 | settle, +100 m tag |
| Less obvious | half tank | 1.875 / 2.125rem | rule 3 px | Nice drop | 150 px | 900 ms | 16 deg | 3 | 2 | 2 | settle, +300 m tag |
| Uncommon | three-quarter tank | 2 / 2.25rem | rule 3 px | Going under | 250 px | 1,100 ms | 18 deg | 4 | 4 | 3 | settle, +500 m tag |
| Obscure | full tank | 2.25 / 2.5rem | rule 3 px + amber glow | Deep cut | 375 px | 1,400 ms | 20 deg | 5 | 6 | 4 | **cheer**, +750 m tag |
| Exceptional | **star** | 2.5 / 2.75rem | rule 4 px + rose glow | Full fathom | 500 px (more than the phone window) | 1,800 ms | 24 deg | 8 | 10 | 5 | **cheer**, faster propeller, +1,000 m tag |

The resting channels (mark, numeral size, rule and glow, verdict word, the depth itself and the
arrival tag's number) carry rarity under reduced motion and for colour-blind players. The
travel, the duration, the swing, the bubbles, the streaks, the rings and the cheer make an
Exceptional a journey and a Familiar a nudge. Because of the carry, the late channels of the
big tiers (rings, cheer) are no longer the ones a fast player loses.

### 5.3 Progression

Five cues stay in step every round: the counter ("ROUND 4 OF 7"); the score under it; the depth
and zone word on the right (both counted from the engine's `totalPoints`); the dive log, whose
slots fill like tanks in play order (pending outline, gold current box with a caret, quarter to
full tank, star, held bar); and the window itself, where the water darkens, the landmarks of
each zone pass, earlier stops trail up the cable and, past 1,000 m, the lamp stays lit. Bobbin
also keeps the player company between landings: he watches the box while it holds text and
reacts to the timer bands, so the window is alive during the typing that fills most of a game.
The saved-game card shows the same counter and the score with the depth ("80 pts · 800 m"), and the
start window shows Bobbin at that depth, so a resumed game continues where it stopped.

### 5.4 The finish

The summary is the only moment the game slows down for the player. The depth is the hero
number, counting up with the cable as it grows back down the profile to where the dive ended,
Bobbin riding its end and every round's stop popping as he passes. When he arrives he cheers,
two gold rings pulse from him, and his title stamps in as a badge ("Pressure proof") under the
achievement ("You reached The Quiet"). The points stay visible as the total line, and the
ticket is the share text made physical, on paper, with the engine's own squares and star. It
plays once per completion and never on a reload. What lies below stays visible as the next goal:
the goal line names it ("1,850 m short of The Trench"), the profile's span always includes 500 m to
600 m of water below the final depth, and the start screen's details list the zones and titles
(should). Should: the best depth on this device gives the number a reference, and a native Share
sheet replaces the clipboard where the platform has one.

**Product note for the owner (outside this brief, unchanged from v2.2).** The share text's first
line, `SHARE_TITLE = 'Offbeat - Practice'`, is engine-owned and rendered verbatim on the ticket;
whether a shared result should say "Practice" is a product decision. The bank is seven questions
for seven rounds, so every game reshuffles the same categories (which makes "dive deeper than
your best" the honest replay hook); an unrecognized answer consumes the round with no
information about why. **New in v3.1:** the engine's share text (title, points, seven glyphs)
carries no depth, so the dive never reaches the people a result is pasted to. The interface
cannot add it, because the share text is engine-owned and rendered verbatim. Whether a line such
as "3,150 m · The Quiet" should join the share text is a product decision for the owner, and
it would be an engine change.

### 5.5 Sound (decision)

Sound is a **should** item (18), default **off**, Web Audio synthesis only (oscillators and gain
envelopes, attack 5 ms, exponential release), master gain **0.08**, no files, no network. One
shared `AudioContext` is created and resumed only inside click handlers, by a **synchronous**
`unlock()` (construct if needed, call `resume()` without awaiting) at the top of Play, Resume,
Submit, Next, Play again, Copy results, Share and the toggle, before the game action on the same
turn, so the clock start is never delayed. `play()` is a silent no-op without `AudioContext` /
`webkitAudioContext`, when construction throws, when the preference is off, when the context is
not `running`, or when `document.hidden` is true at call time (read inline; `audio.ts` adds no
listener and no interval). The toggle is a 44 x 44 icon button with a constant
`aria-label="Sound"` and `aria-pressed={on}`, persistent and visible on every screen at the
dive window's top-right corner (6.10); the preference is `localStorage["offbeat.sound.v1"]`
(`"on"` / `"off"`, read once, written on toggle, both in try/catch). Turning off calls
`ctx.suspend()`.

| Cue | When | Synthesis |
|---|---|---|
| `start` | Play, Resume, Play again | the winch: sine 392 Hz then 523 Hz, 90 ms each, 60 ms apart |
| `submit` | an accepted submission | triangle 1,000 Hz, 20 ms |
| `ping-1` .. `ping-5` | a scoring result, n = tier index | n sonar pings, each sine 1,200 Hz with a 600 ms exponential tail at gain 0.05, 110 ms apart in step with the rings, starting at `DIVE_MS - 150`; tiers 4 and 5 add a 1.2 s pad (two sines at 110 Hz detuned 3 cents, gain 0.04), the hull creaking |
| `zero` | not in bank, skip, timeout | one bubble: sine 600 to 900 Hz sweep, 120 ms, gain 0.05 (never a buzzer; skipping is not punished) |
| `hint` | ambiguous or empty hint | two 660 Hz sine ticks, 30 ms, 90 ms apart |
| `tick` | entering 3, 2 and 1 s only (never 5 or 4, so it cannot overlap "5 seconds left") | triangle 880 Hz, 18 ms, gain 0.04 |
| `lamp` | the lamp comes on | triangle 880 Hz, 25 ms, at the lamp delay |
| `reveal` | summary first visit | the winch reversed, then a five-note rising sine run 440 to 1,047 Hz, 100 ms apart |
| `copied` | copy succeeded, or Share resolved | sine 1,320 Hz, 25 ms |
| `blip` | toggle turned on | sine 1,000 Hz, 30 ms |

Nothing plays on typing. Sound never gates or delays a visual.

---

## 6. Components and files

All paths are relative to the project root. `src/engine/**` and `src/content/**` are
untouched. The UI imports `totalPoints`, `buildShareText`, `ROUND_MS`, `ROUNDS_PER_GAME`,
`TIER_LABELS`, `TIER_POINTS`, `TIERS` and the types from `src/engine`; its only arithmetic is
`total - round.points` for a count's start, `remainingMs / ROUND_MS` for the arc and the fuse,
`total * 10` for the depth, the display arithmetic of `depth.ts` (zone lookup, pixel offsets,
the easing inverse, the goal line) and the carry's elapsed time (`performance.now() - at`, an
animation offset, 3.6). It never decides an outcome, a score or a round boundary.

**Every new prop on an existing component is optional** (`Timer` keeps exactly
`{ remainingMs }`; `TierBadge`, `ShareButton`, `Notice` gain only optional props):
`tsconfig.app.json` includes `tests/`, `npm run build` runs `tsc -b` first and it is the
Playwright `webServer` command, so a required prop would stop the e2e run before a single test.

**Exports that stay where they are**, same names and shapes (the unit tests import them):
`ANSWER_MAX_LENGTH`, `EMPTY_BOX_HINT`, `NEXT_GUARD_MS` from `src/ui/screens/RoundScreen.tsx`;
`Timer` and `secondsLeftLabel` from `src/ui/components/Timer.tsx`; `ShareButton` (`{ text }`)
and `Notice` (`{ text, onDismiss }`) from their files; the named `ErrorBoundary` and the default
`App` from `src/ui/App.tsx`; `QUOTE_MAX_CHARS` from `src/ui/labels.ts`; `TICK_MS` and
`useAttempt` from `src/ui/useAttempt.ts`; `NOTICE_*` and `STORAGE_KEY` from
`src/ui/storage.ts`. `src/ui/components/Constellation.tsx` is deleted (no test imports it).

### 6.1 New: `src/ui/depth.ts` (pure; unit-tested)

```ts
import { TIER_LABELS, TIER_POINTS } from '../engine'
import type { RoundState, Tier } from '../engine'

export const METRES_PER_POINT = 10
export const PX_PER_M = 0.5
export const LAMP_ON_M = 1000
export const FLOOR_M = 7000              // a perfect game; the floor is drawn --bobbin-keel below this line (3.8)
export const SLICE_ABOVE_PX = 260        // 3.5; plus carryM / 2 on a carried window
export const SLICE_HEIGHT_PX = 1400      // plus carryM / 2 on a carried window
export const PULLEY_ABOVE_SURFACE_PX = 62

export type ZoneKey = 'shallows' | 'gloaming' | 'lantern-dark' | 'quiet' | 'trench'
export interface Zone { key: ZoneKey; name: string; from: number; title: string }
export const ZONES: readonly Zone[] = [
  { key: 'shallows', name: 'The Shallows', from: 0, title: 'Snorkeler' },
  { key: 'gloaming', name: 'The Gloaming', from: 200, title: 'Free diver' },
  { key: 'lantern-dark', name: 'Lantern Dark', from: 1000, title: 'Lamp bearer' },
  { key: 'quiet', name: 'The Quiet', from: 2500, title: 'Pressure proof' },
  { key: 'trench', name: 'The Trench', from: 5000, title: 'Trench keeper' },
]
export const depthFor = (totalPoints: number): number => totalPoints * METRES_PER_POINT
export function zoneFor(m: number): Zone          // the last zone with from <= m (0 m and below: The Shallows)
export const formatMetres = (m: number): string => Math.round(m).toLocaleString('en-US')

export const COUNT_MS: Record<Tier, number> = { familiar: 300, 'less-obvious': 400, uncommon: 500, obscure: 650, exceptional: 850 }
export const DIVE_MS: Record<Tier, number> = { familiar: 700, 'less-obvious': 900, uncommon: 1100, obscure: 1400, exceptional: 1800 }
export const TILT_DEG: Record<Tier, number> = { familiar: 16, 'less-obvious': 16, uncommon: 18, obscure: 20, exceptional: 24 }
export const WAKE_BUBBLES: Record<Tier, number> = { familiar: 2, 'less-obvious': 3, uncommon: 4, obscure: 5, exceptional: 8 }
export const SONAR_RINGS: Record<Tier, number> = { familiar: 1, 'less-obvious': 2, uncommon: 3, obscure: 4, exceptional: 5 }
export const SPIN_MS: Record<Tier, number> = { familiar: 240, 'less-obvious': 240, uncommon: 240, obscure: 240, exceptional: 150 }
export const CHEERS: Record<Tier, boolean> = { familiar: false, 'less-obvious': false, uncommon: false, obscure: true, exceptional: true }
export const RUSH: Record<Tier, number> = { familiar: 0, 'less-obvious': 2, uncommon: 4, obscure: 6, exceptional: 10 }
export const RUSH_X = [8, 88, 20, 76, 14, 82, 26, 70, 4, 94] as const          // % of the window width
export const RUSH_LEN = [22, 16, 28, 18, 14, 26, 20, 24, 16, 28] as const      // px
export const SPLASH_DX = [-14, 4, 16] as const                                 // px
export const VERDICT: Record<Tier, string> = { familiar: 'Wading in', 'less-obvious': 'Nice drop', uncommon: 'Going under', obscure: 'Deep cut', exceptional: 'Full fathom' }
export const WAKE = [ { x: -22, s: 7, dx: -10 }, { x: 14, s: 5, dx: 8 }, { x: -8, s: 9, dx: -4 }, { x: 24, s: 6, dx: 12 },
  { x: -30, s: 5, dx: -14 }, { x: 4, s: 8, dx: 2 }, { x: 18, s: 6, dx: 10 }, { x: -16, s: 7, dx: -8 } ] as const

export const easeOutCubic = (p: number): number => 1 - Math.pow(1 - p, 3)
/** Milliseconds into an ease-out-cubic move from `from` to `to` lasting `durationMs` at which it passes `at` (0 if it does not cross it). */
export function crossingDelayMs(from: number, to: number, at: number, durationMs: number): number {
  if (!(from < at && to >= at)) return 0
  return Math.round(durationMs * (1 - Math.cbrt(1 - (at - from) / (to - from))))
}
/** "less-obvious,zero,uncommon": one entry per finalized round, in play order (a primitive for memo; advance() reuses the rounds array). */
export function stopsKey(rounds: readonly RoundState[]): string
/** "familiar,zero,current,pending,...": seven entries for the dive log (current only while the round is active). */
export function slotsKey(rounds: readonly RoundState[], activeIndex: number | null): string
/** Dive log label: "Dive log: n of 7 rounds played. Round 1: Familiar. Round 2: no points." */
export function describeDive(slots: string): string
/** Profile label: "Dive profile: 3,150 metres, The Quiet. Round 1: Less obvious, down to 300 metres. Round 2: no points, held at 300 metres. ..." */
export function describeProfile(rounds: readonly RoundState[], finalM: number): string
/** The card's dive line. */
export function diveLine(round: RoundState, depthM: number):
  | { kind: 'down'; deltaM: number; toM: number; zone: Zone; entered: boolean }
  | { kind: 'hold'; atM: number }
/** The summary's goal line: "350 m short of The Quiet"; in the Trench "N m short of the floor"; at 7,000 m "You touched the floor". */
export function nextGoal(finalM: number): string
/** v3.3. "Uncommon in round 3 would have reached it.", or null when no single answer would have. */
export function goalHint(rounds: readonly RoundState[], finalM: number): string | null
```

Unit tests (new file `tests/ui/depth.test.ts`): `zoneFor` at 0, 199, 200, 999, 1,000, 2,499,
2,500, 4,999, 5,000 and 7,000; `formatMetres(1400) === '1,400'`; `crossingDelayMs(900, 1400,
1000, 1100) === 79`, `(500, 1500, 1000, 1800) === 371`, `(1200, 1700, 1000, 900) === 0`;
`describeDive` contains "1 of 7 rounds played" and "Round 1: Familiar" for a one-Familiar game;
`diveLine` for a same-zone, an entered-zone and a zero round; `nextGoal(0) === '200 m short of
The Gloaming'`, `nextGoal(3150) === '1,850 m short of The Trench'`, `nextGoal(6500) === '500 m short
of the floor'`, `nextGoal(7000) === 'You touched the floor'`; `goalHint` over every
multiset of seven outcomes: the named tier reaches the goal and the next one down does not.

### 6.1b New (v3.1): `src/ui/landing.ts` (module state plus pure helpers; unit-tested)

```ts
export interface LandingRecord { attemptId: string; roundIndex: number; fromM: number; toM: number; tier: Tier; at: number }
export interface Carry { fromM: number; toM: number; tier: Tier; elapsedMs: number }
export function recordLanding(rec: LandingRecord | null): void   // module variable; no storage, no listener
export function readLanding(): LandingRecord | null              // read-only, so StrictMode's double initializer call is harmless
/** null unless same attempt, rec.roundIndex === roundIndex - 1, motion, and now - at < DIVE_MS[tier] + 1100. */
export function carryFor(rec: LandingRecord | null, o: { attemptId: string; roundIndex: number; now: number; motion: boolean }): Carry | null
/** Whether a landing effect is still running `elapsedMs` into a dive of `tier` (3.6, step 4). */
export function aliveAt(kind: 'ring' | 'wake' | 'streak' | 'splash', i: number, tier: Tier, elapsedMs: number): boolean
```

Unit tests (new file `tests/ui/landing.test.ts`): `carryFor` returns a carry for the next round
of the same attempt inside the window, and `null` for another attempt, for a round index that is
not the next one, after `DIVE_MS + 1100` ms, with `motion: false` and for a `null` record;
`readLanding` returns the last record unchanged; `aliveAt('ring', 4, 'exceptional', 2900)` is true and
`aliveAt('wake', 0, 'familiar', 600)` is false.

### 6.2 New: `src/ui/useReducedMotion.ts` (v2.2, unchanged)

`useSyncExternalStore` over `matchMedia('(prefers-reduced-motion: reduce)')`. Returns **true**
when `window.matchMedia` is not a function (jsdom), so count-ups and motion-only children (the
twins, the rings, the wake, the sigh, the profile reveal) never mount in the 452 unit tests and
no rAF or timeout leaks into fake-timer suites. Subscribes to `change` only. It reads
`window.matchMedia` **lazily**, inside `getSnapshot` and `subscribe` (never cached at module
load), so a test that stubs `window.matchMedia` before rendering gets motion (10).

### 6.3 New: `src/ui/useCountUp.ts` and `src/ui/components/CountUp.tsx` (v2.2, plus one optional option)

- `useCountUp(target, { from, durationMs, delayMs, skipMs })` returns `{ value, counting }`; it
  returns `{ value: target, counting: false }` and schedules nothing when `useReducedMotion()` is
  true, `durationMs === 0`, `from === target` or `skipMs >= durationMs`. Otherwise one
  `setTimeout` for the delay, then one rAF loop with ease-out cubic, cancelled on unmount;
  "paused while hidden" is read inside the rAF callback (`document.hidden`). **No event listener
  and no `setInterval`.** `skipMs` (v3.1, default 0) starts the eased clock that many
  milliseconds in, so a carried count (3.6) continues the curve instead of restarting it.
  `CountUp` does not expose it; its contract is unchanged.
- `<CountUp target from durationMs delayMs format className testId id as>`: wrapper `.count`
  (`<div>` when `as="p"`, else `<span>`); the element carrying `data-testid` and `id` **always
  holds the final text**; while counting, an `aria-hidden` `.count__twin` sibling shows the
  eased value over it (`.count--counting > :first-child { opacity: 0 }`). Under Playwright's
  frozen clock rAF never fires; tests read the test-id element, final from the first frame.

### 6.4 New: `src/ui/components/ScoreLine.tsx` and `src/ui/components/DepthReadout.tsx`

- `ScoreLine` `{ total, delta, durationMs, delayMs?, children? }` (v2.2): `<p class="score"><span
  class="visually-hidden">Score </span><CountUp testId="score" target={total} from={total -
  delta} durationMs={durationMs} format={String} /> <span class="score__unit">pts</span>{children}</p>`.
  `children` is the should-list *Last round* note (text only).
- `DepthReadout` `{ depthM, deltaM, durationMs, skipMs? }` renders **two** paragraphs (the depth and the
  zone word) and uses `useCountUp` directly, not `CountUp`, because the zone word follows the
  eased value (the judge's concern: `CountUp`'s contract stays untouched):

```tsx
const { value, counting } = useCountUp(depthM, { from: depthM - deltaM, durationMs, skipMs })
const shown = counting ? value : depthM
return (<>
  <p className="depth"><span className="visually-hidden">Depth </span>
    <span className={counting ? 'count count--counting' : 'count'}>
      <span data-testid="depth">{formatMetres(depthM)}</span>
      {counting ? <span className="count__twin" aria-hidden="true">{formatMetres(value)}</span> : null}
    </span> <span className="depth__unit">m</span></p>
  <p className="depth__zone">{zoneFor(shown).name}</p>
</>)
```

On the round screen: `deltaM = landing === 'scored' ? round.points * 10 : 0`, `durationMs =
landing === 'scored' ? DIVE_MS[tier] : 0`; on a carried window that has not landed, `deltaM =
carryM`, `durationMs = DIVE_MS[carryTier]` and `skipMs = carryElapsed` (3.6). The score uses
`delta = landing === 'scored' ? round.points : 0` and `COUNT_MS[tier]`.

### 6.5 New: `src/ui/components/TierMark.tsx`; changed: `TierBadge.tsx`

- `TierMark` `{ kind: Tier | 'zero' | 'pending' | 'current'; size: number; x?: number; y?: number }`
  renders `<svg class="mark mark--{kind}" viewBox="0 0 20 20" width={size} height={size} x y
  aria-hidden="true" focusable="false">` with the shapes of 2.5 (`x` / `y` only when nested in
  the dive log). CSS: `.mark__box { fill: none; stroke: var(--mark); stroke-width: 3 }`,
  `.mark__fill, .mark__star { fill: var(--mark) }`, `.mark__star { stroke: var(--mark);
  stroke-width: 1.5; stroke-linejoin: round }`, and `.mark--{kind} { --mark: ... }` per 2.5.
- `TierBadge` `{ tier, withPoints?, metres?, variant?: 'pill' | 'row', bar? }`: the swatch becomes
  `<TierMark kind={tier} size={14} />` (16 in the `row` variant); `metres` appends " · 1,000 m"
  after the points; `row` is the start ladder line (grid: mark 16, name, dotted leader
  `border-bottom: 1px dotted var(--line-strong)`, points in `--muted`); `bar` (row only, v3.3)
  replaces the leader with a second line, `<span class="badge__bar mark--{tier}" aria-hidden="true">`,
  a 6 px top border (kept by forced colours) as wide as the tier's share of the Exceptional's points.
  Default output otherwise unchanged; `badge` gap 6 px.

### 6.6 New: `src/ui/components/DiveLog.tsx` (replaces the HUD `Constellation`)

`DiveLog = memo(({ slots }: { slots: string }) => ...)`: `<svg class="divelog" role="img"
aria-label={describeDive(slots)} viewBox="0 0 108 18" width="108" height="18">` with seven
nested 12 px `TierMark`s at `x = 16 i` and, for the `current` slot, `<path
class="divelog__caret" d="M{16i+2} 18 L{16i+6} 14 L{16i+10} 18 Z"/>` (`fill: var(--accent-ink)`).
The only `role="img"` on the round screen. 16 nodes.

### 6.7 Changed: `src/ui/components/Timer.tsx` (v2.2 bands plus the dial face, D7)

- Props exactly `{ remainingMs }`; keeps `role="timer"`, `aria-label`, `data-testid="timer"`, the
  two announcements, the `visually-hidden` polite region directly after the timer (it stays the
  first `[aria-live="polite"].visually-hidden` on the round screen), the text
  `<span class="timer__number">18</span> s` and the `stroke-dashoffset` arc.
- Exports `bandFor(remainingMs): 'calm' | 'warn' | 'urgent'` (`seconds <= 5 ? 'urgent' : seconds
  <= 10 ? 'warn' : 'calm'`, `seconds` as today's digits) and sets `timer timer--warn` /
  `timer timer--urgent`. Ring stroke 4 / 5 / 6; ring and digits take the band colour; never
  re-keyed per second.
- New, first inside the ring svg: `<circle class="timer__face" cx="32" cy="32" r="25" />`
  (`fill: var(--surface)`): the digits always sit on the dial face. Then the track (r 27), the
  progress arc (r 27), and the halo `<circle class="timer__halo" cx="32" cy="32" r="31.5"
  fill="none" stroke-width="1" />` (resting opacity 0; `.timer--urgent .timer__halo {
  animation: halo-pulse 1s ease-in-out infinite }`, opacity 0.2 to 0.6). `.timer__ring {
  overflow: visible }`. Digits in `--mono` 700.
- The fuse lives in `RoundScreen`: `<div class="answer__input-wrap" data-band={bandFor(remainingMs)}
  style={{ '--t': remainingMs / ROUND_MS }}>` wraps the input; `::after` 2 px at `left: 12px;
  right: 12px; bottom: 5px`, `transform: scaleX(var(--t))`, `transition: transform 250ms
  linear`, `--accent-ink` / `--warn` / `--urgent` by band; the band also sets the input's
  border colour with `transition: none`.
- Should: the `tick` cue as an effect on `seconds` entering 3, 2, 1 (the Timer is mounted only
  while active).

### 6.8 New: `src/ui/components/ResultCard.tsx` (extracted from `RoundScreen`'s `RoundResult`)

Props `{ round, depthM, counting }` (`depthM` is the depth after this round; `counting` is
`landing === 'scored'`, so a reload onto a result does not count again). DOM order inside `<div class="result result--{tier|zero}
[result--quoted]" data-testid="result">`: `<span class="result__rule" aria-hidden="true" />`,
`<p class="result__eyebrow">`, `<p class="result__outcome" data-testid="result-outcome">`, the
quote `<p class="result__quote">` (unrecognized with submitted text only; `result--quoted`
exactly then), `<div class="result__score">` holding `<TierMark kind={tier} size={28} />`
(recognized only) and `<CountUp as="p" testId="result-points" className="result__points"
target={round.points} from={0} durationMs={counting ? COUNT_MS[tier] : 0} format={formatPoints}
/>`, then `<TierBadge tier />` (recognized only), then `<p class="result__verdict">{VERDICT[tier]}</p>`
(recognized only), then **`<p class="result__dive">`** (always; the dive line of 4.3). Grid
areas as in 4.3. `formatPoints(n)` splits `pointsLabel(n)` into `<span
class="result__points-number">+50</span><span class="result__points-unit"> pts</span>`, so the
`result-points` text is exactly `pointsLabel(points)`. Zero variant: `--tier-zero` rule,
numeral 1.5rem `--muted`, no mark, no badge, no verdict, no count. The screen reader narrative
is "Your answer. Oganesson. +100 pts. Exceptional. Full fathom. Down 1,000 m to 1,900 m, now in
Lantern Dark." `ANSWER_MAX_LENGTH`, `EMPTY_BOX_HINT` and `NEXT_GUARD_MS` stay exported from
`RoundScreen.tsx`.

### 6.9 New: `src/ui/components/Bobbin.tsx`

`Bobbin` `{ lit: boolean; pose: 'idle' | 'dive' | 'cheer' | 'shrug' | 'carry-dive' | 'carry-cheer'; glance: number; watch?: boolean }` renders the
transcription of `src/ui/assets/bobbin.svg` described in 3.7: `<svg className={cls}
viewBox="0 0 120 120" overflow="visible" aria-hidden="true" focusable="false">` where `cls` is
`bobbin` plus `bobbin--lit` when lit, `bobbin--dive` for `dive` and `cheer`, `bobbin--cheer` for
`cheer`, `bobbin--carry-dive` for `carry-dive` and `carry-cheer` and `bobbin--carry-cheer` for
`carry-cheer` (v3.2, the carried pose of 3.6; never together with `bobbin--dive`),
`bobbin--shrug` for `shrug`, `bobbin--watch` when `watch` (v3.1). The pupils group is `<g
className={glanceOn ? 'bobbin__pupils bobbin__pupils--glance' : 'bobbin__pupils'} key={glance}>`
with `glanceOn = glance > 0 && (pose === 'idle' || pose === 'carry-dive' || pose ===
'carry-cheer')`, so each hint replays the glance and a landing's look-down is never masked by an
earlier hint of the same round (3.7, the pupils cascade). Changing `pose` never remounts the svg
(the lamp's transition depends on it). Gradient ids from `useId()` sanitized to
`[a-zA-Z0-9_-]`. 64 nodes. No state, no effects. A unit test renders it and checks the node
count, that no `filter` element exists, that `pose="carry-cheer"` gives `bobbin--carry-dive` and
`bobbin--carry-cheer` and not `bobbin--dive`, and that `glance={1}` puts `bobbin__pupils--glance`
on the pupils with `pose="idle"` and not with `pose="dive"`.

### 6.10 New: `src/ui/components/dive/DiveWindow.tsx`, `dive/landmarks.tsx`, `dive/DiveProfile.tsx`; the sound toggle's place

**`dive/landmarks.tsx`**: one component per landmark of 3.8 returning its inner shapes (transcribed
from `src/ui/assets/landmarks.svg`; the lure gradient id from `useId()`), and
`PLACES: readonly { id; m; anchorY; side: 'left' | 'right' | 'center'; inset: string; w; h }[]`
exactly as the 3.8 table, plus `placesInSlice(baseM)` (pure, unit-tested for the node cap).

**`DiveWindow`** `= memo(function DiveWindow(props: DiveWindowProps))`:

```ts
interface DiveWindowProps {
  mode: 'start' | 'round'
  baseM: number                                  // depth when this window mounted (anchors the slice)
  depthM: number                                 // current depth; equals baseM until the round lands
  stops: string                                  // stopsKey(attempt.rounds)
  landing: 'none' | 'scored' | 'held'            // the round that just landed while mounted, else 'none'
  tier: Tier | null                              // the landed tier when landing === 'scored'
  glance: number                                 // hint count of the current round
  watching?: boolean                             // v3.1: the box holds text while active (4.2)
  band?: 'calm' | 'warn' | 'urgent'              // v3.1: bandFor(remainingMs) while active, else 'calm'
  carryM?: number                                // v3.1: the carried descent's metres, 0 for none (3.6)
  carryTier?: Tier | null                        // v3.1
  carryElapsed?: number                          // v3.1: ms into the carried descent at mount
}
```

Every prop is a primitive, so `memo`'s shallow compare skips every clock tick: `watching`
changes at most twice and `band` at most twice per round, and the three carry props are fixed
for the window's life (read once by `RoundScreen`). Inside:
`motion = !useReducedMotion()`; `lit = depthM >= LAMP_ON_M`; when `landing === 'scored'`:
`--dive-ms = DIVE_MS[tier]ms`, `--tilt = TILT_DEG[tier]deg`, `--spin-ms = SPIN_MS[tier]ms`,
`--spins = ceil(DIVE_MS / SPIN_MS)`, `--lamp-delay = crossingDelayMs(baseM, depthM, 1000,
DIVE_MS)ms`, `--ring-colour = var(--tier-{tier})`, pose `cheer` when `CHEERS[tier]` else
`dive`; when `landing === 'held'`: pose `shrug`; otherwise pose `idle` and `--dive-ms: 0ms`,
unless the window carries (`carryM > 0 && landing === 'none'`): then `dive--carry`, the carried
tier's variables, `--elapsed`, `--carry-y`, `--cable-from`, the carried pose (`carry-cheer` when
`CHEERS[carryTier]`, else `carry-dive`, with `dive__pose--carry-cheer` on the pose wrapper for
`carry-cheer`), and `dive--carry-lamp` when the carried move crosses 1,000 m (3.6). Motion-only
children (rings, wake, streaks, the splash from 0 m, sigh) render when `motion && landing !==
'none'`, keyed `l-ring-i`, `l-wake-i`, `l-streak-i`, `l-splash`, `l-sigh`; or, while carrying,
when `aliveAt(...)`, keyed `c-ring-i`, `c-wake-i`, `c-streak-i`, `c-splash` (v3.2: distinct keys,
so the landing after a carry mounts new nodes, 3.6 step 7); the sweat bubble (key `sweat`) when
`motion && band === 'urgent'`. The arrival tag (key `l-arrive`) renders on a scoring landing
whether or not motion is allowed. `DiveWindow`'s root element is `.dive`; the screen renders the
`.dive-wrap` around it. `dive--warn` /
`dive--urgent` follow `band`, `bobbin--watch` follows `watching`. The DOM is 3.5's; landmarks
and fillers from `placesInSlice(baseM, carryM)`; stops from `stops` (cumulative depth from
`TIER_POINTS`), the last one `dive__stop--new` on a scoring landing or a carry.
`data-zone={zoneFor(depthM).key}` (a styling hook, unused by the must CSS).

**`DiveProfile`** `{ rounds: readonly RoundState[]; finalM: number; reveal: boolean }` renders
3.9: `<div class="dive dive--profile [dive--reveal]" role="img" aria-label={describeProfile(rounds,
finalM)}>` with the sky, water, zone lines, plates, landmarks at 60 %, the cable, the stops
(each with `style={{ animationDelay }}` from `crossingDelayMs(0, finalM, d_i, 1200)`), and
Bobbin (`pose={reveal && finalM > 0 ? 'cheer' : 'idle'}`, `lit={finalM >= 1000}`, in a
`.dive__pose` wrapper) in `.profile__rig` at the track's end, and with `reveal` two arrival rings
in the same rig (3.9). Its root element is `.dive`; `SummaryScreen` renders the
`.dive-wrap.dive-wrap--profile` around it. Profile and reveal CSS:

```css
@media (max-width: 899px) { .dive-wrap--profile { flex: none; height: 280px; min-height: 0; } }   /* from 900 px the fixed-panel rule applies */
.dive--profile { --profile-bobbin: 56px; --profile-keel: calc(var(--profile-bobbin) * 0.465);
  --bobbin-drop: 0px; --ring-size: calc(var(--profile-bobbin) + 8px); }   /* v3.2: the rings centre on the profile Bobbin */
@media (min-width: 900px) { .dive--profile { --profile-bobbin: 72px; } }
.profile__rig { position: absolute; left: 0; top: 100%; width: 0; height: 0; }   /* the track's end: Bobbin and the rings */
.profile__plate { position: absolute; left: 8px; margin-top: 6px; padding: 3px 6px; border-radius: 6px;
  background: var(--surface); color: var(--text); font: 700 0.625rem/1.2 var(--mono); letter-spacing: 0.1em;
  text-transform: uppercase; white-space: nowrap; }
.profile__plate--compact { margin-top: 2px; padding: 1px 4px; border-radius: 4px; font-size: 0.5625rem; line-height: 10px;
  letter-spacing: 0.06em; }   /* 12 px tall: a band under 9.5 % of the profile (3.9) */
.dive--reveal { --dive-ms: 1200ms; --tilt: 16deg; --spin-ms: 240ms; --spins: 5; --ring-colour: var(--accent-ink); }
.divecard--reveal .divecard__title { animation: title-stamp 300ms var(--ease-pop) 1200ms both; }
@keyframes title-stamp { from { opacity: 0; transform: scale(0.9); } }
.dive--reveal .profile__cable { animation: cable-grow 1200ms var(--ease-dive) both; }
.dive--reveal .profile__track { animation: ride 1200ms var(--ease-dive) both; }
.dive--reveal .profile__stop { animation: stop-pop 300ms var(--ease-pop) both; }   /* animation-delay inline */
.dive--reveal .bobbin__lamp-cone, .dive--reveal .bobbin__lamp-halo, .dive--reveal .bobbin__glass-lit,
.dive--reveal .bobbin__mouth-lit { animation: lamp-on 600ms ease var(--lamp-at) both; }
.dive--reveal .bobbin__mouth-line { animation: lamp-off 600ms ease var(--lamp-at) both; }
@keyframes cable-grow { from { transform: scaleY(0); } to { transform: none; } }
@keyframes ride { from { transform: translateY(-100%); } to { transform: none; } }
@keyframes stop-pop { 0% { opacity: 0; transform: scale(0.4); } 60% { opacity: 1; transform: scale(1.15); } 100% { opacity: 1; transform: none; } }
@keyframes lamp-on { from { opacity: 0; } }
@keyframes lamp-off { from { opacity: 1; } }
```

(`--lamp-at` is set inline on the profile when `finalM >= 1000`; the lamp keyframes animate to
each part's resting value.)

**The layout box and the sound toggle's place.** The window is wrapped in `<div
class="dive-wrap">` **in the must build** (stage 1 item 6), so should item 18 moves no rule. The
**screens** render the wrap (`StartScreen` and `RoundScreen` around `DiveWindow`, `SummaryScreen`
around `DiveProfile`, v3.2); the components' root is the `.dive` element, so the node cap of 10
counts the `.dive` subtree and never the wrap or the toggle.
These rules are on `.dive-wrap` and nowhere else: the base `position: relative; flex: 1 1 auto;
min-height: 180px; max-height: 760px; margin-top: 16px`; the compact `margin-top: 12px;
min-height: 160px` (`max-height: 640px` and `max-width: 899px`); the summary's
`.dive-wrap--profile { flex: none; height: 280px; min-height: 0 }` below 900 px; and the 900 px
fixed-panel rule of 3.4. `.dive` is `position: absolute; inset: 0` with the frame, the radius,
`overflow: hidden`, `isolation`, `contain: paint` and the background. The profile's
`role="img"` and label stay on `.dive.dive--profile`.

The toggle (should item 18) must be visible on every screen, and the window is on every screen,
so it sits on the window's top-right corner: `<SoundToggle className="dive__sound" />` is the
wrap's second child, `position: absolute; top: 8px; right: 8px; z-index: 4`, a 44 x 44
`--surface` disc with the `--muted` speaker icon. It is a sibling of the `aria-hidden` window,
never inside it. Its focus ring is drawn **inside its own disc**:
`.dive__sound:focus-visible { outline: 3px solid var(--focus); outline-offset: -6px }`, so both
colours beside the ring are the disc's `--surface` (11.15 / 7.08:1, 2.2) at every depth. An
outside ring would sit on water and fall below 3:1 in the light scheme.

**Tab order follows the DOM and the visual order**: start: Play (or the saved card's buttons),
the rules summary, then the toggle; round: input, Submit, Skip (or Next), then the toggle;
summary: the toggle (on the profile's corner, which comes before the ticket in the DOM and on
the page), then Share when present, Copy results, Play again, the textarea when shown. On
desktop the summary's toggle is on the fixed panel at the top right, so reaching it first
matches what the eye sees.

### 6.11 New: `src/ui/components/ShareTicket.tsx` (must)

`ShareTicket` `{ text: string; children: ReactNode }`: `<div class="ticket"><div
class="ticket__slip" aria-hidden="true"><p class="ticket__title">{l1}</p><p
class="ticket__points">{l2}</p><p class="ticket__glyphs">{l3}</p></div><div
class="ticket__actions">{children}</div></div>` with `[l1, l2, l3] = text.split('\n')`, the
engine's lines verbatim. CSS: `.ticket__slip { margin-top: 16px; padding: 12px 16px; border-radius:
12px; background: var(--paper); color: var(--paper-ink); border-left: 3px solid
var(--paper-rule) }`; title mono caps 0.75rem `--paper-muted`; points 1.25rem 800; glyphs
`font-family: var(--emoji); font-size: 1.375rem; letter-spacing: 0.12em; line-height: 1.2`.
`.ticket__actions { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 12px }`. The
children are the existing `ShareButton` (unchanged: fallback textarea `share-text`, the
`share-status` live region), the should-list native Share button before it, and Play again.

### 6.12 Changed screens and shell

- `src/ui/App.tsx`: unchanged in structure (no `Sky`). The error boundary's **Start over**
  calls `clearAttempt()` (only `offbeat.attempt.v1`; the sound and best preferences survive)
  and reloads, as today.
- `src/ui/screens/StartScreen.tsx`: header with the title and tagline (the emblem goes); main
  with the notice, the one-liner, Play or the saved card (gains `saved__score` "80 pts · 800
  m"), (should) the best line, the closed `<details class="rules">`; then `<div
  className="dive-wrap"><DiveWindow mode="start" baseM={d} depthM={d} stops={...} landing="none"
  tier={null} glance={0} /></div>` with
  `d` the saved depth when the saved card is shown, else 0. Confirmation logic and refs
  untouched.
- `src/ui/screens/RoundScreen.tsx`: `<header class="hud">` (4.2) with the counter, `.hud__log`
  (`ScoreLine` + `DiveLog`), `DepthReadout`; `<main class="round">` with the prompt, the
  `.stage` of 4.3 (form only while active, result region always, Next only when finalized), the
  notice, and the window's `<div className="dive-wrap">` last:

```tsx
const total = totalPoints(attempt)
const depthM = depthFor(total)
const [mountedLive] = useState(() => round.status !== 'finalized')   // a reload onto a result is not a landing
const landing = finalized && mountedLive ? (round.points > 0 ? 'scored' : 'held') : 'none'
const baseM = landing === 'scored' ? depthM - round.points * METRES_PER_POINT : depthM
const [glance, setGlance] = useState(0)    // +1 in the retry effect when retry !== null, and when the empty-box hint is set
const reduced = useReducedMotion()
const [carry] = useState(() => mountedLive                            // v3.1, read once (3.6)
  ? carryFor(readLanding(), { attemptId: attempt.id, roundIndex: round.index, now: performance.now(), motion: !reduced })
  : null)
useLayoutEffect(() => {                                               // v3.1: record this landing for the next round
  if (landing === 'scored' && round.tier !== null) recordLanding({ attemptId: attempt.id,   // v3.2: narrows Tier | null
    roundIndex: round.index, fromM: baseM, toM: depthM, tier: round.tier, at: performance.now() })
  else if (landing === 'held') recordLanding(null)
}, [landing])
const active = round.status === 'active'
<div className="dive-wrap">
  <DiveWindow mode="round" baseM={baseM} depthM={depthM} stops={stopsKey(attempt.rounds)}
    landing={landing} tier={landing === 'scored' ? round.tier : null} glance={glance}
    watching={active && !blank} band={active ? bandFor(remainingMs) : 'calm'}
    carryM={carry ? carry.toM - carry.fromM : 0} carryTier={carry ? carry.tier : null}
    carryElapsed={carry ? Math.round(carry.elapsedMs) : 0} />
  {/* should item 18: <SoundToggle className="dive__sound" /> */}
</div>
```

  `blank` is the existing expression that disables Submit (`stripFormatChars(text).trim() ===
  ''`). `NEXT_GUARD_MS`, both focus effects, the busy / nudge logic and the hint region's
  `id="answer-hint"` are untouched; no effect adds a `visibilitychange` listener or an interval.
  The carry is also passed to `DepthReadout` (6.4).
- `src/ui/screens/SummaryScreen.tsx`: `const reducedMotion = useReducedMotion()`; `const
  [played] = useState(() => readRevealed() === attempt.id)` and a mount effect that writes
  `attempt.id` to `sessionStorage["offbeat.revealed.v1"]` (both in try/catch); the h1 (unchanged),
  the dive card of 4.4 (hero `CountUp` with `testId="depth"`, `durationMs = played ||
  reducedMotion ? 0 : 1200`), `<div className="dive-wrap dive-wrap--profile"><DiveProfile rounds
  finalM reveal={!played && !reducedMotion} /></div>`, the notice first in `main` as today,
  `<ShareTicket text={buildShareText(attempt)}>` around the buttons, the recap with the depth
  line per row.
- `src/ui/styles.css`: replace the token block (2.1, both schemes); add the sections of
  `dive.css` (`app` desktop rules, `hud`, `marks`, `stage`, `form, timer, fuse`, `result`,
  `badge`, `dive window`, `bobbin`, keyframes, `narrow phones`, `short viewports`) and the
  summary, ticket, rules and profile rules of 4.1, 4.4, 6.10 and 6.11; rebuild `.result*`,
  `.timer*`, `.btn--primary`; remove the `constellation`, `star` and `legend` rules; keep
  `.no-ring`, `.hint`, `.hint-region`, `.visually-hidden` and the `@media
  (prefers-reduced-motion: reduce)` block **last and unchanged**. The section "v3.1: carry across
  Next, travel, attention, arrival" of `dive.css` goes before that block. The existing `max-height:
  640px` block is kept except for the lines this brief replaces (`.topbar`, `.timer`,
  `.hint-region`, `.legend`).
- `index.html`: the two `theme-color` metas become `#0b1424` (dark) and `#f3f0e8` (light, the
  `media="(prefers-color-scheme: light)"` one); nothing else (no preload, no font, no network).

### 6.13 How the window stays cheap

- **Never re-renders on a tick.** `RoundScreen` re-renders every 250 ms (the timer). Every
  `DiveWindow` prop is a primitive that changes only when the round lands, a hint appears, the
  box turns empty or non-empty, or the band changes (at most twice a round); the carry props
  never change. The rounds array is never passed (the adapter's `advance` reuses it, so a
  reference would be stale anyway). `DiveLog` is memoised on its `slots` string. **The test**
  (decided, v3.1; v3's "test-only `onRender` prop or `React.Profiler`" could not work through
  `App`): `tests/ui/components.test.tsx` uses `vi.mock('../../src/ui/components/dive/DiveWindow',
  ...)` to wrap the real component as `memo((p) => { renders++; return <Real {...p} /> })`,
  renders `App` into an active round, records `renders`, advances fake timers by 1 s inside the
  calm band without typing, and asserts that `renders` is unchanged. That pins exactly what
  matters: the props `RoundScreen` passes stay equal across ticks.
- **CSS does all the motion.** No rAF, no canvas, no `transitionend` / `animationend`, no
  measurement, no listener, no timer in the scene. The only JavaScript per frame during a landing
  is the three `useCountUp` loops of v2.2's kind (card numeral, HUD score, HUD depth), for at most
  1.8 s; a carried window runs one (the HUD depth) for the rest of the carried descent. The
  carry costs one `performance.now()` per landing and one per mount.
- **Layers.** The column (1,400 px tall, the window's width; up to 1,900 px on a carried window)
  is promoted only while its transform transitions or its carry animation runs (no
  `will-change`): about 18 MB at 3x on a 390 px phone (about 25 MB for a carried 1,900 px
  column), 7 MB at 2x on desktop, for at most 1.8 s; the cable, the rings, the wake and the
  streaks (2 px by the window's height each) are small layers during the landing. The clock
  shade (a column child as tall as the slice) may be promoted for its 300 ms fade-in, about 18 MB
  at 3x, at most twice a round and only while typing. It clears with no transition on the
  landing commit, so it never animates at the same time as the column. `.dive__bobbin` (72 or
  96 px) and `.dive__bubbles` carry the two idle loops. There is
  no full-viewport layer at all (v2.2 kept two, about 24 MB, at all times). `contain: paint` on
  the window keeps its repaints inside it.
- **Bounded DOM.** At most 220 nodes per window (3.8; measured worst 217, landed or carried) and
  per profile (3.9; about 192), from module constants; nothing is appended at runtime except the motion-only rings
  (5 at most), wake bubbles (8), streaks (10 and their wrapper), the splash (4), the sigh or the
  sweat bubble (1) and the arrival tag (1), which unmount with the round.
- **Infinite loops while typing:** `bob` and `bubbles` in the window, plus `halo-pulse` in the
  last five seconds: three at most.
- **Hidden tabs:** browsers pause CSS animations in hidden documents.

### 6.14 What the screens need from `useAttempt`

Nothing new. `attempt.id`, `attempt.rounds`, `attempt.status`, `round.index / status / outcome /
tier / points / displayName / submittedText`, `remainingMs`, `retry`, `view` and `actions.*`
cover every pixel; `totalPoints(attempt)` and `buildShareText(attempt)` come from the engine.
The hook is not modified.

### 6.15 New (should): `src/ui/audio.ts`, `src/ui/components/SoundToggle.tsx`, `src/ui/bestScore.ts`

- `audio.ts`: module state `{ ctx, enabled }`, `isEnabled()`, `setEnabled(bool)` (writes
  localStorage in try/catch), `subscribe(fn)` for `useSyncExternalStore`, `unlock()`,
  `play(cue)`; the cue table of 5.5. `play` calls live in `RoundScreen` effects keyed on
  `landing` (`ping-n` at `DIVE_MS - 150`, `zero`, `lamp` at the lamp delay) through one
  `setTimeout` each, cleared on unmount; in the submit handler (`submit`); in the retry effect
  (`hint`); in `Timer` (`tick`); in `SummaryScreen` (`reveal`, first visit); in `ShareButton`
  (`copied`). It adds no listener and no interval.
- `SoundToggle`: `<button type="button" class="btn btn--icon dive__sound" aria-pressed={on}
  aria-label="Sound">` with the two inline icons, 44 x 44, on the window's corner (6.10).
- `bestScore.ts`: `readBest(): { total: number; tiers: (Tier | null)[] } | null` and
  `writeBest(best)` over `localStorage["offbeat.best.v1"]`, try/catch; the UI shows `total * 10`
  m and its zone. `SummaryScreen` writes on the first visit when the total beats the stored one.

### 6.16 Standing implementation rules

1. **Resting-invisible effects.** Every ring, wake bubble, streak, splash, sigh, sweat bubble,
   stop pop, arrival tag, title stamp, cheer, glance, startle, twin and glow has its finished or
   invisible state as its base style; keyframes play from a start
   state with `animation-fill-mode: both` (the carried pose and the glance use `backwards`, so
   they stop applying when they end, 3.6, 3.7), and a delayed effect's first keyframe is invisible or
   identical to the rest. Nothing is gated on `animationend` or `transitionend`. A state that must
   replay on a later commit of the same element gets a new animation name or a new node, never
   just new timing values (v3.2, 3.6 step 4).
2. **No new live regions, no new `role="status"`, no new `role="img"`.** The timer's region
   stays the first `[aria-live="polite"].visually-hidden`; `getByRole('status')` finds exactly
   one element while a notice shows; the round screen's one image is the dive log and the
   summary's is the profile (the constellation's role moves to them); the start screen has none.
3. **Final text first.** `result-points`, `score`, `depth`, `total` and `rank` hold their final
   strings from the first frame; counting values live only in `aria-hidden` siblings.
4. **Transform and opacity only**, plus exactly the three approved paint transitions (arc
   `stroke-dashoffset` 250 ms linear, Submit `background-color` 160 ms, ring `stroke` 200 ms).
   No `filter`, no `box-shadow`, `width`, `height`, `top`, `left`, `background` or colour
   keyframe or transition anywhere, new or carried over. Bobbin has no SVG filter. A static
   `box-shadow` that switches between states with no transition (the primary pill's edge,
   2.4) is not motion and is allowed. v3.1's watch pupils (transform, 200 ms) and clock shade
   (opacity, 300 ms) are transform and opacity transitions.
5. **Bounded scene and overflow.** At most 220 nodes per window, at most three infinite loops
   while the player types, no canvas, no rAF in the scene, no listeners. `overflow: visible` on
   Bobbin's svg, the landmark svgs and `.timer__ring`; `overflow: hidden` and `contain: paint` on
   the window; `overflow-x: clip` on `.app`.
6. **No step between Next and the question.** `RoundScreen` is keyed per round; the prompt is
   static at t = 0; the input is focused on the first commit; the adapter starts the clock on
   display exactly as today; the window mounts at the new depth with no transition, and a
   carried descent (3.6) finishes inside the `aria-hidden` window without touching any of this.
7. **Measure nothing.** No `getBoundingClientRect`, no `ResizeObserver`, nothing read from layout
   in must or should: the window's geometry is CSS (fixed px scale, a CSS anchor, percentage
   positions in the profile, the lane clamp, the keel offset). The carry's `performance.now()`
   reads the clock, not layout.
8. **One interval, one visibility listener, both the adapter's.** Nothing else in `src/ui`
   registers a `visibilitychange` listener or calls `setInterval`
   (tests/ui/adversarial-adapter.test.tsx counts both per active round).
9. **The form is a real form, mounted only while active.** `display: contents` changes its
   layout, never its DOM role; `.result-actions` exists only when finalized; the exports of the
   section 6 preamble keep their names and files.
10. **Landing only when live.** Counts, the descent, rings, wake, streaks, splash, the arrival
    tag, cheer, shrug and sounds play only when the round finalized while its `RoundScreen` was
    mounted (`mountedLive`), or continue through the carry in the very next round; a reload onto
    a result shows the final state at once and never carries.
11. **Memo on primitives.** The window and the dive log receive only primitives (strings,
    numbers); no array or object prop, no inline callback.

---

## 7. Persistence and the clock (browser adapter)

Unchanged from v2.2; restated because the dive leans on it.

- One localStorage key for the game: `offbeat.attempt.v1`. Save after every state change. On
  mount: read, `parseAttempt`, check every round's question id against the current bank, then
  `reconcile` with `Date.now()`; anything that fails to parse is discarded silently and the
  start screen is shown. An active or finalized current round reopens on the round screen (a
  finalized one shows its result at the final depth with no landing choreography, rule 10); a
  pending one shows the "Game in progress" card (the start window at the saved depth); a
  completed attempt opens on the summary.
- Three UI-only keys, all read and written inside try/catch, never touching the attempt and
  never required for play: `localStorage["offbeat.sound.v1"]` (`"on"` / `"off"`, should),
  `localStorage["offbeat.best.v1"]` (`{ total, tiers }`, should; shown as a depth) and
  `sessionStorage["offbeat.revealed.v1"]` (the id of the attempt whose summary reveal has played
  in this tab). The e2e `openFresh` helper calls `localStorage.clear()` only; `sessionStorage`
  survives its reload, which is harmless because the guard is keyed on `attempt.id`.
- The depth is never stored: it is `totalPoints(attempt) * 10` on every render, so a saved game,
  a reload and a resumed game always show the depth the engine's points imply. The carry's
  landing record (3.6) lives only in `landing.ts`'s module memory: it is never written to
  storage, it dies with the page, and a reload or Resume therefore never carries.
- A clock tick every 250 ms (`setInterval`, the adapter's only interval) reads `Date.now()` and
  derives remaining time with the engine's `remainingMs`; when the submission window closes it
  calls `expireRound`. On `visibilitychange` to visible, tick immediately (the adapter's only
  listener). The fuse, the arc, the bands and the announcements derive from that `remainingMs`;
  the dive window never reads the clock.
- Call the engine's `startRound` the first time a pending round is displayed, never on later
  renders of an active round. The window, Bobbin and every entrance run on elements that are
  already interactive and never delay this call, the input focus or typing.
- Attempt ids from `crypto.randomUUID()` (fallback a random string); shuffling with
  `Math.random` passed in as the engine's `rng`. The scene uses no randomness at all: landmark
  places, wake offsets and snow are constants.
- Content-version notice and missing-question discard exactly as today; on the round screen the
  notice is rendered after the stage and before the window, so it never pushes the prompt,
  timer, input or Submit.
- The error boundary shows *Something went wrong* with **Start over** (`clearAttempt()` then
  reload).

---

## 8. Accessibility checklist

- Landmarks (`main`, `header`), a single `h1` per screen, labelled controls, real `<button>`
  elements and a native `<details>` / `<summary>`, `lang="en"`, a page title that updates
  ("Round 3 of 7 - Offbeat", "Results - Offbeat").
- WCAG AA in **both schemes for every pair in 2.2** (4.5:1 text, 3:1 components and meaningful
  graphics). Nothing informative sits on water: window text sits on `--surface` plates and stops
  on `--surface` plates, so their ratios hold at every depth the water can show; the stage, HUD,
  card and summary sit on the fixed page. `contrast.cjs` is the reference.
- Colour is never the only carrier: tier = tank level or star + name + verdict word + numeral
  size (+ travel, rings and cheer with motion on); the current round = a gold box **and** a
  caret; a zero round = a held bar + "no points" in the log label + *Holding at ...*; urgency =
  colour + stroke width + the fuse's length + the announcements; the zone = a word (HUD, card,
  plates, summary).
- Visible focus on everything interactive: 3 px `--focus` outline, offset 3 px, including the
  `<summary>`; `--focus-primary` on the primary pill. The sound toggle, which sits on water, draws
  the same 3 px `--focus` ring **inside** its disc (`outline-offset: -6px`), between two bands of
  its own `--surface` (11.15 / 7.08:1 at every depth; 2.2 and `contrast.cjs` carry the pair). The prompt and "Game
  complete" keep `.no-ring` (focused programmatically, not interactive). Nothing is focusable
  while at opacity 0; the window contains nothing focusable.
- 44 x 44 CSS px minimum for every button, including the toggle and the `<summary>`; the input
  stays 48 px.
- Keyboard: Enter submits (the `<form>` is still a form); Tab order follows the DOM and the
  visual order (start: Play, the summary of the rules, then the toggle; round: input, Submit,
  Skip (or Next), then the toggle; summary: the toggle on the profile, then Share when present,
  Copy results, Play again, the textarea when shown; 6.10); Next receives focus when a result
  appears; the input when a round starts; the heading on the summary.
- Screen reader narrative (3.10): input described by the prompt; hint region polite; the result
  region polite + atomic reads the card including the dive line; the timer announces at 10 and 5
  only; the summary heading is described by the total; the dive log (round) and the profile
  (summary) are the only images and list every round. The HUD readouts, the zone word, the twins,
  the window, Bobbin, the landmarks, the stops, the ticket slip and the icons are `aria-hidden` or
  plain text. The toggle has a constant label and `aria-pressed`.
- `role="timer"`, the three existing `aria-live` regions and the heading-focus behaviour stay;
  no new live regions, no new `role="status"`, no new `role="img"` beyond the two that replace
  the constellation.
- `prefers-reduced-motion: reduce`: the global rule removes every animation and transition;
  `useReducedMotion` keeps count-up twins and motion-only children from mounting and turns the
  carry off; the game is complete and fully playable with no motion (Bobbin simply appears at
  his new depth, lamp lit when deep; the arrival tag present; final numbers; a stepping fuse and
  arc; the clock shade and the watch pupils applied at once; static glows; the profile, the
  title badge and the goal line drawn finished).
  `document.getAnimations()` is empty on the round screen and after a result (e2e/motion.spec.ts).
- Sound (should) is off by default, never plays before a gesture, never gates a visual, and has
  a one-tap toggle on every screen.
- Mobile: `100dvh`, no fixed-bottom bars (the desktop window is a fixed side panel at 900 px and
  wider, never a bar and never over content), `overflow-x: clip` on `.app`, no horizontal
  scroll at 320 px (measured 0 at every viewport), prompt + timer + input + Submit + Skip inside
  the top 55 % at 390 x 844 and on the Pixel 7, all visible with the keyboard open at 390 x 464;
  the window never sits behind or between the prompt, input, hint and Submit
  (`elementFromPoint` checks, 4.2).

---

## 9. Test hooks

`data-testid` attributes so end-to-end tests do not depend on copy. Existing, all kept on an
element with the same role: `start`, `resume`, `start-over`, `start-over-confirm`,
`start-over-cancel`, `round-counter`, `prompt`, `timer`, `answer-input`, `submit`, `skip`,
`hint`, `result`, `result-outcome`, `result-points`, `next`, `total`, `recap`, `recap-row`,
`recap-points`, `copy-results`, `share-text`, `play-again`, `notice`.

New (must):

- `score`: the round HUD's running total, the inner final-text element of `ScoreLine`'s
  `CountUp`; text exactly the digits of `totalPoints(attempt)` ("140"), read with `Number`.
- `depth`: on the round screen the inner final-text element of `DepthReadout`; on the summary
  the hero's inner final-text element. Text exactly `formatMetres(totalPoints * 10)` ("1,400",
  "0"); read with `Number(text.replace(/,/g, ''))`. The unit, the hidden label, the zone word and
  the twin are siblings.
- `rank`: the summary's zone sentence, text exactly `You reached {zone name}`, one of *You reached
  The Shallows*, *... The Gloaming*, *... Lantern Dark*, *... The Quiet*, *... The Trench*.

New (should): `share-native` (the native Share button, only where `navigator.share` exists),
`best` (the best line or the stamp).

Invariants the hooks rely on: `round-counter` text is exactly "Round n of 7" (on the round
screen and the saved card); `score` and `depth` hold only their numbers from the first frame,
with no unit, note or twin inside; `result-points` text is exactly `pointsLabel(points)`;
`total` text is "N pts" and carries `id="total"`; `recap-row` count is seven and each row's
first "N pts" is its points (the depth line follows `recap-points`); the timer text matches
`/\d+ s/`; `timer--warn` appears at 10 s and `timer--urgent` at 5 s; the classes `hint`,
`no-ring`, `visually-hidden` and the ids `prompt`, `answer-hint`, `share-status`, `total` stay;
the input's `closest('form')` is the answer form; the round screen has exactly one
`role="img"`, whose label contains "n of 7 rounds played" and "Round i: Tier".

---

## 10. Tests that may change

Up to v3.2 no existing assertion changes, only additions and one cosmetic edit (v3.3 is listed at
the end of this section):

| File | Change | Reason |
|---|---|---|
| `e2e/game.spec.ts` | Add a **new test** in the 'complete game (plan #1)' describe block (v3.2; the existing complete-game test is untouched, because its `playGame` presses Next internally): "the HUD score and depth follow the engine after every result, and the summary shows the depth and the zone". `openFresh`, `startNewGame`, then its own loop over the seven `MIXED_GAME` strategies: `playRound(page, strategy, i)` (which verifies the result and leaves it on screen), read `score` and `depth` with `readText`, assert `Number(score)` equals the running sum of `record.displayedPoints` and `Number(depth.replace(/,/g, ''))` equals `Number(score) * 10`, then `clickNext`. On the summary: the last `score` read (round 7's result) equals `parsePoints` of `total`; the summary `depth` equals that total times 10; `rank` matches `/^You reached (The Shallows\|The Gloaming\|Lantern Dark\|The Quiet\|The Trench)$/`. It uses only existing helpers; `e2e/helpers.ts` does not change. | The score, the depth and the rank are new on-screen state; the test pins them to the engine so the UI never drifts into its own arithmetic. |
| `e2e/mobile.spec.ts` (phone project) | Add: while a round is in play, `document.elementFromPoint` at the centre of `answer-input` is the input and at the centre of `submit` is Submit; in a second game answer every round with the longest display name of its category and assert Next's `getBoundingClientRect().top` equals Submit's top recorded before submitting. | Guards the two geometry defects v2.1's critic measured, and proves the dive window never sits under the controls. |
| `e2e/motion.spec.ts` | No change: it must keep passing with the window mounted (the bob and bubble loops are CSS animations the RM rule removes). | Constraint 4. |
| `tests/ui/components.test.tsx` | Add: `Timer` has `timer--warn` at 10 s and 6 s and not at 11 s or 5 s; `bandFor` agrees; the timer svg has a `.timer__face`; `CountUp` renders the final text in the test-id element with no twin in jsdom; `useReducedMotion` returns true without `matchMedia`; `Bobbin` renders 64 nodes and no `<filter>`, has `bobbin--watch` when `watch`, gives `pose="carry-cheer"` the classes `bobbin--carry-dive` and `bobbin--carry-cheer` and not `bobbin--dive`, and puts `bobbin__pupils--glance` on the pupils for `glance={1}` with `pose="idle"` and not with `pose="dive"`; `DiveLog`'s label contains "1 of 7 rounds played" and "Round 1: Familiar". **Node cap** (so that the motion-only children are counted, since in jsdom `useReducedMotion()` is true and they would never mount): stub `window.matchMedia` to return `matches: false` before rendering (`useReducedMotion` reads it lazily, 6.2); render `DiveWindow` at 0, 300, 900, 1,000 (with `carryM` 1,000), 4,000 and 7,000 m with seven stops, `landing="scored"`, `tier="exceptional"`; once with `landing="held"` and `band="urgent"`; and (v3.2) once **carried and not landed**: `baseM` = `depthM` = 1,000, `carryM` 1,000 (from 0 m), `carryTier="exceptional"`, `carryElapsed` 100, `landing="none"`, six stops (the most a window that has not landed can have). Render `DiveProfile` at `finalM` 0, 3,150 and 7,000 with seven stops and `reveal`. Each time assert that the `.dive` subtree, `container.querySelector('.dive')` and its descendants (`querySelectorAll('*').length + 1`), is at most 220 (measured worst 217, 3.8); restore the stub. **The landing after a carry replaces its motion nodes** (v3.2): with the stub, render that carried window, keep its `.dive__ring` nodes and its `svg.bobbin`, re-render it with `landing="scored"`, `tier="familiar"`, `depthM` 1,100; assert that none of the new `.dive__ring` nodes is one of the old ones, that there is exactly `SONAR_RINGS.familiar` (1) of them, and that `svg.bobbin` is the same node and has `bobbin--dive` and not `bobbin--carry-dive`. **No re-render on a tick**: the `vi.mock` render counter of 6.13 through `App`, 1 s of fake timers in the calm band. | New components; documents the jsdom rule that keeps the other 452 tests free of stray frames; v3's cap test never mounted the motion children it was meant to bound, and v3.1's never rendered a carried window before it lands; the replacement test pins D6 (rings = tier index) after a carry. |
| `tests/ui/depth.test.ts` (new) | The `depth.ts` tests of 6.1, including `nextGoal`. | Pure display arithmetic, pinned. |
| `tests/ui/landing.test.ts` (new) | The `landing.ts` tests of 6.1b: `carryFor` across attempts, round indexes, expiry, reduced motion and `null`; `aliveAt`. | The carry must never leak into another game, a reload or a reduced-motion session. |
| `e2e/dive.spec.ts` (new, both projects, real clock, motion allowed) | Play to a round n (at most 6) whose category has an Exceptional answer (`pickAnswerPreferring(q, 'exceptional')`), submit it, wait 400 ms (past the 300 ms guard), press Next. In round n+1 assert that the input is focused and typeable at once and that `.dive__column` has an animation named `dive-carry` (`getAnimations().some(a => a.animationName === 'dive-carry')`: presence only, no `playState` check, because under parallel load the carried remainder may already have finished, and its `both` fill keeps it listed until the landing; the 400 ms wait is the only delay). Then (v3.2) submit a recognized answer in round n+1 (`playRound(page, { kind: 'answer' }, n)`) and assert on its result: `svg.bobbin` has an animation named `swing` and none named `swing-c`; the number of animations named `sonar` in `.dive` (`getAnimations({ subtree: true })`; finished rings stay listed through their `both` fill) equals that answer's tier index (its position in the engine's `TIERS` plus 1, from the record's tier); `depth` holds the final value. In a second page with `reducedMotion: 'reduce'` repeat the first part and assert that `document.getAnimations()` is empty. | Pins the carry, the landing that follows it (D1's sinking and cheer, D6's rings = tier index) and the reduced-motion opt-out. It uses the real clock because the carry reads `performance.now()`, which Playwright's frozen clock would stop. |
| `e2e/game.spec.ts` line 92, `e2e/helpers.ts` line 253 | Edit the message / comment text "Start practice game" to "Play". | Copy change on the start button; the assertions use the test id and are unchanged. |
| `e2e/screenshots/` | Regenerated by the smoke test. | Informational baselines. |

The two edits in the "Start practice game" row are the **only edits to existing test text** up to
v3.2; everything else is an addition. Deliberate behaviour changes a test could notice, none asserted
anywhere today: the start button reads **Play**; the rules sit inside a closed `<details>`; the
start emblem is gone; the result card gains a verdict and a dive line after the badge; the timer
gains a warn band and a dial face; the HUD gains a score, a depth and a zone word, and its image
is the dive log; the summary leads with the depth, a `rank` sentence, a title badge and a goal
line, its image is the profile, and its reveal skips on reload; the recap rows gain a depth line.
v3.1 adds:

- The primary pill's edge is a `box-shadow` (no pseudo-element).
- Pressing Next mid-descent leaves finite animations running in the next round's `aria-hidden`
  window for up to 1.8 s (the carry; never under reduced motion).
- The window gains `dive--warn` / `dive--urgent` classes while the clock runs low.
- On the summary the sound toggle (should) comes before the ticket buttons in tab order.

v3.2 adds no edit to existing test text and no helper change; the new `game.spec.ts` test, the
`dive.spec.ts` landing assertions and the unit tests above are additions. Behaviour a test could
notice, none asserted today: a carried descent's pose runs under the `-c` animation names
(`swing-c` and the rest); the shrug lasts 800 ms; the camera line sits at 30 % of the window on
phones too; a short desktop viewport keeps the 56 px HUD and the 118 px stage row.

v3.3 does change existing assertions, all because the zones and the sponge moved: in
`tests/ui/depth.test.ts` the `zoneFor` boundaries (3,999 / 4,000 / 5,999 / 6,000 m became 2,499 /
2,500 / 4,999 / 5,000 m) and `nextGoal(3150)` and `nextGoal(5000)`; in `tests/ui/components.test.tsx`
the landmarks in the slice at 6,000 m, the profile's plates at 2,350 and 3,150 m, and the summary's
goal line, now compared exactly. It adds unit tests for `goalHint` (checked against every multiset of
seven outcomes), the signature landmarks inside their zones, the water tokens on the boundaries, the
scoring bars, the paint order of the profile's lines, two of the densest windows and the class-game
screens (`tests/ui/lesson-screens.test.tsx`), and e2e tests for the bars' proportions, the ladder
with text at 200 %, the two-line goal on short phones, and Next and the dive window at 568x320 and
360x400 with every category's longest answer, and with a corrected long film title. To make them
fit, `.round .dive-wrap` may shrink to 108 px in portrait below 460 px tall, and the gaps around the
prompt and the card close up at 568x320 and around a corrected answer.

`tabUntilFocused` and the focus assertions target the start button, Next and the input, which
are unaffected. The native
Share button may render in Playwright where Chromium exposes `navigator.share`; nothing in e2e
targets it, and `copy-results`, `share-text`, `share-status` and `play-again` keep their ids,
order and behaviour.

---

## 11. Build plan

The build is done by a team of agents in four stages; **hours are a scope guide, not a
promise**, and no item moves between must and should on account of them. The must (D10) is the
whole dive: Bobbin and his states, the dive window with the descent per tier, zones and
landmarks, the HUD depth and dive log, the dive line, the timer dial, the summary dive card and
profile with the cable-grow reveal, and the start screen, with the test pass inside it. v3.1
adds five game-feel items to it, because each is part of the dive rather than a garnish: the
carry across Next, the light water that goes dark, the travel effects and fillers, Bobbin's
attention while typing, and the celebrating finish with its mock. The must is about 28 h
(v3: 22 h; v3.2 adds half an hour for the carried pose and its tests). Each stage ends with
`npm run check` green.

**Must, stage 1: foundation and scene (about 9.75 h)**

1. Tokens for both schemes (2.1, with the v3.1 light water stops, `--zone-line-deep`, the cable pair, `--snow-deep`, `--shade`) in `styles.css`; the `theme-color` metas; sans / mono / emoji stacks on the readouts; the pressable pill with its **box-shadow edge** (2.4; check one rendered face pixel per scheme as `v31/pill-pixel.cjs` does); hairline surfaces with the one shadow token; `.app { position: relative; overflow-x: clip }`; the 900 px layout rules with the fixed 568 px column and the `clamp(268px, 100% - 632px, 320px)` panel (3.4); the compact block scoped to `max-width: 899px` (4.3). 1.25 h
2. `src/ui/depth.ts` (with `RUSH`, `RUSH_X`, `RUSH_LEN`, `SPLASH_DX`, `nextGoal`) and `tests/ui/depth.test.ts` (6.1). 1.0 h
3. `useReducedMotion`, `useCountUp` (with the optional `skipMs`), `CountUp` with the `as`-aware wrapper and `id` / `testId` forwarding; unit tests. 0.75 h
4. `TierMark`; `TierBadge` swatch, `row` and `metres`; `DiveLog` with `describeDive` (memo on `slots`); delete `Constellation.tsx`. 1.0 h
5. `Bobbin.tsx` transcribed from `src/ui/assets/bobbin.svg` with the state classes and every keyframe of 3.7, including `watch` and `startle`, the carried poses (`carry-dive`, `carry-cheer`) with the `-c` keyframes and `backwards` fill, the pupils cascade (`--pupil-rest`, the glance class only in the idle and carried poses) and the 800 ms shrug; unit tests (64 nodes, no `filter`, the carried classes, the glance class rule). 1.75 h
6. `dive/landmarks.tsx` from `src/ui/assets/landmarks.svg`, **plus the six fillers drawn into that file** (3.8), with `PLACES` (lane-clamped insets, the floor and flag at `y(7000) + --bobbin-keel`) and `placesInSlice(baseM, carryM)`; `DiveWindow` (3.5), root `.dive`, **inside the `.dive-wrap` its screen renders**: the anchor `clamp(100px, 30%, 240px)` at every width, frame and rivets, camera, slice and its gradient, the clock shade, both snow layers, surface, moon or sun, ship, zone lines (`--deep` from 1,000 m) and plates, landmarks and fillers, the two-tone cable, stops, rig with the idle loops, landing classes and motion-only children with their `l-` keys, memo; the node-cap test with the `matchMedia` stub (the `.dive` subtree, including the carried window that has not landed) and the `vi.mock` no-re-render test (10); `render-landmarks.cjs` on the fillers; compare with `mock-start-*.png` and `mock-play-*.png`. 4.0 h

**Must, stage 2: round screen (about 9.25 h)**

7. HUD (4.2): counter, `ScoreLine`, `DepthReadout` with the zone word from the eased value, `DiveLog`; pinned 56 / 48 px; the 320 px width check (264 of 288 px). 1.0 h
8. `Timer`: dial face, `bandFor`, warn / urgent with stroke 4 / 5 / 6, halo, mono digits; the fuse and the banded input border in `RoundScreen`. 1.0 h
9. `.stage` grid (4.3) and `ResultCard`: phone four rows, desktop four columns with the dive line in the eyebrow row and the verdict under the numeral, `diveLine` copy with the hidden comma, numeral ladder with the half-size unit, glows, zero and quoted variants, narrow, compact and override rows in the measured order; geometry verified in Playwright at 320, 360, 390, 412, 900, 916, 931, 951 and 1280 px and the compact viewports with the longest names and dive lines (reproduce `measure-cards.cjs`: every card inside its row except the two accepted exceptions; Next's box equals Submit's). 2.25 h
10. Landing wiring in `RoundScreen` (`mountedLive`, `landing`, `baseM`, `glance`) into `DiveWindow`, with the v3.1 landing effects: the surface splash from 0 m, the speed streaks by tier, the arrival tag, the newest stop's pop (3.5, 3.6); check frozen-time screenshots against `mock-result-390x844-dark.png` (Uncommon at 1,400 ms) and `mock-result-exceptional-mid-390x844-dark.png` (Exceptional at 520 ms) and run the reduced-motion e2e. 2.0 h
10a. **The carry** (3.6): `src/ui/landing.ts` with `recordLanding`, `readLanding`, `carryFor`, `aliveAt` and `tests/ui/landing.test.ts`; the layout effect and the `useState` read in `RoundScreen`; the carried slice, classes, variables and children in `DiveWindow` (the carried pose, the `c-` keys, the swap to the landing pose on the landing commit without remounting the svg, 3.6 steps 4 and 7); the carried count in `DepthReadout`; the unit test that a landing after a carry replaces its ring nodes; `e2e/dive.spec.ts` with the landing-after-carry assertions; re-run `v32/carry-cascade.cjs` against the shipped CSS if it diverges from `dive.css`. 1.5 h
10b. **Bobbin's attention** (4.2): `watching` and `band` into `DiveWindow`; `.bobbin--watch`, `dive--warn` / `dive--urgent`, the shade's fade-in only, the startle and the sweat bubble; check that the render-count test still passes and that at most three infinite animations run while typing. 1.0 h
11. Window placement: the `.dive-wrap` inside `main` after the notice, flex fill below 900 px, the fixed panel from 900 px; `elementFromPoint` over the input and Submit; the keyboard-open check at 390 x 464 (Submit's bottom 222, camera line 100 px, Bobbin whole); the short-desktop check at 1280 x 600 (HUD 56, stage row 112). 0.5 h

**Must, stage 3: summary and start (about 6.0 h)**

12a. **The summary mock first** (4.4): extend the brief folder's mock builder to the summary at 390 x 844, 360 x 740 and 1280 x 800, both schemes, frozen at 0, 600, 1,200 and 1,600 ms of the reveal and finished; confirm that Copy results and Play again end above the fold and that the profile's plates (full and compact, 3.9) do not collide at 280 px for spans 1,500, 3,000, 6,500 and 7,600 m (else apply the 240 px fallback of 4.4). 0.5 h
12. Summary dive card (hero `CountUp` with `testId="depth"`, the `rank` sentence, the title badge, the `nextGoal` line, the plain total with `id="total"`), `ShareTicket` with the engine's three lines on paper, recap depth lines. 1.5 h
13. `DiveProfile` (3.9), finished drawing, root `.dive`: span, percentage positions, zone lines each with a full or compact plate, landmarks at 60 %, the floor at the profile keel, cable, stops, Bobbin (56 / 72 px) in `.profile__rig` on the track with the profile's ring variables, `role="img"` with `describeProfile`; 280 px on phones in the `.dive-wrap--profile` that `SummaryScreen` renders, the fixed panel on desktop. 1.5 h
14. The cable-grow reveal behind the session guard: `cable-grow`, `ride`, `stop-pop` with the computed delays, the lamp keyframes, the hero count, and the v3.1 finish (the ride pose and the arrival cheer, the two gold rings, the title stamp under `.divecard--reveal`); finished under reduced motion and on reload. 1.5 h
15. Start screen (4.1): title, tagline, one-liner, **Play**, the closed `<details>` (summary `display: list-item`, 44 px) with the how-to list, the metre ladder, the note outside the list and the sub-line; the saved card with "pts · m"; `DiveWindow mode="start"`; the 320 x 568 screenshot (Play above the fold). 1.0 h

**Must, stage 4: verification (about 3.0 h)**

16. `npm run check` and `npm run test:e2e` on both projects (452 unit and 44 Playwright tests plus the section 10 additions); screenshots in both schemes at 390 x 844, 390 x 464, 320 x 568, 900 x 800, 1280 x 800 and 1280 x 600 (start; round in play, also in the warn and urgent bands; each tier's result and a zero result frozen at arrival; Next pressed 400 ms into an Exceptional, then the next round's own landing; summary first visit and reload) compared with the brief's mocks; `contrast.cjs` re-run against the shipped token values; Bobbin re-rendered on the v3.1 light water at 0, 410, 710 and 7,000 m. 2.25 h
17. Performance: Chrome with 4x CPU throttle (and a mid-range Android phone if one is available), five minutes on the round screen and ten landings including two Exceptional, one of them carried across Next: no long frames during a descent in the Performance panel; layer memory in the Layers panel under 40 MB; `DiveWindow` render count flat across ticks; at most three running infinite animations while typing (`document.getAnimations().filter(a => a.effect?.getTiming().iterations === Infinity)`). 0.75 h

**Should (about 8.5 h), in order of value**

18. Sound (5.5): `audio.ts`, `SoundToggle` as the second child of the existing `.dive-wrap` (6.10; no layout rule moves), its focus ring inside its disc, persistence, the cue table with the sonar pings, synchronous `unlock()` in every listed handler, ticks at 3-2-1 only, default off. 2.0 h
19. Best depth on this device: `bestScore.ts`, written on the summary's first visit; *Deepest dive on this device: 4,200 m · The Quiet* on the start screen; the best line or **New best** stamp on the dive card. 1.0 h
20. Native **Share** button (`share-native`), feature-detected; Copy results secondary beside it. 0.5 h
21. Zone-entry flourish (an O3 graft): the plate of the zone just entered pops (scale 0.9 to 1, 300 ms `--ease-pop`) as its line passes Bobbin, timed with `crossingDelayMs`. 0.5 h
22. *The zones* list in the start details (name, depth, title). 0.25 h
23. Light-scheme polish pass with screenshots at 390 and 1280 px (sky, the shallow snow alpha, the light rings on dark water, the cone, the glows). 0.5 h
24. Micro-motion: `form-in`, `hint-in`, `band-enter`, recap row stagger (opacity 0.4 to 1, 4 px, 40 ms apart), the Copied stamp on the glyph line. 0.75 h
25. Inline icons (`copy`, `check`, `replay`, `share`) in the summary buttons. 0.5 h
26. *Last round* note in the score line on round 7 (text only). 0.25 h
27. Saved card: Bobbin's depth as a 132 x 24 mini cable (the stops on a line, decorative). 0.5 h

**Could (about 2.75 h)**

28. Floor celebration for a perfect game: on arriving at 7,000 m the flag's pennant runs up its pole (translateY, 600 ms) and Bobbin cheers twice. 0.5 h
29. Favicon: Bobbin's porthole face (SVG). 0.5 h
30. A second landmark set chosen by an `attempt.id` hash (two variants per depth slot), so repeat dives differ. 0.75 h
31. `navigator.vibrate([20, 40, 20])` on an Exceptional arrival, feature-detected, gated by the sound toggle. 0.25 h
32. Instrument Serif subset (< 20 kB, measured) for the title and the outcome only (2.6). 0.75 h

Dropped from v2.2 with the sky: `Sky` and its moods, the constellation and its reticle, the star
glyphs, the card flares, points travel (the chip), the stage burst, the thump, the sky blink,
the foil sheen and the timer satellite. The dive's equivalents (the descent, the rings, the
wake, the cheer, the lamp) are must.

---

## Appendix A. How the game-feel judge's concerns are resolved

Every concern in `judgment-game-feel.json`, in its order.

| Proposal | Concern (short) | Resolution in this brief |
|---|---|---|
| O1 | Viewport-unit scene: the keyboard re-lays out the water and fires a spurious dive; the 870vh layer re-rasterizes | The scale is 0.5 px per metre in CSS px (3.3); the column's transform changes only on the commit that lands a round, with `--dive-ms` set only then (3.5); the camera anchor is 30 % of the window (clamped to 100..240 px) and is never transitioned, so the keyboard re-lays the window out as one rigid move without firing a transition or a dive (3.4); the column is a 1,400 px slice, promoted only during the transition (6.13). |
| O1 | Silhouettes drift behind the form | The scene lives only in the framed window, which is never behind or between the prompt, input, hint and Submit; measured with `elementFromPoint` at every viewport (4.2) and asserted in e2e (10). |
| O1 | Bea at 1.50:1 on the light sea, no outline | Bobbin with his 2.5-unit outline: silhouette never below 3.04:1 on any water or sky sample in either scheme, including the v3.1 light water that goes dark (2.2), rendered at 64 / 120 / 240 px on the extreme waters (`bobbin-renders.png`; re-rendered on the v3.1 stops in stage 4). |
| O1 | The 870vh layer on a mid-range Android; Familiar travel must not shrink | No full-height layer: a 1,400 px slice per round (18 MB at 3x, only while moving); travel and timings are fixed constants, independent of the device (3.3, 3.6); stage 4 item 17 measures it under 4x throttle. |
| O1 | Desktop budget: 6 px slack; grafted copy must stay in the eyebrow row | The dive line is in the desktop eyebrow row (four-column grid, 4.3), no row added; the stage column is 568 px at every width from 900 px (3.4), so Submit's bottom is 388 with a two-line prompt from 900 to 1280 px (8 px under 55 % at 720 px tall) and the dive line's cell is at least 307 px for a 287 px line at 900, 916, 931, 951 and 1280 px. |
| O1 | The dive-card profile is a cramped 96 x 236 stack; the finish should not be static | The profile is the full window: 358 x 280 on phones, the 268 to 320 x 744 panel on desktop, Bobbin 56 / 72 px; the cable-grow reveal with stop pops, the lamp, the hero count, the ride, the arrival cheer, the gold rings and the title stamp is must (3.9, 4.4, 11 items 12a to 14). |
| O1 | Exceptional is a star in the engine's share glyphs; squares everywhere would not match | The ticket renders the engine's glyph line verbatim (4.4); the dive log, the badges and the stops draw Exceptional as a star and the other tiers as tanks (2.5). |
| O1 | The HUD zone word needs CountUp's live value; keep CountUp's contract | `DepthReadout` uses `useCountUp` directly and derives the zone word from its eased value; `CountUp` is unchanged (6.4). |
| O1 | About 90 px of empty hint track between the input and Submit | Accepted knowingly with the reasons in 4.2: it exists only with the keyboard closed (while typing on a phone the compact layout has no gap), it holds the hint, it sits on the page surface, and shortening it would move Next below Submit for wrapped outcomes (constraint 10). Desktop's spare track is 38 px. |
| O2 | Summary hierarchy: 365 pts is the hero under DEPTH REACHED | The depth is the hero number (`depth` test id); the zone sentence and title follow; the points are the visible total line (4.4). |
| O2 | FathomGlyph unreadable at 14 to 18 px; the ticket loses the squares | Tier marks are tanks filling by quarters plus a star, 1.65 px steps at 12 px and 3.9 px at 28 px (2.5); the ticket shows the engine's own glyphs. |
| O2 | The window holds only ticks; nothing to look at | Landmarks at true depths (wreck, chest, anglerfish, octopus, vent, flag, jellies, kelp, fish, ship), six fillers in the empty stretches (v3.1), marine snow, zone lines with plates, the trail of stops, speed streaks on the big dives (3.6, 3.8). |
| O2 | `feGaussianBlur` on an animating element | Replaced by a radial gradient in `bobbin.svg` (3.7); rule 4 forbids filters. |
| O2 | Structural resemblance to the reference's gauge | No ruler and no vertical gauge: a framed picture with a ship, a cable, landmarks and a camera that follows; the dive log is a row of tanks in the HUD; every name is original (D9). |
| O2 | The veil crossfade carries only one zone; the label and lamp must fire at the right eased moment | No veil: the water is one continuous gradient on the moving column, so every boundary passes at its true position; the zone word follows the eased count and the lamp fires at `crossingDelayMs` (3.6). |
| O2 | With the keyboard open only Bobbin's top half shows; cheer, rings and cone may be clipped | The anchor's 100 px floor keeps Bobbin whole in the 210 px keyboard-open window (76..148 of 206 px; measured, `mock-play-390x464-*.png`, re-shot in v3.2) and in the 179 px window of 320 x 568 with a three-line prompt; results land as the keyboard closes (the form unmounts), in the full 459 px window where the rings (up to 168 px across on phones) fit. |
| O3 | Constraint 3: summary h1 "Dive complete" | The h1 stays **Game complete** (4.4). |
| O3 | Perch at 64 px is a blob; uneven pixels | Perch is not used; Bobbin is the character (D1). No pixel art anywhere (D3). |
| O3 | 166 px phone stage row leaves 120 px of dead water | The phone row is 164 px, measured as the tallest card plus 4.4 px, and the stage never sits on water; the in-play gap is addressed in the O1 row above. |
| O3 | Thin pixel wordmark over system type | Not adopted; the title stays the system sans at 800 (2.3). |
| O3 | Exceptional panel flash is a vestibular trigger | No flash anywhere; the Exceptional moment is the 500 px sweep, the swing, the bubbles, the five rings and the cheer, all removed under reduced motion. |
| O3 | Up to 14 infinite prop loops while typing | Landmarks are static; two idle loops in the window plus the timer halo in the last five seconds, at most three (3.8, rule 5); item 17 checks it. |

## Appendix B. Decisions

| Decision | Where it is specified |
|---|---|
| D1 Bobbin from O2: outline, palette, named groups kept; the blur replaced by a radial gradient; states idle, sinking, lamp on at 1,000 m (once, 600 ms, stays on), cheer (Obscure, Exceptional), shrug (zero; the fins droop over 400 ms of an 800 ms shrug), glance (hint); hangs on a cable that pays out; v3.1 adds watch (the box holds text), startle (warn) and sweat (urgent); v3.2 gives a descent carried across Next its own pose classes, so the sinking and the cheer of the landing that follows always play, and orders the pupils (watch, glance, look-down) in one cascade | 3.5 (cable), 3.6 (the carry), 3.7 (drawing, component, states, the pupils cascade), `src/ui/assets/bobbin.svg`, `bobbin-renders.png` |
| D2 A framed dive window: below the stage on phones, beside it from 900 px (a 268 to 320 px panel beside the fixed 568 px stage column); nothing behind the stage; camera on Bobbin at a fixed fraction of the window height **at every width**: `clamp(100px, 30%, 240px)` (v3.2; v3.1's fixed 136 px on phones, a departure the orchestrator never ratified, is withdrawn). The anchor is never transitioned, so the keyboard opening or closing never fires a transition; 3.4 records the accepted rigid moves (the panel's own move and the scene's 36.5 px shift inside it when the keyboard closes, a new prompt's line count, a tablet keyboard); the water scrolls by `translateY`; a fixed px-per-metre scale; per-tier duration, tilt and bubbles from O1; the page outside kept fixed | 2.1 (page fixed, and why), 3.3, 3.4, 3.5, 3.6 |
| D3 Landmarks at true depths, flat outlined shapes, static positions from constants, bounded count, at most three cheap loops while typing; the flag on the floor at 7,000 m (the floor drawn at Bobbin's keel below the 7,000 m line) | 3.8, `src/ui/assets/landmarks.svg`, `landmarks-render.png` |
| D4 Zones with O1's names and real boundaries, titles; each zone line names its zone at the left end, in the round window and (v3.2) on the summary profile, with a compact plate where a band is thin; the profile omits only the surface's "THE SHALLOWS" plate on spans deeper than 3,000 m, where the surface is not a zone line and the ship marks it; the water deepens by zone | 2.1 (water stops), 3.2, 3.9 |
| D5 HUD: counter, score (`score`), depth with the zone word (`depth`), a seven-slot dive log filling by tier with a star; the dive log carries the one `role="img"`; the window is `aria-hidden` | 4.2, 6.4, 6.6, 9 |
| D6 Result card with the dive line ("Down 500 m to 1,400 m · now in Lantern Dark", "Holding at 900 m") in the live region, no desktop row added, the height table holds; original verdicts; sonar rings = tier index | 4.3, 3.6, 6.8 |
| D7 Timer bands, fuse and O2's dial face | 4.2, 6.7 |
| D8 Summary: depth hero, "You reached ..." (`rank`) with the title below (a badge that stamps in, v3.1) and the next-zone goal line, the visible total (`id="total"`), h1 "Game complete"; the profile with the cable-grow reveal behind the session guard; the recap's "+500 m" / "Stayed put"; the engine's glyphs on the ticket | 3.9, 4.4, 6.10, 6.11 |
| D9 Start: Bobbin bobbing at the surface under a sky strip; title, tagline, one line of rules, Play, the closed details with the metre ladder; saved card unchanged in behaviour | 4.1 |
| D10 Must = the whole dive, ordered by the four build stages | 11 |

Carried over from v2.2 unchanged: the three approved paint transitions (4.1 there; 5.1 here),
the card's entrance from opacity 0.6, the `played` reveal guard read once in a `useState`
initializer, the `<details>` summary CSS, the **Play** copy and the two test-text edits, the
stage grid with `display: contents` and the pointer-transparent result region, the compact
block's kept values, `useCountUp`'s listener-free hidden-tab handling, the synchronous
`unlock()`.

## Appendix C. Grafts from the judgment, taken or not

| Graft | Taken? |
|---|---|
| Bobbin, hung on a cable that pays out as the water scrolls (O2) | Yes, must (D1) |
| The lamp-lit face at 1,000 m (O2) | Yes, must |
| Timer dial face (O2) | Yes, must (D7) |
| Sonar rings = tier index (O2) | Yes, must (D6) |
| Cable-grow reveal on the summary (O2) | Yes, must (item 14) |
| Zone name at the left end of each zone line, on phones too (O2) | Yes, must (D4) |
| A dashed hollow stop and one bubble for zero rounds (O2) | Yes: zero stops nudged right with the held mark; the shrug's grey bubble |
| Landmarks at fixed real depths (O3) | Yes, must (D3) |
| HUD squares filling from the bottom by tier (O3) | Yes, as tanks filling by quarters with a star (2.5) |
| Dive-line copy naming the entered zone, "holding" for zero rounds, inside the live region (O3) | Yes, must (D6) |
| "+500 m" / "Stayed put" in the recap (O3) | Yes, must (D8) |
| "You reached Lantern Dark" with the title below (O3) | Yes, must (D8) |
| Shrug on zero, a reaction to a hint (O3) | Yes, must: shrug, and a pupils glance (D1) |
| A star for Exceptional in the ticket, log and trail (O3) | Yes: the engine's glyphs on the ticket, stars in the log and the stops |
| Floor celebration and a second prop set by attempt hash (O3) | Could items 28 and 30 |

## Appendix D. The critics of v3, item by item (v3.1)

**Test-compatibility and constraints critic: blocking.**

| Item | Resolution |
|---|---|
| The primary pill's `::after` edge (`z-index: -1` in an `isolation: isolate` button) painted over the face, so every primary pill rendered in the edge colour | The edge is a static `box-shadow: 0 3px 0`, 1 px on `:active`, never transitioned; no pseudo-element, no isolation (2.4, `dive.css`). Every mock was regenerated; the face pixels read `#ffd166` / `#1b2a44` and the label ratios 12.78 / 13.16 are measured on rendered pixels (`v31/pill-pixel.cjs`, 2.2). |
| From 900 to about 931 px the stage column was narrower than 568 px; the desktop dive line ran under the badge and the budgets were unmeasured there | The header and main are `width: 568px; max-width: 100%` from 900 px, and the panel is `min(320px, 100% - 632px)` (268 px at 900; v3.2: `clamp(268px, 100% - 632px, 320px)`, Appendix E). Re-measured at 900, 916, 931, 951 and 952 px: the dive-line cell is at least 307 px for a 287 px line, the card heights and the 4.8 px slack equal 1280 px's, Submit's bottom is 345 / 388, `elementFromPoint` hits the input and Submit, scroll width 0, and no landmark crosses Bobbin in the 268 px panel (3.4, 4.2, 4.3). The node counts do not depend on the width. |
| The sound toggle's outside focus ring fell to 1.49:1 on deep light water | The ring is drawn inside the disc (`outline-offset: -6px`), between two bands of `--surface`: 11.15 / 7.08:1 at every depth. The pair is in 2.2 and `contrast.cjs` (6.10, 8). |

**Test-compatibility and constraints critic: ambiguities, each decided.**

| Item | Decision |
|---|---|
| Window inside or after `<main>` | Inside: its `.dive-wrap` is the last child of `<main>` after the stage and the notice (start, round), and follows the dive card on the summary (2.4, 3.4, 6.10). |
| The keyboard closing moves the window's top edge 131 px mid-descent | Accepted, with the numbers (234 to 365 at 390 x 844). The scene inside does not move, because the phone anchor is a fixed 136 px (3.4). *(v3.2: the anchor is 30 % at every width, so the scene also shifts 36.5 px inside the frame, rigidly; Appendix E.)* |
| "Bobbin does not jump" from start to round | True from 900 px only. On phones the scene drops about 85 px with the new layout; accepted (4.1, 5.1). |
| The render-count test could not count through `App` | `vi.mock` of `DiveWindow` wrapping the real component in a counting `memo`; 1 s of fake timers; `renders` unchanged (6.13, 10). |
| The cap test never mounted the motion children; the profile had no stated count | Stub `matchMedia` to `matches: false`, render landings (Exceptional, held, urgent, carried) and `DiveProfile` at three spans; cap 220. Measured worst window 217 (`v31/count-v31.cjs`, 3.8); profile about 191 by its parts (3.9). |
| The newest stop appeared below Bobbin and rode up to meet him | It pops in behind his hull when he arrives (`dive__stop--new`, delay `DIVE_MS`); present at once under reduced motion (3.5). |
| `.dive-wrap` selectors and the summary's tab order | `.dive-wrap` ships in the must build and carries every layout rule (listed in 6.10); `.dive` is `position: absolute; inset: 0`. Tab order follows the DOM: on the summary the toggle comes before Share, Copy results and Play again (6.10, 8, 10). |
| The phone anchor is fixed, not a fraction | Stated as a deliberate departure from D2 in 3.4 and Appendix B; the 900 px and wider tablet keyboard case is accepted and recorded. *(Superseded in v3.2: the departure is withdrawn; Appendix E.)* |
| The flag "on the floor at 7,000 m"; the table's column label; 320 x 568 with a three-line prompt | The floor and the flag are drawn at `y(7000) + --bobbin-keel`, so a 7,000 m Bobbin touches the floor (`SEABED_M` removed, 3.8). The column now reads "values by tier, Familiar .. Exceptional". The "limit 312" is dropped: at 320 x 568 the *Best Picture* prompt puts Submit at 353 and the window at 365..548, and the propeller's lowest 3 px clip; accepted and recorded (3.4, 4.2). |

**Game-feel critic: the five gaps, all taken into the must list.**

| Gap | Where |
|---|---|
| 1. Next cut the dive short, worst for the Exceptional | The carry: the descent, cable, swing, rings, streaks, lamp and HUD depth continue in the next window through negative animation delays; `landing.ts`, a unit test and `e2e/dive.spec.ts` (3.6, 6.1b, 10; stage 2 item 10a). |
| 2. The light scheme never got dark | New light water stops from `#bfe7f1` to `#04121f`; deep zone lines, a two-tone cable and a deep snow layer; Bobbin's silhouette at 3.04:1 or better (2.1, 2.2; stage 1 item 1). |
| 3. The descent did not read as travel | The surface splash, speed streaks by tier (0 to 10), six fillers in the empty stretches and the arrival tag (3.6, 3.8; stage 1 item 6 and stage 2 item 10). |
| 4. Bobbin ignored the typing and the clock | `watching` and `band` props: pupils held up toward the box, a startle at 10 s, the clock shade at 0.12 / 0.24 and a sweat bubble at 5 s; no new loop, memo intact (3.7, 4.2; stage 2 item 10b). |
| 5. The finish did not celebrate and had never been seen | The ride and arrival cheer with two gold rings, the title badge stamping in, the `nextGoal` line, a 280 px phone profile with a 56 px Bobbin, and the summary mock built first (3.9, 4.4; stage 3 items 12a to 14). The share text's missing depth goes to the owner as a product note (5.4). |

## Appendix E. The critic of v3.1, item by item (v3.2)

**Test-compatibility and constraints critic: blocking.**

| Item | Resolution |
|---|---|
| A carried window kept the carried pose and its motion children into its own landing: the landing's swing, look-down, propeller and cheer did not replay (same animation names, so CSS kept the finished animations), the rings, wake and streaks did not replay if reused by index key (rings no longer equal to the tier index, D6), and the finished carried look-down (`both` fill, 0,2,0) beat the watch pupils and the glance, and replayed downwards on a hint | The carried pose is a state of its own: `pose="carry-dive"` / `"carry-cheer"` render `bobbin--carry-dive` / `bobbin--carry-cheer` and `dive__pose--carry-cheer`, whose rules play `swing-c`, `look-down-c`, `prop-spin-c`, `hop-c`, `squint-c`, `hide-c`, `fin-up-l-c`, `fin-up-r-c` and `grin-c` with `backwards` fill. The landing commit swaps them for the landing classes, so fresh animations start, and the svg is never remounted, so the lamp transition survives. Carried children are keyed `c-*` and landing children `l-*`, so React mounts new nodes (3.6 steps 4 and 7, 3.7, 6.9, 6.10). The pupils have one cascade: the glance (0,3,1, `backwards`, relative to `--pupil-rest`, rendered only in the idle and carried poses) beats a carried look-down and never meets a landing's, and a finished carried look-down stops applying so the watch shows (3.7). Checked in Chromium by `v32/carry-cascade.cjs`. Tests: a unit test that a landing after a carry replaces its ring nodes on the same svg; `e2e/dive.spec.ts` now submits in the carried round and asserts `swing` on `svg.bobbin`, no `swing-c`, and `sonar` count = tier index (10). |
| 4.3's compact CSS put `.dive { margin-top: 12px; min-height: 160px }` in an unscoped `max-height: 640px` block, contradicting 3.4, 6.10 and `dive.css` | 4.3 now quotes `dive.css`'s rule: `.dive-wrap { margin-top: 12px; min-height: 160px }` inside `@media (max-height: 640px) and (max-width: 899px)`, and states that `.dive` never takes a margin or a min-height (3.4, 4.3, 6.10). |

**Ambiguities, each decided.**

| Item | Decision |
|---|---|
| D2's "fixed fraction" against v3.1's fixed 136 px phone anchor | D2 is the orchestrator's and was not to be reopened, and no ratification of the departure exists, so v3.2 follows D2: `--dive-anchor: clamp(100px, 30%, 240px)` at every width. The 100 px floor keeps Bobbin whole in every short window (and removes v3.1's 3 px propeller clip at 320 x 568); the keyboard's moves are rigid, never transitions, and are recorded with their numbers (3.4, measured by `v32/measure-anchor.cjs`; the in-play, result and start mocks were re-shot). |
| Exception (2) said the keyboard-open result is laid out at full height in the same commit; desktop viewports 640 px tall or less got the 66 px row | (2) now states the 200 to 300 ms transient honestly (Next 58 to 94 px below Submit's compact row until the keyboard closes). The compact tokens, HUD and card rules are scoped to `max-width: 899px`, so a short desktop keeps the 112 px row and its cards fit (measured at 1280 x 600 and 1024 x 600) (4.3). |
| The glance's `both` fill ended the watch after the first hint | `backwards` fill and keyframes relative to `--pupil-rest`; Bobbin goes on watching after a glance (3.7). |
| The complete-game test could not take the per-result assertions without changing `playGame` | A new test in `game.spec.ts` with its own loop over `playRound`, `readText` and `clickNext`; no helper or existing assertion changes (10). |
| The node cap: whose wrap and toggle are counted, the missing carried-not-landed case, a lazily read `matchMedia` | The screens render `.dive-wrap` and the toggle; `DiveWindow` and `DiveProfile` root at `.dive`, and the cap counts the `.dive` subtree. `count-v31.cjs` and the test add the carried window before it lands (six stops at most): 217 at worst. `useReducedMotion` reads `window.matchMedia` inside `getSnapshot` / `subscribe` (3.8, 6.2, 6.10, 10). |
| `e2e/dive.spec` asserted a *running* `dive-carry` | Presence only, through `getAnimations().some(...)`; the 400 ms wait is the only delay (10). |
| D1 "fins droop 400 ms" against a 405 ms droop in a 900 ms shrug | The shrug is 800 ms: the droop takes exactly 400 ms (to 50 %), held to 70 %, then back (3.6, 3.7, 5.1, `dive.css`). |
| On deep spans the profile drew no plate for some zone lines (D4) | Every zone line in the span carries its name plate: full, or compact (12 px) where the band is under 9.5 % of the profile (only The Gloaming, on spans of 7,000 m and more). The surface's plate, which is not a zone line, is omitted on spans deeper than 3,000 m; recorded against D4 in Appendix B (3.9). |
| A classic scrollbar makes a 900 px viewport lay out at 885 px and the panel 253 px, below the measured 268 | The panel is `clamp(268px, 100% - 632px, 320px)`: 268 px at 885 (x 601..869, 17 px from the stage column, no horizontal scroll, no landmark in the lane; `v32/measure-scrollbar.cjs`). The 900 px breakpoint stays (3.4). |
| The profile's rings used the round window's ring size and drop; the summary's notice was missing from 4.4's DOM | `.dive--profile { --bobbin-drop: 0px; --ring-size: calc(var(--profile-bobbin) + 8px) }`, and the rings sit with Bobbin in `.profile__rig` at the track's end; the notice is the first child of the summary's `main`, before the h1, as today (3.9, 4.4, 6.10). |
| 6.12 passed `round.tier` (`Tier \| null`) into `LandingRecord.tier` | The effect narrows: `if (landing === 'scored' && round.tier !== null)` (6.12). |

**Game feel.** No game-feel critic report came with this pass. The five game-feel items of v3.1
(Appendix D) stand unchanged in the must list. The carry fix completes the first of them: a fast
player now sees both the carried payoff and the next round's own full landing.

**Orchestrator ratifications (2026-12-11).** The v3.2 camera anchor,
`--dive-anchor: clamp(100px, 30%, 240px)` at every width, is ratified. It keeps Bobbin whole in
every keyboard-open window, where he spends most of the game. Its extra 36 px shift when the
phone keyboard closes happens inside the window's own 131 px re-layout at the same moment, so
it adds little. The fixed 136 px phone anchor of v3.1 is not to be restored. Every item in this
brief's appendices that asked for the orchestrator's confirmation is confirmed as written.
