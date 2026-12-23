"""
Builds games.csv for seasons that have no LiveStats box scores.
Seasons 76 and 79-82 use the score-only historical importer.

Sources (cached under cache/ext/):
  Wikipedia wikitext   every elimination score (the "Scores" grid), each team's
                       game order (the "Match-up results" table) and the playoff
                       games (basketballbox templates, with dates and game leaders)
  pbaannual1998.neocities.org team pages   the date of each elimination game,
                       where a team page exists (all of S86; FEU, UE and UST in S85)

Output, per season, in data/s<N>/:
  games.csv            same columns as the LiveStats seasons; "date" is blank when unknown
  game_leaders.json    playoff game leaders (points / rebounds / assists) by game_id

Usage:
  python import_history.py            # all supported historical seasons
  python import_history.py --refresh  # download the sources again first
"""

import argparse
import csv
import json
import os
import re
from datetime import date, datetime

from urllib.request import Request, urlopen

CACHE = os.path.join("cache", "ext")
SEASONS = {
    **{n: (n + 1937, f"UAAP_Season_{n}_basketball_tournaments", n + 1937) for n in (76, 79, 80, 81, 82)},
    # season: (calendar year of the elimination round, Wikipedia page, neocities year)
    84: (2022, "UAAP_Season_84_men's_basketball_tournament", 2022),
    85: (2022, "UAAP_Season_85_basketball_tournaments", 2022),
    86: (2023, "UAAP_Season_86_basketball_tournaments", 2023),
}
TEAMS = ("ADMU", "ADU", "DLSU", "FEU", "NU", "UE", "UP", "UST")
TEAM_ALIASES = {
    "adu": "ADU", "adamson": "ADU", "admu": "ADMU", "ateneo": "ADMU", "dlsu": "DLSU",
    "la salle": "DLSU", "feu": "FEU", "nu": "NU", "ue": "UE", "up": "UP", "ust": "UST",
}
FULL_NAMES = {
    "Adamson University Soaring Falcons": "ADU",
    "Ateneo de Manila University Blue Eagles": "ADMU",
    "De La Salle University Green Archers": "DLSU",
    "Far Eastern University Tamaraws": "FEU",
    "National University Bulldogs": "NU",
    "University of the East Red Warriors": "UE",
    "University of the Philippines Fighting Maroons": "UP",
    "University of Santo Tomas Growling Tigers": "UST",
}
MONTHS = {m: i for i, m in enumerate(
    ["January", "February", "March", "April", "May", "June", "July", "August",
     "September", "October", "November", "December"], start=1)}
UA = {"User-Agent": "uaap-stats-site/1.0 (personal stats project)"}


def team_code(text):
    key = re.sub(r"[^a-z ]", "", text.lower()).strip()
    if key not in TEAM_ALIASES:
        raise ValueError(f"unknown team {text!r}")
    return TEAM_ALIASES[key]


def fetch(url, path, refresh):
    if refresh or not os.path.exists(path):
        try:
            with urlopen(Request(url, headers=UA), timeout=30) as r:
                body = r.read().decode("utf-8", "replace")
        except Exception as e:  # neocities has no page for some teams
            print(f"  ! {url}: {e}")
            body = ""
        with open(path, "w", encoding="utf-8") as f:
            f.write(body)
    with open(path, encoding="utf-8") as f:
        return f.read()


def wiki_text(season, refresh):
    page = SEASONS[season][1]
    return fetch(f"https://en.wikipedia.org/w/index.php?title={page}&action=raw",
                 os.path.join(CACHE, f"wiki{season}.txt"), refresh)


def neocities_dates(season, refresh):
    """(team, opponent, team score, opponent score) -> date, from each team's
    game-by-game page. Keyed by score so a stray row on one page can't shift dates."""
    year = SEASONS[season][2]
    out = {}
    for team in TEAMS:
        url = (f"https://pbaannual1998.neocities.org/uaap/seniors/season/{year}/"
               f"{year}uaap{team.lower()}{season}")
        html = fetch(url, os.path.join(CACHE, f"{team.lower()}{season}.html"), refresh)
        if "Elimination Round" not in html:
            continue
        body = html.split("Elimination Round", 1)[1].split("</pre>", 1)[0]
        body = re.split(r"\n(?:Twice|Best|Fourth|Playoff|Step)", body)[0]
        for line in body.splitlines():
            m = re.match(r"(\w+) (\d+)\s+(.+?)\s{2,}(\d+)-(\d+)", line)
            if not m:
                continue
            opp = FULL_NAMES[m.group(3).strip()]
            key = (team, opp, int(m.group(4)), int(m.group(5)))
            out[key] = date(year, MONTHS[m.group(1)], int(m.group(2)))
    return out


