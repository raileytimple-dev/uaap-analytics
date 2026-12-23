"""UAAP boys' profiles and evidence-based men's rookie cohorts.

The boys' (U19) competition is distinct from the U16 tournament, including
the Season 87 feed confusingly labelled 'juniors'. Never combine their stats.
"""
import csv
import json
import re
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "data"


def read_json(path, default=None):
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else (default or {})


def roster(folder):
    path = ROOT / folder / "player_game_stats.csv"
    if not path.exists():
        return {}
    people = {}
    with path.open(encoding="utf-8", newline="") as handle:
        for row in csv.DictReader(handle):
            if row["dnp"].lower() in ("true", "1"):
                continue
            people.setdefault(f"{row['team']}|{row['player']}", row)
    return people


def name_key(name):
    name = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]", "", name.lower())


def junior_profiles(key, pgs, config):
    # Link repeated box-score identities only with the same school and jersey.
    # Transfers and aliases require an explicit profile override.
    season = int(re.search(r"\d+", key).group())
    other = {n: roster(f"uaap{n}j") for n in (87, 88) if n != season}
    profiles = {}
    for (team, player), rows in pgs.groupby(["team", "player"]):
        pid = f"{team}|{player}"
        jersey = str(rows.iloc[0]["jersey"]).removesuffix(".0")
        profiles[pid] = {"history_ids": {str(season): pid}}
        for n, people in other.items():
            if pid in people and people[pid]["jersey"].removesuffix(".0") == jersey:
                profiles[pid]["history_ids"][str(n)] = pid
        profiles[pid].update(config.get("profile_overrides", {}).get(pid, {}))
    return profiles


def senior_rookies(season, profiles, pgs, config):
    previous = season - 1
    juniors = roster(f"uaap{previous}j")
    names = read_json(ROOT / "uaap_player_names.json")
    ncaa_names = read_json(ROOT / "ncaa_player_names.json")
    prior_names, prior_ids = set(), set()
    for n in range(84, season):
        for pid in roster(f"s{n}"):
            prior_ids.add((n, pid))
            full = names.get(str(n), {}).get(pid)
            if full:
                prior_names.add(name_key(full))
    for n in (100, 101, 102):
        # NCAA 100 precedes UAAP 88; NCAA 101 precedes UAAP 89.
        if n >= season + 13:
            continue
        folder = f"ncaa{n}m"
        for pid in roster(folder):
            entry = ncaa_names.get(folder, {}).get(pid)
            full = entry if isinstance(entry, str) else (entry or {}).get("full_name")
            if full:
                prior_names.add(name_key(full))
    decisions = read_json(ROOT / "uaap_rookie_review.json").get(str(season), {})
    candidates = {}
    excluded = set(config.get("rookie_eligibility", {}).get("exclude", []))
    for pid, profile in profiles.items():
        first_year = profile.get("year") == "1st year"
        if not first_year and pid not in decisions:
            continue
        full = profile.get("full_name", "")
        linked_ids = {int(n): value for n, value in profile.get("history_ids", {}).items()}
        has_prior = name_key(full) in prior_names or any(
            (n, linked_ids.get(n, pid)) in prior_ids for n in range(84, season))
        limited = profile.get("one_and_done_source") or profile.get("final_eligible_season", {}).get("label") == "Two-and-through"
        decision = decisions.get(pid)
        if has_prior or limited or pid in excluded or (decision and not decision.get("eligible")):
            excluded.add(pid)
            continue
        if decision:
            if decision.get("basis") not in ("uaap_juniors", "local_high_school", "overseas_high_school", "official_award") or not decision.get("source"):
                raise ValueError(f"Unsupported rookie evidence: {season} {pid}")
            candidates[pid] = {**decision, "confirmed": True}
            continue
        matches = [(junior_id, row) for junior_id, row in juniors.items()
                   if name_key(row["player"]) == name_key(pid.split("|", 1)[1])]
        if len(matches) == 1:
            junior_id, row = matches[0]
            candidates[pid] = {"confirmed": True, "basis": "uaap_juniors",
                "previous_school": f"{row['team']} · UAAP Season {previous} juniors",
                "junior_id": junior_id, "junior_season": f"uaap{previous}j",
                "source": f"https://uaap.livestats.ph/tournaments/uaap-season-{previous}-boys-basketball?game_id={row['game_id']}"}
        else:
            candidates[pid] = {"confirmed": False, "basis": "unverified", "evidence": "needs_verification",
                "reason": "High-school pathway and absence of prior college/senior-league play need verification."}
    return candidates, {"mode": "verified_high_school", "exclude": sorted(excluded),
        "description": f"Rookies enter UAAP men's basketball from local or overseas high school, with no prior college or senior-league play. Season {previous} juniors appearances support the Season {season} cohort; prior seniors, college transfers and unverified newcomers are excluded.",
        "source": f"https://uaap.livestats.ph/tournaments/uaap-season-{previous}-boys-basketball"}
