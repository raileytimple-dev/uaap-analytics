"""Writes data/ncaa*/season.json (awards, groups, playoff brackets, Players of the Week).
Facts come from the Wikipedia NCAA Season 100-102 basketball tournament pages."""
import json
import os
import sys

ROOT = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def save(key, d):
    os.makedirs(os.path.join(ROOT, "data", key), exist_ok=True)
    path = os.path.join(ROOT, "data", key, "season.json")
    if key == "ncaa102m" and os.path.exists(path):
        with open(path, encoding="utf-8") as f:
            existing = json.load(f)
        for field in ("awards", "rookie_candidates", "freshman_candidates", "rookie_audit_exclusions"):
            if field in existing:
                d[field] = {**existing[field], **d.get(field, {})} if field == "awards" else existing[field]
        d["sources"] = list(dict.fromkeys(d["sources"] + existing.get("sources", [])))
    with open(path, "w", encoding="utf-8") as f:
        json.dump(d, f, ensure_ascii=False, indent=2)
    print("wrote", path)


def P(name, team):
    return {"full_name": name, "team": team}


def pow_(week, dates, start, end, name, team):
    return dict(week=week, dates=dates, start=start, end=end, **P(name, team))


SRC = {n: f"https://en.wikipedia.org/wiki/NCAA_Season_{n}_basketball_tournaments" for n in (100, 101, 102)}


def final_four(s1, s2, third_note=None):
    third = {"id": "third", "teams": ["L:sf1", "L:sf2"], "rule": "single"}
    if third_note:
        third["note"] = third_note
    return {"final": "f", "rounds": [
        {"name": "Semifinals", "note": "Top two seeds are twice-to-beat", "series": [
            {"id": "sf1", "teams": s1, "seeds": ["1", "4"], "rule": "ttb"},
            {"id": "sf2", "teams": s2, "seeds": ["2", "3"], "rule": "ttb"}]},
        {"name": "Third place", "note": "Semifinal losers · one game", "series": [third]},
        {"name": "Finals", "note": "Best-of-three", "series": [
            {"id": "f", "teams": ["W:sf1", "W:sf2"], "rule": "bo3"}]}]}


def groups_bracket(pa, pb, group_a, group_b, pi_rule="single"):
    """group_a / group_b: the top three of each group, in order."""
    return {"final": "f", "rounds": [
        {"name": "Play-in",
         "note": "Nos. 4 and 5 in each group · " + ("No. 4 is twice-to-beat" if pi_rule == "ttb" else "one game"),
         "series": [
             {"id": "pa", "teams": pa, "seeds": ["A4", "A5"], "rule": pi_rule},
             {"id": "pb", "teams": pb, "seeds": ["B4", "B5"], "rule": pi_rule}]},
        {"name": "Quarterfinals", "note": "Top two in each group are twice-to-beat", "series": [
            {"id": "q1", "teams": [group_a[0], "W:pb"], "seeds": ["A1", "B4"], "rule": "ttb"},
            {"id": "q2", "teams": [group_b[0], "W:pa"], "seeds": ["B1", "A4"], "rule": "ttb"},
            {"id": "q3", "teams": [group_a[1], group_b[2]], "seeds": ["A2", "B3"], "rule": "ttb"},
            {"id": "q4", "teams": [group_b[1], group_a[2]], "seeds": ["B2", "A3"], "rule": "ttb"}]},
        {"name": "Semifinals", "note": "Best-of-three", "series": []},  # filled per season
        {"name": "Third place", "note": "Semifinal losers · one game", "series": [
            {"id": "third", "teams": ["L:s1", "L:s2"], "rule": "single"}]},
        {"name": "Finals", "note": "Best-of-three", "series": [
            {"id": "f", "teams": ["W:s1", "W:s2"], "rule": "bo3"}]}]}


def semis(bracket, s1, s2):
    bracket["rounds"][2]["series"] = [{"id": "s1", "teams": s1, "rule": "bo3"},
                                      {"id": "s2", "teams": s2, "rule": "bo3"}]
    return bracket


