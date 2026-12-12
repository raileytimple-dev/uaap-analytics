import hashlib
import json
import re
import unicodedata
from collections import Counter, defaultdict
from datetime import date
from difflib import SequenceMatcher
from pathlib import Path


ROOT = Path(__file__).parent
REPO = ROOT.parent.parent
SEASONS = range(84, 90)
OPENINGS = {
    84: ("2022-03-26", "https://www.ust.edu.ph/wp-content/uploads/2022/03/CI43-UAAP-Season-84.pdf"),
    85: ("2022-10-01", "https://www.ust.edu.ph/wp-content/uploads/2022/09/CI16-UAAP-Season-85-Kick-Off-Ceremonies.pdf"),
    86: ("2023-09-30", "https://www.ust.edu.ph/wp-content/uploads/2023/09/CI10-UAAP-Season-86-Kickoff-Activities.pdf"),
    87: ("2024-09-07", "https://www.ust.edu.ph/wp-content/uploads/2024/09/CI04-UAAP-Season-87-Kickoff-Activities.pdf"),
    88: ("2025-09-19", "https://www.ust.edu.ph/uaap-season-88-ignites-with-high-energy-music-and-lights-showcase-at-ust/"),
    89: ("2026-09-12", "https://www.youtube.com/watch?v=IIOjzxnZwdY"),
}
PRIMARY = {"UAAP LiveStats", "University of the East", "FIBA", "Previous university", "B.LEAGUE",
           "EASL", "The Varsitarian (UST)"}
PUBLISHED = {"Wikipedia", "Pinoy Basketball Miscellany", "Ligang Pinoy", "PhilSports",
             "Tiebreaker Times", "Sportsmetric", "The Varsitarian", "RealGM", "Global Sports Archive"}
UNIVERSITIES = {
    "ADU": "Adamson University", "ADMU": "Ateneo de Manila University",
    "DLSU": "De La Salle University", "FEU": "Far Eastern University",
    "NU": "National University", "UE": "University of the East",
    "UP": "University of the Philippines", "UST": "University of Santo Tomas",
}
LEVELS = ("Confirmed", "Corroborated", "Inferred", "Conflicting", "Unverified")
FIELDS = {
    "name": "Player name", "team": "Team", "number": "Jersey number", "position": "Position",
    "height": "Season-specific height", "dob": "Date of birth", "age": "Age at season opening",
    "academic": "Academic year classification", "listed_year": "Published roster year",
    "timeline": "Enrollment timeline", "experience": "Collegiate playing season",
    "debut": "Men’s UAAP debut", "previous": "Previous college",
    "transfer": "Transfer history", "played": "Seasons played",
    "missed": "Seasons missed", "remaining": "Remaining eligibility after season",
    "pathway": "Eligibility pathway", "type": "Player type",
}


