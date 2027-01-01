"""Writes data/roy_research/s87.json: researched ROY eligibility findings for Season 87 (2027-01-02). Apply with apply_roy_research.py 87."""
import json
from pathlib import Path

ROOT = Path(__file__).parents[1]
SPIN = "https://www.spin.ph/basketball/uaap-men/rookie-watch-uaap-s-top-recruits-out-to-shine-in-season-87-a6035-20240902"
GAME = "https://thegame.ph/sports/basketball/5-rookies-to-watch-in-the-uaap-season-87-mens-basketball-tournament/"
TB = "https://tiebreakertimes.com.ph/tbt/"
MISSING = ("Unverified: no source was found showing his prior school, high school graduation year or any college or Team B play, so direct entry from high school "
           "is neither shown nor ruled out. ")

def rec(pid, status, code, text, url="", pub="", transfer="", note=""):
    return {"player_id": pid, "eligibility_status": status, "reason_code": code, "explanation": text, "source_url": url,
            "source_publication": pub, "evidence_excerpt": text, "transfer": transfer, "participation_note": note,
            "verification_confidence": "medium" if url else "low"}

def unv(pid, extra="", roster="unlisted", url="", pub=""):
    return rec(pid, "Unverified", "awaiting_evidence", MISSING + extra + (f"The roster lists him as {roster}." if not extra else ""), url, pub)

