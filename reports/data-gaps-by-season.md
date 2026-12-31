# What is missing, season by season, and what to look for on each image

Written December 31, 2026, from the built site data (`site/data/`), the audit in `reports/uaap-s80-s89-research-list.md` and the
image folders. Numbers are counts of games the site has data for. UAAP men's basketball; Season 83 was not held.

## 1. How to read an official sheet image (what to capture)

Most sheets come from @ompongski (the UAAP statistician) as images with two pages, sometimes one image, sometimes two.

**Page 1: "Official Game Statistics"**
- Header: season, game number, date, venue, round (1st/2nd round, Playoff, Final Four, Finals), referees.
- Each team: final score and quarter scoring (Q1-Q4, running totals, overtime).
- Each player row: jersey, starter mark (`*`), name, minutes, points, FG made/attempted, 3PT m/a, 2PT m/a, FT m/a, rebounds (total
  and offensive), assists, steals, turnovers, blocks (for and received), fouls, plus-minus.
- The printed **Team** row (team rebounds/turnovers) and **Totals** row, and "Tech. Fouls".
- "Game Analysis" boxes: fast break, off rebounds, 2nd chance points, turnovers, points off turnovers, starter and bench points, inside
  and perimeter points, biggest lead, deadlocks, lead changes, jump shots, layups, **dunks m/a**, possessions, pace, ORTG, eFG, FTR.

**Page 2: "BOX SCORES ... QUARTERS"**
- Each player's points in Q1, Q2, Q3, Q4 (and overtime) and their total, plus each team's quarter scores.
- It sits on the right half of a combined image, or is a separate `_quarters` image. Overtime may be a third image (`_overtime`).

A game is "complete" when we have page 1 (every player, Team and Totals rows) and page 2.

## 2. Season by season

### Season 78 (2015): 58 of 61 box scores (updated January 1, 2027)
- Have: every date and venue; box scores for all but three games; quarter points for Finals Games 1 and 2.
- Missing: the full sheets of official games 23 (ADMU 56-43 UP, Sept 30), 24 (UST 77-61 DLSU, Sept 30) and 45 (FEU 82-69 ADU, Oct 28); only their
  halftime sheets were found. Quarter points for the other games. Details: `data/s78/README.md`.

### Seasons 57-75 (no box scores at all)
- Have: final scores, standings. Some seasons have only part of the games or dates: dated games are S57 16 of 22, S60 18 of 24, S65 6 of 62,
  S70 5 of 61, S75 4 of 60.
- Missing: every box score, game dates, venues, rosters with jersey numbers.
- Find: official sheets or any box-score images for these games. Unknown whether any exist; the Season 76 images on X date from 2013, so
  Season 75 (2012) and maybe earlier are worth checking. Report first, per season: how many games have images, whether they show
  per-player stats or only scores, and whether a quarters page exists.

