import json
from pathlib import Path

from openpyxl import load_workbook


root = Path(__file__).parent
project = root.parent.parent
filename = "UAAP-player-verification-84-89-reserves.xlsx"
book = load_workbook(project / "reports/uaap-player-verification" / filename, data_only=True)
expected = json.loads((root / "reserve-audit.json").read_text(encoding="utf-8"))
original = json.loads((root / "audit.json").read_text(encoding="utf-8"))


def records(sheet):
    rows = list(book[sheet].values)
    return [dict(zip(rows[3], r, strict=True)) for r in rows[4:]]


players = records("Player Seasons")
by_key = {(r["Player ID"], r["Season"]): r for r in players}
review = records("Reserve Review")
evidence = records("Field Evidence")
sources = {r["Source ID"]: r["URL or workspace path"] for r in records("Sources")}
assert len(by_key) == len(players) == len(expected["rows"])
assert len(review) == len(expected["reserve_review"])
assert len(evidence) == len(players) * len(expected["fields"])
assert sum(bool(r["Games on file"]) for r in players) == 771
assert all(c.data_type != "e" for tab in book for row in tab.iter_rows() for c in row)

active_before = {(r["id"], r["season"]): r["games"] for r in original["rows"] if r["games"]}
active_after = {(r["Player ID"], r["Season"]): r["Games on file"] for r in players if r["Games on file"]}
assert active_before == active_after

for row, expected_row in zip(review, expected["reserve_review"], strict=True):
    season, team, name, id_, label, confidence, links, wiki, note = expected_row
    assert (row["Season"], row["Team"], row["Name reviewed"], row["Finding"], row["Confidence"]) == (
        season, team, name, label, confidence,
    )
    assert sources[row["Wikipedia ID"]] == wiki
    assert [sources[s] for s in (row["Evidence IDs"] or "").split(", ") if s] == links
    present = by_key.get((id_, season))
    if present and not label.startswith("Alias"):
        assert present["Reserve or lineup finding"] == label
    if label.startswith("Alias"):
        assert present["Games on file"] > 0

for player in players:
    opening, dob, age = player["Opening date"], player["Verified birth date"], player["Opening age"]
    if dob:
        assert age == opening.year - dob.year - ((opening.month, opening.day) < (dob.month, dob.day))
    else:
        assert age is None

assert book["Player Seasons"].tables["PlayerSeasonRecords"].autoFilter.ref
assert book["Reserve Review"].tables["ReserveVerification"].autoFilter.ref
print(f"Verified {len(review)} reserve findings, {len(players)} player-seasons and all 771 active records.")
