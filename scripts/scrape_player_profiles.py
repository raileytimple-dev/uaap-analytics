"""Collect and reconcile UAAP basketball bios from authorized caption sources.

Run with --graph, --import-captions FILE (repeatable), or --cached.
See README.md for Meta authorization and local input formats.
"""

import argparse
import csv
import hashlib
import json
import logging
import os
import re
import tempfile
import time
import unicodedata
from collections import defaultdict
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import parse_qs, urlencode, urlsplit, urlunsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener


PROJECT_DIR = Path(__file__).resolve().parents[1]
ALBUM_ID = "206289988417092"
ALBUM_URL = f"https://www.facebook.com/media/set/?vanity=gwapogibasketballzone&set=a.{ALBUM_ID}"
MANILA = timezone(timedelta(hours=8))
SEASON_OPENINGS = {
    84: ("2022-03-26", "https://www.ust.edu.ph/wp-content/uploads/2022/03/CI43-UAAP-Season-84.pdf"),
    85: ("2022-10-01", "https://www.ust.edu.ph/wp-content/uploads/2022/09/CI16-UAAP-Season-85-Kick-Off-Ceremonies.pdf"),
    86: ("2023-09-30", "https://www.ust.edu.ph/wp-content/uploads/2023/09/CI10-UAAP-Season-86-Kickoff-Activities.pdf"),
    87: ("2024-09-07", "https://www.ust.edu.ph/wp-content/uploads/2024/09/CI04-UAAP-Season-87-Kickoff-Activities.pdf"),
    88: ("2025-09-19", "https://www.ust.edu.ph/wp-content/uploads/2025/09/C11-UAAP-SEASON-88-KICKOFF-ACTIVITIES-AND-OPENING-CEREMONIES.pdf"),
    89: ("2026-09-12", "https://www.feu.edu.ph/the-golden-tamaraw-that-carried-vice-ganda/"),
}
TEAM_NAMES = {
    "ADU": ("Adamson University", "Adamson", "Soaring Falcons"),
    "ADMU": ("Ateneo de Manila University", "Ateneo de Manila", "Ateneo Blue Eagles"),
    "DLSU": ("De La Salle University", "La Salle Green Archers", "Green Archers"),
    "FEU": ("Far Eastern University", "FEU Tamaraws"),
    "NU": ("National University", "NU Bulldogs"),
    "UE": ("University of the East", "UE Red Warriors"),
    "UP": ("University of the Philippines", "UP Diliman", "UP Fighting Maroons"),
    "UST": ("University of Santo Tomas", "UST Growling Tigers"),
    "AU": ("Arellano University", "Arellano Chiefs", "Arellano Braves"),
    "CSB": ("De La Salle College of Saint Benilde", "Benilde", "La Salle Green Hills", "LSGH"),
    "CSJL": ("Colegio de San Juan de Letran", "Letran"),
    "EAC": ("Emilio Aguinaldo College", "EAC Generals"),
    "JRU": ("Jose Rizal University", "JRU Heavy Bombers"),
    "LPU": ("Lyceum of the Philippines University", "Lyceum"),
    "MU": ("Mapúa University", "Mapúa", "Malayan High School of Science"),
    "SBU": ("San Beda University", "San Beda"),
    "SSCR": ("San Sebastian College Recoletos", "San Sebastian"),
    "UPHSD": ("University of Perpetual Help System Dalta", "Perpetual Help"),
}
LABELS = {
    "name": "name", "player name": "name", "full name": "name",
    "birthday": "birthday", "birth date": "birthday", "birthdate": "birthday",
    "date of birth": "birthday", "dob": "birthday", "born": "birthday",
    "height": "height", "weight": "weight", "playing position": "position",
    "position": "position", "positions": "position", "position s": "position", "school": "school",
    "schools": "school", "college": "school", "university": "school",
    "hometown": "hometown", "home town": "hometown", "career history": "career_history",
    "career": "career_history", "basketball career": "career_history",
    "nationality": "nationality",
}
INLINE_LABEL = re.compile(
    r"(?<!\S)(?:" + "|".join(re.escape(label) for label in
                             sorted({*LABELS, "age"}, key=len, reverse=True)) + r")\s*:",
    re.I,
)
BIO_FIELDS = ("height", "weight", "position", "school", "nationality", "hometown", "career_history")
REQUIRED_BIO_FIELDS = ("birthday", "height", "position", "school", "nationality")
OUTPUT_FIELDS = [
    "player_id", "player_name", "uaap_name", "player_ids", "uaap_seasons", "competitions", "match_status",
    "match_candidates", "verification_status", "birthday", "birthday_raw",
    "birthday_status", "age", "age_as_of",
    *(f"age_s{season}_opening" for season in SEASON_OPENINGS),
    *BIO_FIELDS, "source_urls", "source_player_ids", "sources_json", "conflicts_json", "review_reason",
]
LOG = logging.getLogger("player_profiles")
CAPTION_CACHE_VERSION = 1


