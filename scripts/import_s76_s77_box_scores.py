"""Import the Season 76, 77 and 78 box scores we have.

Sources: the owner's iPad screenshots of the official UAAP "Official Game Statistics" reports (data/s76/*.jpg,
data/s77/*.jpg), typed one sheet per file in data/s<N>/source/raw/ and checked line by line (points = 3*3PM + 2*2PM + FT,
players plus Team line = printed Totals, quarters = final score, minutes).

  Season 76  eight sheets: 2nd-round game 36 (site game 51), the seeding game 57, Final Four 58-60 and the Finals (61-63).
             2013 layout: no plus-minus, except in games 60-63 (PQ lines, from their quarters pages).
  Season 77  62 of 65 games: the owner's sixteen screenshots and 46 sheets from @ompongski's posts
             (data/s77/source/images/, post links in source/new_images_posts.json). No sheet for official games 1, 3 and 4
             (UE-UP, ADMU-ADU, NU-UST). 2014 layout; the sheets for games 7-24 print fouls received instead of
             plus-minus, so plus-minus stays blank there.
  Season 78  58 of 61 games, from sheets posted on X (data/s78/source/images/). No full sheet for games 23, 24 and 45. Site game
             ids are the official game numbers. Converted from the score-only layout like Season 77; see data/s78/README.md.

Season 77 was a score-only "published standings" season. This script first converts it to the Season 76/79 layout
(data/s77/games.csv: 56 elimination games in the order of the published list, then the nine playoff games by date, ids
57-65; season.json in the same shape; the old file is kept in data/s77/source/published_season.json), then adds the
box scores. Site game ids are not official numbers: data/s76/README.md and data/s77/README.md map them.

Writes data/s<N>/player_game_stats.csv, box_score_details.json, fsa.csv, game_leaders.json (Season 77), the dates and
venues in games.csv, the source, note, names and sheet rounds in season.json, and names["76"]/["77"] in
data/uaap_player_names.json.

    python scripts/import_s76_s77_box_scores.py            # write
    python scripts/import_s76_s77_box_scores.py --audit    # print the name audit only
    python scripts/build_site_data.py --season 76 ; python scripts/build_site_data.py --season 77
"""

import argparse
import csv
import json
import re
import sys
import unicodedata
from pathlib import Path

from official_sheets import COLUMNS, printed_full_name, sheet_rows, sheet_totals

ROOT = Path(__file__).resolve().parents[1]
VENUES = {"MOA ARENA": "Mall of Asia Arena", "MOA Arena": "Mall of Asia Arena", "ARANETA COLISEUM": "Smart Araneta Coliseum",
          "Araneta Coliseum": "Smart Araneta Coliseum"}
ROUNDS = {"ELIMS ROUND 1": "r1", "ELIMS ROUND 2": "r2", "SENIORS: 2ND ROUND": "r2"}
# Files that are not a Season 76/77 men's box score and are left out (data/s77/source/raw/*.txt notes say why).
SKIP = {"quarter_points", "s77-feu-nu", "s77-feu-nu-4", "s77-g18", "s77-g53", "s77-overall-rank-from-s76-folder"}
FIELDS_76 = ["pts", "3pm", "3pa", "2pm", "2pa", "ftm", "fta", "reb", "oreb", "ast", "stl", "blk", "to_unf", "to_tot", "pf", "wa"]
FIELDS_77 = ["pts", "fgm", "fga", "3pm", "3pa", "2pm", "2pa", "ftm", "fta", "reb", "oreb", "ast", "stl", "to", "blk",
             "blk_rec", "pf", "pm"]
