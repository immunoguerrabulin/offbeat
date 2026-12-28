# Editing questions, answers and scores

All game content lives in `src/content/questions/`, one JSON file per question.
The interface never hard-codes a question or an answer: it bundles every
`*.json` file in that folder at build time (see `src/content/index.ts`).
Grading happens entirely against these files. No LLM runs during play.

## Quick recipes

| I want to... | Do this |
|---|---|
| Change how many points an answer earns | Edit its `tier` **and** `points` together (points must equal the tier's value, see the table below), then bump the file's `version`. |
| Accept another spelling or name | Add it to that answer's `aliases`, bump `version`. |
| Add a missing valid answer | Add a new object to `answers` with a new stable `id`, bump `version`, update `expectedAnswerCount`. |
| Add a whole new question | Copy an existing file to `src/content/questions/<new-id>.json`, set `id` to `<new-id>`, fill it in. |
| Check my edits | `npm run validate:content -- --summary` then `npm test`. |

Use a distinct prompt and include at least one answer at each of the five
tiers. The content tests check both. New games draw seven different questions
from the full pool. Adding a file leaves existing saved draws intact.

## A question file

```json
{
  "id": "chemical-elements",
  "version": 1,
  "prompt": "Name a chemical element.",
  "scope": "Any of the 118 elements with IUPAC-approved names, hydrogen through oganesson.",
  "normalization": { "stripLeadingArticles": false },
  "abbreviationPolicy": "Element symbols (e.g. \"Al\") are accepted: they are the standard short form.",
  "ambiguityPolicy": "No ambiguous terms in this category.",
  "expectedAnswerCount": 118,
  "sources": [
    {
      "title": "IUPAC Periodic Table of the Elements",
      "url": "https://iupac.org/what-we-do/periodic-table-of-elements/",
      "accessed": "2026-12-10"
    }
  ],
  "review": {
    "status": "reviewed",
    "complete": true,
    "reviewedOn": "2026-12-10",
    "reviewedBy": "who reviewed it",
    "notes": "anything the next editor should know"
  },
  "answers": [
    {
      "id": "aluminium",
      "displayName": "Aluminium",
      "aliases": ["aluminum", "Al"],
      "tier": "uncommon",
      "points": 50,
      "note": "Z = 13"
    }
  ],
  "ambiguousAliases": [
    {
      "alias": "Bush",
      "answerIds": ["george-h-w-bush", "george-w-bush"],
      "hint": "Which Bush? Add a first name."
    }
  ],
  "notes": "Free-form developer notes: scope decisions, known gaps."
}
```

### Field reference

| Field | Required | Meaning |
|---|---|---|
| `id` | yes | Stable kebab-case id. Must equal the file name without `.json`. Never change it once published. |
| `version` | yes | Positive integer. Bump it whenever `answers`, `aliases`, `tier`/`points` or `ambiguousAliases` change. Saved attempts record the version they were played against. |
| `prompt` | yes | What the player sees. Keep it short: "Name a ...". |
| `scope` | yes | One or two sentences defining exactly what is accepted and what is not. This is the editorial contract for the bank. |
| `normalization.stripLeadingArticles` | no | `true` makes "The Tempest" and "Tempest" the same key. Use for titles and for categories where a leading article is common. Default `false`. |
| `abbreviationPolicy` | no | Plain-language statement of which abbreviations are accepted (and why). Abbreviations are accepted only where they are deliberately listed as aliases. |
| `ambiguityPolicy` | no | Plain-language statement of how ambiguous terms are handled in this category. |
| `expectedAnswerCount` | no (strongly recommended) | For bounded sets. The validator fails if the number of answers differs, which catches accidental deletions and duplicates. |
| `sources` | yes | At least one reference used to establish membership, with `accessed` as `YYYY-MM-DD`. |
| `review.status` | yes | `draft`, `needs-review` or `reviewed`. The content test requires `reviewed` for every shipped file. |
| `review.complete` | yes | `true` when the bank is believed to contain every valid answer within `scope`. |
| `answers[].id` | yes | Stable kebab-case canonical id, unique within the file. |
| `answers[].displayName` | yes | Shown on recognition. Automatically accepted as an alias. |
| `answers[].aliases` | yes (may be `[]`) | Explicit alternatives. Do not repeat the display name. |
| `typoAliases` | no | List existing aliases verbatim here to label them as misspellings. Valid variants like aluminum and aluminium stay unmarked. |
| `typoExclusions` | no | List plausible answers outside the category that resemble a valid one, such as Iceland in the EU question. These must be distinct from accepted and ambiguous names. |
| `answers[].tier` | yes | One of the five tiers below. |
| `answers[].points` | yes | Must equal the tier's points. Stored explicitly so a published bank is self-describing. |
| `answers[].note` | no | Editorial note such as the atomic number, award year, or why a tier was chosen. |
| `ambiguousAliases[]` | no | Terms that could mean more than one answer. See "Ambiguity" below. |
| `notes` | no | Developer notes for the whole file. |

## Tiers and points

| Tier | Points | Meaning (relative to the other answers in the same question) |
|---|---:|---|
| `familiar` | 10 | The handful of answers most players blurt out first. |
| `less-obvious` | 30 | Well known, but not the first thing that comes to mind. |
| `uncommon` | 50 | Most players know it exists but would not reach for it under time pressure. |
| `obscure` | 75 | Few players would produce it. |
| `exceptional` | 100 | Almost nobody would produce it; reserved for the genuinely surprising. |

These are **editorial estimates** of how often general English-speaking adults
(not specialists) would give each answer in 25 seconds. Even in a specialist
category the most-given handful should be `familiar`; `exceptional` should be
rare. There is no fixed quota, but a healthy bank of 40+ answers usually has
roughly 10-20% familiar, 20-30% less obvious, 25-35% uncommon, 15-25% obscure
and 5-15% exceptional. Once the game has players, recorded answer frequencies
can replace these estimates for future content versions; a published version's
scores should never change retroactively.

## How a player's answer is matched

1. The input is normalized (`src/engine/normalize.ts`): Unicode accents
   removed, lower-cased, apostrophes deleted (`King's` -> `kings`), `&` ->
   `and`, every other punctuation run becomes a single space, whitespace is
   collapsed and, if `stripLeadingArticles` is on, a leading `the`/`a`/`an` is
   dropped. Input that contains no letter or digit at all (`...`, `&`) is
   treated as empty by the interface and does not consume the round.
2. The normalized input is looked up against the normalized `displayName` and
   `aliases` of every answer. An exact key match recognizes the answer and awards
   its fixed points.
3. A listed ambiguous term shows its hint and leaves the clock running.
4. After an exact miss, `matchSubmission` in `src/engine/spelling.ts` checks
   for a unique nearest answer. An insertion, deletion, substitution or swap
   of adjacent letters costs one edit. A target needs at least five letters.
   Ten or more allow two edits overall. A single word can use both edits
   only if that word itself has ten or more letters.
5. The words must line up. Corrections preserve numbers, Roman numerals,
   common number words and initials. An edited word must have at least
   three characters on both sides. A short competing answer can block a
   guess. A tie between different answers, a closer or equally close ambiguous
   term, or a match in `typoExclusions` also blocks correction.
6. A correction earns the answer's usual points and shows “Typo corrected”
   with the original spelling and the canonical answer on the result and recap.
   Remaining misses end the round with “Not in our answer bank” and zero points.

Capitalization, accents and ordinary aliases need no typo notice. If a
particular misspelling is already an alias, mark it in `typoAliases` to show
the same feedback. The matcher never uses those entries as a starting
point for another correction.

### Which aliases to add

- Alternative spellings (`aluminum` / `aluminium`, `Labor's` / `Labour's`).
- Common short forms of titles (`Return of the King`, `Cuckoo's Nest`).
- Former or alternative official names that players still use (`Swaziland`,
  `Zaire`, `Ivory Coast`).
- Abbreviations **only** where the category's `abbreviationPolicy` allows them
  (element symbols, postal codes, three-letter amino-acid codes). Write the
  policy down in the file.
- Do **not** add a term that could refer to two answers (`Bush`, `Congo`,
  `Henry IV`). Put it in `ambiguousAliases` instead.
- Do **not** add single letters or two-letter fragments unless the policy
  explicitly allows them; a typo should not turn into an unexpected answer.
- Add a common misspelling to both lists (`answers[].aliases` and the
  question's `typoAliases`) only when it clearly identifies one answer.
  For instance, `Julius Ceasar` is an accepted typo for Julius Caesar.
  The validator checks both spelling lists for duplicate normalized keys.

### Ambiguity

If a term legitimately refers to more than one accepted answer, list it once
under `ambiguousAliases` with the candidate `answerIds` and a short `hint`.
Submitting that term does not consume the round: the player is asked to be more
specific. The validator refuses a file where the same normalized key belongs to
two different answers, and refuses an ambiguous term that is also attached to a
single answer.

### Missing answers

A missing answer is not an incorrect answer. The game says "Not in our answer
bank" rather than "wrong". When a player reports a valid answer you missed, add
it, bump the version, and the next build accepts it.

## Validation

```sh
npm run validate:content              # all files
npm run validate:content -- --summary # also print the tier distribution
npm run validate:content -- src/content/questions/us-states.json
npm test                              # content checks + engine tests
```

The validator reports, per file:

- structural errors (missing fields, wrong types, unknown fields, points that do
  not match the tier, `expectedAnswerCount` mismatch, id/file-name mismatch);
- alias collisions (two answers that would match the same normalized input);
- ambiguous terms that are also plain aliases;
- warnings: unreviewed or incomplete banks, redundant aliases, empty tiers.

## Review workflow

1. Write the file with `review.status: "draft"`.
2. Check every answer against the listed sources; set `complete: true` only when
   you are confident the bank covers the whole `scope`.
3. Have someone else read it (tiers especially) and set `status: "reviewed"`,
   `reviewedOn` and `reviewedBy`.
4. Any later edit: bump `version`, keep `reviewedOn`/`reviewedBy` current.
