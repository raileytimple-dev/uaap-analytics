"""Merge every X/Twitter source file into one normalized post catalog.

Twitter-sourced material arrived in several shapes over time (media indexes,
recovered posts, score posts, stat extracts, site archive copies). This script
reads all of them and writes one row per post to research/twitter/posts.json:

    post_id, account, url, date (Asia/Manila), posted_at_utc, season, kinds,
    text, game {team_a, score_a, team_b, score_b, stage, round, livestats_game_id},
    media [{url, file}], verified_from [...], found_in [...]

The source files are left untouched; rerun this after adding or editing any of them.

    python scripts/build_twitter_catalog.py
"""

import json
import re
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TWITTER = ROOT / "research" / "twitter"
OUTPUT = TWITTER / "posts.json"
MANILA = timezone(timedelta(hours=8))
STATUS_URL = re.compile(r"x\.com/([^/]+)/status/(\d+)|twitter\.com/([^/]+)/status/(\d+)")


def load(path):
    return json.loads(path.read_text(encoding="utf-8"))


def rel(path):
    return path.relative_to(ROOT).as_posix()


def parse_status(url):
    match = STATUS_URL.search(url or "")
    if not match:
        return None, None
    account = match.group(1) or match.group(3)
    return account, match.group(2) or match.group(4)


def normalize_date(value):
    """Return (Manila calendar date, UTC timestamp or None) for the formats in the sources."""
    if not value:
        return None, None
    value = value.strip()
    if re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
        return value, None
    for fmt in ("%a %b %d %H:%M:%S %z %Y", "%b %d, %Y · %I:%M %p UTC"):
        try:
            moment = datetime.strptime(value, fmt)
        except ValueError:
            continue
        if moment.tzinfo is None:
            moment = moment.replace(tzinfo=timezone.utc)
        utc = moment.astimezone(timezone.utc)
        return utc.astimezone(MANILA).date().isoformat(), utc.strftime("%Y-%m-%dT%H:%M:%SZ")
    return value, None


class Catalog:
    def __init__(self):
        self.posts = {}

    def post(self, url=None, post_id=None, account=None, source=None):
        parsed_account, parsed_id = parse_status(url)
        post_id = str(post_id or parsed_id or "")
        if not post_id:
            return None
        account = account or parsed_account
        row = self.posts.setdefault(post_id, {
            "post_id": post_id, "account": None, "url": None, "date": None, "posted_at_utc": None,
            "season": None, "kinds": [], "text": None, "game": None, "media": [],
            "verified_from": [], "found_in": [],
        })
        if account and not row["account"]:
            row["account"] = account
        if not row["url"] and row["account"]:
            row["url"] = f"https://x.com/{row['account']}/status/{post_id}"
        if source and source not in row["found_in"]:
            row["found_in"].append(source)
        return row

    @staticmethod
    def fill(row, **fields):
        for key, value in fields.items():
            if value in (None, "", []):
                continue
            if key == "date":
                date, utc = normalize_date(value)
                row["date"] = row["date"] or date
                row["posted_at_utc"] = row["posted_at_utc"] or utc
            elif key == "kind":
                if value not in row["kinds"]:
                    row["kinds"].append(value)
            elif key == "verified_from":
                for url in [value] if isinstance(value, str) else value:
                    if url not in row["verified_from"]:
                        row["verified_from"].append(url)
            elif key == "game":
                row["game"] = {**(row["game"] or {}), **{k: v for k, v in value.items() if v is not None}}
            elif row.get(key) in (None, ""):
                row[key] = value

    @staticmethod
    def add_media(row, url=None, file=None):
        url = (url or "").split("?")[0] or None
        name = Path(url).name if url else Path(file).name if file else None
        for item in row["media"]:
            if (url and item["url"] == url) or (file and item["file"] == file) or (name and Path(item["url"] or item["file"] or "").name == name):
                item["url"] = item["url"] or url
                item["file"] = item["file"] or file
                return
        row["media"].append({"url": url, "file": file})


def local_media(folder, file_name):
    """Path of a downloaded image relative to the project, if it exists."""
    if not file_name:
        return None
    path = folder / file_name
    if not path.exists():
        path = folder / "media" / Path(file_name).name
    return rel(path) if path.exists() else None


def result_game(item):
    """Score posts store winner/loser; the catalog stores both sides as team_a/team_b."""
    if "winner" in item:
        return {"team_a": item["winner"], "score_a": item.get("winner_score"),
                "team_b": item["loser"], "score_b": item.get("loser_score"), "round": item.get("round")}
    return None


def add_media_index(catalog, folder):
    """Images listed in a folder's media-index.json (type, title, local file)."""
    source = folder / "media-index.json"
    index = load(source)
    for item in index["images"]:
        row = catalog.post(item.get("post_url"), item.get("post_id"), source=rel(source))
        if not row:
            continue
        kind = {"Full box score": "box_score", "Standings": "standings", "Schedule": "schedule",
                "Awards photo": "award"}.get(item.get("type"), "stat_graphic")
        game = {"livestats_game_id": item.get("livestats_game_id")} if item.get("livestats_game_id") else None
        catalog.fill(row, date=item.get("date"), season=item.get("season"), kind=kind, text=item.get("title"),
                     verified_from=item.get("source_article"), game=game)
        catalog.add_media(row, item.get("image_url"), local_media(folder, item.get("image_file")))
    for report in index.get("reports", []):
        row = catalog.post(report.get("post_url"), source=rel(source))
        catalog.fill(row, season=report.get("season"), kind="report", text=report.get("title"),
                     verified_from=report.get("document_url"))
        catalog.add_media(row, None, local_media(folder, report.get("document_file")))


