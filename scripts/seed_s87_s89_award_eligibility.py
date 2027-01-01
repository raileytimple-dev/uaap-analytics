"""Seed reviewable ROY evidence for UAAP men's Seasons 87–89.

First recorded appearances create review candidates, never automatic eligibility.
Existing junior-to-senior matches and sourced decisions are reused.
"""
import json
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parents[1]
SITE = ROOT / "site/data"
SOURCE = ROOT / "data"
TODAY = "2027-01-01"


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def publication(url):
    host = urlparse(url).netloc.replace("www.", "") if url else ""
    return {"uaap.livestats.ph": "UAAP LiveStats", "tiebreakertimes.com.ph": "Tiebreaker Times",
            "sports.inquirer.net": "Inquirer", "feuadvocate.net": "FEU Advocate",
            "abs-cbn.com": "ABS-CBN Sports", "mb.com.ph": "Manila Bulletin",
            "varsitarian.net": "The Varsitarian", "gmanetwork.com": "GMA News",
            "all-starmagazine.com": "ALL-STAR", "philstar.com": "Philstar"}.get(host, host)


OVERRIDES = {
    87: {
        "FEU|V. Pre": ("Eligible", "official_roy", "Recorded Season 87 Rookie of the Year.",
            "https://tiebreakertimes.com.ph/tbt/kevin-quiambaos-back-to-back-mvp-victory-elevates-uaap-legacy/323147",
            "Veejay Pre clinched the Season 87 Rookie of the Year honor with 50.857 SPs."),
        "ADMU|J. Bahay": ("Eligible", "documented_roy_contender", "Bahay was reported as Pre's closest eligible ROY rival in the Season 87 race.",
            "https://tiebreakertimes.com.ph/tbt/kevin-quiambaos-back-to-back-mvp-victory-elevates-uaap-legacy/323147",
            "The Rookie of the Year award was a tight contest between Pre and Jared Bahay."),
        "FEU|J. Pasaol": ("Eligible", "documented_roy_contender", "Published Season 87 ROY coverage ranked Pasaol behind Pre and Bahay.",
            "https://www.rebanse.ph/uaap-kevin-quiambao-named-mvp-veejay-pre-wins-rookie-of-the-year/",
            "Pre had 50.857 SPs, Bahay 47, and Pasaol 45.143 in the ROY race."),
        "UST|M. Tounkara": ("Ineligible", "disciplinary_disqualification", "A Season 87 ejection and one-game suspension disqualified Tounkara from individual awards; reporting after the season confirmed he remained ineligible.",
            "https://varsitarian.net/sports/general/20250213/uaap-introduces-best-fsa-award-restricting-foreign-players-from-winning-mvp",
            "Tounkara was declared ineligible for any award due to infractions."),
        "UP|Q. Millora-Brown": ("Ineligible", "previous_collegiate_experience", "Millora-Brown played five US college basketball seasons before his one-year UP stint in Season 87.",
            "https://www.philstar.com/campus/sports/2024/08/28/2381182/no-pressure-top-recruit/amp/",
            "He had already played five years in US colleges before joining UP."),
        "FEU|M. Konateh": ("Ineligible", "foreign_school_roy_rule", "The Season 87 ROY rule for foreign student-athletes required prior study at a Philippine high school; Konateh was identified as a product of Peter's Technical Junior and Senior Secondary School in Gambia.",
            "https://tiebreakertimes.com.ph/tbt/sean-chambers-on-konateh-no-one-works-harder-than-mo-after-26-rebound-outing/316219",
            "Peter’s Technical Junior and Senior Secondary School product."),
    },
    88: {
        "UST|C. Akowe": ("Eligible", "official_roy", "Recorded Season 88 Rookie of the Year.",
            "https://mb.com.ph/2025/12/14/janrey-pasaol-becomes-eighth-tamaraw-to-win-uaap-mvp-plum",
            "Akowe took home the Rookie of the Year award in Season 88."),
        "FEU|K. Mongcopa": ("Eligible", "documented_freshman", "Mongcopa made his collegiate debut in Season 88 after FEU-Diliman juniors and an injury layoff.",
            "https://feuadvocate.net/mongcopa-marks-long-awaited-collegiate-debut-from-injury-break/",
            "Mongcopa marked his long-awaited collegiate debut in Season 88."),
        "UP|F. Nnoruka": ("Ineligible", "previous_team_b_experience", "Nnoruka had played on UP's Team B before being promoted to its Season 88 main squad.",
            "https://tiebreakertimes.com.ph/tbt/francis-nnoruka-looks-to-carry-akhueties-legacy-for-up/350593",
            "He was promoted from UP's Team B roster ahead of Season 88."),
        "DLSU|J. Cortez": ("Ineligible", "previous_collegiate_experience", "Cortez played NCAA college basketball at San Beda before transferring to La Salle and serving residency.",
            "https://www.gmanetwork.com/news/sports/basketball/959804/clutch-jacob-cortez-shines-in-uaap-debut-as-la-salle-escapes-adamson/story/",
            "Cortez transferred from San Beda University before his Season 88 UAAP debut."),
        "ADMU|D. Escobar": ("Ineligible", "previous_collegiate_experience", "Escobar played college basketball at Cal State LA before his one-year Ateneo stint.",
            "https://tiebreakertimes.com.ph/tbt/kymani-ladi-dom-escobar-glad-to-experience-bebob-even-for-just-one-year/357902",
            "Escobar came from Cal State LA as a one-and-done recruit."),
        "ADMU|K. Ladi": ("Ineligible", "previous_collegiate_experience", "Ladi played college basketball at Merritt College before his one-year Ateneo stint.",
            "https://tiebreakertimes.com.ph/tbt/kymani-ladi-dom-escobar-glad-to-experience-bebob-even-for-just-one-year/357902",
            "Ladi came from Merritt College as a one-and-done recruit."),
        "ADMU|J. Lazo": ("Ineligible", "previous_collegiate_experience", "Lazo previously played college basketball at Cal State LA before Ateneo Season 88.",
            "https://all-starmagazine.com/athlete/ateneo-blue-eagles-recruit-one-and-done-fil-ams-lazo-escobar/",
            "Lazo wrapped up his senior season at Cal State LA before Ateneo."),
    },
    89: {
        "ADMU|K. Alas": ("Eligible", "official_roy", "Recorded Season 89 Rookie of the Year.",
            "https://www.abs-cbn.com/sports/basketball/2026/12/16/uaap-kieffer-alas-hopes-his-roy-award-a-stepping-stone-for-a-better-2027-1852",
            "Kieffer Alas is the Season 89 Rookie of the Year."),
        "UE|G. Carillo": ("Ineligible", "previous_collegiate_experience", "Carillo played NCAA collegiate basketball for College of Saint Benilde before moving to UE.",
            "https://all-starmagazine.com/athlete/csbs-carillo-transfers-to-ue-red-warriors-eyes-opportunity/",
            "Carillo played in the NCAA for CSB before transferring to UE."),
        "UST|P. Osang": ("Ineligible", "previous_team_b_experience", "Osang had been with UST since 2023 and missed its active FSA slot in Seasons 87 and 88 before his Season 89 debut.",
            "https://varsitarian.net/sports/basketball/20260913/peter-osang-primed-for-uaap-debut-in-season-89-after-two-seasons-on-tigers-sidelines",
            "Osang spent two seasons on UST's sidelines before Season 89."),
        "DLSU|J. Tovera": ("Eligible", "documented_roy_contender", "Tovera was identified as a Season 89 ROY contender and joined La Salle directly from Chino Hills High School.",
            "https://mb.com.ph/2026/09/13/tovera-shines-in-uaap-debut-as-dlsu-escapes-nu-in-thriller",
            "Tovera, an 18-year-old rookie out of Chino Hills High School."),
    },
}

