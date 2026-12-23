"""Inspect cached NCAA penalty-foul events without downloading or altering CSVs."""
import csv
import json
import re
import sys
from html import unescape
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

def parse_penalty_fouls(fragments, box, gid):
    counts = defaultdict(int)
    for fragment in fragments:
        logo = re.search(r'<img[^>]+/images/([^/"\s]+)\.png', fragment)
        team = logo.group(1).upper() if logo else None
        team = {'UPHD': 'UPHSD', 'SSC-R': 'SSCR'}.get(team, team)
        strong = re.search(r'<strong[^>]*>(.*?)</strong>', fragment, re.S)
        name = unescape(re.sub(r'<[^>]*>', '', strong.group(1))).strip() if strong else ''
        words = name.replace('.', ' ').casefold().split()
        if words:
            alias_id = f"{team}|{words[0][0].upper()}. {words[-1].title()}"
            canonical = aliases.get(current_season, {}).get(alias_id)
            if canonical:
                words[-1] = canonical.casefold().split()[-1]
        rows = [r for r in box.get(team, []) if words and r['player'].casefold().endswith(words[-1])]
        exact = [r for r in rows if r['player'].casefold() == name.casefold()]
        initial = [r for r in rows if r['player'][:1].casefold() == words[0][:1]] if words else []
        match = exact if len(exact) == 1 else initial if len(initial) == 1 else rows
        if len(match) == 1:
            counts[(team, match[0]['player'])] += 1
        else:
            print(f'Unmatched event: game {gid}, {team}, {name!r}')
    return counts

seasons = [arg for arg in sys.argv[1:] if not arg.startswith('--')] or [p.name for p in sorted((ROOT / "data").glob("ncaa*")) if p.is_dir()]
compact = '--compact' in sys.argv
disambiguations = json.loads((ROOT / 'data/ncaa_player_disambiguations.json').read_text(encoding='utf-8'))
aliases = json.loads((ROOT / 'data/ncaa_player_aliases.json').read_text(encoding='utf-8'))
for season in seasons:
    current_season = season
    rows = list(csv.DictReader((ROOT / "data" / season / "player_game_stats.csv").open(encoding="utf-8")))
    for row in rows:
        row['player'] = disambiguations.get(season, {}).get(f"{row['team']}|{row['player']}|{row['jersey']}", row['player'])
        row['player'] = aliases.get(season, {}).get(f"{row['team']}|{row['player']}", row['player'])
    games = defaultdict(lambda: defaultdict(list))
    for row in rows:
        games[int(row["game_id"])][row["team"]].append(row)
    found = []
    missing = []
    missing_pbp = []
    for gid, box in games.items():
        path = ROOT / "cache" / season / f"game_{gid}.html"
        if not path.exists():
            missing.append(gid)
            continue
        html = path.read_text(encoding="utf-8")
        starts = list(re.finditer(r'<div[^>]+class="[^"]*\bpbpa\b[^\"]*"', html))
        if not starts:
            missing_pbp.append(gid)
        fragments = []
        for i, match in enumerate(starts):
            if re.search(r'\b(?:technical|flagrant|unsportsmanlike)\b', match.group()):
                end = starts[i + 1].start() if i + 1 < len(starts) else match.start() + 4000
                fragments.append(html[match.start():end])
        counts = parse_penalty_fouls(fragments, box, gid)
        for (team, player), count in counts.items():
            found.append({"id": f"{team}|{player}", "game_id": gid, "count": count,
                          **({} if compact else {"source": f"https://ncaa.livestats.ph/tournaments/ncaa-season-{season[4:7]}-{'men-s' if season.endswith('m') else 'juniors'}?game_id={gid}"})})
    print(json.dumps({"season": season, "missing_cache": missing, "missing_play_by_play": missing_pbp, "penalties": found}, ensure_ascii=True))
