"""Build site/data/search-index.json, the compact index behind Rainalytics search.

The site's "Ask" box answers questions across every league and season without
downloading each season file. This script reads the generated season files in
site/data/ and writes one small index:

  seasons  one row per tournament (key, league, division, number, champion, ...)
  teams    team names per tournament
  players  one row per player-season (regular season), with a `person` id that
           links the same player across seasons through `history_ids`
  games    every game's score, for head-to-head questions
  standings each team's regular-season record

Rows are stored as arrays; each section's "fields" lists the column order.
build_site_data.py runs this automatically. To run it alone:

    python scripts/build_search_index.py
"""

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SITE_DATA = ROOT / "site" / "data"
OUTPUT = SITE_DATA / "search-index.json"

PLAYER_FIELDS = ["person", "id", "name", "short", "season", "team", "gp", "min", "pts", "reb", "ast",
                 "stl", "blk", "tov", "fg_pct", "fg3_pct", "ft_pct", "fg3m", "rating", "plus_minus",
                 "qualified", "fsa", "pts_total", "reb_total", "ast_total", "fga_total", "fg3a_total", "fta_total", "rookie", "stage", "pf", "tov_total",
                 "fgm", "fga", "fg3a", "ftm", "fta", "fgm_total", "ftm_total", "fg3m_total",
                 "sp_reg", "sp_r1", "sp_r2", "sp_po"]  # SP totals (not per game): regular season, 1st round, 2nd round, playoffs
GAME_FIELDS = ["season", "game_id", "date", "stage", "team_a", "score_a", "team_b", "score_b", "round"]
# search-games.json: one row per player appearance and per team game (box-score seasons only)
GAME_OUTPUT = SITE_DATA / "search-games.json"
LINE_STATS = ["min", "pts", "reb", "ast", "stl", "blk", "tov", "fgm", "fga", "fg3m", "fg3a", "ftm", "fta", "pf"]
APPEARANCE_FIELDS = ["pid", "season", "game_id", "team", "opp", "win", *LINE_STATS, "pm"]
TEAM_GAME_FIELDS = ["season", "game_id", "team", "opp", "win", "pts", "opp_pts", *LINE_STATS[2:]]
STANDING_FIELDS = ["season", "team", "rank", "w", "l", "pf", "pa"]
INITIALS = re.compile(r"^(?:\w{1,2}\.\s*)+", re.UNICODE)


def round_or_none(value, digits=2):
    return None if value is None else round(float(value), digits)


def abbreviate(name):
    """Initial-and-surname label, matching abbreviatePlayerName() in the site."""
    words = str(name or "").strip().split()
    if len(words) < 2 or INITIALS.match(name):
        return name or ""
    suffix = words.pop() if re.fullmatch(r"(?i)jr\.?|sr\.?|ii|iii|iv", words[-1]) else ""
    surname = words.pop()
    while len(words) > 1 and words[-1].lower() in {"de", "del", "dela", "delos", "la", "las", "los", "san", "santa", "van", "von"}:
        surname = words.pop() + " " + surname
    initials = " ".join(f"{c}." for c in words[0]) if re.fullmatch(r"[A-Z]{2,3}", words[0]) else words[0][0] + "."
    return f"{initials} {surname}{' ' + suffix if suffix else ''}"


def full_name(data, player):
    pid = (data.get("player_aliases") or {}).get(player["id"], player["id"])
    profile = (data.get("player_profiles") or {}).get(pid) or {}
    for source in (profile.get("full_name"), ((data.get("rookie_candidates") or {}).get(pid) or {}).get("name"),
                   ((data.get("freshman_candidates") or {}).get(pid) or {}).get("name")):
        if source:
            return source
    display = (data.get("player_display_names") or {}).get(pid)
    if display and not INITIALS.match(display):
        return display
    return player.get("player") or pid.split("|", 1)[1]


