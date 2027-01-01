"""Writes data/roy_research/s88.json: researched ROY eligibility findings for Season 88 (2027-01-02). Apply with apply_roy_research.py 88."""
import json
from pathlib import Path

ROOT = Path(__file__).parents[1]
SPIN = "https://www.spin.ph/basketball/uaap-men/"
RK = SPIN + "uaap-season-88-rookies-to-watch-a6035-20250919"
PW = SPIN + "player-watch-uaap-season-88-a8084-20250705"
MISSING = ("Unverified: no source was found showing his prior school, high school graduation year or any college or Team B play, so direct entry from high school "
           "is neither shown nor ruled out. ")

def rec(pid, status, code, text, url="", pub="", transfer="", note=""):
    return {"player_id": pid, "eligibility_status": status, "reason_code": code, "explanation": text, "source_url": url,
            "source_publication": pub, "evidence_excerpt": text, "transfer": transfer, "participation_note": note,
            "verification_confidence": "medium" if url else "low"}

def unv(pid, roster="a first-year player"):
    return rec(pid, "Unverified", "awaiting_evidence", MISSING + f"The roster lists him as {roster}.")

R = [
 rec("ADMU|D. Adili", "Unverified", "conflicting_sources", "Unverified: sources disagree on his route to Ateneo. One says he moved to Ateneo in 2024 after time at New Era University; another says he came up from Ateneo de Davao. Whether he had played college basketball is not settled.", "https://www.gmanetwork.com/news/sports/basketball/990691/who-was-divine-adili-ateneo-fsa-who-passed-in-drowning-incident/story/", "GMA News", transfer="Reported move to Ateneo in 2024 from New Era University (one source; another says Ateneo de Davao)."),
 unv("UE|T. Lagat"),
 unv("UE|D. Despi", "unlisted"),
 rec("UE|D. Caoile", "Ineligible", "previous_collegiate_experience", "One-and-done import: UE added him before Season 88 to fill the backcourt gap left by Rainer Maga, a player who had already completed college elsewhere.", "https://tiebreakertimes.com.ph/tbt/ue-bolsters-backcourt-with-one-and-done-drayton-caoile/341281", "Tiebreaker Times", transfer="Joined UE for Season 88 as a one-and-done."),
 rec("FEU|N. Owens", "Ineligible", "previous_collegiate_experience", "One-and-done graduate transfer who played his final NCAA season at Claremont-Mudd-Scripps (Division III) before FEU acquired him in September 2025.", "https://feuadvocate.net/chambers-shows-confidence-for-owens-amos-ahead-of-uaap-88/", "The Advocate (FEU)", transfer="Joined FEU for Season 88 from Claremont-Mudd-Scripps (NCAA Division III)."),
 unv("UE|J. Datumalim"),
 rec("ADU|J. Medina", "Eligible", "promoted_from_juniors", "Member of Adamson's Baby Falcons championship team who was promoted to the seniors for Season 88; called the Adamson rookie.", PW, "Spin.ph"),
 rec("DLSU|L. Daep", "Eligible", "direct_from_high_school", "NCAA Season 100 Juniors conference and Finals MVP who led Perpetual to its first NCAA juniors title, then joined La Salle as its prized rookie.", PW, "Spin.ph"),
 unv("UE|C. Cruz Dumont"),
 rec("UP|M. Palanca", "Eligible", "direct_from_high_school", "Former NU-Nazareth School Bullpup (19 years old, 10.2 points and 7.9 rebounds in his final juniors year) who committed to UP and was available immediately for Season 88 with five years of eligibility.", SPIN + "6-7-workhorse-big-migs-palanca-commits-to-up-a4984-20250622", "Spin.ph"),
 unv("UE|M. Tanedo"),
 rec("UP|M. Yniguez", "Ineligible", "previous_collegiate_experience", "Fil-Am wing who transferred from San Francisco State (NCAA Division II) and served residency before becoming eligible in Season 88; he also played in the 2023 Pinoyliga Collegiate Cup for UP.", SPIN + "up-lands-6-foot-5-fil-american-winger-miguel-yniguez-a5172-20240123", "Spin.ph", transfer="Transferred in 2024 from San Francisco State (NCAA Division II) to UP.", note="Residency before Season 88 (first eligible season)."),
 rec("DLSU|G. Quines", "Eligible", "direct_from_high_school", "High-scoring guard who towed La Salle Greenhills to the juniors runner-up finish and is listed among La Salle's recruits out of high school.", PW, "Spin.ph"),
 unv("FEU|L. Salangsang", "unlisted") | {"eligibility_status": "Eligible", "reason_code": "promoted_from_juniors", "source_url": SPIN + "feu-tamaraws-uaap-season-88-preview-a2437-20250914-lfrm", "source_publication": "Spin.ph", "verification_confidence": "medium",
   "explanation": "Baby Tamaraws standout promoted to FEU's seniors team before Season 88.", "evidence_excerpt": "Baby Tamaraws standout promoted to FEU's seniors team before Season 88."},
 unv("UE|J. Distrito", "unlisted"),
 unv("DLSU|G. Gomez"),
 unv("ADMU|L. Fjellvang", "unlisted"),
 unv("DLSU|R. Melencio", "unlisted"),
 unv("UST|J. Sevilla"),
 unv("ADU|H. Demisana"),
 unv("UE|M. Rosete", "unlisted"),
 unv("UST|B. Bangco", "unlisted"),
 unv("FEU|A. Macapagal"),
 unv("ADU|C. Ronzone", "unlisted") | {"explanation": MISSING + "Adamson added 'Ronzone twins' for Season 87 (Manila Bulletin, January 2024); if he is one of them, Season 88 is his second season. Not confirmed."},
 rec("ADMU|A. Cainglet", "Eligible", "direct_from_high_school", "6-foot-2 shooting guard from Sacred Heart School-Ateneo de Cebu who joined Ateneo from its Magis Eagles high school program (listed among the Season 88 rookies).", RK, "Spin.ph"),
 unv("ADMU|T. Ebdane", "unlisted"),
 unv("DLSU|D. Dagdag", "unlisted"),
 unv("FEU|C. Amos", "unlisted") | {"explanation": MISSING + "FEU reported acquiring Amos on July 23, 2025 (same report as Owens); his prior school is not stated."},
 rec("NU|J. Navarro", "Eligible", "direct_from_high_school", "Standout for Letran in the NCAA juniors, listed among the Season 88 rookies.", RK, "Spin.ph"),
 unv("NU|V. Reyes") | {"explanation": MISSING + "NU tapped Adamson junior champion Vince Reyes in April 2024 (Rappler), which may put him in NU's program since Season 87; the link to this player is not confirmed."},
]
REMOVED = {"UP|J. Coronel": "Joined UP from La Salle Green Hills in 2023 (Rappler) and is on UP's Season 88 roster: in the program since Season 86.",
           "ADU|L. Perez": "Roster lists him as a 4th-year player: Season 88 is not his first season."}
out = ROOT / "data/roy_research/s88.json"
out.write_text(json.dumps({"season": 88, "reviewed": "2027-01-02", "records": R, "removed": REMOVED}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(len(R), "records")
