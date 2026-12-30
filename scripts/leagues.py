"""The four leagues on the site, for the scripts that build one file per league (Team history, GOAT, continuity).

`slug` ends the file name: team-history.json is the UAAP men's file, team-history-ncaa.json the NCAA men's, and so on
(leagueSlug() in site/js/core.js is the same rule). `first_year` + season number = the year the season starts.
"""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SITE_DATA = ROOT / "site" / "data"
INITIALS = re.compile(r"^(?:\w{1,2}\.\s*)+", re.UNICODE)

LEAGUES = [
    {"slug": "", "league": "UAAP", "division": "Men's", "name": "UAAP Men's", "first_year": 1937},
    {"slug": "-uaap-juniors", "league": "UAAP", "division": "Juniors'", "name": "UAAP Juniors", "first_year": 1937},
    {"slug": "-ncaa", "league": "NCAA", "division": "Men's", "name": "NCAA Men's", "first_year": 1924},
    {"slug": "-ncaa-juniors", "league": "NCAA", "division": "Juniors'", "name": "NCAA Juniors", "first_year": 1924},
]


def load(name):
    return json.loads((SITE_DATA / name).read_text(encoding="utf-8"))


def rows_of(block):
    return [dict(zip(block["fields"], row)) for row in block["rows"]]


def season_keys(league, first=0):
    """{season number: season key} of one league, oldest first."""
    entries = [e for e in load("seasons.json")
               if e["league"] == league["league"] and e["division"] == league["division"] and e["number"] >= first]
    return {e["number"]: e["season"] for e in sorted(entries, key=lambda e: e["number"])}


def season_file(key):
    return next(e["file"] for e in load("seasons.json") if e["season"] == key)


def same_person(league, index_rows, keys):
    """{person: person} for UAAP juniors known only by initials: the same TEAM|I. Surname id in back-to-back seasons is
    one player (the rule the search index already uses for the men). Other leagues link through history_ids alone."""
    if league["slug"] != "-uaap-juniors":
        return {}
    number, seen, out = {k: n for n, k in keys.items()}, {}, {}
    for r in sorted((r for r in index_rows if r["season"] in number), key=lambda r: number[r["season"]]):
        before = seen.get(r["id"])
        if before and before["person"] != r["person"] and number[r["season"]] - number[before["season"]] == 1 \
                and INITIALS.match(before["name"]) and INITIALS.match(r["name"]):
            out[r["person"]] = out.get(before["person"], before["person"])
        seen[r["id"]] = r
    return out


def write(name, data):
    path = SITE_DATA / name
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    return f"{path.relative_to(ROOT).as_posix()} ({path.stat().st_size // 1024} KB)"
