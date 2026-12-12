import json
import re
from pathlib import Path

from bs4 import BeautifulSoup


ROOT = Path(__file__).parent
SOURCES = ROOT / "sources"
TEAMS = ("ADU", "ADMU", "DLSU", "FEU", "NU", "UE", "UP", "UST")
URLS = json.loads((SOURCES / "source-urls-extra.json").read_text(encoding="utf-8"))
WIKI = "https://en.wikipedia.org/wiki/"
RESULT = []


def soup(key):
    return BeautifulSoup((SOURCES / f"{key}.html").read_bytes(), "html.parser")


def rows(table):
    for row in table.find_all("tr"):
        if row.find_parent("table") is table:
            yield [cell.get_text(" ", strip=True) for cell in row.find_all(["td", "th"], recursive=False)]


def record(season, team, source, publisher, name, number="", position="", height="",
           year="", school="", roster="", game="", minutes="", player_type=""):
    name = " ".join(name.split())
    if not name or name in {"-", "—", "Player", "Name", "TEAM TOTALS"}:
        return
    RESULT.append(dict(season=season, team=team, source=source, publisher=publisher,
                       name=name, number=number, position=position, height=height,
                       year=year, school=school, roster=roster, game=game,
                       minutes=minutes, player_type=player_type))


for season in (79, 80, 81, 82, 84, 85, 86, 87, 88):
    key = f"pinoy{season}"
    month = "01" if season == 84 else "02"
    url = URLS.get(key, f"https://pinoybasketballmiscellany.blogspot.com/2026/{month}/uaap-season-{season}-mens-basketball-rosters.html")
    for team, table in zip(TEAMS, soup(key).select("table")[1:9], strict=True):
        batches = list(rows(table))
        assert batches[0] == ["NO", "PLAYERS", "POS", "HT", "YR", "SCHOOL"], (season, team)
        for batch in batches[1:]:
            if len(batch) < 6 or not re.fullmatch(r"[–—-]|\d{1,2}", batch[0]):
                continue
            number, name, pos, height, year, school = batch[:6]
            record(season, team, url, "Pinoy Basketball Miscellany", name, number, pos,
                   height, year, school, "Archive roster/pool")


ligang = {
    84: URLS["ligang84"],
    85: "https://ligangpinoy.blogspot.com/2022/10/2022-uaap-season-85-mens-basketball-teams-roster-lineup-players-coaches.html",
    86: "https://ligangpinoy.blogspot.com/2023/09/uaap-2023-season-86-teams-lineup-roster-players.html",
    87: "https://ligangpinoy.blogspot.com/2024/09/2024-uaap-season-87-mens-bastketball-roster-lineup-players.html",
}
for season, url in ligang.items():
    tables = [list(rows(t)) for t in soup(f"ligang{season}").select("table")]
    tables = [t for t in tables if t and t[0][1:] == ["Player", "Height"]]
    if len(tables) != 8:
        print(f"Ligang Pinoy {season}: {len(tables)} tables fit the known format")
        continue
    team_orders = {
        84: ("UP", "UST", "NU", "DLSU", "UE", "ADMU", "FEU", "ADU"),
        85: ("ADMU", "ADU", *TEAMS[2:]),
    }
    team_order = team_orders.get(season, TEAMS)
    for team, table_rows in zip(team_order, tables, strict=True):
        for batch in table_rows[1:]:
            if len(batch) >= 3:
                pos, name, height = batch[:3]
                record(season, team, url, "Ligang Pinoy", name.strip("*"), position=pos,
                       height=height, roster="Published reserve" if "*" in name else "Published roster/pool")


for team in TEAMS:
    key = f"phil88-{team.lower()}"
    for table in soup(key).select("table"):
        batches = list(rows(table))
        if not batches or not {"NO", "POS", "NAME", "HEIGHT"}.issubset({h.upper() for h in batches[0]}):
            continue
        columns = {h.upper(): i for i, h in enumerate(batches[0])}
        for batch in batches[1:]:
            if len(batch) < 4:
                continue
            record(88, team, URLS[key], "PhilSports", batch[columns["NAME"]],
                   batch[columns["NO"]], batch[columns["POS"]], batch[columns["HEIGHT"]],
                   roster="Published lineup")

    key = f"sports89-{team.lower()}"
    for table in soup(key).select("table"):
        batches = list(rows(table))
        if not batches or batches[0][:3] != ["#", "PLAYER", "POS"]:
            continue
        for batch in batches[1:]:
            if len(batch) >= 4:
                number, display, _, height = batch[:4]
                name = re.sub(r"^[A-Z]{2,3} ", "", display)
                # The public table repeats SG regardless of role, including centers.
                record(89, team, URLS[key], "Sportsmetric", name, number,
                       height=height, roster="Published squad")