class ScrapeError(Exception):
    """An input, API, or state error that the CLI can report without a traceback."""


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def atomic_write(path, write):
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(
        mode="w", encoding="utf-8", newline="", dir=path.parent,
        prefix=path.name + ".", suffix=".tmp", delete=False,
    ) as stream:
        temp = Path(stream.name)
        try:
            write(stream)
            stream.close()
            os.replace(temp, path)
        finally:
            stream.close()
            temp.unlink(missing_ok=True)


def write_json(path, value):
    atomic_write(path, lambda stream: json.dump(value, stream, ensure_ascii=False, indent=2))


def clean_url(value):
    """Keep the individual source URL and drop common session/auth query parameters."""
    if not isinstance(value, str) or not value.strip():
        raise ScrapeError("Caption record needs an individual source_url.")
    try:
        parsed = urlsplit(value.strip())
    except ValueError:
        raise ScrapeError("Caption record has an invalid source_url.") from None
    if parsed.scheme not in {"http", "https"} or not parsed.hostname or parsed.username is not None:
        raise ScrapeError("Caption source_url must be an HTTP(S) URL without credentials.")
    params = parse_qs(parsed.query, keep_blank_values=True)
    if (parsed.hostname == "facebook.com" or parsed.hostname.endswith(".facebook.com")) and (
        parsed.path.rstrip("/") == "/media/set" or parsed.hostname == "graph.facebook.com"
    ):
        raise ScrapeError("Use the individual Facebook photo or post link as source_url.")
    secret_params = {"access_token", "token", "appsecret_proof", "api_key", "authorization"}
    query = urlencode({k: v for k, v in params.items() if k.lower() not in secret_params}, doseq=True)
    return urlunsplit((parsed.scheme, parsed.netloc, parsed.path, query, ""))


def import_captions(path):
    """Read locally saved captions with one individual source URL per caption."""
    suffix = path.suffix.lower()
    if suffix == ".json":
        data = read_json(path)
        rows = data.get("records") if isinstance(data, dict) else data
    elif suffix in {".jsonl", ".ndjson"}:
        rows = [json.loads(line) for line in path.read_text(encoding="utf-8-sig").splitlines() if line.strip()]
    elif suffix == ".csv":
        with path.open(encoding="utf-8-sig", newline="") as stream:
            rows = list(csv.DictReader(stream))
    elif suffix == ".txt":
        first, _, caption = path.read_text(encoding="utf-8-sig").partition("\n")
        if not first.lower().startswith("source url:"):
            raise ScrapeError(f"{path}: first line must be Source URL: followed by the photo/post URL.")
        rows = [{"source_url": first.split(":", 1)[1].strip(), "caption": caption}]
    else:
        raise ScrapeError(f"{path}: expected JSON, JSONL, CSV, or TXT.")
    if not isinstance(rows, list):
        raise ScrapeError(f"{path}: expected a list of caption records.")
    for number, row in enumerate(rows, 1):
        try:
            if not isinstance(row, dict):
                raise ScrapeError("Expected a caption record with source_url and caption.")
            caption = row.get("caption")
            if not isinstance(caption, str) or not caption.strip():
                raise ScrapeError("Caption must be nonempty text.")
            source_url = clean_url(row.get("source_url") or row.get("url"))
            source = urlsplit(source_url)
            fiba_id = re.search(r"/players/(\d+)-[^/]+/?$", source.path) if source.hostname == "www.fiba.basketball" else None
            record = {"source_url": source_url, "caption": caption.strip(),
                      "method": row.get("method") or "local_import",
                      **{key: row[key] for key in ("source_player_id", "evidence", "note") if row.get(key)}}
            if fiba_id:
                record.setdefault("source_player_id", fiba_id[1])
            yield record
        except ScrapeError as error:
            raise ScrapeError(f"{path}, record {number}: {error}") from None


def unique_captions(records):
    """Keep one copy of each caption per source, preferring directly fetched metadata."""
    unique = {}
    for record in records:
        key = (record["source_url"], record["caption"])
        prior = unique.get(key, {})
        unique[key] = {**prior, **record}
        if prior.get("method") == "meta_graph":
            unique[key]["method"] = "meta_graph"
    return list(unique.values())


class NoRedirect(HTTPRedirectHandler):
    """Keep the authorization header on the Graph endpoint."""

    def redirect_request(self, request, fp, code, msg, headers, newurl):
        return None


