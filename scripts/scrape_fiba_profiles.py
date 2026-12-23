"""Collect FIBA bios from approved roster pages or locally saved HTML.

Use a roster or a known profile link as the starting point. The cache keys
profiles by FIBA player ID, so event and global profile links share one entry.
"""

import argparse
from collections import Counter
from contextlib import closing, nullcontext
from email.utils import parsedate_to_datetime
import json
import logging
from pathlib import Path
import re
import sqlite3
import time
from urllib.parse import urljoin, urlsplit, urlunsplit
from urllib.robotparser import RobotFileParser

from bs4 import BeautifulSoup

from scrape_player_profiles import (
    LOG, PROJECT_DIR, REQUIRED_BIO_FIELDS, ScrapeError, bio_ids, build_roster,
    match_player, normalized, parse_birthday, parse_caption, read_bio_csv, read_json, write_json,
)


HOST = "www.fiba.basketball"
ROOT = f"https://{HOST}"
USER_AGENT = "UAAPPlayerBios/1.0"
PROFILE_PATH = re.compile(r"/(\d+)-([a-z0-9][a-z0-9-]*)/?$", re.I)
ROSTER_URLS = (
    f"{ROOT}/en/history/192-fiba-asia-cup-qualifiers/208126/players",
    f"{ROOT}/en/history/258-fiba-u18-asia-cup/208492/players",
    f"{ROOT}/en/history/258-fiba-u18-asia-cup/5953/players",
)
LABELS = {
    "date of birth": "Birthday", "birthdate": "Birthday", "height": "Height",
    "position": "Playing position", "school": "School", "club": "Club",
    "nationality": "Nationality",
}


def fiba_url(value, base=ROOT):
    url = urlsplit(urljoin(base, value))
    if (url.netloc != HOST or url.scheme != "https"
            or not (url.path.startswith("/en/") or url.path == "/robots.txt")):
        raise ScrapeError(f"Expected an English HTTPS page on {HOST}.")
    return urlunsplit((url.scheme, url.netloc, url.path.rstrip("/"), url.query, ""))


def profile_id(url):
    path = urlsplit(url).path
    if (path.startswith("/en/players/") or (path.startswith("/en/events/") and "/teams/" in path)
            or (path.startswith("/en/history/") and "/players/" in path)):
        match = PROFILE_PATH.search(path)
        if match:
            return match[1]
    return ""


def profile_links(soup, url):
    for link in soup.select("a[href]"):
        try:
            target = fiba_url(link["href"], url)
        except ScrapeError:
            continue
        if not profile_id(target):
            continue
        name = link.get("aria-label") or link.get_text(" ", strip=True)
        name = re.sub(r"^\d{1,3}\b\s*", "", name).strip()
        if "/en/history/" in target:
            # Historical player lists put the DOB and national team in the same link.
            name = re.split(r"\s+(?:[A-Za-z]{3,9}\s+\d{1,2},?\s+\d{4}|\d{4}-\d{2}-\d{2})\b", name)[0]
            name = re.sub(r"\s+[A-Z]{3}$", "", name).strip()
        if len(normalized(name).split()) >= 2 and normalized(name) not in {"view full profile", "player profile"}:
            yield target, name


def json_people(data):
    """Find Person nodes in standard JSON-LD, including @graph and mainEntity."""
    if isinstance(data, list):
        for item in data:
            yield from json_people(item)
    if isinstance(data, dict):
        kind = data.get("@type", [])
        if "Person" in ([kind] if isinstance(kind, str) else kind or []):
            yield data
        for key in ("@graph", "mainEntity"):
            yield from json_people(data.get(key))


