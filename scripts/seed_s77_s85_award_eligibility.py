"""Seed sourced ROY reviews for UAAP men's Seasons 77-82 and 84-85.

Run after building the season site data. This never changes player statistics.
Unknown eligibility stays Unverified, including an uncorroborated roster year.
"""
import json
import sys
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parents[1]
TODAY = "2027-01-01"
SEASONS = tuple(int(value) for value in sys.argv[1:]) or (77, 78, 79, 80, 81, 82, 84, 85)

RULE = "https://www.dugout.ph/2015/11/caracut-takes-rookie-of-year-award.html"
S84_RULE = "https://tiebreakertimes.com.ph/tbt/tamayo-abarrientos-phillips-figure-in-three-way-uaap-roy-race/237133"

# Tuple: status, reason code, explanation, source URL, source-backed excerpt/summary.
DECISIONS = {
    77: {
        "ADMU|A. Tolentino": ("Eligible", "official_roy", "Official Season 77 Rookie of the Year.", "https://sports.inquirer.net/165654/kiefer-ravena-officially-named-mvp-of-uaap-season-77", "Arvin Tolentino was named ROY, ahead of Prince Rivero in statistical points."),
        "DLSU|P. Rivero": ("Eligible", "documented_roy_contender", "Reported as Tolentino's closest ROY challenger.", "https://sports.inquirer.net/165654/kiefer-ravena-officially-named-mvp-of-uaap-season-77", "Tolentino edged Prince Rivero for the award."),
    },
    78: {
        "DLSU|A. Caracut": ("Eligible", "official_roy", "Official Season 78 Rookie of the Year.", RULE, "Caracut won the award over Marvin Lee."),
        "UST|D. Lee": ("Eligible", "documented_roy_contender", "Marvin Lee was the closest eligible ROY challenger to Caracut in Season 78.", RULE, "Caracut edged UST's Marvin Lee for the top first-year award."),
        "ADU|P. Sarr": ("Ineligible", "previous_team_b_experience", "Sarr served on Adamson Team B before his Season 78 varsity debut; the contemporary ROY rule excluded Team B promotions.", RULE, "Sarr was disqualified from ROY after playing on Team B the preceding season."),
    },
    79: {
        "DLSU|A. Melecio": ("Eligible", "official_roy", "Official Season 79 Rookie of the Year.", "https://tiebreakertimes.com.ph/tbt/aljun-melecio-pauline-lopez-uaap-season-79-rookie-of-the-year/73100", "Melecio won the award after Ahanmisi's disqualification."),
        "ADU|J. Ahanmisi": ("Ineligible", "gap_year_after_high_school", "Adamson informed the UAAP that Ahanmisi had stopped for a year before entering college, making him ineligible for Season 79 ROY.", "https://tiebreakertimes.com.ph/tbt/aljun-melecio-pauline-lopez-uaap-season-79-rookie-of-the-year/73100", "A UAAP board member said Adamson notified the league of Ahanmisi's gap year and ineligibility."),
        "DLSU|B. Mbala": ("Ineligible", "previous_collegiate_experience", "Mbala played for Southwestern University and served La Salle Team B residency before his Season 79 debut; he was not entering college directly from high school.", "https://thelasallian.com/2014/07/13/biding-his-time-mbala-paitently-waits-for-his-turn/", "La Salle's campus paper identifies Mbala as an SWU transfer in DLSU Team B."),
    },
    80: {
        "UP|Ju. Gomez de Liano": ("Eligible", "official_roy", "Official Season 80 Rookie of the Year.", "https://www.abs-cbn.com/sports/11/29/17/uaap-top-rookie-award-just-the-beginning-for-ups-juan-gomez-de-liao", "Juan Gomez de Liaño received the Season 80 top rookie award."),
        "UST|S. Akomo": ("Ineligible", "collegiate_transferee", "Akomo transferred from the University of Visayas and served residency before Season 80; UAAP clearance to play did not make him a first-time college freshman for ROY.", "https://tiebreakertimes.com.ph/tbt/uaap-clears-ups-ouattara-and-usts-akomo", "Akomo transferred from University of Visayas and served a year of residency before Season 80."),
        "DLSU|L. Santillan": ("Ineligible", "previous_collegiate_experience", "Santillan played two years for the University of Visayas before joining La Salle.", "https://tiebreakertimes.com.ph/tbt/pba-draft-santi-santillan-taken-by-rain-or-shine-as-fifth-pick/203324", "Santillan spent the first two years of his college career at University of Visayas."),
    },
    81: {
        "ADMU|A. Kouame": ("Eligible", "official_roy", "Official Season 81 Rookie of the Year. His actual UAAP award confirms this season-specific eligibility, despite any general Team B assumption.", "https://tiebreakertimes.com.ph/tbt/angelo-kouame-become-first-ever-foreign-rookie-year", "Kouame became the first foreign student-athlete to win the award."),
        "UP|B. Akhuetie": ("Ineligible", "previous_collegiate_experience", "Akhuetie previously played NCAA seniors basketball for Perpetual Help and transferred to UP before Season 81; this was his first UAAP season but not his first collegiate basketball season.", "https://tiebreakertimes.com.ph/tbt/bright-akhuetie-commits-to-the-up-fighting-maroons", "Akhuetie had played for Perpetual and was a two-time All-NCAA selection before his UP transfer."),
        "NU|T. Rike": ("Ineligible", "previous_collegiate_experience", "Wake Forest's official roster documents four college basketball seasons before Rike's NU appearance.", "https://godeacs.com/sports/mens-basketball/roster/troy-rike/4937", "Wake Forest lists Rike's collegiate game appearances in four seasons."),
        "UST|C. Cansino": ("Eligible", "documented_roy_contender", "Contemporary coverage identified Cansino as a Season 81 ROY contender.", "https://tiebreakertimes.com.ph/tbt/dave-ildefonso-concedes-roy-race-angelo-kouame-cj-cansino/131562", "The ROY race was reported as a three-player contest involving Kouame, Cansino and Ildefonso."),
        "NU|D. Ildefonso": ("Eligible", "documented_roy_contender", "Contemporary coverage identified Ildefonso as a Season 81 ROY contender.", "https://tiebreakertimes.com.ph/tbt/dave-ildefonso-concedes-roy-race-angelo-kouame-cj-cansino/131562", "The ROY race was reported as a three-player contest involving Kouame, Cansino and Ildefonso."),
    },
    82: {
        "UST|M. Nonoy": ("Eligible", "official_roy", "Official Season 82 Rookie of the Year.", "https://www.gmanetwork.com/news/sports/basketball/714439/uaap-season-82-ust-s-chabiyo-bags-mvp-plum-kobe-paras-makes-it-to-mythical-five/story/", "Mark Nonoy was named Rookie of the Year."),
        "UST|S. Chabi Yo": ("Ineligible", "collegiate_transferee", "Chabi Yo transferred from Colegio de San Lorenzo to UST; his Season 82 UAAP debut was not a direct entry from high school.", "https://tiebreakertimes.com.ph/tbt/chabi-yo-made-sure-prove-deserves-mvp-plum", "Chabi Yo transferred from Colegio de San Lorenzo two years before his Season 82 MVP award."),
        "UE|A. Diakhite": ("Ineligible", "previous_collegiate_experience", "Diakhite had played for Diliman College in the UCBL before his UE debut.", "https://www.esquiremag.ph/life/sports/uaap-season-82-mens-basketball-tournament-guide-a2314-20190830-lfrm2", "Diakhite came from Diliman College, where he averaged 21 points per game in the UCBL."),
        "DLSU|J. Malonzo": ("Ineligible", "prior_college_one_and_done", "Malonzo was a postgraduate one-and-done player, outside the first-time college freshman ROY class.", "https://tribune.net.ph/2019/11/07/top-uaap-rookies", "The report identifies Malonzo as a one-and-done player who already earned a degree."),
        "UE|R. Suerte": ("Ineligible", "prior_college_one_and_done", "Suerte was a postgraduate one-and-done player, outside the first-time college freshman ROY class.", "https://tribune.net.ph/2019/11/07/top-uaap-rookies", "The report identifies Suerte as a one-and-done player who already earned a degree."),
        "ADU|V. Chauca": ("Ineligible", "prior_college_one_and_done", "Chauca was a postgraduate one-and-done player, outside the first-time college freshman ROY class.", "https://tribune.net.ph/2019/11/07/top-uaap-rookies", "The report identifies Chauca as a one-and-done player who already earned a degree."),
        "UP|K. Paras": ("Ineligible", "previous_collegiate_experience", "Paras had already played college basketball for Creighton before joining UP.", "https://sports.inquirer.net/310428/kobe-paras-joins-maroons", "Paras played one season at Creighton before transferring and later joining UP."),
        "UST|R. Abando": ("Unverified", "conflicting_rookie_reporting", "Abando played two years at Philippine College of Science and Technology before UST, yet contemporary Season 82 reporting called him a ROY contender. The sources do not establish how the UAAP applied its ROY rule to him, so this case requires manual review.", "https://tiebreakertimes.com.ph/tbt/sources-rhenz-abando-ira-bataller-leave-ust/188920", "Abando played two years at Philippine College of Science and Technology before UST; contemporaneous Philstar coverage described him as a ROY bet."),
    },
    84: {
        "UP|C. Tamayo": ("Eligible", "official_roy", "Official Season 84 Rookie of the Year; part of the special two-year freshman cohort.", S84_RULE, "Tamayo was among the three leading eligible ROY candidates."),
        "FEU|R. Abarrientos": ("Eligible", "documented_roy_contender", "Included in the Season 84 special freshman cohort and reported as a leading ROY contender.", S84_RULE, "Abarrientos was in the leading three-player ROY race."),
        "DLSU|M. Phillips": ("Eligible", "documented_roy_contender", "Included in the Season 84 special freshman cohort and reported as a leading ROY contender.", S84_RULE, "Phillips was in the leading three-player ROY race."),
        "UST|N. Cabañero": ("Eligible", "documented_roy_contender", "Reported as another eligible Season 84 ROY contender.", S84_RULE, "Cabañero was named among the other notable rookies."),
        "NU|E. Felicilda": ("Eligible", "documented_roy_contender", "Reported among the Season 84 ROY contenders.", S84_RULE, "Janjan Felicilda was named among the other notable rookies."),
        "NU|J. Figueroa": ("Eligible", "documented_roy_contender", "Reported among the Season 84 ROY contenders.", S84_RULE, "Jake Figueroa was named among the other notable rookies."),
        "NU|R. Torres": ("Eligible", "documented_roy_contender", "Reported among the Season 84 ROY contenders.", S84_RULE, "Reyland Torres was named among the other notable rookies."),
        "ADMU|C. Koon": ("Ineligible", "collegiate_transferee", "Contemporary Season 84 ROY reporting explicitly excluded transferee Chris Koon.", S84_RULE, "Transferees like Chris Koon were not eligible for ROY."),
        "UST|J. Fontanlla": ("Ineligible", "postgraduate_player", "Contemporary Season 84 ROY reporting explicitly excluded master's student Joshua Fontanilla.", S84_RULE, "Master's student-athletes like Joshua Fontanilla were not eligible for ROY."),
        "UP|Z. Lucero": ("Ineligible", "postgraduate_player", "Contemporary Season 84 ROY reporting explicitly excluded master's student Zavier Lucero.", S84_RULE, "Master's student-athletes like Zavier Lucero were not eligible for ROY."),
        "DLSU|E. Nelle": ("Ineligible", "collegiate_transferee", "Contemporary Season 84 ROY reporting explicitly excluded transferee Evan Nelle.", S84_RULE, "Transferees like Evan Nelle were not eligible for ROY."),
        "FEU|E. Ojuola": ("Ineligible", "previous_collegiate_experience", "Ojuola was a Naga College Foundation graduate before joining FEU and was outside the Season 84 freshman cohorts.", "https://tiebreakertimes.com.ph/tbt/feu-puts-fsas-tchuente-faty-as-reserves", "Ojuola had already graduated from Naga College Foundation before Season 84."),
    },
    85: {
        "DLSU|K. Quiambao": ("Eligible", "official_roy", "Official Season 85 Rookie of the Year.", "https://sports.inquirer.net/490037/malick-diouf-officially-crowned-uaap-mvp-kevin-quiambao-rookie-of-year", "Kevin Quiambao was named Rookie of the Year."),
        "NU|K. Baclaan": ("Eligible", "documented_roy_contender", "Contemporary Season 85 awards coverage identified Baclaan as a ROY challenger to Quiambao.", "https://tiebreakertimes.com.ph/tbt/malick-diouf-becomes-fourth-fighting-maroon-crowned-mvp/258125", "Quiambao bested Kean Baclaan and Gani Stevens for the top freshman award."),
        "UE|J. Stevens": ("Eligible", "documented_roy_contender", "Contemporary Season 85 awards coverage identified Gani Stevens as a ROY challenger to Quiambao.", "https://tiebreakertimes.com.ph/tbt/malick-diouf-becomes-fourth-fighting-maroon-crowned-mvp/258125", "Quiambao bested Kean Baclaan and Gani Stevens for the top freshman award."),
        "UE|L. Villegas": ("Ineligible", "prior_college_one_and_done", "Villegas was a one-and-done player from Stanislaus State, outside the first-time college freshman ROY class.", "https://tiebreakertimes.com.ph/tbt/villegas-ue-not-letting-pressure-of-ending-drought-get-best-of-them", "Villegas was described as a one-and-done student-athlete out of Stanislaus State."),
        "UE|C. Payawal": ("Ineligible", "prior_college_one_and_done", "Payawal was a one-and-done forward, outside the first-time college freshman ROY class.", "https://tiebreakertimes.com.ph/tbt/santiago-looks-to-give-salgado-payawal-paranada-proper-send-off-for-lifting-ue", "Payawal was described as a one-and-done forward in Season 85."),
    },
}


