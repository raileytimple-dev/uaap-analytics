"""Check NCAA generated averages and PAVs against the underlying box scores."""
import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
checked = 0
for path in sorted((ROOT / "site/data").glob("ncaa*.json")):
    data = json.loads(path.read_text(encoding="utf-8"))
    for stage, content in data["stages"].items():
        game_ids = {g["game_id"] for g in data["games"] if
                    (g["stage"] in ("r1", "r2") if stage == "season" else g["stage"] == stage)}
        for player in content["players"]:
            boxes = [row for gid in game_ids
                     for row in data["box_scores"].get(str(gid), {}).get(player["team"], [])
                     if row["player"] == player["player"] and not row["dnp"]]
            assert len(boxes) == player["gp"], (path.name, stage, player["id"], "GP")
            for field in ("pts", "reb", "oreb", "dreb", "ast", "stl", "blk", "tov", "pf",
                          "fgm", "fga", "fg3m", "fg3a", "ftm", "fta", "plus_minus"):
                if player.get(field) is None:
                    continue
                total = sum(row[field] for row in boxes)
                expected = round(total / player["gp"], 2)
                assert player[field] == expected, (path.name, stage, player["id"], field, player[field], expected)
            totals = player["totals"]
            calculated = (totals["pts"] + 2 * totals["reb"] + 2 * totals["ast"] +
                          2 * totals["stl"] + 2 * totals["blk"] - 2 * totals["tov"] +
                          15 * totals["wins"] - 5 * totals["penalty_fouls"])
            assert totals["penalty_fouls"] == sum(row["penalty_fouls"] for row in boxes)
            assert calculated == totals["sp"], (path.name, stage, player["id"], "PAV total")
            estimate = math.floor(calculated / player["gp"] * 100) / 100
            assert player.get("calculated_sp", player["sp"]) == estimate
            checked += 1
    for official in data.get("official", {}).get("sp_leaders", []):
        player = next(p for p in data["stages"]["season"]["players"] if p["id"] == official["id"])
        assert player["sp"] == official["value"] and player["published_sp"]
    print(f"{path.stem}: averages, calculated PAVs and published PAVs verified")

season = json.loads((ROOT / "site/data/ncaa102m.json").read_text(encoding="utf-8"))
mangubat = next(p for p in season["stages"]["season"]["players"] if p["id"] == "JRU|L. Mangubat")
assert [mangubat[k] for k in ("pts", "reb", "ast", "stl", "sp")] == [17.08, 5.75, 3.58, 1.25, 45.91]
for official in season["official"]["sp_leaders"]:
    player = next(p for p in season["stages"]["season"]["players"] if p["id"] == official["id"])
    assert player["calculated_sp"] == official["value"], (player["id"], player["calculated_sp"], official["value"])
    print(f"{official['full_name']}: calculated {player['calculated_sp']:.2f} = published {official['value']:.2f}; {player['totals']['penalty_fouls']} penalty fouls")
print(f"Verified {checked} player/stage records; Mangubat matches GMA's reported figures.")
