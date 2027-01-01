"""Fills data/uaap_positions.json from the Pinoy Basketball Miscellany roster posts (research/rosters/s<N>.json, from fetch_rosters.py).
A position is added only when the player has none yet for that season; a different position already stored is reported, never overwritten.
Players are matched to the season's ids in site/data/search-index.json by team, surname and first initial (a roster row that matches two ids is skipped).
Usage: py -3.14 scripts/apply_roster_positions.py 76 77 78 ... [--write]"""
import json, re, sys, unicodedata
from pathlib import Path
ROOT = Path(__file__).parents[1]
URL = {76: "2025/07", 77: "2025/08", 78: "2025/09", 79: "2025/09", 80: "2025/09", 81: "2026/01", 82: "2026/01", 84: "2026/01", 85: "2026/02", 86: "2026/02", 87: "2026/02", 88: "2025/09"}
SWAP = {"C/F": "F/C", "F/G": "G/F"}
def norm(s):
    return re.sub(r"[^a-z ]", "", unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower())
def match(rows_by_team, name):
    n = norm(name.replace('"', " ")); toks = n.split(); out = []
    for pid in rows_by_team:
        body = pid.split("|", 1)[1]
        if "." not in body:
            if all(t in toks for t in norm(body).split()): out.append(pid)
            continue
        sur = norm(body.split(".", 1)[1]).split(); ini = norm(body.split(".", 1)[0]).strip()
        if sur and all(t in toks for t in sur) and any(t.startswith(ini) for t in toks if t not in sur):
            out.append(pid)
    return out
def main():
    write = "--write" in sys.argv
    idx = json.load(open(ROOT / "site/data/search-index.json", encoding="utf-8"))
    f = idx["players"]["fields"]; rows = [dict(zip(f, r)) for r in idx["players"]["rows"]]
    path = ROOT / "data/uaap_positions.json"
    data = json.load(open(path, encoding="utf-8"))
    for season in [int(a) for a in sys.argv[1:] if a.isdigit()]:
        ros = json.load(open(ROOT / f"research/rosters/s{season}.json", encoding="utf-8"))
        ids = {}
        for r in rows:
            if r["season"] == str(season): ids.setdefault(r["team"], set()).add(r["id"])
        cur = data["seasons"].setdefault(str(season), {})
        added = same = differ = skipped = nomatch = 0; diffs = []
        for r in ros:
            pos = SWAP.get(r[3], r[3])
            if pos in ("", "-"): skipped += 1; continue
            m = match(ids.get(r[0], []), r[2])
            if len(m) != 1: nomatch += 1; continue
            pid = m[0]
            if pid not in cur:
                cur[pid] = pos; added += 1
            elif cur[pid] == pos: same += 1
            else: differ += 1; diffs.append((pid, cur[pid], pos))
        print(f"Season {season}: +{added}, same {same}, differ {differ}, no position on roster {skipped}, roster rows not matched to a player with games {nomatch}")
        for d in diffs[:6]: print("   differs:", d)
    if write:
        data["seasons"] = dict(sorted(data["seasons"].items(), key=lambda kv: int(kv[0])))
        for season in [int(a) for a in sys.argv[1:] if a.isdigit()]:
            u = f"https://pinoybasketballmiscellany.blogspot.com/{URL[season]}/uaap-season-{season}-mens-basketball-rosters.html"
            if u not in data["sources"]: data["sources"].append(u)
        json.dump(data, open(path, "w", encoding="utf-8"), ensure_ascii=False, indent=2); open(path, "a").write("\n")
if __name__ == "__main__":
    main()