def build():
    catalog = Catalog()
    ompong = TWITTER / "ompongski"

    source = ompong / "historical-media-posts.json"
    for item in load(source):
        row = catalog.post(post_id=item["post_id"], account="ompongski", source=rel(source))
        catalog.fill(row, date=item.get("date"), text=item.get("text"), season=item.get("season"),
                     verified_from=item.get("source_article"))
        for url in item.get("urls", []):
            name = Path(url.split("?")[0]).name
            catalog.add_media(row, url, local_media(ompong, f"media/{name}"))

    source = ompong / "public-post-index.json"
    for item in load(source)["posts"]:
        row = catalog.post(item.get("url"), item.get("post_id"), source=rel(source))
        game = None
        if item.get("team_a"):
            game = {k: item.get(k) for k in ("team_a", "score_a", "team_b", "score_b", "stage", "livestats_game_id")}
        catalog.fill(row, date=item.get("posted_at"), season=item.get("season"), kind=item.get("kind"), game=game)
        for url in item.get("media", []):
            catalog.add_media(row, url, local_media(ompong, f"media/{Path(url).name}"))

    add_media_index(catalog, ompong)

    source = ompong / "verified-stat-extracts.json"
    extracts = load(source)
    for item in extracts.get("historical_posts", []):
        row = catalog.post(item.get("post"), source=rel(source))
        catalog.fill(row, date=item.get("date"), season=item.get("season"), kind="stats_post",
                     text=item.get("subject"), verified_from=item.get("verified_from"))
    for item in extracts.get("box_scores", []):
        for post_key, image_key in (("post", "image"), ("quarter_post", "quarter_image")):
            row = catalog.post(item.get(post_key), source=rel(source))
            if not row:
                continue
            teams = list(item.get("teams", {}))
            game = {"stage": item.get("stage"), "livestats_game_id": item.get("livestats_game_id")}
            if len(teams) == 2:
                a, b = teams
                game.update(team_a=a, score_a=item["teams"][a].get("final_points"),
                            team_b=b, score_b=item["teams"][b].get("final_points"))
            catalog.fill(row, date=item.get("date"), season=item.get("season"), game=game,
                         kind="box_score" if post_key == "post" else "stat_graphic")
            catalog.add_media(row, None, local_media(ompong, item.get(image_key)))

    season80 = TWITTER / "uaap_season80"
    source = season80 / "public-posts.json"
    for item in load(source):
        row = catalog.post(item.get("post_url"), item.get("id"), source=rel(source))
        catalog.fill(row, date=item.get("date"), text=item.get("text"), kind="post")
        for url in item.get("images", []):
            catalog.add_media(row, url)

    # Photos that were on the site's Archive page (post text above takes precedence).
    add_media_index(catalog, season80)

    # Structured @UAAP_Season80 posts (results, standings, awards, updates).
    for path in (season80 / "season-79-posts.json", ROOT / "data" / "s80" / "source" / "uaap_season80_results.json"):
        data = load(path)
        for item in data.get("results", []):
            row = catalog.post(item.get("post_url"), source=rel(path))
            catalog.fill(row, date=item.get("date"), season=data.get("season"), kind="game_result", game=result_game(item))
        for item in data.get("standings", []):
            row = catalog.post(item.get("post_url"), source=rel(path))
            catalog.fill(row, date=item.get("date"), season=data.get("season"), kind="standings")
        for item in data.get("awards", []):
            row = catalog.post(item.get("post_url"), source=rel(path))
            catalog.fill(row, season=data.get("season"), kind="award", text=f"{item.get('award')}: {item.get('recipient')}")
        for item in data.get("updates", []):
            row = catalog.post(item.get("post_url"), source=rel(path))
            catalog.fill(row, date=item.get("date"), season=data.get("season"), kind="update", text=item.get("summary"))

    posts = sorted(catalog.posts.values(), key=lambda p: (p["date"] or "", p["post_id"]))
    for post in posts:
        # Seasons span two calendar years; only infer one from a hashtag in the text.
        if post["season"] is None and post["text"]:
            tag = re.search(r"#UAAPSeason(\d+)", post["text"])
            post["season"] = int(tag.group(1)) if tag else None
        post["kinds"] = post["kinds"] or ["post"]
    return posts


def main():
    posts = build()
    accounts = sorted({p["account"] for p in posts if p["account"]})
    summary = {
        "about": "One row per X/Twitter post used as a source. Generated by scripts/build_twitter_catalog.py; edit the source files, not this one.",
        "accounts": accounts,
        "post_count": len(posts),
        "posts": posts,
    }
    OUTPUT.write_text(json.dumps(summary, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    with_media = sum(1 for p in posts if p["media"])
    local = sum(1 for p in posts for m in p["media"] if m["file"])
    print(f"Wrote {rel(OUTPUT)}: {len(posts)} posts from {', '.join('@' + a for a in accounts)}; "
          f"{with_media} with media ({local} files stored locally)")


if __name__ == "__main__":
    main()
