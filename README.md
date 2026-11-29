# UAAP and NCAA Basketball Stats Post Pandemic (UAAP Seasons 84-89, NCAA Seasons 100-102)

Standings, box scores, league leaders, awards and Final Four brackets for UAAP men's basketball Seasons 84 to 89 (Seasons 84-86 without player box scores; see below). The official UAAP LiveStats site only shows one game at a time. Pick a season with the switcher in the site header.

## How it works
1. `scrape_uaap.py` downloads every game's box score from uaap.livestats.ph (`/tournaments/uaap-season-<N>-men-s-basketball?game_id=<id>`) and writes `data/s<N>/games.csv` and `data/s<N>/player_game_stats.csv`.
2. `build_site_data.py` splits each team's games into the **1st Round** (games 1-7), **2nd Round** (games 8-14), **Regular Season** (both) and **Final Four** (every later game: seeding playoffs, semifinals and Finals). It computes averages, standings, league ranks and Statistical Points, and writes `site/data/s<N>.json` plus `site/data/seasons.json`.
3. `site/` is a static website (HTML/CSS/JS, no build step) that reads those files.

## Run it
```
pip install requests beautifulsoup4 pandas
python scrape_uaap.py                 # get the latest Season 89 games
python scrape_uaap.py --season 88     # (re)scrape another season: 87, 88 or 89
python build_site_data.py             # rebuild every season (or --season 89)
cd site
python -m http.server 8000            # open http://localhost:8000
```

For an existing dataset, run `python scrape_uaap.py --refresh` after the games.
It checks the current UAAP scoreboard, imports new games marked Final with
matching player box scores, and rebuilds the site data. Close the CSV files in
Excel before refreshing if Excel has locked them.

