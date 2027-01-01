"""Writes findings into data/roy_research/s84.json (keeps its `removed` map). Season 84 ROY covered true freshmen of the 2020-21 and 2021-22 academic years."""
import json
from pathlib import Path

ROOT = Path(__file__).parents[1]
path = ROOT / "data/roy_research/s84.json"
old = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}

def rec(pid, status, code, text, url="", pub="", transfer="", note=""):
    return {"player_id": pid, "eligibility_status": status, "reason_code": code, "explanation": text, "source_url": url,
            "source_publication": pub, "evidence_excerpt": text, "transfer": transfer, "participation_note": note,
            "verification_confidence": "medium" if url else "low"}

RAP = "https://www.rappler.com/sports/"
R = [
 rec("FEU|P. Sleat", "Eligible", "promoted_from_juniors", "Baby Tamaraws standout who committed to FEU's senior team and moved up for Season 84.", RAP + "nba/high-school-standouts-patrick-sleat-jorick-bautista-commit-feu-tamaraws", "Rappler"),
 rec("UP|G. Abadiano", "Eligible", "direct_from_high_school", "National University high school prospect recruited by UP in 2020 with Tamayo; both were called UP's most battle-ready new prospects.", "https://sports.inquirer.net/?p=400013", "Inquirer"),
 rec("UP|T. Fortea", "Eligible", "direct_from_high_school", "Former NU Bullpups guard and Gilas Youth player (2018 FIBA U17, 2019 FIBA U19) who joined UP with his high school teammates.", RAP + "uaap/terrence-fortea-commits-university-philippines", "Rappler"),
 rec("UP|H. Alarcon", "Eligible", "direct_from_high_school", "NU Bullpups teammate of Tamayo, Abadiano and Fortea who committed to UP in September 2021 and made his seniors debut in Season 84.", "https://www.spin.ph/basketball/uaap-men/up-gets-another-bullpup-as-harold-alarcon-moves-to-diliman-a2437-20210928", "Spin.ph"),
 rec("UP|B. Lina", "Eligible", "direct_from_high_school", "Former UST Tiger Cub who moved to UP in 2020 straight from high school. He sat out the 2020-21 year (Season 83 was not held) and played in Season 84, within the two true-freshman cohorts eligible that year.", "https://tiebreakertimes.com.ph/tbt/fighting-maroons-line-bis-lina-uaap-84/190099", "Tiebreaker Times", note="Did not play 2020-21 (Season 83 was not held)."),
 rec("UP|R. Calimag", "Eligible", "direct_from_high_school", "La Salle Greenhills product and young Gilas prospect listed among UP's rookies in the Season 84 preview.", "https://philstar.com/sports/2022/03/11/2166561/young-talented-and-hungry-fighting-maroons-brace-uaap-season-84", "Philstar"),
 rec("ADMU|F. Padrigao", "Eligible", "direct_from_high_school", "Blue Eaglets high school standout who committed to Ateneo in 2020; Tab Baldwin confirmed he would move up to the seniors for Season 84.", "https://www.philstar.com/sports/2020/09/21/2044142/high-school-standouts-padrigao-lazaro-commit-ateneo", "Philstar"),
 rec("ADMU|J. Lazaro", "Eligible", "direct_from_high_school", "Blue Eaglets high school standout who committed to Ateneo in 2020 and moved up to the seniors for Season 84.", "https://www.philstar.com/sports/2020/09/21/2044142/high-school-standouts-padrigao-lazaro-commit-ateneo", "Philstar"),
 rec("ADU|D. Hanapi", "Eligible", "promoted_from_juniors", "Baby Falcons graduate who committed to remain with Adamson's seniors, eligible from Season 84.", "https://www.spin.ph/basketball/uaap-men/adamson-keeps-three-core-players-from-baby-falcons-program-a2437-20210208", "Spin.ph"),
 rec("ADU|M. Erolon", "Eligible", "promoted_from_juniors", "Baby Falcons graduate who committed to remain with Adamson's seniors, eligible from Season 84.", "https://www.spin.ph/basketball/uaap-men/adamson-keeps-three-core-players-from-baby-falcons-program-a2437-20210208", "Spin.ph"),
 rec("NU|J. Manansala", "Eligible", "direct_from_high_school", "Listed as a rookie from La Salle Greenhills in Spin.ph's Season 84 NU preview.", "https://www.spin.ph/basketball/uaap-men/uaap-preview-can-scorned-nu-side-exact-revenge-a2437-20220322", "Spin.ph"),
 rec("DLSU|C. Austria", "Eligible", "direct_from_high_school", "UE's main scorer in the juniors division who committed to La Salle for Season 84.", "https://www.dailyguardian.com.ph/blog/la-salle-continues-off-season-blockbuster-acquisitions", "Daily Guardian"),
 rec("DLSU|E. Galman", "Eligible", "direct_from_high_school", "Perpetual Help Junior Altas' leading scorer who committed to La Salle for Season 84.", "https://www.dailyguardian.com.ph/blog/la-salle-continues-off-season-blockbuster-acquisitions", "Daily Guardian"),
 rec("UE|O. Catacutan", "Ineligible", "collegiate_transferee", "Guard from NAASCU champions St. Clare College of Caloocan who had to sit out a year before playing for UE in Season 84.", "https://tiebreakertimes.com.ph/tbt/ue-gets-saranganis-orin-catacutan-one-done-brian-enriquez/186506", "Tiebreaker Times", transfer="Transferred to UE from St. Clare College of Caloocan (NAASCU) for Season 84.", note="Sat out a year before playing."),
 rec("FEU|A. Sandagon", "Ineligible", "collegiate_transferee", "Described in Spin.ph's Season 84 FEU preview as a transferee, with Kevin Guibao, as distinct from the rookies. His previous school is not named.", "https://www.spin.ph/basketball/uaap-men/uaap-preview-can-the-l-jay-rj-combo-take-feu-to-new-heights-a2437-20220321", "Spin.ph", transfer="Transferee to FEU for Season 84 (previous school not named)."),
 rec("UE|C. Escamis", "Unverified", "awaiting_evidence", "Unverified: described as a juniors star who had been out about three years with a knee injury before returning. The injury explains his absence and is not itself an eligibility ruling; the Season 84 roster lists Mapua HS with no year; his graduation year and any college play were not found.", "https://www.spin.ph/basketball/uaap-men/uaap-preview-can-the-young-ue-squad-play-this-year-s-spoilers-a2437-20220322", "Spin.ph", note="Out about three years with a knee injury (Spin.ph, Season 84 preview)."),
]

