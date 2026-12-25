"""Import the Season 81 box scores we have.

Sources (all kept in data/s81/source/):
  * UAAP_S81_mens_6games_boxscores.csv: user-supplied; the No. 4 seed playoff and all five Final Four games.
  * ompongski_official_sheets.csv: transcribed from five official UAAP "Official Game Statistics" sheets posted
    by @ompongski (images in site/assets/sources/media): La Salle elimination games 3, 12, 23, 31 and 40.
  * user_official_sheets.csv: transcribed from official sheets supplied by the user as images
    (data/s81/source/images/): elimination games 1, 4, 5, 6, 7, 8, 10, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 26,
    27, 28, 29, 30, 32, 33, 34, 35, 36, 37, 38, 39, 42, 43, 44, 46, 48, 52, 53, 54 and 56, plus the No. 4 seed
    playoff (57) and both Finals games (61, 62).
  * livestats_box_scores.csv: converted from the FIBA LiveStats game feeds (LIVESTATS_GAMES) for elimination
    games 45, 47, 49, 50, 51 and 55, which have no official sheet on file. The feed is the live entry: where a game
    has both (game 41), points and made shots agree but minutes, plus-minus and a few attempts, rebounds, steals and
    turnovers differ, so an official sheet should replace the feed when one turns up.
    Each team box keeps its printed Team and Totals lines, and every column is checked against them. The Team
    line's fouls are the bench or coach fouls the printed totals include.
    Where a game is in both the user file and an official sheet (57, 61 and 62), the sheet wins; the user file's
    DNP rows for players the sheet does not list are kept.

Game numbers are the official UAAP game numbers, as printed on the sheets and on the UAAP's 1st- and
2nd-round schedules (images in data/s81/source/images/; data/s81/README.md lists the old site ids).
Dates and venues for every game come from the official sheets, the user file, the schedule page
(philippinebasketballteam_schedule.json, parsed from philippinebasketballteam.com), news reports for three games
the page omits (NEWS_DATES) and the UAAP schedule where the page date is wrong (UAAP_SCHEDULE_DATES).
Scores always come from data/s81/games.csv.

Writes data/s81/player_game_stats.csv (Season 82 column layout), data/s81/fsa.csv and
data/s81/full_names_pending.json; fills every game's date and venue in data/s81/games.csv; adds the box-score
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

from official_sheets import COLUMNS, box_row, read_records, score_of, sheet_rows, sheet_totals

ROOT = Path(__file__).resolve().parents[1]
FOLDER = ROOT / "data" / "s81"
USER_SOURCE = FOLDER / "source" / "UAAP_S81_mens_6games_boxscores.csv"
SHEET_SOURCE = FOLDER / "source" / "ompongski_official_sheets.csv"
USER_SHEET_SOURCE = FOLDER / "source" / "user_official_sheets.csv"
LIVESTATS_SOURCE = FOLDER / "source" / "livestats_box_scores.csv"
# Official game number -> FIBA LiveStats game id (fibalivestats.dcd.shared.geniussports.com/u/UAAP/<id>/). Ids
# 1003641-1003664 are games 33-56 in order; only games without an official sheet use the feed.
LIVESTATS_GAMES = {"45": 1003653, "47": 1003655, "49": 1003657, "50": 1003658, "51": 1003659, "55": 1003663}
LIVESTATS_URL = "https://fibalivestats.dcd.shared.geniussports.com/u/UAAP/{}/"
SCHEDULE_SOURCE = FOLDER / "source" / "philippinebasketballteam_schedule.json"
# The three elimination games missing from the schedule page, dated by news reports.
NEWS_DATES = {
    "56": ("2018-11-18", "Mall of Asia Arena", "https://www.rappler.com/sports/uaap/216973-results-feu-tamaraws-adamson-falcons-november-18-2018/"),
    "49": ("2018-11-10", "Smart Araneta Coliseum", "https://www.gmanetwork.com/news/sports/basketball/674279/adamson-escapes-ue-s-hot-start-tightens-hold-on-second-spot/story/"),
    "50": ("2018-11-10", "Smart Araneta Coliseum", "https://www.gmanetwork.com/news/topstories/nation/674285/up-s-final-4-bid-still-alive-after-beating-ust-for-7th-win/story/"),
}
# The UAAP's own schedules (data/s81/source/images/uaap_schedule_1st_round.jpg, uaap_schedule_2nd_round.jpg) win
# over the schedule page where the page is wrong and no sheet covers the game.
UAAP_SCHEDULE_DATES = {"47": ("2018-11-07", "Smart Araneta Coliseum")}  # the page prints Nov 6
# The sheets for games 23 and 29 print the San Juan venue, but both UAAP schedules, and the sheets for the other game
# played those days (24 and 30), put them at the Mall of Asia Arena; the schedules win.
SHEET_VENUE_CORRECTIONS = {"23": "Mall of Asia Arena", "29": "Mall of Asia Arena"}
VENUES = {"Mall of Asia": "Mall of Asia Arena", "MOA Arena": "Mall of Asia Arena", "Araneta": "Smart Araneta Coliseum",
          "FilOil": "Filoil Flying V Centre", "Ynares": "Ynares Center",
          "San Juan Arena": "Filoil Flying V Centre"}  # the sheets' name for the same San Juan venue


def venue_name(printed):
    return next((name for key, name in VENUES.items() if key.lower() in printed.lower()), printed)
SOURCE_NOTE = ("User-supplied UAAP Season 81 box scores for the No. 4 seed playoff and all five Final Four games "
               "(data/s81/source/UAAP_S81_mens_6games_boxscores.csv), five official UAAP game-statistics sheets "
               "for La Salle elimination games posted by @ompongski (data/s81/source/ompongski_official_sheets.csv) "
               "and more official sheets supplied by the user (data/s81/source/user_official_sheets.csv, images in "
               "data/s81/source/images/), which replace the user file for the No. 4 seed playoff and both Finals games; "
               "elimination games 45, 47, 49, 50, 51 and 55 come from the FIBA LiveStats game feeds "
               "(data/s81/source/livestats_box_scores.csv)")
SHEET_POSTS = {  # official game number -> the @ompongski post with the official sheet
    "3": "https://x.com/ompongski/status/1038668446051889158",
    "12": "https://x.com/ompongski/status/1042361931363889153",
    "23": "https://x.com/ompongski/status/1047398793417711616",
    "31": "https://x.com/ompongski/status/1052467686687440896",
    "40": "https://x.com/ompongski/status/1056129742125047808",
}
USER_SHEET_NOTE = "Official UAAP game-statistics sheet, Season 81 game {} (user-supplied image)"


def sheet_source(game_id):
    """Where a sheet's printed names come from: the @ompongski post, or the user-supplied image."""
    if game_id in LIVESTATS_GAMES:
        return f"FIBA LiveStats game feed, Season 81 game {game_id} ({LIVESTATS_URL.format(LIVESTATS_GAMES[game_id])})"
    return SHEET_POSTS.get(game_id) or USER_SHEET_NOTE.format(game_id)


