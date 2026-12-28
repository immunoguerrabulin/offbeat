# Releasing Offbeat Community

Offbeat includes the practice game with its 21 categories, the generic offline
teacher kit and the lesson-pack builder. The public repository also contains
curated Earth and Space Science question-and-answer banks for a separate student
site. Source lesson-plan PDFs, teaching activities and private curriculum files
are not part of the repository or its releases.

## What a release contains

| Archive | Contents | For |
|---|---|---|
| `offbeat-community-source-<label>.tar.gz` | Every tracked file at one commit, without history and without the paths marked `export-ignore` in `.gitattributes` | Developers |
| `offbeat-community-site-<label>.zip` | The static site built with `--base=./`, including `LICENSE.txt` and `THIRD_PARTY_NOTICES.txt` | Anyone hosting the game |
| `offbeat-community-teacher-kit-<label>.zip` | `Offbeat Teacher Kit.html`, `Sample game.html`, `Teacher Guide.html`, `example.txt`, `LICENSE.txt`, `THIRD_PARTY_NOTICES.txt` | Teachers |
| `SHA256SUMS.txt` | A checksum for each archive | Everyone |

`npm run package:community` writes the three archives. It unpacks each one into
a staging folder and audits what it unpacked. A zip is read back before its
audit. Its entries must be named from the top of the archive, as `index.html`
and not as `./index.html`, because Windows Explorer shows an archive whose
names start with `./` as an empty folder. Unpacked, the zip must give the
files of the folder it was made from, byte for byte, nothing more and nothing
less. So both zips open with a double-click in Windows Explorer. A zip that
fails this stops the script with one line, which names the archive and the
first problem. An archive that fails its audit stops it with the lines of the
audit's report. `SHA256SUMS.txt` is written last, only when every archive
passed.

A zip that fails is deleted again. The archives that were written before it
stay in the folder, and so does a source archive that fails its audit. A
folder without `SHA256SUMS.txt` is therefore a run that failed. Empty it
before you package again.

`Sample game.html` in the teacher kit carries the UTC day of the build in its
data, where a player never sees it. A kit built on another day therefore
differs from a released one in that date only. Compare the two with the dates
masked.

## Checklist

1. Commit everything. `git status --short` must print nothing, because the source
   archive is the commit.
2. Make sure nothing is listening on port 4173. Playwright reuses a server it finds
   there and would test a stale build.
3. Install: `npm ci`, then `npx playwright install chromium` if needed. On
   Linux, install `zip` and `unzip` too: the unit tests and the packaging
   write and unpack the zips with them.
4. Test: `npm run check`, `npm run test:e2e`, `npm run test:teacher` and
   `npm run build -- --base=./`.
5. Package into an empty folder:
   `npm run package:community -- --out <folder> [--label <name>] [--deny <private list>]`.
   The optional deny list holds one private string per line, such as people's names,
   school names or private lesson prompts. Keep it outside the project.
   The script names the folder as you typed it after `--out`. No line that it
   prints holds a marker of the list: a part of a path that holds one reads
   `***`. It prints what git, the archiver and the two builds write in the same
   way, the lines of a build when that build has ended. A list that it cannot
   read stops it at once, with one line that names the list as you typed it.
   Only npm's first lines show the command as you typed it.
6. Prove the snapshot stands alone. Unpack the source archive into an empty folder
   outside this checkout, then run steps 3 and 4 there.
7. Look at the artifacts. Open the site's `index.html` through a local server.
   Open the teacher kit from disk with the network off, export a game and play it.
8. Settle the owner's decisions below, then publish. Publishing is the owner's step. Before
   the first push to `main`, set **Settings > Pages > Source** to **GitHub Actions**; each push
   then deploys the site through `.github/workflows/pages.yml`. Attach the archives to a GitHub
   Release so that teachers can download the kit.

## Audit

The release candidate was reviewed in four separate parts.

- **Code.** Everything under `src/`, `classroom/`, `scripts/`, `tests/` and `e2e/`
  was written for this project. The engine has no runtime dependencies.
- **Art.** `src/ui/assets/bobbin.svg`, `src/ui/assets/landmarks.svg` and
  `public/favicon.svg` were drawn for this project. There are no raster images
  and no font files.
- **Third-party notices.** The only redistributed packages are React 19.3.1,
  React DOM 19.3.1 and Scheduler 0.28.0, all under the MIT License.
  `public/THIRD_PARTY_NOTICES.txt` ships with the site and the teacher kit. Every
  generated game and kit page also carries the license in an HTML comment.
  Development tools in `package-lock.json` are not redistributed.
- **Question data.** Each of the 21 banks lists the sources its facts were checked
  against. Prompts, aliases and rarity tiers are original editorial work. Model
  reviewers checked every bank. Jose Guerra states that he reviewed all published
  code and content in 2026; the review queue in `docs/DEVELOPER_NOTES.md` remains
  guidance for future updates.

Left out of every public artifact:

- the private development handoff (`docs/HANDOFF.md`);
- the design-process archive (`docs/design/`), which holds design-panel
  proposals, mocks and measurement scripts with local paths;
- git history;
- source lesson plans, private teacher notes and curriculum documents;
- scratch test output.

`npm run audit:release` checks unpacked artifacts for these files, for local user
and temp-folder paths and for e-mail addresses. With `--deny` it also checks a
private list of markers, one on a line. A marker is found where it is written,
whatever its case. One of four characters or more is also found in the name of
a file or a folder, behind HTML, script and percent escapes, across lines and
spaces, and with other quotation marks. The report names the file and the way
the marker was found and never prints a marker: a part of a path that holds one
is shown as `***`, in the folder you name on the command line too. Keep the
list outside the project.

## License

Offbeat's code, art, text and question data are released under the MIT License
(`LICENSE`). `public/LICENSE.txt` is its copy for the site, and every generated page carries it
in a comment.

## Waiting for the owner

- **Share text.** Whether shared results should keep the title "Offbeat - Practice".
