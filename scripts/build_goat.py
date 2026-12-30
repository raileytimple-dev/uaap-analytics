"""Build site/data/goat.json: the GOAT ladder of UAAP men's players, Seasons 80-89 (the seasons with every box score).

Points (the owner's criteria, December 2026; the page prints the same table from POINTS):
- Awards: MVP 10, Finals MVP 8, Mythical Five 4, Best Foreign Student-Athlete 3, Rookie of the Year 2, each
  statistical title (scoring, rebounding, assists, steals, blocks leader; same rule as the Awards page) 1.
- Winning: a title as a key player 6, as a role player (played in the Finals) 2; a Finals loss as a key player 2.
  A key player is that season's Finals MVP or a Mythical Five member, a top-15 player in SP, or one of his team's
  top three in Finals minutes or Finals points.
- Same-season stack: MVP, Finals MVP, a title as a key player and the Mythical Five in one season add 2 for two,
  5 for three and 10 for all four.
- Dominance: SP rank among qualified players: 1st 3, 2nd-5th 2, 6th-10th 1.
- Big games: each 30-point, 20-rebound, 10-assist, 20-20 or triple-double game 0.5 (1 in the playoffs).
- Longevity: 2 per qualified season.

The other leagues have their own ladder from the same table (goat-uaap-juniors.json, goat-ncaa.json,
goat-ncaa-juniors.json; see leagues.py): UAAP juniors Seasons 87-88, NCAA men and juniors Seasons 100-102. The NCAA has no
Best Foreign Student-Athlete, so its Defensive Player of the Year takes those 3 points, and it ranks by PAV, not SP.

A player is listed when he won an award, had a top-10 SP season or won a title as a key player. Only Seasons 80-89
count (Season 83 was not held); earlier seasons have no box scores on file. Players are linked across seasons and
teams by the search index's `person`, so run this after build_search_index.py (build_site_data.py calls it last).
"""
from collections import Counter, defaultdict

from leagues import LEAGUES, load, rows_of, same_person, season_file, season_keys, write

FIRST_SEASON = 80  # the first UAAP men's season with every box score

POINTS = {
    "mvp": 10, "finals_mvp": 8, "mythical": 4, "fsa": 3, "dpoy": 3, "roy": 2, "stat_title": 1,
    "title_key": 6, "title_role": 2, "finals_loss_key": 2,
    "sp_1": 3, "sp_top5": 2, "sp_top10": 1,
    "big_game": 0.5, "big_game_playoffs": 1,
    "season": 2,
}
STACK = {2: 2, 3: 5, 4: 10}
STAT_TITLES = {"pts": "Scoring leader", "reb": "Rebounding leader", "ast": "Assists leader",
               "stl": "Steals leader", "blk": "Blocks leader"}
LABELS = {
    "mvp": "MVP", "finals_mvp": "Finals MVP", "mythical": "Mythical Five", "fsa": "Best FSA", "dpoy": "Defensive POY", "roy": "Rookie of the Year",
    "title_key": "Title", "title_role": "Title (role player)", "finals_loss_key": "Finals loss",
    "sp_1": "1st in {rating}", "sp_top5": "Top 5 in {rating}", "sp_top10": "Top 10 in {rating}",
}
CATEGORY = {
    "mvp": "awards", "finals_mvp": "awards", "mythical": "awards", "fsa": "awards", "dpoy": "awards", "roy": "awards", "stat_title": "awards",
    "title_key": "winning", "title_role": "winning", "finals_loss_key": "winning", "stack": "winning",
    "sp_1": "dominance", "sp_top5": "dominance", "sp_top10": "dominance",
    "big_game": "big_games", "big_game_playoffs": "big_games", "season": "longevity",
}
KEY_SP_RANK = 15


def big_game_tags(a):
    tags = []
    if a["pts"] >= 30:
        tags.append("30-point game")
    if a["reb"] >= 20:
        tags.append("20-rebound game")
    if a["ast"] >= 10:
        tags.append("10-assist game")
    if a["pts"] >= 20 and a["reb"] >= 20:
        tags.append("20-20 game")
    if sum(a[k] >= 10 for k in ("pts", "reb", "ast", "stl", "blk")) >= 3:
        tags.append("Triple-double")
    return tags


def stat_title_winners(players, stat):
    """Rank 1 on the Leaders page; the exact average (totals / games) settles a rounded tie (awards.js)."""
    leaders = [p for p in players if (p.get("ranks") or {}).get(stat) == 1]
    exact = lambda p: p["totals"][stat] / p["gp"] if p.get("totals", {}).get(stat) is not None and p.get("gp") else p[stat]
    if not leaders:
        return []
    best = max(exact(p) for p in leaders)
    return [p for p in leaders if abs(exact(p) - best) < 1e-9]