# ---------- Season 100 men's: double round robin (18 games), then the Final Four ----------
save("ncaa100m", {
    "rounds": [9, 9], "elim_label": "Elimination Round", "playoff_label": "Final Four",
    "sources": [SRC[100]],
    "playoffs": final_four(["MU", "LPU"], ["CSB", "SBU"], third_note="Cancelled (logistical issues)"),
    "awards": {
        "mvp": P("Allen Liwag", "CSB"), "roy": P("Chris Hubilla", "MU"), "foy": P("Chris Hubilla", "MU"),
        "finals_mvp": P("Clint Escamis", "MU"),
        "dpoy": P("Allen Liwag", "CSB"), "mip": P("Lorenz Capulong", "AU"),
        "mythical": [P("Allen Liwag", "CSB"), P("Clint Escamis", "MU"), P("John Barba", "LPU"),
                     P("Tony Ynot", "CSB"), P("Tristan Felebrico", "SSCR")],
        "all_defensive": [P("Allen Liwag", "CSB"), P("Tristan Felebrico", "SSCR"), P("Kevin Santos", "CSJL"),
                          P("Lorenz Capulong", "AU"), P("Wilmar Oftana", "EAC")]},
    "sp_leaders": [dict(P("Allen Liwag", "CSB"), value=52.38), dict(P("Clint Escamis", "MU"), value=41.44),
                   dict(P("John Barba", "LPU"), value=40.83), dict(P("Tony Ynot", "CSB"), value=39.64),
                   dict(P("Tristan Felebrico", "SSCR"), value=39.50)],
    "sp_leaders_note": "Official elimination-round PAVs of the MVP and Mythical Five, as reported by GMA News",
    "player_of_the_week_source": SRC[100] + "#Player_of_the_Week",
    "player_of_the_week": [
        pow_("Week 1", "September 7–15", "2024-09-07", "2024-09-15", "Allen Liwag", "CSB"),
        pow_("Week 2", "September 17–22", "2024-09-17", "2024-09-22", "Pao Javillonar", "CSJL"),
        pow_("Week 3", "September 24–29", "2024-09-24", "2024-09-29", "Kevin Santos", "CSJL"),
        pow_("Week 4", "October 1–5", "2024-10-01", "2024-10-05", "Jomel Puno", "SBU"),
        pow_("Week 5", "October 8–13", "2024-10-08", "2024-10-13", "King Gurtiza", "EAC"),
        pow_("Week 6", "October 15–20", "2024-10-15", "2024-10-20", "Chris Hubilla", "MU"),
        pow_("Week 7", "October 22–30", "2024-10-22", "2024-10-30", "Lawrence Mangubat", "MU"),
        pow_("Week 8", "November 5–10", "2024-11-05", "2024-11-10", "Clint Escamis", "MU"),
        pow_("Week 9", "November 12–16", "2024-11-12", "2024-11-16", "John Barba", "LPU")]})

# ---------- Season 100 juniors: single round robin (9 games), then the Final Four ----------
save("ncaa100j", {
    "rounds": [9], "elim_label": "Elimination Round", "playoff_label": "Final Four",
    "sources": [SRC[100]],
    "playoffs": final_four(["UPHSD", "SBU"], ["CSJL", "CSB"]),
    "awards": {
        "mvp": P("Lebron Jhames Daep", "UPHSD"), "roy": P("Allan Laurenaria", "MU"),
        "finals_mvp": P("Lebron Jhames Daep", "UPHSD"),
        "dpoy": P("Sean Franco", "AU"), "mip": P("Jericho Cristino", "UPHSD"),
        "mythical": [P("Lebron Jhames Daep", "UPHSD"), P("Jan Roluna", "UPHSD"), P("Jhuniel dela Rama", "CSJL"),
                     P("EJ Castillo", "EAC"), P("Sanlea Penaverde", "SSCR")],
        "all_defensive": [P("Sean Franco", "AU"), P("Lebron Jhames Daep", "UPHSD"), P("Sanlea Penaverde", "SSCR"),
                          P("Jhuniel dela Rama", "CSJL"), P("Allan Laurenaria", "MU")]},
    "sp_leaders": [dict(P("Lebron Jhames Daep", "UPHSD"), value=51.88), dict(P("Sanlea Penaverde", "SSCR"), value=47.44),
                   dict(P("Jan Roluna", "UPHSD"), value=46.44), dict(P("Jhuniel dela Rama", "CSJL"), value=45.44)],
    "sp_leaders_note": "Official elimination-round PAVs as reported by GMA News (EJ Castillo's wasn't published)"})

