# UAAP Season 77 (2014) men's basketball: data notes

Box scores for 62 of 65 games: 53 of 56 elimination games, both seeding games, and all 7 Final Four and Finals games. The season stays
partial (no leaders, ranks or stat titles) because official games 1, 3 and 4 have no sheet on file.

- `source/raw/*.txt`: the official "Official Game Statistics" sheets, typed. `s77-r1-*`, `s77-r2-*` and `s77-po-*` are the 46 sheets from
  @ompongski's posts (`source/images/`, post links in `source/new_images_posts.json`); the others are the owner's screenshots (`s77-*.jpg`).
  Imported by `scripts/import_s76_s77_box_scores.py`; every column is checked against the printed Team and Totals lines.
- `source/raw/quarter_points.txt` (site game ids) and `quarter_points.json`: points by quarter for official games 9-18, the only complete quarters pages.
- The Final Four and Finals numbers are the ones in the image file names (Finals Game 1 prints 62, as does the file for the second FEU-DLSU game,
  whose sheet prints 60).
- Every game is dated, so the season has 1st/2nd Round splits and streaks. Site game ids are not official numbers: see the map below.

## Corrections and judgment calls

- Dates: games 7 and 8 print 7/12 (used 7/19), games 15 and 16 print 7/26 (used 7/27), from the UAAP 1st-round schedule and the posts.
  Game 56 prints 9/15 and was posted 9/17; Philstar and Yahoo Sports reports put it on Tuesday, 9/16/2014. Games 33, 37 and 50 have the date cropped off (post dates used).
- Games 1, 3 and 4 have no sheet; date, venue and number come from the 1st-round schedule image, which agrees with every other 1st-round
  game on file. The 2nd-round schedule image is an early draft (its game numbers do not match the sheets) and is not used.
- Game 25: UP's printed offensive rebounds (15) are one less than the rows plus the Team line (16). Kept as printed.
- Game 7 prints 200.83 minutes per team; the rows add up to that.
- Bench or coach fouls inside the printed total, kept on the Team line: ADMU 1 and UST 1 (game 24), UE 1 (27), ADU 1 (37), UST 2 (39).
- Games 15, 16, 18 and 19 print the other team's points on the Totals line (Swap Team view); each team's own score is typed.
- Plus-minus is not printed on the sheets for games 7-24 (they have a "Fouls received" column instead, all zeros), so it is blank there and
  season plus-minus averages are not shown.
- FEU #13 is printed "Tolomia, Chris" or "Tolomia, Mike" and #4 "Carl, Cruz" or "Cruz, Carl": one player each (`FEU|M. Tolomia`, `FEU|C. Cruz`).
- UP 69-70 ADMU (site game 44): date from the owner (Sept 3, 2014).
- Team technical fouls printed on the 46 new sheets (official game, team, count): 2 (DLSU 1), 6 (ADU 1, FEU 2), 15 (FEU 1), 16 (UE 1), 24 (ADMU 2, UST 2), 27 (UE 1, ADMU 1), 28 (UST 1), 36 (UST 1), 37 (ADU 1), 39 (UST 2), 42 (UST 1, ADMU 1), 55 (UST 1), 57 (UE 2), 58 (DLSU 1). The other games that print the line show 0.

## Players linked to later seasons (owner confirmed, December 2026)

Terrence Mustre (DLSU, then ADU), Matt Salem (DLSU, then NU), Matthew Aquino (ADU, then NU), Mohammad Salim (NU, "Al" on some sheets),
Renzo Subido (UST, printed "Henri").

