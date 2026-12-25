"""Build site/data/team-history.json: every UAAP men's season of the Final Four era (Season 57 on) in one small file.

For each season: the final elimination standings (seed, W-L), the playoff teams, the semifinal series (who had the
twice-to-beat advantage and whether it held), the Finals game by game, the official champion and notes (Season 67's
forfeited title, Season 69 without La Salle). Also the elimination games of the seasons whose every game is dated
(Seasons 80-89), in order, for winning and losing streaks.

Reads the built season files in site/data/, so run it after build_site_data.py (which calls it at the end).
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SITE_DATA = ROOT / "site" / "data"
FIRST_SEASON = 57  # the first Final Four season (1994-95)

NOTES = {
    67: "La Salle won the Finals on the court (2–1); the title was later forfeited and awarded to FEU.",
    69: "La Salle was suspended for Season 69 (2006–07): seven teams, 12 elimination games each.",
}
# Teams that sat out a season (suspended). Their season streaks skip it, as they do the missing Season 83.
SUSPENDED = {69: ["DLSU"]}


def season_files():
    seasons = json.loads((SITE_DATA / "seasons.json").read_text(encoding="utf-8"))
    for entry in seasons:
        if entry["league"] == "UAAP" and entry["division"] == "Men's" and entry["number"] >= FIRST_SEASON:
            yield entry["number"], json.loads((SITE_DATA / entry["file"]).read_text(encoding="utf-8"))


def winner_of(game):
    return game["team_a"] if game["score_a"] > game["score_b"] else game["team_b"]


def series_games(data, ids):
    """Each game of a series in order: winner and both scores."""
    by_id = {g["game_id"]: g for g in data["games"]}
    out = []
    for game_id in ids:
        g = by_id[game_id]
        out.append({"winner": winner_of(g), "score": {g["team_a"]: g["score_a"], g["team_b"]: g["score_b"]},
                    "game_id": game_id})
    return out


def playoff_series(data, seed_of):
    """(semifinal series, Finals series, playoff teams) in one shape for both playoff formats."""
    p = data["playoffs"]
    semis, seeding, playoff_teams = [], [], set()
    if p.get("format") == "rounds":
        for rnd in p["rounds"]:
            if rnd["name"] == "Seeding playoffs":
                seeding += [{"teams": s["teams"], "winner": s["winner"]} for s in rnd["series"]]
                continue
            for s in rnd["series"]:
                playoff_teams.update(s["teams"])
                if rnd["name"] == "Semifinals":
                    semis.append(s)
    else:
        playoff_teams.update(p["seeds"])
        seeding += [{"teams": s["teams"], "winner": s["winner"]} for s in p.get("seeding", [])]
        for s in p["semis"]:
            hi, lo = sorted(s["teams"], key=seed_of)
            semis.append({**s, "teams": [hi, lo], "rule": "ttb"})  # the top two seeds are twice-to-beat
    out = []
    for s in semis:
        hi, lo = sorted(s["teams"], key=seed_of)
        out.append({"teams": [hi, lo], "seeds": [seed_of(hi), seed_of(lo)], "rule": s.get("rule"),
                    "winner": s["winner"], "games": [g["winner"] for g in series_games(data, s["games"])]})
    f = p["finals"]
    finals = {"teams": sorted(f["teams"], key=seed_of), "games": series_games(data, f["games"])}
    played = max(finals["teams"], key=lambda t: sum(g["winner"] == t for g in finals["games"]))
    finals["played_winner"] = played
    finals["winner"] = p["champion"]
    playoff_teams.update(finals["teams"])
    return out, finals, seeding, playoff_teams


def main():
    seasons, streak_games, teams = [], {}, {}
    for number, data in sorted(season_files(), key=lambda item: item[0]):
        standings = data["stages"]["season"]["standings"]
        seeds = {r["team"]: r["rank"] for r in standings}
        semis, finals, seeding, playoff_teams = playoff_series(data, lambda t: seeds[t])
        teams.update(data["teams"])
        p = data["playoffs"]
        if p.get("seeds"):  # the classic bracket lists the seeds; they must agree with the standings
            assert [seeds[t] for t in p["seeds"]] == [1, 2, 3, 4], f"Season {number}: seeds differ from the standings"
        for s in semis:
            assert s["winner"] in s["teams"]
        seasons.append({
            "season": number, "key": data["meta"]["key"], "year": data["meta"].get("academic_year"),
            "format": data["meta"].get("playoff_label", "Final Four"), "games": max(r["w"] + r["l"] for r in standings),
            "standings": [{"team": r["team"], "seed": r["rank"], "w": r["w"], "l": r["l"],
                           "playoffs": r["team"] in playoff_teams} for r in standings],
            "seeding": seeding, "semis": semis, "finals": finals, "champion": p["champion"], "runner_up": p["runner_up"],
            **({"note": NOTES[number]} if number in NOTES else {}),
            **({"suspended": SUSPENDED[number]} if number in SUSPENDED else {}),
        })
        elimination = [g for g in data["games"] if g.get("stage") in ("season", "r1", "r2")]
        if len(elimination) == sum(r["w"] + r["l"] for r in standings) // 2 and all(g.get("date") for g in elimination):
            from datetime import datetime
            def when(g):
                text = g["date"]
                for fmt in ("%b %d, %Y", "%m/%d/%y"):
                    try:
                        return datetime.strptime(text, fmt)
                    except ValueError:
                        pass
                raise ValueError(f"Season {number} game {g['game_id']}: date {text!r}")
            games = sorted(elimination, key=lambda g: (when(g), g["game_id"]))
            streak_games[number] = [[g["team_a"], g["team_b"], winner_of(g), when(g).strftime("%Y-%m-%d"), g["game_id"]] for g in games]
    out = {"first_season": FIRST_SEASON, "teams": teams, "seasons": seasons, "streak_games": streak_games}
    path = SITE_DATA / "team-history.json"
    path.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"Wrote {path.relative_to(ROOT)} ({path.stat().st_size // 1024} KB): {len(seasons)} seasons, "
          f"game streaks from Seasons {', '.join(map(str, streak_games))}")


if __name__ == "__main__":
    main()
