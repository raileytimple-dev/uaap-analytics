"""Recover UAAP Seasons 85 and 86 box scores from the archived official LiveStats feed."""

import argparse
import csv
import json
import re
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from pathlib import Path

from scrape_uaap import BeautifulSoup, HEADERS, OUTPUT_FIELDS, minutes_to_float, normalize_team, requests

ARCHIVE = "https://web.archive.org"
ROOT = Path(__file__).resolve().parents[1]
# This later replay has the final score. The earlier stats endpoint was
# captured before Adamson's last point.
FINAL_REPLAYS = {85: {57: ("20221207234629", "?game_id=57")}}


def use_season(season):
    global SEASON, ORIGINAL, CACHE, DATA
    SEASON = season
    ORIGINAL = f"https://uaap.livestats.ph/tournaments/uaap-season-{season}-men-s"
    CACHE = ROOT / "cache" / f"s{season}"
    DATA = ROOT / "data" / f"s{season}"


use_season(86)


def download():
    CACHE.mkdir(parents=True, exist_ok=True)
    response = requests.get(
        f"{ARCHIVE}/cdx/search/cdx",
        params={"url": f"{ORIGINAL}*", "filter": "statuscode:200",
                "output": "json", "collapse": "urlkey"},
        headers=HEADERS, timeout=30,
    )
    response.raise_for_status()
    captures, pages = {}, {}
    for _, timestamp, url, *_ in response.json()[1:]:
        match = re.fullmatch(re.escape(ORIGINAL) + r"/games/(\d+)/stats", url)
        if match:
            captures[int(match[1])] = (timestamp, url)
        elif (match := re.fullmatch(re.escape(ORIGINAL) + r"\?game_id=(\d+)", url)):
            pages[int(match[1])] = (timestamp, url)
    captures = {**pages, **captures}
    for game, (timestamp, suffix) in FINAL_REPLAYS.get(SEASON, {}).items():
        captures[game] = (timestamp, f"{ORIGINAL}{suffix}")
    print(f"Found {len(captures)} archived game IDs", flush=True)

    def save(session, game):
        path = CACHE / f"{game}.js"
        if path.exists():
            return
        timestamp, url = captures[game]
        for attempt in range(5):
            try:
                response = session.get(f"{ARCHIVE}/web/{timestamp}id_/{url}", timeout=30)
                response.raise_for_status()
                if "game-stats-container" not in response.text:
                    raise ValueError(f"Archive response for game {game} contains no stats")
                path.write_bytes(response.content)
                time.sleep(2)
                return
            except requests.RequestException:
                if attempt == 4:
                    raise
                time.sleep(2 ** attempt)

    def fetch_batch(games):
        failed = []
        with requests.Session() as session:
            session.headers.update(HEADERS)
            for game in games:
                try:
                    save(session, game)
                except (requests.RequestException, ValueError) as error:
                    print(f"Game {game}: {error}", flush=True)
                    failed.append(game)
        return failed

    game_ids = sorted(captures)
    with ThreadPoolExecutor(max_workers=2) as workers:
        failed = sorted(game for batch in workers.map(fetch_batch, (game_ids[::2], game_ids[1::2]))
                        for game in batch)
    if failed:
        raise ValueError(f"Could not download archived games {failed}; rerun to retry them")
    print(f"Cached {len(captures)} archived box scores in {CACHE}")


def matchup(date, scores):
    return date, tuple(sorted(scores.items()))


def short_name(name):
    words = name.split()
    if len(words) == 1:
        return name
    surname = len(words) - 1
    if words[surname].rstrip(".").lower() in {"jr", "ii", "iii", "iv"}:
        surname -= 1
    while surname > 1 and words[surname - 1].lower() in {"de", "dela", "del", "la", "los", "dos", "san"}:
        surname -= 1
    return f"{words[0][0]}. {' '.join(words[surname:])}"


def parse_player(cells):
    jersey, name, minute = cells[:3]
    if len(cells) != 22:
        raise ValueError(f"Unexpected stat columns for {name}: {cells}")
    shot_pairs = [tuple(map(int, cells[i].split("/"))) for i in (3, 5, 7, 9)]
    counts = ("oreb", "dreb", "reb", "ast", "tov", "stl", "blk", "pf",
              "fouls_drawn", "plus_minus", "pts")
    return {
        "jersey": jersey, "full_name": name.lstrip("*").strip(), "pos": "",
        "starter": name.startswith("*"), "dnp": minute == "00:00",
        "min": minutes_to_float(minute),
        **dict(zip(("fgm", "fga", "fg2m", "fg2a", "fg3m", "fg3a", "ftm", "fta"),
                   (number for pair in shot_pairs for number in pair))),
        **dict(zip(counts, map(int, cells[11:]))),
        "penalty_fouls": "",  # The snapshots contain box scores, not play-by-play.
    }


