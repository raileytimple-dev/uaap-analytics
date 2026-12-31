"""Add quarter scores, team totals and game analysis to UAAP Seasons 84-89.

Writes data/s<N>/box_score_details.json, the same file Season 82 uses for its game pages.

  Seasons 87-89  UAAP LiveStats game pages (cache/s<N>/game_<id>.html; missing ones are downloaded)
  Seasons 85-86  archived LiveStats snapshots (cache/s<N>/<id>.js); games with no snapshot (Season 85
                 Finals Games 1 and 3) use the owner's typed official sheets in uaap_s<N>_mens_stat_sheets/
  Season 84      no LiveStats pages survive: official sheets typed in data/s84/source/raw/team_sheets.txt
                 (quarters, totals and analysis for 60 games; official games 1 and 2 print totals only)

Nothing is estimated. Quarter scores are kept only when they add up to the final score, and
team totals only when their points do; anything else falls back to the next source or is left out.

Usage:
  python import_game_details.py              # all six seasons
  python import_game_details.py --season 89  # after new games are added
  python build_site_data.py --season 89
"""

import argparse
import csv
import json
import re
from pathlib import Path

import scrape_uaap
from import_uaap_archive import parse_snapshot
from scrape_uaap import BeautifulSoup, HEADERS, normalize_team, requests

ROOT = Path(__file__).resolve().parents[1]
WIKIPEDIA = {84: "UAAP_Season_84_men's_basketball_tournament",
             85: "UAAP_Season_85_basketball_tournaments"}
WIKI_TEAMS = {"Ateneo": "ADMU", "La Salle": "DLSU", "Adamson": "ADU",
              **{code: code for code in ("UP", "FEU", "NU", "UST", "UE")}}
SHOTS = ("fg", "fg2", "fg3", "ft")
SUMMED = ("pts", "fgm", "fga", "fg2m", "fg2a", "fg3m", "fg3a", "ftm", "fta",
          "oreb", "dreb", "reb", "ast", "tov", "stl", "blk", "pf")
ANALYSIS = {
    "SECOND CHANCE POINTS": "second_chance_points", "POINTS OFF TURNOVERS": "points_off_turnovers",
    "FASTBREAK POINTS": "fast_break_points", "STARTER POINTS": "starter_points",
    "BENCH POINTS": "bench_points", "PERIMETER POINTS": "perimeter_points",
    "POINTS IN THE PAINT": "points_in_paint", "OFFENSIVE REBOUNDS": "offensive_rebounds",
    "TURNOVERS": "turnovers",
}


def read_csv(path):
    with path.open(newline="", encoding="utf-8") as file:
        return list(csv.DictReader(file))


def words(node):
    return " ".join(node.get_text(" ").split())


def clock(text):
    minutes, seconds = text.split(":")
    return int(minutes) * 60 + int(seconds)


def pair_analysis(rows, teams):
    """[['80', 'POINTS', '70'], ...] -> {team: {key: value}}, in the order the teams are listed."""
    found = {team: {} for team in teams}
    for left, label, right in rows:
        key = ANALYSIS.get(label.upper())
        if key:
            for team, value in zip(teams, (left, right)):
                found[team][key] = int(value)
    return found


def live_page(html):
    """Quarters, totals and analysis from a Season 87-89 LiveStats game page."""
    soup = BeautifulSoup(html, "html.parser")
    quarters, totals = {}, {}
    for row in soup.find("table").find_all("tr"):
        cells = [words(cell) for cell in row.find_all(["td", "th"])]
        team = normalize_team(cells[0]) if cells else None
        if team:
            quarters[team] = [int(cell) for cell in cells[1:] if cell.isdigit()]
    for table in soup.select("table.box-score"):
        team = scrape_uaap.team_for_table(table)
        headers = [scrape_uaap.COLUMN_MAP.get(words(th).upper()) for th in table.select("thead th")]
        for row in table.find_all("tr"):
            cells = [words(cell) for cell in row.find_all(["td", "th"])]
            if cells and any(cell.upper() == "TEAM TOTALS" for cell in cells):
                width = [int(cell.get("colspan", 1)) for cell in row.find_all(["td", "th"])]
                spread = [value for value, n in zip(cells, width) for value in [value] + [None] * (n - 1)]
                if len(spread) != len(headers):
                    raise ValueError(f"Unexpected team totals row: {cells}")
                values = {key: value for key, value in zip(headers, spread) if key and value is not None}
                total = {"seconds": clock(values["min_raw"])}
                for shot in SHOTS:
                    total[shot + "m"], total[shot + "a"] = map(int, values[shot].split("-"))
                for key in ("pts", "oreb", "dreb", "reb", "ast", "tov", "stl", "blk", "pf",
                            "fouls_drawn", "plus_minus"):
                    total[key] = int(values[key].replace("+", ""))
                totals[team] = total
    summary = soup.select_one("table.gamesumtable")
    rows = [[text for cell in row.find_all(["td", "th"]) if (text := words(cell))] for row in summary.find_all("tr")]
    teams = [normalize_team(name) for name in rows[0] if normalize_team(name)]
    analysis = pair_analysis([row for row in rows if len(row) == 3], teams)
    leads = re.findall(r"Biggest lead:\s*(\d+)", words(soup))
    if len(leads) == len(totals) == 2:
        for team, lead in zip(totals, leads):
            analysis[team]["biggest_lead"] = int(lead)
    return quarters, totals, analysis


