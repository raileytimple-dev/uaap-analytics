"""Shared helpers for transcribed UAAP "Official Game Statistics" sheets.

A sheet CSV has one row per player plus each team box's printed Team and Totals lines, with the columns
site_game_id, sheet_game_no, date, venue, round, team, opponent, team_score, opp_score, player_id, sheet_name,
number, starter, min, pts, fgm, fga, fg3m, fg3a, ftm, fta, reb, oreb, ast, stl, tov, blk, blk_rec, pf, plus_minus.
player_id is the site id chosen for the printed name; sheet_name keeps the sheet's spelling.

Used by scripts/import_s80_box_scores.py and scripts/import_s81_box_scores.py.
"""

import csv

# The Season 82 player_game_stats.csv layout, which build_site_data.py reads.
COLUMNS = ["season", "game_id", "date", "team", "opponent", "player", "jersey", "pos", "starter", "dnp", "min", "pts",
           "fgm", "fga", "fg2m", "fg2a", "fg3m", "fg3a", "ftm", "fta", "oreb", "dreb", "reb", "ast", "tov", "stl", "blk",
           "pf", "fouls_drawn", "plus_minus", "penalty_fouls", "blocks_received", "source_ofd", "source_player"]
SHEET_TOTAL_COLUMNS = ["pts", "fgm", "fga", "fg3m", "fg3a", "ftm", "fta", "reb", "oreb", "ast", "stl", "tov", "blk", "blk_rec", "pf"]
SUFFIXES = (" Jr.", " II", " III")


def read_records(paths):
    records = []
    for path in paths:
        with open(path, encoding="utf-8") as f:
            records += list(csv.DictReader(f))
    return records


def score_of(game, team):
    return int(game["score_a"] if game["team_a"] == team else game["score_b"])


def box_row(season, game, team, opp, player, jersey, pos, starter, mins, n, source_player, blocks_received=""):
    """One player-game row in the Season 82 column layout."""
    dnp = mins == 0 and not any(n[k] for k in n if k != "pm")
    assert n["pts"] == 2 * (n["fgm"] - n["fg3m"]) + 3 * n["fg3m"] + n["ftm"], f"points do not add up: {game['game_id']} {player}"
    return {
        "season": season, "game_id": game["game_id"], "date": game["date"], "team": team, "opponent": opp,
        "player": player, "jersey": jersey, "pos": pos, "starter": starter, "dnp": dnp, "min": round(mins, 6),
        "pts": n["pts"], "fgm": n["fgm"], "fga": n["fga"], "fg2m": n["fgm"] - n["fg3m"], "fg2a": n["fga"] - n["fg3a"],
        "fg3m": n["fg3m"], "fg3a": n["fg3a"], "ftm": n["ftm"], "fta": n["fta"], "oreb": n["oreb"],
        "dreb": n["reb"] - n["oreb"], "reb": n["reb"], "ast": n["ast"], "tov": n["tov"], "stl": n["stl"],
        "blk": n["blk"], "pf": n["pf"], "fouls_drawn": "", "plus_minus": n["pm"], "penalty_fouls": "",
        "blocks_received": blocks_received, "source_ofd": "", "source_player": source_player,
    }


def printed_full_name(sheet_name):
    """'Last, First' as printed (sometimes 'Last,, First') -> 'First Last', keeping Jr./II/III at the end."""
    last, _, first = sheet_name.partition(",")
    first, suffix = first.lstrip(", ").strip(), ""
    for ending in SUFFIXES:
        if last.endswith(ending):
            last, suffix = last[: -len(ending)], ending
    return f"{first} {last.strip()}{suffix}".strip()


def sheet_rows(season, records, games_by_id, source_for):
    """Player rows from the sheet records, after checking every team box against its printed lines.

    Returns the rows and {player_id: (printed full name, source)} for the first sheet each player appears on.
    """
    rows, sheet_names, boxes = [], {}, {}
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
        expected = 200 + 25 * int(game.get("ot") or 0)  # five players x 40 minutes, plus 5 x 5 per overtime
        assert abs(sum(float(r["min"]) for r in players) - expected) < 0.1, f"game {game_id} {team}: minutes"
        assert sum(r["starter"] == "Yes" for r in players) == 5, f"game {game_id} {team}: starters"
        for r in players:
            n = {k: int(r[k]) for k in ("pts", "fgm", "fga", "fg3m", "fg3a", "ftm", "fta", "oreb", "reb", "ast", "stl",
                                         "blk", "tov", "pf")}
            n["pm"] = int(r["plus_minus"])
            player = r["player_id"].split("|", 1)[1]
            rows.append(box_row(season, game, team, r["opponent"], player, r["number"], "", r["starter"] == "Yes",
                                float(r["min"]), n, r["sheet_name"], int(r["blk_rec"])))
            sheet_names.setdefault(r["player_id"], (printed_full_name(r["sheet_name"]), source_for(game_id)))
    return rows, sheet_names