def build(league, index, games_index):
    keys = season_keys(league, FIRST_SEASON)
    number = {key: n for n, key in keys.items()}
    SEASONS = list(keys)
    ncaa = league["league"] == "NCAA"
    rating = "PAV" if ncaa else "SP"
    official = ("mvp", "finals_mvp", "roy", "dpoy" if ncaa else "fsa")
    index_rows = [r for r in rows_of(index["players"]) if r["season"] in number]
    merged = same_person(league, index_rows, keys)
    index_rows = [{**r, "person": merged.get(r["person"], r["person"])} for r in index_rows]
    person_of = {(r["season"], r["id"]): r["person"] for r in index_rows}
    played = defaultdict(list)
    for r in sorted(index_rows, key=lambda r: (number[r["season"]], r["stage"] != "season")):
        if r["gp"]:
            played[r["person"]].append(r)
    name_of = {r["person"]: r["name"] for r in sorted(index_rows, key=lambda r: number[r["season"]])}
    ids = [{**who, "person": merged.get(who["person"], who["person"])} for who in rows_of(games_index["ids"])]
    stage_of = {(g["season"], g["game_id"]): (g["stage"], g["round"]) for g in rows_of(index["games"])}
    appearances = rows_of(games_index["appearances"])

    people = defaultdict(lambda: {"seasons": {}, "items": Counter(), "big": Counter()})

    def season_entry(person, season, player_id, team):
        entry = people[person]["seasons"].setdefault(season, {"season": season, "id": player_id, "team": team, "honors": [],
                                                                "big_games": Counter(), "big_points": 0.0,
                                                                "points": 0.0})
        return entry

    def award(person, season, player_id, team, key, label=None):
        entry = season_entry(person, season, player_id, team)
        entry["honors"].append({"key": key, "label": label or LABELS[key].format(rating=rating), "points": POINTS[key]})
        entry["points"] += POINTS[key]
        people[person]["items"][key] += 1

    for season in SEASONS:
        key = keys[season]
        data = load(season_file(key))
        meta = data["meta"]
        players = data["stages"]["season"]["players"]
        by_id = {p["id"]: p for p in players}
        champion = (data.get("playoffs") or {}).get("champion") or meta.get("champion")
        person = lambda pid: person_of.get((key, pid))
        team_of = lambda pid: by_id.get(pid, {}).get("team") or pid.split("|", 1)[0]

        def must(pid, what):
            p = person(pid)
            if p is None:
                raise ValueError(f"Season {season}: {what} {pid} is not in the search index")
            return p

        awards = data["awards"]
        for k in official:
            if awards.get(k):
                pid = awards[k]["id"]
                award(must(pid, k), season, pid, team_of(pid), k)
        mythical = {a["id"] for a in awards.get("mythical") or []}  # empty while a season is still being played
        for pid in mythical:
            award(must(pid, "mythical"), season, pid, team_of(pid), "mythical")
        for stat, label in STAT_TITLES.items():
            for p in stat_title_winners(players, stat):
                award(must(p["id"], label), season, p["id"], p["team"], "stat_title", label)

        qualified = sorted((p for p in players if p.get("qualified")), key=lambda p: p["ranks"]["sp"])
        sp_rank = {p["id"]: p["ranks"]["sp"] for p in qualified}
        for p in qualified:
            entry = season_entry(must(p["id"], "player"), season, p["id"], p["team"])
            entry["sp_rank"], entry["sp"], entry["gp"] = p["ranks"]["sp"], p["sp"], p["gp"]
            entry["points"] += POINTS["season"]
            people[person(p["id"])]["items"]["season"] += 1
            r = p["ranks"]["sp"]
            if r <= 10:
                award(person(p["id"]), season, p["id"], p["team"], "sp_1" if r == 1 else "sp_top5" if r <= 5 else "sp_top10")

        # Finals: who played, and each team's top three in minutes and in points
        finals_minutes, finals_points = defaultdict(Counter), defaultdict(Counter)
        for a in appearances:
            if a["season"] != key or not a["min"]:
                continue
            stage, round_label = stage_of.get((key, a["game_id"]), ("", ""))
            pid = ids[a["pid"]]["id"]
            p = ids[a["pid"]]["person"]
            if stage == "playoffs" and round_label == "Finals":
                finals_minutes[a["team"]][(p, pid)] += a["min"]
                finals_points[a["team"]][(p, pid)] += a["pts"]
            for tag in big_game_tags(a):
                bucket = "big_game_playoffs" if stage == "playoffs" else "big_game"
                entry = season_entry(p, season, pid, a["team"])
                entry["big_games"][tag] += 1
                entry["big_points"] += POINTS[bucket]
                entry["points"] += POINTS[bucket]
                people[p]["big"][tag] += 1
                people[p]["items"][bucket] += 1
        finals_mvp = (awards.get("finals_mvp") or {}).get("id")
        for team, minutes in finals_minutes.items():
            top3 = {who for who, _ in minutes.most_common(3)} | {who for who, _ in finals_points[team].most_common(3)}
            for (p, pid) in minutes:
                key_player = (pid == finals_mvp or pid in mythical or sp_rank.get(pid, 99) <= KEY_SP_RANK
                              or (p, pid) in top3)
                if team == champion:
                    award(p, season, pid, team, "title_key" if key_player else "title_role")
                elif key_player:
                    award(p, season, pid, team, "finals_loss_key")

    # same-season stacks, totals and the list
    out = []
    for p, person in people.items():
        totals = Counter()
        for entry in person["seasons"].values():
            earned = {h["key"] for h in entry["honors"]}
            stack = len(earned & {"mvp", "finals_mvp", "title_key", "mythical"})
            if stack >= 2:
                name = {2: "Double", 3: "Triple", 4: "Grand slam"}[stack]
                entry["honors"].append({"key": "stack", "label": f"{name}: {stack} of MVP, Finals MVP, title, Mythical Five",
                                        "points": STACK[stack]})
                entry["points"] += STACK[stack]
                person["items"]["stack"] += STACK[stack]
            for h in entry["honors"]:
                totals[CATEGORY[h["key"]]] += h["points"]
            totals["longevity"] += POINTS["season"] if "sp_rank" in entry else 0
            totals["big_games"] += entry["big_points"]
        items = person["items"]
        listed = (any(items[k] for k in ("mvp", "finals_mvp", "mythical", "fsa", "dpoy", "roy", "stat_title", "sp_1", "sp_top5",
                                          "sp_top10", "title_key")))
        if not listed:
            continue
        seasons = sorted(person["seasons"].values(), key=lambda e: e["season"])
        latest = seasons[-1]
        total = round(sum(e["points"] for e in seasons), 1)
        assert abs(total - sum(totals.values())) < 1e-6, (p, total, totals)
        name = name_of.get(p, latest["id"])
        out.append({
            "person": p, "name": name, "short": played[p][-1]["short"] if played[p] else name,
            "id": latest["id"], "season": latest["season"],
            "teams": list(dict.fromkeys(r["team"] for r in played[p])),
            "first": number[played[p][0]["season"]], "last": number[played[p][-1]["season"]],
            "seasons_played": len({r["season"] for r in played[p]}),
            "points": total, "parts": {k: round(totals[k], 1) for k in ("awards", "winning", "dominance", "big_games", "longevity")},
            "counts": {k: items[k] for k in ("mvp", "finals_mvp", "mythical", official[3], "roy", "stat_title", "title_key",
                                             "title_role", "finals_loss_key", "sp_1", "sp_top5", "sp_top10", "season")},
            "big_games": dict(person["big"]),
            "seasons": [{**{k: v for k, v in e.items() if k not in ("big_games", "big_points")}, "points": round(e["points"], 1),
                         "big_points": round(e["big_points"], 1),
                         "big_games": dict(e["big_games"])} for e in seasons],
        })
    out.sort(key=lambda r: (-r["points"], -r["counts"]["mvp"], -r["counts"]["finals_mvp"], -r["counts"]["title_key"], r["name"]))
    points = {k: v for k, v in POINTS.items() if k != ("fsa" if ncaa else "dpoy")}
    result = {"league": league["name"], "slug": league["slug"], "first_year": league["first_year"], "rating": rating,
              "seasons": SEASONS, "keys": keys, "unfinished": [n for n, key in keys.items() if not finished(key)],
              "points": points, "stack": STACK, "key_sp_rank": KEY_SP_RANK, "players": out}
    print(f"Wrote {write(f'goat{league['slug']}.json', result)}: {len(out)} players")


def finished(key):
    return bool(next(e["champion"] for e in load("seasons.json") if e["season"] == key))


def main():
    index, games_index = load("search-index.json"), load("search-games.json")
    for league in LEAGUES:
        build(league, index, games_index)


if __name__ == "__main__":
    main()
