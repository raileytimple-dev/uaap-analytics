# UAAP Season 85 and 86 men's basketball box scores

All 62 senior men's games of UAAP Season 86 (Sept 30 to Dec 6, 2023): 56 elimination games, the playoff for #4, two Final Four games and three Finals games.

Season 85 is in its own section at the end, with the same files and checks.

Women's, juniors (H.S.) and NCAA games are left out of both seasons.

## Source
Each game is the official UAAP stat sheet that Pong Ducanes (@ompongski) posted on X after the game. The link to each post is in the `source_url` column. The numbers were typed in from the pictures by hand, so treat any single cell with normal care.

Every game passed these checks:
- FG = 2P + 3P
- PTS = 2 x 2PM + 3 x 3PM + FTM, for every player and both teams
- REB = OR + DR
- player rows plus the Team/Coach row add up to the team totals
- player minutes add up to the team minutes (within 20 seconds)
- quarter scores (and overtime) add up to the final score

## Files
- `uaap_s86_mens_games.csv`: one row per game. Game number, date, tip-off time, venue, stage, both teams, score, winner, overtimes, post link.
- `uaap_s86_mens_team_boxscores.csv`: one row per team per game (124 rows). Quarter scores (`ot1` for overtime), team totals, the Team/Coach row (`team_oreb`, `team_dreb`, `team_reb`, `team_tov`, `team_pf`) and the extras table: points off turnovers, points in the paint, 2nd chance points, contested and uncontested field goals, bench points, biggest lead, perimeter points, fastbreak points, starters points. Extras that the sheet shows as "made (made/attempts)" are kept as written, for example `20 (10/20)`.
- `uaap_s86_mens_player_boxscores.csv`: one row per player per game. Jersey number, name, starter (1 = starter), minutes, FG/2P/3P/FT made, attempts and percent, OR, DR, REB, AST, TO, STL, BLK, PF, FD (fouls drawn), plus/minus, PTS.
- `images/s86/`: the stat sheet for each game, in two pictures: `g###_TEAMA_vs_TEAMB_part1.jpg` (header, quarters, first team) and `_part2.jpg` (second team and the extras table).
- `raw/s86/`: the typed-in sheets, one text file per game. `scripts/build.py` rebuilds the three CSVs from them and runs the checks.

## Notes
- `home_or_listed` in the team file is only the order the sheet lists the two teams (`first` or `second`). It is not home or away.
- Team names follow the sheet: UP, ADU, ATENEO, FEU, LA SALLE, NU, UE, UST.
- Venues: MOA (Mall of Asia Arena), Araneta Coliseum, UST Gym.

## Season 85
All 62 senior men's games of UAAP Season 85 (Oct 1 to Dec 19, 2022): 56 elimination games, the playoff for #4 (La Salle vs Adamson, game 57), two Final Four games (58 and 59) and three Finals games (60 to 62). Games are numbered as the stat sheets number them.

Same source (@ompongski's posts on X, September to December 2022), the same checks and the same columns as Season 86:
- `uaap_s85_mens_games.csv` (62 rows), `uaap_s85_mens_team_boxscores.csv` (124 rows), `uaap_s85_mens_player_boxscores.csv` (1,571 rows)
- `images/s85/` with two pictures per game, also in `uaap_s85_mens_stat_sheets.zip`
- `raw/s85/` with the typed-in sheets. `python3 scripts/build.py <this folder>` rebuilds both seasons.

Season 85 notes:
- Venues: MOA (Mall of Asia Arena), Araneta Coliseum, Philsports Arena and Ynares Center (games 25 to 28).
- Five games went to overtime: 6 (UP over ADU), 20 (UP over Ateneo), 26 (ADU over La Salle), 51 (Ateneo over UE) and 55 (UE over La Salle).
- Two sheets do not add up on their own, and the numbers are kept as the sheet shows them (listed in `raw/s85_sheet_errors.txt`):
  - Game 1, ADU: the players' assists add up to 20, but the team total says 21.
  - Game 13, UST, Adama Faye: field goals made/attempted do not equal 2P plus 3P on the sheet.
