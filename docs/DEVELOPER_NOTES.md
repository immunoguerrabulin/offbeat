# Developer notes

Working title: **Offbeat**. An open-ended trivia game: each round shows a
category prompt ("Name a chemical element."), the player has 25 seconds to type
one answer, and less obvious accepted answers earn more points.

**Review update (2026):** Jose Guerra states that he reviewed all published code
and content in 2026. References below to pending human review describe an earlier
development status; the review queue remains guidance for future updates.

## Layout

| Path | What lives there | Rules |
|---|---|---|
| `src/engine/` | Game rules: types, normalization, answer matching, round/attempt state machine, share text, (de)serialization | Pure TypeScript. No React, DOM or Node imports. Every function takes `now` (epoch ms) as a parameter and never reads a clock, so the same code can run on a server later. |
| `src/content/` | Question files (`questions/*.json`), the loader and the validator | Content is data. The interface never hard-codes a question or an answer. See `docs/CONTENT.md`. |
| `src/ui/` | React components, styles, and the browser adapter (localStorage, clock, visibility changes) | The only place that touches the DOM. It calls the engine; it never re-implements a rule. |
| `tests/` | Vitest unit tests: `engine/` (rules, including three adversarial suites), `content/` (every question file validates and is reviewed), `ui/` (browser adapter and components, jsdom) | `npm test` |
| `e2e/` | Playwright tests against the production build | `npm run test:e2e` |
| `scripts/` | `validate-content.ts` CLI | `npm run validate:content` |

## Decisions and the reasons behind them

1. **Absolute deadlines, not countdowns.** A round stores `startedAt` and
   `deadline` (epoch ms). Remaining time is always `deadline - now`. Refreshing
   the page, switching tabs, or a throttled background timer cannot restart or
   stretch the timer. On load the saved attempt is "reconciled": an overdue
   round is finalized as timed out exactly once.
2. **Submission grace window (750 ms).** The display reaches 0:00 at the
   deadline, but a submission that reaches the engine within 750 ms after the
   deadline still counts, and the engine only finalizes a timeout after that
   window. This keeps a last-instant tap from being lost to render latency.
   `SUBMIT_GRACE_MS` in `src/engine/types.ts`.
3. **Finalize exactly once.** Every finalizer (submit, skip, expire) first
   checks that the round is still active and returns the same object when it is
   not. A double tap, or a submit racing a timeout, cannot produce two results.
4. **Ambiguous terms do not consume the round.** "Bush", "Congo", "Henry IV"
   are listed per question under `ambiguousAliases`. Submitting one shows a hint
   ("Which Bush? Add a first name.") and the player may retry within the time
   limit. The rule is explicit in each file's `ambiguityPolicy`.
5. **Unrecognized is not wrong.** A submitted answer that matches nothing in the
   bank finalizes the round with 0 points and is labelled "Not in our answer
   bank", never "incorrect". Players will eventually be able to report missing
   answers.