# Sheets whose own printed Totals do not equal their player rows plus the Team line: kept as printed.
# Season 76 game 36 (UST 82-74 ADMU, site game 51): ADMU's Totals read rebounds 42, fouls 22 (and WA 11); the rows say 41, 21 (and 10).
# Season 77 game 25 (UP 77-64 ADU, site game 6): UP's Totals (and Game Analysis) read 15 offensive rebounds; the rows and Team line say 16.
TOTAL_EXCEPTIONS = {("76", "51", "ADMU"): {"reb", "pf"}, ("77", "6", "UP"): {"oreb"}}
# Sheets that print a minutes total other than 200 (+25 per overtime): Season 77 game 7 (NU 70-59 UP) prints 200.83 per team.
MINUTES_EXCEPTIONS = {("77", "34")}
# Season 77 games with no sheet, dated from the UAAP's 1st-round schedule (data/s77/source/images/S77_R1_schedule.jpg, whose
# game numbers, dates and venues agree with every 1st-round sheet or post on file): site id -> date, venue, round.
# Season 76, all 55 elimination games without a sheet. 2nd round: the UAAP's schedule of August 5, 2013
# (data/s76/source/images/S76_R2_schedule.jpg); its two August 21 games were postponed (Typhoon Maring) and played on September 18.
# 1st round: the schedule Rappler and MyKiru published. Every team's order of opponents, results and overtimes on that calendar equals
# the round-by-round table of Wikipedia's Season 76 page, and the UST and FEU 2013 team pages give the same dates (data/s76/README.md).
ARANETA, MOA = "Smart Araneta Coliseum", "Mall of Asia Arena"
SCHEDULED = {"76": {"26": ("06/29/13", MOA, "r1"), "21": ("06/29/13", MOA, "r1"), "6": ("06/30/13", MOA, "r1"),
                    "11": ("06/30/13", MOA, "r1"), "20": ("07/03/13", MOA, "r1"), "10": ("07/03/13", MOA, "r1"),
                    "7": ("07/06/13", ARANETA, "r1"), "33": ("07/06/13", ARANETA, "r1"), "27": ("07/07/13", MOA, "r1"),
                    "9": ("07/07/13", MOA, "r1"), "5": ("07/10/13", ARANETA, "r1"), "35": ("07/10/13", ARANETA, "r1"),
                    "42": ("07/13/13", MOA, "r1"), "17": ("07/13/13", MOA, "r1"), "34": ("07/14/13", MOA, "r1"),
                    "1": ("07/14/13", MOA, "r1"), "12": ("07/17/13", MOA, "r1"), "25": ("07/17/13", MOA, "r1"),
                    "19": ("07/20/13", MOA, "r1"), "4": ("07/20/13", MOA, "r1"), "13": ("07/21/13", MOA, "r1"),
                    "28": ("07/21/13", MOA, "r1"), "49": ("07/24/13", ARANETA, "r1"), "2": ("07/24/13", ARANETA, "r1"),
                    "41": ("07/27/13", ARANETA, "r1"), "14": ("07/27/13", ARANETA, "r1"), "3": ("07/28/13", ARANETA, "r1"),
                    "18": ("07/28/13", ARANETA, "r1"), "15": ("08/14/13", ARANETA, "r2"), "32": ("08/14/13", ARANETA, "r2"),
                    "44": ("08/15/13", ARANETA, "r2"), "55": ("08/15/13", ARANETA, "r2"), "29": ("08/18/13", MOA, "r2"),
                    "24": ("08/18/13", MOA, "r2"), "45": ("08/24/13", ARANETA, "r2"), "54": ("08/24/13", ARANETA, "r2"),
                    "8": ("08/25/13", ARANETA, "r2"), "39": ("08/25/13", ARANETA, "r2"), "23": ("08/28/13", ARANETA, "r2"),
                    "50": ("08/28/13", ARANETA, "r2"), "43": ("08/31/13", ARANETA, "r2"), "40": ("08/31/13", ARANETA, "r2"),
                    "53": ("09/01/13", ARANETA, "r2"), "16": ("09/01/13", ARANETA, "r2"), "47": ("09/04/13", ARANETA, "r2"),
                    "38": ("09/04/13", ARANETA, "r2"), "56": ("09/07/13", MOA, "r2"), "22": ("09/07/13", MOA, "r2"),
                    "37": ("09/08/13", MOA, "r2"), "31": ("09/08/13", MOA, "r2"), "46": ("09/11/13", MOA, "r2"),
                    "30": ("09/11/13", MOA, "r2"), "36": ("09/14/13", MOA, "r2"), "52": ("09/14/13", MOA, "r2"),
                    "48": ("09/18/13", ARANETA, "r2")},
             "77": {"41": ("07/12/14", "Smart Araneta Coliseum", "r1"), "1": ("07/13/14", "Smart Araneta Coliseum", "r1"),
                    "35": ("07/13/14", "Smart Araneta Coliseum", "r1")},
             # Season 78 games with no full sheet; only halftime pages and the UAAP schedule (data/s78/README.md)
             "78": {"23": ("09/30/15", MOA, "r1"), "24": ("09/30/15", MOA, "r1"), "45": ("10/28/15", MOA, "r2")}}
