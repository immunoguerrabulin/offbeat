# Test plan

Three layers. Unit tests prove the rules; content tests prove the data; end-to-end
tests prove the game a player experiences.

## Unit (Vitest, `npm test`)

1239 tests in 24 files: 457 engine, 83 content, 182 interface, 430 classroom
and 87 of the release scripts (66 of the audit and 21 of the zips).

- `tests/engine/`: normalization, answer matching, the round/attempt state
  machine (finalize exactly once, grace window, resume, advance), share text,
  (de)serialization. Includes adversarial suites written independently of the
  implementation. Spelling tests check the exact names and aliases in every
  category, annotated typos, insertions, deletions, swaps, replacements,
  tied answers, numbers, exclusions, the time limit and saved results.
- `tests/content/` checks every file for validation errors, review status,
  completeness, a distinct id and prompt, and at least one answer per tier.
  Across 100 seeded games it checks that all categories appear and each game
  contains seven distinct prompts.
- `tests/ui/` (jsdom) covers the browser adapter (resume with the saved deadline,
  including games saved with the original seven categories,
  start-once, save-on-change, double-submit guard, ambiguous and empty input,
  corrupt storage, direct resume) and the components (timer announcements,
  share button with clipboard fallback, error boundary, notice).
- `tests/classroom/` covers the lesson format and the pack logic (see
  "Offline teacher kit" below for what each file proves).

## End-to-end (Playwright, `npm run test:e2e`)

The production build runs in desktop Chromium and Pixel 7 emulation. Most tests
read the displayed prompt and choose inputs from the real question files.
A random draw can omit a category. For tests that need a specific prompt,
`startWithQuestion` uses the engine to save a new attempt with that question
first, then resumes it in the browser.

| # | Scenario | Steps | Expected |
|---|---|---|---|
| 1 | Complete game | Start; answer all seven rounds with a mix of known answers, one unknown and one skip; press Next each time | Summary shows a total equal to the sum of the per-round points shown; recap has seven rows in play order |
| 2 | Aliases | On the element question submit `aluminum`; in a fresh game submit `Al`; in another `ALUMINIUM` | All three show "Aluminium" with the same tier and points |
| 3 | Unknown answer | Submit `zzzz not a thing` | "Not in our answer bank", 0 pts, Next enabled |
| 4 | Timeout | Install `page.clock`, start a round, fast-forward 26 s | "Time's up", 0 pts, the round is finalized once, Next works |
| 5 | Refresh mid-round | Start a round, wait 3 s, reload | The same prompt is shown, the remaining time is at most 22 s (never 25), the round continues and can be answered |
| 6 | Double submission | Type a known answer, click Submit twice as fast as possible (and once Enter plus click) | Exactly one result, points counted once, the recap shows one row for the round |
| 7 | Submit vs timeout race | Fast-forward to deadline + 500 ms then submit a known answer; separately, fast-forward to deadline + 1000 ms then submit | First case: recognized (inside the grace window). Second case: "Time's up" (late), no points |
| 8 | Ambiguous input | Try `Bush` then `George W. Bush` for presidents. Try `Monsters` then `Monsters U` for Pixar. | The first submission shows a hint and keeps the round open. The clock continues, and the second submission scores in the same round. |
| 9 | Skip | Press Skip | "Skipped", 0 pts |
| 10 | Resume completed attempt | Finish a game, reload | The summary is shown, not a new game; Play again starts a fresh attempt at round 1 |
| 11 | Share text | On the summary press Copy results (clipboard stubbed via `addInitScript`) | Three lines; second line `<total> pts`; third line exactly seven glyphs; contains no prompt or answer text |
| 12 | Mobile layout | Pixel 7 project: on a round screen measure the bounding boxes of prompt, timer, input, Submit | All within the top 55% of the viewport; no horizontal scroll (`document.documentElement.scrollWidth <= innerWidth`) |
| 13 | Reduced motion | `emulateMedia({ reducedMotion: 'reduce' })` | No element has a running CSS animation (`getAnimations()` empty) |
| 14 | Keyboard | Tab to the input, type, press Enter; after the result press Enter on the focused Next | Works without a pointer; focus lands on Next after a result and on the input after Next |
| 15 | Typo correction | Submit `Monsters Universty` for Pixar. Reload the result, then finish the game. | The result and recap show “Typo corrected”, the original spelling, Monsters University and the full score. |
| 16 | False corrections | Try `Monsters U`, `Al` for aluminium and `Iceland` for the EU. | The two aliases score without typo labels. Iceland earns zero and stays uncorrected. |

