"""Import the Season 81 box scores we have.

Sources (both kept in data/s81/source/):
  * UAAP_S81_mens_6games_boxscores.csv: user-supplied; the No. 4 seed playoff and all five Final Four games.
  * ompongski_official_sheets.csv: transcribed from five official UAAP "Official Game Statistics" sheets posted
    by @ompongski (images in site/assets/uaap-archive/media): La Salle elimination games 17, 18, 21, 24 and 38.
    Each team box keeps its printed Team and Totals lines, and every column is checked against them.

Writes data/s81/player_game_stats.csv (Season 82 column layout), data/s81/fsa.csv and
data/s81/full_names_pending.json; fills those games' dates and venues in data/s81/games.csv; adds the box-score
source and documented full names to data/s81/season.json and data/uaap_player_names.json.

Corrections, all recorded in data/s81/README.md:
  * the two UP players printed as "J. Gomez de Liaño" are split by jersey into Ju. (#1, Juan) and
    Ja. Gomez de Liano (#6, Javi), the ids Season 82 uses;
  * "L. Santillian" in the user file is Leonard Santillan on the official sheets;
  * a printed minute value of "1:60" is read as 2:00;
  * players listed with 0:00 and no statistics are kept as DNP rows.

    python scripts/import_s81_box_scores.py
    python scripts/build_site_data.py --season 81
"""

import csv
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FOLDER = ROOT / "data" / "s81"
USER_SOURCE = FOLDER / "source" / "UAAP_S81_mens_6games_boxscores.csv"
SHEET_SOURCE = FOLDER / "source" / "ompongski_official_sheets.csv"
SOURCE_NOTE = ("User-supplied UAAP Season 81 box scores for the No. 4 seed playoff and all five Final Four games "
               "(data/s81/source/UAAP_S81_mens_6games_boxscores.csv), and five official UAAP game-statistics sheets "
               "for La Salle elimination games posted by @ompongski (data/s81/source/ompongski_official_sheets.csv)")
SHEET_POSTS = {  # site game id -> the @ompongski post with the official sheet
    "17": "https://x.com/ompongski/status/1038668446051889158",
    "18": "https://x.com/ompongski/status/1042361931363889153",
    "21": "https://x.com/ompongski/status/1047398793417711616",
    "38": "https://x.com/ompongski/status/1052467686687440896",
    "24": "https://x.com/ompongski/status/1056129742125047808",
}
TEAM_CODES = {"AdU": "ADU"}
USER_RENAMES = {("UP", "J. Gomez de Liaño", "1"): "Ju. Gomez de Liano", ("UP", "J. Gomez de Liaño", "6"): "Ja. Gomez de Liano",
                ("DLSU", "L. Santillian", "25"): "L. Santillan"}
FSA = ["ADMU|A. Kouame", "ADU|P. Sarr", "FEU|P. Orizu", "NU|I. Gaye", "UP|B. Akhuetie"]
COLUMNS = ["season", "game_id", "date", "team", "opponent", "player", "jersey", "pos", "starter", "dnp", "min", "pts",
           "fgm", "fga", "fg2m", "fg2a", "fg3m", "fg3a", "ftm", "fta", "oreb", "dreb", "reb", "ast", "tov", "stl", "blk",
           "pf", "fouls_drawn", "plus_minus", "penalty_fouls", "blocks_received", "source_ofd", "source_player"]
SHEET_TOTAL_COLUMNS = ["pts", "fgm", "fga", "fg3m", "fg3a", "ftm", "fta", "reb", "oreb", "ast", "stl", "tov", "blk", "blk_rec", "pf"]


def read_games():
    with open(FOLDER / "games.csv", encoding="utf-8", newline="") as f:
        reader = csv.DictReader(f)
        return reader.fieldnames, list(reader)


def score_of(game, team):
    return int(game["score_a"] if game["team_a"] == team else game["score_b"])