# ---------- wikitext helpers ----------

def templates(text, name):
    """Yield the body of every {{name ...}} template, braces balanced."""
    for m in re.finditer(r"\{\{\s*" + re.escape(name), text):
        depth, i = 0, m.start()
        while i < len(text):
            if text.startswith("{{", i):
                depth, i = depth + 1, i + 2
            elif text.startswith("}}", i):
                depth, i = depth - 1, i + 2
                if depth == 0:
                    break
            else:
                i += 1
        yield text[m.start() + 2:i - 2]


def params(body):
    """Split a template body into named parameters (top-level pipes only)."""
    parts, depth, cur = [], 0, ""
    i = 0
    while i < len(body):
        two = body[i:i + 2]
        if two in ("{{", "[["):
            depth += 1; cur += two; i += 2; continue
        if two in ("}}", "]]"):
            depth -= 1; cur += two; i += 2; continue
        if body[i] == "|" and depth == 0:
            parts.append(cur); cur = ""
        else:
            cur += body[i]
        i += 1
    parts.append(cur)
    out = {}
    for p in parts[1:]:
        if "=" in p:
            k, v = p.split("=", 1)
            out[k.strip()] = v.strip()
    return out


def plain(text):
    text = re.sub(r"<ref[^>]*/>|<ref.*?</ref>", "", text, flags=re.S)
    text = re.sub(r"\{\{UAAPteam(?:-rt)?\|([^|}]+)[^}]*\}\}", r"\1", text)
    text = re.sub(r"\{\{[^{}]*\}\}", "", text)
    text = re.sub(r"\[\[(?:[^|\]]*\|)?([^\]]*)\]\]", r"\1", text)
    text = re.sub(r"<[^>]+>", " ", text)
    return re.sub(r"\s+", " ", text.replace("'''", "")).strip()


def men_section(text):
    """The men's tournament part of a page (some pages also cover women/boys)."""
    m = re.search(r"\n== ?Men's tournament ?==", text)
    start = m.start() if m else 0
    end = re.search(r"\n== ?(Women's|Boys'|Girls') tournament", text[start:])
    return text[start:start + end.start()] if end else text[start:]


# ---------- parse ----------

def elimination_games(text):
    grid = params(next(templates(text.replace("#invoke:sports results", "#invoke:Sports results"), "#invoke:Sports results")))
    order = [team_code(grid[f"team{i}"]) for i in range(1, 9)]
    code_of = {grid[f"team{i}"]: team_code(grid[f"team{i}"]) for i in range(1, 9)}
    games = []
    for key, val in grid.items():
        m = re.fullmatch(r"match_(\w+)_(\w+)", key)
        if not m or m.group(1) not in code_of or m.group(2) not in code_of:
            continue
        a, b = code_of[m.group(1)], code_of[m.group(2)]
        score = re.search(r"(\d+)\s*[\u2013\u2014\-]\s*(\d+)", plain(val) or val)
        games.append({"team_a": a, "team_b": b, "score_a": int(score.group(1)),
                      "score_b": int(score.group(2)), "ot": "*" in val,
                      "round": 1 if order.index(a) < order.index(b) else 2})
    return games


def game_orders(text):
    """team -> list of opponents in the order the team played them."""
    table = params(next(templates(text, "#invoke:Sports rbr table")))
    out = {}
    for key, val in table.items():
        m = re.fullmatch(r"opp_(\w+)", key)
        if m:
            out[team_code(m.group(1))] = [team_code(x) for x in val.split("/") if x.strip()]
    return out


def playoff_games(text, year):
    out = []
    for body in templates(text, "basketballbox"):
        p = params(body)
        raw = p.get("date", "")
        sd = re.search(r"Start date\|(\d{4})\|(\d+)\|(\d+)", raw)
        if sd:
            when = date(int(sd.group(1)), int(sd.group(2)), int(sd.group(3)))
        else:
            m = re.search(r"([A-Z][a-z]+) (\d+)", plain(raw))
            when = date(year, MONTHS[m.group(1)], int(m.group(2)))  # playoffs end within the year
        place = plain(p.get("place", "")).split(",")[0]
        leaders = {}
        for side, key in (("a", "1"), ("b", "2")):
            leaders[side] = {
                "pts": plain(p.get(f"points{key}", "")), "reb": plain(p.get(f"rebounds{key}", "")),
                "ast": plain(p.get(f"assist{key}", "") or p.get(f"assists{key}", "")),
            }
        out.append({
            "when": when, "venue": place,
            "team_a": team_code(plain(p["teamA"])), "score_a": int(re.sub(r"\D", "", p["scoreA"])),
            "team_b": team_code(plain(p["teamB"])), "score_b": int(re.sub(r"\D", "", p["scoreB"])),
            "ot": bool(plain(p.get("OT", ""))), "leaders": leaders,
        })
    return out