# Research supplied by the owner (January 2027) that names the publication but gives no link, so `source_url` stays empty and the
# confidence is "medium". Tuple: status, reason code, explanation, publication ("+N" = N more sources the research did not name).
# "Unverified" stays Unverified even when the note says "likely eligible".
NO_LINK = {
    80: {
        "FEU|J. Parker": ("Ineligible", "previous_collegiate_experience", "Previously played collegiate basketball for Southwestern University in the CESAFI.", "Philstar"),
        "UP|J. Manzo": ("Ineligible", "collegiate_transferee", "Transferred from the University of the Visayas in 2016 after playing collegiate basketball.", "Tiebreaker Times"),
        "UE|M. Maloles": ("Ineligible", "previous_collegiate_experience", "Previously played for Rizal Technological University in the NAASCU in 2015.", "Servinio's Sports Etc. (+1 more source)"),
        "NU|E. Joson": ("Unverified", "graduation_year_unconfirmed", "Previously attended Ateneo High School and Traill International School in Thailand. The exact high school graduation year remains unconfirmed; likely eligible.", "bleachersbrew.blogspot.com (+1 more source)"),
        "ADMU|G. Mamuyac": ("Ineligible", "previous_team_b_experience", "Graduated from Ateneo High School in 2016 and spent one year with Ateneo Team B (Glory Be).", "Tiebreaker Times"),
        "ADU|K. Lojera": ("Ineligible", "previous_collegiate_experience", "Previously played collegiate basketball for Foothill College in California, USA.", "Tiebreaker Times"),
        "ADMU|T. Tio": ("Ineligible", "not_first_year_class", "Part of the 2016 recruiting class from Xavier School. Sat out Season 79 due to citizenship issues and was already a sophomore in Season 80.", "Tiebreaker Times"),
        "ADU|T. Hill": ("Ineligible", "previous_collegiate_experience", "Previously played one year of collegiate basketball for De Anza College in California, USA.", "Tiebreaker Times"),
        "NU|J. Bartlett": ("Ineligible", "residency_before_debut", "Joined NU in 2016 and underwent one year of residency before his Season 80 debut.", "Tiebreaker Times (+1 more source)"),
        "FEU|R. Ramirez": ("Ineligible", "previous_collegiate_experience", "Previously enrolled at Humber College in Toronto, Canada, before transferring to the Philippines.", "Philstar"),
        "ADMU|T. Mallillin": ("Eligible", "direct_from_high_school", "Recruited directly from La Salle Green Hills in 2017. Former NCAA Season 92 Juniors MVP.", "Tiebreaker Times (+1 more source)"),
        "DLSU|C. Gonzales": ("Ineligible", "previous_collegiate_experience", "Previously played seven games for UE during UAAP Season 78 (2015) before transferring to DLSU.", "DLSU Green Archers"),
        "ADMU|B. Andrade": ("Ineligible", "previous_team_b_experience", "Played for Ateneo Team B (Glory Be) in 2016 before joining the senior varsity roster in Season 80.", "SunStar (+1 more source)"),
        "NU|J. Tibayan": ("Eligible", "direct_from_high_school", "Recruited directly from Chiang Kai Shek College's high school basketball program in 2017.", "Tiebreaker Times"),
        "UE|C. Conner": ("Ineligible", "earlier_graduating_class", "Was already a high school senior at John F. Kennedy High School in Guam in January 2016, indicating that he belonged to an earlier graduating class.", "Guam Sports Network"),
        "ADU|K. Zaldivar": ("Ineligible", "previous_collegiate_experience", "Former Adamson Baby Falcon who was already playing for Adamson's collegiate team in the 2016 Fr. Martin Cup.", "Philstar"),
        # the research marks this one "verified" but its own reason says graduation year and prior college could not be confirmed
        "UE|J. Cullar": ("Unverified", "graduation_year_unconfirmed", "Previously played club basketball in Italy, including for Tiber Basket Roma in 2015. His high school graduation year and previous college enrollment could not be confirmed.", "basketballtalents.blogspot.com"),
        "UP|R. Ricafort": ("Ineligible", "previous_collegiate_experience", "Previously attended other colleges and completed one year of residency at UP. He was also involved in an age-eligibility dispute before being allowed to play through a court ruling.", "ABS-CBN Sports (+1 more source)"),
        "UST|J. Soriano": ("Ineligible", "extended_hiatus_after_high_school", "Former UST Tiger Cubs captain who took a two-year hiatus to serve as a religious missionary before returning to collegiate basketball.", "VSports"),
        "NU|T. Flores": ("Unverified", "graduation_year_unconfirmed", "Former UV Baby Lancer who was already associated with NU in March 2016. However, his graduation year and possible Team B stint could not be confirmed.", "The Freeman (+1 more source)"),
        "UST|M. Romero": ("Eligible", "direct_from_high_school", "Played for the De La Salle Zobel Junior Archers in Season 79, including January 2017, before joining UST in Season 80.", "Dugout Philippines"),
        "UST|G. Kwawukumey": ("Eligible", "direct_from_high_school", "Played high school basketball at Vaughan Secondary School in Canada, participated in the 2017 NBTC, and joined UST in July 2017.", "From Naismith to Nash (+2 more sources)"),
    },
}


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def publication(url):
    host = urlparse(url).netloc.removeprefix("www.")
    return {"tiebreakertimes.com.ph": "Tiebreaker Times", "sports.inquirer.net": "Inquirer", "tribune.net.ph": "Daily Tribune", "dugout.ph": "Dugout Philippines", "abs-cbn.com": "ABS-CBN Sports", "gmanetwork.com": "GMA News", "esquiremag.ph": "Esquire Philippines"}.get(host, host)


