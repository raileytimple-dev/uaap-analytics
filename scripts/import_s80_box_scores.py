"""Import the Season 80 box scores we have.

Source (kept in data/s80/source/):
  * ompongski_official_sheets.csv: transcribed from ten official UAAP "Official Game Statistics" sheets posted by
    @ompongski (images in site/assets/uaap-archive/media, post links below): La Salle's eight elimination games
    2, 9, 15, 19, 20, 21, 24 and 52, its Final Four game against Adamson (57) and Finals Game 1 (60). Each team box
    keeps its printed Team and Totals lines and is checked against them (official_sheets.py).

Dates: the official sheets give date and venue; the @UAAP_Season80 result posts in
site/assets/uaap-archive/season-80-results.json date 17 more games (no venue). Scores always come from
data/s80/games.csv, and every dated result must match one of its games exactly.

Ids follow the later seasons where the same player continues (initial + surname). Exceptions, recorded in
data/s80/README.md: La Salle's two Riveros (Ri. = Ricci, Ra. = Rasleigh), "Santillian" -> L. Santillan,
"Quattara" -> I. Ouattara, UST's "Lee, Marvin" -> D. Lee, "Caunan, Eric" -> R. Caunan, and Ateneo's Kris Porter
-> Kr. Porter (his brother Kristian is ADMU|K. Porter in Season 87).

Writes data/s80/player_game_stats.csv, data/s80/fsa.csv, the dates in data/s80/games.csv, the box-score source,
note and full names in data/s80/season.json, and names["80"] in data/uaap_player_names.json.

    python scripts/import_s80_box_scores.py
    python scripts/build_site_data.py --season 80
"""

import csv
import json
from pathlib import Path

from official_sheets import COLUMNS, read_records, sheet_rows

ROOT = Path(__file__).resolve().parents[1]
FOLDER = ROOT / "data" / "s80"
SHEET_SOURCE = FOLDER / "source" / "ompongski_official_sheets.csv"
RESULTS_SOURCE = ROOT / "site" / "assets" / "uaap-archive" / "season-80-results.json"
SHEET_POSTS = {  # site game id -> the @ompongski post with the official sheet
    "2": "https://x.com/ompongski/status/910453184245538816",
    "20": "https://x.com/ompongski/status/911539128973402112",
    "21": "https://x.com/ompongski/status/914043580922060800",
    "19": "https://x.com/ompongski/status/915527294986313728",
    "9": "https://x.com/ompongski/status/916972857913106434",
    "24": "https://x.com/ompongski/status/918066063551578113",
    "15": "https://x.com/ompongski/status/921656510052057089",
    "52": "https://x.com/ompongski/status/924548607444860928",
    "57": "https://x.com/ompongski/status/931859455464976384",
    "60": "https://x.com/ompongski/status/934373040095297536",
}
# Full names that need a source other than the sheet (the sheet prints "Quattara").
NAME_SOURCES = {"UP|I. Ouattara": ("Ibrahim Ouattara", "https://sports.inquirer.net/?p=264074")}
FSA = ["ADMU|C. Ikeh", "ADU|P. Sarr", "DLSU|B. Mbala", "FEU|P. Orizu", "UP|I. Ouattara", "UST|S. Akomo"]
LATER_SEASONS = ("81", "82")  # the same id within two seasons is the same player (the site's UAAP linking rule)
SOURCE_NOTE = ("Ten official UAAP game-statistics sheets posted by @ompongski: La Salle's eight elimination games, "
               "its Final Four game and Finals Game 1 (data/s80/source/ompongski_official_sheets.csv)")


def set_date(game, iso, venue=None):
    year, month, day = iso.split("-")
    game["date"] = f"{month}/{day}/{year[2:]}"
    if venue:
        game["venue"] = venue


