"""Adds year-in-school from the roster posts (research/rosters/s<N>.json) to data/uaap_documented_years.json, for players of that season's profiles that have no year yet.
A year already on the profile (sourced or computed) is never replaced; a different roster year is only reported. Roster 'Yr' 1-5 -> '1st year'..'5th year' ('1f' is a first-year foreigner).
Usage: py -3.14 scripts/apply_roster_years.py 76 77 ... [--write]   (run after build_site_data so site/data/s<N>.json has the profiles)"""
import json, re, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
from apply_roster_positions import match, URL  # noqa: E402  (main() is guarded below)
ROOT = Path(__file__).parents[1]
ORD = {1: "1st", 2: "2nd", 3: "3rd", 4: "4th", 5: "5th"}
write = "--write" in sys.argv
path = ROOT / "data/uaap_documented_years.json"
docs = json.load(open(path, encoding="utf-8"))
for season in [int(a) for a in sys.argv[1:] if a.isdigit()]:
    prof = json.load(open(ROOT / f"site/data/s{season}.json", encoding="utf-8"))["player_profiles"]
    ros = json.load(open(ROOT / f"research/rosters/s{season}.json", encoding="utf-8"))
    byteam = {}
    for pid in prof: byteam.setdefault(pid.split("|")[0], []).append(pid)
    cur = docs.setdefault(str(season), {})
    url = f"https://pinoybasketballmiscellany.blogspot.com/{URL[season]}/uaap-season-{season}-mens-basketball-rosters.html"
    added = same = differ = 0; diffs = []
    for r in ros:
        m = re.match(r"([1-5])", r[5] or "")
        if not m: continue
        ids = match(byteam.get(r[0], []), r[2])
        if len(ids) != 1: continue
        pid = ids[0]; label = f"{ORD[int(m.group(1))]} year"
        have = (prof[pid].get("year") or (cur.get(pid) or {}).get("year"))
        if not have:
            cur[pid] = {"year": label, "year_source": url}; added += 1
        elif have == label: same += 1
        else: differ += 1; diffs.append((pid, have, label))
    print(f"Season {season}: +{added}, same {same}, differ {differ}")
    for d in diffs[:8]: print("   differs:", d)
if write:
    json.dump(docs, open(path, "w", encoding="utf-8"), ensure_ascii=False, indent=2); open(path, "a").write("\n")
