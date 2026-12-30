"""Build site/data/continuity.json: how much of each UAAP men's roster carried over from one season to the next,
Seasons 80-89 (the seasons with every box score), for the History page.

For each pair of consecutive seasons (80->81 ... 88->89; 82->84 skips Season 83, which was not held) and each team:
- roster: every player with minutes for the team that season (regular season and playoffs; seeding games and DNPs
  are not in the box-score index), linked across seasons and teams by the search index's `person`;
- stayed: on the roster both seasons; departed: on the first roster only, marked "transfer" when he later played for
  another UAAP team; added: on the second roster only, marked rookie (the site's R badge), transfer (played for another
  UAAP team before), returning (played for this team before the first season) or new;
- returning minutes: the share of the team's regular-season minutes in the first season played by players who stayed.
Records are the final elimination standings (W-L) from the season files.

The other leagues get the same file for their own seasons (continuity-uaap-juniors.json, -ncaa.json, -ncaa-juniors.json;
see leagues.py). "Transfer" always means from or to a team of the same league.

Reads team-history*.json (Final Four teams), the built season files and search indexes, so run it after build_search_index.py (build_site_data.py does).
"""
from collections import defaultdict

from leagues import LEAGUES, load, rows_of, same_person, season_file, season_keys, write

FIRST_SEASON = 80
REGULAR = {"r1", "r2", "season"}


def build(league, index, games):
    keys = season_keys(league, FIRST_SEASON)
    number = {key: n for n, key in keys.items()}
    SEASONS = list(keys)
    merged = same_person(league, rows_of(index["players"]), keys)
    ids = [{**who, "person": merged.get(who["person"], who["person"])} for who in rows_of(games["ids"])]
    stage_of = {(g["season"], g["game_id"]): g["stage"] for g in rows_of(index["games"])}
    rookie = {(number[r["season"]], merged.get(r["person"], r["person"])) for r in rows_of(index["players"])
              if r.get("rookie") and r["season"] in number}

    # season -> team -> person -> {minutes (regular season), id, name, short}
    roster = {s: defaultdict(dict) for s in SEASONS}
    short_of = {(r["season"], r["id"]): r["short"] for r in rows_of(index["players"])}
    for a in rows_of(games["appearances"]):
        season = number.get(a["season"])
        if season not in roster or not a["min"]:
            continue
        who = ids[a["pid"]]
        entry = roster[season][a["team"]].setdefault(who["person"], {
            "person": who["person"], "id": who["id"], "name": who["name"],
            "short": short_of.get((a["season"], who["id"]), who["name"]), "min": 0.0, "season": season})
        if stage_of.get((a["season"], a["game_id"])) in REGULAR:
            entry["min"] += a["min"]

    teams_by_person = defaultdict(dict)  # person -> season -> set of teams
    for season, teams in roster.items():
        for team, players in teams.items():
            for person in players:
                teams_by_person[person].setdefault(season, set()).add(team)

    records = {}
    final_four = {(s["season"], r["team"]): r["playoffs"] for s in load(f"team-history{league['slug']}.json")["seasons"]
                  for r in s["standings"]}
    for season in SEASONS:
        data = load(season_file(keys[season]))
        champion = (data.get("playoffs") or {}).get("champion")
        for r in data["stages"]["season"]["standings"]:
            records[(season, r["team"])] = {"w": r["w"], "l": r["l"], "rank": r["rank"], "champion": r["team"] == champion,
                                            "final_four": final_four[(season, r["team"])]}

    def player(p, extra=None):
        return {"id": p["id"], "name": p["name"], "short": p["short"], "season": p["season"], "min": round(p["min"], 1),
                **(extra or {})}

    transitions = []
    for a, b in zip(SEASONS, SEASONS[1:]):
        teams = []
        for team in sorted(set(roster[a]) | set(roster[b])):
            before, after = roster[a].get(team, {}), roster[b].get(team, {})
            stayed = [p for p in after if p in before]
            departed, added = [], []
            for person, p in before.items():
                if person in after:
                    continue
                later = sorted((s, t) for s, ts in teams_by_person[person].items() if s > a for t in ts if t != team)
                departed.append(player(p, {"to": later[0][1], "to_season": later[0][0]} if later else {"to": None}))
            for person, p in after.items():
                if person in before:
                    continue
                earlier = sorted(((s, t) for s, ts in teams_by_person[person].items() if s < b for t in ts), reverse=True)
                elsewhere = [x for x in earlier if x[1] != team]
                here = [x for x in earlier if x[1] == team]
                if (b, person) in rookie and not earlier:
                    how = {"how": "rookie"}
                elif elsewhere and (not here or elsewhere[0][0] > here[0][0]):
                    how = {"how": "transfer", "from": elsewhere[0][1], "from_season": elsewhere[0][0]}
                elif here:
                    how = {"how": "returning", "last_season": here[0][0]}
                else:
                    how = {"how": "new"}
                added.append(player(p, how))
            minutes = sum(p["min"] for p in before.values())
            returning = sum(before[p]["min"] for p in stayed)
            teams.append({
                "team": team,
                "roster_from": len(before), "roster_to": len(after),
                "stayed": sorted((player(after[p], {"min_before": round(before[p]["min"], 1)}) for p in stayed),
                                 key=lambda x: -x["min_before"]),
                "departed": sorted(departed, key=lambda x: -x["min"]),
                "added": sorted(added, key=lambda x: -x["min"]),
                "stayed_pct": round(100 * len(stayed) / len(before), 1) if before else None,
                "added_pct": round(100 * len(added) / len(after), 1) if after else None,
                "returning_min_pct": round(100 * returning / minutes, 1) if minutes else None,
                "record_from": records.get((a, team)), "record_to": records.get((b, team)),
            })
        transitions.append({"from": a, "to": b, **({"gap": "Season 83 was not held"} if b - a > 1 else {}), "teams": teams})

    out = {"league": league["name"], "seasons": SEASONS, "keys": keys, "transitions": transitions}
    print(f"Wrote {write(f'continuity{league['slug']}.json', out)}: {len(transitions)} season pairs")


def main():
    index, games = load("search-index.json"), load("search-games.json")
    for league in LEAGUES:
        build(league, index, games)


if __name__ == "__main__":
    main()
