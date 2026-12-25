"""
UAAP and NCAA (Philippines) basketball scraper
Sources: https://uaap.livestats.ph and https://ncaa.livestats.ph (official LiveStats)

What it does:
  1. Reads every game_id from the scoreboard strip on the tournament page
  2. Downloads each game page ONCE and caches it in ./cache/ (re-runs are instant)
  3. Parses both box scores and writes:
       data/games.csv              one row per game
       data/player_game_stats.csv  one row per player per game

Usage:
  pip install requests beautifulsoup4
  python scrape_uaap.py            # scrape everything (Season 89)
  python scrape_uaap.py --season 88  # scrape another season (87, 88 or 89)
  python scrape_uaap.py --season ncaa101m   # NCAA Season 101 men's (ncaa100m-ncaa102m)
  python scrape_uaap.py --season ncaa102j   # NCAA Season 102 juniors (ncaa100j-ncaa102j)
  python scrape_uaap.py --game 52  # test a single game and print it
  python scrape_uaap.py --refresh  # import new finals and rebuild site data
"""

import argparse
import csv
import os
import re
import subprocess
import sys
import time
from pathlib import Path

PROJECT_DIR = Path(__file__).resolve().parents[1]
LOCAL_DEPS = PROJECT_DIR / ".uaap-deps"
if LOCAL_DEPS.is_dir():
    sys.path.insert(0, str(LOCAL_DEPS))

import requests
from bs4 import BeautifulSoup

# tournament key -> LiveStats tournament page. UAAP keys are the season
# number (data/s<N>); NCAA keys are ncaa<season><m|j> (data/ncaa<season><m|j>).
TOURNAMENTS = {str(n): f"https://uaap.livestats.ph/tournaments/uaap-season-{n}-men-s-basketball"
               for n in (87, 88, 89)}
for _n in (87, 88):
    TOURNAMENTS[f"uaap{_n}j"] = f"https://uaap.livestats.ph/tournaments/uaap-season-{_n}-boys-basketball"
for _n in (100, 101, 102):
    TOURNAMENTS[f"ncaa{_n}m"] = f"https://ncaa.livestats.ph/tournaments/ncaa-season-{_n}-men-s"
    TOURNAMENTS[f"ncaa{_n}j"] = f"https://ncaa.livestats.ph/tournaments/ncaa-season-{_n}-juniors"
SEASONS = tuple(TOURNAMENTS)
SEASON = "89"            # set by --season
BASE_URL = CACHE_DIR = DATA_DIR = None


def use_season(season):
    """Point the scraper at one tournament: its LiveStats URL, cache and data folder."""
    global SEASON, BASE_URL, CACHE_DIR, DATA_DIR
    SEASON = str(season)
    BASE_URL = TOURNAMENTS[SEASON]
    folder = SEASON if SEASON.startswith(("ncaa", "uaap")) else f"s{SEASON}"
    CACHE_DIR = os.path.join("cache", folder)
    DATA_DIR = os.path.join("data", folder)


use_season(SEASON)
DELAY_SECONDS = 2  # be polite: one request every 2 seconds

HEADERS = {"User-Agent": "college-basketball-stats-portfolio-project (personal, non-commercial)"}

# Text that appears above each box score table -> standard team code
TEAM_ALIASES = {
    "UP": "UP", "UPIS": "UP",
    "LA SALLE": "DLSU", "DLSU": "DLSU", "DLSZ": "DLSU", "DE LA SALLE ZOBEL": "DLSU",
    "FEU": "FEU",
    "NU": "NU",
    "ATENEO": "ADMU", "ADMU": "ADMU",
    "UST": "UST",
    "ADU": "ADU", "ADAMSON": "ADU",
    "UE": "UE",
    # NCAA (the same school codes are used for the men's and juniors' teams)
    "AU": "AU", "CSB": "CSB", "CSJL": "CSJL", "EAC": "EAC", "JRU": "JRU",
    "LPU": "LPU", "MU": "MU", "SBU": "SBU", "SSCR": "SSCR", "SSC-R": "SSCR",
    "UPHSD": "UPHSD", "UPHD": "UPHSD",
}

# Box score header text -> clean column name
COLUMN_MAP = {
    "NO.": "jersey", "PLAYER": "player", "POS": "pos", "MINS": "min_raw",
    "PTS": "pts", "FG": "fg", "2P": "fg2", "3P": "fg3", "FT": "ft",
    "OFF": "oreb", "DEF": "dreb", "REB": "reb", "AST": "ast", "TO": "tov",
    "STL": "stl", "BLK": "blk", "PF": "pf", "FLS ON:": "fouls_drawn",
    "FLS ON": "fouls_drawn", "+/-": "plus_minus",
}