extract = json.loads((ROOT / "wiki-roster-extract.json").read_text(encoding="utf-8"))
for row in extract["squads"]:
    if row[0] == "Precious Jonah":
        row = ["Precious Jonah", "", "Moses Kulang", "Montell Shelton",
               "", "Ola Ajani", "Dikachi Ududo", "Peter Osang"]
    assert len(row) == len(TEAMS), row
    for team, name in zip(TEAMS, row):
        record(89, team, WIKI + "UAAP_Season_89_basketball_tournaments#Squads", "Wikipedia",
               name, roster="Published squad")
for pos, number, name, height, year, school in extract["ust"]:
    record(89, "UST", WIKI + "2026_UST_Growling_Tigers_basketball_team#Roster", "Wikipedia",
           name, number, pos, height, year, roster="Published lineup")

current_teams = json.loads((ROOT / "team89-rosters.json").read_text(encoding="utf-8"))
variant_map = {
    "Jonah Precious": "Precious Jonah",
    "Kurt Edward": "Kurt Edward Perciano",
    "Ajani Olamilekan": "Olamilekan Ajani",
    "Edoukok Assouan": "JM Edoukou",
    "Gene Carllo": "Gene Carillo",
    "Waki Espina": "Waki Espinar",
    "Mark Burgos": "Marc Daniel Burgos",
}
for team, source in current_teams.items():
    for pos, number, name, height, year, _ in source["rows"]:
        record(89, team, source["url"], "Wikipedia", variant_map.get(name, name), number, pos,
               height, "3rd" if year == "3nd" else year, roster="Published lineup")


official_lists = {
    (87, "UE", "ue87", "University of the East"): [
        "Precious Momowei", "Drew Jimenez", "Thirdy Malaga", "Romo Finney", "Gjerard Wilson",
        "Keian Cedric Spandonis", "Nico Mulingtapang", "Jack Cruz-Dumont",
        "Vlair Christopher Wello Lingolingo", "Rain Maga", "John Abate", "Ethan Galang",
        "DJ Robles", "Hunter Cruz-Dumont", "Devin Elijah Fikes", "Ronjie Go",
    ],
    (89, "ADMU", "upadmu89", "Tiebreaker Times"): [
        "Kieffer Alas", "Michael Asoro", "Jared Bahay", "Aldin Cainglet", "Matt De Luna",
        "Waki Espinar", "Ian Espinosa", "EJ Kapihe", "Jay-M Leal", "Sam Reyes",
        "Travis Roberts", "Grayson Rogers", "Shawn Tuano", "Chris Urbina", "Sultan Baruwa",
    ],
    (89, "UP", "upadmu89", "Tiebreaker Times"): [
        "Sean Alter", "LA Andres", "Jacob Bayla", "Chicco Briones", "Elliot Dimaculangan",
        "Seann Franco", "Rainer Maga", "Russell Ogana", "Migs Palanca", "James Payosing",
        "Arvie Poyos", "Veejay Pre", "Noy Remogat", "Gani Stevens", "Miguel Yniguez",
        "Francis Nnoruka", "Dikachi Ududo",
    ],
}
for (season, team, key, publisher), names in official_lists.items():
    for name in names:
        player_type = "FSA" if name in {"Precious Momowei", "Sultan Baruwa", "Francis Nnoruka",
                                       "Dikachi Ududo"} else ""
        record(season, team, URLS[key], publisher, name, roster="Published lineup",
               player_type=player_type)


for path in sorted(SOURCES.glob("official89-*.html")):
    article = soup(path.stem)
    tables = article.select("table.box-score")
    first_table = article.select_one("table")
    if len(tables) != 2 or not first_table:
        continue
    abbreviations = {"LA SALLE": "DLSU", "ATENEO": "ADMU", "ADAMSON": "ADU"}
    teams = [abbreviations.get(row[0], row[0]) for row in rows(first_table) if row]
    if len(teams) != 2 or not set(teams).issubset(TEAMS):
        print("Unrecognized LiveStats teams", path.stem, teams)
        continue
    for team, table in zip(teams, tables, strict=True):
        for batch in rows(table):
            if len(batch) >= 4 and batch[0].isdigit():
                record(89, team, URLS[path.stem], "UAAP LiveStats", batch[1], batch[0],
                       batch[2], game=path.stem.rsplit("-", 1)[1], minutes=batch[3])

(ROOT / "roster-observations.json").write_text(json.dumps(RESULT, ensure_ascii=False, indent=2),
                                                encoding="utf-8")
print("Roster and game-sheet observations:", len(RESULT))
