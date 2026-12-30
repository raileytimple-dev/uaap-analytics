"""Season 79: the site's box scores match the transcribed official sheets, the corrected UP-UST score, and the
season stays partial (no stat titles or qualified leaders) while box scores are missing."""
import csv
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
data = json.loads((ROOT / "site/data/s79.json").read_text(encoding="utf-8"))
sheet, supplied = [], set()
for name in ("user_official_sheets.csv", "ompongski_official_sheets.csv"):
    with open(ROOT / "data/s79/source" / name, encoding="utf-8") as f:
        records = list(csv.DictReader(f))
    sheet += records
    if name.startswith("user"):
        supplied = {r["sheet_game_no"] for r in records}
games = {str(g["game_id"]): g for g in data["games"]}
sheet_games = {r["site_game_id"] for r in sheet}
assert len(sheet_games) == len({r["sheet_game_no"] for r in sheet}) == 23
assert set(data["box_scores"]) == sheet_games
for r in sheet:
    game = games[r["site_game_id"]]
    assert game["score_a" if game["team_a"] == r["team"] else "score_b"] == int(r["team_score"])
    if r["player_id"] in ("TEAM", "TOTALS"):
        continue
    row = next(p for p in data["box_scores"][r["site_game_id"]][r["team"]] if p["player"] == r["player_id"].split("|")[1])
    for key in ("pts", "reb", "oreb", "ast", "stl", "blk", "tov", "pf", "fgm", "fga", "fg3m", "fg3a", "ftm", "fta"):
        assert row[key] == int(r[key]), (r["site_game_id"], r["player_id"], key)
for number in supplied:  # one image per game (game 28 is on the Sources page)
    assert len(list((ROOT / "data/s79/source/images").glob(f"S79_*_G{int(number):02d}-*.jpg"))) == 1, number
assert sorted((games["56"]["score_a"], games["56"]["score_b"])) == [69, 74]
assert data["meta"]["limited"] and data["stages"]["season"]["stats_coverage"] == {"available": 22, "total": 56, "complete": False}
standings = {r["team"]: (r["w"], r["l"]) for r in data["stages"]["season"]["standings"]}
assert standings["DLSU"] == (13, 1) and standings["UP"] == (5, 9) and standings["UST"] == (3, 11)
print("Verified Season 79: 23 official sheets, corrected UP 74-69 UST, partial coverage.")
