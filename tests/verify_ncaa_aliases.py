"""Validate reviewed aliases and ensure the build preserves every source box score."""
import csv
import json
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
aliases_by_season = json.loads((ROOT / "data/ncaa_player_aliases.json").read_text(encoding="utf-8"))
disambiguations = json.loads((ROOT / "data/ncaa_player_disambiguations.json").read_text(encoding="utf-8"))
count = 0
for key, aliases in aliases_by_season.items():
    rows = list(csv.DictReader((ROOT / "data" / key / "player_game_stats.csv").open(encoding="utf-8")))
    for row in rows:
        row["player"] = disambiguations.get(key, {}).get(f"{row['team']}|{row['player']}|{row['jersey']}", row["player"])
    players = defaultdict(list)
    for row in rows:
        players[f"{row['team']}|{row['player']}"].append(row)
    for alias, canonical in aliases.items():
        target = f"{alias.split('|')[0]}|{canonical}"
        assert alias in players and target in players, (key, alias, "missing source name")
        a, b = players[alias], players[target]
        assert {r["jersey"] for r in a} & {r["jersey"] for r in b}, (key, alias, "jersey mismatch")
        assert not ({r["game_id"] for r in a} & {r["game_id"] for r in b}), (key, alias, "coexisting players")
        count += 1
    normalized = {(row["game_id"], row["team"], aliases.get(f"{row['team']}|{row['player']}", row["player"]))
                  for row in rows}
    assert len(normalized) == len(rows), (key, "duplicate player in a game")
    output = json.loads((ROOT / "site/data" / f"{key}.json").read_text(encoding="utf-8"))
    generated = {(str(gid), team, box["player"]): box
                 for gid, teams in output["box_scores"].items()
                 for team, boxes in teams.items() for box in boxes}
    for row in rows:
        name = aliases.get(f"{row['team']}|{row['player']}", row["player"])
        box = generated[(row["game_id"], row["team"], name)]
        for field in ("pts", "reb", "ast", "stl", "blk", "tov"):
            assert float(row[field]) == box[field], (key, name, field, "lost stats")
    for stage in output["stages"].values():
        assert not (set(aliases) & {p["id"] for p in stage["players"]}), (key, "alias still in ladder")
    assert all(output["player_aliases"][alias] == f"{alias.split('|')[0]}|{canonical}"
               for alias, canonical in aliases.items()), (key, "old player links must resolve")
    print(f"{key}: {len(aliases)} aliases verified; all {len(rows)} source rows preserved")
print(f"Verified {count} player-name merges without overlapping game appearances.")