def box_row(game, team, opp, player, jersey, pos, starter, mins, n, source_player, blocks_received=""):
    """One player-game row in the Season 82 column layout."""
    dnp = mins == 0 and not any(n[k] for k in n if k != "pm")
    assert n["pts"] == 2 * (n["fgm"] - n["fg3m"]) + 3 * n["fg3m"] + n["ftm"], f"points do not add up: {game['game_id']} {player}"
    return {
        "season": 81, "game_id": game["game_id"], "date": game["date"], "team": team, "opponent": opp,
        "player": player, "jersey": jersey, "pos": pos, "starter": starter, "dnp": dnp, "min": round(mins, 6),
        "pts": n["pts"], "fgm": n["fgm"], "fga": n["fga"], "fg2m": n["fgm"] - n["fg3m"], "fg2a": n["fga"] - n["fg3a"],
        "fg3m": n["fg3m"], "fg3a": n["fg3a"], "ftm": n["ftm"], "fta": n["fta"], "oreb": n["oreb"],
        "dreb": n["reb"] - n["oreb"], "reb": n["reb"], "ast": n["ast"], "tov": n["tov"], "stl": n["stl"],
        "blk": n["blk"], "pf": n["pf"], "fouls_drawn": "", "plus_minus": n["pm"], "penalty_fouls": "",
        "blocks_received": blocks_received, "source_ofd": "", "source_player": source_player,
    }


def user_rows(games_by_key):
    rows = []
    with open(USER_SOURCE, encoding="utf-8") as f:
        for r in csv.DictReader(f):
            team, opp = TEAM_CODES.get(r["Team"], r["Team"]), TEAM_CODES.get(r["Opponent"], r["Opponent"])
            game = games_by_key[(r["Date"], frozenset((team, opp)))]
            assert score_of(game, team) == int(r["TeamScore"]), f"{r['GameID']} {team}: score mismatch"
            m, s = (int(part) for part in r["MIN"].split(":"))
            n = {"pts": r["PTS"], "fgm": r["FGM"], "fga": r["FGA"], "fg3m": r["3PM"], "fg3a": r["3PA"], "ftm": r["FTM"],
                 "fta": r["FTA"], "oreb": r["OREB"], "reb": r["REB"], "ast": r["AST"], "stl": r["STL"], "blk": r["BLK"],
                 "tov": r["TO"], "pf": r["PF"], "pm": r["+/-"]}
            n = {k: int(v or 0) for k, v in n.items()}
            player = USER_RENAMES.get((team, r["Player"], r["Number"]), r["Player"])
            rows.append(box_row(game, team, opp, player, r["Number"], r["Position"], r["Starter"] == "Yes",
                                m + s / 60, n, r["Player"]))  # "1:60" becomes 2.0
    return rows


def sheet_rows(games_by_id):
    rows, sheet_names = [], {}
    with open(SHEET_SOURCE, encoding="utf-8") as f:
        records = list(csv.DictReader(f))
    boxes = {}
    for r in records:
        boxes.setdefault((r["site_game_id"], r["team"]), []).append(r)
    for (game_id, team), box in boxes.items():
        game = games_by_id[game_id]
        players = [r for r in box if r["player_id"] not in ("TEAM", "TOTALS")]
        team_line = next(r for r in box if r["player_id"] == "TEAM")
        totals = next(r for r in box if r["player_id"] == "TOTALS")
        for column in SHEET_TOTAL_COLUMNS:  # every column must reproduce the printed totals
            total = sum(int(r[column]) for r in players) + int(team_line[column] or 0)
            assert total == int(totals[column]), f"game {game_id} {team} {column}: {total} vs printed {totals[column]}"
        assert int(totals["pts"]) == score_of(game, team), f"game {game_id} {team}: total vs final score"
        assert abs(sum(float(r["min"]) for r in players) - 200) < 0.1, f"game {game_id} {team}: minutes"
        for r in players:
            n = {k: int(r[k]) for k in ("pts", "fgm", "fga", "fg3m", "fg3a", "ftm", "fta", "oreb", "reb", "ast", "stl",
                                         "blk", "tov", "pf")}
            n["pm"] = int(r["plus_minus"])
            player = r["player_id"].split("|", 1)[1]
            rows.append(box_row(game, team, r["opponent"], player, r["number"], "", r["starter"] == "Yes",
                                float(r["min"]), n, r["sheet_name"], int(r["blk_rec"])))
            last, _, first = r["sheet_name"].partition(", ")
            suffix = ""
            if last.endswith(" Jr."):
                last, suffix = last[:-4], " Jr."
            sheet_names.setdefault(r["player_id"], (f"{first} {last}{suffix}".strip(), SHEET_POSTS[game_id]))
    return rows, sheet_names


