"""Build site/data/team-history.json: every UAAP men's season of the Final Four era (Season 57 on) in one small file.

For each season: the final elimination standings (seed, W-L), the playoff teams, the semifinal series (who had the
twice-to-beat advantage and whether it held), the Finals game by game, the official champion and notes (Season 67's
forfeited title, Season 69 without La Salle) and the season's win loop (win_loop()). Also the elimination games of the seasons whose every game is dated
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


ELIMINATION = ("season", "r1", "r2")
STAGE_LABEL = {"season": "eliminations", "r1": "1st round", "r2": "2nd round"}


def win_loop(data, standings):
    """A loop through every team where each beat the next and the last beat the first (eliminations, Final Four and
    Finals; seeding games left out). Starts with the champion and follows the standings order; counts every loop. With
    no loop, the reasons (missing games, a team that beat no one or lost to no one, a group that never beat the rest)
    and the longest loop that does exist."""
    teams = [r["team"] for r in standings]
    order = {t: i for i, t in enumerate(teams)}
    record = {r["team"]: f"{r['w']}–{r['l']}" for r in standings}
    beat = {t: {} for t in teams}
    elimination = 0
    for g in data["games"]:
        stage = g.get("stage")
        if stage not in ELIMINATION + ("playoffs",) or g.get("score_a") is None or g["score_a"] == g["score_b"]:
            continue
        elimination += stage in ELIMINATION
        w, l = (g["team_a"], g["team_b"]) if g["score_a"] > g["score_b"] else (g["team_b"], g["team_a"])
        ws, ls = max(g["score_a"], g["score_b"]), min(g["score_a"], g["score_b"])
        link = {"game_id": g["game_id"], "score": f"{ws}–{ls}",
                "stage": STAGE_LABEL.get(stage) or g.get("round") or "playoffs"}
        if w in beat and l in beat and (l not in beat[w] or (stage in ELIMINATION and beat[w][l]["stage"] not in STAGE_LABEL.values())):
            beat[w][l] = link
    expected = sum(r["w"] + r["l"] for r in standings) // 2
    start = data["playoffs"]["champion"] if data["playoffs"]["champion"] in beat else teams[0]
    n = len(teams)

    found, count = None, 0
    def walk(path, seen):
        nonlocal found, count
        here = path[-1]
        if len(path) == n:
            if start in beat[here]:
                count += 1
                found = found or path[:]
            return
        for nxt in sorted(beat[here], key=order.get):
            if nxt not in seen:
                seen.add(nxt); path.append(nxt)
                walk(path, seen)
                path.pop(); seen.discard(nxt)
    walk([start], {start})

    def links(path):
        return [{"winner": a, "loser": b, **beat[a][b]} for a, b in zip(path, path[1:] + path[:1])]

    out = {"teams": n, "games_on_file": elimination, "games_total": expected}
    if found:
        return {**out, "loop": links(found), "count": count}

    reasons = []
    if elimination < expected:  # missing games: the loop may exist, so that is the only reason given
        reasons.append(f"Only {elimination} of the {expected} elimination games are on file.")
    for t in (teams if not reasons else []):
        if not beat[t]:
            reasons.append(f"{t} did not beat anyone ({record[t]} in the eliminations).")
    for t in (teams if elimination >= expected else []):
        if not any(t in beat[o] for o in teams):
            reasons.append(f"No one beat {t} ({record[t]} in the eliminations and unbeaten in the playoffs).")
    # groups that never beat (or never lost to) the rest of the league
    reach = {t: {t} for t in teams}
    changed = True
    while changed:
        changed = False
        for t in teams:
            more = set().union(*(reach[o] for o in beat[t])) | reach[t] if beat[t] else reach[t]
            if more != reach[t]:
                reach[t], changed = more, True
    groups = []
    for t in teams:
        group = frozenset(o for o in reach[t] if t in reach[o])
        if group not in groups:
            groups.append(group)
    def names(group):
        listed = sorted(group, key=order.get)
        return listed[0] if len(listed) == 1 else ", ".join(listed[:-1]) + " and " + listed[-1]
    for g in (groups if elimination >= expected else []):
        rest = n - len(g)
        # a group of two or more that never beat anyone outside it (one team alone is "did not beat anyone" above;
        # the teams above a lone winless team are its mirror image, so they are not repeated)
        if len(g) >= 2 and rest >= 2 and not any(o not in g for t in g for o in beat[t]):
            reasons.append(f"{names(g)} beat only each other, never any of the other {rest} teams.")
    if not reasons and elimination >= expected:
        reasons.append(f"Every team beat someone and lost to someone, but no single order links all {n}.")

    best = []
    def longest(path, seen):
        nonlocal best
        here = path[-1]
        if path[0] in beat[here] and len(path) > len(best) and len(path) >= 3:
            best = path[:]
        for nxt in sorted(beat[here], key=order.get):
            if nxt not in seen and order[nxt] > order[path[0]]:
                seen.add(nxt); path.append(nxt)
                longest(path, seen)
                path.pop(); seen.discard(nxt)
    for t in teams:  # each cycle once: start at its highest-placed team
        longest([t], {t})
    closest = {"loop": links(best), "missing": [t for t in teams if t not in best]} if best else None
    return {**out, "loop": None, "reasons": reasons, "closest": closest}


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
            "win_loop": win_loop(data, standings),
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
