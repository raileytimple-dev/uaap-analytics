"""Import the Season 79 box scores we have.

Sources: data/s79/source/ompongski_official_sheets.csv, official game 28 from an @ompongski post (images on the Sources
page, data/source_sheets.json), and data/s79/source/user_official_sheets.csv, transcribed from official UAAP "Official Game Statistics" sheets
supplied by the owner as images (data/s79/source/images/S79_<round>_G<official no>-<teams>.jpg, each sheet beside its quarter
box score). Each team box keeps its printed Team and Totals lines and is checked against them (official_sheets.py).
The Team line's fouls are the bench or coach fouls the printed totals include (one each for NU in game 40, DLSU in
game 22 and UST in game 43).

site_game_id is the id in data/s79/games.csv, sheet_game_no the official number (data/s79/README.md maps them).
Scores come from games.csv except SCORE_CORRECTIONS, where the published archive is wrong.

Writes data/s79/player_game_stats.csv, box_score_details.json, fsa.csv, the dates, venues and corrected scores in
games.csv, the source, note, names and award ids in season.json, and names["79"] in data/uaap_player_names.json.

    python scripts/import_s79_box_scores.py
    python scripts/build_site_data.py --season 79
"""

import csv
import json
from pathlib import Path

from official_sheets import COLUMNS, read_records, sheet_rows, sheet_totals

ROOT = Path(__file__).resolve().parents[1]
FOLDER = ROOT / "data" / "s79"
SHEET_SOURCES = (FOLDER / "source" / "user_official_sheets.csv", FOLDER / "source" / "ompongski_official_sheets.csv")
SHEET_POSTS = {"28": "https://x.com/ompongski/status/783614310710816768"}  # official game number -> post
SHEET_NOTE = "Official UAAP game-statistics sheet, Season 79 game {} (user-supplied image)"
SOURCE_NOTE = ("Official UAAP game-statistics sheets supplied by the user "
               "(data/s79/source/user_official_sheets.csv, images in data/s79/source/images/) "
               "and one posted by @ompongski (data/s79/source/ompongski_official_sheets.csv)")
VENUES = {"San Juan Arena": "Filoil Flying V Centre"}  # the sheets' name for the San Juan venue
# UP-UST, Nov 6, 2016 (official game 50): the archive had 75-69; the official sheet, ABS-CBN
# (abs-cbn.com/sports/11/06/16/up-beats-ust-for-first-time-in-a-decade) and Inquirer (sports.inquirer.net/?p=228649)
# have UP 74, UST 69.
SCORE_CORRECTIONS = {"56": {"UP": "74", "UST": "69"}}
FSA = ["ADMU|C. Ikeh", "ADU|P. Sarr", "DLSU|B. Mbala", "FEU|P. Orizu", "NU|A. Aroga"]
AWARD_IDS = {"Ben Mbala": "DLSU|B. Mbala", "Aljun Jay Melecio": "DLSU|A. Melecio", "Jeron Teng": "DLSU|J. Teng",
             "Paul Desiderio": "UP|P. Desiderio", "Raymar Jose": "FEU|R. Jose", "Thirdy Ravena": "ADMU|T. Ravena"}
LATER_SEASONS = ("80", "81", "82")
ELIMINATION_GAMES = 56  # games 57-61 are the Final Four and Finals