# ---------- Season 101 men's: two groups of five (13 games), play-in, quarterfinals ----------
save("ncaa101m", {
    "rounds": [13], "elim_label": "Group Stage", "playoff_label": "Playoffs",
    "sources": [SRC[101]],
    "groups": {"A": ["UPHSD", "AU", "MU", "LPU", "SSCR"], "B": ["SBU", "CSB", "CSJL", "JRU", "EAC"]},
    "playoffs": semis(groups_bracket(["LPU", "SSCR"], ["JRU", "EAC"], ["UPHSD", "AU", "MU"], ["SBU", "CSB", "CSJL"]),
                      ["W:q1", "W:q3"], ["W:q2", "W:q4"]),
    "awards": {
        "mvp": P("Allen Liwag", "CSB"), "roy": P("Jonathan Manalili", "CSJL"), "foy": P("Jonathan Manalili", "CSJL"),
        "finals_mvp": P("Bryan Sajonia", "SBU"),
        "dpoy": P("Jhuniel dela Rama", "SSCR"), "mip": P("Renzo Abiera", "AU"),
        "mythical": [P("Allen Liwag", "CSB"), P("Kevin Santos", "CSJL"), P("Jonathan Manalili", "CSJL"),
                     P("Agjanti Miller", "SBU"), P("Jhuniel dela Rama", "SSCR")],
        "all_defensive": [P("Jhuniel dela Rama", "SSCR"), P("Kevin Santos", "CSJL"), P("Cyrus Nitura", "MU"),
                          P("Ivan Panapanaan", "JRU"), P("Allen Liwag", "CSB")]},
    "sp_leaders": [dict(P("Allen Liwag", "CSB"), value=49.00), dict(P("Jonathan Manalili", "CSJL"), value=46.23)],
    "sp_leaders_note": "Official group-stage PAVs reported with the awards (the full ladder wasn't published)",
    "player_of_the_week_source": SRC[101] + "#Players_of_the_Week",
    "player_of_the_week": [
        pow_("Weeks 1–2", "October 1–12", "2025-10-01", "2025-10-12", "Patrick Sleat", "UPHSD"),
        pow_("Week 3", "October 14–19", "2025-10-14", "2025-10-19", "T-Mc Ongotan", "AU"),
        pow_("Week 4", "October 21–26", "2025-10-21", "2025-10-26", "Jonathan Manalili", "CSJL"),
        pow_("Weeks 5–6", "October 28–November 8", "2025-10-28", "2025-11-08", "Jhuniel dela Rama", "SSCR"),
        pow_("Week 7", "November 12–16", "2025-11-12", "2025-11-16", "T-Mc Ongotan", "AU"),
        pow_("Week 8", "November 18–23", "2025-11-18", "2025-11-23", "T-Mc Ongotan", "AU")]})

# ---------- Season 101 juniors ----------
save("ncaa101j", {
    "rounds": [13], "elim_label": "Group Stage", "playoff_label": "Playoffs",
    "sources": [SRC[101]],
    "groups": {"A": ["MU", "AU", "UPHSD", "LPU", "SSCR"], "B": ["EAC", "CSJL", "CSB", "SBU", "JRU"]},
    "playoffs": semis(groups_bracket(["LPU", "SSCR"], ["SBU", "JRU"], ["MU", "AU", "UPHSD"], ["EAC", "CSJL", "CSB"]),
                      ["W:q1", "W:q3"], ["W:q2", "W:q4"]),
    "awards": {
        "mvp": P("Sean Franco", "AU"), "roy": P("Josef Calo-oy", "CSB"), "finals_mvp": P("Justin Cargo", "CSJL"),
        "dpoy": P("Sean Franco", "AU"), "mip": P("Laurence Pillas", "AU"),
        "mythical": [P("Sean Franco", "AU"), P("Josef Calo-oy", "CSB"), P("Patrick Pasinos", "CSB"),
                     P("Kelly Coronel", "EAC"), P("Jhillian Palis", "MU"), P("Ray Ladica", "AU")],
        "all_defensive": [P("Sean Franco", "AU"), P("Patrick Pasinos", "CSB"), P("MJ Bernabe", "MU"),
                          P("John Bagro", "MU"), P("Kelly Coronel", "EAC"), P("Browyn Tepan", "SSCR")]}})