def graph_page(version, token, cursor, opener):
    params = {"fields": "id,name,link", "limit": 100}
    if cursor:
        params["after"] = cursor
    url = f"https://graph.facebook.com/{version}/{ALBUM_ID}/photos?{urlencode(params)}"
    request = Request(url, headers={"Authorization": f"Bearer {token}", "Accept": "application/json"})
    for attempt in range(3):
        status, payload, retry_after = 200, {}, ""
        try:
            with opener.open(request, timeout=30) as response:
                payload = json.load(response)
        except HTTPError as error:
            status = error.code
            retry_after = error.headers.get("Retry-After", "") if error.headers else ""
            with error:
                try:
                    payload = json.load(error)
                except (ValueError, OSError):
                    pass
        except (URLError, TimeoutError):
            status = 503
        except ValueError:
            raise ScrapeError("Meta Graph API returned malformed JSON.") from None
        if not isinstance(payload, dict):
            raise ScrapeError("Meta Graph API returned an unexpected response.")
        api_error = payload.get("error") or {}
        code = api_error.get("code") if isinstance(api_error, dict) else None
        if status == 200 and not api_error:
            if isinstance(payload.get("data"), list):
                return payload
            raise ScrapeError("Meta Graph API response is missing its photo list.")
        retryable = status == 429 or status >= 500 or code in {4, 17, 32, 613}
        if retryable and attempt < 2:
            delay = 2 ** (attempt + 1)
            if retry_after.isdecimal():
                delay = int(retry_after)
                if delay > 60:
                    raise ScrapeError(f"Meta requested a {delay}-second wait. Rerun after that to resume.")
            LOG.warning("Temporary Meta error. Retrying in %s seconds.", delay)
            time.sleep(delay)
            continue
        if status in {400, 401, 403, 404} or code in {10, 100, 190, 200}:
            raise ScrapeError(
                f"Meta did not grant access to this album request (HTTP {status}, API code {code}). "
                "Check the album, Graph version, token, and approved permissions, or use --import-captions."
            )
        raise ScrapeError(f"Meta Graph request failed (HTTP {status}, API code {code}). Rerun to resume.")


def fetch_album(cache_dir, version, token, *, refresh=False):
    complete_path = cache_dir / f"album-{ALBUM_ID}.json"
    pending_path = cache_dir / f"album-{ALBUM_ID}-pending.json"
    if pending_path.exists():
        state = read_json(pending_path)
        if state["version"] != version:
            raise ScrapeError(f"Resume the pending scan with Graph version {state['version']}.")
        LOG.info("Resuming after %s pages and %s photos.", len(state["cursors"]), len(state["photos"]))
    elif complete_path.exists() and not refresh:
        LOG.info("Using completed album cache. Use --refresh to check for changes.")
        return read_json(complete_path)["photos"].values()
    else:
        state = {"album_id": ALBUM_ID, "version": version, "cursor": "", "cursors": [], "photos": {}}
    if not token:
        raise ScrapeError("Set FACEBOOK_ACCESS_TOKEN for Graph requests, or use --import-captions.")

    opener = build_opener(NoRedirect)
    while True:
        cursor = state["cursor"]
        payload = graph_page(version, token, cursor, opener)
        paging = payload.get("paging") or {}
        # Rebuild each request on the original endpoint. Meta's next URL may include a token.
        next_url = paging.get("next")
        next_cursor = (paging.get("cursors") or {}).get("after") if next_url else None
        if next_url and not next_cursor:
            next_cursor = parse_qs(urlsplit(next_url).query).get("after", [None])[0]
        if next_url and (not next_cursor or next_cursor == cursor or next_cursor in state["cursors"]):
            raise ScrapeError("Meta returned an invalid or repeated page cursor. Existing checkpoint retained.")
        for photo in payload["data"]:
            photo_id = str(photo.get("id", ""))
            if not photo_id.isdecimal():
                raise ScrapeError("Meta returned a photo without a valid ID. Existing checkpoint retained.")
            fallback_url = f"https://www.facebook.com/photo/?fbid={photo_id}&set=a.{ALBUM_ID}"
            state["photos"][photo_id] = {
                "source_url": clean_url(photo.get("link") or fallback_url),
                "caption": (photo.get("name") or "").strip(), "method": "meta_graph",
            }
        state["cursors"].append(cursor)
        state["cursor"] = next_cursor
        LOG.info("Album page %s: %s photos cached.", len(state["cursors"]), len(state["photos"]))
        if not next_cursor:
            write_json(complete_path, state)
            pending_path.unlink(missing_ok=True)
            return state["photos"].values()
        write_json(pending_path, state)
        time.sleep(1)


def normalized(text):
    text = unicodedata.normalize("NFKD", text.casefold())
    text = "".join(c for c in text if not unicodedata.combining(c))
    return " ".join(re.findall(r"[a-z0-9]+", text))