def archived_page(path):
    """Quarters, totals and analysis from a Season 85-86 archived snapshot."""
    source = path.read_text(encoding="utf-8-sig")
    encoded = re.search(r"\.innerHTML\s*=\s*(\"(?:\\.|[^\"\\])*\")", source)
    if encoded:
        source = json.loads(re.sub(r"\\.", lambda m: m[0][1:] if m[0][1] in "'`$" else m[0], encoded[1]))
    soup = BeautifulSoup(source, "html.parser")
    sides = [normalize_team(words(side.select_one(".team-logo"))) for side in soup.select("#final-scores .team")]
    quarters = {team: [] for team in sides}
    for cell in soup.select("#quarter-scoring td.score"):
        for team, span in zip(sides, cell.select("span")):
            quarters[team].append(int(words(span)))
    totals = {}
    for section in soup.select("section.team-stats"):
        team = normalize_team(Path(section.select_one(".team-header img")["src"]).stem)
        for row in section.find_all("tr"):
            cells = [words(cell) for cell in row.find_all(["td", "th"])]
            if cells and cells[0] == "Totals":
                _, played, *rest = cells
                total = {"seconds": clock(played)}
                for shot, value in zip(SHOTS, rest[0:8:2]):
                    total[shot + "m"], total[shot + "a"] = map(int, value.split("/"))
                keys = ("oreb", "dreb", "reb", "ast", "tov", "stl", "blk", "pf",
                        "fouls_drawn", "plus_minus", "pts")
                if len(rest[8:]) != len(keys):
                    raise ValueError(f"Unexpected team totals in {path}: {cells}")
                total.update(zip(keys, map(int, rest[8:])))
                totals[team] = total
    board = soup.select_one("#leaderboard")
    teams = [normalize_team(Path(logo["src"]).stem) for logo in board.select(".team-logo img")][:2]
    text = words(board)
    analysis = pair_analysis([(m[1], m[2], m[3]) for label in ANALYSIS
                              for m in [re.search(rf"(?<![\d.])(\d+) ({label}) (\d+)", text)] if m], teams)
    for table in soup.find_all("table"):
        for row in table.find_all("tr"):
            cells = [words(cell) for cell in row.find_all(["td", "th"])]
            if len(cells) == 3 and cells[0] in ("BIGGEST LEAD", "CONTESTED FIELD GOALS", "UNCONTESTED FIELD GOALS"):
                for team, value in zip(teams, cells[1:]):
                    if cells[0] == "BIGGEST LEAD":
                        analysis[team]["biggest_lead"] = int(value)
                    else:  # '39 (17/61) 27.9' is points, makes/attempts, percentage
                        key = "contested_fg" if cells[0].startswith("CON") else "uncontested_fg"
                        analysis[team][key] = re.search(r"\((\d+/\d+)\)", value)[1]
    return quarters, totals, analysis


SHEET_TEAMS = {"ATENEO": "ADMU", "LA SALLE": "DLSU"}
# (season, site game id, team): printed totals that are wrong. Season 85 G14 (official 13): the 2P column dropped one
# of Faye's misses (FG 20/61 = 2P 15/39 + 3P 5/22; paint + perimeter and contested + uncontested both give 61).
TOTAL_CORRECTIONS = {(85, 14, "UST"): {"fg2a": 39}}


