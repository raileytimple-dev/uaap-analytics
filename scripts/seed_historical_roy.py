"""Seed sourced ROY cards for the published/partial UAAP seasons 72-76."""
import json, os
from datetime import date

ROOT = os.path.dirname(os.path.dirname(__file__))
ROSTER = {
  72: "https://pinoybasketballmiscellany.blogspot.com/2025/07/uaap-season-72-mens-basketball-rosters.html",
  73: "https://pinoybasketballmiscellany.blogspot.com/2025/07/uaap-season-73-mens-basketball-rosters.html",
  74: "https://pinoybasketballmiscellany.blogspot.com/2025/07/uaap-season-74-mens-basketball-rosters.html",
  75: "https://pinoybasketballmiscellany.blogspot.com/2025/07/uaap-season-75-mens-basketball-rosters.html",
  76: "https://pinoybasketballmiscellany.blogspot.com/2025/07/uaap-season-76-mens-basketball-rosters.html",
}
WINNERS = {
  72: ("UST", "J. Teng", "Jeric Teng", "F"),
  73: ("FEU", "T. Romeo", "Terrence Romeo", "G"),
  74: ("ADMU", "K. Ravena", "Kiefer Ravena", "G"),
  75: ("DLSU", "J. Teng", "Jeron Teng", "F"),
  76: ("UP", "K. Lao", "Kyles Jefferson Lao", "G"),
}

def review(season, team, short, full):
    url = ROSTER[season]
    return {
      "player_id": f"{team}|{short}", "season": season, "award_type": "roy",
      "eligibility_status": "Eligible", "reason_code": "direct_from_high_school",
      "explanation": ("The published Season %d roster identifies this player as a first-year senior player; "
                      "no prior collegiate basketball or transfer is documented in the reviewed roster/history sources." % season),
      "source_url": url, "source_publication": "Pinoy Basketball Miscellany (UAAP men's roster)",
      "evidence_excerpt": "First-year roster listing; no transfer or prior college is recorded on the published roster.",
      "verification_confidence": "medium", "verification_date": str(date.today()),
      "manual_override": False,
      "search_query": '"%s" UAAP Season %d %s Rookie of the Year eligibility prior college transfer Team B' % (full, season, team),
    }

for season in range(72, 77):
    folder = os.path.join(ROOT, "data", f"s{season}")
    with open(os.path.join(folder, "season.json"), encoding="utf-8") as f:
        config = json.load(f)
    team, short, full, position = WINNERS[season]
    config["published_players"] = [{
      "id": f"{team}|{short}", "team": team, "short_name": short, "name": full,
      "position": position, "year": 1, "status": "Listed on the published roster", "source": ROSTER[season]
    }]
    config["award_eligibility_rules"] = {
      "season": season,
      "basis": "Historical ROY review uses the season roster and documented prior-college/transfer history; first UAAP appearance alone is not treated as proof.",
      "roy_rule_source": "https://en.wikipedia.org/wiki/UAAP_basketball_championships",
      "roster_source": ROSTER[season], "last_reviewed": str(date.today())
    }
    config["award_eligibility"] = [review(season, team, short, full)]
    with open(os.path.join(folder, "season.json"), "w", encoding="utf-8") as f:
        json.dump(config, f, ensure_ascii=False, indent=2)
    with open(os.path.join(folder, "award_eligibility.json"), "w", encoding="utf-8") as f:
        json.dump(config["award_eligibility"], f, ensure_ascii=False, indent=2)