# Roster facts: Pinoy Basketball Miscellany, UAAP Season 84 men's basketball rosters (Yr and School columns).
ROSTER = "https://pinoybasketballmiscellany.blogspot.com/2026/01/uaap-season-84-mens-basketball-rosters.html"
PUB = "Pinoy Basketball Miscellany (Season 84 rosters)"
_ids = [e["player_id"] for e in json.loads((ROOT / "data/s84/season.json").read_text(encoding="utf-8"))["award_eligibility"]]
def _id(team, surname):
    m = [i for i in _ids if i.startswith(team + "|") and i.endswith(surname)]
    assert len(m) == 1, (team, surname, m)
    return m[0]
def ok(team, sn, school):
    R.append(rec(_id(team, sn), "Eligible", "direct_from_high_school", f"The Season 84 roster lists him in year 1 from {school}, with no college or transfer noted.", ROSTER, PUB))
def inel(team, sn, school, tr):
    R.append(rec(_id(team, sn), "Ineligible", "collegiate_transferee", f"The Season 84 roster lists {school}.", ROSTER, PUB, transfer=tr))
def unv(team, sn, why, note=""):
    R.append(rec(_id(team, sn), "Unverified", "awaiting_evidence", "Unverified: " + why, ROSTER, PUB, note=note))
for t, sn, sc in [("ADU","Manzano","Hua Siong College (HS)"),("FEU","onuevo","FEU HS"),("UST","Manalang","NU HS"),("FEU","Sajonia","Sta. Clarita IS / FEU HS"),
  ("ADU","Peromingan","FEU HS"),("UE","K. Paranada","Montgomery Senior HS (CA)"),("UST","Manaytay","SHS-Ateneo de Cebu"),("ADMU","Berjay","Ateneo HS"),
  ("DLSU","Turco","Holy Cross HS"),("NU","Enriquez","NU HS"),("UST","Mantua","FEU HS"),("UST","Gomez de Liano","UP HS"),("ADU","Jaymalin","Ateneo HS"),
  ("UST","Canoy","West Negros University IS"),("UST","Garing","Lyceum HS"),("UST","Samudio","Mapua HS"),("ADU","Fuentabella","SHS-Ateneo de Cebu"),
  ("UST","Yongco","Saint Jude Catholic School"),("UST","Gesalem","SHS-Ateneo de Cebu"),("UE","Pascual","San Beda HS"),("UP","Eusebio","Bishop McNally (Canada)")]:
    ok(t, sn, sc)
inel("DLSU","Winston","Birmingham HS / trans from California, City College of San Francisco and Central Michigan (US)","Transferred to La Salle from City College of San Francisco and Central Michigan (US colleges).")
inel("DLSU","B. Phillips","Fairfield HS / trans from University of Miami (US)","Transferred to La Salle from the University of Miami (US).")
inel("ADU","Calisay","Southern Samar National Comprehensive HS / trans from TIP","Transferred to Adamson from TIP.")
inel("FEU","Coquia","'trans from Diliman' (UP Diliman)","Transferred to FEU from UP Diliman.")
unv("ADU","Barasi","the roster shows year 1, FEU HS and 'trans from Perpetual', without saying whether Perpetual was college or high school.")
unv("FEU","Gravera","the roster shows year 1 and 'trans from Cebu' only; the school and level are not named.")
unv("UP","Ramos","the roster shows year 1, San Agustin HS and 'trans from UE / trans from Ateneo', without saying whether those were college or high school moves.")
unv("UE","Villanueva","the roster shows Bani National HS and 'trans from Letran', with no year; it does not say whether Letran was college or high school.")
unv("DLSU","Nwankwo","the roster shows year 1 from Nigeria only; no school is named.")
unv("ADMU","G. Gomez","the roster shows year 1 from Italy only; no school is named.")
unv("UE","Guevarra","the roster shows year 1 but no school.")
unv("UE","Tulabut","the roster shows Adamson HS but no year.")
unv("UE","Abatayo","the roster shows San Jose-Recoletos HS but no year.")
unv("UST","R. Pangilinan","the roster shows Ateneo HS but no year.")
unv("UE","Jann Cruz","the roster has no year or school for him.")
unv("UE","D. Chan","the roster has no year or school for him.")
unv("FEU","J. Li","the roster has no year or school for him.")
out = {"season": 84, "reviewed": "2027-01-02", "records": R, "removed": old.get("removed", {})}
path.write_text(json.dumps(out, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(len(R), "records,", len(out["removed"]), "removed")