OUTPUT_FIELDS = [
    "season", "game_id", "date", "team", "opponent", "player", "jersey",
    "pos", "starter", "dnp", "min", "pts", "fgm", "fga", "fg2m", "fg2a",
    "fg3m", "fg3a", "ftm", "fta", "oreb", "dreb", "reb", "ast", "tov",
    "stl", "blk", "pf", "fouls_drawn", "plus_minus", "penalty_fouls",
]

# Play-by-play foul types that cost Statistical Points (LiveStats calls an
# unsportsmanlike foul "flagrant"; disqualifying fouls are counted too).
PENALTY_FOUL_TYPES = ("technical", "flagrant", "unsportsmanlike", "disqualifying")


# ---------- fetching ----------

def fetch(game_id=None, *, fresh=False, save=True):
    """Return page HTML, using the local cache when available."""
    os.makedirs(CACHE_DIR, exist_ok=True)
    name = f"game_{game_id}.html" if game_id else "tournament.html"
    path = os.path.join(CACHE_DIR, name)
    if not fresh and os.path.exists(path):
        with open(path, encoding="utf-8") as f:
            return f.read()

    url = f"{BASE_URL}?game_id={game_id}" if game_id else BASE_URL
    print(f"  downloading {url}")
    resp = requests.get(url, headers=HEADERS, timeout=30)
    resp.raise_for_status()
    time.sleep(DELAY_SECONDS)
    if save:
        with open(path, "w", encoding="utf-8") as f:
            f.write(resp.text)
    return resp.text


def get_game_ids(html):
    """All game_id values linked from the page (the scoreboard strip)."""
    ids = {int(m) for m in re.findall(r"game_id=(\d+)", html)}
    return sorted(ids)


# ---------- parsing helpers ----------

def to_int(text):
    text = (text or "").strip().replace("+", "")
    try:
        return int(text)
    except ValueError:
        return 0


def split_made_att(text):
    """'7-16' -> (7, 16)"""
    m = re.match(r"^\s*(\d+)\s*-\s*(\d+)\s*$", text or "")
    return (int(m.group(1)), int(m.group(2))) if m else (0, 0)


def minutes_to_float(text):
    """'34:58' -> 34.97"""
    m = re.match(r"^\s*(\d+):(\d+)\s*$", text or "")
    return round(int(m.group(1)) + int(m.group(2)) / 60, 2) if m else 0.0


def normalize_team(text):
    # "UP (M)", "SSCR (A)" (NCAA group), "EAC Mens (B)" -> the code
    t = re.sub(r"\([^)]*\)", "", text or "").strip().upper()
    if t in TEAM_ALIASES:
        return TEAM_ALIASES[t]
    first = t.split(" ")[0] if t else ""
    return TEAM_ALIASES.get(first) if first in TEAM_ALIASES and len(t.split()) <= 2 else None


def team_for_table(table):
    """Walk backwards from the table to the nearest team-name heading."""
    for i, s in enumerate(table.find_all_previous(string=True)):
        team = normalize_team(s)
        if team:
            return team
        if i > 300:
            break
    return None


def parse_game_details(soup):
    text = " ".join(soup.get_text(" ").split())
    date = re.search(r"GAME DETAILS\s*(\d{1,2}/\d{1,2}/\d{2,4})\s*(\d{1,2}:\d{2}\s*[AP]M)?", text, re.I)
    venue = re.search(r"VENUE\s*(.+?)\s*GAME DETAILS", text, re.I)
    return {
        "date": date.group(1) if date else "",
        "time": (date.group(2) or "") if date else "",
        "venue": venue.group(1).strip() if venue else "",
    }


