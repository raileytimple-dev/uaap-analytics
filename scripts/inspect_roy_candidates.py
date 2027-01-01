"""Print first-year and first-recorded UAAP men's players for ROY review."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
previous_ids = set()
for season in range(76, 90):
    path = ROOT / f"site/data/s{season}.json"
    if not path.exists():
        continue
    data = json.loads(path.read_text(encoding="utf-8"))
    players = data.get("stages", {}).get("season", {}).get("players", [])
    if season >= 77:
        first = []
        for player in players:
            pid = player["id"]
            profile = data.get("player_profiles", {}).get(pid, {})
            linked = profile.get("history_ids") or {}
            prior = pid in previous_ids or any(int(year) < season for year in linked)
            if profile.get("year") == "1st year" or (season >= 78 and not prior):
                first.append((player.get("sp") or 0, pid, profile.get("year") or "", "new" if not prior else "prior"))
        first.sort(reverse=True)
        print(f"Season {season} ({len(first)} candidates)")
        for sp, pid, year, basis in first[:18]:
            print(f"  {sp:7.3f} {pid:27} {year:9} {basis}")
    previous_ids.update(player["id"] for player in players)
