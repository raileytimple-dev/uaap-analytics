"""Compares each season's ROY review records with the Pinoy Basketball Miscellany roster (research/rosters/s<N>.json, from fetch_rosters.py).
Only records that are still Unverified are changed: roster year 2+ -> removed (second season or later), year 1 from a high school -> Eligible,
year 1 with a college transfer -> Ineligible, anything unclear stays Unverified. Decided records are never touched, only reported if the roster disagrees.
Usage: py -3.14 scripts/roster_roy_review.py 80 81 [--write]"""
import json, re, sys, unicodedata
from pathlib import Path
ROOT = Path(__file__).parents[1]
URL = {88: "2025/09", 77: "2025/08", 78: "2025/09", 79: "2025/09", 80: "2025/09", 81: "2026/01", 82: "2026/01", 84: "2026/01", 85: "2026/02", 86: "2026/02", 87: "2026/02"}
COUNTRY = re.compile(r"^(Nigeria|Cameroon|Senegal|Mali|Italy|Congo|Australia|Autralia|New Zealand|Norway|Ghana|Sierra Leone|Benin|Guam|Greece|Germany|Japan|Korea|USA|US)\b", re.I)
COLLEGE = re.compile(r"college|univ|\bu\.|\bu\b|tip\b|\buv\b|ust|\bue\b|feu|dlsu|de la salle|la salle|ateneo|\bup\b|\bnu\b|adamson|jru|ceu|\bsti\b|lyceum|fatima|emilio|perpetual|letran|san beda|benilde|state|\bcc\b|\(us\)|mapua|arellano|san sebastian|jose rizal|southwestern|highline|portland|miami|michigan|young harris|illinois|creighton|cal |wake forest|cebu|diliman|san carlos|maine|cypress|pomona|hancock|phoenix|deanza|valley city|trace|cit\b|rtu|lpu|ub\b|mindanao|davao", re.I)
def norm(s):
    return re.sub(r"[^a-z ]", "", unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower())
def find(rows, team, pid):
    sur = norm(pid.split("|", 1)[1].split(".", 1)[1]).strip()
    ini = norm(pid.split("|", 1)[1].split(".", 1)[0]).strip()
    out = []
    for r in rows:
        if r[0] != team: continue
        n = norm(r[2].replace('"', " "))
        toks = n.split()
        if sur and all(t in toks or t in n for t in sur.split()) and any(t.startswith(ini[:1]) for t in toks if t not in sur.split()):
            if not ini or any(t.startswith(ini) for t in toks):
                out.append(r)
    return out
def decide(row, season):
    no, name, pos, ht, yr, school = row[1:7]
    y = re.match(r"(\d)(f?)", yr or "")
    url = f"https://pinoybasketballmiscellany.blogspot.com/{URL[season]}/uaap-season-{season}-mens-basketball-rosters.html"
    tr = re.search(r"tr(?:an|as)?s? from ([^/]+(?:/ ?trans from [^/]+)*)", school, re.I)
    if not y: return "Unverified", f"the roster lists no year (school: {school or 'none'})", url, ""
    n = int(y.group(1))
    if n >= 2: return "Removed", f"the roster lists year {n}", url, ""
    if tr and COLLEGE.search(tr.group(0)):
        return "Ineligible", f"The Season {season} roster lists year 1 with '{school}'.", url, f"Transferred in from {tr.group(1).strip()} (per the Season {season} roster)."
    if tr: return "Unverified", f"the roster shows year 1 and '{school}' without saying whether the earlier school was college or high school", url, ""
    if not school or school == "-" or COUNTRY.match(school) or y.group(2): return "Unverified", f"the roster shows year {yr} with school '{school or 'none'}', no high school named", url, ""
    if COLLEGE.search(school) and not re.search(r"\bHS\b|high school|\(HS\)|academy|xavier|greenhills|zobel|hope christian|\bSHS\b", school, re.I):
        return "Unverified", f"the roster shows year 1 and school '{school}', which is not clearly a high school", url, ""
    return "Eligible", f"The Season {season} roster lists year 1 from {school}, with no college or transfer noted.", url, ""
def main():
    write = "--write" in sys.argv
    for season in [int(a) for a in sys.argv[1:] if a.isdigit()]:
        rows = json.load(open(ROOT / f"research/rosters/s{season}.json", encoding="utf-8"))
        cfg = json.load(open(ROOT / f"data/s{season}/season.json", encoding="utf-8"))
        rpath = ROOT / f"data/roy_research/s{season}.json"
        res = json.load(open(rpath, encoding="utf-8")) if rpath.exists() else {"season": season, "reviewed": "2027-01-02", "records": [], "removed": {}}
        done = set(res["removed"])
        tally = {}; notfound = []; amb = []; conflicts = []
        for rec in cfg["award_eligibility"]:
            pid = rec["player_id"]; team = pid.split("|")[0]
            m = find(rows, team, pid)
            if len(m) != 1:
                (amb if m else notfound).append((pid, [x[2] for x in m])); continue
            st, text, url, tr = decide(m[0], season)
            if rec["eligibility_status"] != "Unverified" or pid in done:
                if (st == "Removed" and rec["eligibility_status"] == "Eligible") or (st == "Ineligible" and rec["eligibility_status"] == "Eligible"):
                    conflicts.append((pid, rec["eligibility_status"], m[0][2], m[0][5], m[0][6]))
                continue
            tally[st] = tally.get(st, 0) + 1
            if not write: continue
            res["records"] = [x for x in res["records"] if x["player_id"] != pid]
            if st == "Removed":
                res["removed"][pid] = f"Roster year {m[0][5]} ({m[0][2]}): second season or later."
            else:
                ex = text if st != "Unverified" else "Unverified: " + text + "."
                r = {"player_id": pid, "eligibility_status": st, "reason_code": {"Eligible": "direct_from_high_school", "Ineligible": "collegiate_transferee", "Unverified": "awaiting_evidence"}[st],
                     "explanation": ex, "source_url": url, "source_publication": f"Pinoy Basketball Miscellany (Season {season} rosters)", "evidence_excerpt": ex,
                     "transfer": tr, "participation_note": "", "verification_confidence": "medium"}
                res["records"].append(r)
        print(f"Season {season}: {tally}; unmatched {len(notfound)}, ambiguous {len(amb)}")
        for x in notfound: print("  no roster match:", x[0])
        for x in amb: print("  ambiguous:", x)
        for x in conflicts: print("  CONFLICT (decided record vs roster):", x)
        if write:
            res["reviewed"] = "2027-01-02"
            json.dump(res, open(rpath, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
main()