def parse_snapshot(path):
    # Decode the archived JavaScript string as data. Do not execute the script.
    source = path.read_text(encoding="utf-8-sig")
    encoded = re.search(r"\.innerHTML\s*=\s*(\"(?:\\.|[^\"\\])*\")", source)
    if encoded:
        requested = re.search(r'window\.history\.replaceState\(null, null, "\?game_id=(\d+)"\)', source)
        if not requested or requested[1] != path.stem:
            raise ValueError(f"Archive endpoint ID mismatch in {path}")
        # Rails also escapes apostrophes, backticks and dollar signs in JS strings.
        literal = re.sub(r"\\.", lambda m: m[0][1:] if m[0][1] in "'`$" else m[0], encoded[1])
        source = json.loads(literal)
    soup = BeautifulSoup(source, "html.parser")
    game_no = soup.select_one("#game-no")
    if not game_no or not re.fullmatch(r"Game No\.: \d+", game_no.get_text(strip=True)):
        raise ValueError(f"Missing game number in {path}")
    location = soup.select_one("#location").get_text(strip=True)
    venue, month_day, year_time = location.rsplit(",", 2)
    year = year_time.split()[0]
    date = datetime.strptime(f"{month_day.strip()}, {year}", "%B %d, %Y").strftime("%m/%d/%y")
    scores = {}
    for side in soup.select("#final-scores .team"):
        team = normalize_team(side.select_one(".team-logo").get_text(strip=True))
        scores[team] = int(side.select_one(".team-score").get_text(strip=True))
    boxes = {}
    for section in soup.select("section.team-stats"):
        logo = section.select_one(".team-header img")["src"]
        team = normalize_team(Path(logo).stem)
        rows = []
        for row in section.select("tbody tr"):
            if row.select_one("td.player-name"):
                rows.append(parse_player([cell.get_text(strip=True) for cell in row.find_all("td")]))
        boxes[team] = rows
    if len(scores) != 2 or None in scores or boxes.keys() != scores.keys():
        raise ValueError(f"Team mismatch in {path}: {scores}")
    for team, rows in boxes.items():
        if not rows or sum(player["pts"] for player in rows) != scores[team]:
            raise ValueError(f"Player scoring does not match the {team} final score in {path}")
    return date, venue.strip(), scores, boxes


def write_csv(path, rows, fields):
    with path.open("w", newline="", encoding="utf-8") as output:
        writer = csv.DictWriter(output, fieldnames=fields)
        writer.writeheader()
        writer.writerows(rows)


def load_final_sheets(schedule):
    """Load final box-score sheets for games with unfinished archive captures."""
    path = DATA / "final_box_scores.csv"
    if not path.exists():
        return {}
    with path.open(newline="", encoding="utf-8") as file:
        rows = csv.DictReader(file)
        if rows.fieldnames != OUTPUT_FIELDS:
            raise ValueError(f"Unexpected player stat columns in {path}")
        by_game = {}
        for row in rows:
            row["game_id"] = int(row["game_id"])
            by_game.setdefault(row["game_id"], []).append(row)

    games = {int(game["game_id"]): game for game in schedule}
    final_sheets = {}
    for game_id, players in by_game.items():
        game = games[game_id]
        scores = {game[f"team_{side}"]: int(game[f"score_{side}"]) for side in ("a", "b")}
        seen = set()
        for row in players:
            teams = {row["team"], row["opponent"]}
            player = (row["team"], row["player"])
            if (teams != scores.keys() or row["date"] != game["date"]
                    or int(row["season"]) != SEASON or player in seen):
                raise ValueError(f"Invalid final sheet row for game {game_id}: {row}")
            seen.add(player)
        for team, score in scores.items():
            team_rows = [row for row in players if row["team"] == team]
            if not team_rows or sum(int(row["pts"]) for row in team_rows) != score:
                raise ValueError(f"Player scoring does not match the {team} final score for game {game_id}")
        final_sheets[(game["date"], frozenset(scores))] = (matchup(game["date"], scores), players)
    return final_sheets


