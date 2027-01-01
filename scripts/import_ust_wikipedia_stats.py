"""Import the published UST UAAP stat tables for Seasons 72–76."""
import html, json, os, re, unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TMP = Path(os.environ.get("TEMP", ".")) / "uaap-ust-wiki"
YEARS = {2009: 72, 2010: 73, 2011: 74, 2012: 75, 2013: 76}

def clean(value):
    value = html.unescape(re.sub(r"<[^>]+>", " ", value))
    return re.sub(r"\s+", " ", value).strip()

def number(value):
    nums = re.findall(r"\d+(?:\.\d+)?", clean(value))
    return float(nums[-1]) if nums else None

def key(value):
    value = unicodedata.normalize("NFKD", value).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z]", "", value)

def surname(value):
    words = re.sub(r"\([^)]*\)", "", value).replace("©", "").split()
    return key(words[-1] if words else value)

for year, season in YEARS.items():
    html_text = (TMP / f"{year}.html").read_text(encoding="utf-8")
    tables = re.findall(r"<table[\s\S]*?</table>", html_text)
    table = next((t for t in tables if "PPG" in t and "RPG" in t and "Player" in t), None)
    if not table:
        raise RuntimeError(f"No UST statistics table found for {year}")
    rows = []
    for raw in re.findall(r"<tr[\s\S]*?</tr>", table):
        cells = re.findall(r"<td[\s\S]*?</td>", raw)
        if len(cells) < 19:
            continue
        name = clean(cells[0])
        if not name or name in {"Player", "Total", "Opponents"}:
            continue
        rows.append({
            "name": name, "gp": number(cells[1]), "gs": number(cells[2]), "min": number(cells[3]),
            "fgm": number(cells[4]), "fga": number(cells[5]), "fg_pct": number(cells[6]),
            "fg3m": number(cells[7]), "fg3a": number(cells[8]), "fg3_pct": number(cells[9]),
            "ftm": number(cells[10]), "fta": number(cells[11]), "ft_pct": number(cells[12]),
            "reb": number(cells[13]), "ast": number(cells[14]), "stl": number(cells[15]),
            "blk": number(cells[16]), "tov": number(cells[17]), "pts": number(cells[18]),
        })
    roster = json.loads((ROOT / "data" / f"s{season}" / "roster.json").read_text(encoding="utf-8-sig"))
    by_surname = {}
    for team, players in roster["teams"].items():
        for player in players:
            by_surname.setdefault(surname(player["name"]), []).append((team, player))
    published = []
    extra_players = []
    unmatched = []
    for row in rows:
        matches = by_surname.get(surname(row["name"]), [])
        # This importer reads UST's team page, so prefer the UST roster match
        # when another team has a player with the same surname/initial (e.g.
        # Jeric Teng vs. Jeron Teng).
        ust_matches = [match for match in matches if match[0] == "UST"]
        if ust_matches:
            matches = ust_matches
        if not matches:
            unmatched.append(row["name"])
            words = row["name"].replace("©", "").split()
            short = f"{words[0][0]}. {words[-1]}" if len(words) > 1 else row["name"]
            team, player = "UST", {"short_name": short, "name": row["name"]}
            extra_players.append({"id": f"UST|{short}", "team": "UST", "short_name": short,
                                  "name": row["name"], "position": None, "year": None,
                                  "status": "Listed in the published UST statistics",
                                  "source": f"https://en.wikipedia.org/wiki/{year}_UST_Growling_Tigers_basketball_team"})
            published.append({"id": f"UST|{short}", **{k: v for k, v in row.items() if k != "name"},
                              "source": f"https://en.wikipedia.org/wiki/{year}_UST_Growling_Tigers_basketball_team"})
            continue
        team, player = matches[0]
        published.append({"id": f"{team}|{player['short_name']}", **{k: v for k, v in row.items() if k != "name"},
                          "source": f"https://en.wikipedia.org/wiki/{year}_UST_Growling_Tigers_basketball_team"})
    config_path = ROOT / "data" / f"s{season}" / "season.json"
    config = json.loads(config_path.read_text(encoding="utf-8-sig"))
    config["published_player_stats"] = published
    existing = {p.get("id"): p for p in config.get("published_players", [])}
    for p in extra_players: existing[p["id"]] = p
    config["published_players"] = list(existing.values())
    config["published_player_stats_source"] = f"https://en.wikipedia.org/wiki/{year}_UST_Growling_Tigers_basketball_team"
    config_path.write_text(json.dumps(config, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Season {season}: imported {len(published)} UST stat rows" + (f"; unmatched: {', '.join(unmatched)}" if unmatched else ""))