def parse_profile(html, url, name_hint=""):
    soup = BeautifulSoup(html, "html.parser", from_encoding="utf-8")
    fields = {}
    names = []
    for node in soup.select('script[type="application/ld+json"]'):
        try:
            people = list(json_people(json.loads(node.string or "")))
        except (ValueError, TypeError):
            continue
        for person in people:
            name = person.get("name")
            if not isinstance(name, str) or (name_hint and normalized(name) != normalized(name_hint)):
                continue
            names.append(name)
            for key, label in (("birthDate", "Birthday"), ("height", "Height"),
                               ("nationality", "Nationality"), ("alumniOf", "School")):
                value = person.get(key)
                if isinstance(value, dict):
                    value = value.get("name") or (
                        f"{value['value']} {value.get('unitText', '')}".strip() if "value" in value else ""
                    )
                if isinstance(value, str):
                    fields.setdefault(label, value.strip())
    saw_profile_heading = False
    for heading in soup.find_all(["h2", "h3", "dt"]):
        label = LABELS.get(normalized(heading.get_text(" ", strip=True)))
        if not label:
            continue
        saw_profile_heading |= label in {"Birthday", "Height", "Playing position", "Nationality"}
        sibling = heading.find_next_sibling() or heading.parent.find_next_sibling()
        if not sibling or sibling.name in {"h1", "h2", "h3", "dt"} or sibling.find(["h2", "h3", "dt"]):
            continue
        value = sibling.get_text(" ", strip=True)
        if value not in {"", "-", "–", "—"} and len(value) <= 130:
            fields[label] = value
    if club := fields.pop("Club", ""):
        if re.search(r"\b(university|college|school|academy|ateneo|lyceum|institute|dlsu|feu|ust)\b",
                     normalized(club)):
            fields.setdefault("School", re.sub(r"\s+\([A-Z]{3}\)$", "", club))
    headings = [re.sub(r"^#?\s*\d{1,3}\s+", "", h.get_text(" ", strip=True)) for h in soup.select("h1")]
    names.extend(h for h in headings if len(normalized(h).split()) >= 2)
    names.extend(name for link, name in profile_links(soup, url) if profile_id(link) == profile_id(url))
    title = soup.select_one('meta[property="og:title"]') or soup.title
    if title:
        title_text = title.get("content") or title.get_text(" ", strip=True)
        title_name = re.split(r"\s+-\s+|\s+\(|\s*\|\s*", title_text, maxsplit=1)[0]
        if len(normalized(title_name).split()) >= 2:
            names.append(title_name)
    name = next((n for n in names if name_hint and normalized(n) == normalized(name_hint)), "")
    if not name:
        name = next((n for n in names if normalized(n) not in {"fiba basketball", "player profile"}), "")
    if not name or not (saw_profile_heading or fields):
        raise ScrapeError(f"Profile fields were not found in HTML from {url}. Use an authorized rendered snapshot if required.")
    caption = "\n".join([f"Name: {name}", *(f"{label}: {value}" for label, value in fields.items())])
    return {"source_url": url, "source_player_id": profile_id(url), "caption": caption}