## Offline teacher kit

Run `npm run test:teacher`. It builds the kit, opens it from disk with the
browser offline, loads the sample, checks an invalid row, saves and reopens
a term-first list and plays the downloaded student game through its recap.
The test checks that markup stays text, that no practice question and no part
of the kit's own example reaches a custom game, that a `!` never-credit cell
appears in the answer key and in the exported game, and that no HTTP requests
or page errors occurred.

It checks that the **Student preview** and **Answer key** buttons keep their
place when one is used, although the columns change width, and that a
double-click on either opens no file dialog.

It plays in the **Student preview**. It types an answer that the example
accepts and sends it with **Submit**, and the preview shows that answer as
right, with 100 points. It opens the second round with the Enter key on
**Next** and sends that round's answer with the Enter key, which is graded in
the same way. **Restart preview** then shows the start of the game again. The
game takes an answer through the submit event of its form. The frame of the
preview fires that event only because its sandbox holds `allow-forms`: with
`allow-scripts` alone this step fails.

It also audits the lesson from **Answer key**. It rates a question through its
Difficulty list and checks the rewritten row in the lesson box, the focus, the
summary counts and a filter (which hides rows without removing them). A row
re-rated out of the chosen filter stays in the list, with the focus, until a
filter is chosen again, and undo in the lesson box takes a rating back. It
checks that a note is shown as text, uses **Edit row** on a phone-sized and a
desktop window, returns with **Back to question** to the same question, which
is the only one marked until the list is drawn again, and
saves, clears and reopens the lesson to see the rating and the note again. At
both window sizes it measures the row that has a note: on the phone the
Difficulty list and **Edit row** come after the answers and the words never
credited and end above the note, and in the wide window the list is beside the
answers and the note still comes last. It reads the order of that row's parts
in the page (question, answers, words never credited, controls, note) and
checks that the line a re-rated row gets stands between the controls and the
note. On a second page with a 40-question lesson it checks that the
filters hold their place before anything is rated, that a rating leaves the
list exactly where it was (scrolled in its own box on a wide page, with the
page on a narrow one), that **Edit row** shows its row in the middle of the
lesson box, that a double-click on **Edit row** at three window sizes keeps the
row selected and downloads nothing, that **Back to question** finds a question
that was reworded in the meantime, that a row that cannot be read is counted above the list with a
button to its line, that a row of column names the kit does not know, which is
read as a question and listed, is not counted as missing (the head shows its
message and leads to its line), and that the help by the lesson box follows a
lesson with a Difficulty column. It pastes a row whose answers hold a soft
hyphen, a zero-width space, a line separator and a byte-order mark, the last
inside the word behind a `!`, where trimming the cell does not take it away:
the answer key shows the answers and the never-credited word without them,
two spellings that differ only by them are one answer, and the lesson box
keeps the text as it was pasted. The game downloaded afterwards must be byte-identical to the one
downloaded before any rating, and hold no `[hard]`, no note text and no
"difficulty". Use
`npx tsx scripts/check-teacher-kit.ts <extracted-kit-directory>` to run the
same checks on an unpacked release.

The same command then runs `scripts/check-lesson-pack.ts`. It builds
`classroom/examples/sample-pack` into a temporary folder and checks:

- **Isolation.** Each game holds only its own lesson's questions, the review
  holds all of them, and the index holds no question, answer or script.
- **Index.** With a title that is one long word written into its heading and
  its links, the index page still fits a phone 390 and 320 px wide.
- **Teacher files.** The editable lessons and notes are copied unchanged, the
  notes byte for byte. The manifest lists every file of the pack but itself,
  each with the hash of its bytes, and its difficulty counts match. For a
  second small pack the check adds a notes folder that holds a file that is
  not text, a file in a folder of its own and a file of 2.5 MB, which is
  longer than the piece the builder reads at a time, and reads their entries
  in the manifest. While that pack is built, reading one of its notes files
  whole fails, as Node fails it for a file over 2 GiB, so the builder has to
  hash each one a piece at a time. The pack is then built once more with
  notes that are one file and no folder, which the manifest lists as
  `teacher/notes`. `answer-key.html` runs no
  script and is read cell by cell in the browser: its contents list links to
  each bank with its counts, and each bank's table shows every question's
  number, accepted answers, blocked words, rating and note, with line breaks
  kept, and fits a phone without sideways scrolling, also with one long word
  written into its heading, its contents list, a bank's heading and a counts
  line at 390 and 320 px. `question-bank.csv` starts
  with a byte-order mark, ends each row with CRLF, holds no line break inside
  a cell, and is parsed back to one row per question with the same answers,
  rating and note, the lines of a note joined with ` / `.
