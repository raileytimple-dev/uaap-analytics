"""Check freshman/rookie inclusion, junior promotions and reviewed transfers."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
data = json.loads((ROOT / "site/data/ncaa102m.json").read_text(encoding="utf-8"))
rookies, freshmen = data["rookie_candidates"], data["freshman_candidates"]
assert set(freshmen) <= set(rookies), "Every freshman must also enter the rookie pool"
for pid in ("SBU|A. Torculas", "CSJL|D. Walker", "SBU|D. Marcelo", "LPU|M. Rubico", "SBU|D. Sarigumba"):
    assert rookies[pid]["confirmed"], pid
    assert pid not in freshmen, (pid, "college transfers cannot be freshmen")
for pid in ("MU|J. Diaz", "SBU|K. Efron", "CSJL|J. Cargo", "UPHSD|J. Corpuz", "MU|L. Nitura", "EAC|K. Coronel"):
    assert rookies[pid]["confirmed"] and freshmen[pid]["confirmed"], pid
assert "SBU|J. Lina" not in rookies and "SBU|J. Lina" not in freshmen
assert "JRU|L. Mangubat" not in rookies and "JRU|C. Hubilla" not in rookies
for pid in ("CSB|A. Podador", "LPU|J. Almario", "MU|R. Liwanag", "MU|L. Razon"):
    assert pid in freshmen and pid in rookies, pid
assert "SSCR|C. Bacani" not in rookies
assert "LPU|A. Manuel" not in rookies
assert freshmen["SBU|K. Efron"]["basis"] == "overseas_high_school"
assert rookies["SBU|D. Sarigumba"]["basis"] == "overseas_college_transfer"
promotions = [pid for pid, entry in freshmen.items() if entry.get("basis") == "ncaa_juniors"]
assert promotions
for pid in promotions:
    assert freshmen[pid]["previous_id"] and "game_id=" in freshmen[pid]["source"]
    assert freshmen[pid]["confirmed"] and rookies[pid]["confirmed"]
print(f"Verified {len(freshmen)} freshman candidates, including {len(promotions)} Season 101 junior promotions.")
print("Verified five college-transfer cases, overseas high-school entry, freshman-to-rookie inclusion and returning-player exclusions.")
