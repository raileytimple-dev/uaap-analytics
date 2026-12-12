import json
import re
import unicodedata
from collections import Counter
from pathlib import Path


ROOT = Path(__file__).parent
REPO = ROOT.parent.parent
WIKI = "https://en.wikipedia.org/wiki/"
UST_YEARS = dict(zip(range(84, 90), (2021, 2022, 2023, 2024, 2025, 2026)))
LEAGUE_PAGES = {
    84: WIKI + "UAAP_Season_84_men%27s_basketball_tournament",
    **{s: WIKI + f"UAAP_Season_{s}_basketball_tournaments#Squads" for s in range(85, 90)},
}


def load(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def names(text):
    clean = re.sub(r'["“][^"”]+["”]', " ", text)
    return tuple(re.findall(r"[a-z0-9]+", unicodedata.normalize("NFKD", clean).encode("ascii", "ignore").decode().lower()))


def matches(first, second):
    a, b = names(first), names(second)
    if not a or not b:
        return False
    if a == b:
        return True
    return a[-1] == b[-1] and any(t in a[:-1] for t in b[:-1] if len(t) > 1)


def unique(values):
    return list(dict.fromkeys(v for v in values if v))


def key(row):
    return row["season"], row["team"], row["fields"]["name"]["value"]


def wiki_page(season, team):
    if team == "UST":
        return WIKI + f"{UST_YEARS[season]}_UST_Growling_Tigers_basketball_team#Roster_changes"
    return LEAGUE_PAGES[season]


def finding(label, certainty, sources, note):
    return {"value": label, "status": certainty, "sources": unique(sources), "note": note}


audit = load(ROOT / "audit.json")
judgments = load(ROOT / "reserve-findings.json")
observations = load(ROOT / "roster-observations.json")
rows = audit["rows"]
original = {key(r) for r in rows if r["games"] == 0}
reviews = []
by_project = {(r["season"], id_): r for r in rows for id_ in r["project_keys"]}

for season, duplicate, actual, source in judgments["aliases"]:
    alternate = by_project[(season, duplicate)]
    fielded = by_project[(season, actual)]
    assert alternate is not fielded and alternate["games"] == 0 and fielded["games"] > 0
    _, team, alternate_name = key(alternate)
    _, _, fielded_name = key(fielded)
    reviews.append([season, team, alternate_name, fielded["id"], "Alias of a fielded player",
                    "Corroborated", [source, f"site/data/s{season}.json"], wiki_page(season, team),
                    f"Merged with the recorded {fielded_name} row and kept its player ID."])
    fielded["matched_names"] = unique(fielded["matched_names"] + [alternate_name])
    fielded["project_keys"] = unique(fielded["project_keys"] + alternate["project_keys"])
    fielded["sources"] = unique(fielded["sources"] + [source])
    if actual == "UST|J. Fontanlla":
        f = fielded["fields"]["name"]
        f["value"], f["status"] = "Joshua Fontanilla", "Confirmed"
        f["sources"] = unique([source] + f["sources"])
    rows.remove(alternate)


for row in rows:
    row["fields"]["roster_review"] = finding("", "Unverified", [], "")

for season in (84, 85):
    roster = load(REPO / f"data/s{season}/roster.json")
    for team, players in roster["teams"].items():
        for player in players:
            if player.get("status") != "Reserve":
                continue
            row = by_project.get((season, f"{team}|{player['short_name']}"))
            if not row:
                options = [r for r in rows if r["season"] == season and r["team"] == team
                           and matches(player["name"], key(r)[2])]
                row = options[0] if len(options) == 1 else None
            if not row or row not in rows:
                continue
            sources = [f"data/s{season}/roster.json"]
            if season == 84 and team == "FEU":
                sources.insert(0, "https://tiebreakertimes.com.ph/tbt/feu-puts-fsas-tchuente-faty-as-reserves/234769")
            if season == 84 and team == "DLSU":
                sources.insert(0, "https://tiebreakertimes.com.ph/tbt/la-salle-to-have-cortez-estacio-as-reserves/234906")
            name = player["name"]
            reported = [o["source"] for o in observations if o["season"] == season and o["team"] == team and
                        o["roster"] == "Published reserve" and matches(o["name"], name)]
            sources.extend(reported)
            what = "Opening COVID reserve" if season == 84 else "Opening reserve"
            note = "The project transcribes this reserve designation from the season’s published lineup graphics."
            if row["games"]:
                note += f" A later box score records {row['games']} game appearance(s)."
            row["fields"]["roster_review"] = finding(what, "Confirmed", sources, note)

for row in rows:
    season, team, name = key(row)
    if row["games"] != 0 or row["fields"]["roster_review"]["value"]:
        continue
    reported = [o["source"] for o in observations if o["season"] == season and o["team"] == team and
                o["roster"] == "Published reserve" and
                any(matches(o["name"], n) for n in [name, *row["matched_names"]])]
    if reported:
        row["fields"]["roster_review"] = finding(
            "Reported reserve", "Unverified", reported,
            "A contemporaneous roster publication marks this player as a reserve. An independent designation is still needed.",
        )
    if row["presence"].startswith("Documented"):
        miss = row["fields"]["missed"]
        own = next((s for s in miss["value"].split("; ") if s.startswith(f"S{season}: ")), "")
        if own:
            note = own.split(": ", 1)[1]
            label = "Transfer residency" if "residency" in note.lower() else "Documented inactive"
            row["fields"]["roster_review"] = finding(label, "Inferred", miss["sources"], note)

additional = []
for season, team, people, label, certainty, sources, note in judgments["findings"]:
    for person in people:
        options = [r for r in rows if key(r) == (season, team, person)]
        if not options:
            additional.append((season, team, person, finding(label, certainty, sources, note)))
            continue
        assert len(options) == 1, (season, team, person)
        row = options[0]
        old = row["fields"]["roster_review"]
        row["fields"]["roster_review"] = finding(label, certainty, sources + old["sources"], note)

for row in rows:
    season, team, name = key(row)
    f = row["fields"]["roster_review"]
    if f["value"]:
        row["sources"] = unique(row["sources"] + f["sources"])
    if (season, team, name) in original or f["value"]:
        if not f["value"]:
            f = finding("Reserve status unverified", "Unverified", row["sources"][1:3],
                        "A squad or training-pool mention is on file. The available sources give no explicit reserve designation.")
            row["fields"]["roster_review"] = f
        reviews.append([season, team, name, row["id"], f["value"], f["status"], f["sources"],
                        wiki_page(season, team), f["note"]])

for season, team, person, f in additional:
    earlier = [r for r in rows if r["team"] == team and r["season"] < season and matches(key(r)[2], person)]
    reference = max(earlier, key=lambda x: x["season"])["id"] if earlier else ""
    reviews.append([season, team, person, reference, f["value"], f["status"], f["sources"],
                    wiki_page(season, team), f["note"]])

assert {tuple(item[:3]) for item in reviews} >= original
assert sum(bool(r["games"]) for r in rows) == 771
assert len(rows) == len({(r["id"], r["season"]) for r in rows})
audit["fields"]["roster_review"] = "Reserve or lineup verification"
audit["reserve_review"] = sorted(reviews, key=lambda e: tuple(e[:3]))
(ROOT / "reserve-audit.json").write_text(json.dumps(audit, ensure_ascii=False, indent=2), encoding="utf-8")
print("Player-season rows:", len(rows), "reviewed entries:", len(reviews))
print(Counter((e[4], e[5]) for e in reviews))