- **Printing the answer key.** A pack with notes has one checkbox, **Print
  without notes**, and a pack without notes has none. The keyboard reaches it
  after the link in front of it, it shows a focus ring, and its label is at
  least 44 px tall. In the dark and in the light colour scheme its focus ring
  has the colour of a link's ring, and its tick stands out from the page by
  3 to 1 or more. Ticking it changes no box of the page on a screen 390 or
  1280 px wide. On a phone the parts of a card are equally wide, and on a wide
  screen a note has at least 30% of its table's width. With print emulated, at
  the width of A4 and at 454 px, which is what A5 leaves between its margins,
  the cells of a question stand side by side, and its note stands under them
  and is at least 80% as wide as its table. A note is smaller than its
  question and starts with "Note: ", and a question without a note prints no
  empty one. Each table has four heads, each over its column and printed
  whole, on two lines where the column is narrow, and the rule under them is
  level. The box and its label are not printed. With the box ticked, no note
  is printed and every question still is.
- **Teacher-only details.** The sample pack must itself hold what is checked:
  one lesson rated with tags and one with a Difficulty column, every level, an
  unrated question and notes, one of them on two lines. None of its files in
  `student/` holds a difficulty tag, a note line or the word "difficulty". For
  another pack, whose own questions may use those words, a student file may
  hold them only as often as its own titles and questions do.
- **Guards.** The builder refuses a question repeated across lessons and an
  output folder it did not create.
- **Offline play.** In Chromium with the network off, the check opens the index
  from disk and plays one lesson through seven rounds. A blocked near miss
  scores zero and the rest score 100 each. It then starts the review and opens
  the answer key. Each game's link is found by its file name, so one title may
  start another and may hold any character: the check builds a second pack with
  the lessons "Unit 1" and "Unit 10" and the review "Review (Units 1 + 10)" and
  opens each of its games from the index.
- **Question banks.** The pack's kit, reached through the answer key's link,
  opens on the first bank with the answer key showing and lists every bank with
  its counts. The sentence under **Question banks**, which ends with the hint
  for a teacher who comes back later, is compared word for word, and again
  after a notice took its place and another bank was chosen. Choosing each bank
  shows its questions with the ratings and notes of the lesson file. Rating a row marks only that bank Edited, and the edit
  survives a visit to another bank without any confirmation. The bank's game
  and lesson download under the pack's own file names. The game downloaded for
  an untouched bank is the pack's student file byte for byte, and so is the
  review while every bank is untouched; the game stays that file after a
  rating and after a note typed above a row. A lesson outside the pack is
  dated today instead. In the Student preview of that lesson the check plays
  two rounds as the kit check does, with **Submit** and with the Enter key,
  and reads each answer from the lesson that the kit shows. The review
  downloads with every bank's questions
  plus one added on the page, and the notice then says for the bank's game and
  for the review that the pack's index page still shows the old number of
  questions. The guide in the kit names these things as the kit does: a pack
  that is "made again", and the two step buttons, which show an arrow and no
  words, as the arrows beside the bank's name. A question shared by two banks, or a bank with
  errors, is named and nothing downloads. **Open lesson** puts a file back into
  the bank with the same title, and any other file becomes a lesson outside the
  pack, which the notice says together with the fact that the banks are as
  they were left; **Clear** says the same about the bank it leaves. A file
  with a bank's file name and a new title goes into that bank too, also as a
  copy named `name (1).txt` among several files or `name - Copy.txt` on its
  own.
  The marks are followed through all of it: **Edited · not saved** after a
  rating, **Edited · saved** after **Save lesson**, **Needs fixing** for a bank
  the game cannot use, with the reason at the head of its answer key. The head
  of the answer key repeats the bank's mark after a rating, an edit and
  **Save lesson**, and the notice names **Save lesson** after the first change
  that is not saved and not after the next. A reload
  asks nothing while every edit is saved and raises the browser's question
  when one is not. **Open lesson** with every saved lesson and one stray file
  at once puts each lesson into its bank as **Edited · saved** and names the
  stray file as left out. In a window 930 px wide, where the answer key is
  part of the page, a double-click on each filter leaves the filter where it
  was pressed and downloads nothing. With a filter chosen there, a double-click
  on **Next bank** and a click on **Previous bank** leave each button where it
  was pressed, step and download nothing. With one long word written into the
  heading, the notice and the note under **Question banks**, one at a time,
  the kit still fits a phone 390 and 320 px wide.