# Season 78 site ids are the official game numbers. Numbers of the games without a sheet: teams and score -> number.
NO_SHEET_NUMBERS = {"78": {frozenset({("ADMU", 56), ("UP", 43)}): 23, frozenset({("UST", 77), ("DLSU", 61)}): 24,
                           frozenset({("ADU", 69), ("FEU", 82)}): 45}}
# Player ids the first-initial rule gets wrong (same initial and surname on one team): (season, team, printed name) -> id.
ID_OVERRIDES = {
    # FEU #13 (Chris Michael "Mike" Tolomia) and #4 (Carl Bryan Cruz) are printed two ways in Season 77
    ("77", "FEU", "Tolomia, Chris"): "FEU|M. Tolomia", ("77", "FEU", "Carl, Cruz"): "FEU|C. Cruz",
    ("77", "FEU", "Escoto, Russel"): "FEU|Ru. Escoto",  # Richard Escoto (#10) is FEU|R. Escoto in Seasons 80-82
    # Kris Porter is ADMU|Kr. Porter in Seasons 80-82 so he does not merge with his brother (CLAUDE.md, 2026-12-24)
    ("76", "ADMU", "Porter, Kris"): "ADMU|Kr. Porter", ("77", "ADMU", "Porter, Kris"): "ADMU|Kr. Porter",
    # Bobby Ray Parks (Jr., NU #15, Season 76) is not Mark Parks (NU #22, Season 87 id NU|B. Parks): the player page merges equal ids across seasons
    ("76", "NU", "Parks, Bobby Ray"): "NU|Bo. Parks",
    # Jay-Jay Alejandro: "Alejandro, Jay" (#8) in Season 76, "Alejandro, Rodolfo" (#7) in Season 77, NU|J. Alejandro in Season 79
    # (Wikipedia's Season 77 Finals leaders call the Season 77 sheet's Rodolfo Alejandro Jay-Jay Alejandro)
    ("77", "NU", "Alejandro, Rodolfo"): "NU|J. Alejandro", ("78", "NU", "Alejandro, Rodolfo"): "NU|J. Alejandro",
    # Season 78 (data/s78/README.md gives the basis of each): same team, surname and jersey as the neighbouring seasons' id
    ("78", "FEU", "Escoto, Russel"): "FEU|Ru. Escoto",
    ("78", "ADMU", "Nieto, Matthew"): "ADMU|J. Nieto",  # the twins: Matt is J. Nieto and Mike M. Nieto in Seasons 79-81
    ("78", "ADMU", "Tolentino, Manuel"): "ADMU|V. Tolentino",
    ("78", "FEU", "Trinidad, Joe"): "FEU|A. Trinidad",
    ("78", "NU", "Diputado, Adven"): "NU|J. Diputado",
    ("78", "UP", "Desiderio, Andres"): "UP|P. Desiderio",
    ("78", "UP", "Longa, Piero"): "UP|D. Longa",
    ("78", "UP", "Gallarza, JR"): "UP|R. Gallarza",
    ("78", "UST", "Caunan, Enrique"): "UST|R. Caunan",
    ("78", "UST", "Lee, Marvin"): "UST|D. Lee",
    ("78", "DLSU", "Trater, Abu"): "DLSU|A. Tratter",
}
SEEDING = {"76": {57}, "77": {57, 58}, "78": set()}  # games 57+ that are seeding (extra) games
FSA = {"76": ["UST|K. Abdul", "NU|E. Mbe", "FEU|A. Hargrove"],  # the owner's list (2026-12-31); no ADMU, DLSU or UP; Sewa (ADU) is in no sheet on file
       "77": ["UST|K. Abdul", "NU|A. Aroga", "FEU|A. Hargrove", "UE|C. Mammie"],
       "78": ["ADMU|C. Ikeh", "ADU|P. Sarr", "FEU|P. Orizu", "NU|A. Aroga", "UP|C. Kone", "UST|K. Abdul"]}  # Kone: the owner, 2027-01-01
