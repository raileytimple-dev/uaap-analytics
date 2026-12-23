# RAInalytics

**Ask anything about Philippine college basketball.** RAInalytics is a StatMuse-style stats site for the
UAAP and NCAA (Philippines): type a question like *"Who led UAAP Season 89 in scoring?"*, *"Lagat vs Llemit"*
or *"UP vs La Salle"* and get a one-sentence answer with the table behind it, plus full standings, leaders,
player careers, team pages, brackets, awards and box scores.

| League | Seasons | What's included |
| --- | --- | --- |
| UAAP men's | 57–89 | Results and standings for every season; full box scores, player stats and careers for 82 and 84–89 |
| UAAP juniors' (boys) | 87–88 | Box scores, player stats and juniors-only careers |
| NCAA men's and juniors' | 100–102 | Box scores, player stats, PAV award races and careers |

It is a static site (HTML, CSS and plain JavaScript, no build step) generated from the data in `data/`,
and deployed to GitHub Pages from `site/` on every push to `main`.

## Project layout

```
site/                 The website (this folder is what gets deployed)
  index.html          Page shell: header, search box, navigation
  styles.css          Design system: light/dark tokens, team colors, components
  js/core.js          Shared helpers: formatting, names, links, sortable tables
  js/search.js        The "Ask" engine: reads questions, answers them from data/search-index.json
  js/pages/*.js       One file per page (home, standings, leaders, player, teams, awards, ...)
  js/router.js        URL routing, season loading, league switcher, theme toggle
  data/               Generated JSON the site reads (do not edit by hand)
  assets/             Team logos and the source archive (original posts and images)
data/                 Source data: scraped box scores, season facts, name and career links
scripts/              Python that scrapes, imports and builds everything in site/data/
tests/                Verification scripts (run them all with tests/run_all.sh)
research/             Raw source material, including the X/Twitter archive (see research/README.md)
reports/              Generated audits and review lists (name consistency, Wikipedia audit, workbooks)
docs/DATA_NOTES.md    Detailed notes on sources, import rules and statistical definitions
box_scores/           Drop official stat-sheet photos here for scripts/scan_box_scores.py
```

`archive/` (ignored by git) holds one-off batch copies and retired scripts from earlier work. Nothing reads
it; delete it whenever you like.

## Run it locally

```powershell
pip install requests beautifulsoup4 pandas
python scripts/build_site_data.py          # rebuild every season, the season list and the search index
cd site
python -m http.server 8000                 # open http://localhost:8000
```

Open the site through a local server, not by double-clicking `index.html` (browsers block the data files).

## Everyday tasks

| Task | Command |
| --- | --- |
| Pull new UAAP games from LiveStats and rebuild | `python scripts/scrape_uaap.py --refresh` |
| Re-scrape one tournament | `python scripts/scrape_uaap.py --season 89` (or `ncaa102m`, `uaap88j`) |
| Rebuild one tournament | `python scripts/build_site_data.py --season 89` |
| Rebuild only the search index | `python scripts/build_search_index.py` |
| Rebuild the X/Twitter post catalog | `python scripts/build_twitter_catalog.py` |
| Read box-score photos into Excel | `python scripts/scan_box_scores.py` (setup in [docs/DATA_NOTES.md](docs/DATA_NOTES.md)) |
| Run every check | `bash tests/run_all.sh` (set `PYTHON` if `python` lacks pandas) |

Close the CSV files in Excel before refreshing; Excel locks them.

## How search works

`scripts/build_search_index.py` writes two files from the season data:

- `site/data/search-index.json` (~480 KB): each player-season, game and standings row, with players linked
  across seasons by the career links the builder already records. Loaded by the home and answer pages.
- `site/data/search-games.json` (~1.8 MB): every player game and team game from the box scores. Loaded only
  when a question needs it.

`site/js/search.js` reads a question for:

1. **Scope**: league, division and season ("NCAA 101", "UAAP juniors", "2024", "all time", "all leagues")
2. **Stage**: regular season, 1st/2nd round, playoffs/Final Four, semifinals, Finals
3. **Mode**: one game ("in a game", "career high"), per game, or career totals ("in history")
4. **Subject**: players (typo- and accent-tolerant), teams (names, nicknames, codes), a stat ("boards", "3P%",
   "SP") or a shooting split ("50 40 90", "40-40-80", "best shooting split")
5. **Intent**: leaders, single-game highs, career totals, Finals/playoff stats, team records, splits, a player's
   line or career highs, player vs player, team vs team, standings, champions

Try: *most assists in a Finals game*, *who has the most points in history*, *50 40 90*, *highest scoring team in
a game*, *biggest win in history*, *Kevin Quiambao career high*, *most points per game in the Finals Season 88*.

Leader answers use the same qualification rules as the site's leader boards (games played plus each season's
shot-attempt minimums); `tests/verify_search.cjs` checks that the search #1 matches the site's #1 in all 135
season/category boards.

## Data quality

- `reports/player-name-consistency.md` lists players whose linked seasons spell their name differently
  (nicknames, missing accents, typos copied from official sheets). Search finds every spelling; fix the
  source in `data/ncaa_player_names.json` or `data/uaap_player_names.json` to make pages consistent.
- Player profiles show the same facts for every league (position, height, year, birthday), with a dash when a
  fact has not been sourced yet, so gaps are visible instead of silently missing.
- See [docs/DATA_NOTES.md](docs/DATA_NOTES.md) for sources, eligibility rules, SP/PAV formulas and
  per-season caveats.

RAInalytics is an independent fan project and is not affiliated with the UAAP or the NCAA.
