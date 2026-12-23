"""List possible NCAA box-score name variants for manual review."""
import csv
import difflib
import itertools
import json
import re
import sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
aliases_by_season = json.loads((ROOT / "data/ncaa_player_aliases.json").read_text(encoding="utf-8"))
disambiguations = json.loads((ROOT / "data/ncaa_player_disambiguations.json").read_text(encoding="utf-8"))

def normalize(name):
    return re.sub(r"[^a-z]", "", name.casefold())

for folder in sorted((ROOT / "data").glob("ncaa*")):
    if not folder.is_dir():
        continue
    rows = list(csv.DictReader((folder / "player_game_stats.csv").open(encoding="utf-8")))
    if "--resolved" in sys.argv:
        aliases = aliases_by_season.get(folder.name, {})
        for row in rows:
            row["player"] = disambiguations.get(folder.name, {}).get(f"{row['team']}|{row['player']}|{row['jersey']}", row["player"])
            row["player"] = aliases.get(f"{row['team']}|{row['player']}", row["player"])
    players = defaultdict(list)
    for row in rows:
        players[(row["team"], row["player"])].append(row)
    print(f"\n{folder.name}")
    for (team, a), (other_team, b) in itertools.combinations(players, 2):
        if team != other_team:
            continue
        ar, br = players[(team, a)], players[(team, b)]
        same_jersey = set(r["jersey"] for r in ar) & set(r["jersey"] for r in br) - {"", "nan"}
        ratio = difflib.SequenceMatcher(None, normalize(a), normalize(b)).ratio()
        if not same_jersey and ratio < .72:
            continue
        shared = set(r["game_id"] for r in ar) & set(r["game_id"] for r in br)
        if shared and ratio < .8:
            continue
        print(json.dumps({"team": team, "a": a, "b": b, "jersey": sorted(same_jersey),
                          "similarity": round(ratio, 2), "rows": [len(ar), len(br)],
                          "shared_games": len(shared)}, ensure_ascii=False))