### Season 76 (2013): 7 of 62 box scores
- Have box scores: site games 51, 57, 58, 59, 60, 62, 63 (owner's screenshots).
- New images on disk, not yet imported: Finals Game 1 (official 61, the one game we had "no picture" for), four `_quarters` pages
  (official 60, 61, 62, 63), and the 1st/2nd-round and playoff schedule images (`S76_R2_schedule`, `S76_playoffs_schedule`).
- Missing: the other 55 games' sheets; dates for 55 games (7 of 62 dated); no plus-minus except game 60; no starters beyond printed positions.
- Find: schedule images give dates for many games, so read them; look for more sheets.

### Season 77 (2014): 16 of 63 box scores
- Have box scores: site games 8, 22, 25, 31, 32, 40, 44, 47, 52, 59, 60, 61, 62, 63, 64, 65.
- New images on disk, not yet imported: sheets for 61 official games (every number from 2 and 5 to 64; numbers 1, 3 and 4 have none), 13 with
  `_quarters` pages, plus the 1st/2nd-round schedules. That is about 45 games that could become box scores.
- Missing: transcription of those sheets; sheets for official games 1, 3, 4; dates (16 of 63 dated).

### Season 79 (2016): 23 of 61 box scores
- Have: 23 box scores and every player's quarter points for them.
- New images on disk, not yet typed: all 38 other games (official 1, 2, 3, 4, 5, 8, 9, 14, 15, 16, 18, 20, 23, 24, 25, 26, 27, 29, 31, 32, 33,
  35, 36, 38, 39, 41, 44, 45, 47, 49, 51, 52, 53, 54, 58, 59, 60, 61), most with a `_quarters` page.
- Missing: transcription of those 38 games (about 1,000 player rows); dates for 34 games (27 of 61 dated).
- Until then Season 79 has no stat titles, leaders or league ranks.

### Season 80 (2017): 62 of 62 box scores
- Have: every box score and date. Sheet images for all 62 games (64 files).
- Missing: **each player's points per quarter** (the quarter page is on the right half of each combined image: nothing to download, only to type).
  Head coaches for all eight teams. Player of the Week. Year level (rookie, 2nd year...) for every player.
- Check: 24 of 62 printed sheets have plus-minus totals that do not equal the margin; only play-by-play can settle those.

### Season 81 (2018): complete
- Have: all 62 box scores and all quarter points.
- Missing: head coaches (all eight teams, including mid-season changes), Player of the Week, ten newcomers whose path into the UAAP is unconfirmed
  (Ivan Maata, Taane Samuel, Carl Brian Lacap, Allan Beltran, Ric Gallardo, Jason Strait, Leo Guion, David Murrell, Dominic Longa, John Espanola).
- Check: 21 of 47 sheets have printed plus-minus totals that do not add up.

### Season 82 (2019): 61 of 61 box scores, no sheet images
- Missing: sheet images (none on disk), each player's points per quarter, Player of the Week, year levels.
- Find: the official sheets, mainly to settle: game 32 (FEU-UP, Oct 6, 2019) has only 4 starters marked per team; game 36 (NU) has 6;
  game 30 (ADMU) minutes sum to 190:10; game 54 (UE-NU) UE minutes are 37:28 short and NU plus-minus sums to -6 for a 2-point loss;
  plus-minus off in games 54 and 57 (FEU).

### Season 84 (2022): 62 of 62 box scores
- Have: all box scores; 67 new image files (box-score pages, 3 games with a `_quarters` page).
- Missing: team quarter scores for 56 of 62 games (only 6 have them), per-player quarter points, "Game Analysis" boxes, Player of the Week.
- Check: game 9 Vince Magbuhos has 6 fouls; plus-minus does not add up in games 11 (both teams) and 28 (UE).
- Find on the new images: quarter-by-quarter scores, plus-minus, game analysis, any quarters page.

### Season 85 (2022-23): 62 of 62 box scores
- Missing: per-player quarter points (no source found; cached play-by-play pages are JavaScript feeds the parser cannot read), sheet images
  (only the typed CSVs exist, with no post links), Player of the Week is done.
- Check: game 14 Adama Faye 2PT is printed 4/7 and probably 4/8 (look for the original); game 62 (Finals G3) Zavier Lucero has 1 free throw in
  0:00 minutes and Harold Alarcon has 6 fouls; plus-minus off in game 43 (UST).
- Find: the real full name of UST's #1 "R. Calimag" ("Recaredo Calimag Jr."?), distinct from UP's Recaredo Christian "RC" Calimag.

### Season 86 (2023-24): 62 of 62 box scores
- Missing: per-player quarter points (same problem as Season 85). Plus-minus off in games 16 (NU) and 21 (FEU).

### Seasons 87, 88, 89 (2024-26)
- Have: complete, including per-player quarter points from the play-by-play.
- Missing: Season 89 game 65 (no cached play-by-play page, so no quarter points); player year levels and heights/positions for some Season 85-88
  players; Season 89 year levels for Bonn Daja (DLSU) and Justin Ignacio (ADU); Season 88 game 9 (UE) plus-minus does not add up.

## 3. Across every season

- Player years/eligibility and heights/positions: take from rosters, school profiles or news.
- Technical fouls and dunks by player: exist on sheets as team totals (Seasons 79-82 and earlier sheets), and by player only in the Season 87-89
  play-by-play. Any sheet that prints "Tech. Fouls" and "Dunks m/a" is useful.
- Same-person questions (`reports/uaap-s80-s89-research-list.md`, section 2): one open item, UST's #1 Calimag in Season 85.

## 4. Order I would do it in

1. Season 80 quarter points (no download needed).
2. Season 79's 38 games and Season 77's ~45 games (images already on disk).
3. Season 76 finals game and schedules.
4. Season 84 quarter scores and plus-minus from the new images.
5. Search X for Seasons 78 and 75 backwards, and Season 82.
6. Coaches, Player of the Week and year levels (text sources, not images).