def main():
    fields, games = read_games()
    games_by_id = {g["game_id"]: g for g in games}
    # the official sheets supply dates and venues for their elimination games
    with open(SHEET_SOURCE, encoding="utf-8") as f:
        for r in csv.DictReader(f):
            game = games_by_id[r["site_game_id"]]
            year, month, day = r["date"].split("-")
            game["date"], game["venue"] = f"{month}/{day}/{year[2:]}", r["venue"]
    with open(FOLDER / "games.csv", "w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=fields, lineterminator="\r\n")
        writer.writeheader()
        writer.writerows(games)
    games_by_key = {}
    for g in games:
        if g["date"]:
            month, day, year = g["date"].split("/")
            games_by_key[(f"20{year}-{month}-{day}", frozenset((g["team_a"], g["team_b"])))] = g

    sheet, sheet_names = sheet_rows(games_by_id)
    rows = user_rows(games_by_key) + sheet
    seen = set()
    for r in rows:
        key = (r["game_id"], r["team"], r["player"])
        assert key not in seen, f"duplicate player row {key}"
        seen.add(key)
    for game_id, team in {(r["game_id"], r["team"]) for r in rows}:  # every team box adds up to the final score
        total = sum(r["pts"] for r in rows if r["game_id"] == game_id and r["team"] == team)
        assert total == score_of(games_by_id[game_id], team), f"game {game_id} {team}"
    rows.sort(key=lambda r: (int(r["game_id"]), r["team"], not r["starter"], -r["pts"]))
    with open(FOLDER / "player_game_stats.csv", "w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=COLUMNS)
        writer.writeheader()
        writer.writerows(rows)

    # Full names: a later season's documented name for the same id first (keeps one spelling per player),
    # then the official sheet's printed name. Anyone else keeps the box-score name and is listed as pending.
    names_path = ROOT / "data" / "uaap_player_names.json"
    names = json.loads(names_path.read_text(encoding="utf-8"))
    later = {}
    for season in sorted(names, key=int):
        if int(season) > 81:
            for player_id, name in names[season].items():
                later.setdefault(player_id, name)
    played = sorted({f"{r['team']}|{r['player']}" for r in rows if not r["dnp"]})
    documented, sources = {}, {}
    for player_id in played:
        if player_id in later:
            documented[player_id], sources[player_id] = later[player_id], "Same player id and name in later UAAP seasons"
        elif player_id in sheet_names:
            documented[player_id], sources[player_id] = sheet_names[player_id]
    names["81"] = documented  # appended after the existing seasons, which keep their order
    names_path.write_text(json.dumps(names, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\r\n")
    pending = [player_id for player_id in played if player_id not in documented]
    (FOLDER / "full_names_pending.json").write_text(json.dumps(pending, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    # FSAs go in fsa.csv like Season 82 (an official "fsa" listing would require documented profiles)
    with open(FOLDER / "fsa.csv", "w", encoding="utf-8", newline="") as f:
        f.write("team,player\r\n" + "".join(f"{pid.replace('|', ',')}\r\n" for pid in FSA))

    config_path = FOLDER / "season.json"
    config = json.loads(config_path.read_text(encoding="utf-8"))
    config["box_score_source"] = SOURCE_NOTE
    config["profile_overrides"] = {player_id: {"full_name": name, "full_name_source": sources[player_id]}
                                   for player_id, name in documented.items()}
    config["note"] = ("All elimination and playoff scores are available. Box scores cover five La Salle elimination games, "
                      "the No. 4 seed playoff and all five Final Four games. Elimination dates, round-by-round order, complete "
                      "rosters and the other elimination-round box scores still need source records.")
    config_path.write_text(json.dumps(config, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\r\n")

    dnp = sum(r["dnp"] for r in rows)
    print(f"Wrote data/s81/player_game_stats.csv: {len(rows)} rows in {len({r['game_id'] for r in rows})} games "
          f"({len(rows) - dnp} appearances, {dnp} DNP); full names for {len(documented)} of {len(played)} players, "
          f"{len(pending)} pending")


if __name__ == "__main__":
    main()
