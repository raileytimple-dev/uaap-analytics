"""Points by quarter (plus dunks and technical fouls) per player, rebuilt from the cached LiveStats play-by-play.

Reads cache/s<N>/game_<id>.html (the pages scrape_uaap.py downloaded), turns every made shot / free throw into points for
the shooter in its period (P1-P4, P5+ = overtime), matches the name to the box-score row of that team, and checks each
player's points against player_game_stats.csv. A game is written only when every player's total matches; the rest are
listed. Output (Seasons 87-89 by default):
    data/s<N>/quarter_points.json  {game_id: {team: {jersey: [q1, q2, q3, q4, ot]}}}   (same file the sheet import writes)
    data/s<N>/play_events.json     {game_id: {team: {jersey: {"dunks": [made, attempted], "technical": n, "flagrant": n}}}}
Usage: py -3.14 scripts/build_quarter_points_pbp.py [season ...]
"""
import json
import re
import sys
from collections import defaultdict
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).parents[1]
SEASONS = ["87", "88", "89"]
EVENT = re.compile(r'<div id="[\d:]+" class="(pbpa[^"]*)">')


def match_name(full_name, rows):
    """Play-by-play 'Mark Llemit' -> box row 'M. Llemit' of the same team (same rule as scrape_uaap.match_box_name)."""
    words = full_name.replace(".", " ").lower().split()
    if not words:
        return None

    def surname(player):
        name = player.lower()
        return name.split(".", 1)[1].strip() if "." in name else name

    last = words[-1]
    by_surname = [r for r in rows if surname(r["player"]).split()[-1:] == [last]
                  or surname(r["player"]).replace(" ", "") == "".join(words[1:])]
    with_initial = [r for r in by_surname if r["player"][:1].lower() == words[0][:1]]
    for options in (with_initial, by_surname):
        if len(options) == 1:
            return options[0]
    return None


def events(html):
    parts = EVENT.split(html)[1:]
    for cls, body in zip(parts[::2], parts[1::2]):
        classes = cls.split()
        period = next((int(c[5:]) for c in classes if re.fullmatch(r"per_p\d+", c)), None)
        kind = next((c for c in classes if c.startswith("pbpty")), "")
        block = body.split("</div>\n          </div>")[0]
        name = re.search(r"<strong>\s*(.*?)\s*</strong>", block, re.S)
        logo = re.search(r'/images/([^/"]+?)\.png', block)
        text = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", block)).strip()
        yield period, kind, classes, (name.group(1) if name else ""), (logo.group(1).upper() if logo else None), text


def game_rows(season_rows, html):
    """Per (team, jersey): [q1..q4, ot], dunks [made, att], technical, flagrant, and the events that matched no player."""
    box = {t: g.to_dict("records") for t, g in season_rows.groupby("team")}
    quarters = defaultdict(lambda: [0, 0, 0, 0, 0])
    extras = defaultdict(lambda: {"dunks": [0, 0], "technical": 0, "flagrant": 0})
    unmatched = []
    for period, kind, classes, name, team, text in events(html):
        scoring = kind == "pbptyshot" and "MISS" not in text
        ft_made = kind == "pbptyfree_throw" and "MADE" in text
        dunk = kind == "pbptyshot" and "dunk" in classes
        foul = kind == "pbptyfoul" and ("technical" in classes or "flagrant" in classes or "flagrant_two" in classes)
        if not (scoring or ft_made or dunk or foul):
            continue
        # the event's logo is the team code when it matches ("LA SALLE" does not); otherwise find the team by the name,
        # preferring a team that has the same first initial (the loose surname-only match is a fallback)
        if team in box:
            row = match_name(name, box[team])
        else:
            found = [(tm, r) for tm in box if (r := match_name(name, box[tm])) is not None]
            strict = [(tm, r) for tm, r in found if r["player"][:1].lower() == name[:1].lower()]
            found = strict if len(strict) == 1 else found if len(found) == 1 and not strict else []
            team, row = found[0] if found else (None, None)
        if row is None:
            if (scoring or ft_made) and name:
                unmatched.append((text, "no player"))
            continue  # coach / bench technicals
        key = (team, str(int(row["jersey"])))
        if scoring or ft_made:
            points = 1 if ft_made else 3 if "3PT" in text else 2
            quarters[key][min(period, 5) - 1 if period <= 4 else 4] += points
        if dunk:
            extras[key]["dunks"][1] += 1
            extras[key]["dunks"][0] += 1 if scoring else 0
        if foul:
            extras[key]["flagrant" if "technical" not in classes else "technical"] += 1
    return quarters, extras, unmatched


def run(season):
    stats = pd.read_csv(ROOT / f"data/s{season}/player_game_stats.csv")
    stats["jersey"] = stats["jersey"].astype(float)
    out_q, out_x, bad = {}, {}, []
    for game, rows in stats.groupby("game_id"):
        path = ROOT / f"cache/s{season}/game_{game}.html"
        if not path.exists():
            bad.append((game, "no cached page"))
            continue
        quarters, extras, unmatched = game_rows(rows[~rows["dnp"]], path.read_text(encoding="utf-8"))
        problems = [f"unmatched: {t[:60]}" for t, _ in unmatched]
        for r in rows[~rows["dnp"]].itertuples():
            got = sum(quarters.get((r.team, str(int(r.jersey))), [0] * 5))
            if got != r.pts:
                problems.append(f"{r.team} #{int(r.jersey)} {r.player}: play-by-play {got}, box score {r.pts}")
        if problems:
            bad.append((game, "; ".join(problems[:4]) + (f" (+{len(problems) - 4})" if len(problems) > 4 else "")))
            continue
        q, x = defaultdict(dict), defaultdict(dict)
        for (team, jersey), v in quarters.items():
            if sum(v):
                q[team][jersey] = v
        for (team, jersey), v in extras.items():
            if v["dunks"][1] or v["technical"] or v["flagrant"]:
                x[team][jersey] = v
        out_q[str(game)], out_x[str(game)] = q, x
    (ROOT / f"data/s{season}/quarter_points.json").write_text(json.dumps(out_q, separators=(",", ":")), encoding="utf-8")
    (ROOT / f"data/s{season}/play_events.json").write_text(json.dumps(out_x, separators=(",", ":")), encoding="utf-8")
    print(f"Season {season}: {len(out_q)} of {stats['game_id'].nunique()} games verified against the box scores")
    for game, why in bad:
        print(f"  game {game}: {why}")


if __name__ == "__main__":
    for s in (sys.argv[1:] or SEASONS):
        run(s)