def parse_caption(caption):
    fields = defaultdict(list)
    collecting_history = False
    for line in caption.splitlines():
        headings = list(INLINE_LABEL.finditer(line))
        lines = [line[head.start():end].strip() for head, end in zip(
            headings, [*(h.start() for h in headings[1:]), len(line)]
        )] if headings and (len(headings) > 1 or normalized(line[:headings[0].start()]).startswith(
            "basketball player profile"
        )) else [line]
        for field_line in lines:
            collecting_history = parse_caption_line(field_line, fields, collecting_history)
    if fields["career_history"]:
        fields["career_history"] = ["\n".join(dict.fromkeys(fields["career_history"]))]
    return fields


def parse_caption_line(line, fields, collecting_history):
    line = line.strip().replace("**", "").replace("__", "").replace(r"\*", "*")
    line = re.sub(r"^(?:[•●▪◦*–—-]\s*|\d+[.)]\s+)", "", line).strip()
    if not line:
        return collecting_history
    heading, separator, value = line.partition(":")
    label = normalized(heading)
    key = LABELS.get(label) if separator or label in {"career history", "basketball career"} else None
    if key:
        collecting_history = key == "career_history"
        if value.strip():
            fields[key].append(value.strip())
    elif re.match(r"^(?:photo(?:graphy|grapher)?|image|credit|all reactions|age|nationality)\b", label) or (
        re.match(r"^(?:info based on|source|gwapogi|like|comment|share)\b", label)
    ):
        collecting_history = False
    elif collecting_history:
        fields["career_history"].append(line)
    return collecting_history


MONTHS = {
    name.lower(): i
    for i, names in enumerate("January Jan|February Feb|March Mar|April Apr|May|June Jun|July Jul|August Aug|September Sep Sept|October Oct|November Nov|December Dec".split("|"), 1)
    for name in names.split()
}
MONTH_PATTERN = "|".join(sorted(MONTHS, key=len, reverse=True))


def parse_birthday(raw):
    """Return date parts, preserving unknown parts as None."""
    value = re.sub(r"\s*\(\s*(?:year\s+unknown|age\s+\d{1,3}|\d{1,3}\s*(?:years?|yrs?)(?:\s+old)?)\s*\)\s*$",
                   "", raw.strip().lower())
    value = re.sub(r"(?<=\d)(st|nd|rd|th)\b", "", value)
    value = re.sub(r"[,.\s]+", " ", value).strip()
    iso = re.fullmatch(r"(\d{4})(?:[-/](\d{1,2})(?:[-/](\d{1,2}))?)?", value)
    numeric = re.fullmatch(r"(\d{1,2})[-/]([0-9]{1,2})[-/](\d{4})", value)
    first_month = re.fullmatch(rf"({MONTH_PATTERN})(?: (\d{{1,2}}))?(?: (\d{{4}}))?", value)
    first_day = re.fullmatch(rf"(\d{{1,2}}) ({MONTH_PATTERN})(?: (\d{{4}}))?", value)
    if iso:
        year, month, day = (int(v) if v else None for v in iso.groups())
    elif numeric:
        a, b, year = map(int, numeric.groups())
        if a > 12 >= b or a == b:
            month, day = b, a
        elif b > 12 >= a:
            month, day = a, b
        else:
            return None
    elif first_month or first_day:
        if first_month:
            month_name, day, year = first_month.groups()
        else:
            day, month_name, year = first_day.groups()
        month = MONTHS[month_name]
        year, day = (int(v) if v else None for v in (year, day))
    else:
        return None
    try:
        date(year if year is not None else 2000, month if month is not None else 1,
             day if day is not None else 1)
    except ValueError:
        return None
    return year, month, day


def age_on(birthday, day):
    if birthday is None or birthday > day:
        return ""
    return day.year - birthday.year - ((day.month, day.day) < (birthday.month, birthday.day))


def name_keys(name):
    """Use full names, first/last combinations, and nicknames written in quotes."""
    full = normalized(name)
    tokens = normalized(re.sub(r'["“][^"”]+["”]', "", name)).split()
    while tokens and tokens[-1] in {"jr", "sr", "ii", "iii", "iv"}:
        tokens.pop()
    if len(tokens) < 2 or len(tokens[0]) < 2:
        return set(), set()
    exact = {full, " ".join(tokens)}
    aliases = {" ".join((tokens[0], tokens[-1]))}
    aliases.update(normalized(f"{nick} {tokens[-1]}")
                   for nick in re.findall(r'["“]([^"”]+)["”]', name))
    return exact, aliases


def initial_key(name):
    tokens = normalized(name).split()
    if tokens and tokens[-1] in {"jr", "sr", "ii", "iii", "iv"}:
        tokens.pop()
    if len(tokens) >= 2 and not tokens[-1].isdigit():
        return f"{tokens[0][0]} {tokens[-1]}"
    return ""


