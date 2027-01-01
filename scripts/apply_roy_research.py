"""Applies researched ROY eligibility findings (data/roy_research/s<N>.json) to data/s<N>/season.json.
Usage: py -3.14 scripts/apply_roy_research.py 89 [more seasons]
A finding replaces the record of the same player_id. Statuses: Eligible, Ineligible, or Unverified when the evidence is not clear (the missing evidence is stated). Optional `transfer` and `participation_note` are shown beside the explanation."""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).parents[1]
for season in (int(a) for a in sys.argv[1:]):
    research = json.loads((ROOT / f"data/roy_research/s{season}.json").read_text(encoding="utf-8"))
    path = ROOT / f"data/s{season}/season.json"
    config = json.loads(path.read_text(encoding="utf-8"))
    records = {r["player_id"]: r for r in config["award_eligibility"]}
    for finding in research["records"]:
        record = records.get(finding["player_id"])
        if record is None:
            raise SystemExit(f"Season {season}: no review record for {finding['player_id']}")
        if finding["player_id"] in research.get("removed", {}):
            raise SystemExit(f"{finding['player_id']} is both researched and removed")
        if finding["eligibility_status"] not in ("Eligible", "Ineligible", "Unverified"):
            raise SystemExit(f"{finding['player_id']}: unknown status")
        record.update({k: v for k, v in finding.items() if k != "player_id"})
        record["verification_date"] = research["reviewed"]
        record["manual_override"] = False
        for key in ("transfer", "participation_note"):
            if not record.get(key):
                record.pop(key, None)
    # Players in their second (or later) season in the program are not ROY candidates at all.
    for pid, reason in research.get("removed", {}).items():
        records.pop(pid, None)
    config["award_eligibility"] = list(records.values())
    config.setdefault("award_eligibility_rules", {})["last_reviewed"] = research["reviewed"]
    path.write_text(json.dumps(config, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    counts = {s: sum(r["eligibility_status"] == s for r in records.values()) for s in ("Eligible", "Ineligible", "Unverified")}
    print(f"Season {season}: {len(records)} reviews {counts}")
