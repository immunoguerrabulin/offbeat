# Contributing to Offbeat

Offbeat is open source under the [MIT License](LICENSE). By contributing, you
agree that your contribution is released under the same license. For anything
larger than a small fix, please open an issue first.

## Set up

You need Node 22.22.2 or newer (24.15 or newer, or 26, recommended) and git. On Linux you also need `zip` and `unzip`:
the unit tests and the packaging write and unpack zips with them. Windows and
macOS use their own `tar`.

```sh
npm ci
npx playwright install chromium
npm run dev
```

## Checks every change must pass

```sh
npm run check        # content validation, type-check, unit tests
npm run test:e2e     # the game in desktop Chromium and Pixel 7 emulation
npm run test:teacher # teacher kit and sample lesson pack, offline
npm run build -- --base=./
```

`npm run test:e2e` starts its own preview server on port 4173 and reuses any
server already listening there. Stop a stale preview first, or the suite tests
an old build.

## Rules that keep the game fair and portable

- `src/engine/` stays pure TypeScript with no React, DOM or Node imports. The
  interface never re-implements a rule.
- No new runtime dependencies, no network requests at runtime, no raster images
  and no font files. Animate `transform` and `opacity`.
- Keep every `data-testid` and the copy the tests read. If a change needs a test
  to change, explain why in the change description.
- Accessibility is part of done: WCAG AA contrast in both colour schemes,
  visible focus, 44 px targets and a complete game with reduced motion.

## Question banks

Each file in `src/content/questions/` is one category. `docs/CONTENT.md`
describes the schema, aliases, ambiguity and typo rules. Every bank must list
the sources its facts were checked against. Write prompts and aliases in your
own words; never paste text from a source. Run
`npm run validate:content -- --summary` after any edit.

## Lessons and curriculum

Class lessons are not question banks. Never add them under `src/`, which is
bundled into the public game. Build them with the teacher kit or with
`npm run build:pack` from a folder outside the project. Do not commit lessons,
answer keys, curriculum documents or student data.