def build_roster(project_dir):
    """Read generated UAAP and NCAA rosters and link documented career IDs."""
    by_id = defaultdict(lambda: {"seasons": set(), "competitions": set(), "names": set(),
                                 "latest": (0, ""), "facts": {}})
    connections = []
    site_data = project_dir / "site" / "data"
    paths = [(f"s{season}", site_data / f"s{season}.json") for season in SEASON_OPENINGS]
    paths += [(p.stem, p) for p in sorted(site_data.glob("ncaa*[mj].json"))]
    for competition, path in paths:
        if not path.is_file():
            raise ScrapeError(f"Missing {path}. Build the site data before matching players.")
        season = int(competition[1:]) if competition.startswith("s") else None
        data = read_json(path)
        profiles = data.get("player_profiles", {})
        appearances = {p["id"] for stage in data["stages"].values() for p in stage.get("players", [])}
        display = data.get("player_display_names", {})
        for player_id in sorted(set(profiles) | appearances):
            p = profiles.get(player_id, {})
            entry = by_id[player_id]
            entry["competitions"].add(competition)
            if season is not None:
                entry["seasons"].add(season)
            entry["facts"].update({field: str(p[field]) for field in REQUIRED_BIO_FIELDS if p.get(field)})
            for name in (p.get("full_name"), display.get(player_id), player_id.split("|", 1)[1]):
                if name and name_keys(name)[0]:
                    entry["names"].add(name)
                    entry["latest"] = max(entry["latest"], (season or 1, name))
            connections.extend((player_id, other) for other in p.get("history_ids", {}).values())
        connections.extend(data.get("player_aliases", {}).items())

    career_path = project_dir / "data" / "uaap_careers.json"
    if career_path.is_file():
        for career in read_json(career_path):
            ids = [career["id"], *career.get("ids", {}).values()]
            # The canonical ID can be absent from the site's current-season datasets.
            ids = [player_id for player_id in ids if player_id in by_id]
            if ids:
                connections.extend((ids[0], other) for other in ids[1:])
                if career.get("full_name"):
                    by_id[ids[0]]["names"].add(career["full_name"])

    roots = {player_id: player_id for player_id in by_id}

    def root(player_id):
        while roots[player_id] != player_id:
            player_id = roots[player_id]
        return player_id

    for a, b in connections:
        if a in roots and b in roots:
            roots[root(b)] = root(a)
    groups = defaultdict(list)
    for player_id in sorted(by_id):
        groups[root(player_id)].append(player_id)

    identities, exact, aliases, initials = {}, defaultdict(set), defaultdict(set), defaultdict(set)
    for ids in groups.values():
        key = ids[0]
        names = set().union(*(by_id[i]["names"] for i in ids))
        identities[key] = {
            "ids": ids, "name": max(by_id[i]["latest"] for i in ids)[1] or key.split("|", 1)[1],
            "seasons": sorted(set().union(*(by_id[i]["seasons"] for i in ids))),
            "competitions": sorted(set().union(*(by_id[i]["competitions"] for i in ids))),
            "teams": {i.split("|", 1)[0] for i in ids},
            "facts": {f: v for i in ids for f, v in by_id[i]["facts"].items()},
        }
        for name in names:
            name_exact, name_aliases = name_keys(name)
            for v in name_exact:
                exact[v].add(key)
            for v in name_aliases:
                aliases[v].add(key)
        for name in [*names, *(i.split("|", 1)[1] for i in ids)]:
            if v := initial_key(name):
                initials[v].add(key)
    return identities, exact, aliases, initials


def match_player(name, school, roster):
    identities, exact, aliases, initials = roster
    keys, shortened = name_keys(name)
    candidates = set().union(*(exact[k] for k in keys))
    status = "matched_exact"
    if not candidates:
        candidates = set().union(*(aliases[k] for k in keys))
        status = "matched_alias"
    if not candidates:
        # Accept a longer caption name when the roster explicitly uses its
        # shorter form, e.g. Aaron James Buensalida and Aaron Buensalida.
        candidates = set().union(*(exact[k] | aliases[k] for k in shortened - keys))
    if len(candidates) > 1:
        school_text = f" {normalized(school)} "
        teams = {team for team, names in TEAM_NAMES.items()
                 if any(f" {normalized(n)} " in school_text for n in (team, *names))}
        narrowed = {key for key in candidates if identities[key]["teams"] & teams}
        if len(narrowed) == 1:
            return next(iter(narrowed)), "matched_school", candidates
    if len(candidates) == 1:
        return next(iter(candidates)), status, candidates
    if not candidates:
        candidates = initials.get(initial_key(name), set())
        if candidates:
            return "", "initials_review", candidates
    return "", "ambiguous" if candidates else "unmatched", candidates