def read(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def fold(value):
    return "".join(c for c in unicodedata.normalize("NFKD", str(value).lower())
                   if not unicodedata.combining(c))


def dedup(items):
    return list(dict.fromkeys(x for x in items if x))


def clean(value):
    value = re.sub(r"\s*\((?:c|captain|fsa|r)\)\s*$|\s*\*+$", "", str(value), flags=re.I)
    return " ".join(value.split())


def tokens(name, drop_nickname=False):
    if drop_nickname:
        name = re.sub(r'["“][^"”]+["”]', " ", name)
    bits = re.findall(r"[a-z0-9]+", fold(clean(name)).replace("'", ""))
    while bits and bits[-1] in {"jr", "sr", "ii", "iii", "iv"}:
        bits.pop()
    return bits


def signature(name):
    return "".join(tokens(name, True))


def is_short(name):
    return bool(re.match(r"^[A-Z](?:[A-Z])?\.\s", name)) or len(tokens(name)) < 2


def normalize_number(value):
    value = str(value).strip()
    return value if re.fullmatch(r"\d{1,2}", value) else ""


def normalize_height(value):
    value = str(value).strip()
    match = re.match(r"""^([4-7])\s*['’′-]\s*(1[01]|[0-9])(?!\d)""", value)
    return f"{match[1]}′{match[2]}″" if match else ""


def normalize_position(value):
    value = str(value).strip().upper().replace(" ", "").replace("-", "/")
    return value if re.fullmatch(r"(?:[PS]G|[SP]F|[GFC])(?:/(?:[PS]G|[SP]F|[GFC]))?", value) else ""


def normalize_year(value):
    if str(value).strip().upper() == "GS":
        return "Graduate student (GS)"
    match = re.match(r"^([1-9])(?:st|nd|rd|th)?(?: year)?$", str(value).strip(), re.I)
    if not match:
        return ""
    n = int(match[1])
    return f"{n}{('st', 'nd', 'rd')[n - 1] if n <= 3 else 'th'} year"


def publisher_name(source):
    if "tiebreakertimes.com" in source:
        return "Tiebreaker Times"
    if "varsitarian.net" in source:
        return "The Varsitarian"
    if "wikipedia.org" in source:
        return "Wikipedia"
    return source.split("/")[2] if source.startswith("http") else "Project records"


def link_list(*args):
    return dedup(x for arg in args for x in (arg if isinstance(arg, list) else [arg]) if x)


def evidence(value="", status="Unverified", links=(), note=""):
    return {"value": value, "status": status, "sources": dedup(links), "note": note}


def candidate(value, publisher, source, note=""):
    return {"value": value, "publisher": publisher, "source": source, "note": note}


def resolve(values, note="", collapse=None):
    values = [v for v in values if v["value"] != "" and v["value"] is not None]
    if not values:
        return evidence(note=note)
    group = defaultdict(list)
    for data in values:
        group[collapse(data["value"]) if collapse else data["value"]].append(data)
    sources = dedup(v["source"] for v in values)
    remarks = " ".join(dedup([note, *[v["note"] for v in values]]))
    if len(group) > 1:
        parts = [f"{value} ({', '.join(dedup(v['publisher'] for v in sourced))})"
                 for value, sourced in group.items()]
        return evidence(" | ".join(str(value) for value in group), "Conflicting", sources,
                        " ".join(dedup([remarks, "Sources list " + " / ".join(parts) + "."])))
    primary = [v for v in values if v["publisher"] in PRIMARY]
    publishers = {v["publisher"] for v in values if v["publisher"] in PUBLISHED}
    # A translated/derived project value and Wikipedia don't corroborate a roster by themselves.
    secondary = publishers - {"Wikipedia", "Sportsmetric"}
    status = "Confirmed" if primary else "Corroborated" if len(secondary) >= 2 else "Unverified"
    return evidence((primary or values)[0]["value"], status, sources, remarks)


def wiki(season):
    if season == 84:
        return "https://en.wikipedia.org/wiki/UAAP_Season_84_men%27s_basketball_tournament"
    return f"https://en.wikipedia.org/wiki/UAAP_Season_{season}_basketball_tournaments"


database = {s: read(REPO / f"site/data/s{s}.json") for s in SEASONS}
observations = read(ROOT / "roster-observations.json")
careers = read(REPO / "data/uaap_careers.json")
cases = read(ROOT / "cases.json")
births = read(ROOT / "birth-dates.json")
local = "site/data/s{season}.json"
records = {}
log_matches = defaultdict(list)
review = []


def alias_id(season, key):
    team = key.split("|", 1)[0]
    alias = database[season].get("player_aliases", {}).get(key)
    return f"{team}|{alias}" if alias else key


def obtain(season, key):
    key = alias_id(season, key)
    index = (season, key)
    if index not in records:
        team, short = key.split("|", 1)
        records[index] = {
            "season": season, "key": key, "team": team, "short": short, "profile": {},
            "appearances": {}, "listed": [], "observations": [], "fsa": None, "names": [short],
            "notes": [], "identity_sources": [], "missed": None,
        }
    return records[index]


for s, data in database.items():
    for key, profile in data["player_profiles"].items():
        row = obtain(s, key)
        row["profile"].update(profile)
        if profile.get("full_name"):
            row["names"].append(clean(profile["full_name"]))
    for stage in data["stages"].values():
        for stats in stage["players"]:
            row = obtain(s, stats["id"])
            if stats.get("fsa") or row["fsa"] is None:
                row["fsa"] = stats.get("fsa")
            if stats.get("jersey") is not None:
                row.setdefault("numbers", set()).add(normalize_number(stats["jersey"]))
    stages = {str(g["game_id"]): str(g["stage"]) for g in data["games"]}
    for game, box in data["box_scores"].items():
        for team, players in box.items():
            if team not in data["teams"] or not isinstance(players, list):
                continue
            for player in players:
                short = player.get("player")
                if not short or short.lower() in {"team", "team/coach", "totals"}:
                    continue
                row = obtain(s, f"{team}|{short}")
                number = normalize_number(player.get("jersey"))
                if number:
                    row.setdefault("numbers", set()).add(number)
                if not player.get("dnp", False) and (
                    player.get("seconds") or player.get("starter") or
                    any(player.get(k) for k in ("pts", "reb", "ast", "pf", "tov", "stl", "blk", "fga"))
                ):
                    row["appearances"][game] = stages.get(game, "game")
    for team, players in data.get("published_roster", {}).get("teams", {}).items():
        for player in players:
            short = player.get("short_name", player.get("player", ""))
            if not short:
                continue
            row = obtain(s, f"{team}|{short}")
            row["listed"].append(player)
            if player.get("name"):
                row["names"].append(clean(player["name"]))


def possible_numbers(row):
    return ({normalize_number(row["profile"].get("jersey"))} | row.get("numbers", set()) |
            {normalize_number(o["number"]) for o in row["observations"]}) - {""}


def scoring(name, number, row):
    given = tokens(name)
    base = tokens(name, True)
    if len(base) < 2:
        return 0
    score = 0
    number_agrees = number and number in possible_numbers(row)
    for other in row["names"]:
        alternate = tokens(other, True)
        if len(alternate) < 2:
            continue
        if given == alternate or base == alternate or "".join(base) == "".join(alternate):
            score = max(score, 120 if min(len(base[0]), len(alternate[0])) > 1 else 112)
            continue
        if base[-1] != alternate[-1]:
            surname = SequenceMatcher(None, base[-1], alternate[-1]).ratio()
            if not number_agrees or surname < 0.79 or len(base[-1]) < 4:
                continue
            if given[0][0] == alternate[0][0]:
                score = max(score, 90)
            if set(given[:-1]) & set(alternate[:-1]):
                score = max(score, 100)
            continue
        full_overlap = (set(given[:-1]) & set(alternate[:-1])) - {t for t in given if len(t) == 1}
        if full_overlap:
            score = max(score, 107 if number_agrees else 100)
        initials = {t[0] for t in given[:-1]} & {t[0] for t in alternate[:-1]}
        if initials:
            score = max(score, 103 if number_agrees else 89)
        elif number_agrees:
            score = max(score, 87)
    return score


def attach(row, observation):
    row["observations"].append(observation)
    row["names"].append(clean(observation["name"]))
    if observation["publisher"] == "UAAP LiveStats":
        minutes = observation["minutes"]
        if re.fullmatch(r"\d{1,2}:\d{2}", minutes) and minutes not in {"00:00", "0:00"}:
            log_matches[(row["season"], row["key"])].append(observation["source"])


def rank_observation(observation):
    priority = {"Pinoy Basketball Miscellany": 1, "University of the East": 2, "PhilSports": 3,
                "Tiebreaker Times": 4, "Wikipedia": 5, "Ligang Pinoy": 6,
                "UAAP LiveStats": 7, "Sportsmetric": 8}
    return priority[observation["publisher"]]


current = [o for o in observations if o["season"] in SEASONS]
for obs in sorted(current, key=rank_observation):
    season, team, name = obs["season"], obs["team"], clean(obs["name"])
    if season == 89 and team == "NU" and signature(name) in {"carlalfanta", "carlmaxialfanta"}:
        attach(records[(89, "NU|M. Alfanta")], obs)
        continue
    if season == 87 and team == "UST" and signature(name) == "collinsakowe":
        review.append([87, team, name, obs["publisher"], obs["source"],
                       "Excluded from men’s coverage. Played for NU’s boys’ team in S87.",
                       "https://varsitarian.net/sports/basketball/20250623/ex-uaap-boys-mvp-collins-akowe-transfers-to-ust"])
        continue
    short_key = alias_id(season, f"{team}|{name}")
    if (season, short_key) in records and is_short(name):
        attach(records[(season, short_key)], obs)
        continue
    candidates = sorted(((scoring(name, normalize_number(obs["number"]), row), row["key"], row)
                         for row in records.values() if row["season"] == season and row["team"] == team),
                        reverse=True)
    lead = candidates[0] if candidates else (0, "", None)
    margin = lead[0] - (candidates[1][0] if len(candidates) > 1 else 0)
    if lead[0] >= 87 and margin >= 4:
        attach(lead[2], obs)
        continue
    if (lead[0] >= 80 or is_short(name)) and obs["publisher"] != "UAAP LiveStats":
        review.append([season, team, name, obs["publisher"], obs["source"],
                       "Ambiguous roster match" if lead[0] else "Abbreviated name without a safe identity match",
                       ", ".join(item[1] for item in candidates[:4] if item[0] >= 80)])
        continue
    attach(obtain(season, short_key), obs)


parent = {key: key for key in records}


def root(key):
    if parent[key] != key:
        parent[key] = root(parent[key])
    return parent[key]


def union(a, b):
    a, b = root(a), root(b)
    if a != b:
        parent[max(a, b)] = min(a, b)


def matching_keys(key):
    return [(s, alias_id(s, key)) for s in SEASONS if (s, alias_id(s, key)) in records]


def add_career_row(season, team, ident, full_name, source, content, status, label):
    existing = [i for i in matching_keys(ident) if i[0] == season]
    if not existing:
        existing = [(season, f"{team}|{ident.split('|', 1)[1]}")]
        row = obtain(*existing[0])
        parent.setdefault(existing[0], existing[0])
    else:
        row = records[existing[0]]
    row["names"].append(full_name)
    row["missed"] = evidence(content, status, [source], label)
    return existing[0]


for idx, row in list(records.items()):
    for hs, hk in row["profile"].get("history_ids", {}).items():
        hs = int(hs)
        other = (hs, alias_id(hs, hk)) if hs in SEASONS else None
        if other in parent:
            union(idx, other)

aliases = {
    "DLSU|R. Gonzales": ["DLSU|R. Cortez"],
    "UE|J. Abate": ["UST|J. Abate"],
    "NU|J. Crisostomo": ["NU|Jesse Crisostomo", "NU|Jesse Mari Terrence Crisostomo"],
}
for career in careers:
    key = career["id"]
    keys = matching_keys(key)
    for season, alias in career.get("ids", {}).items():
        s = int(season)
        if s in SEASONS and (s, alias_id(s, alias)) in records:
            keys.append((s, alias_id(s, alias)))
    name = career.get("full_name", "")
    for s, move in career.get("transfers", {}).items():
        s = int(s)
        source = move.get("source", career.get("source", ""))
        keys.append(add_career_row(s, move["team"], key, name, source, "Transfer residency",
                                   "Inferred", "Transfer is documented. Clearance and eligibility deductions require individual confirmation."))
    for s, note in career.get("notes", {}).items():
        s = int(s)
        if s not in SEASONS:
            continue
        source = note.get("source", career.get("source", ""))
        keys.append(add_career_row(s, note["team"], key, name, source, note["text"],
                                   "Inferred" if source else "Unverified", "Project history cross-reference."))
    for idx in set(keys):
        if name:
            records[idx]["names"].append(name)
        if career.get("source"):
            records[idx]["identity_sources"].append(career["source"])
        union(keys[0], idx)

case_indices = {}
for key, case in cases.items():
    keys = matching_keys(key)
    for alias in aliases.get(key, []):
        keys.extend(matching_keys(alias))
    if not keys:
        review.append(["", key.split("|")[0], case["name"], "Individual research",
                       case["sources"][0], "Case did not match a dataset record", key])
        continue
    for season, details in case.get("seasons", {}).items():
        s = int(season)
        if details.get("absence"):
            team = details["team"]
            matching = next((idx[1] for idx in keys if idx[0] == s and idx[1].startswith(team + "|")), None)
            if matching:
                row = records[(s, matching)]
                row["missed"] = evidence(details["absence"], "Corroborated" if len(case["sources"]) >= 2 else "Inferred",
                                         case["sources"], "Documented player history.")
            else:
                keys.append(add_career_row(s, team, key, case["name"], case["sources"][0],
                                           details["absence"], "Corroborated" if len(case["sources"]) >= 2 else "Inferred",
                                           "Documented player history."))
    for idx in keys:
        union(keys[0], idx)
    case_indices[key] = keys[0]

exact_groups = defaultdict(set)
for idx, row in records.items():
    for name in set(row["names"]):
        if name and not is_short(name):
            exact_groups[signature(name)].add(idx)
for name, indices in exact_groups.items():
    indexed = defaultdict(set)
    for index in indices:
        indexed[index[0]].add(root(index))
    if all(len(group) == 1 for group in indexed.values()):
        first = min(indices)
        for idx in indices:
            union(first, idx)
    else:
        existing_roots = {root(idx) for idx in indices}
        for left in sorted(existing_roots):
            left_rows = [idx for idx in indices if root(idx) == left]
            for right in sorted(existing_roots):
                right_rows = [idx for idx in indices if root(idx) == right]
                if not right_rows or not left_rows or left >= right:
                    continue
                if any(a[0] == b[0] and a[1].split("|")[0] == b[1].split("|")[0]
                       for a in left_rows for b in right_rows):
                    union(left, right)


entities = defaultdict(list)
for idx, row in records.items():
    entities[root(idx)].append(row)
case_by_root = {root(idx): cases[key] for key, idx in case_indices.items()}
career_by_root = defaultdict(list)
for career in careers:
    keys = matching_keys(career["id"])
    if keys:
        career_by_root[root(keys[0])].append(career)


def name_rank(text):
    t = tokens(text, True)
    return (len(t), sum(len(x) > 1 for x in t), sum(len(s) for s in t), text)


def choose_name(group, case):
    if case:
        return case["name"]
    votes = Counter()
    for row in group:
        votes.update({clean(v) for v in row["names"] if v and not is_short(v)})
    if not votes:
        return sorted(row["short"] for row in group)[0]
    return max(votes, key=lambda n: (
        0 if all(len(t) < 2 for t in tokens(n)) else 1,
        min(name_rank(n)[0], 5), votes[n], name_rank(n)[1:]
    ))


def observed_values(rows, selector, cleaner=lambda x: x):
    return [candidate(cleaner(o[selector]), o["publisher"], o["source"])
            for o in rows if cleaner(o[selector]) != ""]


def similar_names(first, second):
    a, b = tokens(first, True), tokens(second, True)
    connectors = {"de", "del", "dela", "la", "van", "von", "du", "dos", "and"}
    if len(a) < 2 or len(b) < 2 or a[-1] != b[-1]:
        return False
    surname_starts = {("gomez", "de", "liano"), ("cruz", "dumont")}
    a_given = next((a[:-len(s)] for s in surname_starts if tuple(a[-len(s):]) == s), a[:-1])
    b_given = next((b[:-len(s)] for s in surname_starts if tuple(b[-len(s):]) == s), b[:-1])
    names = (set(a_given) & set(b_given)) - connectors
    return any(len(n) > 1 for n in names)


def explicit(case, pair, note=""):
    return evidence(pair[0], pair[1], case["sources"], note)


def previous_observations(obs):
    candidates = []
    for o in obs:
        found = re.search(r"\btrans(?:ferred)?\s+from\s+(.+)", o["school"], re.I)
        if found and not re.search(r"\b(?:HS|High School|Academy)\b", found[1], re.I):
            candidates.append(candidate(found[1], o["publisher"], o["source"], "Transfer origin as published."))
    return candidates


def grouped_seasons(group):
    seasons = defaultdict(list)
    for row in group:
        seasons[row["season"]].append(row)
    for season, items in seasons.items():
        items.sort(key=lambda r: (len(r["appearances"]), bool(r["profile"]), len(r["observations"])), reverse=True)
        yield season, items


result = []
historical = []
for identity, group in sorted(entities.items()):
    case = case_by_root.get(identity, {})
    name = choose_name(group, case)
    aliases_full = {p for row in group for p in row["names"] if p and not is_short(p)}
    full_signatures = {signature(a) for a in aliases_full}
    player_id = "UAAP-" + hashlib.sha256(f"{identity[0]}|{identity[1]}".encode("utf-8")).hexdigest()[:12].upper()
    all_obs = [o for row in group for o in row["observations"]]
    game_seasons = sorted({row["season"] for row in group if row["appearances"]})
    game_team = {row["season"]: row["team"] for row in group if row["appearances"]}
    player_sources = dedup(o["source"] for o in all_obs if not is_short(o["name"]))
    relevant = {r["team"] for r in group}
    for c in career_by_root[identity]:
        relevant.update(i.split("|")[0] for i in c.get("ids", {}).values())
    old_matches = [o for o in observations if o["season"] < 84 and o["team"] in relevant and
                   not is_short(o["name"]) and (signature(o["name"]) in full_signatures or
                                                similar_names(o["name"], name))]
    for o in old_matches:
        if signature(o["name"]) not in full_signatures and not any(
            signature(a) == signature(o["name"]) or
            (len(tokens(a, True)[0]) > 1 and similar_names(a, o["name"])) for a in aliases_full
        ):
            continue
        historical.append([player_id, name, o["season"], o["team"], o["name"], o["number"],
                           normalize_year(o["year"]), o["source"],
                           "Archive listing; game participation and exact debut require separate evidence."])
    history = [h for h in historical if h[0] == player_id]
    old_seasons = sorted({h[2] for h in history})
    historic_play = case.get("historic_play", [])
    if not historic_play and case.get("debut") and case["debut"][0] < 84:
        historic_play = [case["debut"][0]]
    if name == "CJ Cansino":
        historic_play = [81, 82]
    if name == "Donn Spencer Lim":
        historic_play = [82]
    game_links = dedup([local.format(season=s) for s in game_seasons] + case.get("sources", []) +
                       [u for row in group for u in log_matches[(row["season"], row["key"])][:1]])
    born = [b for b in births if signature(b["name"]) in full_signatures or
            any(similar_names(b["name"], a) for a in aliases_full)]
    birth = resolve([candidate(b["dob"], b.get("publisher", "FIBA"), b["url"]) for b in born])
    if birth["status"] == "Unverified" and born:
        birth["note"] = "One secondary source. Age is withheld pending independent confirmation."
    transfer_history = []
    transfer_sources = []
    prior = None
    for s in game_seasons:
        current_team = game_team[s]
        if prior and prior[1] != current_team:
            transfer_history.append(f"{prior[1]} (S{prior[0]}) → {current_team} (S{s})")
            transfer_sources.extend([local.format(season=prior[0]), local.format(season=s)])
        prior = (s, current_team)
    for c in career_by_root[identity]:
        for s, move in c.get("transfers", {}).items():
            transfer_history.append(f"S{s}: residency at {move['team']}")
            transfer_sources.append(move.get("source", c.get("source", "")))
    if case.get("previous"):
        transfer_sources.extend(case["sources"])
    misses = [(r["season"], r["missed"]) for r in group if r["missed"] and not r["appearances"]]
    if game_seasons:
        cycle_seasons = set(range(min(game_seasons), max(game_seasons) + 1))
    else:
        cycle_seasons = set()
    for s in sorted(cycle_seasons - set(game_seasons) - {s for s, _ in misses}):
        misses.append((s, evidence("No appearance found; reason unknown", "Unverified",
                                   [local.format(season=s)], "The available data may omit appearances.")))
    for season, items in sorted(grouped_seasons(group), key=lambda entry: entry[0]):
        first = items[0]
        team = first["team"]
        obs = [o for row in items for o in row["observations"] if row["team"] == team]
        details = case.get("seasons", {}).get(str(season), {})
        project = local.format(season=season)
        fields = {field: evidence() for field in FIELDS}
        game_logs = dedup(log_matches[(season, first["key"])])
        source_list = dedup(o["source"] for o in obs if o["publisher"] != "UAAP LiveStats")
        aliases_here = sorted({clean(o["name"]) for o in obs if not is_short(o["name"])}, key=name_rank, reverse=True)
        named = [o for o in obs if not is_short(o["name"]) and similar_names(o["name"], name)]
        if not named and aliases_here:
            named = [o for o in obs if o["name"] == aliases_here[0]]
        name_status = resolve([candidate(name, o["publisher"], o["source"]) for o in named])
        fields["name"] = evidence(name, name_status["status"], link_list(name_status["sources"], case.get("sources", []), project),
                                  "Listed forms: " + " / ".join(aliases_here) if aliases_here else
                                  "Full expansion unavailable locally." if is_short(name) else "Standardized across linked seasons.")
        if details.get("historical_name"):
            fields["name"]["note"] = f"Listed in this season as {details['historical_name']}. {fields['name']['note']}"
        if case.get("name") and case.get("remarks") and name == "Raven Gonzales":
            fields["name"]["status"] = "Confirmed"
        same_team = [row for row in items if row["team"] == team]
        other_teams = sorted({row["team"] for row in items if row["team"] != team})
        team_values = [candidate(team, o["publisher"], o["source"]) for o in obs]
        if other_teams:
            team_values.extend(candidate(t, "Other published association", project) for t in other_teams)
        fields["team"] = resolve(team_values) if team_values else evidence(team, "Inferred", [project], "Project team association.")
        if fields["team"]["status"] == "Unverified" and first["appearances"]:
            fields["team"].update(status="Inferred", note="Appeared for this team in the project’s transcribed box scores.")
        official_numbers = observed_values(obs, "number", normalize_number)
        local_numbers = sorted({n for row in same_team for n in row.get("numbers", set()) if n})
        if not local_numbers:
            local_numbers = dedup(normalize_number(row["profile"].get("jersey")) for row in same_team)
        source_numbers = {v["value"] for v in official_numbers if v["publisher"] == "UAAP LiveStats"}
        if source_numbers:
            official_numbers = [v for v in official_numbers if v["publisher"] == "UAAP LiveStats" and
                                v["source"] in game_logs[:6]] + [
                v for v in official_numbers if v["publisher"] != "UAAP LiveStats"
            ] + [next(v for v in official_numbers if v["value"] == n and v["publisher"] == "UAAP LiveStats")
                 for n in sorted(source_numbers)]
        fields["number"] = resolve(official_numbers + [candidate(n, "Project box scores", project) for n in local_numbers])
        if fields["number"]["status"] == "Unverified" and local_numbers and first["appearances"]:
            fields["number"]["status"] = "Inferred"
            fields["number"]["note"] = "Jersey in the project’s transcribed game sheets."
        positions = observed_values(obs, "position", normalize_position)
        fields["position"] = resolve(positions)
        if not positions and season < 89:
            local_position = normalize_position(first["profile"].get("position"))
            if local_position:
                fields["position"] = evidence(local_position, "Unverified", [project], "Project profile; original position source was not linked to this player-season.")
        heights = observed_values(obs, "height", normalize_height)
        if details.get("height"):
            height, certainty = details["height"]
            heights.insert(0, candidate(height, "The Varsitarian (UST)" if certainty == "Confirmed" else "The Varsitarian",
                                       case["sources"][-1 if season == 89 else 0]))
        fields["height"] = resolve(heights, "Height is roster-listed for this season.")
        fields["dob"] = birth
        fields["age"] = evidence(note="Requires a confirmed or corroborated full birth date.")
        if birth["status"] in {"Confirmed", "Corroborated"} and birth["value"]:
            bdate = date.fromisoformat(birth["value"])
            opening = date.fromisoformat(OPENINGS[season][0])
            age = opening.year - bdate.year - ((opening.month, opening.day) < (bdate.month, bdate.day))
            fields["age"] = evidence(age, "Inferred", link_list(birth["sources"], OPENINGS[season][1]),
                                     "Completed years on the published league opening date.")
        fields["academic"] = explicit(case, details["academic"]) if details.get("academic") else evidence(
            note="Academic standing requires enrollment or an explicit source.")
        year_values = observed_values(obs, "year", normalize_year)
        fields["listed_year"] = resolve(year_values, "Published YR. The roster’s definition is usually unspecified.")
        if details.get("listed_year"):
            fields["listed_year"] = explicit(case, details["listed_year"], "Published athletic label.")
        if details.get("timeline"):
            fields["timeline"] = evidence(details["timeline"], "Inferred", case["sources"],
                                          "Enrollment timeline supplied by the project owner. Includes documented residency.")
        if case.get("years", {}).get(str(season)):
            fields["experience"] = evidence(case["years"][str(season)], "Inferred", case["sources"],
                                            "Includes one documented Paul Smith’s College playing season. Academic classification is separate.")
        if case.get("debut"):
            fields["debut"] = explicit(case, case["debut"])
        elif old_seasons:
            fields["debut"] = evidence(note=f"Archived roster lists this player as early as S{min(old_seasons)}; debut game unverified.",
                                       links=[h[7] for h in history])
        elif game_seasons:
            fields["debut"] = evidence(note=f"First project appearance S{game_seasons[0]}. Earlier play cannot be ruled out.",
                                       links=[local.format(season=game_seasons[0])])
        fields["previous"] = resolve(previous_observations(obs),
                                     "Previous college requires documented tertiary enrollment or play.")
        if case.get("previous") and season >= case.get("previous_since", 84):
            prior_value, certainty = case["previous"]
            if prior_value != UNIVERSITIES.get(team):
                fields["previous"] = explicit(case, case["previous"])
        earlier = [(s, t) for s, t in game_team.items() if s < season and t != team]
        if earlier and not fields["previous"]["value"]:
            prior_s, prior_team = max(earlier)
            fields["previous"] = evidence(UNIVERSITIES[prior_team], "Inferred",
                                          link_list(local.format(season=prior_s), *first["identity_sources"]),
                                          f"Prior UAAP team appearance in S{prior_s}.")
        fields["transfer"] = evidence("; ".join(dedup(transfer_history)), "Inferred" if transfer_history else "Unverified",
                                      transfer_sources, "Season-level roster and documented residency evidence.")
        found = sorted(set(game_seasons) | set(historic_play))
        fields["played"] = evidence(", ".join(f"S{s}" for s in found), "Inferred" if found else "Unverified", game_links,
                                    "Observed game seasons. Historical roster listings alone do not add a season.")
        miss_value = "; ".join(f"S{s}: {m['value']}" for s, m in sorted(misses, key=lambda x: x[0]))
        fields["missed"] = evidence(miss_value, "Inferred" if any(m["status"] != "Unverified" for _, m in misses) else "Unverified",
                                    [u for _, m in misses for u in m["sources"]],
                                    "Missing appearances leave injuries and eligibility waivers unverified.")
        if details.get("pathway"):
            fields["pathway"] = evidence(details["pathway"], "Inferred", case["sources"],
                                         "Documented limited-tenure pathway. It does not set an academic year.")
        if "remaining" in details and first["appearances"]:
            fields["remaining"] = evidence(details["remaining"], "Inferred", case["sources"],
                                           "End-of-season balance from the reported limited-tenure allowance and recorded participation.")
        else:
            fields["remaining"]["note"] = "A player-specific eligibility ruling or documented allowance is required."
        typed = observed_values(obs, "player_type")
        fields["type"] = resolve(typed)
        if details.get("type"):
            fields["type"] = explicit(case, details["type"])
        elif not typed and first["fsa"] is not None:
            fields["type"] = evidence("FSA" if first["fsa"] else "Local", "Inferred", link_list(project, wiki(season)),
                                      "Project roster designation. This field does not infer a player's citizenship or FIBA status.")
        if first["missed"] and first["appearances"]:
            first["notes"].append("Published absence conflicts with a recorded game appearance. Review before using.")
        presence = "Appeared in box score" if any(r["appearances"] for r in items) else (
            "Documented inactive / residency" if first["missed"] and first["missed"]["status"] != "Unverified" else
            "Roster or pool only; no appearance found"
        )
        remarks = link_list(first["notes"], case.get("remarks", ""), details.get("remark", ""),
                            first["missed"]["value"] if first["missed"] else "",
                            f"Other linked team listing: {', '.join(other_teams)}." if other_teams else "")
        result.append(dict(
            id=player_id, season=season, opening=OPENINGS[season][0], team=team,
            team_name=UNIVERSITIES[team], fields=fields,
            first_observed=game_seasons[0] if game_seasons else "",
            first_historical=min(old_seasons) if old_seasons else "",
            games=len(first["appearances"]), regular_games=sum(v in {"r1", "r2"} for v in first["appearances"].values()),
            presence=presence, historical_name=details.get("historical_name", ""),
            matched_names=aliases_here, project_keys=dedup(r["key"] for r in items),
            remarks=" ".join(remarks),
            sources=link_list([project], source_list, game_logs[:3], case.get("sources", []), birth["sources"]),
        ))

result.sort(key=lambda row: (row["season"], row["team"], fold(row["fields"]["name"]["value"])))
assert len(result) == len({(r["id"], r["season"]) for r in result})
assert all(data["status"] in LEVELS for r in result for data in r["fields"].values())
for season in SEASONS:
    print(season, Counter(r["presence"] for r in result if r["season"] == season))
print("Players", len({r["id"] for r in result}), "player-seasons", len(result))
for f in FIELDS:
    print(FIELDS[f], sum(r["fields"][f]["value"] != "" for r in result),
          Counter(r["fields"][f]["status"] for r in result))
print("Historical matches", len(historical), "identity review observations", len(review))
(ROOT / "audit.json").write_text(json.dumps({
    "rows": result, "fields": FIELDS, "openings": OPENINGS,
    "historical": sorted(historical, key=lambda h: (h[1], h[2])),
    "review": review, "status_order": LEVELS,
}, ensure_ascii=False, indent=2), encoding="utf-8")
