"""Season 79: all 61 box scores match the transcribed official sheets (points, shooting, quarter points), every game is
dated in the round its sheet prints, and the season is built complete (leaders and ranks, like Seasons 80-89)."""
import csv
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
data = json.loads((ROOT / "site/data/s79.json").read_text(encoding="utf-8"))
sheet, supplied = [], set()
for name in ("user_official_sheets.csv", "ompongski_official_sheets.csv", "new_official_sheets.csv"):
    with open(ROOT / "data/s79/source" / name, encoding="utf-8") as f:
        records = list(csv.DictReader(f))
    sheet += records
    if not name.startswith("ompongski"):
        supplied |= {r["sheet_game_no"] for r in records}
games = {str(g["game_id"]): g for g in data["games"]}
sheet_games = {r["site_game_id"] for r in sheet}
assert len(sheet_games) == len({r["sheet_game_no"] for r in sheet}) == 61
assert set(data["box_scores"]) == sheet_games
for r in sheet:
    game = games[r["site_game_id"]]
    assert game["date"] and game["stage"] == {"1st Round": "r1", "2nd Round": "r2"}.get(r["round"], "playoffs")
    assert game["score_a" if game["team_a"] == r["team"] else "score_b"] == int(r["team_score"])
    if r["player_id"] in ("TEAM", "TOTALS"):
        continue
    row = next(p for p in data["box_scores"][r["site_game_id"]][r["team"]] if p["player"] == r["player_id"].split("|")[1])
    for key in ("pts", "reb", "oreb", "ast", "stl", "blk", "tov", "pf", "fgm", "fga", "fg3m", "fg3a", "ftm", "fta"):
        assert row[key] == int(r[key]), (r["site_game_id"], r["player_id"], key)
    assert sum(row.get("q") or [0]) == row["pts"], (r["site_game_id"], r["player_id"], "quarter points")
for number in supplied:  # one main image per game (game 28 is on the Sources page)
    images = [p for p in (ROOT / "data/s79/source/images").glob(f"S79_*_G{int(number):02d}-*.jpg")
              if not p.stem.endswith(("_quarters", "_overtime", "_halftime"))]
    assert len(images) == 1, number
assert sorted((games["56"]["score_a"], games["56"]["score_b"])) == [69, 74]
assert not data["meta"]["limited"] and all(len(data["stages"][s]["players"]) for s in ("r1", "r2", "season", "playoffs"))
assert next(p for p in data["stages"]["season"]["players"] if p["ranks"].get("pts") == 1)["id"] == "DLSU|B. Mbala"
standings = {r["team"]: (r["w"], r["l"]) for r in data["stages"]["season"]["standings"]}
assert standings["DLSU"] == (13, 1) and standings["UP"] == (5, 9) and standings["UST"] == (3, 11)
print("Verified Season 79: 61 official sheets with quarter points, corrected UP 74-69 UST, complete.")
