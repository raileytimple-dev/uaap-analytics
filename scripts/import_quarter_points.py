"""Seasons 76, 77, 79, 80 and 81 points by quarter for each player, typed from the official sheets' "_quarters" pages.

Reads data/s<N>/source/raw/quarter_points.txt ("game <site game id>" then "TEAM jersey q1 q2 q3 q4 [ot]"), checks every row against
the player's total points in data/s81/player_game_stats.csv (matched by game, team and jersey), checks that a player
with points is never missing, and writes data/s81/quarter_points.json:
    {game_id: {team: {jersey: [q1, q2, q3, q4, ot]}}}
build_site_data.py merges it into the Season 81 box scores. Players with 0 points are left out of the text file.
"""
import json
import sys
from collections import defaultdict
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).parents[1]
SEASONS = ["76", "77", "79", "80", "81"]  # Season 81 site ids are the official game numbers; Seasons 76, 77, 79 and 80 use site ids (data/s<N>/README.md)


def parse(raw):
    games, game = defaultdict(lambda: defaultdict(dict)), None
    for number, line in enumerate(raw.read_text(encoding="utf-8").splitlines(), 1):
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        parts = line.split()
        if parts[0] == "game":
            game = int(parts[1])
            continue
        team, nums = parts[0], [int(x) for x in parts[2:]]
        if len(nums) not in (4, 5):
            sys.exit(f"{raw.name}:{number}: expected 4 or 5 numbers: {line}")
        key = parts[1]
        if key in games[game][team]:
            sys.exit(f"{raw.name}:{number}: duplicate jersey {key} for {team} in game {game}")
        games[game][team][key] = (nums + [0])[:4] + [nums[4] if len(nums) == 5 else 0]
    return games


def run(season):
    raw = ROOT / f"data/s{season}/source/raw/quarter_points.txt"
    out = ROOT / f"data/s{season}/quarter_points.json"
    games = parse(raw)
    stats = pd.read_csv(ROOT / f"data/s{season}/player_game_stats.csv", dtype={"jersey": str})
    stats["jersey"] = stats["jersey"].astype(str).str.replace(r"\.0$", "", regex=True)
    problems = []
    for game, teams in sorted(games.items()):
        rows = stats[stats["game_id"] == game]
        if rows.empty:
            problems.append(f"game {game}: no box score")
            continue
        for team in rows["team"].unique():
            if team not in teams:
                problems.append(f"game {game}: {team} missing")
        for team, players in teams.items():
            mine = rows[rows["team"] == team]
            by_jersey = {str(r.jersey): r for r in mine.itertuples()}
            for jersey, quarters in players.items():
                row = by_jersey.get(jersey)
                if row is None:
                    problems.append(f"game {game} {team} #{jersey}: no such player in the box score")
                elif sum(quarters) != row.pts:
                    problems.append(f"game {game} {team} #{jersey} {row.player}: quarters add to {sum(quarters)}, box score {row.pts}")
            for jersey, row in by_jersey.items():
                if row.pts and jersey not in players:
                    problems.append(f"game {game} {team} #{jersey} {row.player}: {row.pts} points but no quarter row")
    if problems:
        print("\n".join(problems))
        sys.exit(f"{len(problems)} problem(s)")
    out.write_text(json.dumps({str(g): t for g, t in sorted(games.items())}, separators=(",", ":")), encoding="utf-8")
    rows = sum(len(p) for t in games.values() for p in t.values())
    print(f"{len(games)} games, {rows} player rows -> {out.relative_to(ROOT)}")


def main():
    for season in SEASONS:
        if (ROOT / f"data/s{season}/source/raw/quarter_points.txt").exists():
            print(f"Season {season}: ", end="")
            run(season)


if __name__ == "__main__":
    main()