previous_ids = set()
prior_path = ROOT / "site/data/s76.json"
if prior_path.exists():
    previous_ids.update(p["id"] for p in read(prior_path).get("stages", {}).get("season", {}).get("players", []))
for season_no in SEASONS:
    # a subset run (`... 80`) still needs every earlier season's players to tell newcomers from returners
    for earlier in (77, 78, 79, 80, 81, 82, 84, 85):
        earlier_path = ROOT / f"site/data/s{earlier}.json"
        if earlier < season_no and earlier_path.exists():
            previous_ids.update(p["id"] for p in read(earlier_path).get("stages", {}).get("season", {}).get("players", []))
    site = read(ROOT / f"site/data/s{season_no}.json")
    path = ROOT / f"data/s{season_no}/season.json"
    config = read(path)
    players = site["stages"]["season"]["players"]
    profiles = site.get("player_profiles", {})
    player_ids = {player["id"] for player in players}
    original_reviews = {(entry["player_id"], entry["award_type"]): entry for entry in config.get("award_eligibility", [])}
    candidates = set(DECISIONS.get(season_no, {})) & player_ids
    candidates.update(pid for pid in config.get("rookie_candidates", {}) if pid in player_ids)
    for player in players:
        pid = player["id"]
        profile = profiles.get(pid, {})
        linked = profile.get("history_ids") or {}
        prior = pid in previous_ids or any(str(year).isdigit() and int(year) < season_no for year in linked)
        if profile.get("year") == "1st year" or (season_no >= 78 and not prior):
            candidates.add(pid)
    for pid, item in site.get("award_disqualifications", {}).items():
        if pid in player_ids and item.get("award") in ("rookie", "all"):
            candidates.add(pid)
    official_id = site.get("awards", {}).get("roy", {}).get("id")
    if official_id in player_ids:
        candidates.add(official_id)
    records = []
    by_id = {p["id"]: p for p in players}
    for pid in sorted(candidates, key=lambda value: -(by_id[value].get("sp") or 0)):
        profile = profiles.get(pid, {})
        name = profile.get("full_name") or by_id[pid].get("name") or pid.split("|", 1)[-1]
        school = site.get("teams", {}).get(pid.split("|", 1)[0], pid.split("|", 1)[0])
        roster_year = profile.get("year") == "1st year"
        record = {
            "player_id": pid, "season": season_no, "award_type": "roy",
            "eligibility_status": "Unverified", "reason_code": "awaiting_historical_review",
            "explanation": ("The roster lists this player as first-year. " if roster_year else "This player's first linked UAAP senior box-score appearance is in this season. ") + "That alone does not establish ROY eligibility; prior college, Team B, transfer, residency and disciplinary history still require evidence.",
            "source_url": "", "source_publication": "", "evidence_excerpt": "",
            "verification_confidence": "low", "verification_date": TODAY, "manual_override": False,
            "search_query": f'"{name}" UAAP Season {season_no} {school} Rookie of the Year eligibility freshman transfer previous college Team B suspension residency',
        }
        rookie = config.get("rookie_candidates", {}).get(pid, {})
        if rookie.get("confirmed") is True and rookie.get("basis") == "high_school" and rookie.get("source"):
            record.update(eligibility_status="Eligible", reason_code="documented_high_school_rookie",
                          explanation=rookie.get("reason") or "Documented as a direct high-school rookie.",
                          source_url=rookie["source"], source_publication=publication(rookie["source"]),
                          evidence_excerpt=rookie.get("reason") or "Listed among the season's rookies.", verification_confidence="medium")
        disq = site.get("award_disqualifications", {}).get(pid)
        if disq and disq.get("award") in ("rookie", "all") and disq.get("source"):
            record.update(eligibility_status="Ineligible", reason_code="documented_award_disqualification",
                          explanation=disq.get("reason", "Documented award disqualification."), source_url=disq["source"],
                          source_publication=publication(disq["source"]), evidence_excerpt=disq.get("reason", ""), verification_confidence="high")
        decision = DECISIONS.get(season_no, {}).get(pid)
        if decision:
            status, code, explanation, url, excerpt = decision
            record.update(eligibility_status=status, reason_code=code, explanation=explanation,
                          source_url=url, source_publication=publication(url), evidence_excerpt=excerpt,
                          verification_confidence="high")
        research = NO_LINK.get(season_no, {}).get(pid)
        if research and not decision:
            status, code, explanation, publication_name = research
            record.update(eligibility_status=status, reason_code=code, explanation=explanation, source_url="",
                          source_publication=publication_name, evidence_excerpt=explanation, verification_confidence="medium")
        old = original_reviews.get((pid, "roy"))
        if old and old.get("manual_override"):
            record.update(old)
        records.append(record)
    config["award_eligibility"] = records
    config["award_eligibility_rules"] = {
        "season": season_no,
        "basis": ("Season 84 covered true freshmen in both the 2020-21 and 2021-22 academic years." if season_no == 84 else "Season 85's published award report identifies Quiambao, Baclaan and Stevens in the ROY race. Other entrants need case-specific review, including enrollment timing after the pandemic interruption." if season_no == 85 else "The contemporary ROY rule required direct entry from high school; a first UAAP appearance alone did not prove eligibility. Apply documented season-specific exceptions."),
        "roy_rule_source": S84_RULE if season_no == 84 else "https://tiebreakertimes.com.ph/tbt/malick-diouf-becomes-fourth-fighting-maroon-crowned-mvp/258125" if season_no == 85 else RULE,
        "last_reviewed": TODAY,
    }
    if season_no == 82:
        config.setdefault("rookie_eligibility", {})["description"] = "The Season 82 ROY review distinguishes documented high-school entrants from college transfers and one-and-done players. Rhenz Abando's prior college play conflicts with contemporary ROY contender reporting and requires manual review."
    if season_no == 84:
        rookie_rule = config.setdefault("rookie_eligibility", {})
        rookie_rule["description"] = "The Season 84 ROY race covered true freshmen from the 2020-21 and 2021-22 academic years. Contemporary reporting excluded postgraduate players and collegiate transferees."
        rookie_rule["exclude"] = sorted(set(rookie_rule.get("exclude", [])) | {"ADMU|C. Koon", "UST|J. Fontanlla"})
        for pid in ("ADMU|C. Koon", "UST|J. Fontanlla"):
            if pid in player_ids:
                rookie_rule.setdefault("source", S84_RULE)
                config.setdefault("award_disqualifications", {})[pid] = {"award": "rookie", "reason": DECISIONS[84][pid][2], "source": S84_RULE, "source_label": "Tiebreaker Times, May 2022"}
    path.write_text(json.dumps(config, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    counts = {status: sum(r["eligibility_status"] == status for r in records) for status in ("Eligible", "Ineligible", "Unverified")}
    print(f"Season {season_no}: {len(records)} reviews {counts}")
    previous_ids.update(player_ids)
