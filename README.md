# UAAP and NCAA Basketball Stats Post Pandemic (UAAP Seasons 84-89, NCAA Seasons 100-102)

Standings, box scores, league leaders, awards and Final Four brackets for UAAP men's basketball Seasons 84 to 89. Pick a season with the switcher in the site header.

UAAP Juniors uses the same pages, tables, navigation and styles as the seniors.
Select **UAAP Juniors'** in the logo's league menu for Seasons 87 and 88 boys'
(U19) basketball. Season 89 U19 is not yet listed on the official LiveStats
menu as of December 13, 2026; the available Season 89 U16 tournament is separate.
The Season 87 feed named `juniors-basketball` is also U16 and is not mixed into U19.

```powershell
python scrape_uaap.py --season uaap87j
python scrape_uaap.py --season uaap88j
python build_site_data.py
```

For men's Seasons 88 and 89, `uaap_juniors.py` builds a separate rookie
eligibility record. A unique previous-season juniors box-score match supports
a listed first-year senior (87 → 88, 88 → 89). Recorded prior UAAP or NCAA
seniors appearances exclude returnees and college transfers. High-school
participation does not automatically make every junior a senior rookie.
Other local/overseas high-school pathways, aliases, delayed debuts and
documented prior college/senior-league play use sourced decisions in
`data/uaap_rookie_review.json`. Eligible decisions require a high-school or
official-award basis and a source; `eligible: false` excludes a player.
Unverified first-year entrants stay out of the rookie race. The datasets do
not establish that every overseas league has been checked.

Juniors career histories stay within the juniors division. Repeated
school/name identities link across seasons when jersey numbers also match;
other aliases and transfers require profile overrides. Unverified full names
remain the official box-score abbreviations.

## How it works
1. `scrape_uaap.py` downloads every game's box score from uaap.livestats.ph (`/tournaments/uaap-season-<N>-men-s-basketball?game_id=<id>`) and writes `data/s<N>/games.csv` and `data/s<N>/player_game_stats.csv`.
2. `build_site_data.py` splits UAAP games into the **1st Round** (games 1–7), **2nd Round** (games 8–14), **Regular Season** (both), and **Final Four** (semifinals and Finals). Seeding tiebreakers appear under **Extra Games** and count only toward seeding. The builder computes averages, standings, league ranks and Statistical Points, and writes `site/data/s<N>.json` plus `site/data/seasons.json`.
3. `site/` is a static website (HTML/CSS/JS, no build step) that reads those files.

NCAA full player names and their source URLs are stored separately from statistical
IDs in `data/ncaa_player_names.json`. The builder includes those names in player
profiles; lists use initial-and-surname labels and profile headings use full names.
`outputs/reconcile_ncaa_names.py` audits cached official play-by-play reports,
including substitution names. Its `--write` option reconciles the audit with
`data/ncaa_player_name_review.json` and the published Season 100 roster in
`data/ncaa100m/roster_names.json`. Conflicting names require an explicit review
entry. These files do not rename or merge statistical records.

Player cards include season history and career totals for UAAP Seasons 84–89
and NCAA Seasons 100–102. NCAA links use identical full names or reviewed entries
in `data/ncaa_history_links.json`; `ncaa_history.py` rejects conflicting same-season
or cross-division links. NCAA seniors and juniors have separate histories.

The **Stat Against Team** section uses original box-score totals for season and
career averages, including shooting percentages calculated from combined makes
and attempts. Opponent, stage and player-team filters share the same underlying
appearances. Selecting a season shows that season's game log and box-score links.
DNPs and seeding tiebreakers are excluded from averages. Both player game logs
include completed team games with DNP status, round, result and box-score link.
Missing box scores have a separate unavailable status and are excluded from
opponent averages.

Award titles link to `#/awards/<award>` histories for the selected league and
division. Histories list recorded winners by season, team, elimination-stage
SP/PAV and linked player cards, with a winning-team filter. Champion and Finals
MVP histories omit SP/PAV. Champion history shows finalists, series score and
Finals MVP; Finals MVP history shows the player's Finals averages instead of
the finalists column. Finals statistics use only Finals box scores,
with recorded Finals averages as a fallback. Unannounced or unrecorded awards are not filled from projections.
Season 89 MVP, ROY and Mythical Five records are sourced in `data/s89/season.json`.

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