# ---------- Season 102: same format; No. 4 is twice-to-beat in the play-in ----------
save("ncaa102m", {
    "player_aliases": {"SBU|S. Torculas": "A. Torculas"},
    "sp_leaders": [dict(P("Lawrence Mangubat", "JRU"), value=45.91),
                   dict(P("Aldous Torculas", "SBU"), value=44.84),
                   dict(P("Jonathan Manalili", "CSJL"), value=44.14),
                   dict(P("Yam Concepcion", "MU"), value=42.84),
                   dict(P("T-Mc Ongotan", "AU"), value=41.33)],
    "sp_leaders_note": "Official group-stage PAVs reported by GMA News on December 12, 2026; all five also match the calculated formula with recorded penalty fouls",
    "sp_leaders_source": "https://www.gmanetwork.com/news/sports/basketball/1012426/ncaa-jru-s-lawrence-mangubat-named-season-102-men-s-basketball-mvp/story/",
    "rounds": [13], "elim_label": "Group Stage", "playoff_label": "Playoffs",
    "awards": {"finals_mvp": P("Lawrence Mangubat", "JRU")},
    "sources": [SRC[102],
                "https://www.gmanetwork.com/news/sports/basketball/1012732/jru-dethrones-san-beda-clinches-first-ncaa-title-in-54-years/story/",
                "https://www.gmanetwork.com/news/sports/basketball/1012750/ncaa-mvp-lawrence-mangubat-caps-season-102-with-title-finals-mvp-plum/story/"],
    "groups": {"A": ["SBU", "JRU", "CSB", "MU", "LPU"], "B": ["CSJL", "EAC", "AU", "UPHSD", "SSCR"]},
    "playoffs": semis(groups_bracket(["MU", "LPU"], ["UPHSD", "SSCR"], ["SBU", "JRU", "CSB"], ["CSJL", "EAC", "AU"],
                                     pi_rule="ttb"),
                      ["W:q1", "W:q4"], ["W:q2", "W:q3"]),
    "rookie_candidates": {
        "SBU|A. Torculas": dict(name="Aldous Torculas", source="https://all-starmagazine.com/featured-stories/ncaa-season-102-mvp-rookie-of-the-year-race-mangubat-torculas/"),
        "CSJL|D. Walker": dict(name="Denzil Sison-Walker", source="https://all-starmagazine.com/featured-stories/torculas-walker-ncaa-rookie-of-the-year-race/"),
        "CSJL|J. Cargo": dict(name="Justin Cargo", source="https://www.abs-cbn.com/sports/basketball/2026/11/17/ncaa-letran-ousts-mapua-arranges-final-four-clash-against-jru-1747"),
        "SBU|A. Ugaddan": dict(name="Andrei Ugaddan", source="https://tiebreakertimes.com.ph/tbt/rookie-ugaddan-brings-rodman-like-grit-to-san-beda/385758"),
        "CSB|M. Jucom": dict(name="Matt Jucom", source="https://1xplay.ph/ncaa-season-102-opens-with-stunners-as-new-era-begins/")},
    "freshman_candidates": {
        "CSJL|J. Cargo": dict(name="Justin Cargo", source="https://all-starmagazine.com/news-and-updates/ncaa-season-102-final-four-preview/")},
    "player_of_the_week_source": SRC[102] + "#Players_of_the_Week",
    # Wikipedia gives week numbers only; each week is the game days since the previous announcement
    "player_of_the_week": [
        pow_("Week 1", "September 13–18", "2026-09-13", "2026-09-18", "Denzil Sison-Walker", "CSJL"),
        pow_("Week 2", "September 21–26", "2026-09-21", "2026-09-26", "T-Mc Ongotan", "AU"),
        pow_("Week 3", "September 28–October 2", "2026-09-28", "2026-10-02", "Yam Concepcion", "MU"),
        pow_("Week 4", "October 5–9", "2026-10-05", "2026-10-09", "Justine Sanchez", "CSB"),
        pow_("Week 5", "October 12–16", "2026-10-12", "2026-10-16", "Cyrus Cuenco", "MU"),
        pow_("Week 6", "October 19–23", "2026-10-19", "2026-10-23", "Aldous Torculas", "SBU"),
        pow_("Week 7", "October 26–30", "2026-10-26", "2026-10-30", "Jimboy Estrada", "CSJL"),
        pow_("Week 8", "November 3–6", "2026-11-03", "2026-11-06", "Lawrence Mangubat", "JRU"),
        pow_("Week 9", "November 9–12", "2026-11-09", "2026-11-12", "EJ Castillo", "EAC")]})

save("ncaa102j", {
    "rounds": [13], "elim_label": "Group Stage", "playoff_label": "Playoffs",
    "sources": [SRC[102]],
    "groups": {"A": ["JRU", "CSB", "MU", "SBU", "LPU"], "B": ["UPHSD", "EAC", "CSJL", "AU", "SSCR"]},
    "playoffs": semis(groups_bracket(["SBU", "LPU"], ["AU", "SSCR"], ["JRU", "CSB", "MU"], ["UPHSD", "EAC", "CSJL"],
                                     pi_rule="ttb"),
                      ["W:q1", "W:q4"], ["W:q2", "W:q3"])})