def sheet_records():
    records = read_records((SHEET_SOURCE, USER_SHEET_SOURCE, LIVESTATS_SOURCE))
    sheet_games = {r["site_game_id"] for r in records if r.get("venue") and r["site_game_id"] not in LIVESTATS_GAMES}
    assert not sheet_games & set(LIVESTATS_GAMES), "a game with an official sheet should not use the LiveStats feed"
    return records


TEAM_CODES = {"AdU": "ADU"}
USER_RENAMES = {("UP", "J. Gomez de Liaño", "1"): "Ju. Gomez de Liano", ("UP", "J. Gomez de Liaño", "6"): "Ja. Gomez de Liano",
                ("DLSU", "L. Santillian", "25"): "L. Santillan"}
FSA = ["ADMU|A. Kouame", "ADU|P. Sarr", "FEU|P. Orizu", "NU|I. Gaye", "UP|B. Akhuetie", "UST|S. Akomo"]
def read_games():
    with open(FOLDER / "games.csv", encoding="utf-8", newline="") as f:
        reader = csv.DictReader(f)
        return reader.fieldnames, list(reader)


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
            rows.append(box_row(81, game, team, opp, player, r["Number"], r["Position"], r["Starter"] == "Yes",
                                m + s / 60, n, r["Player"]))  # "1:60" becomes 2.0
    return rows


