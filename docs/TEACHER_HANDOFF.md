# Offbeat Teacher Kit

Open **Sample game.html** in your browser to try a lesson. Both the kit and the game work offline without installation, accounts or AI.

## Make your own game

1. Open **Offbeat Teacher Kit.html** in a browser and give your lesson a title.
2. Replace the example in **Lesson** with at least **seven distinct questions** and answers. Or choose **Open lesson** for a `.txt` or `.tsv` file.
3. Check every row in **Answer key**: it lists each question with its accepted answers, and with its difficulty rating and your note if you gave it one. If a row could not be read, it says so above the list and takes you to that row. Try a round in **Student preview**.
4. Choose **Save lesson** to keep an editable text file before closing. **Download game** creates one HTML file for students.

## Write one question per line

```text
Question | Answer | Another accepted answer
How many sides does a triangle have? | 3 | three
What shape is each face of a cube? | square
```

Extra answers are optional. Separate columns with `|` or tabs. For two columns, a single colon followed by a space also works. A first row of column names, like the one above, is optional and is never a question. The kit ignores blank lines. A line that starts with `#` is a comment for you, and students never see it.

If your spreadsheet lists terms first and definitions second, check **Term first** so students read the definition and type the term.

Use short answers in Latin letters or digits. Spell out signs and fractions because grading ignores some punctuation. Include useful variants such as `3 | three`. Grading does not drop a leading “the” or “a”, so add `the atmosphere` too if students might type it. List accepted answers explicitly. The kit cannot turn a syllabus into questions on its own.

## Block near misses

The game forgives small spelling slips. That can reward a different word one letter away, such as **photon** for proton. Put `!` before any word that must never earn credit:

```text
Positively charged particle in an atom's nucleus? | proton | !photon
Heat carried by a moving fluid such as air or water? | convection | !conduction
```

A blocked word scores zero. The real answer and genuine misspellings of it still score. **Answer key** lists each blocked word under its question.

## Rate difficulty and keep notes

Ratings and notes are optional and only for you. Students never see them, and they change nothing in the game: every accepted answer still earns 100 points.

Put `[easy]`, `[medium]` or `[hard]` at the start of a row to rate it. A `#` line directly above a row is your note about that question.

```text
[easy] How many sides does a triangle have? | 3 | three
# Some students say "corner". Decide whether to accept it.
[hard] What do we call a corner of a polygon? | vertex
```

In a spreadsheet you can use a column instead. Add a first row of column names, call one column **Difficulty**, and write easy, medium or hard in it. For the other columns the kit knows Question or Prompt with Answer and Term or Word with Definition or Meaning, each also in the plural, as well as Front with Back and Q with A. Leave the cell empty for a question you have not rated. Put that column first when some rows have more answers than others.

```text
Difficulty | Question | Answer
easy | How many minutes are in an hour? | 60 | sixty
hard | How many days are in a leap year? | 366
| What is half of a circle's diameter called? | radius
```

**Answer key** shows the rating and the note under each question. The line above the list counts the easy, medium, hard and unrated questions. Once a question is rated, the buttons under that line (All, Easy, Medium, Hard, Unrated) show one rating at a time.

- To change a rating, choose another one in the **Difficulty** list next to the question. The kit rewrites that row in **Lesson** for you. While one rating is showing, a question you rate differently stays in the list until you choose a filter again.
- To change the wording or the answers, choose **Edit row**. It takes you to that row in **Lesson**. **Back to question**, under the lesson, returns you to the question in the list.
- Choose **Save lesson** to keep your ratings and notes. **Download game** leaves them out.

Spell the three words exactly, keep a tag at the start of its row, and put only a space after it. The kit warns you about a tag such as `[meduim]` or `(hard)`, a colon or a dash after a tag, and `[hard]` written after an answer, because students would see it. It also warns when easy, medium or hard is read as an accepted answer, for example under a column that is not named **Difficulty**.

Keep your notes on `#` lines, not in a column of their own. Every column after the answer holds more accepted answers, so the kit warns about a column named Notes or Comments.

## Review the question banks of a lesson pack

A lesson pack is a folder with one game for each lesson of a course. If your kit came in a pack's `teacher` folder, it opens on **Question banks** instead of the example. There is one bank for each lesson, shown with its number of questions and their ratings.

1. Choose a bank. **Answer key** lists its questions with their answers, ratings and notes. The two arrows beside the bank's name, **Previous bank** and **Next bank**, take you through the pack in order.
2. Change a rating in its **Difficulty** list, or choose **Edit row** to change a question. A changed bank is marked **Edited**, with **not saved** until you save it. A bank with a row the game cannot use is marked **Needs fixing**. Your changes to every bank are kept while the page stays open, and the browser asks before you leave the page with changes that are not saved.
3. Choose **Save lesson** for each bank you changed. Put the saved file in the pack's `teacher` folder, inside `lessons`, in place of the old one.
4. If you changed a question or an answer, choose **Download game** and put the file in the `student` folder in place of the old game. If the pack has a review game, choose **Download review game** and replace the review in the same way. After you add or remove a question, the pack's index page (`index.html` in the `student` folder) still shows the old number of questions until the pack is made again. A rating or a note changes nothing for students, so after those alone the games can stay.

The kit file itself never changes. When you open it again, it shows the pack as it was first made. To carry on from the lessons you saved, choose **Open lesson** and pick them, all at once if you like. Each one goes back into its bank as long as it still has the bank's title or the file name the kit saved it under.

The `teacher` folder also holds **answer-key.html**, a printable list of every bank with each question's answers, rating and note, and **question-bank.csv**, the same list for a spreadsheet. In the spreadsheet a note of several lines stands on one line, with a slash between the lines. On paper **answer-key.html** puts each note under its question; to print the list without your notes, tick **Print without notes** at the top of that page first. Both files show the pack as it was made. They come up to date when the pack is made again from your saved lessons, which the person who made it can do. A spreadsheet may show an answer made only of digits and signs in its own way, such as `1/2` as a date or `007` as 7. **answer-key.html** shows every answer exactly as written.

## Share and play

Send students the game file to open in a browser. If your school blocks HTML files, host the game as `index.html` on an approved site and share the link.

Each game draws **seven random questions** without repeats. Students get **25 seconds per question**. Accepted answers earn **100 points**, including clear typos corrected by the game. Skips, unrecognized answers and timeouts earn zero. The maximum score is **700**.

**Practice only.** The game file contains a readable answer key. Scores stay in the browser. Teachers receive no reports. Keep student data out of lessons and uploads.

## Before sharing a new lesson

- Verify answers against your curriculum source and rewrite ambiguous questions.
- Test valid alternatives and a likely wrong answer.
- Try the downloaded game on a student device.

## Optional prompt for adapting curriculum

You can write rows yourself or use this prompt with a school-approved assistant. Share only permitted excerpts and check its work.

```text
Use only the lesson below to write seven different questions on [topic]
for [grade]. Each must take under 25 seconds and have a short answer.
Avoid ambiguous clues. Include alternative correct spellings if needed.
Return plain text, one row per line, with no numbering or commentary.
Format each row as Question | Answer | Optional alternative
If the lesson lacks seven facts, ask for more material instead of guessing.
Lesson excerpt follows below.
[Paste lesson here]
```