def main():
    with open(FOLDER / "games.csv", encoding="utf-8", newline="") as f:
        reader = csv.DictReader(f)
        fields, games = reader.fieldnames, list(reader)
    games_by_id = {g["game_id"]: g for g in games}

    records = read_records((SHEET_SOURCE,))
    for r in records:
        set_date(games_by_id[r["site_game_id"]], r["date"], r["venue"])
    results = json.loads(RESULTS_SOURCE.read_text(encoding="utf-8"))["results"]
    for result in results:
        matches = [g for g in games if {g["team_a"], g["team_b"]} == {result["winner"], result["loser"]}
                   and sorted((int(g["score_a"]), int(g["score_b"]))) == sorted((result["winner_score"], result["loser_score"]))]
        assert len(matches) == 1, f"result {result['post_url']} matches {len(matches)} games"
        game = matches[0]
        iso_date = result["date"]
        if game["date"]:  # a sheet already dated it; the post must agree
            month, day, year = game["date"].split("/")
            assert f"20{year}-{month}-{day}" == iso_date, f"game {game['game_id']}: post date differs from the sheet"
        else:
            set_date(game, iso_date)
    with open(FOLDER / "games.csv", "w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=fields, lineterminator="\r\n")
        writer.writeheader()
        writer.writerows(games)

    rows, sheet_names = sheet_rows(80, records, games_by_id, SHEET_POSTS.__getitem__)
    rows.sort(key=lambda r: (int(r["game_id"]), r["team"], not r["starter"], -r["pts"]))
    with open(FOLDER / "player_game_stats.csv", "w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=COLUMNS)
        writer.writeheader()
        writer.writerows(rows)

    # Full names: a linked career's documented name first (transfers, data/uaap_careers.json), then the same id's
    # documented name in Seasons 81-82 (one spelling per player), then a sourced correction, then the sheet's name.
    names_path = ROOT / "data" / "uaap_player_names.json"
    names = json.loads(names_path.read_text(encoding="utf-8"))
    careers = {}
    for career in json.loads((ROOT / "data" / "uaap_careers.json").read_text(encoding="utf-8")):
        if career.get("full_name") and 80 in career["played"]:
            careers[career.get("ids", {}).get("80", career["id"])] = career["full_name"]
    later = {}
    for season in LATER_SEASONS:
        for player_id, name in names.get(season, {}).items():
            later.setdefault(player_id, name)
    played = sorted({f"{r['team']}|{r['player']}" for r in rows if not r["dnp"]})
    documented, sources = {}, {}
    for player_id in played:
        if player_id in careers:
            documented[player_id], sources[player_id] = careers[player_id], "Linked career in data/uaap_careers.json"
        elif player_id in later:
            documented[player_id], sources[player_id] = later[player_id], "Same player id and name in later UAAP seasons"
        elif player_id in NAME_SOURCES:
            documented[player_id], sources[player_id] = NAME_SOURCES[player_id]
        else:
            documented[player_id], sources[player_id] = sheet_names[player_id]
    names["80"] = documented
    names_path.write_text(json.dumps(names, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\r\n")

    with open(FOLDER / "fsa.csv", "w", encoding="utf-8", newline="") as f:
        f.write("team,player\r\n" + "".join(f"{pid.replace('|', ',')}\r\n" for pid in FSA))

    config_path = FOLDER / "season.json"
    config = json.loads(config_path.read_text(encoding="utf-8"))
    config["box_score_source"] = SOURCE_NOTE
    config["profile_overrides"] = {player_id: {"full_name": name, "full_name_source": sources[player_id]}
                                   for player_id, name in documented.items()}
    config["date_sources"] = {"official_sheets": "data/s80/source/ompongski_official_sheets.csv",
                              "results": "https://x.com/UAAP_Season80"}
    dated = sum(bool(g["date"]) for g in games)
    elimination = [g for g in games if int(g["game_id"]) <= 56]  # games 57-62 are the Final Four and Finals
    covered = len({r["game_id"] for r in rows if int(r["game_id"]) <= 56})
    undated = sum(not g["date"] for g in elimination)
    config["note"] = (f"All elimination and playoff scores are available. Box scores cover {covered} of the "
                      f"{len(elimination)} elimination games (La Salle's), La Salle's Final Four game against Adamson and "
                      f"Finals Game 1. {dated} of {len(games)} games have dates (official sheets and @UAAP_Season80 result "
                      f"posts). Elimination dates for the other {undated} games, round-by-round order, complete rosters and "
                      "the other box scores still need source records.")
    config_path.write_text(json.dumps(config, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\r\n")

    print(f"Wrote data/s80/player_game_stats.csv: {len(rows)} rows in {len({r['game_id'] for r in rows})} games; "
          f"{len(documented)} players with full names; {dated} of {len(games)} games dated")


if __name__ == "__main__":
    main()
