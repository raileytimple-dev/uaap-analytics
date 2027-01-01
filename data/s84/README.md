# UAAP Season 84 men's basketball

62 games, all with box scores, dates and venues.

The Season 84 ROY cohort covered freshmen from the 2020-21 and 2021-22 academic years. Zav Lucero, Evan Nelle and Malick Diouf are labeled ROY-ineligible in the race; eligibility-source details are in `season.json`.


## Sources
- `source/images/`: official sheets posted by @ompongski (post links in `source/new_images_posts.json`), 67 images for 62 games.
  - Official games 3-62: full sheet with quarter scores, Team/Coach and Totals rows and game analysis. Games 3 and 4 print no plus-minus; games 3-8
    print five analysis lines only (no biggest lead, perimeter, contested/uncontested or starter points).
  - Official games 1 and 2: short "Box Scores" report. No quarters, fouls drawn, plus-minus or analysis.
  - Games 59, 60 and 62 also have a page for the 4th quarter only, and 60 and 62 one for overtime. No game has a full points-by-quarter page, so
    Season 84 has no player quarter points.
- `source/raw/team_sheets.txt`: the typed team lines (official game numbers), read by `scripts/import_game_details.py --season 84`.
- `player_game_stats.csv`: checked against every sheet's printed totals (below).

## Official game number -> site game id
Only the numbers that differ: 1=4, 2=1, 3=2, 4=3, 13=15, 14=16, 15=13, 16=14, 17=19, 18=17, 19=20, 20=18, 21=23, 22=24, 23=22, 24=21, 25=28, 26=25,
27=26, 28=27, 29=31, 31=32, 32=29, 33=35, 34=36, 35=34, 36=33, 37=40, 38=37, 40=38, 41=44, 42=41, 44=42, 45=46, 46=47, 47=45, 49=51, 50=49, 51=50,
53=54, 54=56, 55=53, 56=55, 57=58, 58=57.

## Player rows corrected from the sheets (site game ids)
- 54 UE: one two-point make belongs to K. Pagsanjan (3/5 2P, 13 points), not K. Paranada (1/3, 10 points); Villanueva drew no foul.
- 9 ADU: Peromingan missed a three and had a rebound; Sabandal had a foul; Colonia 1 offensive + 1 defensive rebound.
- 8 UP: Alarcon 3 fouls and 1 drawn; Lina 1 rebound. 8 UST: Yongco 1 turnover; Herrera no foul.
- 11 UP: Spencer no foul, 1 drawn, +3. 11 NU: Tibayan 1 steal; Minerva +1, no foul drawn. (Both teams' plus-minus now adds up.)
- 1 ADU: Peromingan and Barasi no fouls. 3 UE: Jann Cruz 1 turnover, not a steal. 10 FEU: Li 1 turnover. 19 DLSU: Nelle 2 rebounds. 36 DLSU: Nonoy 1 steal.
- Rebounds moved between offensive and defensive: 1 (Peromingan, Joson), 3 (Tulabut), 6 (Coquia), 8 (Abadiano), 11 (Spencer), 12 (Sawat, Ando),
  20 (Guevarra), 31 (Manansala), 32 (Lorenzana), 48 (Pangilinan).
- 2: fouls drawn added for both teams.

## Kept as printed
- Site game 28, UE: the players' plus-minus adds up to -78 (-80 expected); every row matches the sheet.
- Site game 9, ADU: Vince Magbuhos has 6 fouls on the sheet.
- Site game 9: the printed starter/bench points (ADU 22/21, ADMU 30/47) do not make the score; the site uses the player rows (26/21, 31/47).
- Site game 8, UP: minutes print 199:55.
- Site game 6, FEU: the sheet marks all five starters (Abarrientos included), so the old "four starters" note is gone.

## Not found
- Player of the Week: no Season 84 announcement found (Wikipedia lists it from Season 85).
