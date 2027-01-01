"""Remove roster entries confirmed not to belong to a historical season."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
season = 73
player_id = "UST|K. Abdul"

roster_path = ROOT / "data" / f"s{season}" / "roster.json"
roster = json.loads(roster_path.read_text(encoding="utf-8-sig"))
for team, players in list(roster.get("teams", {}).items()):
    roster["teams"][team] = [p for p in players if f"{team}|{p.get('short_name')}" != player_id]
roster_path.write_text(json.dumps(roster, ensure_ascii=False, indent=2), encoding="utf-8")

season_path = ROOT / "data" / f"s{season}" / "season.json"
config = json.loads(season_path.read_text(encoding="utf-8-sig"))
config["published_players"] = [p for p in config.get("published_players", []) if p.get("id") != player_id]
config["published_player_stats"] = [p for p in config.get("published_player_stats", []) if p.get("id") != player_id]
season_path.write_text(json.dumps(config, ensure_ascii=False, indent=2), encoding="utf-8")

names_path = ROOT / "data" / "uaap_player_names.json"
names = json.loads(names_path.read_text(encoding="utf-8-sig"))
if str(season) in names:
    names[str(season)].pop(player_id, None)
names_path.write_text(json.dumps(names, ensure_ascii=False, indent=2), encoding="utf-8")
print(f"Removed {player_id} from Season {season}")