def parse_box_scores(soup):
    """Return {team_code: [player_row_dict, ...]} for both teams."""
    results = {}
    for n, table in enumerate(soup.find_all("table")):
        if not table.select_one("td.player-name"):
            continue  # not a player box score table

        headers = [th.get_text(strip=True).upper() for th in table.select("thead th")]
        cols = [COLUMN_MAP.get(h) for h in headers]

        team = team_for_table(table) or f"TEAM_{len(results) + 1}"
        if team in results:  # same table repeated elsewhere on the page
            continue

        rows, section = [], ""
        for tr in table.select("tbody tr"):
            if "bsheader_type" in (tr.get("class") or []):
                section = tr.get_text(" ", strip=True).lower()  # 'starters' / 'bench'
                continue
            if not tr.select_one("td.player-name"):
                continue  # totals or spacer rows

            cells = [td.get_text(strip=True) for td in tr.find_all("td")]
            raw = {c: v for c, v in zip(cols, cells) if c}

            fgm, fga = split_made_att(raw.get("fg"))
            fg2m, fg2a = split_made_att(raw.get("fg2"))
            fg3m, fg3a = split_made_att(raw.get("fg3"))
            ftm, fta = split_made_att(raw.get("ft"))
            mins = minutes_to_float(raw.get("min_raw"))

            rows.append({
                "player": raw.get("player", "").strip(),
                "jersey": raw.get("jersey", ""),
                "pos": raw.get("pos", ""),
                "starter": "starter" in section,
                "dnp": mins == 0,
                "min": mins,
                "pts": to_int(raw.get("pts")),
                "fgm": fgm, "fga": fga, "fg2m": fg2m, "fg2a": fg2a,
                "fg3m": fg3m, "fg3a": fg3a, "ftm": ftm, "fta": fta,
                "oreb": to_int(raw.get("oreb")), "dreb": to_int(raw.get("dreb")),
                "reb": to_int(raw.get("reb")), "ast": to_int(raw.get("ast")),
                "tov": to_int(raw.get("tov")), "stl": to_int(raw.get("stl")),
                "blk": to_int(raw.get("blk")), "pf": to_int(raw.get("pf")),
                "fouls_drawn": to_int(raw.get("fouls_drawn")),
                "plus_minus": to_int(raw.get("plus_minus")),
            })
        results[team] = rows
    return results


def match_box_name(full_name, rows):
    """Play-by-play 'Mark Llemit' -> box score row 'M. Llemit' (same team)."""
    words = full_name.replace(".", " ").lower().split()
    if not words:
        return None

    def surname(row):
        name = row["player"].lower()
        return name.split(".", 1)[1].strip() if "." in name else name

    last = words[-1]
    by_surname = [r for r in rows if surname(r).split()[-1:] == [last]
                  or surname(r).replace(" ", "") == "".join(words[1:])]
    with_initial = [r for r in by_surname if r["player"][:1].lower() == words[0][:1]]
    for options in (with_initial, by_surname):
        if len(options) == 1:
            return options[0]
    return None


def parse_penalty_fouls(soup, box, game_id):
    """Count technical / unsportsmanlike / disqualifying fouls per player from the play-by-play."""
    counts = {}
    for event in soup.select("div.pbpa.pbptyfoul"):
        classes = [c.lower() for c in event.get("class", [])]
        if not any(t in classes for t in PENALTY_FOUL_TYPES):
            continue
        logo = event.select_one("img.team-logo")
        code = re.search(r"/images/([^/]+?)\.png", logo["src"]) if logo else None
        team = normalize_team(code.group(1)) if code else None
        if not team and SEASON.startswith("uaap"):
            # Season 87 boys' event logos are blank; the event's team class
            # still identifies the school. Never guess from the player name.
            event_team = event.select_one("div.team")
            label = " ".join(c for c in (event_team.get("class", []) if event_team else []) if c != "team")
            team = {"Bulldogs": "NU", "Blue Eagles": "ADMU", "Tamaraws": "FEU",
                    "Soaring Falcons": "ADU"}.get(label) or normalize_team(label)
        name_tag = event.select_one(".action strong")
        name = name_tag.get_text(" ", strip=True) if name_tag else ""
        row = match_box_name(name, box.get(team, [])) if team else None
        if row is None:  # coach, bench or team technical: not a player's foul
            print(f"  game {game_id}: {'/'.join(t for t in PENALTY_FOUL_TYPES if t in classes)} foul "
                  f"on '{name or '?'}' ({team or '?'}) not matched to a player, skipped")
            continue
        key = (team, row["player"])
        counts[key] = counts.get(key, 0) + 1
    return counts