def main():
    with open(FOLDER / "games.csv", encoding="utf-8", newline="") as f:
        reader = csv.DictReader(f)
        fields, games = reader.fieldnames, list(reader)
    games_by_id = {g["game_id"]: g for g in games}
    for game_id, scores in SCORE_CORRECTIONS.items():
        game = games_by_id[game_id]
        assert {game["team_a"], game["team_b"]} == set(scores), f"score correction for the wrong game {game_id}"
        game["score_a"], game["score_b"] = scores[game["team_a"]], scores[game["team_b"]]

    records = read_records(SHEET_SOURCES)
    official_no = {}
    for r in records:
        game = games_by_id[r["site_game_id"]]
        year, month, day = r["date"].split("-")
        date = f"{month}/{day}/{year[2:]}"
        assert game["date"] in ("", date), f"game {game['game_id']}: sheet date {date} differs from {game['date']}"
        game["date"], game["venue"] = date, VENUES.get(r["venue"], r["venue"])
        official_no[r["site_game_id"]] = r["sheet_game_no"]
    with open(FOLDER / "games.csv", "w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=fields, lineterminator="\r\n")
        writer.writeheader()
        writer.writerows(games)

    def sheet_source(game_id):
        number = official_no[game_id]
        return SHEET_POSTS.get(number) or SHEET_NOTE.format(number)

    rows, sheet_names = sheet_rows(79, records, games_by_id, sheet_source)
    details = sheet_totals(records, games_by_id)
    (FOLDER / "box_score_details.json").write_text(json.dumps(details, indent=2) + "\n", encoding="utf-8")
    rows.sort(key=lambda r: (int(r["game_id"]), r["team"], not r["starter"], -r["pts"]))
    with open(FOLDER / "player_game_stats.csv", "w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=COLUMNS)
        writer.writeheader()
        writer.writerows(rows)

    # Full names: a linked career's name first, then the same id's name in Seasons 80-82, then the sheet's name.
    names_path = ROOT / "data" / "uaap_player_names.json"
    names = json.loads(names_path.read_text(encoding="utf-8"))
    careers = {}
    for career in json.loads((ROOT / "data" / "uaap_careers.json").read_text(encoding="utf-8")):
        if career.get("full_name") and 79 in career["played"]:
            careers[career.get("ids", {}).get("79", career["id"])] = career["full_name"]
    later = {}
    for season in LATER_SEASONS:
        for player_id, name in names.get(season, {}).items():
            later.setdefault(player_id, name)
    documented, sources = {}, {}
    for player_id in sorted({f"{r['team']}|{r['player']}" for r in rows}):
        if player_id in careers:
            documented[player_id], sources[player_id] = careers[player_id], "Linked career in data/uaap_careers.json"
        elif player_id in later:
            documented[player_id], sources[player_id] = later[player_id], "Same player id and name in later UAAP seasons"
        else:
            documented[player_id], sources[player_id] = sheet_names[player_id]
    names["79"] = documented
    names_path.write_text(json.dumps(names, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\r\n")

    with open(FOLDER / "fsa.csv", "w", encoding="utf-8", newline="") as f:
        f.write("team,player\r\n" + "".join(f"{pid.replace('|', ',')}\r\n" for pid in FSA))

    config_path = FOLDER / "season.json"
    config = json.loads(config_path.read_text(encoding="utf-8"))
    awards = config["awards"]
    for award in [awards["mvp"], awards["roy"], awards["finals_mvp"], *awards["mythical"]]:
        award["id"] = AWARD_IDS[award["full_name"]]
        assert award["id"] in documented, f"award winner has no box score: {award['id']}"
    config["box_score_source"] = SOURCE_NOTE
    config["profile_overrides"] = {player_id: {"full_name": name, "full_name_source": sources[player_id]}
                                   for player_id, name in documented.items()}
    covered = {int(r["game_id"]) for r in rows}
    elimination = sum(n <= ELIMINATION_GAMES for n in covered)
    playoff_games = len(games) - ELIMINATION_GAMES
    dated = sum(bool(g["date"]) for g in games)
    undated = sum(not g["date"] for g in games if int(g["game_id"]) <= ELIMINATION_GAMES)
    assert undated, "every elimination game is dated: drop rounds/elimination_order_unknown as in import_s80_box_scores.py"
    # The archive does not say which games are 1st or 2nd round, but the sheets do; the search index uses this.
    config["sheet_rounds"] = {r["site_game_id"]: {"1st Round": "r1", "2nd Round": "r2"}[r["round"]]
                              for r in records if r["round"] != "Final Four"}
    config["limited"] = True
    config["note"] = (f"All elimination and playoff scores are available. Box scores cover {elimination} of the "
                      f"{ELIMINATION_GAMES} elimination games and {len(covered) - elimination} of the {playoff_games} "
                      f"Final Four and Finals games. {dated} of {len(games)} games have dates. Dates for the other "
                      f"{undated} elimination games, round-by-round order, complete rosters and the other box scores "
                      "still need source records.")
    config_path.write_text(json.dumps(config, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\r\n")
    print(f"Wrote data/s79/player_game_stats.csv: {len(rows)} rows in {len(covered)} games; "
          f"{len(documented)} players; {dated} of {len(games)} games dated")


if __name__ == "__main__":
    main()