LATER_SEASONS = ("79", "80", "81", "82", "84", "85")
SOURCE_NOTE = ("Official UAAP game-statistics reports supplied by the user as screenshots "
               "(data/s{n}/*.jpg, typed in data/s{n}/source/raw/)")
SOURCE_NOTES = {"78": "Official UAAP game-statistics reports posted by @ompongski, @abscbnsports and @ImperiumDotPh (data/s78/source/images/, typed in data/s78/source/raw/)"}
NOTE = ("All elimination and playoff scores are available. Box scores cover {elim} of the 56 elimination games and "
        "{po} of the {npo} Final Four and Finals games{extra}. {dated} of {total} games have dates. Dates for the other "
        "{undated} elimination games, round-by-round order, complete rosters and the other box scores still need source records.")


ALL_DATED_NOTE = ("All scores, dates and venues are available. Box scores cover {elim} of the 56 elimination games, {po} of the "
                  "{npo} Final Four and Finals games{extra}. No sheet is on file for the other {missing} elimination games.")


def num(x):
    x = (x or "").strip().lstrip("+")
    return int(x) if x not in ("", "-") else 0


def read_games(season):
    with open(ROOT / "data" / f"s{season}" / "games.csv", encoding="utf-8", newline="") as f:
        reader = csv.DictReader(f)
        return reader.fieldnames, list(reader)