def order_games(games, orders, dates):
    """Put the 56 elimination games in a single order that respects every team's
    own sequence, using the known dates to break ties."""
    for g in games:
        g["date"] = None
    # match each game to its slot in both teams' sequences
    slot = {}
    for team, opps in orders.items():
        seen = {}
        for i, opp in enumerate(opps):
            seen[opp] = seen.get(opp, 0) + 1
            slot[(team, opp, seen[opp])] = i
    for g in games:
        a, b, rnd = g["team_a"], g["team_b"], g["round"]
        g["slot_a"], g["slot_b"] = slot[(a, b, rnd)], slot[(b, a, rnd)]
        sa, sb = g["score_a"], g["score_b"]
        found = {d for d in (dates.get((a, b, sa, sb)), dates.get((b, a, sb, sa))) if d}
        if len(found) > 1:
            print(f"  ! {a}-{b} {sa}-{sb}: team pages disagree on the date {sorted(found)}")
        g["date"] = min(found) if len(found) == 1 else None

    remaining, ordered = list(games), []
    next_slot = {t: 0 for t in orders}
    while remaining:
        ready = [g for g in remaining
                 if next_slot[g["team_a"]] == g["slot_a"] and next_slot[g["team_b"]] == g["slot_b"]]
        if not ready:
            raise RuntimeError("game orders are inconsistent")
        ready.sort(key=lambda g: (g["date"] or date.max, g["slot_a"] + g["slot_b"]))
        g = ready[0]
        ordered.append(g)
        remaining.remove(g)
        next_slot[g["team_a"]] += 1
        next_slot[g["team_b"]] += 1
    return ordered


def import_season(season, refresh):
    if season < 84:
        from import_older_seasons import build
        if refresh:
            wiki_text(season, True)
        build(season)
        return
    out_dir = os.path.join("data", f"s{season}")
    if os.path.isfile(os.path.join(out_dir, "player_game_stats.csv")):
        print(f"Season {season}: keeping the schedule matched to the archived box scores")
        return
    year = SEASONS[season][0]
    text = men_section(wiki_text(season, refresh))
    games = elimination_games(text)
    orders = game_orders(text)
    assert len(games) == 56, f"S{season}: {len(games)} elimination games"
    ordered = order_games(games, orders, neocities_dates(season, refresh))
    playoffs = playoff_games(text, year)

    config_path = os.path.join(out_dir, "season.json")
    if os.path.exists(config_path):
        with open(config_path, encoding="utf-8") as f:
            config = json.load(f)
        schedule = config.get("elimination_schedule", [])
        if schedule:
            dates = {
                (day["round"], tuple(sorted(pair.split("-")))):
                    datetime.strptime(day["date"], "%m/%d/%y").date()
                for day in schedule for pair in day["matchups"]
            }
            for game in ordered:
                pair = tuple(sorted((game["team_a"], game["team_b"])))
                game["date"] = dates.pop((game["round"], pair))
                game["venue"] = config.get("elimination_venue", "")
            if dates:
                raise ValueError(f"Season {season}: extra matchups in the published schedule")
    os.makedirs(out_dir, exist_ok=True)
    rows, leaders = [], {}
    for gid, g in enumerate(ordered + playoffs, start=1):
        when = g.get("when") or g.get("date")
        rows.append({
            "game_id": gid, "date": when.strftime("%m/%d/%y") if when else "",
            "venue": g.get("venue", ""), "team_a": g["team_a"], "score_a": g["score_a"],
            "team_b": g["team_b"], "score_b": g["score_b"], "ot": int(g["ot"]),
        })
        if g.get("leaders"):
            leaders[gid] = g["leaders"]
    with open(os.path.join(out_dir, "games.csv"), "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0]))
        w.writeheader()
        w.writerows(rows)
    with open(os.path.join(out_dir, "game_leaders.json"), "w", encoding="utf-8") as f:
        json.dump(leaders, f, ensure_ascii=False, indent=1)
    dated = sum(1 for r in rows[:56] if r["date"])
    print(f"Season {season}: {len(ordered)} elimination games ({dated} with dates), "
          f"{len(playoffs)} playoff games")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--season", type=int, choices=sorted(SEASONS))
    ap.add_argument("--refresh", action="store_true", help="download the sources again")
    args = ap.parse_args()
    os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))  # project root
    os.makedirs(CACHE, exist_ok=True)
    for season in ([args.season] if args.season else sorted(SEASONS)):
        import_season(season, args.refresh)


if __name__ == "__main__":
    main()