class Web:
    """Sequential, scoped HTTP with a rate limit and robots checks on redirects."""

    def __init__(self, interval, cache_dir):
        import requests

        self.requests = requests
        self.session = requests.Session()
        self.session.headers["User-Agent"] = USER_AGENT
        self.interval = interval
        self.last_request = None
        self.robots = None
        self.cooldown = cache_dir / "fiba-retry.json"

    def __enter__(self):
        return self

    def __exit__(self, *_):
        self.session.close()

    def get(self, url, *, robots=False):
        if self.cooldown.exists() and time.time() < read_json(self.cooldown)["until"]:
            raise ScrapeError("FIBA's rate-limit wait is still active. Check the previous Retry-After and rerun later.")
        if not robots and self.robots is None:
            _, body = self.get(f"{ROOT}/robots.txt", robots=True)
            self.robots = RobotFileParser()
            self.robots.parse(body.decode("utf-8-sig").splitlines())
            delay = self.robots.crawl_delay(USER_AGENT) or 0
            rate = self.robots.request_rate(USER_AGENT)
            self.interval = max(self.interval, delay, rate.seconds / rate.requests if rate else 0)
        for _ in range(5):
            if not robots and not self.robots.can_fetch(USER_AGENT, url):
                raise ScrapeError(f"FIBA robots.txt disallows {url}.")
            if self.last_request is not None:
                time.sleep(max(0, self.interval - (time.monotonic() - self.last_request)))
            self.last_request = time.monotonic()
            try:
                response = self.session.get(url, timeout=(8, 20), allow_redirects=False)
            except self.requests.RequestException as error:
                raise ScrapeError(f"FIBA HTTP request failed at {url} ({type(error).__name__}).") from None
            with response:
                if response.is_redirect:
                    url = fiba_url(response.headers["Location"], url)
                    if robots and url != f"{ROOT}/robots.txt":
                        raise ScrapeError("FIBA robots.txt redirected away from its public policy URL.")
                    continue
                if response.status_code == 404 and robots:
                    return url, b"User-agent: *\nDisallow:"
                if response.status_code != 200:
                    retry = response.headers.get("Retry-After", "").strip()
                    if response.status_code == 429 or retry:
                        try:
                            until = time.time() + int(retry) if retry.isdecimal() else parsedate_to_datetime(retry).timestamp()
                        except (ValueError, TypeError, OverflowError):
                            until = time.time() + 60
                        write_json(self.cooldown, {"until": until})
                    raise ScrapeError(f"FIBA returned HTTP {response.status_code} for {url}."
                                      + (f" Retry-After {retry}." if retry else ""))
                content_type = response.headers.get("Content-Type", "").lower()
                if (robots and "html" in content_type) or (not robots and "html" not in content_type):
                    raise ScrapeError(f"Unexpected FIBA content type at {url}.")
                if not robots and re.search(rb"<title[^>]*>\s*(?:Just a moment|Access denied|Request blocked)",
                                            response.content[:16000], re.I):
                    raise ScrapeError(f"FIBA returned an access interstitial at {url}.")
                return url, response.content
        raise ScrapeError(f"Too many redirects for {url}.")


def open_cache(path):
    path.parent.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(path, timeout=45)
    db.execute("""CREATE TABLE IF NOT EXISTS pages (
        key TEXT PRIMARY KEY, url TEXT NOT NULL, html BLOB NOT NULL,
        method TEXT NOT NULL, parsed TEXT
    )""")
    return db


def page(db, key, url, path, web, refresh, counts):
    with db:
        # Serialize cache misses across processes, including the completed download
        # and the cache write, so overlapping runs use the first retrieved copy.
        db.execute("BEGIN IMMEDIATE")
        cached = db.execute("SELECT url, html, method, parsed FROM pages WHERE key=?", (key,)).fetchone()
        if cached and not refresh:
            counts["cache_hits"] += 1
            return cached
        if path:
            html, method = path.read_bytes(), "fiba_local_html"
            counts["imports"] += 1
        elif web:
            url, html = web.get(url)
            method = "fiba_http"
            counts["downloads"] += 1
        else:
            raise ScrapeError(f"No cached HTML or local file for {url}.")
        if key.startswith("player:") and key != f"player:{profile_id(url)}":
            raise ScrapeError(f"FIBA redirected to a different player or a non-profile page at {url}.")
        db.execute("INSERT OR REPLACE INTO pages VALUES (?, ?, ?, ?, NULL)", (key, url, html, method))
    return url, html, method, None


def known_facts(roster, bio_csv):
    facts = {key: dict(identity["facts"]) for key, identity in roster[0].items()}
    key_for = {i: key for key, identity in roster[0].items() for i in identity["ids"]}
    for row in read_bio_csv(bio_csv):
        for player_id in bio_ids(row) & key_for.keys():
            facts[key_for[player_id]].update({f: row[f] for f in REQUIRED_BIO_FIELDS if row.get(f)
                                             and (f != "birthday" or row.get("birthday_status") != "conflicting")})
    # The static site already displays reviewed and source-reported dates.
    app = PROJECT_DIR / "site" / "app.js"
    if app.is_file():
        js = app.read_text(encoding="utf-8")
        patterns = (r'\[(\["[^\n]*?"\]), "(\d{4}-\d{2}-\d{2})", "\d+"\]',
                    r'ids:\s*(\["[^\n]*?"\]),\s*date:\s*"(\d{4}-\d{2}-\d{2})"')
        for pattern in patterns:
            for aliases, birthday in re.findall(pattern, js):
                for player_id in json.loads(aliases):
                    if player_id in key_for:
                        facts[key_for[player_id]].setdefault("birthday", birthday)
    return facts


