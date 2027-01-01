"""Writes data/roy_research/s89.json: researched ROY eligibility findings for Season 89 (2027-01-02).
Apply with scripts/apply_roy_research.py 89."""
import json
from pathlib import Path

ROOT = Path(__file__).parents[1]
TB = "https://tiebreakertimes.com.ph/tbt/"
NO_EVIDENCE = ("Unverified: no source was found showing direct entry from high school. His prior school, graduation year and any college or Team B play "
               "could not be established from news, team or league sources. ")

def rec(pid, status, code, text, url="", pub="", excerpt="", transfer="", note="", confidence=None):
    return {"player_id": pid, "eligibility_status": status, "reason_code": code, "explanation": text, "source_url": url,
            "source_publication": pub, "evidence_excerpt": excerpt or text, "transfer": transfer, "participation_note": note,
            "verification_confidence": confidence or ("medium" if url else "low")}

def none(pid, roster):
    return rec(pid, "Unverified", "awaiting_evidence", NO_EVIDENCE + f"The roster lists him as {roster}.")

R = [
 rec("UST|L. Jumawan", "Ineligible", "previous_collegiate_experience", "One-and-done import: played junior college at Lee College and NCAA Division I basketball for two seasons at Northwestern State before joining UST.", "https://all-starmagazine.com/?p=19851", "ALL-STAR", transfer="Joined UST for Season 89 from Northwestern State (NCAA Division I)."),
 rec("UP|E. Dimaculangan", "Ineligible", "previous_collegiate_experience", "Played three seasons at Simon Fraser (SFU) in NCAA Division II, then entered the transfer portal and signed with UP.", TB + "up-lands-fil-canadian-guard-elliot-dimaculangan-for-uaap-89/346380", "Tiebreaker Times", transfer="Transferred in Season 89 from SFU to UP."),
 rec("ADMU|T. Roberts", "Ineligible", "previous_collegiate_experience", "One-and-done master's student who had finished his NCAA career in the United States before joining Ateneo. An ESPN profile lists Alcorn State; that school is not confirmed by Ateneo's announcement.", TB + "ej-kapihe-joins-travis-roberts-as-ateneos-one-and-dones-for-uaap-89/376660", "Tiebreaker Times", transfer="Joined Ateneo for Season 89 from the US collegiate ranks (school not confirmed in the announcement)."),
 rec("UP|J. Payosing", "Ineligible", "previous_collegiate_experience", "Played three NCAA seasons for San Beda and won NCAA Season 99 Finals MVP before moving to UP.", "https://mb.com.ph/2025/03/06/payosing-parts-ways-with-san-beda-transfers-to-up", "Manila Bulletin", transfer="Transferred in Season 88 from San Beda to UP.", note="Season 88: year of residency at UP, no games played (GMA News)."),
 rec("UP|A. Poyos", "Ineligible", "collegiate_transferee", "Transferred to UP from Jose Maria College, where he was a collegiate standout; the roster lists him as a 3rd-year player.", TB + "up-secures-transfer-of-jmc-guard-arvie-poyos/333298", "Tiebreaker Times", transfer="Transferred to UP from Jose Maria College (announced for Season 89)."),
 rec("UE|C. Vazquez", "Ineligible", "previous_collegiate_experience", "California-raised one-and-done who started at Skyline College and graduated with an associate degree (RealGM also lists Jamestown, North Dakota, as his last school).", "https://all-starmagazine.com/?p=21711", "ALL-STAR", transfer="Joined UE for Season 89 from Skyline College (California)."),
 rec("ADMU|E. Kapihe", "Ineligible", "previous_collegiate_experience", "One-and-done master's student who spent four years at the College of Wooster (NCAA Division III) and graduated before joining Ateneo.", TB + "ej-kapihe-joins-travis-roberts-as-ateneos-one-and-dones-for-uaap-89/376660", "Tiebreaker Times", transfer="Joined Ateneo for Season 89 from the College of Wooster."),
 rec("UP|K. Franco", "Eligible", "direct_from_high_school", "NCAA Season 101 Juniors MVP for Arellano who committed to UP in March 2026 with a full five years of eligibility: direct entry from high school.", TB + "ncaa-juniors-mvp-sean-franco-bolsters-ups-reload/367241", "Tiebreaker Times"),
 none("UST|A. Chio", "a first-year player"),
 rec("UP|R. Ogana", "Ineligible", "previous_team_b_experience", "Former La Salle Team B player who left De La Salle in 2025, sat out Season 87, and served a residency year at UP in Season 88 before his first UAAP games in Season 89. He had been enrolled in college for two seasons, so this is not a first-year debut.", TB + "russel-ogana-joins-up-after-la-salle-exit/325320", "Tiebreaker Times", transfer="Transferred in Season 88 from La Salle to UP.", note="Season 87: did not play (La Salle Team B). Season 88: residency year at UP."),
 none("UE|K. Dungca", "a first-year player"),
 rec("UST|D. Sevilla", "Ineligible", "previous_collegiate_experience", "One-and-done who played at Worcester Polytechnic Institute and then finished at Sonoma State before completing his undergraduate degree in 2025.", "https://varsitarian.net/sports/basketball/20260414/growling-tigers-add-californian-one-and-done-guard-to-backcourt", "The Varsitarian", transfer="Joined UST for Season 89 from Sonoma State (after Worcester Polytechnic Institute)."),
 rec("NU|D. Laconsay", "Ineligible", "collegiate_transferee", "Came to NU from Manila Central University, where he led the UCAL collegiate league in scoring, and served a residency year before playing.", TB + "dj-laconsay-makes-the-jump-from-mcu-to-nu/331741", "Tiebreaker Times", transfer="Transferred in Season 88 from Manila Central University to NU.", note="Season 88: residency year, no games played."),
 none("DLSU|M. Kulang", "a first-year player"),
 none("NU|D. Miranda", "a first-year player"),
 none("UE|A. Javier", "a first-year player"),
 none("ADU|L. Mangaron", "a first-year player"),
 none("DLSU|K. Sardon", "a first-year player"),
 none("ADMU|C. Urbina", "a first-year player"),
 none("ADU|N. Pacquiao", "a first-year player"),
 none("UE|S. Apostol", "a first-year player"),
 rec("UST|M. Alao", "Ineligible", "previous_collegiate_experience", "Former Gilas Youth guard with earlier stints at La Salle, UE and FEU before committing to UST in October 2024 and serving a residency.", "https://abtheflame.net/2024/10/02/ex-gilas-youth-guard-alao-commits-to-ust/", "The Flame", transfer="Transferred to UST in 2024 (after stints at La Salle, UE and FEU).", note="Residency year before playing for UST."),
 none("UE|K. Perez", "a first-year player"),
 none("FEU|S. Cabigting", "a first-year player"),
 rec("ADU|P. Jonah", "Eligible", "documented_rookie", "Reported as an Adamson rookie making his debut in Season 89 (Inquirer); the Nigerian big man was born in 2006 and played for Nigeria at the 2024 FIBA U18 AfroBasket qualifiers. No prior college play was found.", "https://sports.inquirer.net/695075/uaap-adamson-rookie-provides-precious-minutes-in-opening-win", "Inquirer", note="Missed two games in Season 89 with a right leg injury (Inquirer); not an eligibility factor."),
 rec("ADMU|S. Baruwa", "Unverified", "awaiting_evidence", "Unverified: reported as an Ateneo rookie big man, first ruled ineligible to play and then cleared after Ateneo submitted his apostilled transcript of records. No source names his previous school or graduation year, so direct entry from high school is not shown.", TB + "sultan-baruwa-cleared-dieonte-miles-ruled-ineligible-for-uaap-season-89/383685", "Tiebreaker Times", note="Initially ruled ineligible to play, then cleared before the season (transcript of records)."),
]
REMOVED = {'UP|C. Palanca': 'Played 13 games for UP in Season 88 (as M. Palanca), so Season 89 is his second season.', 'UE|L. Sabroso': 'Roster lists him as a 2nd-year player: Season 89 is not his first season.', 'UE|J. Mascarinas': 'Roster lists him as a 4th-year player: Season 89 is not his first season.', 'NU|E. Serrano': 'Roster lists him as a 5th-year player: Season 89 is not his first season.', 'ADMU|M. De Luna': 'Roster lists him as a 3rd-year player: Season 89 is not his first season.', 'DLSU|M. Cortez': "On La Salle's Season 88 roster (De La Salle University), so Season 89 is his second season.", 'DLSU|R. Sharma': "On La Salle's Season 88 roster (De La Salle University), so Season 89 is his second season.", 'ADU|M. Edding': "Kept by Adamson's senior program in May 2023 (GMA News); in the program since Season 86.", 'NU|M. Alfanta': "Joined NU's senior program in 2025 and deferred his debut to Season 89 (Tiebreaker Times): second season in the program."}
out = ROOT / "data/roy_research/s89.json"
out.write_text(json.dumps({"season": 89, "reviewed": "2027-01-02", "records": R, "removed": REMOVED}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(len(R), "records written to", out)
