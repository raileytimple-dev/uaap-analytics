# Instructions: complete the UAAP men's data for Seasons 76-89 (no Season 83)

You are working in the RAInalytics repo (the folder this file is in). Read `CLAUDE.md` first: it is the source of truth for layout,
commands and rules. Everything below follows it. Scope is **Seasons 76 to 89 only** (Season 83 was not held). Ignore Seasons 57-75 and 78.

## 0. Hard rules (read twice)

- **Do NOT commit, push or merge.** Leave all changes in the working tree.
- **Never hand-edit `site/data/`.** Change `data/` or `scripts/`, then rebuild.
- **Never guess a number, name, jersey or date.** If a value is unreadable or unsourced, leave it out and list it in your report. Never adjust a
  number just to make a check pass.
- Python is `py -3.14` (the venv is broken). Run all checks with `PYTHON="py -3.14" bash tests/run_all.sh`; it must stay **28 passed, 0 failed**
  (a test that hardcodes a count, such as the best single 4th quarter in `tests/verify_win_records.cjs`, may need its expected number updated when
  new data beats it; recount and say so).
- Spelling drift in names is the owner's decision: do not "fix" spellings; list them.
- Do not delete or overwrite existing files except by the importers described here. Back up nothing into the repo.
- Finish one season completely (data, rebuild, tests, change log) before starting the next.
- Use neutral wording ("the player") in notes; never invent facts about people.
- A new player id equal to an id used by a DIFFERENT person in another season gets merged by the player page. Before using any new id, check that
  the same `TEAM|I. Surname` is not a different person in another season. If it is, add an override with a two-letter initial (example:
  `NU|Bo. Parks` for Season 76's Bobby Ray Parks vs Mark Parks; `ADMU|Kr. Porter`), in the import script's `ID_OVERRIDES`.

## 1. How to read an official sheet image

Most sheets are @ompongski's (the UAAP statistician) posts, saved in `data/s<N>/source/images/S<N>_<round>_G<official no>-<teams>.jpg`
(rounds: R1, R2, PO, FF, Finals; extras end in `_quarters`, `_halftime`, `_overtime`). `new_images_posts.json` next to them has each post link.

**Page 1, "Official Game Statistics":** header (season, game number, date, venue, round), each team's final score and quarter scoring, every player
(jersey, starter `*`, name, minutes, points, FG m/a, 3PT m/a, 2PT m/a, FT m/a, rebounds total and offensive, assists, steals, turnovers,
blocks for and received, fouls, plus-minus), the printed **Team** row and **Totals** row, "Tech. Fouls", and the Game Analysis boxes (fast break,
off rebounds, 2nd chance, turnovers, points off turnovers, starter/bench points, inside/perimeter points, biggest lead, deadlocks, lead changes,
jump shots, layups, **dunks m/a**, possessions, pace, ORTG, eFG, FTR).

**Page 2, "BOX SCORES ... QUARTERS":** each player's points in Q1, Q2, Q3, Q4 (and an overtime column when present), their total, and each team's
quarter scores. It is either the right half of a combined image or a separate `_quarters` image. Combined images are very wide: crop the right half and
enlarge it 2x with PIL before reading (small digits are easy to misread):

```
py -3.14 - <<'EOF'
from PIL import Image
im = Image.open("PATH.jpg"); w, h = im.size
c = im.crop((w // 2, 0, w, h))
c.resize((c.width * 2, c.height * 2), Image.LANCZOS).save("SCRATCH/crop.png")
EOF
```
(Write crops to a scratch folder outside the repo, never into `data/`.)

## 2. Per-player quarter points (applies to every season that has page 2)

1. Type `data/s<N>/source/raw/quarter_points.txt`: copy the header and format of `data/s81/source/raw/quarter_points.txt`.
   `game <SITE game id>` then one line per player WITH points: `TEAM jersey q1 q2 q3 q4 [ot]` (team code as in that season's
   `player_game_stats.csv`). Leave out players with 0 points. Season 81 uses official numbers as site ids; Seasons 79 and 80 do NOT (map in
   `data/s<N>/README.md`): always check the two teams and the score before typing.
2. Add the season to `SEASONS` in `scripts/import_quarter_points.py` and run `py -3.14 scripts/import_quarter_points.py`. It checks every row against the
   player's box-score points (game, team, jersey) and every team against the quarter scores; it fails on any mismatch or missing scorer. Re-read the
   image once on a failure; if still wrong, report it (game, team, player, numbers).
3. `py -3.14 scripts/build_site_data.py --season <N>` then `py -3.14 scripts/build_search_index.py`, then the full test run.

Done already: Seasons 79 (23 games that have box scores), 80 (62), 81 (62), 87-89 (from play-by-play).

## 3. Season-by-season work

### Season 76 (2013): box scores 7 of 62
- Have: site games 51, 57, 58, 59, 60, 62, 63.
- On disk, not imported: Finals Game 1 (official 61), `_quarters` pages (official 60, 61, 62, 63), `S76_R2_schedule.jpg`, `S76_playoffs_schedule.jpg`.
- Do: (a) type the Finals Game 1 sheet and any other new sheet through `scripts/import_s76_s77_box_scores.py` (read its docstring: typed sheets live in
  `data/s76/source/raw/*.txt`; follow an existing file such as `s76-g56.txt`); (b) read dates and venues for as many of the 62 games as the two schedule images
  give and put them in `data/s76/games.csv` the way the existing dated games are; (c) quarter points for games that have a quarters page and a box score.
- Then run the import, `build_site_data.py --season 76`, search index, tests. Update `data/s76/README.md`.

### Season 77 (2014): box scores 16 of 63
- Have: site games 8, 22, 25, 31, 32, 40, 44, 47, 52, 59-65.
- On disk: sheets for 61 official games (official numbers 2 and 5-64; none for 1, 3, 4), 13 `_quarters` pages, and the 1st/2nd-round schedule images.
- Do: transcribe every sheet you can read into `data/s77/source/raw/` in the existing typed-sheet format and import through
  `scripts/import_s76_s77_box_scores.py`; map official numbers to site game ids with `data/s77/README.md` and `data/s77/games.csv` (teams and score, never guess);
  dates from the schedule images; quarter points where a quarters page exists.
- Note: `CLAUDE.md` says the S77 layout was converted from a score-only standings layout, and re-running `import_published_standings.py` would undo it. Do not run it.
- Players: ids follow later seasons (Jeron Teng runs 76-79, Jay-Jay Alejandro 76-80; read the 2026-12-31 change-log entries). List every new name for confirmation.

### Season 79 (2016): box scores 23 of 61
- On disk, not typed: official games 1, 2, 3, 4, 5, 8, 9, 14, 15, 16, 18, 20, 23, 24, 25, 26, 27, 29, 31, 32, 33, 35, 36, 38, 39, 41, 44, 45, 47, 49, 51, 52,
  53, 54, 58, 59, 60, 61 (most with a `_quarters` page).
- Do: transcribe them into a NEW file `data/s79/source/new_official_sheets.csv` with exactly the columns of `data/s79/source/user_official_sheets.csv`
  (read its first rows and `scripts/import_s79_box_scores.py`). One row per player (including 0-minute players), plus one `TEAM` and one `TOTALS` row per team
  (see how game 6 does it). `site_game_id` comes from `data/s79/games.csv` (teams + score, never guess); `sheet_game_no` is the official number.
  Add the new file to `SHEET_SOURCES` in the import script, add an entry per new image to the script's source-post mapping if it needs one, and run it.
- Every team box is checked against its printed Totals. Fix a transcription error by re-reading the image; report a printed total that truly does not add up
  (see how `exceptions` and the "Three totals include one bench or coach foul" note work). Never force a match.
- Names: reuse existing ids (`data/uaap_player_names.json`, other seasons' `player_game_stats.csv`); join players to their later careers only when the
  jersey and team match, and list joins as questions (see the join list in `data/s79/README.md`). FSA list in the script: add any foreign student-athlete the sheet
  or a source shows; do not guess.
- When all 61 games are in, the import should drop `limited` (as Seasons 80-82 do), giving stat titles, leaders and league ranks; check
  `tests/verify_s79_box_scores.py` and update expectations that hardcode 22/23 games. Then the quarter points (section 2), README, change log.

### Season 80 (2017): complete box scores and quarter points
- Missing text facts only: head coaches (all eight teams; add to `TEAM_COACHES` in `site/js/core.js` with sources, as for Season 82), Player of the Week, player
  year levels (rookie, 2nd year...; sourced entries go in `data/uaap_documented_years.json` with `year_source`). Cite a source for each; skip unsourced.

### Season 81 (2018): complete box scores and quarter points
- Missing text facts: head coaches (all eight teams, mid-season changes too), Player of the Week, and sourcing for ten newcomers (Ivan Maata, Taane Samuel,
  Carl Brian Lacap, Allan Beltran, Ric Gallardo, Jason Strait, Leo Guion, David Murrell, Dominic Longa, John Espanola): rookie only if a source says so.

### Season 82 (2019): box scores 61 of 61, no sheet images
- Search X (@ompongski, the UAAP accounts) for the official sheets (late 2019). Report first how many games exist and whether they show per-player quarters;
  then save images as described in section 4. Use them to settle: game 32 (FEU-UP, Oct 6, 2019) only 4 starters marked per team; game 36 (NU) 6 starters;
  game 30 (ADMU) minutes sum 190:10; game 54 (UE-NU) UE minutes 37:28 short and NU plus-minus -6 for a 2-point loss; plus-minus in games 54 and 57 (FEU).
  Only change a value when the sheet prints it clearly, via the existing correction mechanisms in `scripts/import_s82_box_scores.py` (see how `STARTER_CORRECTIONS` works).
- Quarter points if a quarters page exists. Also Player of the Week and year levels (text sources).

### Season 84 (2022): box scores 62 of 62
- On disk: 67 image files for 62 games (3 have `_quarters`). First report, for each image, what it actually shows (box score only, quarter scores,
  plus-minus, game analysis, per-player quarter page). Only 6 of 62 games have team quarter scores on the site; find how Seasons 85-89 store them
  (`box_score_details.json`, `scripts/import_game_details.py`) and add the rest from the sheets in the same layout. Plus-minus and game analysis likewise.
- Check: game 9 Vince Magbuhos 6 fouls; plus-minus does not add up in games 11 (both teams) and 28 (UE).
- Quarter points if a quarters page exists. Player of the Week (text source).

### Seasons 85 and 86
- No per-player quarter source yet. The Season 85 sheets were typed from 124 images (`data/s85/uaap_s85_mens_stat_sheets/`; the images are not in the repo), Season 86 from the
  owner's CSVs. Search X for the official Season 85 and 86 sheets or any "BOX SCORES ... QUARTERS" pages; if they exist, do section 2 for them. Report what you find before typing.
- Season 85 checks: game 14 Adama Faye 2PT printed 4/7 (probably 4/8; the owner already decided 4/8, so do not change it); game 62 Zavier Lucero 1 FT in 0:00 minutes and
  Harold Alarcon 6 fouls; plus-minus in game 43 (UST). Season 86: plus-minus games 16 (NU) and 21 (FEU).
- Season 85: the real full name of UST's #1 "R. Calimag" ("Recaredo Calimag Jr."?) is open; cite a source or leave it.

### Seasons 87, 88, 89
- Quarter points are done (play-by-play) except Season 89 game 65 (no cached page: only if you can obtain the page or a sheet).
- Do: Season 89 year levels for Bonn Daja (DLSU) and Justin Ignacio (ADU) from a roster; then Season 88 year levels; heights and positions for Seasons 85-88 players
  lacking them (rosters, school profiles); Season 88 game 9 (UE) plus-minus. Sourced entries only.

### Across seasons
- Technical fouls and dunks by player exist only in Seasons 87-89 play-by-play (`data/s<N>/play_events.json`); older sheets print team counts. Do not wire these into search
  unless the owner asks; just type any team "Dunks m/a" and "Tech. Fouls" you see into the notes in your report.

## 4. Finding more sheets on X (Seasons 82, 84-86, and missing games in 76-79)

Check @ompongski's posts around each season's dates, and official UAAP accounts only if his posts lack a game. Report first: how many games have images, whether
they show per-player stats or only scores, whether a quarters page exists, and example links. Wait for the owner's go-ahead to download. Save as
`data/s<N>/source/images/S<N>_<round>_G<official no>-<TeamA>vs<TeamB>.jpg`, record each in `data/s<N>/source/new_images_posts.json`
(`{"file", "post_url", "poster", "date"}`), never overwrite, and save unidentifiable images as `unsorted_<n>.jpg` and list them.

## 5. Finish every season the same way

1. Importer run with no unexplained check failures. 2. `py -3.14 scripts/build_site_data.py --season <N>` and `py -3.14 scripts/build_search_index.py`.
3. `PYTHON="py -3.14" bash tests/run_all.sh` -> 28 passed, 0 failed. 4. Update `data/s<N>/README.md` (what each game number maps to, what is still missing).
5. Add a dated entry at the top of the change log in `CLAUDE.md` (what was added, counts, decisions, open items).
6. If you changed any file under `site/js` or `site/styles.css`, bump the `?v=` tag in `site/index.html`.

## 6. Report back (per season)

Games finished (official number -> site id); rows typed; mismatches and how each was resolved; new player ids and name joins to confirm; games with no
quarters page; unreadable images; values you refused to guess; tests result; files changed.
