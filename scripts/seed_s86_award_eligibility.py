import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
season_path = ROOT / "data/s86/season.json"
site_data_path = ROOT / "site/data/s86.json"
season = json.loads(season_path.read_text(encoding="utf-8"))
site_data = json.loads(site_data_path.read_text(encoding="utf-8"))
roster_url = "https://pinoybasketballmiscellany.blogspot.com/2026/02/uaap-season-86-mens-basketball-rosters.html"
records = []
overrides = {
    "UP|F. Lopez": {
        "eligibility_status": "Eligible", "reason_code": "board_clearance_no_professional_appearance",
        "explanation": "The UAAP Board unanimously cleared Lopez after reviewing his Overtime Elite contract; reporting says he had not suited up for Overtime Elite and describes his Season 86 appearance as his collegiate debut. This supports ROY eligibility under the Season 86 determination.",
        "source_url": "https://sports.inquirer.net/530860/uaap-lebron-lopez-cleared-to-play-for-up-fighting-maroons",
        "source_publication": "Inquirer",
        "evidence_excerpt": "UP athletic director Bo Perasol stated Lopez received a unanimous board decision to see action as a freshman; the report notes he signed with Overtime Elite but did not play there.",
    },
    "UP|C. Briones": {
        "eligibility_status": "Ineligible", "reason_code": "previous_collegiate_experience",
        "explanation": "Briones had played his freshman year at Carroll College before transferring to UP. Prior collegiate basketball experience makes him ineligible for this ROY pilot.",
        "source_url": "https://tiebreakertimes.com.ph/tbt/chicco-briones-transfers-from-carroll-college-to-up/238342",
        "source_publication": "Tiebreaker Times", "evidence_excerpt": "Briones transfers from Carroll College to UP.",
    },
    "ADU|M. Montebon": {
        "eligibility_status": "Ineligible", "reason_code": "previous_collegiate_experience",
        "explanation": "Montebon had already played college basketball at Paul Smith's College before joining Adamson, so he was not a true freshman.",
        "source_url": "https://tiebreakertimes.com.ph/tbt/seeing-ateneo-end-adamsons-uaap-85-run-montebon-makes-sure-to-get-back-at-them",
        "source_publication": "Tiebreaker Times", "evidence_excerpt": "Montebon is described as having played college basketball at Paul Smith's College in New York.",
    },
    "UE|P. Momowei": {
        "eligibility_status": "Ineligible", "reason_code": "suspension_individual_award_disqualification",
        "explanation": "Commissioner Lopa's ruling states the one-game suspension after two unsportsmanlike fouls made Momowei ineligible for individual awards. The exclusion is award-specific and does not affect statistical records.",
        "source_url": "https://tiebreakertimes.com.ph/tbt/behind-the-decision-uaap-commissioner-lopa-clarifies-momoweis-suspension",
        "source_publication": "Tiebreaker Times", "evidence_excerpt": "The suspension rendered Momowei ineligible for individual awards.",
    },
    "ADU|O. Ojarikre": {
        "eligibility_status": "Unverified", "reason_code": "prior_university_transfer_under_review",
        "explanation": "The Season 86 roster identifies Ojarikre as a transfer from the Federal University of Technology Minna in Nigeria. The available source does not establish whether he played college basketball there, so his ROY eligibility remains unresolved.",
        "source_url": roster_url, "source_publication": "Pinoy Basketball Miscellany",
        "evidence_excerpt": "Mudiaga Ojarikre — YR 1; trans from Federal University of Technology Minna (Nigeria).",
        "verification_confidence": "low",
    },
    "UE|G. Wilson": {
        "eligibility_status": "Ineligible", "reason_code": "previous_collegiate_experience",
        "explanation": "Wilson played three years of NCAA Division II basketball at LeMoyne-Owen College before UE. This is prior collegiate basketball experience, so he does not meet the true-freshman basis used for this ROY pilot.",
        "source_url": "https://www.philstar.com/sports/2023/10/08/2302173/wilson-makes-impact-ues-come-behind-win-vs-feu/amp/",
        "source_publication": "Philstar.com", "evidence_excerpt": "Wilson played three years of NCAA Division II basketball at LeMoyne-Owen College.",
    },
    "ADMU|J. Brown": {
        "eligibility_status": "Ineligible", "reason_code": "previous_collegiate_experience",
        "explanation": "Brown played three years for Westmont College before Ateneo and served a season of residency before his Season 86 debut. A first UAAP season did not make him a true first-year collegiate player for the ROY review.",
        "source_url": "https://www.abs-cbn.com/sports/08/04/22/uaap-fil-am-guard-jared-brown-to-play-for-ateneo",
        "source_publication": "ABS-CBN Sports",
        "evidence_excerpt": "Brown played three years for Westmont College and had to sit out a UAAP season.",
    },
    "UE|J. Cruz-Dumont": {
        "eligibility_status": "Ineligible", "reason_code": "previous_collegiate_experience",
        "explanation": "Jack Cruz-Dumont played university basketball at the University of British Columbia before his Season 86 UE debut. His first UAAP season was not his first collegiate basketball season.",
        "source_url": "https://sports.inquirer.net/507770/ue-red-warriors-tap-four-fil-foreign-recruits-ahead-of-new-uaap-season",
        "source_publication": "Inquirer",
        "evidence_excerpt": "Jack posted 5.6 points and 4.3 assists for the University of British Columbia before joining UE.",
    },
    "UE|E. Galang": {
        "eligibility_status": "Ineligible", "reason_code": "previous_collegiate_experience",
        "explanation": "Ethan Galang played college basketball at Life Pacific University before joining UE for Season 86. His first UAAP season was not his first collegiate basketball season.",
        "source_url": "https://sports.inquirer.net/507770/ue-red-warriors-tap-four-fil-foreign-recruits-ahead-of-new-uaap-season",
        "source_publication": "Inquirer",
        "evidence_excerpt": "Galang averaged 7.0 points, 2.5 rebounds, 2.3 steals and 1.3 assists for Life Pacific University.",
    },
    "FEU|M. Faty": {
        "eligibility_status": "Ineligible", "reason_code": "previous_team_b_experience",
        "explanation": "Faty had been in FEU's Team B lineup since 2019. The modern UAAP ROY rule excludes players elevated from Team B rather than entering varsity directly from high school.",
        "source_url": "https://tiebreakertimes.com.ph/tbt/feu-puts-fsas-tchuente-faty-as-reserves",
        "source_publication": "Tiebreaker Times",
        "evidence_excerpt": "Faty has been with FEU's Team B lineup since 2019.",
    },
    "NU|M. Parks": {
        "eligibility_status": "Ineligible", "reason_code": "previous_collegiate_experience",
        "explanation": "Bobby Mark Parks played for Waubonsee Community College before transferring to NU and serving residency in Season 85. His Season 86 UAAP debut was not his first college basketball season.",
        "source_url": "https://mb.com.ph/2022/06/15/bobby-mark-parks-brother-of-ray-parks-jr-commits-to-nu/",
        "source_publication": "Manila Bulletin",
        "evidence_excerpt": "Parks played for Waubonsee Community College Division 1 and served residency in Season 85.",
    },
    "UST|V. Ventulan": {
        "eligibility_status": "Ineligible", "reason_code": "previous_collegiate_experience",
        "explanation": "Ventulan completed a senior basketball season at Ave Maria University before his one-and-done Season 86 stint with UST. He was not a first-year collegiate player.",
        "source_url": "https://mb.com.ph/2023/7/11/ust-fields-one-and-done-vince-ventulan-for-season-86",
        "source_publication": "Manila Bulletin",
        "evidence_excerpt": "Ventulan was a one-and-done addition after playing his senior year for the Ave Maria Gyrenes.",
    },
    "ADMU|J. Obasa": {
        "eligibility_status": "Ineligible", "reason_code": "one_and_done_prior_college",
        "explanation": "Obasa joined Ateneo for a one-and-done Season 86 stint, rather than entering varsity as a true college freshman.",
        "source_url": "https://sports.inquirer.net/522643/ateneo-faces-tougher-world-university-field",
        "source_publication": "Inquirer",
        "evidence_excerpt": "Joseph Obasa takes over from Ange Kouame in a one-and-done stint for the Eagles in Season 86.",
    },
    "DLSU|J. David": {
        "eligibility_status": "Ineligible", "reason_code": "delayed_debut_prior_college_enrollment",
        "explanation": "David had been in La Salle's college program since 2019, sat out Season 82, and missed Seasons 84 and 85 after an ACL injury. His Season 86 debut was several years after he entered college, outside the direct-from-high-school ROY class.",
        "source_url": "https://tiebreakertimes.com.ph/tbt/joshua-david-out-for-la-salle-due-to-acl-tear",
        "source_publication": "Tiebreaker Times",
        "evidence_excerpt": "David had been with La Salle since 2019, sat out Season 82, and missed Seasons 84 and 85 after an ACL injury.",
        "verification_confidence": "medium",
    },
}
prior_ids = set()
for number in range(76, 86):
    path = ROOT / f"site/data/s{number}.json"
    if path.exists():
        previous = json.loads(path.read_text(encoding="utf-8"))
        prior_ids.update(player["id"] for player in previous.get("stages", {}).get("season", {}).get("players", []))
