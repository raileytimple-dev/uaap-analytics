"""Add documented no-appearance cards for historical skipped seasons."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
path = ROOT / "data" / "s74" / "season.json"
data = json.loads(path.read_text(encoding="utf-8-sig"))
players = {p.get("id"): p for p in data.get("published_players", [])}
source = "https://hoopnut.blogspot.com/2011/07/uaap-season-74-outlook-ust-growling.html"
entries = [
    ("UST|E. Daquioag", "E. Daquioag", "Ed Daquioag", "G", "Unavailable for UAAP Season 74 after illness/injury concerns were reported before the season.", source),
    ("UST|A. Mariano", "A. Mariano", "Aljon Mariano", "F", "Sat out UAAP Season 74 with a fractured ankle; the injury was reported as a six-month absence.", "https://en.wikipedia.org/wiki/Aljon_Mariano"),
]
for player_id, short, name, position, status, source_url in entries:
    players[player_id] = {
        "id": player_id,
        "team": "UST",
        "short_name": short,
        "name": name,
        "position": position,
        "year": None,
        "status": status,
        "source": source_url,
        "history_ids": {"73": player_id, "74": player_id, "75": player_id, "76": player_id},
        "season_notes": {"74": {"team": "UST", "text": status, "source": source_url}},
        "timeline_excluded_seasons": [74],
    }
data["published_players"] = list(players.values())
path.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")

# Carry the skipped Season 74 link into the next roster-backed card so its
# season-history loader can render the absence row between Seasons 73 and 75.
next_path = ROOT / "data" / "s75" / "season.json"
next_data = json.loads(next_path.read_text(encoding="utf-8-sig"))
for listed in next_data.get("published_players", []):
    if listed.get("id") in {"UST|E. Daquioag", "UST|A. Mariano"}:
        listed.setdefault("history_ids", {})["74"] = listed["id"]
        listed["timeline_excluded_seasons"] = [74]
        listed["season_notes"] = {"74": {
            "team": "UST",
            "text": "Unavailable for UAAP Season 74 after illness/injury concerns were reported before the season." if listed["id"] == "UST|E. Daquioag" else "Sat out UAAP Season 74 with a fractured ankle; the injury was reported as a six-month absence.",
            "source": "https://hoopnut.blogspot.com/2011/07/uaap-season-74-outlook-ust-growling.html" if listed["id"] == "UST|E. Daquioag" else "https://en.wikipedia.org/wiki/Aljon_Mariano",
        }}
next_path.write_text(json.dumps(next_data, ensure_ascii=False, indent=2), encoding="utf-8")
print("Added Season 74 absence cards for Daquioag and Mariano")