for season in (87, 88, 89):
    data = read(SITE / f"s{season}.json")
    config_path = SOURCE / f"s{season}/season.json"
    config = read(config_path)
    prior = {}
    for number in range(76, season):
        path = SITE / f"s{number}.json"
        if not path.exists():
            continue
        older = read(path)
        for player in older.get("stages", {}).get("season", {}).get("players", []):
            prior[(number, player["id"])] = older
    played = list(data["stages"]["season"]["players"])
    played_ids = {player["id"] for player in played}
    played.extend({"id": pid, "player": profile.get("full_name", pid)}
                  for pid, profile in data.get("player_profiles", {}).items() if pid not in played_ids)
    candidates = data.get("rookie_candidates") or {}
    winner = data.get("awards", {}).get("roy") or {}
    review = read(SOURCE / "uaap_rookie_review.json").get(str(season), {})
    records = []
    for player in played:
        pid = player["id"]
        profile = data.get("player_profiles", {}).get(pid, {})
        linked = {int(n): linked_id for n, linked_id in (profile.get("history_ids") or {}).items()}
        earlier = next(((n, linked.get(n, pid), prior[(n, linked.get(n, pid))])
                        for n in range(76, season) if (n, linked.get(n, pid)) in prior), None)
        first_year = profile.get("year") == "1st year"
        if not (first_year or pid in candidates or pid in review or pid == winner.get("id")
                or (pid in played_ids and not earlier)):
            continue
        candidate = candidates.get(pid, {})
        decision = review.get(pid, {})
        status, code, explanation, url, excerpt = (
            "Unverified", "awaiting_historical_review",
            "First recorded UAAP men's season or listed first-year player; the available evidence does not establish every ROY restriction.",
            "", "")
        if earlier:
            number, old_id, older = earlier
            status, code = "Ineligible", "previous_uaap_senior_play"
            explanation = f"A linked UAAP men's box-score appearance exists in Season {number}; this was not the player's first senior season."
            url = (older.get("meta", {}).get("sources") or [older.get("meta", {}).get("reference_url", "")])[0]
            excerpt = f"Linked player ID {old_id} has a Season {number} senior appearance."
        elif candidate.get("confirmed"):
            status, code = "Eligible", candidate.get("basis", "documented_rookie")
            explanation = ("A matched UAAP juniors appearance and the season's existing rookie audit support a first-year seniors pathway."
                           if code == "uaap_juniors" else "A sourced high-school pathway supports ROY eligibility in the existing rookie audit.")
            url = candidate.get("source", "")
            excerpt = candidate.get("previous_school", "")
        elif decision.get("eligible") is False and decision.get("source"):
            status, code = "Ineligible", decision.get("basis", "documented_restriction")
            explanation = decision.get("reason", "A sourced review decision excludes this player from the ROY race.")
            url = decision["source"]
            excerpt = ""
        if pid in OVERRIDES.get(season, {}):
            status, code, explanation, url, excerpt = OVERRIDES[season][pid]
        name = profile.get("full_name") or player.get("player") or pid
        team = data["teams"][pid.split("|")[0]]
        records.append({"player_id": pid, "season": season, "award_type": "roy",
            "eligibility_status": status, "reason_code": code, "explanation": explanation,
            "source_url": url, "source_publication": publication(url), "evidence_excerpt": excerpt,
            "verification_confidence": "high" if status != "Unverified" else "low",
            "verification_date": TODAY, "manual_override": False,
            "search_query": f"why didn't {name} win Rookie of the Year UAAP Season {season} {team} eligibility freshman transfer previous college Team B suspension residency"})
        if season == 87 and pid == "FEU|M. Konateh":
            records[-1]["rule_source_url"] = "https://sports.inquirer.net/607439/new-uaap-award-ensures-only-locals-win-mvp-honors"
    config["award_eligibility"] = records
    if season == 87:
        config.setdefault("award_disqualifications", {})["UST|M. Tounkara"] = {
            "reason": "Season 87 ejection and suspension disqualified Tounkara from individual awards.",
            "source": "https://varsitarian.net/sports/general/20250213/uaap-introduces-best-fsa-award-restricting-foreign-players-from-winning-mvp",
            "source_label": "The Varsitarian",
        }
    config["award_eligibility_rules"] = {
        "season": season,
        "basis": "First senior appearance alone does not prove ROY eligibility. Prior collegiate basketball, Team B experience, residency and disciplinary rulings require season-specific review. Unverified candidates remain unresolved.",
        "roy_rule_source": "https://tiebreakertimes.com.ph/tbt/tamayo-abarrientos-phillips-figure-in-three-way-uaap-roy-race",
        "team_b_rule_source": "https://www.dugout.ph/2015/11/caracut-takes-rookie-of-year-award.html",
        "transfer_rule_note": "The intra-member-school transfer eligibility deduction announced for Season 87 concerns playing years; it does not by itself decide ROY status.",
        "transfer_rule_source": "https://tiebreakertimes.com.ph/tbt/uaap-approves-revised-residency-rule-for-member-to-member-collegiate-transferees",
        "last_reviewed": TODAY,
    }
    config_path.write_text(json.dumps(config, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Season {season}: {len(records)} review candidates")