def sheet_games(season):
    """{(team, score) pairs: (quarters, totals, analysis)} from the owner's typed official sheets
    (data/s<N>/uaap_s<N>_mens_stat_sheets/, Seasons 85-86): the fallback for games with no archived page."""
    folder = ROOT / "data" / f"s{season}" / f"uaap_s{season}_mens_stat_sheets"
    path = folder / f"uaap_s{season}_mens_team_boxscores.csv"
    if not path.exists():
        return {}
    by_game = {}
    for row in read_csv(path):
        by_game.setdefault(row["game_no"], []).append(row)
    games = {}
    for rows in by_game.values():
        quarters, totals, analysis = {}, {}, {}
        for row in rows:
            team = SHEET_TEAMS.get(row["team"], row["team"])
            quarters[team] = [int(row[k]) for k in ("q1", "q2", "q3", "q4", "ot1", "ot2", "ot3") if row.get(k)]
            total = {"seconds": clock(row["min"])}
            for shot in SHOTS:
                total[shot + "m"], total[shot + "a"] = int(row[shot + "m"]), int(row[shot + "a"])
            for key in ("oreb", "dreb", "reb", "ast", "tov", "stl", "blk", "pf"):
                total[key] = int(row[key])
            total.update(fouls_drawn=int(row["fd"]), plus_minus=int(row["plus_minus"]), pts=int(row["pts"]))
            totals[team] = total
            points = {key: int(row[column].split()[0]) for key, column in (
                ("second_chance_points", "second_chance_points"), ("points_off_turnovers", "points_off_turnovers"),
                ("fast_break_points", "fastbreak_points"), ("starter_points", "starters_points"),
                ("bench_points", "bench_points"), ("perimeter_points", "perimeter_points"),
                ("points_in_paint", "points_in_paint"), ("biggest_lead", "biggest_lead"))}
            analysis[team] = {**points, "offensive_rebounds": total["oreb"], "turnovers": total["tov"],
                              "contested_fg": re.search(r"\((\d+/\d+)\)", row["contested_fg"])[1],
                              "uncontested_fg": re.search(r"\((\d+/\d+)\)", row["uncontested_fg"])[1]}
        games[frozenset((team, total["pts"]) for team, total in totals.items())] = (quarters, totals, analysis)
    return games


def typed_team_sheets(season):
    """The same as sheet_games, from data/s<N>/source/raw/team_sheets.txt (Season 84). Official game numbers are
    not the site ids, so games are matched by teams and score. A "-" is a value the sheet does not print."""
    by_game = {}
    for line in (ROOT / "data" / f"s{season}" / "source" / "raw" / "team_sheets.txt").read_text(encoding="utf-8").splitlines():
        if line.strip() and not line.startswith("#"):
            (number, team), quarters, printed, _, points = (part.split() for part in line.split("|"))
            by_game.setdefault(int(number), []).append((team, quarters, printed, points))
    games = {}
    for number, rows in by_game.items():
        quarters, totals, analysis = {}, {}, {}
        for team, periods, printed, points in rows:
            if periods != ["-"]:
                quarters[team] = [int(value) for value in periods]
            # Every sheet prints 200:00 (225:00 with overtime) except UP's in official game 8 (199:55).
            total = {"seconds": 11995 if (season, number, team) == (84, 8, "UP") else 13500 if len(periods) == 5 else 12000}
            for shot, value in zip(("fg2", "fg3", "ft"), printed):
                total[shot + "m"], total[shot + "a"] = map(int, value.split("/"))
            total.update(fgm=total["fg2m"] + total["fg3m"], fga=total["fg2a"] + total["fg3a"])
            keys = ("oreb", "dreb", "reb", "ast", "tov", "stl", "blk", "pf", "fouls_drawn", "plus_minus", "pts")
            if len(printed) != 3 + len(keys) or total["fg2m"] * 2 + total["fg3m"] * 3 + total["ftm"] != int(printed[-1]):
                raise ValueError(f"Season {season} official game {number} {team}: team line does not add up")
            total.update((key, int(value)) for key, value in zip(keys, printed[3:]) if value != "-")
            totals[team] = total
            if points != ["-"]:
                keys = ("points_off_turnovers", "points_in_paint", "second_chance_points", "fast_break_points",
                        "bench_points", "biggest_lead", "perimeter_points", "contested_points", "contested_fg",
                        "uncontested_points", "uncontested_fg", "starter_points")
                if len(points) == 10:  # the early sheets: five values, five not printed
                    points = points[:5] + ["-"] * 7
                analysis[team] = {key: value if "/" in value else int(value)
                                  for key, value in zip(keys, points, strict=True)
                                  if value != "-" and key not in ("contested_points", "uncontested_points")}
                analysis[team].update(offensive_rebounds=total["oreb"], turnovers=total["tov"])
        games[frozenset((team, total["pts"]) for team, total in totals.items())] = (quarters, totals, analysis)
    if len(games) != len(by_game):
        raise ValueError(f"Season {season}: two sheets have the same teams and score")
    return games


