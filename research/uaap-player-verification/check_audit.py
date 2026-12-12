import json
from collections import Counter
from pathlib import Path

from openpyxl import load_workbook


root = Path(__file__).parent
project = root.parent.parent
path = project / "outputs/uaap-player-verification/UAAP-player-verification-84-89.xlsx"
book = load_workbook(path, data_only=True)
sheet = book["Player Seasons"]
data = list(sheet.values)
fields = list(book["Field Evidence"].values)
records = [dict(zip(data[3], r, strict=True)) for r in data[4:]]
evidence = [dict(zip(fields[3], r, strict=True)) for r in fields[4:]]
sources = {r[0]: r[3] for r in list(book["Sources"].values)[4:]}
assert len(records) == len({(r["Player ID"], r["Season"]) for r in records}) == 940
assert len(evidence) == 19 * len(records)
assert len({(r["Player ID"], r["Season"], r["Field"]) for r in evidence}) == len(evidence)
assert all(set((r["Source IDs"] or "").split(", ")) <= set(sources) | {""} for r in evidence)
assert all(c.data_type != "e" for tab in book for row in tab.iter_rows() for c in row)
assert set(r["Status"] for r in evidence) == {"Confirmed", "Corroborated", "Inferred", "Conflicting", "Unverified"}
assert sheet.freeze_panes == "C5" and book["Field Evidence"].freeze_panes == "C5"
assert sheet.tables["PlayerSeasonRecords"].autoFilter.ref
assert book["Field Evidence"].tables["EvidenceChecks"].autoFilter.ref
assert all(row[4] == "Open source" for row in list(book["Sources"].values)[4:] if row[2] == "Public source")

expected = {
    84: (2022, 3, 26), 85: (2022, 10, 1), 86: (2023, 9, 30),
    87: (2024, 9, 7), 88: (2025, 9, 19), 89: (2026, 9, 12),
}
age_ids = []
for r in records:
    opening, dob, age = r["Opening date"], r["Verified birth date"], r["Opening age"]
    assert (opening.year, opening.month, opening.day) == expected[r["Season"]]
    if dob is None:
        assert age is None
    else:
        assert age == opening.year - dob.year - ((opening.month, opening.day) < (dob.month, dob.day)), r
        age_ids.append(r["Player ID"])
assert len(age_ids) == 103

appearances = Counter(r["Season"] for r in records if r["Games on file"] > 0)
assert len({(r["Season"], r["Team"]) for r in records}) == 48
audit = json.loads((root / "audit.json").read_text(encoding="utf-8"))
for season in expected:
    local = json.loads((project / f"site/data/s{season}.json").read_text(encoding="utf-8"))
    stage_ids = {x["id"] for x in local["stages"]["season"]["players"]}
    linked = {k for r in audit["rows"] if r["season"] == season and r["games"] for k in r["project_keys"]}
    assert stage_ids <= linked, (season, stage_ids - linked)

abate = [r for r in records if r["Player name"] == "John Abate"]
assert [(r["Season"], r["Eligibility pathway"], r["Eligibility left after season"]) for r in abate] == [
    (87, "Two-and-through", 1), (88, "Two-and-through", 0),
]
montebon = [r for r in records if r["Player name"] == "Mathew Montebon"]
assert len({r["Player ID"] for r in montebon}) == 1
assert montebon[0]["UAAP men’s debut"] == 86 and montebon[0]["College playing season"] == "2nd"
assert all(r["Academic standing"] is None and "Paul Smith" in r["Previous college"] for r in montebon)

print("Player-seasons:", len(records), "people:", len({r["Player ID"] for r in records}))
print("Player-seasons with verified birth dates:", len(age_ids), "unique players:", len(set(age_ids)))
print("Sources:", len(sources), "appearance counts:", dict(appearances))