def short_name(data, player, full):
    """Same rule as playerDisplayName(): box-score initials, first letter from the full name."""
    pid = (data.get("player_aliases") or {}).get(player["id"], player["id"])
    canonical = pid.split("|", 1)[1]
    display = (data.get("player_display_names") or {}).get(pid, canonical)
    short = display if INITIALS.match(display) else canonical if INITIALS.match(canonical) else None
    if not short:
        return abbreviate(display or full)
    profile_name = ((data.get("player_profiles") or {}).get(pid) or {}).get("full_name")
    return profile_name[0] + short[1:] if profile_name else short


def is_rookie(data, pid):
    """Same rule as isRookie() in site/js/pages/award-race.js."""
    candidates = data.get("rookie_candidates") or {}
    eligibility = data.get("rookie_eligibility") or {}
    excluded = pid in (eligibility.get("exclude") or [])
    if data["meta"].get("league") == "NCAA":
        entry = candidates.get(pid)
        return bool(entry and (entry.get("confirmed") or not entry.get("evidence")))
    if data.get("award_eligibility"):
        return any(entry.get("player_id") == pid and entry.get("award_type") == "roy"
                   and entry.get("eligibility_status") == "Eligible"
                   for entry in data["award_eligibility"])
    if eligibility.get("mode") == "verified_high_school":
        return (candidates.get(pid) or {}).get("confirmed") is True and not excluded
    profile = (data.get("player_profiles") or {}).get(pid) or {}
    two_and_through = (profile.get("final_eligible_season") or {}).get("label") == "Two-and-through"
    return profile.get("year") == "1st year" and not profile.get("one_and_done_source") and not two_and_through and not excluded


class People:
    """Union-find over (season key, player id) so one player keeps one id across seasons."""

    def __init__(self):
        self.parent = {}

    def find(self, node):
        self.parent.setdefault(node, node)
        while self.parent[node] != node:
            self.parent[node] = self.parent[self.parent[node]]
            node = self.parent[node]
        return node

    def union(self, a, b):
        ra, rb = self.find(a), self.find(b)
        if ra != rb:
            self.parent[max(ra, rb)] = min(ra, rb)


