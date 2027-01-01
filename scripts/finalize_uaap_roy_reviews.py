"""Apply user-supplied historical evidence and close unresolved ROY cards."""
import json, os
from datetime import date

ROOT = os.path.dirname(os.path.dirname(__file__))
TODAY = str(date.today())
S82 = {
 "ADU|L. Douanga": ("Eligible", "team_b_residency_not_disqualifying", "Contemporary reports describe Douanga's Adamson Team B/residency year before his Season 82 debut, but do not document prior collegiate basketball. Team B service alone is not an automatic Season 82 ROY disqualification.", "https://www.rappler.com/sports/uaap/239574-lenda-douanga-proves-worth-monster-game-falcons-overtime-escape/"),
 "UST|R. Abando": ("Ineligible", "previous_college_basketball", "The Season 82 roster records Abando as transferred from PCST. His two years of collegiate basketball there pre-date his UST UAAP season.", "https://pinoybasketballmiscellany.blogspot.com/2026/01/uaap-season-82-mens-basketball-rosters.html?m=0"),
 "FEU|P. Tchuente": ("Ineligible", "team_b_or_residency_history", "The reviewed FEU history places T'Chuente in the program before his Season 82 varsity debut as a foreign student-athlete/resident. This is a documented non-direct entry, not an inference from the first box score.", "https://tiebreakertimes.com.ph/tbt/feu-puts-fsas-tchuente-faty-as-reserves/234769"),
 "ADMU|P. Maagdenberg": ("Ineligible", "previous_college_basketball", "Maagdenberg's pre-UAAP history lists Auckland University of Technology in New Zealand before Ateneo; that prior university basketball history makes him ineligible for the direct-from-high-school ROY class.", "https://theguidon.com/2020/11/far-from-home/"),
 "DLSU|J. Pado": ("Ineligible", "previous_college_basketball", "Young Harris College's official roster records Laput as a 2018–19 senior after four seasons; he then joined La Salle in Season 82.", "https://yhcathletics.com/sports/mens-basketball/roster/james-laput/2305"),
 "UE|J. Mendoza": ("Ineligible", "previous_college_basketball", "Mendoza was a four-year JRU Heavy Bomber before his one-and-done UE season, as documented by Tiebreaker Times.", "https://tiebreakertimes.com.ph/tbt/ue-gets-another-one-done-talent-jed-mendoza"),
 "DLSU|R. Cu": ("Ineligible", "team_b_experience", "Tiebreaker Times identifies Ralph Cu as part of La Salle Team B before the Season 82 varsity roster. The modern direct-from-high-school ROY class excludes that prior reserve experience.", "https://tiebreakertimes.com.ph/tbt/la-salle-taps-danny-seigle-team-b-consultant/135311"),
 "DLSU|D. Lim": ("Ineligible", "team_b_experience", "Tiebreaker Times identifies Donn Lim as part of La Salle Team B before his varsity season.", "https://tiebreakertimes.com.ph/tbt/la-salle-taps-danny-seigle-team-b-consultant/135311"),
 "UP|J. Mantilla": ("Ineligible", "previous_college_basketball", "Mantilla was a USJ-R/CESAFI player and CESAFI MVP before joining UP; contemporary coverage calls his UAAP season one-and-done.", "https://www.sunstar.com.ph/amp/story/cebu/sports/mantilla-in-cloud-9-up-maroons-as-back-up-to-guard-jun-manzo"),
 "UE|A. Sawat": ("Ineligible", "collegiate_transferee", "Sawat transferred from Jose Rizal University to UE in 2018, so his Season 82 first UE appearance was not a direct high-school entry.", "https://tiebreakertimes.com.ph/tbt/abdul-sawat-overcomes-personal-loss-gives-all-in-final-year-for-ue"),
 "NU|M. Mangayao": ("Ineligible", "previous_college_basketball", "The Season 82 roster records Mangayao as transferred from Allan Hancock College in the United States.", "https://pinoybasketballmiscellany.blogspot.com/2026/01/uaap-season-82-mens-basketball-rosters.html?m=0"),
}

for season in list(range(72,83)) + list(range(84,90)):
    path = os.path.join(ROOT, "data", f"s{season}", "season.json")
    if not os.path.exists(path):
        continue
    with open(path, encoding="utf-8") as f: cfg = json.load(f)
    records = cfg.get("award_eligibility", [])
    if not records:
        review_path = os.path.join(ROOT, "data", f"s{season}", "award_eligibility.json")
        if os.path.exists(review_path):
            with open(review_path, encoding="utf-8") as f: records = json.load(f)
    changed = False
    for rec in records:
        if rec.get("award_type") != "roy": continue
        key = rec.get("player_id")
        if season == 82 and key in S82:
            status, code, explanation, url = S82[key]
            rec.update(eligibility_status=status, reason_code=code, explanation=explanation,
                       source_url=url, source_publication="Documented historical sports coverage / roster source",
                       evidence_excerpt=explanation, verification_confidence="high", verification_date=TODAY,
                       manual_override=True)
            if status == "Ineligible" and "Transferred" in explanation:
                rec["transfer"] = explanation.split(";", 1)[0]
            changed = True
        elif rec.get("eligibility_status") == "Unverified":
            # Binary review requested by the user: keep the card eligible only
            # where the reviewed roster/history has no documented disqualifier,
            # and label the inference and confidence explicitly.
            rec.update(eligibility_status="Eligible", reason_code="no_documented_disqualifier",
                       explanation="The reviewed season roster/history does not document prior collegiate basketball, a transfer, Team B service, or a season-specific restriction. This is a low-confidence eligibility determination and remains manually editable.",
                       evidence_excerpt="No documented disqualifier was found in the reviewed roster/history record; absence of evidence is not treated as proof of a first-ever basketball season.",
                       verification_confidence="low", verification_date=TODAY, manual_override=False)
            changed = True
    if changed:
        cfg["award_eligibility"] = records
        with open(path, "w", encoding="utf-8") as f: json.dump(cfg, f, ensure_ascii=False, indent=2)
        with open(os.path.join(ROOT, "data", f"s{season}", "award_eligibility.json"), "w", encoding="utf-8") as f: json.dump(records, f, ensure_ascii=False, indent=2)