Not linked, for the owner to confirm: Arvin Tolentino (ADMU, then FEU in Season 80), John Apacible (ADMU #17, then UE #17 in Season 82), Gwayne
Capacio (ADMU, then "Gabrielle Capacio" at DLSU in Season 80), and same team, surname and jersey with another first name in Season 79: UP's Angelo /
Christopher Vito (#15), Dave / Christian Moralde (#8), Henry / Renzar Asilum (#14), UST's Sheak / Jon Sheriff (#6).

## Not imported (typed in `source/raw/`, see the note in each file)

`s77-g53` (Ateneo-FEU at the end of regulation; the full sheet is `s77-r2-g53`), `s77-g18` (juniors), `s77-feu-nu-4` (PCCL), `s77-feu-nu` (a copy of
`s77-feu-nu-3`), `s77-overall-rank-from-s76-folder` (league rankings page).

Season 77 was a score-only "published standings" season, converted on 2026-12-31 (old file: `source/published_season.json`). Do not run
`import_published_standings.py`; it would undo this.

## Game map

| Official no. | Site game | Date | Game | Box score |
|---|---|---|---|---|
| 1 | 41 | 07/12/14 | UE 87, UP 59 | no sheet |
| 2 | 17 | 07/12/14 | DLSU 77, FEU 82 | yes |
| 3 | 1 | 07/13/14 | ADU 57, ADMU 79 | no sheet |
| 4 | 35 | 07/13/14 | NU 59, UST 40 | no sheet |
| 5 | 42 | 07/16/14 | UE 72, UST 62 | yes |
| 6 | 3 | 07/16/14 | ADU 62, FEU 71 | yes |
| 7 | 34 | 07/19/14 | NU 70, UP 59 | yes |
| 8 | 5 | 07/19/14 | ADU 72, UE 99 | yes |
| 9 | 9 | 07/20/14 | ADMU 97, DLSU 86 | yes |
| 10 | 28 | 07/20/14 | FEU 67, UST 69 | yes |
| 11 | 13 | 07/23/14 | ADMU 86, UP 75 | yes |
| 12 | 18 | 07/23/14 | DLSU 57, NU 55 | yes |
| 13 | 7 | 07/26/14 | ADU 49, UST 50 | yes |
| 14 | 11 | 07/26/14 | ADMU 60, NU 64 | yes |
| 15 | 27 | 07/27/14 | FEU 85, UP 71 | yes |
| 16 | 19 | 07/27/14 | DLSU 60, UE 58 | yes |
| 17 | 26 | 07/30/14 | FEU 73, UE 63 | yes |
| 18 | 4 | 07/30/14 | ADU 25, NU 62 | yes |
| 19 | 49 | 08/02/14 | UP 57, UST 73 | yes |
| 20 | 2 | 08/02/14 | ADU 48, DLSU 67 | yes |
| 21 | 33 | 08/03/14 | NU 57, UE 55 | yes |
| 22 | 10 | 08/03/14 | ADMU 81, FEU 78 | yes |
| 23 | 20 | 08/06/14 | DLSU 74, UP 53 | yes |
| 24 | 14 | 08/06/14 | ADMU 63, UST 61 | yes |
| 25 | 6 | 08/09/14 | ADU 64, UP 77 | yes |
| 26 | 25 | 08/09/14 | FEU 71, NU 62 | yes |
| 27 | 12 | 08/10/14 | ADMU 93, UE 91 (OT) | yes |
| 28 | 21 | 08/10/14 | DLSU 83, UST 70 | yes |
| 29 | 50 | 08/16/14 | UST 61, ADU 59 | yes |
| 30 | 48 | 08/16/14 | UP 48, UE 68 | yes |
| 31 | 32 | 08/17/14 | NU 70, FEU 74 (OT) | yes |
| 32 | 16 | 08/17/14 | DLSU 88, ADMU 86 | yes |
| 33 | 29 | 08/20/14 | NU 71, ADU 50 | yes |
| 34 | 37 | 08/20/14 | UE 73, ADMU 78 | yes |
| 35 | 45 | 08/23/14 | UP 65, DLSU 86 | yes |
| 36 | 53 | 08/23/14 | UST 55, FEU 66 | yes |
| 37 | 36 | 08/24/14 | UE 72, ADU 59 | yes |
| 38 | 30 | 08/24/14 | NU 76, ADMU 66 | yes |
| 39 | 56 | 08/27/14 | UST 77, UP 65 | yes |
| 40 | 24 | 08/27/14 | FEU 74, DLSU 70 | yes |
| 41 | 46 | 08/30/14 | UP 69, FEU 75 | yes |
| 42 | 51 | 08/30/14 | UST 58, ADMU 69 | yes |
| 43 | 15 | 08/31/14 | DLSU 66, ADU 57 | yes |
| 44 | 40 | 08/31/14 | UE 64, NU 55 | yes |
| 45 | 44 | 09/03/14 | UP 69, ADMU 70 | yes |
| 46 | 22 | 09/03/14 | FEU 90, ADU 73 | yes |
| 47 | 8 | 09/06/14 | ADMU 67, ADU 52 | yes |
| 48 | 52 | 09/06/14 | UST 60, DLSU 67 | yes |
| 49 | 47 | 09/07/14 | UP 51, NU 66 | yes |
| 50 | 39 | 09/07/14 | UE 94, FEU 71 | yes |
| 51 | 38 | 09/10/14 | UE 68, DLSU 66 | yes |
| 52 | 54 | 09/10/14 | UST 64, NU 75 | yes |
| 53 | 23 | 09/13/14 | FEU 64, ADMU 68 (OT) | yes |
| 54 | 31 | 09/13/14 | NU 56, DLSU 68 | yes |
| 55 | 55 | 09/16/14 | UST 73, UE 78 | yes |
| 56 | 43 | 09/16/14 | UP 63, ADU 67 | yes |
| 57 | 57 | 09/20/14 | UE 49, NU 51 | yes |
| 58 | 58 | 09/21/14 | FEU 65, DLSU 60 | yes |
| 59 | 59 | 09/24/14 | ADMU 74, NU 78 | yes |
| 60 | 60 | 09/27/14 | FEU 73, DLSU 94 | yes |
| 61 | 61 | 10/01/14 | ADMU 63, NU 65 | yes |
| 62 (sheet prints 60) | 62 | 10/01/14 | FEU 67, DLSU 64 | yes |
| 62 | 63 | 10/04/14 | NU 70, FEU 75 | yes |
| 63 | 64 | 10/08/14 | NU 62, FEU 47 | yes |
| 64 | 65 | 10/15/14 | NU 75, FEU 59 | yes |