# Cells the LiveStats box score gets wrong, settled from the same page's play-by-play (cache/s<N>/game_<id>.html).
# Applied to every scrape of the game; listed in docs/DATA_NOTES.md.
LIVESTATS_CORRECTIONS = {
    # Season 89 game 7: Rogers' missed dunk in Q3 is logged as "Dunk" with no point value, so the box counts it in
    # FG (1-4) but not in 2P (1-3). All four of his attempts were 2-pointers.
    ("89", 7): {"fix": {("ADMU", "G. Rogers"): {"fg2a": 4}}},
    # Season 89 game 26: UP's fifth starter, Rainer Maga, played the first 0:04 (subbed out for Payosing at 9:56 of
    # Q1, no stats, no score while he was on) but is missing from the box score.
    ("89", 26): {"add": [("UP", {"player": "R. Maga", "jersey": "23", "pos": "", "starter": True, "dnp": False,
                                 "min": round(4 / 60, 6), "pts": 0, "fgm": 0, "fga": 0, "fg2m": 0, "fg2a": 0,
                                 "fg3m": 0, "fg3a": 0, "ftm": 0, "fta": 0, "oreb": 0, "dreb": 0, "reb": 0, "ast": 0,
                                 "tov": 0, "stl": 0, "blk": 0, "pf": 0, "fouls_drawn": 0, "plus_minus": 0})]},
}


def apply_corrections(game_id, box):
    correction = LIVESTATS_CORRECTIONS.get((SEASON, int(game_id)), {})
    for (team, player), values in correction.get("fix", {}).items():
        row = next(r for r in box[team] if r["player"] == player)
        row.update(values)
    for team, row in correction.get("add", []):
        if not any(r["player"] == row["player"] for r in box[team]):
            box[team].append(dict(row))


def parse_game(game_id, html=None):
    soup = BeautifulSoup(fetch(game_id) if html is None else html, "html.parser")
    details = parse_game_details(soup)
    box = parse_box_scores(soup)
    if len(box) != 2:
        print(f"  ! game {game_id}: found {len(box)} box score tables, skipping")
        return None, []
    apply_corrections(game_id, box)
    penalties = parse_penalty_fouls(soup, box, game_id)
    for team, rows in box.items():
        for r in rows:
            r["penalty_fouls"] = penalties.get((team, r["player"]), 0)

    (team_a, rows_a), (team_b, rows_b) = box.items()
    score_a = sum(r["pts"] for r in rows_a)
    score_b = sum(r["pts"] for r in rows_b)
    game = {
        "season": SEASON, "game_id": game_id, **details,
        "team_a": team_a, "score_a": score_a,
        "team_b": team_b, "score_b": score_b,
        "winner": team_a if score_a > score_b else team_b,
    }
    players = []
    for team, opp, rows in ((team_a, team_b, rows_a), (team_b, team_a, rows_b)):
        for r in rows:
            players.append({"season": SEASON, "game_id": game_id,
                            "date": details["date"], "team": team,
                            "opponent": opp, **r})
    return game, players


# ---------- main ----------

def final_scores(html):
    soup = BeautifulSoup(html, "html.parser")
    finals = {}
    for link in soup.select("a.schedule-box[href*='game_id=']"):
        game_ids = get_game_ids(link["href"])
        scoreboard = " ".join(link.stripped_strings)
        match = re.search(r"(\d+)\s+Final\s+\D+?(\d+)\s*$", scoreboard)
        if game_ids and match:
            finals[game_ids[0]] = tuple(map(int, match.groups()))
    return finals