def field_value(field, value):
    if field in {"height", "weight"}:
        return re.sub(r"\s+", "", value.translate(str.maketrans("’′”″", "''\"\""))).casefold().rstrip('"')
    if field in {"career_history", "position", "school"}:
        # Retain order and boundaries while comparing formatting variants.
        return " | ".join(normalized(part) for part in re.split(r"[\n|]", value) if normalized(part))
    return normalized(value)


def reconcile(group, roster, as_of):
    identities = roster[0]
    record = group[0]
    key, status = record["key"], record["status"]
    identity = identities.get(key, {})
    row = {"player_id": key, "player_name": record["name"], "uaap_name": identity.get("name", ""),
           "player_ids": " | ".join(identity.get("ids", [])),
           "uaap_seasons": " | ".join(map(str, identity.get("seasons", []))),
           "competitions": " | ".join(identity.get("competitions", [])),
           "match_status": status, "age_as_of": as_of.isoformat()}
    sources = {}
    alternatives = defaultdict(dict)
    dates = {}
    candidates = set()
    for item in group:
        url = item["source_url"]
        candidates.update(item["candidates"])
        sources[url] = {"url": url, "method": item["method"], "status": "source_reported",
                        **{k: item[k] for k in ("source_player_id", "evidence", "note") if item.get(k)}}
        for field in (*BIO_FIELDS, "birthday"):
            for raw in item["fields"][field]:
                alternatives[field].setdefault(raw, set()).add(url)
                if field == "birthday":
                    dates[raw] = parse_birthday(raw)

    conflicts = {}
    for field in BIO_FIELDS:
        values = alternatives[field]
        if len({field_value(field, v) for v in values}) > 1:
            conflicts[field] = values
        else:
            row[field] = next(iter(values), "")

    # A partial date can corroborate an explicit complete date. Complementary
    # partial dates are never combined to manufacture a complete birthday.
    birthday = None
    known = [parts for parts in dates.values() if parts is not None]
    full = {parts for parts in known if None not in parts}
    incompatible = any(len({parts[i] for parts in known if parts[i] is not None}) > 1 for i in range(3))
    unknown = set(raw for raw, parts in dates.items() if parts is None)
    if incompatible or (unknown and known) or len({normalized(v) for v in unknown}) > 1:
        row["birthday_status"] = "conflicting"
        conflicts["birthday"] = alternatives["birthday"]
    elif full:
        birthday = date(*next(iter(full)))
        if birthday > as_of:
            birthday = None
            row["birthday_status"] = "future_date"
        else:
            row["birthday_status"] = "complete"
    else:
        row["birthday_status"] = "incomplete" if known else ("unrecognized" if dates else "missing")
    row["birthday"] = birthday.isoformat() if birthday else ""
    row["birthday_raw"] = " | ".join(dates)
    row["age"] = age_on(birthday, as_of)
    for season, (opening, _) in SEASON_OPENINGS.items():
        row[f"age_s{season}_opening"] = age_on(birthday, date.fromisoformat(opening))
    row["source_urls"] = " | ".join(sources)
    row["source_player_ids"] = " | ".join(dict.fromkeys(
        str(source["source_player_id"]) for source in sources.values() if source.get("source_player_id")
    ))
    row["sources_json"] = json.dumps(list(sources.values()), ensure_ascii=False)
    row["match_candidates"] = " | ".join(sorted(candidates)) if not key or len(candidates) > 1 else ""
    row["conflicts_json"] = json.dumps(
        {f: {v: sorted(urls) for v, urls in options.items()} for f, options in conflicts.items()},
        ensure_ascii=False,
    )
    reasons = [status] if not key else []
    if conflicts:
        reasons.append("conflicting fields: " + ", ".join(conflicts))
    if row["birthday_status"] not in {"complete", "conflicting"}:
        reasons.append("birthday " + row["birthday_status"])
    row["review_reason"] = " | ".join(reasons)
    row["verification_status"] = "needs_review" if reasons else "source_reported"
    return row