R = [
 rec("ADU|A. Fransman", "Ineligible", "collegiate_transferee", "Reported as a transferee from Enderun College who became one of Adamson's new faces in Season 87.", "https://www.abs-cbn.com/sports/2024/10/30/as-aj-fransman-takes-off-for-adamson-younger-bro-aurelio-also-soars-1837", "ABS-CBN Sports", transfer="Transferred to Adamson from Enderun College (Season 87)."),
 rec("UE|R. Maga", "Ineligible", "collegiate_transferee", "Transferee from San Beda who spent one year at UE (Season 87).", TB + "rainer-maga-bids-ue-goodbye-after-breakout-uaap-season/335749", "Tiebreaker Times", transfer="Transferred in Season 87 from San Beda to UE."),
 unv("UE|J. Abate", "No source names him among the Season 87 recruits. "),
 rec("ADMU|K. Porter", "Eligible", "direct_from_high_school", "Ateneo Blue Eaglets product and two-time UAAP high school Mythical Team member who committed to Ateneo in May 2024 and joined as a rookie.", "https://news.abs-cbn.com/sports/2024/5/9/uaap-femi-edu-kristian-porter-commit-to-ateneo-1522", "ABS-CBN Sports", note="Left Ateneo after Season 87 for UST (Season 88 residency)."),
 rec("DLSU|H. Agunanne", "Ineligible", "collegiate_transferee", "Transfer big man from Centro Escolar University who served a one-year residency in 2023 before his first of three playing years at La Salle in Season 87.", "https://www.rappler.com/sports/uaap/la-salle-green-archers-load-up-matthew-rubico-henry-agunanne/", "Rappler", transfer="Transferred to La Salle from Centro Escolar University (residency 2023).", note="Residency year 2023, no games played."),
 unv("DLSU|V. Marasigan", "He is described as a former San Beda player who appeared in the NBTC National Finals; whether that was San Beda's high school team or a collegiate team is not stated. "),
 rec("DLSU|D. Dungo", "Eligible", "direct_from_high_school", "Andrei \"Doy\" Dungo graduated as a UAAP juniors Mythical Five member (UST high school) before joining La Salle as a rookie.", SPIN, "Spin.ph"),
 rec("NU|T. Garcia", "Eligible", "direct_from_high_school", "Justine \"Tebol\" Garcia was the Adamson Baby Falcons' star point guard and a juniors Mythical Five member, 5th-best high schooler in the NBTC 2024 rankings, who committed to NU.", GAME, "The Game"),
 rec("UP|J. Bayla", "Eligible", "direct_from_high_school", "California Valley Christian High School standout and former Gilas Youth player who committed to UP in May 2024 and was immediately eligible.", SPIN, "Spin.ph"),
 rec("UST|A. Acido", "Eligible", "direct_from_high_school", "Amiel Acido was the NCAA Season 99 Juniors MVP before joining UST.", SPIN, "Spin.ph"),
 unv("ADMU|A. Balogun", "He is a foreign student-athlete; no source states his prior school. "),
 unv("NU|P. Francisco", "SPIN lists Winnipeg as his previous school, but does not say whether that was high school or college. "),
 unv("NU|G. Santiago", "He appears only on a roster listing with no background. "),
 unv("UP|D. Ududo", "He is described as a recruit from Guang Ming Colleges who played in the Filoil summer tournament; whether that was a high school or collegiate program is not stated. "),
 unv("FEU|J. Daa"),
 rec("DLSU|L. Ramiro", "Ineligible", "previous_collegiate_experience", "One-and-done guard who had already earned a degree from the University of Arkansas-Fort Smith.", TB + "la-salle-hopes-to-solve-pg-woes-with-one-and-done-lian-ramiro/304100", "Tiebreaker Times", transfer="Joined La Salle for Season 87 from the University of Arkansas-Fort Smith."),
 unv("UST|G. Danting", "Isaac Danting is described as a transferee from Ateneo; whether he had played for the Blue Eagles, Team B or the high school program is not stated. "),
 unv("UST|G. Robinson", "Geremy Robinson is described as a transferee from La Salle, but another report lists him among recruits eligible for five years; the conflict is not resolved. "),
 unv("ADMU|A. Dela Cruz"),
 rec("UST|C. Lane", "Ineligible", "previous_collegiate_experience", "Reported as a one-and-done prospect who committed to UST (one-and-done players have already finished college).", "https://www.rappler.com/sports/uaap/chase-lane-one-and-done-prospect-commits-ust-growling-tigers/", "Rappler", transfer="Joined UST as a one-and-done."),
 rec("UE|N. Mulingtapang", "Eligible", "direct_from_high_school", "UE's point guard, a former Red Robin (Mapua high school), listed among the Season 87 rookies with only a few months to prepare for his debut.", SPIN, "Spin.ph"),
 unv("ADMU|W. Espina", roster="a first-year player"),
 unv("FEU|A. Nakai", roster="a first-year player"),
 unv("UST|L. Estacio", "Leeland Estacio is listed among UST's new recruits; his prior school is not stated. "),
 unv("UE|R. Malaga III"),
 unv("ADU|F. Dignadice"),
 unv("DLSU|A. Konov", "Alex Konov is described as a former Gilas Youth player who picked La Salle in June 2024; his school before that is not stated. "),
 unv("UE|R. Go"),
 unv("DLSU|E. Alian"),
 unv("ADMU|F. Edu", "Femi Edu committed to Ateneo in May 2024 alongside Kristian Porter, but the reports do not state his previous school. "),
 unv("ADU|C. Alexander"),
 unv("DLSU|M. Rubico", "Rappler reported La Salle loading up Rubico and Agunanne; the date and his prior school are not stated. "),
 unv("NU|E. Dela Cruz"),
 unv("ADU|A. Ignacio"),
 unv("UE|D. Robles", roster="a first-year player"),
 unv("UP|D. Walker"),
 unv("UST|Z. Mahmood", "Zain Mahmood is listed among UST's commitments; his previous school is not stated. "),
 unv("ADU|A. Ronzone", "Adamson added the 'Ronzone twins' for Season 87 (Manila Bulletin, January 2024); their previous school is not stated. "),
 unv("UE|H. Cruz-Dumont", "UE recruited Jack and Hunter Cruz-Dumont in 2023 (Rappler), which may put Season 87 past his first year; the roster lists him as first-year, which conflicts. "),
 unv("ADMU|M. Asoro", "Michael Asoro is described as a former Magis Eagle (Ateneo de Cebu); whether he joined Ateneo's seniors in 2024 or 2025 is not stated. "),
 unv("ADMU|M. Reyes"),
 unv("FEU|J. Jones"),
 unv("FEU|N. Duque"),
 unv("NU|M. Diassana", "Mo Diassana is a foreign student-athlete who was replaced during the season. "),
 unv("UE|R. Finney"),
]
REMOVED = {"UE|J. Jimenez": "Roster lists him as a 3rd-year player: Season 87 is not his first season."}
out = ROOT / "data/roy_research/s87.json"
out.write_text(json.dumps({"season": 87, "reviewed": "2027-01-02", "records": R, "removed": REMOVED}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(len(R), "records")
