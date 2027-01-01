"""Writes data/roy_research/s89.json: researched ROY eligibility findings for Season 89 (2027-01-02).
Apply with scripts/apply_roy_research.py 89."""
import json
from pathlib import Path

ROOT = Path(__file__).parents[1]
TB = "https://tiebreakertimes.com.ph/tbt/"
NO_EVIDENCE = ("No source was found showing direct entry from high school: his prior school, graduation year and any college or Team B play "
               "could not be established from news, team or league sources. Marked Ineligible until a source shows otherwise. ")

def rec(pid, status, code, text, url="", pub="", excerpt="", transfer="", note="", confidence=None):
    return {"player_id": pid, "eligibility_status": status, "reason_code": code, "explanation": text, "source_url": url,
            "source_publication": pub, "evidence_excerpt": excerpt or text, "transfer": transfer, "participation_note": note,
            "verification_confidence": confidence or ("medium" if url else "low")}

def none(pid, roster):
    return rec(pid, "Ineligible", "no_evidence_of_direct_entry", NO_EVIDENCE + f"The roster lists him as {roster}.")

R = [
 rec("UST|L. Jumawan", "Ineligible", "previous_collegiate_experience", "One-and-done import: played junior college at Lee College and NCAA Division I basketball for two seasons at Northwestern State before joining UST.", "https://all-starmagazine.com/?p=19851", "ALL-STAR", transfer="Joined UST for Season 89 from Northwestern State (NCAA Division I)."),
 rec("UP|E. Dimaculangan", "Ineligible", "previous_collegiate_experience", "Played three seasons at Simon Fraser (SFU) in NCAA Division II, then entered the transfer portal and signed with UP.", TB + "up-lands-fil-canadian-guard-elliot-dimaculangan-for-uaap-89/346380", "Tiebreaker Times", transfer="Transferred in Season 89 from SFU to UP."),
 rec("ADMU|T. Roberts", "Ineligible", "previous_collegiate_experience", "One-and-done master's student who had finished his NCAA career in the United States before joining Ateneo. An ESPN profile lists Alcorn State; that school is not confirmed by Ateneo's announcement.", TB + "ej-kapihe-joins-travis-roberts-as-ateneos-one-and-dones-for-uaap-89/376660", "Tiebreaker Times", transfer="Joined Ateneo for Season 89 from the US collegiate ranks (school not confirmed in the announcement)."),
 rec("UP|J. Payosing", "Ineligible", "previous_collegiate_experience", "Played three NCAA seasons for San Beda and won NCAA Season 99 Finals MVP before moving to UP.", "https://mb.com.ph/2025/03/06/payosing-parts-ways-with-san-beda-transfers-to-up", "Manila Bulletin", transfer="Transferred in Season 88 from San Beda to UP.", note="Season 88: year of residency at UP, no games played (GMA News)."),
 rec("UP|A. Poyos", "Ineligible", "collegiate_transferee", "Transferred to UP from Jose Maria College, where he was a collegiate standout; the roster lists him as a 3rd-year player.", TB + "up-secures-transfer-of-jmc-guard-arvie-poyos/333298", "Tiebreaker Times", transfer="Transferred to UP from Jose Maria College (announced for Season 89)."),
 rec("UE|L. Sabroso", "Ineligible", "not_first_year_on_roster", "The roster lists him as a 2nd-year player and Tiebreaker Times reported him at UE after playing in the CESAFI (one article names City of Bogo Science of Arts Academy, another University of Cebu, so the earlier school is not settled). Season 89 is not his first year.", TB + "lance-sabroso-not-wasting-opportunity-given-by-ue/291275", "Tiebreaker Times", transfer="Came to UE from a Cebu school (CESAFI)."),
 rec("ADU|M. Edding", "Ineligible", "joined_senior_program_earlier", "Adamson announced in May 2023 that he was kept for its senior team (Season 86) with five playing years, so he has been in the senior program since then; Season 89 is not his first year there. The roster still lists him as first-year, which conflicts.", "https://www.gmanetwork.com/news/sports/basketball/868632/adamson-keeps-peter-rosillo-mat-edding-in-program-rj-colonia-pervy-timbang-stay-in-nu/story", "GMA News", note="Did not play Seasons 86-88 (no box scores); reason not stated in sources."),
 rec("NU|M. Alfanta", "Ineligible", "deferred_debut", "A Bullpups standout who joined NU's senior program in 2025 but deferred his debut a year (Season 88) because NU's roster was deep, so Season 89 is his second year in the program. Same reasoning as Tio in Season 80, who sat out a year.", TB + "after-year-of-waiting-mac-alfanta-eager-to-fill-void-left-by-seniors/375660", "Tiebreaker Times", note="Season 88: did not play (deferred debut)."),
 rec("UE|C. Vazquez", "Ineligible", "previous_collegiate_experience", "California-raised one-and-done who started at Skyline College and graduated with an associate degree (RealGM also lists Jamestown, North Dakota, as his last school).", "https://all-starmagazine.com/?p=21711", "ALL-STAR", transfer="Joined UE for Season 89 from Skyline College (California)."),
 rec("ADMU|E. Kapihe", "Ineligible", "previous_collegiate_experience", "One-and-done master's student who spent four years at the College of Wooster (NCAA Division III) and graduated before joining Ateneo.", TB + "ej-kapihe-joins-travis-roberts-as-ateneos-one-and-dones-for-uaap-89/376660", "Tiebreaker Times", transfer="Joined Ateneo for Season 89 from the College of Wooster."),
 rec("UP|K. Franco", "Eligible", "direct_from_high_school", "NCAA Season 101 Juniors MVP for Arellano who committed to UP in March 2026 with a full five years of eligibility: direct entry from high school.", TB + "ncaa-juniors-mvp-sean-franco-bolsters-ups-reload/367241", "Tiebreaker Times"),
 none("UST|A. Chio", "a first-year player"),
 rec("UP|R. Ogana", "Ineligible", "previous_team_b_experience", "Former La Salle Team B player who left De La Salle in 2025, sat out Season 87, and served a residency year at UP in Season 88 before his first UAAP games in Season 89. He had been enrolled in college for two seasons, so this is not a first-year debut.", TB + "russel-ogana-joins-up-after-la-salle-exit/325320", "Tiebreaker Times", transfer="Transferred in Season 88 from La Salle to UP.", note="Season 87: did not play (La Salle Team B). Season 88: residency year at UP."),
 none("UE|K. Dungca", "a first-year player"),
 rec("DLSU|M. Cortez", "Ineligible", "on_earlier_roster", "Listed among the young players on La Salle's Season 88 roster, so Season 89 is not his first year in the program.", "https://www.dlsu.edu.ph/news/back-to-reign-green-archers-take-their-stand-in-season-88/", "De La Salle University", note="Season 88: on the roster, no box-score games."),
 rec("UST|D. Sevilla", "Ineligible", "previous_collegiate_experience", "One-and-done who played at Worcester Polytechnic Institute and then finished at Sonoma State before completing his undergraduate degree in 2025.", "https://varsitarian.net/sports/basketball/20260414/growling-tigers-add-californian-one-and-done-guard-to-backcourt", "The Varsitarian", transfer="Joined UST for Season 89 from Sonoma State (after Worcester Polytechnic Institute)."),
 rec("NU|D. Laconsay", "Ineligible", "collegiate_transferee", "Came to NU from Manila Central University, where he led the UCAL collegiate league in scoring, and served a residency year before playing.", TB + "dj-laconsay-makes-the-jump-from-mcu-to-nu/331741", "Tiebreaker Times", transfer="Transferred in Season 88 from Manila Central University to NU.", note="Season 88: residency year, no games played."),
 none("DLSU|M. Kulang", "a first-year player"),
 none("NU|D. Miranda", "a first-year player"),
 none("UE|A. Javier", "a first-year player"),
 rec("DLSU|R. Sharma", "Ineligible", "on_earlier_roster", "Listed among the young players on La Salle's Season 88 roster, so Season 89 is not his first year in the program.", "https://www.dlsu.edu.ph/news/back-to-reign-green-archers-take-their-stand-in-season-88/", "De La Salle University", note="Season 88: on the roster, no box-score games."),
 none("ADU|L. Mangaron", "a first-year player"),
 none("DLSU|K. Sardon", "a first-year player"),
 none("ADMU|C. Urbina", "a first-year player"),
 none("ADU|N. Pacquiao", "a first-year player"),
 rec("UE|J. Mascarinas", "Ineligible", "not_first_year_on_roster", "The roster lists him as a 4th-year player; no source shows a Season 89 first-year debut.", confidence="low"),
 none("UE|S. Apostol", "a first-year player"),
 rec("UST|M. Alao", "Ineligible", "previous_collegiate_experience", "Former Gilas Youth guard with earlier stints at La Salle, UE and FEU before committing to UST in October 2024 and serving a residency.", "https://abtheflame.net/2024/10/02/ex-gilas-youth-guard-alao-commits-to-ust/", "The Flame", transfer="Transferred to UST in 2024 (after stints at La Salle, UE and FEU).", note="Residency year before playing for UST."),
 rec("NU|E. Serrano", "Ineligible", "not_first_year_on_roster", "The roster lists him as a 5th-year player; no source shows a first-year debut in Season 89.", confidence="low"),
 rec("ADMU|M. De Luna", "Ineligible", "not_first_year_on_roster", "The roster lists him as a 3rd-year player; no source shows a first-year debut in Season 89.", confidence="low"),
 none("UE|K. Perez", "a first-year player"),
 none("FEU|S. Cabigting", "a first-year player"),
 rec("ADU|P. Jonah", "Eligible", "documented_rookie", "Reported as an Adamson rookie making his debut in Season 89 (Inquirer); the Nigerian big man was born in 2006 and played for Nigeria at the 2024 FIBA U18 AfroBasket qualifiers. No prior college play was found.", "https://sports.inquirer.net/695075/uaap-adamson-rookie-provides-precious-minutes-in-opening-win", "Inquirer", note="Missed two games in Season 89 with a right leg injury (Inquirer); not an eligibility factor."),
 rec("ADMU|S. Baruwa", "Eligible", "documented_rookie", "Reported as an Ateneo rookie big man. He was first ruled ineligible to play, then cleared after Ateneo submitted his apostilled transcript of records; that ruling concerns playing eligibility, and no prior college play was found.", TB + "sultan-baruwa-cleared-dieonte-miles-ruled-ineligible-for-uaap-season-89/383685", "Tiebreaker Times", note="Initially ruled ineligible to play, then cleared before the season (transcript of records)."),
]
out = ROOT / "data/roy_research/s89.json"
out.write_text(json.dumps({"season": 89, "reviewed": "2027-01-02", "records": R}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(len(R), "records written to", out)