def build_rows(captions, roster, as_of, parsed_captions=None):
    if parsed_captions is None:
        parsed_captions = {}
    groups = defaultdict(list)
    review = []
    skipped = 0
    for caption in captions:
        if not caption["caption"]:
            skipped += 1
            continue
        digest = hashlib.sha256(caption["caption"].encode()).hexdigest()
        if digest not in parsed_captions:
            parsed_captions[digest] = parse_caption(caption["caption"])
        fields = defaultdict(list, parsed_captions[digest])
        if len({normalized(v) for v in fields["name"]}) != 1:
            # Generic album content is still cached. Keep malformed profile captions in review.
            if fields["name"] or fields["birthday"] or re.search(r"player\s+profile", caption["caption"], re.I):
                review.append({"source_urls": caption["source_url"], "match_status": "unparsed",
                               "verification_status": "needs_review",
                               "sources_json": json.dumps([{"url": caption["source_url"],
                                                            "method": caption["method"],
                                                            "status": "source_reported"}]),
                               "review_reason": "Caption has no single detectable player name."})
            else:
                skipped += 1
            continue
        name = fields["name"][0]
        school = " | ".join(fields["school"])
        key, status, candidates = match_player(name, school, roster)
        group_key = ("matched", key) if key else ("review", normalized(name), normalized(school))
        groups[group_key].append({**caption, "fields": fields, "name": name,
                                  "key": key, "status": status, "candidates": candidates})
    matched = []
    for group in groups.values():
        row = reconcile(group, roster, as_of)
        (matched if group[0]["key"] else review).append(row)
    order = lambda row: (normalized(row.get("uaap_name") or row.get("player_name", "")),
                         row.get("source_urls", ""))
    LOG.info("Skipped %s empty or non-profile album items.", skipped)
    return sorted(matched, key=order), sorted(review, key=order)


def write_csv(path, rows):
    def write(stream):
        writer = csv.DictWriter(stream, fieldnames=OUTPUT_FIELDS)
        writer.writeheader()
        for row in rows:
            # Prevent captions from becoming spreadsheet formulas when the CSV is opened.
            writer.writerow({k: "'" + v if isinstance(v, str) and v.lstrip().startswith(("=", "+", "-", "@"))
                             else v for k, v in row.items()})
    atomic_write(path, write)


def read_bio_csv(path):
    if not path.is_file():
        return []
    with path.open(encoding="utf-8-sig", newline="") as stream:
        return list(csv.DictReader(stream))


def bio_ids(row):
    return {i for i in [row.get("player_id"), *row.get("player_ids", "").split(" | ")] if i}


def append_unique(*values):
    return " | ".join(dict.fromkeys(part for value in values for part in value.split(" | ") if part))