def wikipedia_quarters(season):
    """{(team, score, team, score): {team: [quarters]}} for the published playoff games."""
    cache = ROOT / "cache" / "ext" / f"playoff-quarters{season}.txt"
    if not cache.exists():
        response = requests.get("https://en.wikipedia.org/w/index.php",
                                params={"title": WIKIPEDIA[season], "action": "raw"}, headers=HEADERS, timeout=30)
        response.raise_for_status()
        cache.write_text(response.text, encoding="utf-8")
    text = re.sub(r"'{2,}", "", cache.read_text(encoding="utf-8"))
    games = {}
    for box in text.split("{{basketballbox")[1:]:
        teams = [WIKI_TEAMS.get(name.strip()) for name in re.findall(r"\{\{UAAPteam(?:-rt)?\|([^|}]+)", box)[:2]]
        score = [re.search(rf"\|\s*score{side}\s*=\s*(\d+)", box) for side in "AB"]
        periods = [re.search(rf"\|\s*{name}\s*=\s*(\d+)\s*[–-]\s*(\d+)", box)
                   for name in ("Q1", "Q2", "Q3", "Q4", "OT", "OT2")]
        if len(teams) == 2 and all(teams) and all(score) and all(periods[:4]):
            played = [period for period in periods if period]
            # Parameters may be in any order, so read team A and team B by name.
            named = [re.search(rf"\|\s*team{side}\s*=\s*\{{\{{UAAPteam(?:-rt)?\|([^|}}]+)", box) for side in "AB"]
            a, b = (WIKI_TEAMS[match[1].strip()] for match in named)
            games[frozenset({(a, int(score[0][1])), (b, int(score[1][1]))})] = {
                a: [int(period[1]) for period in played], b: [int(period[2]) for period in played]}
    return games


def summed(rows):
    total = {key: sum(int(row[key] or 0) for row in rows) for key in SUMMED}
    total["seconds"] = sum(round(float(row["min"] or 0) * 60) for row in rows)
    if all(row["fouls_drawn"] != "" for row in rows):
        total["fouls_drawn"] = sum(int(row["fouls_drawn"]) for row in rows)
    return total