## Seasons 84-86 (no box scores)
LiveStats only goes back to Season 87, so these seasons are built from other sources:
- **Wikipedia** (the season's tournament page): every elimination score, each team's game order, the playoff games with their dates and game leaders, the awards, Mythical Five, Players of the Week, official SP leaders, season stat leaders and the FSA list.
- **pbaannual1998.neocities.org** team pages (`/uaap/seniors/season/<year>/<year>uaap<team><season>`): elimination-game dates. Every team has one for Season 86; only FEU, UE and UST do for Season 85; Season 84 has none, so those games show no date. A date is only used when the team page's score matches Wikipedia's.

`python import_history.py` writes `data/s84`-`s86/games.csv` and `game_leaders.json` (add `--refresh` to download the pages again). The awards and leader lists are typed into each `season.json` (`limited`, `awards.mythical`, `sp_leaders`, `stat_leaders`, `fsa`). With no `player_game_stats.csv`, `build_site_data.py` builds the season in limited mode: standings, head-to-head, team scoring, records from scores, the bracket and the official awards. Before Season 88 an FSA could win MVP (Malick Diouf, Season 85), any number of FSAs could make the Mythical Five, and there was no Best FSA award.

## NCAA Seasons 100-102 (men's and juniors')
The NCAA tournaments come from NCAA LiveStats (`ncaa.livestats.ph/tournaments/ncaa-season-<N>-men-s` and `...-juniors`) and use the same scraper. Each one has its own key and folder: `ncaa100m`, `ncaa100j`, ... `ncaa102j` (`data/ncaa101m/`, `site/data/ncaa101m.json`). Click the logo in the site header to switch between UAAP, NCAA Men's and NCAA Juniors'. The season picker then lists only that league's seasons.

```
python scrape_uaap.py --season ncaa102m             # scrape one tournament
python scrape_uaap.py --season ncaa102m --refresh   # add new games while Season 102 is live
python build_site_data.py --season ncaa102m
```

Formats, set in each `season.json`:
- **Season 100 men's**: double round robin (`"rounds": [9, 9]`, so 1st/2nd Round views), then a Final Four with the top two twice-to-beat.
- **Season 100 juniors'**: single round robin (`"rounds": [9]`), then a Final Four.
- **Seasons 101-102**: two groups of five (`"groups"`), 13 games each (`"rounds": [13]`). Then play-in, quarterfinals (top two per group twice-to-beat), best-of-three semifinals, a third-place game and best-of-three Finals. In Season 102 the No. 4 seed is twice-to-beat in the play-in.

`python ncaa_configs.py .` rewrites all six NCAA `season.json` files. Edit it (not the JSON) to add awards or new Player of the Week picks, then re-run it and `build_site_data.py`.

`"playoffs"` lists the bracket round by round. A team is a code, or `"W:<series id>"` / `"L:<series id>"` for the winner/loser of an earlier series. Rules are `single`, `ttb` (first team is twice-to-beat) and `bo3`. Unfinished series fill in as games are added, so Season 102 updates with `--refresh`. Group tables list each group in official seed order, which settles ties. NCAA standings otherwise break ties on head-to-head wins, then head-to-head point differential.

NCAA rules differ from the UAAP:
- **No FSAs** (banned since NCAA Season 96), so FSA tags, filters and Best FSA are hidden.
- **MVP and Mythical Five go by PAV** (Player Average Value), not SPs. The NCAA doesn't publish the PAV formula, and no clean formula reproduces the published values from the LiveStats box scores. The site's PAV is an **estimate**: `(PTS + 2×REB + AST + 2×STL + BLK − TO + 16 × wins) ÷ games`, fitted to the nine published Season 100 PAVs. It comes within about 1.4 points of each, and is labelled "estimated" on the site. The published official PAVs are listed with the awards.
- Official awards (MVP, Rookie of the Year, Freshman of the Year, Finals MVP, Mythical Five, Defensive Player of the Year, All-Defensive Team, Most Improved Player) and the Players of the Week come from the Wikipedia [Season 100](https://en.wikipedia.org/wiki/NCAA_Season_100_basketball_tournaments), [101](https://en.wikipedia.org/wiki/NCAA_Season_101_basketball_tournaments) and [102](https://en.wikipedia.org/wiki/NCAA_Season_102_basketball_tournaments) pages. Give them with `full_name` and `team`; the build matches each name to the box score. Only Season 100 gives Player of the Week dates. For Seasons 101-102, each week is the game days since the previous announcement.
- Juniors' teams use their school's code on LiveStats (CSB's juniors are La Salle Green Hills). Team logos are from NCAA LiveStats.

## Season facts (`data/s<N>/season.json`)
Mark a finished season with `"complete": true` so its playoff games are labelled (seeding playoff, semifinals, Finals) and the Final Four page shows the completed bracket. Official awards go here too:

```json
{
  "complete": true,
  "awards": {
    "mvp": {"player": "K. Quiambao", "team": "DLSU"},
    "roy": {"player": "V. Pre", "team": "FEU"},
    "finals_mvp": {"player": "J. Cagulangan", "team": "UP"}
  }
}
```

Player names are spelled as in the box score. The Finals MVP's Finals averages are calculated from the Finals games. When Season 89 ends, add its `season.json` the same way.

The Collegiate Press Corps **Player of the Week** picks go in the same file, using the player's full name:

```json
"player_of_the_week": [
  {"week": "Week 1", "dates": "September 7–15", "start": "2024-09-07", "end": "2024-09-15",
   "full_name": "Kevin Quiambao", "team": "DLSU"}
]
```

`dates`, `start` and `end` are optional. With them, the Awards page shows the winner's stats for that stretch. Seasons 87-89 come from the Wikipedia tournament pages, and only Season 87 publishes the date range for each week. Add each new Season 89 week as it's announced.

## FSA tags
Add one row per foreign student-athlete to `data/s<N>/fsa.csv` (`team,player`, spelled as in the box score), then re-run `build_site_data.py`. Season 87's list follows [The GAME's Season 87 FSA ranking](https://thegame.ph/sports/basketball/our-early-ranking-of-uaap-season-87s-class-of-foreign-student-athletes/). Season 88's list contains the players from the Season 87 and Season 89 FSA lists who played in Season 88.

## Player profiles

Edit `data/s89/player_profiles.json` to update the names, heights, and Season 89 playing years shown on player pages. Each entry uses the same `TEAM|Box-score name` ID as the game stats. Run `python build_site_data.py` after making changes.

Earlier seasons reuse these profiles for players who are still on a Season 89 roster, with the playing year shifted back. For example, a Season 89 3rd-year was a rookie in Season 87. That is how past rookies are identified.

Names, heights, and one-and-done labels come primarily from the supplied roster. Playing years and missing heights use published Season 89 roster listings for [Adamson](https://en.wikipedia.org/wiki/Adamson_Soaring_Falcons_basketball#Roster), [Ateneo](https://en.wikipedia.org/wiki/Ateneo_Blue_Eagles_men%27s_basketball#Roster), [La Salle](https://en.wikipedia.org/wiki/De_La_Salle_Green_Archers_basketball#Roster), [FEU](https://en.wikipedia.org/wiki/FEU_Tamaraws_basketball#Roster), [NU](https://en.wikipedia.org/wiki/NU_Bulldogs_basketball#Roster), [UE](https://en.wikipedia.org/wiki/UE_Red_Warriors_basketball#Roster), [UP](https://en.wikipedia.org/wiki/UP_Fighting_Maroons_men%27s_basketball#Roster), and [UST](https://en.wikipedia.org/wiki/2026_UST_Growling_Tigers_basketball_team#Roster). [The GAME's Season 89 reporting](https://thegame.ph/sports/basketball/uaap-season-89-underperformers-round-2/) lists Andrew Bongo as third-year. A missing playing year displays as “Unconfirmed.”

Profiles without a recorded Season 89 appearance appear as DNP on the Players and team pages. A profile can include a `note` for documented context. [Season 89 coverage lists Jarl Artango as a rookie](https://tiebreakertimes.com.ph/tbt/nash-racela-focused-on-adamsons-uaap-89-campaign-amid-contract-uncertainty), and [La Salle coach Topex Robinson listed Bonn Ervin Daja for Season 90](https://www.philstar.com/about-us/sports/2026/08/16/2549585/archers-sweep-utl-meet).

## Awards race (Statistical Points)
The Awards page projects every individual award from UAAP Statistical Points (SPs) per game:

- **MVP**: top local player
- **Rookie of the Year** (FSAs eligible): top player listed as `1st year` (one-and-done players are not rookies) in `data/player_profiles.json`
- **Best FSA**: first given in Season 88, and only when an FSA tops the overall SP race (Season 87 predates the award; no FSA topped the Season 88 race, so none was given)
- **Mythical Team**: top 5 players overall, with at most one FSA (a second FSA is skipped for the next local)

SPs are computed like this:

```
SP = ( 2 × [PTS + REB + 2×AST + 2×STL + BLK]
       − turnovers − 5 × technical/unsportsmanlike fouls
       + 15 × team wins he played in ) ÷ games played
```

This formula reproduces all 17 published Season 88 SP values exactly: the final ladder (Pasaol 81.5, Phillips 80.429, Akowe 79.286, ...) and the 1st-round ladder. The weights are at the top of `build_site_data.py` (`SP_STAT_WEIGHTS`, `PENALTY_FOUL_POINTS`, `WIN_BONUS`). FSAs cannot win MVP, and the usual 50%-of-games rule applies.

Technical, unsportsmanlike (LiveStats calls these "flagrant") and disqualifying fouls come from each game's play-by-play and are stored in the `penalty_fouls` column. New games pick this up automatically. To fill it in for games already in the CSV, run `python scrape_uaap.py --fouls`. Team and bench technicals aren't charged to a player.

## Ranking rules
- Players must play in at least 50% of their team's games in that round to be ranked.
- FG% and FGM need 30+ total FGA; 3P% and 3PM need 30+ total 3PA; FT% and FTM need 30+ total FTA.
- Standings: win %, then head-to-head among tied teams, then point differential.

Data: UAAP LiveStats (uaap.livestats.ph) and NCAA LiveStats (ncaa.livestats.ph). Personal, non-commercial project.
