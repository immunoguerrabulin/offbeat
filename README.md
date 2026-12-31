# Offbeat

An open-ended trivia game that rewards the less obvious answer.

Each game draws seven distinct categories from a pool of 21. You might get
Pixar films, NBA teams, constellations or Crayola colors. Categories can
repeat between games. Each round gives you 25 seconds to type one answer
to a prompt such as "Name a chemical element." Rarer answers earn more points.

| Tier | Points |
|---|---:|
| Familiar | 10 |
| Less obvious | 30 |
| Uncommon | 50 |
| Obscure | 75 |
| Exceptional | 100 |

Small spelling mistakes can earn full points. For example, if you type
“Oxigen”, the result shows “Typo corrected” with your spelling and Oxygen.
A recognized nickname or alternate spelling needs no correction. A term
like “Bush” prompts you to clarify while the clock keeps running.

Skipping, running out of time or giving an unrecognized answer earns zero.
After seven rounds you get a total, a recap including any corrections and
a spoiler-free result you can copy and share.

Use **Home** during play or on the results screen to return to the welcome page.
Your game stays saved: choose **Resume game** or **View last results** to return.
An active round keeps its original timer while you are on the welcome page.

## Study your own questions

Open [Study](https://immunoguerrabulin.github.io/offbeat/study/) from the welcome
page to build personal question sets and practise without a timer. Choose
**Create a set**, add questions and answers, and **Save set**. You can also paste
two spreadsheet columns or lines written as `Question | Answer`; a single
complete card is enough to start. Each set can contain up to 200 questions.

Choose **Study all**, try recalling an answer (typing is optional), then select
**Show answer**. Compare it yourself and choose **Got it** or **Study again**.
**Review difficult** revisits the cards marked Study again. Editing a question
or its answer resets that card's review status. This mode uses self-assessment,
with no automatic grading, timer or score.

Sets and review progress stay in the current browser; questions are not uploaded.
**Download** saves a portable JSON copy, and **Import a set** adds that copy
without replacing existing sets. Keep downloads as backups: clearing browser
data removes saved sets, and another browser or device has its own library.
If browser storage is unavailable, studying still works for the current visit
and the page asks you to download your work. **Back to my sets** leaves a
session; **Offbeat home** returns to the welcome screen.

The timed trivia game, generic Teacher Kit and separate Earth and Space Science
games remain available. Personal study sets are independent of those games.

## The dive

The interface is a dive. Bobbin, a small brass bathysphere, hangs on a cable
from a support ship, and every point you score lets him down 10 metres, so a
perfect game reaches 7,000 m. The camera stays on him while the water scrolls
past: a Familiar answer is a visible nudge, an Exceptional one sweeps a whole
window of water by, with speed streaks, a swing on the cable, sonar rings (one
per tier step) and a cheer. The water darkens through five zones (The Shallows,
The Gloaming, Lantern Dark, The Quiet, The Trench), landmarks sit at their true
depths, and his cabin lamp comes on at 1,000 m. The HUD shows the round, the
score, the depth with its zone, and a seven-slot dive log; Bobbin watches the
answer box while you type and reacts when the clock runs low. Pressing Next
mid-descent never cuts a dive short: it finishes in the next round's window.
The game ends on a dive card (the depth, "You reached Lantern Dark", a title,
how far the next zone lies and, when one would have been enough, the single
answer that would have reached it) with the whole dive drawn as a profile. With
reduced motion everything is shown in its finished state. The design contract
is `docs/UI_BRIEF.md`.

## Make a game for a class

Open the [Teacher Kit](https://immunoguerrabulin.github.io/offbeat/teacher-kit/)
to make a game in your browser, or
[download the offline ZIP](https://immunoguerrabulin.github.io/offbeat/teacher-kit/offbeat-teacher-kit.zip),
unzip it and open `Offbeat Teacher Kit.html`. You can also
[try the sample game](https://immunoguerrabulin.github.io/offbeat/teacher-kit/sample.html).
The public kit starts with a generic Shapes and Angles example. It does not
include class lesson plans; lessons you enter stay in your browser.
To build the offline kit yourself, run `npm run build:teacher`.
Replace the sample with questions and answers or paste a vocabulary table.
Use **Answer key** to review the full list, then **Download game** to create a
standalone HTML file for students. **Save lesson** keeps an editable text copy.
The [teacher handoff](docs/TEACHER_HANDOFF.md) includes a template and an
optional prompt for adapting lesson notes.

**Answer key** is also where a lesson is audited. It lists every question with
its accepted answers, its never-credited words, a difficulty rating and a note,
counts the easy, medium, hard and unrated questions, and can show one rating at
a time. Start a row with `[easy]`, `[medium]` or `[hard]` to rate it, or keep a
`Difficulty` column in a table that has a header row. A `#` line directly above
a row is a note about that question. Changing a rating in the list rewrites the
row in the lesson, **Edit row** jumps to the row, and **Back to question**
returns to the list. Ratings and notes are for the teacher: **Save lesson**
keeps them, and they are never written into a student game, which is the same
file with and without them. The kit warns when a rating sits where it is not
read (a misspelled tag, a tag after an answer or followed by a colon, a label
such as `Hard:` in front of a question, or easy, medium or hard under a column
with another name or without one) and when a Notes column or a note typed
after `#` on the row itself would be read as part of the question or of an
answer, because students would see it or could type it for credit. A table
that names a `Difficulty` column next to column names the kit does not know
has its row of names read as a question. That is an error when more than half
of the cells under `Difficulty` hold easy, medium or hard, because those
ratings would be accepted as answers, and a warning when they hold
`[easy]`, `[medium]` or `[hard]`, which are read as ratings wherever they
stand. Both messages say how to name the columns. The kit says above the list
when a row could not be read.

Class games use only the teacher's questions. Each round gives 25 seconds
and 100 points for any accepted answer, including a recognized typo, so the
maximum is 700. Start a cell with `!` to name a near miss that must never earn
credit, for example `proton | !photon`. The answer key is in the file and there
is no grade reporting. Use it for practice. The general game retains its
regular 21 categories and five scoring tiers.

From a source checkout, run `npm ci` and `npm run build:teacher` to recreate
the kit. See [customizing the kit](docs/DEVELOPER_NOTES.md#customizing-the-teacher-kit)
for how to change the example lesson and package it for a teacher.

## Build a lesson pack

### Earth and Space Science

The separate [Earth and Space Science games](https://immunoguerrabulin.github.io/offbeat/earth-space/)
offer eleven unit question banks and a cumulative review. They use short practice
questions aligned with the course's unit topics. The public question banks are in
`classroom/question-banks/earth-space/`; source lesson-plan PDFs and teaching
activities are not included. The main practice game and the online and downloadable
Teacher Kit retain their general-purpose content.

Run `npm run build:earth-space` after the site build to generate this section.

### Your own lesson pack

A lesson pack turns a folder of saved lessons into a set of offline files for one
subject. Keep that folder outside this project, and never under `src/`, whose
question files are bundled into the public game.

```sh
npm run build:pack -- path/to/my-lessons --out path/to/my-pack
```

The folder holds lesson files in the kit's **Save lesson** format, each starting
with `# Title: ...`, plus an optional `pack.json`:

```json
{ "title": "Biology 1", "date": "2026-09-01",
  "lessons": ["unit-1.txt", "unit-2.txt"],
  "review": { "title": "Cumulative review" } }
```

The output has two folders. `student/` holds an `index.html` that lists every
lesson by title, one game per lesson and a cumulative review drawn from all of
them. `teacher/` holds:

- `lessons/`, the editable lesson files;
- `Offbeat Teacher Kit.html`, which opens on the pack's question banks, and
  `Teacher Guide.html`;
- `answer-key.html`, a printable page with a contents list and one table per
  lesson: number, question, accepted answers and never-credited words,
  difficulty, and the note when the pack has any. Printed from the browser, it
  puts each note under its question; tick **Print without notes** on the page
  first to leave the notes off the paper;
- `question-bank.csv`, the same list for a spreadsheet, one row per question
  with the columns `bank`, `number`, `question`, `accepted_answers`,
  `never_credited`, `difficulty` and `note`. Answers in one cell are joined
  with ` | ` and the lines of a note with ` / `, so every cell stays on one
  line, and a cell that a spreadsheet would run as a formula starts with an
  apostrophe. A spreadsheet may show an answer made only of digits and
  signs in its own way (`1/2` as a date, `007` as 7); `answer-key.html` shows
  every answer exactly as written;
- `notes/`, a copy of anything in the lesson folder's optional `notes/` folder.

Give students only the `student/` folder. Ratings and notes reach the
`teacher/` files only. A `manifest.json` records each lesson's question, answer
and difficulty counts and each file's SHA-256 hash. The builder stops on any row
error, a question repeated across lessons, or an output folder it did not
create. With `--strict` it also stops on warnings. Its messages count lines as
the lesson file has them. No game is ever written as
`index.html`: a lesson titled Index becomes `index-2.html`.
`classroom/examples/sample-pack/` is a small working example: one lesson is
rated with row tags and has notes, the other uses a `Difficulty` column and
leaves a question unrated. `npm run test:teacher` builds and plays it offline.

### Review a pack's question banks

Open `teacher/Offbeat Teacher Kit.html` from the pack. Its **Question banks**
section has one button per lesson with the number of questions and how many are
easy, medium, hard and unrated. Choosing a bank shows every question with its
accepted answers, never-credited words, rating and note. From there you can
change a rating, jump to a row to edit it, and move to the next bank. Edits to
every bank are kept while the page is open. A changed bank is marked **Edited**
with **not saved** or **saved**, on its button and at the head of its answer
key, a bank with a row the game cannot use is marked **Needs fixing**, and the
browser asks before the page is left with edits that are not saved.

The kit file itself never changes, so an edit lasts only once it is saved:

1. **Save lesson** saves the bank under its own lesson file name. Put it in
   your lesson folder in place of the old file.
2. Run `npm run build:pack` again. That rewrites the games, the kit,
   `answer-key.html`, `question-bank.csv` and `manifest.json` together.

Without a rebuild, **Download game** and **Download review game** save a bank's
game and the cumulative review under the pack's own file names, to replace the
files in `student/`. Both carry the pack's date, so the game of a bank whose
questions and answers are unchanged is the pack's own file, byte for byte. The
answer key and the spreadsheet then still show the pack as it was built, and
so does `student/index.html`: the kit says so when a title or a number of
questions changed. A reopened kit also shows the pack as built; **Open
lesson** puts a saved lesson back into the bank with the same title or, when
the title was changed, the same file name, also when the browser or a file
manager named the copy `name (1).txt` or `name - Copy.txt`. Several saved
lessons can be opened at once, to carry on with a whole course.

## Run it

Requires Node 22.22.2 or newer (24.15 or newer, or 26, recommended; the test stack does not run
on Node 20). On Windows, see the toolchain notes in `docs/DEVELOPER_NOTES.md`
if a portable Node is not on your PATH. On Linux, the unit tests and
`npm run package:community` also need `zip` and `unzip`.

```sh
npm ci             # once, installs the exact versions in package-lock.json
npx playwright install chromium   # once, for the browser tests
npm run dev        # http://localhost:5173
```

Open the address on your phone (same Wi-Fi: `npm run dev -- --host`) or on the
desktop.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Development server with hot reload |
| `npm run build` | Type-check and build the production site into `dist/` |
| `npm run build:teacher` | Create the offline teacher kit, editable example, sample game and HTML guide in `teacher-kit/` |
| `npm run build:teacher-site` | After the site build, add the public Teacher Kit, generic sample, guide and audited offline ZIP under `dist/teacher-kit/` |
| `npm run build:earth-space` | After the site build, add the Earth and Space Science unit games and cumulative review under `dist/earth-space/` |
| `npm run build:pack -- <dir> --out <dir>` | Build a lesson pack (student index, games, cumulative review, teacher kit with the question banks, answer key page and spreadsheet) from a folder of lessons |
| `npm run test:teacher` | Rebuild the kit, import, rate, export and play a class game offline in Playwright Chromium, then build, audit and play the sample lesson pack |
| `npm run audit:release -- <dir>` | Scan an unpacked release for local paths, e-mail addresses and private markers |
| `npm run package:community -- --out <dir>` | From a clean, committed checkout, write the public source, site and teacher-kit archives, read both zips back, audit all three and write the checksums |
| `npm run preview` | Serve the production build on http://localhost:4173 |
| `npm test` | Unit tests: engine rules, content validation, interface adapter and components |
| `npm run test:e2e` | Playwright end-to-end tests against the production build |
| `npm run validate:content -- --summary` | Validate every question file and print the tier distribution |
| `npm run check` | Content validation, type-check and unit tests in one go |

## What is verified

- All 21 banks pass `npm run validate:content` with 826 answers, 1,847 aliases,
  88 ambiguous terms and no warnings.
- `npm test` runs 1299 unit tests in 27 files (457 engine tests including three
  independent adversarial suites, 83 content tests, 430 classroom tests, 66 tests
  of the release audit, 21 of the release zips, 36 personal-study model tests
  and 206 interface tests,
  among them the depth and carry helpers, the dive window's 220-node cap with
  every motion child mounted, and a check that a clock tick never re-renders
  the window). The classroom tests cover the lesson format, including ratings
  and notes, the warnings for a rating, a note or a notes column that is not
  read, the warning for `[unrated]`, the error for a Difficulty column next to
  unknown column names, answers that are read without the characters that do
  not show, re-rating a row without changing any other character of the
  lesson, and that a lesson's questions are identical with and without ratings
  and notes. They also cover the pack's spreadsheet, with every cell on one
  line, the markup of its answer key and the sandbox of the kit's preview
  frame. The release-audit tests cover a
  private marker on a line, in a file name, behind HTML, script and percent
  escapes, across lines and with other quotation marks, and that the report
  never prints one, nor do the lines the packaging script prints from it.
  One of them runs the packaging script as far as its first refusal, which
  names the folder as it was typed. One gives it a list that it cannot read,
  and one makes git fail under it and reads git's words through the same
  mask. The zip tests write a release zip with the machine's archiver and
  read it back: its entries are named from the top, and unpacked it gives
  the files of its folder byte for byte. An archive whose names start with
  `./`, which Windows Explorer shows as an empty folder, is refused, and so
  is one with a file less, a file more or a changed byte. A zip that fails
  is deleted again.
- `npm run test:teacher` opens the teacher kit from disk with the network off. It
  checks a malformed row, a term-first import, a saved and reopened lesson and a
  never-credit cell. It checks that an answer pasted with characters that do
  not show is listed without them while the lesson box keeps what was pasted,
  and that the two view buttons stay in place when one
  is used. It plays two rounds in the Student preview, with one answer sent
  with Submit and one with the Enter key, and sees each graded as right.
  It rates a question from the answer key, filters by rating,
  undoes a rating in the lesson box, jumps to a row and back to its question,
  which is then marked, checks that the Difficulty list comes before the note
  on a phone and stays beside the answers in a wide window,
  and confirms that the rating and a note survive saving and reopening while
  the downloaded game stays byte-identical. In a 40-question lesson it checks
  that a rating leaves the list where it was, that a double-click on Edit row
  does nothing more than a click, and that a row that cannot be read is
  reported above the list, while a row of unknown column names, which is
  listed, is not counted as missing. It then plays the downloaded game through seven rounds. Next it builds the sample lesson pack, confirms
  that no game carries another lesson's questions and that no student file
  carries a rating or a note, reads every rating and note back from
  `answer-key.html` and `question-bank.csv`, where no cell may hold a line
  break, checks that the manifest lists every file of the pack with the hash
  of its bytes, the copied notes included, that a notes file is hashed without
  being read whole, so that it may be larger than 2 GiB, and that notes that
  are one file are listed too, and plays a lesson in which a blocked near miss
  scores zero. It checks that the index and the answer key
  wrap a title that is one long word at 390 and 320 px, and that each link on
  the index opens its own game when one title starts another. With print
  emulated, on A4 and on paper as narrow as A5, it checks that the cells of a
  question stand side by side with its note under them across the table, that
  each head is printed whole over its column, and that **Print without
  notes** takes the notes off the paper and changes nothing on screen. It
  checks that the box is as clear in the dark colour scheme as in the light
  one. In the pack's kit it reads the
  sentence under **Question banks** word for word, opens each question
  bank, confirms that the game of an untouched bank and the review are the
  pack's own files byte for byte, also after a rating and after a note, edits
  two banks, downloads a bank's game and the rebuilt review and reads what the
  notice says about the pack's index page, follows the saved and not-saved
  marks on the bank and at the head of its answer key, reads the notice after
  Clear and after a file that matches no bank, reloads the page with and
  without an unsaved edit, and opens every saved lesson at once, one of them a
  copy named `name (1).txt`. In a window 930 px wide it double-clicks each
  filter and checks that the filter stays in place and nothing downloads, and
  does the same with a step to the next bank after a filter. It checks that
  the kit wraps one long word at 390 and 320 px. In a
  kit with twelve banks it checks that choosing a bank brings its questions
  into view and that a filter goes along from bank to bank.
- `npm run test:e2e` runs 61 Playwright tests against the production build on
  desktop Chromium and Pixel 7 emulation. Across both projects, 112 pass and
  10 phone-only tests are skipped on desktop. A full game checks the HUD score
  and depth against the engine after every result, then checks the summary's
  depth and zone. Other tests cover typos, aliases, unknown and ambiguous answers,
  timeouts, the submit-versus-timeout race, double submission, skipping,
  refreshing mid-round, returning Home and resuming, reopening saved results,
  resuming a finished game, sharing and manual copying
  after a failed retry. Layout checks cover zone labels at the frame edge,
  results at keyboard height, landscape controls and a 320×568 summary with
  both actions in view. On the Pixel 7, Next lands where Submit was with
  each drawn category's longest answer. The suite also covers a descent carried
  across Next, reduced motion on every screen and keyboard-only play. Personal
  study checks cover creating and editing sets, saving across reloads, answer
  reveal and difficult-card review, JSON downloads and imports, Home navigation,
  and 320px layouts with 44px controls.
- Colour contrast meets WCAG AA in both colour schemes (68 pairs per scheme,
  re-measured against the shipped tokens). In the dive build with 4x CPU throttling on
  emulated Pixel 7, 2.57% of frames exceeded 32 ms over two complete games
  in a five-minute run. The engine has no browser or Node dependencies.

Model reviewers checked the answer banks against the sources in each file.
Jose Guerra reviewed the published project and its content in 2026. The tiers
remain estimates of rarity. See the
[review suggestions](docs/DEVELOPER_NOTES.md#human-review-queue-what-to-look-at-first)
when updating the banks.

## Edit questions and scores

Every question is one JSON file in `src/content/questions/`. To change a score,
edit the answer's `tier` and `points` together and bump the file's `version`. To
accept another spelling, add it to the answer's `aliases`. Add it to the
question's `typoAliases` too if it should display a correction. Use
`typoExclusions` to protect real terms like Iceland on the EU question.

The full guide, including the schema, the matching rules, and the alias and
ambiguity policies, is in [docs/CONTENT.md](docs/CONTENT.md).

## How it is built

React 19 + TypeScript + Vite. The game rules live in `src/engine/` as pure
TypeScript with no React or browser dependencies so they can later run on a
server. The interface in `src/ui/` calls the engine and handles storage and the
clock. Design decisions, scope decisions per question, and known limitations are
in [docs/DEVELOPER_NOTES.md](docs/DEVELOPER_NOTES.md).

## Deploy

On GitHub, open **Settings > Pages** once and set **Source** to **GitHub
Actions**. Every push to `main` then checks, builds and deploys the game, public Teacher Kit and Earth and Space Science section through
`.github/workflows/pages.yml`. If the first push came before that setting, change
it and run the workflow again.

For any other host, run `npm run build -- --base=./`, then
`npm run build:teacher-site` and `npm run build:earth-space`, and publish the contents of
`dist/`. The build copies `LICENSE.txt` and `THIRD_PARTY_NOTICES.txt` from
`public/` into the site. The Teacher Kit build uses only the public generic
example and never copies saved lessons or existing `teacher-kit/` exports.
For a class site, a teacher can rename a downloaded
student game to `index.html` and host that file alone, or host a lesson pack's
`student/` folder. Anyone with access to a student game can inspect its
questions and answers. Keep lesson drafts, answer keys and curriculum sources
private. `docs/RELEASE.md` is the release checklist.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for setup, the checks every change must
pass and the rules for question data and lessons.

## AI acknowledgment

**AIA Stylistic edits, Content edits, New content, Human-initiated, Reviewed v1.0**

AI assistance supported development, testing, documentation and the drafting of
Earth and Space Science practice questions. Jose Guerra directed the work,
reviewed all published code and content, and is responsible for the published
project.

**Reviewed by Jose Guerra, 2026.**

<sub>This acknowledgment uses the [AI Attribution Toolkit](https://aiattribution.github.io/) framework developed by IBM Research.</sub>

## Attribution and license

- **Code, art and text.** The game, the teacher kit and their drawings (Bobbin,
  the landmarks and the favicon) were made for this project. They use system
  fonts only, with no font files.
- **Bundled software.** The built site and every student game include React,
  React DOM and Scheduler (MIT, Meta Platforms, Inc. and affiliates). Their
  notice is in `public/THIRD_PARTY_NOTICES.txt`, which ships with the site, and
  in a comment inside each generated HTML file. Development tools are not
  redistributed.
- **Question data.** Each bank in `src/content/questions/` lists the sources its
  facts were checked against. Prompts, aliases and rarity tiers are original
  editorial work. Model reviewers checked the banks, and Jose Guerra reviewed
  the published content in 2026.
- **License.** Offbeat's code, art, text and question data are open source under
  the [MIT License](LICENSE).