def season_details(season):
    data = ROOT / "data" / f"s{season}"
    games = read_csv(data / "games.csv")
    players = {}
    for row in read_csv(data / "player_game_stats.csv"):
        players.setdefault((int(row["game_id"]), row["team"]), []).append(row)

    snapshots, sheets = {}, {}
    if season == 84:
        sheets = typed_team_sheets(season)
    elif season in (85, 86):
        sheets = sheet_games(season)
        for path in (ROOT / "cache" / f"s{season}").glob("*.js"):
            _, _, scores, _ = parse_snapshot(path)
            snapshots[frozenset(scores.items())] = path
    elif season >= 87:
        scrape_uaap.use_season(str(season))
    published = wikipedia_quarters(season) if season in WIKIPEDIA else {}

    details, report, no_quarters = {}, [], []
    for game in games:
        gid = int(game["game_id"])
        score = {game[f"team_{side}"]: int(game[f"score_{side}"]) for side in "ab"}
        key = frozenset(score.items())
        quarters, totals, analysis = {}, {}, {}
        source = ""
        if season >= 87:
            quarters, totals, analysis = live_page(scrape_uaap.fetch(gid))
            source = "UAAP LiveStats"
        elif key in snapshots:
            quarters, totals, analysis = archived_page(snapshots[key])
            source = "Archived UAAP LiveStats"
        elif key in sheets:
            quarters, totals, analysis = sheets[key]
            source = "Official sheet"

        def adds_up(values):
            return (values.keys() == score.keys() and len({len(v) for v in values.values()}) == 1
                    and all(len(v) >= 4 and sum(v) == score[team] for team, v in values.items()))

        detail = {}
        if adds_up(quarters):
            detail["quarters"] = {team: quarters[team] for team in score}
            detail["quarters_source"] = source
        elif key in published and adds_up(published[key]):
            detail["quarters"] = {team: published[key][team] for team in score}
            detail["quarters_source"] = "Wikipedia"
        else:
            no_quarters.append(gid)

        sums = {team: summed(players[gid, team]) for team in score}
        for team in totals:
            totals[team].update(TOTAL_CORRECTIONS.get((season, gid, team), {}))
            if season == 84 and "fouls_drawn" in sums.get(team, {}):  # official game 2's sheet does not print them
                totals[team].setdefault("fouls_drawn", sums[team]["fouls_drawn"])
        if totals.keys() == score.keys() and all(totals[team]["pts"] == score[team] for team in score):
            detail["totals"] = {team: totals[team] for team in score}
            detail["totals_source"] = source
            # Rebounds, turnovers and fouls can include team and bench entries; the rest should match the rows.
            detail["source_discrepancies"] = [
                {"game_id": gid, "team": team, "field": field,
                 "player_rows": sums[team][field], "printed_total": totals[team][field]}
                for team in score for field in SUMMED
                if field not in ("oreb", "dreb", "reb", "tov", "pf") and sums[team][field] != totals[team][field]]
        else:
            if any(sums[team]["pts"] != score[team] for team in score):
                raise ValueError(f"Season {season} G{gid}: player points do not match the final score")
            detail["totals"], detail["totals_source"] = sums, "player rows"
            analysis = {}

        if season == 84 and analysis:
            for team in score:  # starter and bench points the sheet leaves out or prints wrong (they must make the score)
                own, rows = analysis[team], players[gid, team]
                printed = own.get("starter_points"), own.get("bench_points")
                if None in printed or sum(printed) != score[team]:
                    starters = sum(int(row["pts"]) for row in rows if row["starter"] == "True")
                    if None not in printed:
                        report.append(f"G{gid} {team}: printed starter/bench points {printed} do not make {score[team]}; "
                                      f"player rows used ({starters}, {score[team] - starters})")
                    elif printed[1] not in (None, score[team] - starters):
                        raise ValueError(f"Season 84 G{gid} {team}: bench points {printed[1]}, player rows {score[team] - starters}")
                    own.update(starter_points=starters, bench_points=score[team] - starters)
        if analysis:
            if analysis.keys() != score.keys() or any(
                    not set(ANALYSIS.values()) - ({"perimeter_points"} if season == 84 else set()) <= analysis[team].keys()
                    for team in score):
                raise ValueError(f"Season {season} G{gid}: incomplete game analysis {analysis}")
            bad = [team for team in score
                   if analysis[team].get("starter_points", 0) + analysis[team].get("bench_points", 0) != score[team]]
            if bad:
                report.append(f"G{gid} starter+bench points differ from the final score: {bad}")
            detail["analysis"], detail["analysis_source"] = {team: analysis[team] for team in score}, source
        elif all(sum(row["starter"] == "True" for row in players[gid, team]) == 5 for team in score):
            starters = {team: sum(int(row["pts"]) for row in players[gid, team] if row["starter"] == "True")
                        for team in score}
            detail["analysis"] = {team: {"starter_points": starters[team],
                                         "bench_points": score[team] - starters[team]} for team in score}
            detail["analysis_source"] = "player rows"
        details[str(gid)] = detail
        for item in detail.get("source_discrepancies", []):
            report.append(f"G{gid} {item['team']} {item['field']}: rows {item['player_rows']}, total {item['printed_total']}")

    path = data / "box_score_details.json"
    path.write_text(json.dumps(details, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"Season {season}: {len(details)} games, {sum('quarters' in d for d in details.values())} with quarters, "
          f"{sum(d['totals_source'] != 'player rows' for d in details.values())} with official totals, "
          f"{sum(d.get('analysis_source') not in (None, 'player rows') for d in details.values())} with official analysis")
    if no_quarters:
        print("    No published quarter scores:", ", ".join(f"G{gid}" for gid in no_quarters))
    for line in report:
        print("   ", line)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--season", type=int, choices=range(84, 90))
    args = parser.parse_args()
    for season in [args.season] if args.season else range(84, 90):
        season_details(season)


if __name__ == "__main__":
    main()