6. **Conservative recognition.** Normalization handles case, whitespace,
   accents, apostrophes, punctuation, "&" and (per question) a leading article.
   `matchAnswer` handles exact keys and ambiguity. After an exact miss,
   `matchSubmission` can credit a unique close spelling. See
   [the spelling rules](CONTENT.md#how-a-players-answer-is-matched).
   `isTypoCorrection` uses the saved original and recognized result to
   display feedback on both screens. There is no new storage field.
7. **Abbreviations depend on the question.** See `abbreviationPolicy` in each
   file. Element symbols, U.S. and Canadian postal codes, NBA team codes and
   some album initials count. One-letter amino acid codes and ISO country
   codes are excluded.
8. **Fixed, editorial scores.** Five tiers worth 10/30/50/75/100 points. Tiers
   are estimates of how often general English-speaking adults would give the
   answer under time pressure, relative to the other answers in the same
   question. A published question version never changes its scores
   retroactively; improvements go into a new `version`.
9. **The game grades against reviewed files.** Each file records sources,
   reviewer details and suggested human checks. Model reviewers checked the
   scope, aliases and tiers before inclusion. Human review is pending.
10. **Each practice game draws seven distinct categories from 21.** The engine
    saves the draw in play order. New games can overlap. Adding categories
    leaves old draws and deadlines intact.
11. **Saved state never crashes the app.** The attempt is stored under one
    localStorage key with a `schemaVersion`. Anything that fails strict parsing
    is discarded and the player starts fresh.
12. **A broken clock is a loud error, not a silent corruption.** Every
    state-changing engine function requires a finite epoch-ms `now` and throws
    a `TypeError` otherwise. Adversarial tests showed that a `NaN` clock would
    otherwise record timestamps that serialize to `null` and make the whole
    saved attempt unparseable on reload. The read-only helpers never throw:
    `remainingMs` returns 0 and `isSubmissionWindowOpen` returns false for a
    non-finite clock.
13. **The engine is tested adversarially.** Besides the implementer's tests,
    three independent suites try to break it (timing and races, matching and
    content edge cases, persistence and share text), plus a hardening suite
    for the bugs they found. On 2026-12-11, when this was written, the engine
    suite had 419 tests; `README.md` has the current counts. The original
    mutation sweep caught all fifteen hand-injected bugs.
14. **Input with no letter or digit is treated as empty.** A submission such as
    `...` or `&` would otherwise normalize to nothing (or to "and") and consume
    the round as "Not in our answer bank". The interface strips invisible
    format characters and hands the engine an empty string, so the player sees
    "Use letters or numbers in your answer." and the round stays open. This is
    the second deliberate exception to "a nonempty submission finalizes the
    round"; the first is an ambiguous term (decision 4).
15. **A mid-round reload resumes directly.** A saved attempt whose current
    round is active (or finalized but not yet advanced) reopens on the round
    screen with the same prompt and the same deadline; no tap is needed while
    the clock runs. Only a saved round that was never displayed shows the start
    screen's "Game in progress" card with Resume and Start over. A completed
    attempt reopens on the summary.
16. **Interface overhaul: the dive (2026-12-11).** The owner asked for the
    interface to "be like a game" with "the cartoon going down the water". A
    design panel compared three ocean directions; the brief `docs/UI_BRIEF.md`
    (v3.2) is the contract that was built, in six steps (A to F). Both colour
    schemes darken the water at
    depth. Bobbin, a brass bathysphere, watches the answer box and reacts
    to the timer. He sinks, swings, lights a lamp at 1,000 m, cheers or
    shrugs according to the result. The dive window sits below the
    stage on phones and beside it during short
    landscape rounds and from 900 px wide. The water column scrolls past
    him at 0.5 px per metre with landmarks at true depths, six fillers,
    zone lines with name plates, a paying-out cable and a stop per round.
    Speed streaks, a surface splash and an arrival tag mark the descent.
    Each tier has its own timing and sonar ring count. A descent carries
    across Next (`src/ui/landing.ts`). The HUD shows
    the round, score, depth, zone and seven-slot dive log. The timer shows
    a dial, bands, halo and fuse. The stage grid keeps Next in Submit's
    position where the result fits. The summary includes the depth, zone,
    title, next goal, total, share ticket and recap. The profile reveals
    the cable once per completion and counts repeated holds at each depth.
    Depth is always `totalPoints x 10` m. Engine and content are unchanged.
    Motion uses transforms and opacity plus the three approved paint
    transitions. Reduced motion shows every finished state immediately.
    The build added no runtime dependency, network request, raster image
    or font file. The should list (brief items 18 to 27) still includes sound
    with a mute toggle, the best depth on this device, a native Share button,
    a zone-entry flourish, the zones list in the start details, a light-scheme
    polish pass, extra micro-motion, icons in the summary buttons, a "Last
    round" note and a mini cable on the saved card. Of the could items, the
    porthole favicon (29) shipped with the short-screen fixes. Items 28 and
    30 to 32 remain open. The design panel's proposals, mocks, reference CSS
    and measurement scripts, and the log of deliberate departures from the
    brief, form a design record that is kept with the private development
    checkout and is not part of the public source. Where the brief and the
    code differ, the code and its tests are authoritative.

## Scope decisions per question

| Question | Accepted set | Deliberate exclusions / notes |
|---|---|---|
| `chemical-elements` | 118 IUPAC-named elements | Symbols accepted; former systematic placeholder names of 104-118 (unnilquadium through ununoctium) accepted. |
| `us-states` | 50 states | DC and territories excluded; postal codes accepted; "Carolina"/"Dakota" ambiguous. |
| `us-presidents` | 45 people | Cleveland and Trump count once; shared surnames ambiguous. |
| `shakespeare-plays` | 40 plays: 36 First Folio + Pericles + Two Noble Kinsmen + Edward III + Sir Thomas More | Lost plays and apocrypha excluded; "Henry IV", "Henry VI", "Henry", "Richard" ambiguous. |
| `best-picture-winners` | 98 films, 1st through 98th ceremony (March 15, 2026) | Sunrise (Unique and Artistic Production) excluded. Add each new winner after the ceremony every March and bump `version`. |
| `african-countries` | 54 UN member states | Western Sahara, Somaliland, dependencies excluded; "Congo" ambiguous. |
| `proteinogenic-amino-acids` | 22 (20 standard + selenocysteine + pyrrolysine) | Non-proteinogenic amino acids and cystine excluded; 3-letter codes accepted, 1-letter codes not; Asx/Glx/Xle ambiguous. |
| `beatles-albums` | 13 studio albums | Includes Magical Mystery Tour and Yellow Submarine. The White Album counts as The Beatles. |
| `birthstones` | 21 modern U.S. birthstones | Combines the Jewelers of America list with GIA alternatives, including bloodstone and sardonyx. |
| `canadian-provinces-territories` | 10 provinces and 3 territories | Accept Canada Post codes, PEI, NWT and the former name Newfoundland. |
| `chinese-zodiac` | 12 animals | Goat, Sheep and Ram share a sign. Cat belongs to another tradition. |
| `constellations` | 88 IAU constellations | Accept Latin and English names. Clarify shared names such as Bear. Exclude asterisms like the Big Dipper. |
| `crayola-24` | 25 names from the standard U.S. box | Dandelion replaced Bluetiful in 2026; both count. Green Yellow and Yellow Green are different crayons. |
| `eu-members` | 27 EU members in December 2026 | Membership in the euro area or Schengen alone does not qualify. |
| `greek-alphabet` | 24 modern letters | Spell out the names in English. |
| `nba-teams` | 30 teams in 2026–27 | Accept nicknames and team codes. Clarify Los Angeles and New York City. |
| `paris-2024-sports` | 48 disciplines and 6 additional sport names | Covers all 32 sports. An event can identify a discipline. Ask for clarification when several fit. |
| `pixar-features` | 31 features through Toy Story 5 | Includes streaming releases. Excludes shorts and specials. Clarify Monsters. |
| `spelling-alphabet` | 26 NATO code words | Accept Alfa and Juliett as well as Alpha and Juliet. Exclude single letters. |
| `summer-olympic-hosts` | 23 main host cities through Paris 2024 | Count each city once. Exclude cities that only staged individual events. |
| `taylor-swift-albums` | 12 original studio albums through December 2026 | Reissues and Taylor's Versions map to the originals. Exclude EPs, live albums and singles. |

## Content status (2026-12-11)

Two independent model reviewers checked each of the original seven banks.
For each of the 14 new banks, a second model agent checked the author's
work against the sources. The table follows `npm run validate:content -- --summary`.
The five tier counts run from Familiar through Exceptional.

| Question | Answers | Aliases | Ambiguous terms | Tiers F/L/U/O/E |
|---|---:|---:|---:|---|
| african-countries | 54 | 140 | 1 | 7/20/19/6/2 |
| beatles-albums | 13 | 38 | 0 | 4/4/2/2/1 |
| best-picture-winners | 98 | 61 | 0 | 12/30/30/21/5 |
| birthstones | 21 | 17 | 0 | 4/5/5/5/2 |
| canadian-provinces-territories | 13 | 53 | 0 | 3/2/4/3/1 |
| chemical-elements | 118 | 148 | 0 | 13/20/29/35/21 |
| chinese-zodiac | 12 | 11 | 0 | 3/3/3/2/1 |
| constellations | 88 | 139 | 10 | 10/20/26/22/10 |
| crayola-24 | 25 | 14 | 0 | 5/5/7/6/2 |
| eu-members | 27 | 60 | 0 | 4/7/7/6/3 |
| greek-alphabet | 24 | 6 | 0 | 6/5/7/4/2 |
| nba-teams | 30 | 145 | 9 | 6/7/8/6/3 |
| paris-2024-sports | 54 | 182 | 26 | 7/14/18/10/5 |
| pixar-features | 31 | 78 | 1 | 5/8/8/7/3 |
| proteinogenic-amino-acids | 22 | 52 | 3 | 5/6/6/4/1 |
| shakespeare-plays | 40 | 366 | 28 | 8/8/11/9/4 |
| spelling-alphabet | 26 | 7 | 0 | 4/7/8/5/2 |
| summer-olympic-hosts | 23 | 60 | 0 | 5/6/6/3/3 |
| taylor-swift-albums | 12 | 81 | 2 | 3/3/3/2/1 |
| us-presidents | 45 | 126 | 6 | 10/12/10/9/4 |
| us-states | 50 | 63 | 2 | 9/12/14/11/4 |
| **Total** | **826** | **1,847** | **88** | **133/204/231/178/80** |

Every file is marked `reviewed` and `complete`. The `reviewedBy` field
identifies the model review and the pending human spot-check.

### Human review queue (what to look at first)

Start with the new categories. Each file also has suggestions in `review.notes`.

- Check the sport and discipline scores for Paris 2024. Try entering individual
  events, especially relays, to check where a hint is more helpful than a score.
- Try team codes, fan shorthand for albums and numbered film titles. Check
  recent NBA, EU, Pixar, Taylor Swift and Olympic records when updating the lists.
- Check everyday names for constellations, signs, birthstones and crayon colors.
  Look for cases where two players would reasonably expect different matches.
- Compare how easy it is to find a high-scoring answer in a 12-answer bank
  and an 88-answer bank. All tiers are estimates pending real play data.

For the original seven categories, the outstanding checks are below.

- **chemical-elements**: judgment-call tiers (chromium and cobalt at
  less-obvious; rhodium, osmium, francium, neptunium, americium, californium,
  curium at uncommon). Try “flourine” and check the correction to Fluorine.
- **us-states**: Georgia and Ohio at familiar; Mississippi at uncommon;
  Wyoming, the Dakotas and Delaware as exceptional; the aliases "New York State"
  and the okina spelling of Hawaii.
- **us-presidents**: the reviewers read "no other initials" as covering bare
  initialisms only and therefore accept initial-plus-surname forms (U. S. Grant,
  H. W. Bush, W. Bush); seven tiers that depart from the brief's example lists
  (Monroe, Wilson, Tyler, Polk, Fillmore, Pierce, Chester A. Arthur); Lyndon B.
  Johnson kept at uncommon.
- **shakespeare-plays**: Troilus and Cressida on the uncommon/obscure border;
  common misspellings accepted as aliases (Julius Ceasar, Twelvth Night, Romeo
  and Juliette).
- **best-picture-winners**: five tiers moved from less-obvious to uncommon to
  hold the band size (Spotlight, The English Patient, Crash, Nomadland, CODA);
  the honoring-year convention for Casablanca, Crash and The Hurt Locker; the
  98th winner, One Battle After Another, was added by the maintainer on
  2026-12-10 after verification against oscars.org.
- **african-countries**: the UN member-states page refuses automated fetches,
  so confirm the 54 in a browser once; the 2026 capital notes for Equatorial
  Guinea, Sudan and Egypt; colonial-era names (Belgian Congo, Congo Free State)
  are accepted as aliases for the Democratic Republic of the Congo, which is
  generous but unambiguous.
- **proteinogenic-amino-acids**: selenocysteine at obscure rather than
  exceptional; alanine (familiar) versus phenylalanine (less-obvious).
- **From the player-experience critique** (a model played three full games):
  Chad and Niger at uncommon while Tanzania and Madagascar are less obvious;
  Alabama at uncommon while Georgia and Ohio are familiar. Try the amino-acid
  round with a general audience. It was particularly difficult in the critique.
- **Spelling**. Check correction labels on “Forest Gump”, “Oppenhiemer”,
  “Mcbeth”, “Oxigen” and “Barak Obama”. Record genuine out-of-scope terms
  that get unwanted credit and add them to the relevant `typoExclusions`.

## Customizing the teacher kit

**For one class**, open `teacher-kit/Offbeat Teacher Kit.html` in a browser.
No build tools are required. Save a separate text file per unit and keep an
original copy. Review all accepted answers together with the teacher. Check
for plausible alternative names, abbreviations and spellings. The exported
game contains the answer key. Share only the student HTML for practice.

**To prefill a kit for a teacher**, edit `classroom/example.txt` in a private
copy of the project. Start with `# Title: Unit name` and include at least seven
lines of `Question | Answer`. Add further alternatives after more pipes. Use
question-first order or copy in a draft saved by the teacher kit. The teacher can also supply a saved
lesson with **Open lesson**. Keep real class files outside version control.

**To prefill a kit with a whole course**, keep one saved lesson per unit in a
folder outside the project and run `npm run build:pack` (see the README). The
pack's `teacher/Offbeat Teacher Kit.html` then opens on those lessons as
question banks instead of the example.

**To change the kit itself**, the editor lives in `classroom/editor.html`,
`editor.css` and `editor.ts`. `lesson.ts` parses rows, checks answers and
generates question files. `export.ts` handles editable drafts and encodes
lesson JSON for the browser. `pack.ts` holds what the kit and the pack builder
share. Keep pasted text in text nodes and escape literal less-than signs in
embedded JSON. The guide in the editor and the printable HTML are generated
from `docs/TEACHER_HANDOFF.md` by a renderer that knows only headings,
paragraphs, flat lists, fenced blocks without blank lines, bold and inline code.

**Ratings, notes and question banks** are for the teacher and are built so they
cannot reach a student:

- `parseLesson` returns `details` next to `questions`: one entry per
  question with its id, its line in the text it was given, its difficulty
  (`easy`, `medium`, `hard` or `null`) and its note. A question object never
  carries any of this, and `makeGame` only takes questions, so a student game
  is byte-identical with and without ratings and notes. The tests assert it.
- A rating is a tag (`[easy]`, `[medium]` or `[hard]` at the start of a row,
  or alone in a cell of a `|` or tab row) or the cell under a header cell named
  `Difficulty` or `Level`. A note is the run of `#` lines directly above a
  row. The question is always read from the row with its tags taken out, so its
  id does not depend on the rating.
- A rating anywhere else is not read, and the parser warns instead of staying
  silent, because the word would reach students: a correctly spelled tag after
  a question or an answer, a misspelled tag in a cell of its own, a level in
  other brackets at the start of a row (`(hard)`), a tag alone on a line or
  in front of a `#` line, a header cell that only resembles a rating column
  (`Difficulty level`, `Rating`) or a second rating column, and a row whose
  last accepted answer, after another one, is graded as easy, medium or hard
  (so `(hard)` and `Hard.` count). These are warnings, so a lesson that really
  accepts "hard" still builds; list such an answer before another one to
  silence the last warning. They do not depend on a row's rating, so rating a
  row from the kit never hides one.
- More of the same since review round 3. A misspelled tag is a level with one
  slip in it (a letter left out, added or replaced, or two neighbours swapped)
  or one of the words in `LOOKALIKES`; `[Gas]` and `[Day]` are two slips
  away and stay silent. In a term-first lesson the start of the definition is
  checked too, because that is what students read. A level written as a label
  in front of the question of a `|` or tab row (`Hard: Question | answer`)
  warns, and so does one in front of the definition of a term-first row; the
  colon row `Hard: answer` is a question and its answer, and no colon row is
  checked for a label. A colon row given its rating after a `|`
  (`Question: answer | easy`) is one question with the answer "easy". The
  message says so and offers the row as it may have been meant, with the
  rating where the lesson's Difficulty column stands; it is an offer because
  the word can be the answer (`Translate: fácil | easy`). A place other than
  the question's that holds a level in three rows or more and in at least half
  of the questions is a rating column that is not read (a name such as Diff,
  or no header row): its rows join the "accept easy, medium or hard" warning,
  each row once. In a term-first lesson that includes the place in front of
  the term. A note typed after `#` on the row's own line is part of a cell and
  warns, once for a row: in an answer (`Question | answer # note`), in an
  excluded answer (`!photon # common slip`, which then no longer excludes
  "photon"), or behind the end mark of the question (`Question? # note |
  answer`). `C# minor`, `Track #1` and a `#` inside the question's sentence
  (`the sign # on a keypad`) do not match. All of these are worked out from
  the row without its tags, so `setDifficulty` never brings or removes one.
- Since review round 4, `[unrated]` and `[not rated]` (`UNRATED`; in any case,
  with spaces inside the brackets) count as well. A teacher types one where a
  tag goes, on a row that needs none. `lookalike` quotes it in the three
  places where it quotes a misspelled tag: at the start of a row, at the start
  of a term-first definition and alone in a cell. The message then ends with
  "A row without a tag is unrated, so take it out." instead of the advice to
  use a tag. It is a warning, never an error, and it does not depend on the
  row's rating. `[unrate]`, `(unrated)` and the bare word stay silent.
- A header row is recognised with a misnamed rating column or a notes column
  (`Notes`, `Comments`, `Remarks`) in any place: `Question | Rating | Answer`
  is a header, never a question. Nothing is read from such a column. After the
  question its cells are more accepted answers, which is a warning (for a
  rating column also on each row that holds a level there). At or before the
  question every row below would be misread, which is an error and the first
  message of the lesson.
- The header test knows Question or Prompt with Answer and Term or Word with
  Definition or Meaning, each also in the plural, and Front with Back and Q
  with A. A first row of three or more cells that names a `Difficulty` or
  `Level` column next to other names (`Question | Difficulty | Answer 1`) is
  no header: it is read as a question, and `findHeader`, `setDifficulty` and
  `ratingColumn` treat it as one. When the rows below keep ratings in that
  place, `parseLesson` reports the row of names as an error, pushed first,
  because every such rating would be an accepted answer. That takes a column:
  more than half of the cells filled in that place are graded as easy, medium
  or hard (`(easy)` and `Easy.` count, a cell that starts with `!` does not).
  A word list whose first row accepts "level" above one row that accepts
  "hard" is a lesson as it should be. The cells are counted in the rows
  without their tags, so the error never comes or goes with a rating. A
  bracketed level in a cell of its own in that place is a tag, which is read
  as a rating wherever it stands: then only the row of names is misread, and
  the same sentence is a warning.
- Three warnings are about the rating's own place and come and go with it, so
  `setDifficulty` can add or remove them: a mark between a tag and its
  question (`[hard]: Question`; a colon, a comma, a semicolon or a closing
  bracket right after the tag, a dash or a full stop only with a space after
  it; the kit writes the same shape when it rates a row that already starts
  with a dash), an unrated tab row whose question starts with `#` (next
  point), and the warning about a row of unknown column names above bracketed
  ratings (previous point).
- A line that starts with `#` is a comment, with one exception: in a table
  whose first column is Difficulty, a line that starts with a tab and has two
  more cells is an unrated row, as a spreadsheet pastes it, even when its
  question starts with `#`. A note typed into the Question column looks the
  same, so the parser warns how it read the line. `ratingColumn(text)` tells
  the kit where a lesson keeps its ratings, for the help by the lesson box.
- A note is the text of its `#` lines. A bare `#` line, and a line that only
  draws a rule such as `# ----` or `# * * *` (`RULE_LINE`: dashes, `=`, `*`,
  `_`, `~`, `#`, full stops and bullets), is spacing: dropped at either end of
  the note and a blank line inside it. A line of other marks says something
  about the question and is kept (`# ??`, `# ✓`). A note without text is no
  note.
- An accepted answer and a word behind `!` are read without the characters
  that do not show (`visible` and `clean`; review round 4). The game grades
  each of them as a space, so an answer pasted as "pho", a soft hyphen and
  "ton" accepted only "pho ton" and refused "photon", and nothing on the page
  told the two apart. Controls and format characters (the Unicode categories
  Cc and Cf: a soft hyphen, a zero-width space, a byte-order mark, a direction
  mark) are left out. A line break inside a cell (U+000B, U+000C, U+0085,
  U+2028 or U+2029), with the plain spaces around it, is read as one space.
  U+200C and U+200D stay between two characters outside ASCII, and the tag
  characters U+E0020 to U+E007F stay after one: there they belong to a script
  or to an emoji. A cell that holds nothing else is an empty cell. In a
  term-first lesson the term is the answer, so the term is cleaned and the
  definition is not. Every reading of an answer goes through
  `splitRow(line, column, question)`, which cleans each field but the
  question, so the check for a repeated answer, the length and letter checks,
  the warnings and the answer key all see the answer as it is graded. Only
  what is read changes. The lesson text, the question, a note, a tag, a column
  name and other space characters such as U+00A0 stay as typed, there is no
  message, and `setDifficulty` leaves the characters where they are. A lesson
  whose answers hold none of these characters is read exactly as before.
- `parseLesson(text, reverse, date, firstLine)` counts the lines of its
  messages from `firstLine`. The pack builder passes the number of title lines
  that `readDraft` took off, so a message names the line of the lesson file.
  `details[i].line` is always the line in `text`, which `setDifficulty` takes.
- `setDifficulty(text, line, level)` rewrites one row and nothing else. It
  shares its helpers with the parser, so the two cannot disagree about what a
  tag or the Difficulty column is. It returns the text unchanged when the row
  cannot be rated safely, so callers read the rating back from `parseLesson`.
- A Difficulty column placed after the answers limits how many answers a row
  can have, because one more answer would sit in that column. Put it first when
  rows differ in length. In a lesson with the column, the words easy, medium
  and hard in any other cell are ordinary accepted answers.
- In the kit, **Answer key** is the audit view (`#summary`, `#problems`,
  `#filters`, one `#rate-N` list and one Edit row button per question in
  `<ol id="key">`). With a pack in its bundle, `#banks` lists the question
  banks, each bank's draft is kept in memory, and `combineBanks` rebuilds the
  cumulative review in the browser with the same checks the builder runs.
- Things in `editor.ts` that are easy to break. A rating is typed into the
  lesson box with `execCommand('insertText')` where the pointer is a mouse, so
  it joins the box's undo history; on a touch screen it uses `setRangeText`,
  which does not open the keyboard. `render` and `rate` keep the control in
  use at the same place on the screen when something above it changes height.
  A row re-rated out of the chosen filter stays listed (`kept`) until a filter
  is chosen again, because a closed list fires a change on every arrow key.
  The filters are laid out, invisibly, before anything is rated, so the first
  rating does not move the list. A bank is Edited when `tidyRows` of its text
  differs from the pack's (spacing and an empty last cell are no edit), and
  not saved until **Save lesson** or **Open lesson** has put that text in a
  file; `beforeunload` asks only for banks, never for a lesson outside a pack.
  Under 930 px the answer key is part of the page instead of a scrolling box.
  The two view buttons sit at the right edge of their column, the one edge
  that stays put when the columns change width, so the button just used is
  still under the pointer. Where the page does move under the pointer (Edit
  row, choosing a bank, a view change), `moved` makes the capture listeners at
  the end of the file swallow the rest of a double-click; a new click chain
  (`detail` 1) resets it. `filter` is the teacher's choice and `active()`
  what the list shows: a filter waits through a bank with nothing rated, and a
  lesson that gets its first rating while open starts at All. **Back to
  question N** (`#back`) remembers the question's id and line, so it finds a
  question that was reworded, and marks the row it returns to with the class
  `returned`, which the next `render` drops with the list. In a pack's kit the
  file input takes several files (`openMany`); one file still goes through
  `openInPack`. `findBank` takes the mark of a second copy off a file name
  (`COPY_MARK`: `name (1).txt`, `name - Copy.txt`) before it compares it with
  a bank's. A filter and the two step buttons keep their place through
  `inPlace`: under 930 px hiding rows, or stepping to a shorter list, shortens
  the page, so the list is given the height that is missing as `--hold`,
  which `editor.css` reads in the narrow layout only, until the next filter,
  step or lesson. The head of the key counts a row as missing (`#problem`)
  only when no listed question comes from its line; the message about a row
  of unknown column names is about a row that is listed, so the head shows
  that message instead. `paintHead` repeats the bank's mark at the head of
  its answer key; call it wherever the open bank is painted. A bank of the
  pack is read with the pack's date (`readLesson`, `KitPack.date`), which
  makes its downloaded game byte-identical to the pack's student file while
  its questions and answers are unchanged; any other lesson is dated today.
  `staleIndex` words what the pack's index page still shows after a download.
  Since review round 4 `keyRow` writes the parts of a question into the page
  in the order they are seen at every width: the question, the accepted
  answers, the words never credited, the Difficulty list with **Edit row**
  (`.tools`) and the note last. So what is read aloud, what Tab reaches and
  what is seen keep one order. Where the list has room beside the answers,
  `editor.css` names a grid place only for the question, `.accepted` and
  `.tools`; every other part follows in the order of the page, so a new part
  goes into the page where it should be seen. The line a re-rated row gets
  (`.moved`) is put right after `.tools`, above the note. `IN_PACK` is the
  sentence that stands under **Question banks** while there is nothing else
  to say there; it ends by telling a teacher who comes back to open the saved
  lessons with **Open lesson**. A notice about the review or about opened
  files takes its place, and `resetNotes` brings it back with the next bank,
  filter, rating or edit. `check-lesson-pack.ts` holds it word for word.
- The kit never writes to disk on its own. An edit made in a pack's kit lasts
  only once **Save lesson** has replaced the lesson file and the pack is built
  again; until then `answer-key.html` and `question-bank.csv` show the pack
  as built, and `student/index.html` keeps its titles and question counts.

**The pack's teacher files** come from `answerKey` and `questionBankCsv` in
`scripts/build-lesson-pack.ts`. The answer key is a static page with no
script. Each bank is a real table that turns into one card per question under
720 px, so its cells carry explicit ARIA roles; the Note column is left out of
a pack without notes; a rating is always a word. Its print rules repeat the
table head on every page and keep a row on one page. Two things are special
in a pack with notes, which says so with the class `noted` on `main` (review
round 4). On a screen where its rows are not cards, the Note column gets more
room: a third of the table in a window 1280 px wide, where it had 22.7%, and
19.5% at 721 px, where it had 13.6%, because the No. and Difficulty columns
keep their widths. That rule is written for
`not screen and (max-width:720px)`, the exact opposite of the card layout's
condition, because Chromium matched `min-width:720.01px` in a window 720 px
wide. On paper a note stands under its row, across the table: the cells
of the row float side by side inside the one cell the browser makes for a
row whose cells are no table cells, and the note clears them, so the table
is still a table and its head still repeats. The four heads are a flex row
with the widths of the cells under them and may wrap (round 4b). Where the
paper leaves less than about 508 px between its margins, such as A5, half
letter or A4 enlarged to about 136% and more, the head "Accepted answers"
takes two lines inside its column, and the rule under the four heads stays
level. Before, that head stayed on one line and, below about 492 px, ran
under the next head, which cut it off. Below about 375 px, such as A4
enlarged to about 185% or A5 to about 120%, the column is narrower than the
word "Accepted", and that head is still cut. The page then has one checkbox,
**Print without notes**. Nothing reads it but one print rule,
`main:has(#without-notes:checked) td.note{display:none}`, which stands in a
rule of its own: a browser that does not know `:has()` drops that rule alone
and prints the notes. A pack without notes has neither the class nor the
box. Measured with Chromium's `page.pdf()` on a made-up pack of 11 lessons
with 14 questions each and a note of three lines (209 characters on average)
on every question: 56 pages on A4 and 56 on Letter with the note in a column
of its own, as it was printed before; 25 and 29 with the note under its row;
14 and 15 with **Print without notes** ticked. The same pack without any
note takes 15 and 16 pages, before and after. On small paper the head of two
lines costs pages, because it stands on every page and a row is never split:
the pack takes 59 pages on A5 and 67 on half letter, where it took 57 and 57
with the head cut off, and 30 and 34 without the notes, where it took 29 and
34 (round 4b). The spreadsheet is UTF-8
with a byte-order mark and CRLF row ends, which is what spreadsheet programs
expect. A cell with a comma or a quote is quoted. No cell holds a line
break: the lines of a note are joined with ` / ` and a blank line between
them is dropped, so the file can be sorted, filtered and read line by line,
while the answer key keeps showing a note line by line. Answers in one cell
are joined with ` | `, the one character an answer cannot contain. A cell that
starts with `=`, `+`, `-` or `@`, also after spaces, and is not a plain
number gets a leading apostrophe, so a spreadsheet shows it as text instead of
running it as a formula; so does a cell that starts with a tab or a carriage
return. The apostrophe is part of the cell's text in the file. A cell made
only of digits and signs is left as written, so a spreadsheet may show `1/2`
as a date or `007` as 7; the guide says so and points to the answer key,
which shows every answer as written. `manifest.json` lists each lesson's
difficulty counts and every file of the pack but itself with the SHA-256 of
its bytes. Since round 4 that includes each file under `teacher/notes`, the
ones in a folder too: a notes file can be of any kind, so it is hashed as the
bytes that were copied and never read as text. It can be of any size as well:
`sha256File` reads it a megabyte at a time, because Node reads no file over
2 GiB in one piece (round 4b). Notes that are one file and no folder are
copied as that file and listed as `teacher/notes`. The file name
`index` is reserved for the student index page, so a lesson titled Index is
written as `index-2.html`. That page wraps a title that is one long word
(`h1,a.game{overflow-wrap:anywhere}` in `PAGE_STYLE`), so it does not scroll
sideways on a phone. The answer key wraps its heading by the same rule, and
since round 4 a bank's heading, its counts line and the contents list as well
(`section h2,.contents li,.counts{overflow-wrap:anywhere}` in `KEY_STYLE`),
so a lesson title that is one very long word no longer makes it wider than a
phone. The builder hands the pack's date to
`buildKit` in its `KitPack`, and `buildKit` refuses a pack without one. The level names, the plural helper and the title
rule that the kit, the builder and the checks share are in `classroom/pack.ts`.

Run `npm ci` once and install Chromium with `npx playwright install chromium`
if needed for tests. Run `npm run check`, `npm run test:teacher` and
`npm run test:e2e`. The offline test rebuilds the kit with the current example.
To rebuild without tests use `npm run build:teacher`. Open the output, export and play a new student game.
`Teacher Guide.html` is the printable reference.

Classroom mode is set at build time by `scripts/build-teacher-kit.ts`.
Only the supplied questions reach the student bundle. Every accepted answer
uses the existing 100-point tier. Controls, typo rules and the clock are
shared with practice. Each lesson has a separate browser save key based on
the title and playable content. The sandboxed preview has no persistent save.
Its frame in `classroom/editor.html` is sandboxed with `allow-scripts` and
`allow-forms` and with nothing else. `allow-forms` lets the game's answer
form fire its submit event, which is how the game takes an answer.
`allow-same-origin` must stay out: script in the preview could then reach
the kit page and what it keeps. A test in `tests/classroom/pack.test.ts`
holds the frame to these two tokens.
No student work is transmitted. Avoid using this for graded assessments.
Numeric punctuation, signs and case can be ignored by the normalizer, so ask
for words when those distinctions matter.

## Verification summary (2026-12-13, teacher kit)

The build and both test suites were rerun with all 21 categories. Contrast,
accessibility, performance and layer measurements are from the dive build.
The layout checks also cover the expanded categories and typo feedback.

| Check | Result |
|---|---|
| `npm run validate:content -- --summary` | 21 files passed, 825 answers, 1,840 aliases, 88 ambiguous terms, no warnings |
| `npm run typecheck` | clean |
| `npm test` | 708 tests passed in 20 files (457 engine, 59 content, 165 interface, 27 classroom). |
| `npm run test:teacher` | Offline Chromium passed the preview, malformed row, term-first import, text round trip, HTML download, all seven rounds, typo, reload, 700-point recap and title privacy checks. |
| `npm run build` | About 503 kB JS and 46 kB CSS. The practice bundle still triggers Vite's 500 kB size advisory. Classroom games omit the general question bank. |
| `npm run test:e2e` | 40 tests on desktop Chromium and Pixel 7 emulation. 74 passed, 6 phone-only checks skipped on desktop. Checks include credit, original spelling, corrected title, reload, recap and rejected near misses. |
| Content-editing workflow | a tier/points/alias edit validates; a wrong points value and an alias collision are rejected with precise messages |
| Contrast | All 68 token pairs passed in each scheme. Across the three timer bands, the minimum measured contrast for Bobbin's silhouette was 3.02:1 in light mode and 3.30:1 in dark mode. |
| Layout | The profile and both actions fit at 320x568. Review round 4 checked the original 427 labels and long echoes. Eight viewport sizes covered the 14 new prompts, 398 labels and 48 hints. At six sizes, all 288 live retries and 84 recap rows passed. Very short screens can still require vertical scrolling with long echoes. |
| Accessibility | Checked 796 visible labels and rewards over eight viewport sizes, both schemes and both motion preferences. Minimum rendered contrast was 14.72:1 for zone names, 6.99:1 for depths and 7.08:1 for rewards. Focus checks passed, all measured targets were at least 44×44 px and reduced motion left no running animations. |
| Performance | Production build, Pixel 7 emulation, 4x CPU throttling. Over two games (334 s including 14 landings), 478 of 18,589 frames exceeded 32 ms (2.57%, below the 5% limit). This run overlapped other tests and had some long frames during descents. The separate ten-landing run measured 23 of 2,993 (0.77%). No extra `DiveWindow` renders over three seconds of calm ticks and at most three infinite animations while typing. |
| Layers | A separate Chromium trace across ten landings peaked at 9.45 MB of reported GPU memory summed across active layers (1,069 snapshots). These are DevTools Protocol measurements. Manual Performance and Layers panel inspection and a physical Android test remain open. |
| Spelling | Checked corrected labels and original quotes at 14 viewport sizes. The narrowest tests covered 320x568 and 320x300. Very short windows can still scroll to show the dive. |
| Engine purity | The typo check runs locally, using pure TypeScript with no new dependencies, network requests, storage fields or timers. |

## Player-experience follow-ups (beyond the first version)

A model played the finished game as a casual player, an expert and an
adversary. These are its highest-impact suggestions, in rank order. None is a
defect against the brief; each is a product decision for the next iteration.

1. Implemented automatic correction with visible feedback for clear near
   misses. Short or tied candidates can block a correction. Test with real
   players to check where the spelling rules are too strict or too generous.
2. Teach after every zero round: show two accepted examples with their tiers on
   "Time's up", "Skipped" and "Not in our answer bank", and one rarer
   alternative after a hit.
3. The start button now reads **Play**. "Practice game" remains on the
   summary header and in the start details. The share title is still
   "Offbeat - Practice" (an engine change, the owner's decision). A future
   explanation could mention that each game draws seven of 21 categories.
4. Resolved by the dive: the summary constellation is gone. The summary's
   image is now the dive profile, where height is depth (points x 10 m).
5. Real but ineligible answers ("Puerto Rico", "Taurine") get "Not in our
   answer bank", which implies an incomplete list; a scope-based message
   ("not one of the 50 states") would be more honest.
6. Protect phone players from silent loss: consider auto-submitting whatever
   is typed when the clock hits zero, moving Skip further from Submit or asking
   for confirmation.
7. Ambiguity hints run to 20-30 words; one line plus tappable candidate chips
   would resolve them in a tap.
8. The share text has no link, legend or denominator (score out of 700), and
   different category draws make friends' glyph rows hard to compare.
   A shared daily set would allow direct comparisons.
9. A short ready beat before round 1 and after Play again, since the clock
   starts the instant the question appears.
10. Grading is generous and consistent where it counts (case, spacing,
    punctuation, trailing emoji, official and former names, ambiguity flow),
    which the critique singled out as the best part of the game.

## Known limitations of this version

- Browser-only prototype: the answer banks are bundled into the page and a
  player can read them in dev tools or edit their saved results. Fine for
  friends, not for a competitive leaderboard. Before a leaderboard, move
  matching, scoring and attempt storage to a server (the engine is already
  written to run there).
- One saved game per browser. A second tab follows the newest
  game and the furthest round; two tabs that answer the same round at the same
  moment can differ until the next one.
- Progress and results live in the device's localStorage. Clearing site data or
  switching devices loses them.
- Tier assignments are editorial estimates, not measured frequencies. Recording
  which canonical answers players actually give is the natural next data source.
- The classroom tool is separate from general practice. Daily mode, a
  built-in editor for the public bank and server-side accounts are outside this release.

## Toolchain notes

- On Windows, a portable Node (for example under `%LOCALAPPDATA%\Programs\nodejs`)
  is often not on the PATH. Either add its folder to the user PATH once or prefix
  commands: PowerShell `$env:Path = "<node folder>;$env:Path"`, Git Bash
  `export PATH="<node folder>:$PATH"`.
- Playwright keeps its browsers in a per-user cache. Install Chromium once with
  `npx playwright install chromium`.
- Vite 8 refuses to start a second `vite preview` of the same project (a
  "command lock" message). The end-to-end web server passes `--bypass-lock`;
  if you start a preview yourself, stop it before `npm run test:e2e` or expect
  that message.
- The test stack (Vitest 5, jsdom 31) needs Node 22.22.2, 24.15 or 26, or a newer release of those; `package.json`
  declares `engines` accordingly.