candidate_ids = []
for player in site_data["stages"]["season"]["players"]:
    player_id = player["id"]
    profile = site_data["player_profiles"].get(player_id, {})
    linked_prior = any(int(season) < 86 for season in (profile.get("history_ids") or {}))
    if profile.get("year") == "1st year" or (player_id not in prior_ids and not linked_prior):
        candidate_ids.append(player_id)
for player_id in dict.fromkeys(candidate_ids):
    profile = site_data["player_profiles"].get(player_id, {})
    first_year_listed = profile.get("year") == "1st year"
    record = {
        "player_id": player_id, "season": 86, "award_type": "roy",
        "eligibility_status": "Unverified", "reason_code": "awaiting_historical_review",
        "explanation": ("The Season 86 roster lists this player as a first-year player. " if first_year_listed
                        else "This is the first UAAP men's box-score season linked to this player in the available site archive. ")
                       + "The record does not establish all applicable ROY restrictions or why this player did not win; eligibility remains unresolved.",
        "source_url": roster_url if first_year_listed else "",
        "source_publication": "Pinoy Basketball Miscellany" if first_year_listed else "",
        "evidence_excerpt": "Season 86 men's roster year-level column lists the player as YR 1." if first_year_listed else "",
        "verification_confidence": "low", "verification_date": "2027-01-01", "manual_override": False,
        "search_query": (f"why didn't {profile.get('full_name', player_id)} win Rookie of the Year "
                         f"UAAP Season 86 {site_data['teams'][player_id.split('|')[0]]} "
                         "eligibility freshman transfer previous college Team B suspension residency"),
    }
    record.update(overrides.get(player_id, {}))
    record.setdefault("verification_confidence", "high" if player_id in overrides else "low")
    record["verification_date"] = "2027-01-01"
    record["manual_override"] = False
    records.append(record)
season["award_eligibility"] = records
season["award_eligibility_rules"] = {
    "season": 86,
    "basis": "The modern collegiate ROY candidate class is true freshmen entering varsity from high school. A first UAAP playing season alone is insufficient; prior college play and Team B service require review. Suspension rulings may disqualify individual awards independently.",
    "roy_rule_source": "https://tiebreakertimes.com.ph/tbt/tamayo-abarrientos-phillips-figure-in-three-way-uaap-roy-race",
    "team_b_rule_source": "https://www.dugout.ph/2015/11/caracut-takes-rookie-of-year-award.html",
    "transfer_rule_note": "Do not apply the separate UAAP intra-member-school transfer rule announced for Season 87 retroactively to Season 86. Season 86 eligibility requires case-specific evidence.",
    "transfer_rule_source": "https://tiebreakertimes.com.ph/tbt/uaap-approves-revised-residency-rule-for-member-to-member-collegiate-transferees",
    "last_reviewed": "2027-01-01",
}
season_path.write_text(json.dumps(season, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