- **Many banks.** A kit with twelve banks is opened in a window that ends just
  above the answer key's list. Choosing a bank, with a pointer and with Enter,
  brings its first question fully into view; from the keyboard the focus moves
  to the bank's heading. Rating a row and clearing it again leaves the bank
  unmarked although the row lost its empty last cell. The chosen filter goes
  along to the next bank, waits through a bank with nothing rated and is back
  in the bank after it; a first rating in the unrated bank starts at All.

Pass another pack folder as an argument to check it the same way. The added
row that the check types into a bank is written the way that bank's rows are,
so a pack whose lessons all start with a Difficulty column is checked too.

`tests/classroom/lesson.test.ts` covers the `!` rule at the engine level:
without it "photon" is credited as a typo of "proton"; with it "photon" scores
zero while "proton" and a real misspelling still score. It also covers ratings
and notes: tags at the start of a row and as a cell of their own, a
`Difficulty` or `Level` column in each position, the two rating errors, the
warning for a misspelled tag, which comment lines form a note, and that a
lesson's questions and its student game are identical with and without them.
It covers the warnings for a rating that is not read: a tag after a question
or an answer, a misspelled tag in a cell of its own, a rating on a line of its
own or in front of a `#` line, a header cell such as "Difficulty level" or a
second rating column, and rows that end with a bare easy, medium or hard as
an accepted answer, also written as (hard) or Hard. It covers a misnamed
rating column and a notes column in every place of the header row (a warning
after the question, an error before it), a level in round or curly brackets at
the start of a row, a colon or a dash left after a tag, a `#` line typed into
the Question column of a table, bare `#` lines around a note, and message
line numbers counted from a first line other than 1. From review round 3 it
covers a first row that names a Difficulty column next to unknown column
names (an error when more than half of the cells below it hold a rating there,
also written as (easy) or Easy.; a warning when they hold bracketed ratings;
silence otherwise, as for a word list whose first row accepts "level"),
plural column names, a place other than the question's that holds a level in
three rows or more and in half of the questions (in a term-first lesson also
the place in front of the term), a colon row given its rating after
a `|` (with the rating advised where the lesson's Difficulty column stands,
and each advised row read back as it was meant), a mark right after a tag
without a space, a misspelled tag in front of
a definition, the one-slip rule for a misspelled tag (`[meduim]` warns,
`[Gas]` does not), a rule such as `# ----` read as spacing while a remark
such as `# ??` stays a note, a note typed after `#` on the row itself (in an
answer, in an excluded answer, where "photon" is then credited again, and
behind the end of a question, but not a `#` inside its sentence), and a label
such as `Hard:` in front of a question or of a term-first definition, which a
colon row such as `Hard - going: answer` is not. One test reads 40,000 rows
with a rating in each and fails when that takes much longer than the same
rows without. From review round 4 it covers `[unrated]` and `[not rated]` in
the three places where a misspelled tag is quoted, whatever the row is rated,
and nine near forms that must stay silent (`[unrate]`, `(unrated)`, the bare
word). It covers answers pasted with characters that do not show: each kind
that is left out, a line break read as one space, the joiners and tag
characters that stay next to a character outside ASCII, the word behind `!`,
two answers that differ only by such characters, a cell that holds nothing
else, the term of a term-first lesson, the wording of the messages, and that
the question, the note, a tag, a column name and the lesson text stay as they
were typed.
`setDifficulty` is checked over a table of row shapes: the re-rated lesson has
the same questions, the same line count and line endings, every other line
unchanged, and rating twice equals rating once.

`tests/classroom/pack.test.ts` covers the cumulative review's checks
(`combineBanks`), the difficulty counts, the comparison that decides whether a
bank was edited (`tidyRows`), the reserved `index` file name, the exact text of
`question-bank.csv` (quoting of commas and quotes, the lines of a note joined
on one line so that no cell holds a line break, and a cell a
spreadsheet would run as a formula, also behind a tab or spaces), the line
numbers of the builder's messages under a lesson's title lines, and the answer key's markup, including
pasted markup shown as text, the checkbox and the print rule of a pack with
notes, and the Note column and the checkbox left out of a pack without
notes. It also checks that a rule such as `# ----` is spacing in the
spreadsheet and in the answer key, that a kit is not built for a pack
without a date written as YYYY-MM-DD, and that a lesson whose answers were
pasted with characters that do not show gives the questions and the game of
the same lesson typed by hand and shows the answers without those characters
in the answer key and in the spreadsheet, a never-credited word with such a
character in its middle among them, while its lesson file stays as it was
pasted. One test reads the sandbox of the preview's frame in
`classroom/editor.html` and in a kit that it builds: the page has one frame,
and its sandbox holds `allow-scripts` and `allow-forms` and nothing else.