def manifest_entries(manifest, kind):
    if manifest is None:
        return []
    return [(fiba_url(row["url"]), (manifest.parent / row["path"]) if row.get("path") else None,
             row.get("name", "")) for row in read_json(manifest).get(kind, [])]


def needs_fields(facts, names):
    for field in names:
        if not facts.get(field):
            return True
        if field == "birthday" and None in (parse_birthday(facts[field]) or (None,)):
            return True
    return False


def collect(args, db, roster, facts, web, review, *, warm=False):
    counts = Counter()
    sample_size = args.benchmark
    refresh = args.refresh and not warm
    rosters = [(fiba_url(url), None, "") for url in args.roster_url]
    rosters += manifest_entries(args.manifest, "rosters")
    if not rosters and args.authorized_web and args.manifest is None:
        rosters = [(url, None, "") for url in ROSTER_URLS]
    candidates = {}
    for url, path, _ in dict.fromkeys(rosters):
        if profile_id(url):
            raise ScrapeError(f"Expected a roster or listing URL, got {url}.")
        final, html, _, parsed = page(db, url, url, path, web, refresh, counts)
        links = json.loads(parsed) if parsed else list(
            profile_links(BeautifulSoup(html, "html.parser", from_encoding="utf-8"), final)
        )
        if not links:
            LOG.warning("No profile links found in %s.", url)
        elif not parsed:
            with db:
                db.execute("UPDATE pages SET parsed=? WHERE key=?", (json.dumps(links), url))
        for profile, name in links:
            key, status, options = match_player(name, "", roster)
            if key:
                if needs_fields(facts[key], args.fields):
                    player = profile_id(profile)
                    if "/en/history/" in profile:
                        # The historical competition profile links to this global
                        # profile using the same ID and slug.
                        profile = f"{ROOT}/en/players/{urlsplit(profile).path.rsplit('/', 1)[-1]}"
                    current = candidates.get(player)
                    if not current or ("/en/events/" in profile and "/en/players/" in current[0]):
                        candidates[player] = (profile, None, name)
                else:
                    counts["complete"] += 1
            elif status == "ambiguous" or (status == "initials_review" and len(options) > 1):
                counts["ambiguous"] += 1
                review[profile, name] = {"name": name, "source_url": profile, "status": status,
                                         "candidate_ids": sorted(options)}
                LOG.info("Roster match needs review for %s (%s) %s", name, ", ".join(sorted(options)), profile)
            else:
                counts["unrelated"] += 1
    for url, path, name in manifest_entries(args.manifest, "profiles"):
        player = profile_id(url)
        if not player:
            raise ScrapeError(f"Expected a known FIBA profile URL with an ID and slug, got {url}.")
        if not path and not name and player not in candidates:
            raise ScrapeError(f"Supply the roster name with a remote profile link for {url}.")
        if name:
            key, status, _ = match_player(name, "", roster)
            if not key and not path:
                counts["ambiguous" if status == "ambiguous" else "unrelated"] += 1
                continue
            if key and not needs_fields(facts[key], args.fields):
                counts["complete"] += 1
                continue
        candidates[player] = (url, path, name)
    if web is None:
        cached = {key for (key,) in db.execute("SELECT key FROM pages WHERE key LIKE 'player:%'")}
        available = {player: entry for player, entry in candidates.items()
                     if entry[1] or (not refresh and f"player:{player}" in cached)}
        counts["awaiting_html"] = len(candidates) - len(available)
        candidates = available
    completed = 0
    limit = min(len(candidates), sample_size) if sample_size else len(candidates)
    for player, (url, path, name) in candidates.items():
        if completed == limit:
            break
        cache_key = f"player:{player}"
        final, html, method, parsed = page(db, cache_key, url, path, web, refresh, counts)
        if parsed:
            caption = json.loads(parsed)
        else:
            try:
                caption = {**parse_profile(html, final, name), "method": method}
            except ScrapeError as error:
                LOG.warning("%s", error)
                counts["unparsed"] += 1
                completed += 1
                continue
            with db:
                db.execute("UPDATE pages SET parsed=? WHERE key=?", (json.dumps(caption), cache_key))
            counts["extracted"] += 1
        fields = parse_caption(caption["caption"])
        player_name = fields["name"][0]
        key, status, _ = match_player(player_name, " ".join(fields["school"]), roster)
        completed += 1
        counts["matched" if key else status] += 1
        LOG.info("Profile %s/%s %s %s (%s)", completed, limit, player, player_name, status)
    counts["processed"] = completed
    return counts


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--manifest", type=Path, help="JSON roster and profile URLs with optional local HTML paths")
    parser.add_argument("--authorized-web", action="store_true",
                        help="enable live HTTP only for URLs you have permission to collect")
    parser.add_argument("--roster-url", action="append", default=[], help="specific authorized roster or listing URL")
    parser.add_argument("--cache-dir", type=Path, default=PROJECT_DIR / "cache" / "player_profiles")
    parser.add_argument("--output-dir", type=Path, default=PROJECT_DIR / "data")
    parser.add_argument("--fields", nargs="+", choices=REQUIRED_BIO_FIELDS, default=REQUIRED_BIO_FIELDS)
    parser.add_argument("--refresh", action="store_true", help="reread selected pages")
    parser.add_argument("--benchmark", type=int, metavar="N", help="process up to N profiles twice without exporting bios")
    parser.add_argument("--interval", type=float, default=2.0, help="seconds between HTTP requests (minimum 1)")
    args = parser.parse_args(argv)
    if not (args.authorized_web or args.manifest or args.roster_url):
        parser.error("supply --manifest, a cached --roster-url, or --authorized-web")
    if args.benchmark is not None and args.benchmark < 1:
        parser.error("--benchmark must be positive")
    if not 1 <= args.interval <= 60:
        parser.error("--interval must be between 1 and 60 seconds")
    logging.basicConfig(level=logging.INFO, format="%(levelname)s: %(message)s")
    try:
        roster = build_roster(PROJECT_DIR)
        facts = known_facts(roster, args.output_dir / "player_bio.csv")
        review = {}
        with closing(open_cache(args.cache_dir / "fiba.sqlite3")) as db:
            with (Web(args.interval, args.cache_dir) if args.authorized_web else nullcontext()) as web:
                start = time.perf_counter()
                counts = collect(args, db, roster, facts, web, review)
                LOG.info("FIBA %.3fs processed=%s matched=%s unmatched=%s ambiguous=%s skipped_complete=%s "
                         "skipped_unrelated=%s awaiting_html=%s downloads=%s imports=%s cache_hits=%s unparsed=%s",
                         time.perf_counter() - start, counts["processed"], counts["matched"],
                         counts["unmatched"] + counts["initials_review"], counts["ambiguous"],
                         counts["complete"], counts["unrelated"], counts["awaiting_html"], counts["downloads"], counts["imports"],
                         counts["cache_hits"], counts["unparsed"])
                if args.benchmark:
                    start = time.perf_counter()
                    warm_counts = collect(args, db, roster, facts, web, review, warm=True)
                    LOG.info("FIBA warm %.3fs processed=%s cache_hits=%s downloads=%s imports=%s",
                             time.perf_counter() - start, warm_counts["processed"], warm_counts["cache_hits"],
                             warm_counts["downloads"], warm_counts["imports"])
                    return 0 if counts["processed"] else 1
            captions = [json.loads(parsed) for (parsed,) in db.execute(
                "SELECT parsed FROM pages WHERE key LIKE 'player:%' AND parsed IS NOT NULL ORDER BY key"
            )]
        write_json(args.cache_dir / "fiba-roster-review.json", list(review.values()))
        if captions:
            write_json(args.cache_dir / "fiba-captions.json", captions)
            from scrape_player_profiles import main as merge_exports

            return merge_exports(["--cached", "--cache-dir", str(args.cache_dir),
                                  "--output-dir", str(args.output_dir)])
        LOG.info("No new profile facts to pass to the bio exporter.")
        return 0
    except (ScrapeError, OSError, ValueError, KeyError, sqlite3.Error) as error:
        LOG.error("%s. Saved pages can be reused on the next run.", error)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