def refresh():
    """Import new finalized box scores and rebuild the site's data."""
    game_path = Path(DATA_DIR) / "games.csv"
    player_path = Path(DATA_DIR) / "player_game_stats.csv"
    with game_path.open(newline="", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        game_fields = reader.fieldnames
        games = list(reader)
    with player_path.open(newline="", encoding="utf-8") as f:
        players = list(csv.DictReader(f))

    known = {int(game["game_id"]) for game in games}
    finals = final_scores(fetch(fresh=True, save=False))
    if not finals:
        raise SystemExit("No finalized games found on the UAAP scoreboard. Existing data kept.")

    added = []
    for game_id in sorted(finals.keys() - known):
        html = fetch(game_id, fresh=True, save=False)
        game, rows = parse_game(game_id, html)
        if (not game or not rows or not game["date"]
                or game["team_a"] not in TEAM_ALIASES.values()
                or game["team_b"] not in TEAM_ALIASES.values()
                or sorted((game["score_a"], game["score_b"])) != sorted(finals[game_id])):
            raise SystemExit(f"Game {game_id}: box score does not match the final scoreboard. Existing data kept.")
        games.append(game)
        players = [row for row in players if int(row["game_id"]) != game_id]
        players.extend(rows)
        added.append(game_id)
        print(f"  game {game_id}: {game['team_a']} {game['score_a']} - "
              f"{game['score_b']} {game['team_b']} ({len(rows)} player rows)", flush=True)

    if added:
        for path, fields, rows in ((game_path, game_fields, games),
                                   (player_path, OUTPUT_FIELDS, players)):
            with path.with_suffix(".csv.tmp").open("w", newline="", encoding="utf-8") as f:
                writer = csv.DictWriter(f, fieldnames=fields)
                writer.writeheader()
                writer.writerows(rows)
        # Publish game IDs last so a retry still sees unfinished imports.
        for path in (player_path, game_path):
            path.with_suffix(".csv.tmp").replace(path)
    else:
        print("No new finalized games.", flush=True)

    subprocess.run([sys.executable, str(PROJECT_DIR / "scripts" / "build_site_data.py"), "--season", str(SEASON)], check=True)


def backfill_penalty_fouls():
    """Fill the penalty_fouls column for games already in the CSV (downloads each game once, then cached)."""
    player_path = Path(DATA_DIR) / "player_game_stats.csv"
    with player_path.open(newline="", encoding="utf-8") as f:
        players = list(csv.DictReader(f))

    totals = 0
    for game_id in sorted({int(r["game_id"]) for r in players}):
        soup = BeautifulSoup(fetch(game_id), "html.parser")
        box = parse_box_scores(soup)
        counts = parse_penalty_fouls(soup, box, game_id)
        for r in players:
            if int(r["game_id"]) == game_id:
                r["penalty_fouls"] = counts.get((r["team"], r["player"]), 0)
        for (team, player), n in counts.items():
            print(f"  game {game_id}: {team} {player} - {n} technical/unsportsmanlike")
        totals += sum(counts.values())

    tmp = player_path.with_suffix(".csv.tmp")
    with tmp.open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=OUTPUT_FIELDS)
        writer.writeheader()
        writer.writerows(players)
    tmp.replace(player_path)
    print(f"Done: {totals} penalty fouls recorded.")
    subprocess.run([sys.executable, str(PROJECT_DIR / "scripts" / "build_site_data.py"), "--season", str(SEASON)], check=True)


def main():
    ap = argparse.ArgumentParser()
    mode = ap.add_mutually_exclusive_group()
    mode.add_argument("--game", type=int, help="parse a single game_id and print it")
    mode.add_argument("--refresh", action="store_true", help="add new finalized games and rebuild site data")
    mode.add_argument("--fouls", action="store_true",
                      help="fill technical/unsportsmanlike fouls for existing games and rebuild site data")
    ap.add_argument("--season", default="89", choices=SEASONS,
                    help="UAAP men (87-89), UAAP juniors (uaap87j, uaap88j), or NCAA tournament; default 89")
    args = ap.parse_args()
    os.chdir(PROJECT_DIR)
    use_season(args.season)

    if args.refresh:
        os.chdir(PROJECT_DIR)
        refresh()
        return

    if args.fouls:
        os.chdir(PROJECT_DIR)
        backfill_penalty_fouls()
        return

    if args.game:
        game, players = parse_game(args.game)
        print(game)
        for p in players:
            print(p["team"], p["jersey"], p["player"], p["min"], "min,",
                  p["pts"], "pts,", f'{p["fgm"]}-{p["fga"]} FG,', p["reb"], "reb,",
                  p["ast"], "ast,", p["tov"], "TO", "(starter)" if p["starter"] else "")
        return

    print("Reading game list...")
    game_ids = get_game_ids(fetch())
    print(f"Found {len(game_ids)} games: {game_ids}")

    games, players = [], []
    for gid in game_ids:
        game, rows = parse_game(gid)
        if game and rows:
            games.append(game)
            players.extend(rows)
            print(f"  game {gid}: {game['team_a']} {game['score_a']} - "
                  f"{game['score_b']} {game['team_b']}  ({len(rows)} players)")

    os.makedirs(DATA_DIR, exist_ok=True)
    with open(os.path.join(DATA_DIR, "games.csv"), "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(games[0].keys()))
        w.writeheader()
        w.writerows(games)
    with open(os.path.join(DATA_DIR, "player_game_stats.csv"), "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=OUTPUT_FIELDS)
        w.writeheader()
        w.writerows(players)

    print(f"\nDone: {len(games)} games, {len(players)} player rows -> {DATA_DIR}/")


if __name__ == "__main__":
    main()