`tests/scripts/audit-release.test.ts` covers `scripts/audit-release.ts` with
made-up markers in temporary folders. A marker written on a line is reported
for each line that holds it, with the fields it always had, and generated
lines with repeated, nested, short and differently cased markers give exactly
what looking for each marker in each line gives. The other ways are each
tested on their own: a marker in the name of a file or a folder, behind HTML,
script and percent escapes (27 forms, also one inside another), across lines
and spaces (7 forms) and with other quotation marks (12 forms). There is one
finding for a file and a marker, and none where a line already holds the
marker. A marker of fewer than four characters is compared only as written,
and an escape that names no character is left alone. The built-in checks give
the same findings with a list and without one. One test reads 8,500 markers,
a line of 550 kB and 40,000 lines and fails when that takes five seconds. The
report is checked through `main` and once from the command line: no marker is
printed, in a path or in an address that was found, a path shows `***` for
each part that holds one, the folder that was named on the command line
included, the lines without a marker are the ones printed before, and the
exit codes are 0, 1 and 2. The lines of the report are made
by `reportLines`, which `scripts/package-release.ts` prints as well when an
archive fails its audit: one test reads them the way that script asks for
them, with a marker in a folder name, in a file and in an escaped form, and
without the text that a built-in check found. One test reads `asTyped`, which
names a folder for both scripts. It masks a line part by part too, and a part
is what stands between two slashes: masked with its line, a folder whose last
part holds a marker takes the words after it along. So the packaging script
names its folder alone and puts the name into its line. One test runs that
script itself as far as its first refusal, with a folder after `--out` that
is not empty: the script ends with exit code 1 and one line, which names the
folder as it was typed and shows `***` for a part that holds a marker. The
words of the line stay when that part is the last one. One
test gives that script a list that is not there, and then a folder as the
list. Without the list nothing can be masked, so the script ends with exit
code 1 and one line, which names the list as it was typed and not where that
path leads. One test makes git fail under that script, with a made-up marker
in what git says: the script prints git's words once, with `***` in them,
and git prints nothing itself. No test runs a whole packaging, so none reads
its last line or the lines of the two builds, which the script prints in the
same way.

`tests/scripts/zip-lib.test.ts` covers `scripts/zip-lib.ts`, which writes the
two release zips and reads them back. It works in temporary folders with the
archiver of the machine it runs on: bsdtar on Windows and macOS, `zip` and
`unzip` elsewhere. A folder with a file in a folder and a file whose name has
spaces is written with its entries named from the top and unpacks to the same
bytes. An empty folder and a name that starts with a full stop are kept. An
archive written the old way, with the folder given as `.`, is refused where
the archiver then names its entries `./…`, in a line that says that Windows
Explorer shows such an archive as an empty folder. An archive that lacks a
file or a folder, holds one more or holds one changed byte is refused, each
in one line that names the archive and the path. A name at the top of the
folder that starts with `-` or `@` is refused before the archiver runs,
because the archiver would read it as an option or as a list of files. Inside
a folder such a name is archived like any other. Archives written by hand
cover the names that no archiver writes: a leading `./` or `/`, a backslash
and a `..` part are each refused, two full stops inside a name are not, and
a line break in a name is shown as its number. A file that is not there, is
no zip archive, has a damaged list of entries or needs zip64 is refused, and
so is an archive that the archiver cannot unpack. `writeChecked` does it all
in one step for the packaging script: it writes a zip, reads it back and runs
a check while the unpacked copy is there. A zip that passes stays. A zip that
fails is deleted again: when the check fails, as the release audit does for a
private marker, when the read-back fails, and when the archiver stops while
it writes. The last is tested with a name that `tar.exe` on Windows cannot
write when the code page of the machine lacks its letters. Where the archiver
writes that name, the test only sees the zip pass and stay. A file that is
already there is refused and left as it is. Each test that starts the
archiver has a limit of 60 seconds, because on a busy machine the fifteen
archiver runs of one test took longer than the usual five.

## Manual checks before sharing with friends

- Play one full game on a real phone with the keyboard open: can you see the
  prompt, the timer and Submit at all times?
- Try your own typos and alternate spellings in each category; note anything
  that should have been recognized and add it as an alias.
- Read the tier of each answer you gave: does it feel fair?