def write_game_index(catalog, loaded, people, person_ids):
    """Every player appearance and team game from the box scores, for game-level questions
    (single-game highs, Finals and playoff splits, career totals, team records)."""
    ids, pid_of, appearances, team_games, quarters = [], {}, [], [], []
    for entry in catalog:
        key = entry["season"]
        data = loaded.get(key)
        if not data or not data.get("logs"):
            continue
        aliases = data.get("player_aliases") or {}
        games = {g["game_id"]: g for g in data.get("games") or []}
        for player_id, logs in data["logs"].items():
            canonical = aliases.get(player_id, player_id)
            node = (key, canonical)
            if node not in pid_of:
                person = person_ids.setdefault(people.find(node), len(person_ids))
                pid_of[node] = len(ids)
                name = full_name(data, {"id": canonical, "player": canonical.split("|", 1)[1]})
                ids.append([person, key, player_id, name, 1 if is_rookie(data, canonical) else 0])
            for log in logs:
                won = log.get("result", "")[:1] == "W"
                appearances.append([pid_of[node], key, log["game_id"], player_id.split("|", 1)[0], log.get("opp"),
                                    1 if won else 0, round_or_none(log.get("min"), 1),
                                    *[log.get(k) for k in LINE_STATS[1:]], log.get("pm")])
        for game_id, sides in (data.get("box_scores") or {}).items():
            for team, rows in sides.items():  # points by quarter (Season 81 sheets)
                for r in rows:
                    if r.get("q") is None:
                        continue
                    canonical = aliases.get(f"{team}|{r['player']}", f"{team}|{r['player']}")
                    pid = pid_of.get((key, canonical))
                    if pid is not None:
                        quarters.append([pid, key, int(game_id), *r["q"]])
            game = games.get(int(game_id))
            if not game or game.get("stage") not in ("r1", "r2", "playoffs") or len(sides) != 2:
                continue
            for team, rows in sides.items():
                opp = next(t for t in sides if t != team)
                pts = game["score_a"] if game["team_a"] == team else game["score_b"]
                opp_pts = game["score_b"] if game["team_a"] == team else game["score_a"]
                played = [r for r in rows if not r.get("dnp")]
                total = lambda k: sum(r.get(k) or 0 for r in played)
                team_games.append([key, int(game_id), team, opp, 1 if pts > opp_pts else 0, pts, opp_pts,
                                   *[total(k) for k in LINE_STATS[2:]]])
    GAME_OUTPUT.write_text(json.dumps({
        "about": "Generated by scripts/build_search_index.py from the season files' game logs and box scores. Do not edit.",
        "ids": {"fields": ["person", "season", "id", "name", "rookie"], "rows": ids},
        "appearances": {"fields": APPEARANCE_FIELDS, "rows": appearances},
        "team_games": {"fields": TEAM_GAME_FIELDS, "rows": team_games},
        "quarters": {"fields": ["pid", "season", "game_id", "q1", "q2", "q3", "q4", "ot"], "rows": quarters},
    }, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"Wrote {GAME_OUTPUT.relative_to(ROOT).as_posix()} ({GAME_OUTPUT.stat().st_size // 1024} KB): "
          f"{len(appearances)} player games, {len(team_games)} team games")


def write_name_report(players):
    """List players whose linked seasons spell their name differently (for review, not auto-fixed)."""
    by_person = {}
    for row in players:
        by_person.setdefault(row[0], []).append(row)
    lines = []
    for rows in by_person.values():
        names = {r[2] for r in rows if not INITIALS.match(r[2])}
        if len(names) > 1:
            seasons = "; ".join(f"{r[4]} {r[5]}: {r[2]}" for r in sorted(rows, key=lambda r: r[4]))
            lines.append(f"| {rows[0][2]} | {seasons} |")
    report = ROOT / "reports" / "player-name-consistency.md"
    report.parent.mkdir(exist_ok=True)
    report.write_text(
        "# Player name consistency\n\n"
        "Generated by `scripts/build_search_index.py`. Each row is one player whose linked seasons use different\n"
        "full names (nicknames, missing accents, typos copied from the official sheets). Search finds the player under\n"
        "every spelling and shows the newest one. To make a spelling consistent, correct it in\n"
        "`data/ncaa_player_names.json` (NCAA) or `data/uaap_player_names.json` (UAAP) and rebuild.\n\n"
        f"{len(lines)} players.\n\n| Newest name | Name by season |\n| --- | --- |\n" + "\n".join(sorted(lines)) + "\n",
        encoding="utf-8")


def main():
    catalog = json.loads((SITE_DATA / "seasons.json").read_text(encoding="utf-8"))
    loaded = {}
    for entry in catalog:
        path = SITE_DATA / entry["file"]
        if path.exists():
            loaded[entry["season"]] = json.loads(path.read_text(encoding="utf-8"))

    # season number -> key, per league and division (history_ids use bare numbers)
    by_group = {}
    for entry in catalog:
        by_group.setdefault((entry["league"], entry["division"]), {})[str(entry["number"])] = entry["season"]

    people = People()
    for entry in catalog:
        data = loaded.get(entry["season"])
        if not data:
            continue
        group = by_group[(entry["league"], entry["division"])]
        aliases = data.get("player_aliases") or {}
        for pid, profile in (data.get("player_profiles") or {}).items():
            here = (entry["season"], aliases.get(pid, pid))
            people.find(here)
            for number, other_id in (profile.get("history_ids") or {}).items():
                other_key = group.get(str(number))
                if other_key:
                    people.union(here, (other_key, other_id))

    # UAAP men's player cards also treat an unchanged TEAM|Initial. Surname id as the
    # same player from season to season (see playerHistoryRows in the site). The same full
    # name links across any gap (a player who sat out a season, e.g. Colonia S81 -> S84); a
    # name known only by initials links only between nearby seasons (Season 83 was canceled).
    appearances = {}
    for entry in catalog:
        data = loaded.get(entry["season"])
        if not data or (entry["league"], entry["division"]) != ("UAAP", "Men's"):
            continue
        listed = (data["stages"].get("season") or {}).get("players", []) + (data["stages"].get("playoffs") or {}).get("players", [])
        for p in {p["id"]: p for p in listed}.values():  # playoff-only players (Season 81's Final Four) link too
            pid = (data.get("player_aliases") or {}).get(p["id"], p["id"])
            appearances.setdefault(pid, []).append((entry["number"], entry["season"], full_name(data, p)))
    for pid, seen in appearances.items():
        seen.sort()
        for (n1, k1, name1), (n2, k2, name2) in zip(seen, seen[1:]):
            initials = INITIALS.match(name1) or INITIALS.match(name2)
            if (name1 == name2 and not initials) or (n2 - n1 <= 2 and initials):
                people.union((k1, pid), (k2, pid))

    seasons, teams, players, games, standings = [], {}, [], [], []
    person_ids = {}
    for entry in catalog:
        key = entry["season"]
        data = loaded.get(key)
        if not data:
            continue
        meta = data["meta"]
        rating = meta.get("rating") or {"key": "sp", "label": "SP"}
        seasons.append({
            "key": key, "league": entry["league"], "division": entry["division"], "number": entry["number"],
            "label": entry["label"], "year": entry.get("academic_year"), "champion": entry.get("champion"),
            "runner_up": (data.get("playoffs") or {}).get("runner_up"), "complete": entry["complete"],
            "rating": rating.get("label", "SP"), "has_players": bool(data["stages"].get("season", {}).get("players")),
            # box scores exist (Season 81 has only its Final Four, so it has games but no regular-season rows)
            "has_games": bool(data.get("logs")),
            # regular-season box-score coverage, e.g. Season 81 has 5 of 56 games: no leaders or titles from it
            "stats_complete": (data["stages"].get("season") or {}).get("stats_coverage", {}).get("complete", True),
            "coverage": [(data["stages"].get("season") or {}).get("stats_coverage", {}).get(k) for k in ("available", "total")],
            # shooting-percentage leaders need these attempt totals, as on the site's leader boards
            "min_attempts": {k: v for k, v in {"fg_pct": (meta.get("rules") or {}).get("min_fga_total"),
                             "fg3_pct": (meta.get("rules") or {}).get("min_3pa_total"),
                             "ft_pct": (meta.get("rules") or {}).get("min_fta_total")}.items() if v is not None},
            "mvp": ((data.get("awards") or {}).get("mvp") or {}).get("id") if isinstance((data.get("awards") or {}).get("mvp"), dict) else None,
        })
        teams[key] = data.get("teams") or {}
        season_stage = data["stages"].get("season") or {}
        aliases = data.get("player_aliases") or {}
        # Seasons with only playoff box scores contribute their playoff lines, marked stage "playoffs";
        # they never qualify for regular-season leader boards.
        coverage_complete = season_stage.get("stats_coverage", {}).get("complete", True)
        stage_rows = [("season", p) for p in season_stage.get("players", [])]
        if not coverage_complete or not stage_rows:
            in_season = {p["id"] for _, p in stage_rows}
            stage_rows += [("playoffs", p) for p in (data["stages"].get("playoffs") or {}).get("players", []) if p["id"] not in in_season]
        # total SP by round, for "most SP accumulated" (UAAP only: the NCAA's PAV is not summed)
        sp_by_stage = {st: {q["id"]: (q.get("totals") or {}).get("sp") for q in (data["stages"].get(st) or {}).get("players", [])}
                       for st in ("r1", "r2", "playoffs")}
        for stage_name, p in stage_rows:
            pid = aliases.get(p["id"], p["id"])
            root = people.find((key, pid))
            person = person_ids.setdefault(root, len(person_ids))
            name = full_name(data, p)
            totals = p.get("totals") or {}
            players.append([
                person, p["id"], name, short_name(data, p, name), key, p["team"], p.get("gp"),
                round_or_none(p.get("min"), 1), round_or_none(p.get("pts")), round_or_none(p.get("reb")),
                round_or_none(p.get("ast")), round_or_none(p.get("stl")), round_or_none(p.get("blk")),
                round_or_none(p.get("tov")), round_or_none(p.get("fg_pct"), 1), round_or_none(p.get("fg3_pct"), 1),
                round_or_none(p.get("ft_pct"), 1), round_or_none(p.get("fg3m")), round_or_none(p.get("sp"), 3),
                round_or_none(p.get("plus_minus"), 1), 1 if p.get("qualified") and stage_name == "season" and coverage_complete else 0, 1 if p.get("fsa") else 0,
                totals.get("pts"), totals.get("reb"), totals.get("ast"),
                totals.get("fga"), totals.get("fg3a"), totals.get("fta"),
                1 if is_rookie(data, pid) else 0, stage_name, round_or_none(p.get("pf")), totals.get("tov"),
                *[round_or_none(p.get(k)) for k in ("fgm", "fga", "fg3a", "ftm", "fta")],
                totals.get("fgm"), totals.get("ftm"), totals.get("fg3m"),
                totals.get("sp") if stage_name == "season" else None,
                sp_by_stage["r1"].get(p["id"]) if stage_name == "season" else None,
                sp_by_stage["r2"].get(p["id"]) if stage_name == "season" else None,
                sp_by_stage["playoffs"].get(p["id"]) if stage_name == "season" else totals.get("sp"),
            ])
        for g in data.get("games") or []:
            if g.get("score_a") is None or g.get("score_b") is None:
                continue
            # Season 79: only the games with official sheets have a known round (the rest stay "Regular Season")
            printed = (meta.get("sheet_rounds") or {}).get(str(g["game_id"]))
            games.append([key, g["game_id"], g.get("date") or "", printed or g.get("stage") or "",
                          g["team_a"], g["score_a"], g["team_b"], g["score_b"],
                          {"r1": "1st Round", "r2": "2nd Round"}[printed] if printed else g.get("round") or ""])
        for row in season_stage.get("standings") or []:
            standings.append([key, row["team"], row.get("rank"), row.get("w"), row.get("l"),
                              round_or_none(row.get("pf"), 1), round_or_none(row.get("pa"), 1)])

    # Reserve seasons: on a season's roster but in no box score (rosters that list reserves: Seasons 84, 85 and 89).
    # Linked to the player's other seasons through the profile's history ids, so only players who did play appear.
    played_in = {}
    for entry in catalog:
        data = loaded.get(entry["season"])
        if not data or (entry["league"], entry["division"]) != ("UAAP", "Men's"):
            continue
        aliases = data.get("player_aliases") or {}
        here = (data["stages"].get("season") or {}).get("players", []) + (data["stages"].get("playoffs") or {}).get("players", [])
        played_in[entry["season"]] = {aliases.get(p["id"], p["id"]) for p in here}
    person_of = {}
    for row in players:  # (season, id) -> person, for every player who has a box-score row
        person_of[(row[4], row[1])] = row[0]
    reserve = []
    for entry in catalog:
        key = entry["season"]
        data = loaded.get(key)
        if key not in played_in:
            continue
        for pid, profile in (data.get("player_profiles") or {}).items():
            if pid in played_in[key]:
                continue
            target = None
            for other_key, other_id in sorted((profile.get("history_ids") or {}).items()):
                target = person_of.get((other_key, other_id))
                if target is not None:
                    break
            if target is not None and (key, pid) not in person_of:
                reserve.append([target, key, pid.split("|")[0]])
    reserve = sorted({tuple(r) for r in reserve})

    index = {
        "about": "Generated by scripts/build_search_index.py from the season files. Do not edit.",
        "reserve": {"fields": ["person", "season", "team"], "rows": [list(r) for r in reserve]},
        "seasons": seasons,
        "teams": teams,
        "players": {"fields": PLAYER_FIELDS, "rows": players},
        "games": {"fields": GAME_FIELDS, "rows": games},
        "standings": {"fields": STANDING_FIELDS, "rows": standings},
    }
    player_count = len(person_ids)
    OUTPUT.write_text(json.dumps(index, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    write_name_report(players)
    write_game_index(catalog, loaded, people, person_ids)
    print(f"Wrote {OUTPUT.relative_to(ROOT).as_posix()} ({OUTPUT.stat().st_size // 1024} KB): "
          f"{len(seasons)} tournaments, {len(players)} player-seasons ({player_count} players), {len(games)} games")


if __name__ == "__main__":
    main()