## UAAP player bio captions

`scrape_player_profiles.py` reads captions from Basketball Zone's
[UAAP Player Profile album](https://www.facebook.com/media/set/?vanity=gwapogibasketballzone&set=a.206289988417092).
It uses the Python 3.9+ standard library and matches players against the generated
UAAP and NCAA rosters. It writes only its own cache and bio exports.

For the live album, use an authorized Meta app and token. The script reads
`/{album_id}/photos?fields=id,name,link` through the [Graph API](https://developers.facebook.com/docs/graph-api/reference/album/photos/).
Meta documents [photo field access](https://developers.facebook.com/docs/graph-api/reference/photo/)
and [Page Public Content Access](https://developers.facebook.com/documentation/development/features-reference/page-public-content-access/).
Access to the page, album, and photo fields depends on the app's approved
features and token permissions. The public Facebook link alone does not grant
API access. Supply the token as `FACEBOOK_ACCESS_TOKEN` in your local environment
and use the Graph version enabled for your app.

```powershell
python scrape_player_profiles.py --graph --graph-version v25.0
python scrape_player_profiles.py --graph --graph-version v25.0 --refresh
```

Use your app's version in place of the example. Each Graph page is checkpointed
under `cache/player_profiles/`. Run the same Graph command after an interruption
to resume. The completed cache is reused until `--refresh`, and a refresh keeps
the last completed cache available until the new scan finishes.

If Meta access is unavailable, save captions you can access locally and import
them. Each caption needs its individual photo or post URL. A TXT file holds one
caption and begins with `Source URL: https://www.facebook.com/.../posts/...`.
JSON expects an array of objects, JSONL takes one object per line, and CSV uses
`source_url,caption` headers with multiline captions quoted. For example:

```json
[
  {
    "source_url": "https://www.facebook.com/gwapogibasketballzone/posts/758571213188964/",
    "caption": "Name: Aaron James Buensalida\nBirthday: June 14, 2002"
  }
]
```

```powershell
python scrape_player_profiles.py --import-captions captions.jsonl
python scrape_player_profiles.py --cached
```

The script merges matching profiles into `data/player_bio.csv` and sends
unmatched, ambiguous, and malformed profile entries to `data/player_bio_unmatched.csv`.
Both exports preserve individual sources. A matching name and a source-reported
birthday have separate statuses. Conflicting values and their sources are kept
in `conflicts_json` for review. Incomplete birthdays stay in `birthday_raw`.
Only a complete, nonconflicting birthday produces ages. Later imports fill
empty fields. If a source disagrees with a saved value, the export keeps the
saved value and records the alternatives and their sources for review.

Current age is calculated as of the run date in Manila. Historical ages use the
league's opening day and can be calculated for any player with a full birthday.
These ages measure age at opening and do not determine league eligibility.

| Season | Opening date |
| --- | --- |
| 84 (2021–22) | [2022-03-26](https://www.ust.edu.ph/wp-content/uploads/2022/03/CI43-UAAP-Season-84.pdf) |
| 85 (2022–23) | [2022-10-01](https://www.ust.edu.ph/wp-content/uploads/2022/09/CI16-UAAP-Season-85-Kick-Off-Ceremonies.pdf) |
| 86 (2023–24) | [2023-09-30](https://www.ust.edu.ph/wp-content/uploads/2023/09/CI10-UAAP-Season-86-Kickoff-Activities.pdf) |
| 87 (2024–25) | [2024-09-07](https://www.ust.edu.ph/wp-content/uploads/2024/09/CI04-UAAP-Season-87-Kickoff-Activities.pdf) |
| 88 (2025–26) | [2025-09-19](https://www.ust.edu.ph/wp-content/uploads/2025/09/C11-UAAP-SEASON-88-KICKOFF-ACTIVITIES-AND-OPENING-CEREMONIES.pdf) |
| 89 (2026–27) | [2026-09-12](https://www.feu.edu.ph/the-golden-tamaraw-that-carried-vice-ganda/) |

## FIBA player profiles

`scrape_fiba_profiles.py` discovers IDs from Philippine competition rosters
and player listings. It checks names against both leagues before fetching
profiles. A unique documented alias can match a player. Initial-only and
ambiguous matches go to review. Use `--fields birthday` to restrict collection
to missing or incomplete birthdays. The default looks for gaps in birthday,
height, position, school, or nationality.

If you have permission to collect and cache the selected pages, enable live
HTTP with `--authorized-web`. Review the [FIBA site terms](https://www.fiba.basketball/en/terms-and-conditions)
and any competition-specific terms before enabling it. FIBA also offers a
[subscription data API](https://gdap-portal.fiba.basketball/documentation).
Live collection checks robots.txt, uses one rate-limited Requests session,
and stops on access or rate-limit responses. IDs come from actual links in
rosters and listings. FIBA redirected the known numeric URL `/en/players/386297`
to its named profile. The collector uses the full profile links discovered from
rosters and listings.

~~~powershell
python -m pip install requests beautifulsoup4
python scrape_fiba_profiles.py --authorized-web --fields birthday --benchmark 5
python scrape_fiba_profiles.py --authorized-web --fields birthday
~~~

Use `--roster-url URL` to select a permitted competition listing. Run the
benchmark with the same options as the full run. It reports the first pass and
the repeat pass using the same cache, without changing the bio exports. The
first pass can reuse earlier cache entries.

For offline use, supply a manifest with HTML you are authorized to save. Paths
are relative to the manifest. A profile's FIBA ID comes from its URL. The
manifest can combine roster pages with individual saved profiles.

~~~json
{
  "rosters": [
    {
      "url": "https://www.fiba.basketball/en/events/fiba-u18-asiacup-2024/teams/philippines",
      "path": "philippines-u18.html"
    }
  ],
  "profiles": [
    {
      "url": "https://www.fiba.basketball/en/players/364431-marc-daniel-javier-burgos",
      "path": "marc-burgos.html",
      "name": "Marc Daniel Javier Burgos"
    }
  ]
}
~~~

~~~powershell
python scrape_fiba_profiles.py --manifest fiba-pages.json --benchmark 5
python scrape_fiba_profiles.py --manifest fiba-pages.json
python scrape_player_profiles.py --import-captions data/player_bio_sources.json --cached
~~~

The SQLite cache in `cache/player_profiles/fiba.sqlite3` stores HTML and
parsed facts by profile ID. Running the same command resumes using the saved
pages. Use `--refresh` to reread selected pages or replace them with newly saved
HTML. Rendered HTML saved through an authorized browser or TinyFish fallback
uses the same manifest. The exports include the local player ID, source player
IDs, source URLs, and verification status. Check `data/player_bio_unmatched.csv`
for unmatched imported profiles and `cache/player_profiles/fiba-roster-review.json`
for ambiguous roster links.

## Historical UAAP seasons
The current LiveStats website only lists Season 87 onward. The schedule for Seasons 84–86 was built from these sources:
- **Wikipedia** (the season's tournament page): every elimination score, each team's game order, the playoff games with their dates and game leaders, the awards, Mythical Five, Players of the Week, official SP leaders, season stat leaders and the FSA list.
- **pbaannual1998.neocities.org** team pages (`/uaap/seniors/season/<year>/<year>uaap<team><season>`): game dates where the team page's final score matches Wikipedia's.
- **Ligang Pinoy**: [Season 84 elimination schedule](https://ligangpinoy.blogspot.com/2022/04/uaap-2022-season-84-complete-schedule.html) and [Season 86 roster heights](https://ligangpinoy.blogspot.com/2023/09/uaap-2023-season-86-teams-lineup-roster-players.html).

`python import_history.py` writes the fallback schedules and playoff game leaders (add `--refresh` to download the pages again). It skips seasons with archived player box scores. The awards and leader lists are maintained in each `season.json`. Before Season 88 an FSA could win MVP (Malick Diouf, Season 85).

Season 85 and 86 box scores come from the [original UAAP LiveStats captures](https://web.archive.org/web/20231207180347/https://uaap.livestats.ph/tournaments/uaap-season-86-men-s?game_id=62) in the Internet Archive. For Season 85 Finals Games 1 and 3, the importer uses the final UAAP box-score sheets transcribed in `data/s85/final_box_scores.csv`. The importer checks teams, dates and final scores, then checks that each team's player points add up to its final score. It keeps the site's existing game IDs. Player-level technical and unsportsmanlike foul counts are unavailable, so calculated Statistical Points are estimates.

```
python import_uaap_archive.py                  # download and import all 62 Season 86 games
python import_uaap_archive.py --cached         # rebuild from cached snapshots
python import_uaap_archive.py --season 85
python build_site_data.py --season 85
python build_site_data.py --season 86
```

If some captures fail to download, rerun the importer to retry the missing games.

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
- **MVP and Mythical Five go by PAV** (Player Average Value), not SPs. The formula is `(PTS + 2×REB + 2×AST + 2×STL + 2×BLK − 2×TO + 15×wins − 5×player technical/flagrant fouls) ÷ games`, cut to two decimals. It reproduces all five published Season 102 Mythical Five PAVs with independently recorded penalty fouls. Published official PAVs still take precedence, while `calculated_sp` preserves the computed result for verification and Most Improved comparisons.
- Player technical/flagrant foul records extracted from cached LiveStats play-by-play are in `data/ncaa_penalty_fouls.json`, with the source tournament URL and game IDs. Coach/team fouls are excluded. Missing cached games and games without play-by-play are recorded as coverage gaps, not proof of zero fouls. Season 100 men's cached pages lack play-by-play, and four Season 102 men's playoff pages are missing; affected calculated PAVs may omit deductions.
- NCAA averages and shooting percentages are recomputed from box-score totals to two decimal places, and the interface displays two decimal places (for example, `17.08`, not `17.1`). Game counts and counting totals stay integers. Run `python outputs/verify_ncaa_stats.py` and `node outputs/verify_ncaa_ui.cjs` to check the generated averages, PAV provenance and award ladders.
- Reviewed spelling and initial variants live in `data/ncaa_player_aliases.json`. The build merges these names before computing player totals, qualification, rankings, game logs, trends and rookie evidence; raw CSVs remain unchanged. Review candidates with `python outputs/audit_ncaa_names.py`; validate merges with `python outputs/verify_ncaa_aliases.py`. Shared surnames alone do not establish a match: reviewed pairs have matching teams and jerseys and never appear together in a game.
- `data/ncaa_player_disambiguations.json` separates different players sharing the same source abbreviation, using their jersey numbers. This distinguishes RC and Richi Calimag and the two Season 100 juniors EAC Castillos. The unconfirmed name of EAC #10 remains `E. Castillo (#10)` instead of inventing a full name.
- Season 102 Freshman of the Year covers first-college-season players from high school. Unambiguous Season 101 NCAA juniors appearing in Season 102 seniors are confirmed freshman/rookie candidates; players from other high-school systems can be added through sourced reviews in `data/ncaa102m/award_eligibility.json`. All freshmen also enter the Rookie of the Year pool. First-time NCAA seniors players with prior college experience elsewhere, including overseas colleges, enter only the rookie pool. Returning NCAA seniors do not become rookies after transferring schools. Unverified newcomers remain explicitly flagged, and the games-played requirement still applies. Run `python outputs/verify_ncaa_eligibility.py` to validate these rules.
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

Season 84 roster cards use the full names and listed years in `data/s84/roster.json`. Each `short_name` is the roster label and is unique within its team. The optional `history_ids` map links the roster entry to later box-score IDs, including transfers and name changes.

`data/uaap_player_names.json` is the canonical display-name registry for Seasons 84–89. It is keyed by season and `TEAM|Box-score name`, including documented aliases, and the build requires every UAAP player profile to have an entry so a player keeps the same verified full name across seasons.

Edit `data/s89/player_profiles.json` to update the names, heights, and Season 89 playing years shown on player pages. Each entry uses the same `TEAM|Box-score name` ID as the game stats. Run `python build_site_data.py` after making changes.

`data/uaap_careers.json` records documented debuts, appearances, and gaps across Seasons 84–89. Each career uses the box-score ID for each season to link aliases and transfers. The timeline year counts from the debut, including documented seasons spent in residency or on Team B. The Season played column counts appearances by season. Earlier profiles also use Season 89 roster years where a career is undocumented.

Use a season’s `player_aliases` map to merge spelling variants within its box scores. Use a career entry with `history_only` to connect confirmed appearances across seasons where the full playing timeline is unknown. The site uses the career entry’s short name as the display label across linked seasons while keeping each season’s box-score ID for stats and links.

For documented transfers, the career entry records the residency season, destination, eligibility deduction, and source. The Eligibility used column adds the deduction to the number of seasons played. The standard cap is five, and a documented lower limit can override it. Any remaining balance is subject to the UAAP’s age and high-school graduation cutoffs.

Names, heights, and one-and-done labels come primarily from the supplied roster. Playing years and missing heights use published Season 89 roster listings for [Adamson](https://en.wikipedia.org/wiki/Adamson_Soaring_Falcons_basketball#Roster), [Ateneo](https://en.wikipedia.org/wiki/Ateneo_Blue_Eagles_men%27s_basketball#Roster), [La Salle](https://en.wikipedia.org/wiki/De_La_Salle_Green_Archers_basketball#Roster), [FEU](https://en.wikipedia.org/wiki/FEU_Tamaraws_basketball#Roster), [NU](https://en.wikipedia.org/wiki/NU_Bulldogs_basketball#Roster), [UE](https://en.wikipedia.org/wiki/UE_Red_Warriors_basketball#Roster), [UP](https://en.wikipedia.org/wiki/UP_Fighting_Maroons_men%27s_basketball#Roster), and [UST](https://en.wikipedia.org/wiki/2026_UST_Growling_Tigers_basketball_team#Roster). [The GAME's Season 89 reporting](https://thegame.ph/sports/basketball/uaap-season-89-underperformers-round-2/) lists Andrew Bongo as third-year. A missing playing year displays as “Unconfirmed.”

Profiles without a recorded Season 89 appearance appear as DNP on the Players and team pages. A profile can include a `note` for documented context. [Season 89 coverage lists Jarl Artango as a rookie](https://tiebreakertimes.com.ph/tbt/nash-racela-focused-on-adamsons-uaap-89-campaign-amid-contract-uncertainty), and [La Salle coach Topex Robinson listed Bonn Ervin Daja for Season 90](https://www.philstar.com/about-us/sports/2026/08/16/2549585/archers-sweep-utl-meet).

## Awards race (Statistical Points)
The Awards page projects every individual award from UAAP Statistical Points (SPs) per game:

- **MVP**: top local player
- **Rookie of the Year** (FSAs eligible): highest-ranked eligible player listed as `1st year`. One-and-done and two-and-through players are ineligible.
- **Best FSA**: first given in Season 88, and only when an FSA tops the overall SP race (Season 87 predates the award; no FSA topped the Season 88 race, so none was given)
- **Mythical Team race (Seasons 84–89)**: the top four eligible locals and the top eligible FSA by SP. The FSA spot stays open if no FSA qualifies.

From Season 85, SPs are computed like this:

```
SP = ( 2 × [PTS + REB + 2×AST + 2×STL + BLK]
       − turnovers − 5 × technical/unsportsmanlike fouls
       + 15 × team wins he played in ) ÷ games played
```

Season 84 used the same weight for points, rebounds, assists, steals, and blocks. The league doubled the weight of assists and steals in Season 85. In Season 84, FSAs could win MVP and the Mythical Five had a one-FSA limit. [Season 84 selections](https://tiebreakertimes.com.ph/tbt/tamayo-phillips-make-mythical-team-as-uaap-says-all-league-team-is-positionless/239467) · [Season 85 formula change](https://tiebreakertimes.com.ph/tbt/malick-diouf-set-to-be-named-uaap-85-mens-mvp)

The later formula reproduces all 17 published Season 88 SP values exactly: the final ladder (Pasaol 81.5, Phillips 80.429, Akowe 79.286, ...) and the 1st-round ladder. The weights are in `build_site_data.py` (`SP_ASSIST_STEAL_WEIGHT`, `PENALTY_FOUL_POINTS`, `WIN_BONUS`).

Technical, unsportsmanlike (LiveStats calls these "flagrant") and disqualifying fouls come from each game's play-by-play and are stored in the `penalty_fouls` column. New games pick this up automatically. To fill it in for games already in the CSV, run `python scrape_uaap.py --fouls`. Team and bench technicals aren't charged to a player.

## Ranking rules
- Players must play in at least 50% of their team's games in that round to be ranked.
- FG% and FGM need 30+ total FGA; 3P% and 3PM need 30+ total 3PA; FT% and FTM need 30+ total FTA.
- Standings: win %, then head-to-head among tied teams, then point differential.

Data: UAAP LiveStats (uaap.livestats.ph) and NCAA LiveStats (ncaa.livestats.ph). Personal, non-commercial project.
