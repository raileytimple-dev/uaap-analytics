"""Builds data/uaap_rosters/s<N>.json (the blog rosters, one dict per player) and data/uaap_roster_history.json: for every player with games in Seasons 76-89,
the earlier roster seasons (Seasons 72-75, and 76 when the player's games start later) found on the Pinoy Basketball Miscellany roster posts.
A roster row is linked to a player by team-independent surname + first-initial match and checked with the year-in-school column:
'consistent' when the year at the earlier season plus the seasons since equals the year on a later roster, otherwise 'check'.
Writes reports/uaap-roster-history-s72-s89.md. Run after fetch_rosters.py."""
import json, re, unicodedata
from pathlib import Path
ROOT = Path(__file__).parents[1]
def norm(s): return re.sub(r"[^a-z ]", "", unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower())
def yr(v):
    m = re.match(r"(\d)", v or ""); return int(m.group(1)) if m else None
SEASONS = [s for s in range(72, 89) if s != 83 and (ROOT / f"research/rosters/s{s}.json").exists()]
(ROOT / "data/uaap_rosters").mkdir(exist_ok=True)
rosters = {}
for s in SEASONS:
    rows = json.load(open(ROOT / f"research/rosters/s{s}.json", encoding="utf-8"))
    rosters[s] = [dict(team=r[0], no=r[1], name=r[2], pos=r[3], ht=r[4], yr=r[5], school=r[6]) for r in rows]
    json.dump({"season": s, "source": f"https://pinoybasketballmiscellany.blogspot.com/ (UAAP Season {s} men's basketball rosters)", "players": rosters[s]},
              open(ROOT / f"data/uaap_rosters/s{s}.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
idx = json.load(open(ROOT / "site/data/search-index.json", encoding="utf-8"))
f = idx["players"]["fields"]; rows = [dict(zip(f, r)) for r in idx["players"]["rows"]]
rows = [r for r in rows if str(r["season"]).isdigit()]
def toks(name): return norm(name.replace('"', " ")).split()
def cand(pid, rostername):
    body = pid.split("|", 1)[1]; t = toks(rostername)
    if "." not in body: return all(x in t for x in norm(body).split())
    sur = norm(body.split(".", 1)[1]).split(); ini = norm(body.split(".", 1)[0]).strip()
    return bool(sur) and all(x in t for x in sur) and any(x.startswith(ini) for x in t if x not in sur)
people = {}
for r in rows:
    people.setdefault(r["person"], {"name": r["name"], "seasons": {}})["seasons"].setdefault(int(r["season"]), set()).add((r["team"], r["id"]))
def roster_row(season, team, pid):
    hits = [x for x in rosters.get(season, []) if x["team"] == team and cand(pid, x["name"])]
    return hits[0] if len(hits) == 1 else None
history = {}; out_lines = []
for pid_, p in people.items():
    first = min(p["seasons"])
    if first < 76: continue
    later = {}
    for s, tid in p["seasons"].items():
        for team, id_ in tid:
            rr = roster_row(s, team, id_)
            if rr and yr(rr["yr"]): later[s] = rr
    anchor = min(later) if later else None
    found = []
    for s in [x for x in SEASONS if x < first and x <= 76]:
        for rr in rosters[s]:
            if any(cand(i, rr["name"]) for _, i in (p["seasons"][first])) and rr["name"]:
                first_given = norm(p["name"]).split()[0]
                if not any(t == first_given or (len(t) >= 3 and (t.startswith(first_given) or first_given.startswith(t))) for t in toks(rr["name"])):
                    continue
                conf = "check"
                if anchor and yr(rr["yr"]) and yr(later[anchor]["yr"]) == yr(rr["yr"]) + (anchor - s): conf = "consistent"
                found.append(dict(season=s, confidence=conf, **rr))
    if found:
        history[f"{first}|" + sorted(p["seasons"][first])[0][1]] = {"name": p["name"], "first_games_season": first, "earlier_rosters": found}
json.dump(history, open(ROOT / "data/uaap_roster_history.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
n_ok = sum(1 for v in history.values() if any(e["confidence"] == "consistent" for e in v["earlier_rosters"]))
L = ["# Roster history before the first box-score season (Seasons 72-76)", "",
     "Source: Pinoy Basketball Miscellany roster posts (Seasons 72-88), downloaded by `scripts/fetch_rosters.py`, linked by `scripts/build_roster_history.py`.",
     "Players with games from Season 76 on whose name appears on an earlier roster (Seasons 72-76) before their first season with games on the site.",
     "**consistent** = the roster's year-in-school adds up to the later roster's year; **check** = name matches but the years do not (possibly a different player or a sit-out year).", "",
     f"{len(history)} players, {n_ok} with at least one consistent earlier season.", "", "| Player | First season with games | Earlier roster seasons (team, year, school) | Check |", "|---|---|---|---|"]
for k, v in sorted(history.items(), key=lambda kv: (kv[1]["first_games_season"], kv[1]["name"])):
    e = "; ".join(f"S{x['season']} {x['team']} yr {x['yr']} {x['school']}" for x in v["earlier_rosters"])
    L.append(f"| {v['name']} | {v['first_games_season']} | {e} | {'ok' if any(x['confidence']=='consistent' for x in v['earlier_rosters']) else 'check'} |")
(ROOT / "reports/uaap-roster-history-s72-s89.md").write_text("\n".join(L) + "\n", encoding="utf-8")
print(len(history), "players with earlier roster seasons;", n_ok, "consistent")

# ---- site/data/roster-history.json: what the player page's "Roster history" section reads ----
by_id = {}
for s in [x for x in SEASONS if x >= 76]:
    ids = {}
    for r in rows:
        if r["season"] == str(s): ids.setdefault(r["team"], set()).add(r["id"])
    for rr in rosters[s]:
        hits = [i for i in ids.get(rr["team"], []) if cand(i, rr["name"])]
        if len(hits) == 1:
            by_id.setdefault(str(s), {})[hits[0]] = [rr["no"], rr["pos"], rr["ht"], rr["yr"], rr["school"], rr["name"]]
earlier = {k: [[e["season"], e["team"], e["no"], e["pos"], e["ht"], e["yr"], e["school"], e["name"], e["confidence"]] for e in v["earlier_rosters"]] for k, v in history.items()}
json.dump({"note": "Pinoy Basketball Miscellany UAAP men's basketball roster posts; rows are [no, pos, ht, yr, school, name]; earlier rows [season, team, no, pos, ht, yr, school, name, match].",
           "seasons": by_id, "earlier": earlier}, open(ROOT / "site/data/roster-history.json", "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print("site/data/roster-history.json:", sum(len(v) for v in by_id.values()), "player-seasons,", len(earlier), "players with earlier rosters")