def import_games(allow_incomplete_playoffs=False):
    with (DATA / "games.csv").open(newline="", encoding="utf-8") as file:
        schedule = list(csv.DictReader(file))
    remaining = {matchup(game["date"], {game[f"team_{side}"]: int(game[f"score_{side}"])
                                         for side in ("a", "b")}): game for game in schedule}
    if len(schedule) != 62 or len(remaining) != 62:
        raise ValueError("Expected 62 distinct scheduled games")
    final_sheets = load_final_sheets(schedule)
    profiles, players = {}, []
    for match, sheet_players in final_sheets.values():
        remaining.pop(match)
        players.extend(sheet_players)
    for path in sorted(CACHE.glob("*.js"), key=lambda path: int(path.stem)):
        n = int(path.stem)
        date, venue, scores, box = parse_snapshot(path)
        if (date, frozenset(scores)) in final_sheets:
            continue
        game = remaining.pop(matchup(date, scores), None)
        if not game:
            # The older schedule has dates missing or transcribed from third parties.
            # Fix a date only when the two teams and both scores identify one game.
            result = matchup(date, scores)[1]
            matches = [key for key in remaining if key[1] == result]
            if len(matches) == 1:
                game = remaining.pop(matches[0])
        if not game:
            if allow_incomplete_playoffs and any(
                int(entry["game_id"]) > 56 and key[0] == date
                and {team for team, _ in key[1]} == scores.keys()
                for key, entry in remaining.items()
            ):
                print(f"Skipping non-final playoff capture {n}: {date} {scores}")
                continue
            raise ValueError(f"Archive game {n} could not be matched: {date} {scores}")
        game["date"] = date
        if not game["venue"]:
            game["venue"] = {"MOA": "SM Mall of Asia Arena"}.get(venue, venue)
        for team, rows in box.items():
            opponent = next(code for code in box if code != team)
            seen = set()
            for row in rows:
                full_name = row.pop("full_name")
                player = short_name(full_name)
                if player in seen:
                    raise ValueError(f"Duplicate {team} player {player} in archive game {n}")
                seen.add(player)
                profiles[f"{team}|{player}"] = {"full_name": full_name}
                players.append({"season": SEASON, "game_id": int(game["game_id"]), "date": date,
                                "team": team, "opponent": opponent, "player": player, **row})
    if remaining and (not allow_incomplete_playoffs
                      or any(int(game["game_id"]) <= 56 for game in remaining.values())):
        missing_ids = sorted(int(game["game_id"]) for game in remaining.values())
        raise ValueError(f"Unmatched local schedule game IDs: {missing_ids}")

    config = json.loads((DATA / "season.json").read_text(encoding="utf-8"))
    fsa = []
    for award in config.get("fsa", []):
        team, name = award["team"], award["full_name"]
        player = award.get("player") or short_name(name)
        if f"{team}|{player}" not in profiles:
            raise ValueError(f"Could not match foreign student-athlete {name} ({team})")
        profiles[f"{team}|{player}"]["full_name"] = name
        fsa.append({"team": team, "player": player})
    write_csv(DATA / "player_game_stats.csv", sorted(players, key=lambda row: row["game_id"]), OUTPUT_FIELDS)
    write_csv(DATA / "games.csv", schedule, schedule[0].keys())
    if fsa:
        write_csv(DATA / "fsa.csv", fsa, ["team", "player"])
    (DATA / "player_profiles.json").write_text(
        json.dumps(dict(sorted(profiles.items())), ensure_ascii=False, indent=2) + "\n", encoding="utf-8",
    )
    print(f"Imported {len(schedule) - len(remaining)}/{len(schedule)} verified games "
          f"and {len(players)} player-game rows")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--season", type=int, choices=(85, 86), default=86)
    parser.add_argument("--cached", action="store_true", help="import existing snapshots with no network calls")
    parser.add_argument("--download-only", action="store_true", help="cache snapshots without importing")
    parser.add_argument("--allow-incomplete-playoffs", action="store_true",
                        help="require every regular-season box score; skip unfinished playoff captures")
    args = parser.parse_args()
    use_season(args.season)
    if not args.cached:
        download()
    if not args.download_only:
        import_games(args.allow_incomplete_playoffs)