def merge_bios(existing, incoming):
    """Retain existing facts, fill gaps, and keep evidence for disagreements."""
    primary = {i: row for row in incoming for i in bio_ids(row)}
    attached = set()
    result = []
    for old in existing:
        matches = {row["player_id"]: row for i in bio_ids(old) if (row := primary.get(i))}
        if len(matches) != 1:
            result.append({field: old.get(field, "") for field in OUTPUT_FIELDS})
            continue
        new = next(iter(matches.values()))
        attached.add(new["player_id"])
        out = {field: new.get(field) or old.get(field, "") for field in OUTPUT_FIELDS}
        out["player_ids"] = append_unique(new.get("player_ids", ""), old.get("player_ids", ""))
        out["source_urls"] = append_unique(old.get("source_urls", ""), new.get("source_urls", ""))
        out["source_player_ids"] = append_unique(old.get("source_player_ids", ""), new.get("source_player_ids", ""))
        source_records = {}
        for row in (old, new):
            for source in json.loads(row.get("sources_json") or "[]"):
                source_records[source["url"]] = {**source_records.get(source["url"], {}), **source}
        out["sources_json"] = json.dumps(list(source_records.values()), ensure_ascii=False)
        conflicts = defaultdict(lambda: defaultdict(set))
        for row in (old, new):
            for field, values in json.loads(row.get("conflicts_json") or "{}").items():
                for value, urls in values.items():
                    conflicts[field][value].update(urls)
        for field in (*BIO_FIELDS, "birthday"):
            prior, latest = old.get(field), new.get(field)
            if prior:
                out[field] = prior
            if prior and latest and field_value(field, prior) != field_value(field, latest):
                conflicts[field][prior].update(old.get("source_urls", "").split(" | "))
                conflicts[field][latest].update(new.get("source_urls", "").split(" | "))
        out["birthday_raw"] = append_unique(old.get("birthday_raw", ""), new.get("birthday_raw", ""))
        out["conflicts_json"] = json.dumps(
            {field: {value: sorted(urls - {""}) for value, urls in values.items()}
             for field, values in conflicts.items()}, ensure_ascii=False,
        )
        if conflicts:
            out["verification_status"] = "needs_review"
            out["review_reason"] = append_unique(new.get("review_reason", ""),
                                                 "conflicting fields: " + ", ".join(conflicts))
        elif old.get("verification_status") == "verified":
            out["verification_status"] = "verified"
        if "birthday" in conflicts:
            out["birthday_status"] = "conflicting"
        elif out["birthday"]:
            out["birthday_status"] = "complete"
            if out["review_reason"].startswith("birthday "):
                out["review_reason"] = ""
                if out["verification_status"] == "needs_review":
                    out["verification_status"] = "source_reported"
        result.append(out)
    result.extend(row for row in incoming if row["player_id"] not in attached)
    as_of = datetime.now(MANILA).date()
    for row in result:
        birth = parse_birthday(row.get("birthday", ""))
        birthday = date(*birth) if birth and None not in birth and row.get("birthday_status") != "conflicting" else None
        row["age_as_of"] = as_of.isoformat()
        row["age"] = age_on(birthday, as_of)
        for season, (opening, _) in SEASON_OPENINGS.items():
            row[f"age_s{season}_opening"] = age_on(birthday, date.fromisoformat(opening))
    return sorted(result, key=lambda r: normalized(r.get("uaap_name") or r.get("player_name", "")))


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, epilog=f"Target album: {ALBUM_URL}")
    parser.add_argument("--graph", action="store_true", help="read or resume the album through Meta Graph API")
    parser.add_argument("--graph-version", default=os.environ.get("FACEBOOK_GRAPH_VERSION"),
                        help="version enabled for your app, e.g. v25.0, or FACEBOOK_GRAPH_VERSION")
    parser.add_argument("--refresh", action="store_true", help="start a new Graph scan after a completed one")
    parser.add_argument("--import-captions", action="append", type=Path, default=[], metavar="FILE",
                        help="import saved JSON, JSONL, CSV, or TXT captions; repeat for multiple files")
    parser.add_argument("--cached", action="store_true", help="rebuild exports offline from cached captions")
    parser.add_argument("--cache-dir", type=Path, default=PROJECT_DIR / "cache" / "player_profiles")
    parser.add_argument("--output-dir", type=Path, default=PROJECT_DIR / "data")
    args = parser.parse_args(argv)
    if not (args.graph or args.cached or args.import_captions):
        parser.error("choose --graph, --cached, or --import-captions FILE")
    if args.cached and args.graph:
        parser.error("--cached is offline and cannot be combined with --graph")
    if args.refresh and not args.graph:
        parser.error("--refresh requires --graph")
    if args.graph and not re.fullmatch(r"v[1-9][0-9]*\.[0-9]+", args.graph_version or ""):
        parser.error("--graph requires a Graph API version such as v25.0")

    logging.basicConfig(level=logging.INFO, format="%(levelname)s: %(message)s")
    try:
        roster = build_roster(PROJECT_DIR)
        local_path = args.cache_dir / "local-captions.json"
        local = read_json(local_path) if local_path.exists() else []
        for path in args.import_captions:
            imported = list(import_captions(path))
            local.extend(imported)
            LOG.info("Read %s captions from %s.", len(imported), path)
        if args.import_captions:
            local = unique_captions(local)
            write_json(local_path, local)

        complete_path = args.cache_dir / f"album-{ALBUM_ID}.json"
        pending_path = args.cache_dir / f"album-{ALBUM_ID}-pending.json"
        if args.graph:
            graph = fetch_album(args.cache_dir, args.graph_version,
                                os.environ.get("FACEBOOK_ACCESS_TOKEN"), refresh=args.refresh)
        elif complete_path.exists():
            graph = read_json(complete_path)["photos"].values()
        elif args.cached and pending_path.exists():
            LOG.warning("Using an incomplete Graph checkpoint. Run --graph to resume the album.")
            graph = read_json(pending_path)["photos"].values()
        else:
            graph = []

        fiba_path = args.cache_dir / "fiba-captions.json"
        fiba = read_json(fiba_path) if fiba_path.is_file() else []
        captions = unique_captions([*local, *graph, *fiba])
        if not captions:
            raise ScrapeError("No accessible captions are cached or imported. Exports were left as-is.")
        LOG.info("Reconciling %s cached and imported source captions.", len(captions))
        parsed_path = args.cache_dir / f"parsed-captions-v{CAPTION_CACHE_VERSION}.json"
        parsed = read_json(parsed_path) if parsed_path.is_file() else {}
        previous_count = len(parsed)
        matched, review = build_rows(captions, roster, datetime.now(MANILA).date(), parsed)
        if len(parsed) != previous_count:
            write_json(parsed_path, parsed)
        LOG.info("Parsed %s new caption texts. %s previously parsed texts in cache.",
                 len(parsed) - previous_count, previous_count)
        matched_out = args.output_dir / "player_bio.csv"
        review_out = args.output_dir / "player_bio_unmatched.csv"
        matched = merge_bios(read_bio_csv(matched_out), matched)
        write_csv(matched_out, matched)
        write_csv(review_out, review)
        LOG.info("Wrote %s matched profiles to %s.", len(matched), matched_out)
        LOG.info("Wrote %s unmatched, ambiguous, or unparsed entries to %s.", len(review), review_out)
        return 0
    except (ScrapeError, OSError, ValueError, KeyError) as error:
        LOG.error("%s", error)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