def main():
    fields, games = read_games()
    games_by_id = {g["game_id"]: g for g in games}
    # Dates and venues: official sheets first, then the user file (already in games.csv for its games),
    # then the schedule page, then news reports for the three games the page omits.
    def set_date(game, iso, venue):
        year, month, day = iso.split("-")
        game["date"], game["venue"] = f"{month}/{day}/{year[2:]}", venue
    records = sheet_records()
    for r in records:
        set_date(games_by_id[r["site_game_id"]], r["date"], venue_name(r["venue"]))
    for game_id, venue in SHEET_VENUE_CORRECTIONS.items():
        games_by_id[game_id]["venue"] = venue
    sheet_ids = {r["site_game_id"] for r in records}
    schedule = json.loads(SCHEDULE_SOURCE.read_text(encoding="utf-8"))["games"]
    for game_id, game in games_by_id.items():
        if game_id in sheet_ids:
            continue
        if game_id in UAAP_SCHEDULE_DATES:
            set_date(game, *UAAP_SCHEDULE_DATES[game_id])
            continue
        if game_id in schedule:
            entry = schedule[game_id]
            if game["date"]:  # the user file's own dates must agree with the page
                month, day, year = game["date"].split("/")
                assert f"20{year}-{month}-{day}" == entry["date"], f"game {game_id}: date differs from the schedule page"
            else:
                set_date(game, entry["date"], venue_name(entry["venue"]))
        elif game_id in NEWS_DATES and not game["date"]:
            set_date(game, *NEWS_DATES[game_id][:2])
    assert all(g["date"] for g in games), "every Season 81 game should have a date"
    with open(FOLDER / "games.csv", "w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=fields, lineterminator="\r\n")
        writer.writeheader()
        writer.writerows(games)
    games_by_key = {}
    for g in games:
        if g["date"]:
            month, day, year = g["date"].split("/")
            games_by_key[(f"20{year}-{month}-{day}", frozenset((g["team_a"], g["team_b"])))] = g

    sheet, sheet_names = sheet_rows(81, sheet_records(), games_by_id, sheet_source)
    # the printed Totals and Team lines, for team totals on game pages and team records (Season 82 layout)
    details = sheet_totals(sheet_records(), games_by_id)
    (FOLDER / "box_score_details.json").write_text(json.dumps(details, indent=2) + "\n", encoding="utf-8")
    # An official sheet replaces the user file for the same game; the user file's DNP rows stay for players
    # the sheet does not list (sheets print only players who played).
    sheet_games = {r["game_id"] for r in sheet}
    on_sheet = {(r["game_id"], r["team"], r["player"]) for r in sheet}
    user = []
    for r in user_rows(games_by_key):
        if r["game_id"] not in sheet_games:
            user.append(r)
        elif (r["game_id"], r["team"], r["player"]) not in on_sheet:
            assert r["dnp"], f"game {r['game_id']}: {r['team']} {r['player']} played but is not on the official sheet"
            user.append(r)
    rows = user + sheet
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
    elimination = [g for g in games if int(g["game_id"]) <= 56]  # games 57-62 are the No. 4 seed playoff and the Final Four
    covered = len({r["game_id"] for r in rows if int(r["game_id"]) <= 56})
    missing = len(elimination) - covered
    config["note"] = (f"All elimination and playoff scores are available. Box scores cover {covered} of the {len(elimination)} "
                      "elimination games, the No. 4 seed playoff and all five Final Four games, from official UAAP sheets "
                      "and six FIBA LiveStats feeds. Every game has a date and venue (schedule page, official sheets and "
                      "news reports). " + (f"Complete rosters and the other {missing} elimination-round box scores still "
                                           "need source records." if missing else
                                           "Complete season rosters still need source records."))
    # Once every game has a box score the season is built like Seasons 84-89 (computed awards and races);
    # until then "limited" keeps the official award winners.
    if covered == len(elimination) and len({r["game_id"] for r in rows}) == len(games):
        config.pop("limited", None)
    else:
        config["limited"] = True
    config_path.write_text(json.dumps(config, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\r\n")

    dnp = sum(r["dnp"] for r in rows)
    print(f"Wrote data/s81/player_game_stats.csv: {len(rows)} rows in {len({r['game_id'] for r in rows})} games "
          f"({len(rows) - dnp} appearances, {dnp} DNP); full names for {len(documented)} of {len(played)} players, "
          f"{len(pending)} pending")


if __name__ == "__main__":
    main()