def convert(season):
    """Season 77 or 78 from published scores to the games.csv layout (once; later runs find games.csv)."""
    folder = ROOT / "data" / f"s{season}"
    config_path = folder / "season.json"
    config = json.loads(config_path.read_text(encoding="utf-8"))
    if "published_standings" not in config:
        return
    (folder / "source").mkdir(exist_ok=True)
    (folder / "source" / "published_season.json").write_text(
        json.dumps(config, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\r\n")
    rows = []
    for g in config["published_regular_games"]:
        rows.append(dict(date="", venue="", team_a=g["team_a"], score_a=g["score_a"], team_b=g["team_b"], score_b=g["score_b"],
                         ot=int(bool(g.get("ot")))))
    assert len(rows) == 56
    if season in NO_SHEET_NUMBERS:
        numbers = dict(NO_SHEET_NUMBERS[season])
        for path in (folder / "source" / "raw").glob("*.txt"):
            if path.stem not in SKIP:
                sheet = parse_sheet(path, season)
                numbers.setdefault(frozenset(sheet["score"].items()), int(sheet["no"]))
        rows.sort(key=lambda row: numbers[frozenset({(row["team_a"], int(row["score_a"])), (row["team_b"], int(row["score_b"]))})])
    playoffs = sorted(config["published_playoff_games"], key=lambda g: g["game_id"])
    leaders = {}
    for g in playoffs:
        rows.append(dict(date=g["date"], venue=g["venue"], team_a=g["team_a"], score_a=g["score_a"], team_b=g["team_b"],
                         score_b=g["score_b"], ot=int(bool(g.get("ot")))))
        leaders[str(len(rows))] = g["leaders"]
    with open(folder / "games.csv", "w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=["game_id", "date", "venue", "team_a", "score_a", "team_b", "score_b", "ot"],
                                lineterminator="\r\n")
        writer.writeheader()
        for number, row in enumerate(rows, 1):
            writer.writerow(dict(game_id=number, **row))
    (folder / "game_leaders.json").write_text(json.dumps(leaders, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    def shift(series):
        out = dict(series)
        if "game_ids" in out:
            out["game_ids"] = [n + 56 for n in out["game_ids"]]
        return out
    bracket = json.loads(json.dumps(config["playoffs"]))
    for rnd in bracket["rounds"]:
        rnd["series"] = [shift(s) for s in rnd["series"]]
    new = dict(complete=True, limited=True, rounds=[14], elim_label="Regular Season", elimination_order_unknown=True,
               source="Published historical UAAP results", sources=config["sources"], awards=config["awards"],
               note="", playoffs=bracket,
               official_elimination_order=[{k: row[k] for k in ("rank", "team", "w", "l")} for row in config["published_standings"]],
               official_elimination_order_source=config["sources"][0])
    config_path.write_text(json.dumps(new, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\r\n")
    print(f"Season {season} converted: data/s{season}/games.csv ({len(rows)} games), season.json, game_leaders.json")


def parse_sheet(path, season):
    """One typed sheet -> header, quarters, players per team, Team line, Totals and per-quarter plus-minus."""
    sheet = dict(q={}, players={}, team={}, total={}, pq={}, name=path.stem)
    layout = "gamedesc" if season == "76" else "imperium"
    for c in csv.reader(open(path, encoding="utf-8")):
        if not c:
            continue
        kind = c[0].rstrip("2")
        if kind == "LAYOUT":
            layout = c[1]
        elif kind == "GAME":
            sheet["no"], sheet["date"], sheet["venue"], sheet["round"] = c[2], c[3], c[4], c[5]
            sheet["score"] = {c[6]: int(c[7]), c[8]: int(c[9])}
            sheet["teams"] = [c[6], c[8]]
        elif kind == "Q":
            sheet["q"][c[1]] = [num(x) for x in c[2:]]
        elif kind == "P":
            fields = FIELDS_76 if layout == "gamedesc" else FIELDS_77
            row = dict(zip(fields, (num(x) for x in c[6:])))
            if fields is FIELDS_77 and not c[-1].strip():
                row["pm"] = ""  # the sheet prints no plus-minus
            row.update(team=c[1], number=c[2], name=c[4], min=float(c[5] or 0),
                       starter=bool(c[3]) if layout == "gamedesc" else c[3] == "1", pos=c[3] if layout == "gamedesc" else "")
            sheet["players"].setdefault(c[1], []).append(row)
        elif kind == "TEAM":
            sheet["team"][c[1]] = dict(reb=num(c[2]), oreb=num(c[3]), tov=num(c[4]),
                                       pf=num(c[5]) if len(c) > 5 else 0)  # pf: a bench or coach foul in the printed total
        elif kind == "TOTAL":
            fields = FIELDS_76 if layout == "gamedesc" else FIELDS_77
            sheet["total"][c[1]] = dict(zip(fields, (num(x) for x in c[3:])), min=float(c[2]))
        elif kind == "PQ":
            sheet["pq"][(c[1], c[2])] = int(c[-1])  # Q1-Q4 (and overtime), total, plus-minus
    sheet["layout"] = layout
    return sheet


def first_initial_id(team, printed):
    last, _, first = printed.partition(",")
    last, first = last.strip(), first.strip()
    for ending in (" Jr.", " II", " III"):
        if last.endswith(ending):
            last = last[: -len(ending)]
    return f"{team}|{first[0].upper()}. {last}"


def plain(text):
    text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z ]", "", text.lower().replace("-", " "))


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--audit", action="store_true", help="print the name audit and stop")
    args = parser.parse_args()
    convert("77")
    convert("78")

    names_path = ROOT / "data" / "uaap_player_names.json"
    names = json.loads(names_path.read_text(encoding="utf-8"))
    careers = json.loads((ROOT / "data" / "uaap_careers.json").read_text(encoding="utf-8"))
    later = {}
    for season in LATER_SEASONS:
        for player_id, name in names.get(season, {}).items():
            later.setdefault(player_id, (season, name))
    result = {}
    for season in ("77", "76", "78"):  # 77 first: Seasons 76 and 78 take its spelling for players on both
        fields, games = read_games(season)
        games_by_id = {g["game_id"]: g for g in games}
        by_score = {}
        for g in games:
            by_score.setdefault(frozenset({(g["team_a"], int(g["score_a"])), (g["team_b"], int(g["score_b"]))}), []).append(g)
        raw = ROOT / "data" / f"s{season}" / "source" / "raw"
        records, sheets, official_no, rounds = [], {}, {}, {}
        for path in sorted(raw.glob("*.txt")):
            if path.stem in SKIP:
                continue
            sheet = parse_sheet(path, season)
            matches = by_score[frozenset(sheet["score"].items())]
            if season == "76":  # same teams and score as the games file, one game each (game 36 is site game 51)
                matches = [g for g in matches if g["game_id"] == ("51" if sheet["no"] == "36" else sheet["no"])]
            assert len(matches) == 1, f"{path.name}: {len(matches)} games match {sheet['score']}"
            game = matches[0]
            sheet["game"] = game
            sheets[game["game_id"]] = sheet
            team_a, team_b = game["team_a"], game["team_b"]
            assert set(sheet["teams"]) == {team_a, team_b}, path.name
            gid = game["game_id"]
            official_no[gid] = sheet["no"]
            if season == "78":  # the published list has no overtime marks: game 12 had two, game 39 one
                game["ot"] = str(max(len(quarters) for quarters in sheet["q"].values()) - 4)
            if not sheet["date"] and game["date"]:  # the sheet has none (s77-up-admu: the owner supplied Sept 3, 2014)
                month, day, year = game["date"].split("/")
                sheet["date"] = f"20{year}-{month}-{day}"
            if sheet["date"]:
                y, m, d = sheet["date"].split("-")
                date = f"{m}/{d}/{y[2:]}"
                assert game["date"] in ("", date), f"{path.name}: sheet date {date} vs games.csv {game['date']}"
                game["date"] = date
            venue = VENUES.get(sheet["venue"], sheet["venue"])
            if venue:
                assert game["venue"] in ("", venue), f"{path.name}: venue {venue} vs {game['venue']}"
                game["venue"] = venue
            if int(gid) <= 56 and sheet["round"] in ROUNDS:
                rounds[gid] = ROUNDS[sheet["round"]]
            for team in sheet["teams"]:
                opp = sheet["teams"][1 - sheet["teams"].index(team)]
                players = sheet["players"][team]
                taken = {}
                for p in players:
                    pid = ID_OVERRIDES.get((season, team, p["name"])) or first_initial_id(team, p["name"])
                    assert pid not in taken, f"{path.name}: {pid} for {p['name']} and {taken[pid]}; add an ID_OVERRIDES entry"
                    taken[pid] = p["name"]
                    pm = ""
                    if sheet["layout"] == "imperium":
                        pm = p["pm"]
                    elif (team, p["number"]) in sheet["pq"]:
                        pm = sheet["pq"][(team, p["number"])]
                    two_point = dict(fgm=p["fgm"] if "fgm" in p else p["3pm"] + p["2pm"],
                                     fga=p["fga"] if "fga" in p else p["3pa"] + p["2pa"])
                    records.append(dict(
                        site_game_id=gid, sheet_game_no=sheet["no"], date=sheet["date"], venue=venue, round=sheet["round"],
                        team=team, opponent=opp, team_score=sheet["score"][team], opp_score=sheet["score"][opp],
                        player_id=pid, sheet_name=p["name"], number=p["number"], starter="Yes" if p["starter"] else "No",
                        min=p["min"], pts=p["pts"], fg3m=p["3pm"], fg3a=p["3pa"], ftm=p["ftm"], fta=p["fta"], reb=p["reb"],
                        oreb=p["oreb"], ast=p["ast"], stl=p["stl"], tov=p.get("to", p.get("to_tot")), blk=p["blk"],
                        blk_rec=p.get("blk_rec", 0), pf=p["pf"], plus_minus=pm, pos=p["pos"], **two_point))
                tl, tot = sheet["team"].get(team, dict(reb=0, oreb=0, tov=0, pf=0)), sheet["total"][team]
                base = dict(site_game_id=gid, sheet_game_no=sheet["no"], date=sheet["date"], venue=venue, round=sheet["round"],
                            team=team, opponent=opp, team_score=sheet["score"][team], opp_score=sheet["score"][opp],
                            sheet_name="", number="", starter="", min=0, plus_minus="", pos="")
                zero = dict(pts=0, fgm=0, fga=0, fg3m=0, fg3a=0, ftm=0, fta=0, reb=0, oreb=0, ast=0, stl=0, tov=0, blk=0, blk_rec=0, pf=0)
                records.append(dict(base, player_id="TEAM", **{**zero, "reb": tl["reb"], "oreb": tl["oreb"], "tov": tl["tov"],
                                                                 "pf": tl["pf"]}))
                if season != "76":  # the printed minutes: 200 (+25 per overtime), and the rows add up to them
                    minutes, regular = sum(p["min"] for p in players), 200 + 25 * int(game["ot"])
                    assert abs(minutes - tot["min"]) < 0.13, f"{path.name} {team}: minutes {minutes:.2f} vs {tot['min']}"
                    assert tot["min"] == regular or (season, gid) in MINUTES_EXCEPTIONS, f"{path.name} {team}: {tot['min']}"
                records.append(dict(base, player_id="TOTALS", **{
                    **zero, "pts": tot["pts"], "fgm": tot.get("fgm", tot["3pm"] + tot["2pm"]),
                    "fga": tot.get("fga", tot["3pa"] + tot["2pa"]), "fg3m": tot["3pm"], "fg3a": tot["3pa"], "ftm": tot["ftm"],
                    "fta": tot["fta"], "reb": tot["reb"], "oreb": tot["oreb"], "ast": tot["ast"], "stl": tot["stl"],
                    "tov": tot.get("to", tot.get("to_tot")), "blk": tot["blk"], "blk_rec": tot.get("blk_rec", 0), "pf": tot["pf"]}))

        for gid, (date, venue, rnd) in SCHEDULED.get(season, {}).items():
            assert gid not in sheets, f"site game {gid} has a sheet now: remove it from SCHEDULED"
            games_by_id[gid].update(date=date, venue=venue)
            rounds[gid] = rnd

        # name audit: the id's name in a linked career or a later season against the printed name
        documented, sources, audit = {}, {}, []
        linked = {}
        for career in careers:
            for sid, pid in (career.get("ids") or {}).items():
                if sid == season and career.get("full_name"):  # entries without one keep the printed name
                    linked[pid] = career["full_name"]
        sheet_names, printed_names, jerseys = {}, {}, {}
        for r in records:
            if r["player_id"] not in ("TEAM", "TOTALS"):
                printed_names.setdefault(r["player_id"], set()).add(r["sheet_name"])
                jerseys.setdefault(r["player_id"], set()).add(r["number"])
        for pid, spelled in sorted(printed_names.items()):
            if len(spelled) > 1 or len(jerseys[pid]) > 1:
                print(f"  CHECK {pid}: printed {sorted(spelled)}, jerseys {sorted(jerseys[pid])}")
        for r in records:
            if r["player_id"] not in ("TEAM", "TOTALS"):
                sheet_names.setdefault(r["player_id"], (printed_full_name(r["sheet_name"]), r["site_game_id"]))
        for pid, (printed, gid) in sorted(sheet_names.items()):
            if pid in linked:
                documented[pid], sources[pid] = linked[pid], "Linked career in data/uaap_careers.json"
            elif pid in later and plain(later[pid][1].removesuffix(" II")).split()[-1] != plain(printed).split()[-1]:
                documented[pid], sources[pid] = printed, f"Printed on the official sheet (game {official_no[gid]})"
                audit.append(("DIFFERENT", pid, printed, f"S{later[pid][0]}: {later[pid][1]}; used the printed name"))
            elif pid in later:
                s, name = later[pid]
                documented[pid], sources[pid] = name, f"Same player id in Season {s}"
                same = plain(name).split()[-1] == plain(printed).split()[-1] and plain(name)[0] == plain(printed)[0]
                audit.append(("same" if same else "DIFFERENT", pid, printed, f"S{s}: {name}"))
            elif season != "77" and pid in result["77"]["documented"]:
                documented[pid], sources[pid] = result["77"]["documented"][pid], "Same player id in Season 77"
                audit.append(("S77", pid, printed, result["77"]["documented"][pid]))
            else:
                documented[pid], sources[pid] = printed, f"Printed on the official sheet (game {official_no[gid]})"
                audit.append(("new", pid, printed, ""))
        print(f"\nSeason {season}: {len(records)} sheet lines, {len(documented)} players")
        for status in ("DIFFERENT", "S77", "same", "new"):
            for row in audit:
                if row[0] == status and (status not in ("same", "S77", "new") or args.audit):
                    print(f"  {row[0]:9} {row[1]:26} printed {row[2]:28} {row[3]}")
        result[season] = dict(fields=fields, games=games, games_by_id=games_by_id, records=records, sheets=sheets,
                              official_no=official_no, rounds=rounds, documented=documented, sources=sources)
    if args.audit:
        return

    for season, d in result.items():
        folder = ROOT / "data" / f"s{season}"
        games, games_by_id = d["games"], d["games_by_id"]
        with open(folder / "games.csv", "w", encoding="utf-8", newline="") as f:
            writer = csv.DictWriter(f, fieldnames=d["fields"], lineterminator="\r\n")
            writer.writeheader()
            writer.writerows(games)
        exceptions = {(gid, team): cols for (s, gid, team), cols in TOTAL_EXCEPTIONS.items() if s == season}
        records = [{k: ("" if v == "" else str(v)) for k, v in r.items()} for r in d["records"]]
        # Season 76's printed minutes are whole numbers, so a team can be a minute or two off 200.
        rows, _ = sheet_rows(int(season), records, games_by_id, lambda gid: "", exceptions,
                             minutes_tolerance=3.5 if season == "76" else 1.0)  # Season 77: checked above
        details = sheet_totals(records, games_by_id)
        for gid, sheet in d["sheets"].items():
            details[gid]["quarters"] = {team: sheet["q"][team] for team in sheet["teams"]}
            details[gid]["quarters_source"] = "Official sheet"
            details[gid]["totals_source"] = "Official sheet"
            discrepancies = []
            for team in sheet["teams"]:
                for column, key in (("reb", "reb"), ("oreb", "oreb"), ("pf", "pf")):
                    if column in exceptions.get((gid, team), ()):
                        players = sum(p[key] for p in sheet["players"][team]) + sheet["team"].get(team, {}).get(key, 0)
                        discrepancies.append(dict(game_id=int(gid), team=team, field=key, player_rows=players,
                                                  printed_total=sheet["total"][team][key]))
            details[gid]["source_discrepancies"] = discrepancies
        (folder / "box_score_details.json").write_text(json.dumps(details, ensure_ascii=False, indent=2) + "\n",
                                                       encoding="utf-8")
        rows.sort(key=lambda r: (int(r["game_id"]), r["team"], not r["starter"], -r["pts"]))
        with open(folder / "player_game_stats.csv", "w", encoding="utf-8", newline="") as f:
            writer = csv.DictWriter(f, fieldnames=COLUMNS)
            writer.writeheader()
            writer.writerows(rows)
        with open(folder / "fsa.csv", "w", encoding="utf-8", newline="") as f:
            f.write("team,player\r\n" + "".join(f"{pid.replace('|', ',')}\r\n" for pid in FSA[season]))

        names[season] = d["documented"]
        config_path = folder / "season.json"
        config = json.loads(config_path.read_text(encoding="utf-8"))
        config["box_score_source"] = SOURCE_NOTES.get(season, SOURCE_NOTE).format(n=season)
        config["profile_overrides"] = {pid: {"full_name": name, "full_name_source": d["sources"][pid]}
                                       for pid, name in d["documented"].items()}
        config["sheet_rounds"] = d["rounds"]
        covered = {int(r["game_id"]) for r in rows}
        elimination = sum(n <= 56 for n in covered)
        playoff_games = len(games) - 56
        dated = sum(bool(g["date"]) for g in games)
        undated = sum(not g["date"] for g in games if int(g["game_id"]) <= 56)
        seeding = SEEDING[season]
        count = len(covered & seeding)
        extra = f" and {count} seeding game{'s' if count > 1 else ''}" if count else ""
        playoffs = len([n for n in covered if n > 56 and n not in seeding])
        config["note"] = (ALL_DATED_NOTE if not undated else NOTE).format(missing=56 - elimination, elim=elimination, po=playoffs, npo=playoff_games - len(seeding), extra=extra,
                                     dated=dated, total=len(games), undated=undated)
        config["limited"] = True
        if not undated:  # the real order is known: two 7-game rounds and streaks, as in Seasons 79-89
            played = {}
            for g in sorted(games, key=lambda g: (g["date"][6:], g["date"][:5], int(g["game_id"]))):
                for team in (g["team_a"], g["team_b"]):
                    played[team] = number = played.get(team, 0) + 1
                    expected = "r1" if number <= 7 else "r2" if number <= 14 else None
                    assert d["rounds"].get(g["game_id"]) in (None, expected), f"game {g['game_id']} {team}: round"
            for key in ("rounds", "elim_label", "elimination_order_unknown", "sheet_rounds"):
                config.pop(key, None)
        config_path.write_text(json.dumps(config, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\r\n")
        print(f"Wrote data/s{season}/player_game_stats.csv: {len(rows)} rows in {len(covered)} games; "
              f"{len(d['documented'])} players; {dated} of {len(games)} games dated")
    names_path.write_text(json.dumps(names, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\r\n")


if __name__ == "__main__":
    main()
