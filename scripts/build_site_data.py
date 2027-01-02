"""
Turns the scraped CSVs into one JSON file the website reads.

Inputs (one folder per season, e.g. data/s89/):
  games.csv
  player_game_stats.csv
  fsa.csv                (optional) columns: team,player   one row per FSA
  player_profiles.json   roster details keyed by team|box-score name
  season.json            (optional) "complete" flag and official awards
  game_leaders.json      (optional) per-game leaders for seasons without box scores

Seasons without box scores are built in "limited" mode, with scores, standings,
the bracket, and the official awards and leaders listed in season.json.

Output:
  site/data/s<season>.json  and  site/data/seasons.json (the season list)

Stages:
  1st Round      = each team's first 7 games (by date)
  2nd Round      = each team's games 8-14
  Regular Season = both rounds combined (id "season")
  Final Four     = semifinal and Finals games
  Extra Games    = seeding tiebreakers, excluded from aggregated stats

Usage:
  python build_site_data.py              # every season in data/
  python build_site_data.py --season 88  # one season
"""

import argparse
import json
import math
import os
import re
import unicodedata
from datetime import datetime

import pandas as pd
from historical_wikipedia import primary_title, article_url

DATA_ROOT = "data"
SITE_DATA = os.path.join("site", "data")
DATA = None   # data/s<season> or data/ncaa<season><m|j>, set in build_season()
PROFILE_SEASON = 89   # player_profiles.json describes this UAAP season

NCAA_MEN = {
    "AU": "Arellano Chiefs",
    "CSB": "Benilde Blazers",
    "CSJL": "Letran Knights",
    "EAC": "EAC Generals",
    "JRU": "JRU Heavy Bombers",
    "LPU": "Lyceum Pirates",
    "MU": "Mapúa Cardinals",
    "SBU": "San Beda Red Lions",
    "SSCR": "San Sebastian Stags",
    "UPHSD": "Perpetual Altas",
}
# Juniors' teams play under the school's code on LiveStats (CSB's juniors are La Salle Green Hills)
NCAA_JUNIORS = {
    "AU": "Arellano Braves",
    "CSB": "LSGH Greenies",
    "CSJL": "Letran Squires",
    "EAC": "EAC-ICA Brigadiers",
    "JRU": "JRU Light Bombers",
    "LPU": "Lyceum Junior Pirates",
    "MU": "Malayan Red Robins",
    "SBU": "San Beda Red Cubs",
    "SSCR": "San Sebastian Staglets",
    "UPHSD": "Perpetual Junior Altas",
}


def tournament(key):
    """Key -> league facts. UAAP keys are season numbers ("89"); NCAA keys are ncaa<season><m|j>."""
    junior = re.fullmatch(r"uaap(\d+)j", str(key))
    if junior:
        return {"key": str(key), "league": "UAAP", "season": int(junior.group(1)),
                "division": "Juniors'", "folder": str(key), "teams": UAAP_JUNIORS, "rating": "sp"}
    m = re.fullmatch(r"ncaa(\d+)([mj])", str(key))
    if m:
        juniors = m.group(2) == "j"
        return {"key": str(key), "league": "NCAA", "season": int(m.group(1)),
                "division": "Juniors'" if juniors else "Men's", "folder": str(key),
                "teams": NCAA_JUNIORS if juniors else NCAA_MEN, "rating": "pav"}
    return {"key": str(key), "league": "UAAP", "season": int(key), "division": "Men's",
            "folder": f"s{key}", "teams": TEAM_NAMES, "rating": "sp"}


def uaap_wikipedia_reference(info):
    season = info['season']
    if info['league'] != 'UAAP' or info['division'] != "Men's" or not 57 <= season <= 89:
        return None
    title = primary_title(season)
    return article_url(title) if title else None


def academic_year(info):
    if info['league'] == 'UAAP' and 57 <= info['season'] <= 89:
        start = info['season'] + 1937
        return f'{start}\u2013{start+1}'
    return None


def season_label(info):
    year = academic_year(info)
    return f"Season {info['season']}" + (f' ({year})' if year else '')


TEAM_NAMES = {
    "ADMU": "Ateneo Blue Eagles",
    "ADU": "Adamson Soaring Falcons",
    "DLSU": "De La Salle Green Archers",
    "FEU": "FEU Tamaraws",
    "NU": "NU Bulldogs",
    "UE": "UE Red Warriors",
    "UP": "UP Fighting Maroons",
    "UST": "UST Growling Tigers",
}

UAAP_JUNIORS = {
    "ADMU": "Ateneo Blue Eagles", "ADU": "Adamson Baby Falcons",
    "DLSU": "DLSZ Junior Archers", "FEU": "FEU-D Baby Tamaraws",
    "NU": "NUNS Bullpups", "UE": "UE Junior Warriors",
    "UP": "UPIS Junior Fighting Maroons", "UST": "UST Tiger Cubs",
}

def stage_defs(rounds, elim_label, playoff_label):
    """Stages for a tournament. Two elimination rounds (UAAP, NCAA Season 100 men)
    get 1st/2nd Round views; a single round robin or group stage is one view."""
    stages = ([{"id": "r1", "label": "1st Round"}, {"id": "r2", "label": "2nd Round"}] if len(rounds) == 2 else [])
    stages.append({"id": "season", "label": elim_label})
    return stages, {"id": "playoffs", "label": playoff_label}

# ---- qualification rules for player rankings ----
MIN_GAMES_SHARE = 0.5   # must play in at least half of the team's games in that stage
MIN_FGA_TOTAL = 30      # FG% and FGM rankings
MIN_3PA_TOTAL = 30      # 3P% and 3PM rankings
MIN_FTA_TOTAL = 30      # FT% and FTM rankings

# ---- UAAP Statistical Points (MVP race) ----
#   SP = ( 2 x [PTS + REB + w AST + w STL + BLK]
#          - TO - PENALTY_FOUL_POINTS x technical/unsportsmanlike/disqualifying fouls
#          + WIN_BONUS x wins ) / games played
# Checked against the official Season 88 SP ladder: this reproduces all 17
# published values (final ladder and 1st-round ladder) exactly.
# Assists and steals gained double weight starting in Season 85.
SP_ASSIST_STEAL_WEIGHT = 2
SP_MULTIPLIER = 2
SP_DECIMALS = 3
PENALTY_FOUL_POINTS = 5  # per technical / unsportsmanlike / disqualifying foul
WIN_BONUS = 15           # per team win the player played in

# ---- NCAA Player Average Value (PAV, the NCAA MVP race) ----
# Formula supplied by the user; verified against all five published Season 102
# Mythical Five PAVs using recorded technical/flagrant fouls from play-by-play.
PAV_STAT_WEIGHTS = {"pts": 1, "reb": 2, "ast": 2, "stl": 2, "blk": 2}
PAV_MULTIPLIER = 1
PAV_TOV = 2
PAV_PENALTY_FOUL_POINTS = 5
PAV_WIN_BONUS = 15

RATING = "sp"  # "sp" (UAAP) or "pav" (NCAA), set per tournament in build_season()


def rating_parts(s, wins, penalties):
    """Totals for one player -> (stats part, turnover part, penalty part, win bonus)."""
    if RATING == "pav":
        return (PAV_MULTIPLIER * sum(w * s[c] for c, w in PAV_STAT_WEIGHTS.items()),
                PAV_TOV * s["tov"], PAV_PENALTY_FOUL_POINTS * penalties, PAV_WIN_BONUS * wins)
    stats = s["pts"] + s["reb"] + s["blk"] + SP_ASSIST_STEAL_WEIGHT * (s["ast"] + s["stl"])
    return (SP_MULTIPLIER * stats,
            s["tov"], PENALTY_FOUL_POINTS * penalties, WIN_BONUS * wins)


def rating_average(total, games):
    average = total / games
    return round(average, SP_DECIMALS) if RATING == "sp" else math.floor(average * 100) / 100

COUNT_COLS = ["min", "pts", "fgm", "fga", "fg2m", "fg2a", "fg3m", "fg3a", "ftm",
              "fta", "oreb", "dreb", "reb", "ast", "tov", "stl", "blk", "pf",
              "plus_minus"]

# category key -> (label, higher_is_better)
PLAYER_CATS = {
    "pts": ("Points", True), "reb": ("Rebounds", True), "ast": ("Assists", True),
    "stl": ("Steals", True), "blk": ("Blocks", True), "tov": ("Turnovers", True),
    "pf": ("Fouls", True), "plus_minus": ("Plus/Minus", True), "min": ("Minutes", True),
    "fg_pct": ("FG%", True), "fgm": ("FG Made", True), "fga": ("FG Attempted", True),
    "fg3_pct": ("3P%", True), "fg3m": ("3P Made", True), "fg3a": ("3P Attempted", True),
    "ft_pct": ("FT%", True), "ftm": ("FT Made", True), "fta": ("FT Attempted", True),
    "sp": ("Statistical Points", True),
}

TEAM_CATS = {
    "pts": ("Points", True), "opp_pts": ("Opp Points", False), "diff": ("Point Diff", True),
    "reb": ("Rebounds", True), "ast": ("Assists", True), "stl": ("Steals", True),
    "blk": ("Blocks", True), "tov": ("Turnovers", False),
    "fg_pct": ("FG%", True), "fgm": ("FG Made", True), "fga": ("FG Attempted", True),
    "fg3_pct": ("3P%", True), "fg3m": ("3P Made", True), "fg3a": ("3P Attempted", True),
    "ft_pct": ("FT%", True), "ftm": ("FT Made", True), "fta": ("FT Attempted", True),
    "off_rtg": ("Off Rating", True), "def_rtg": ("Def Rating", False), "net_rtg": ("Net Rating", True),
}


def r1(x):
    return None if x is None or (isinstance(x, float) and math.isnan(x)) else round(float(x), 2 if RATING == "pav" else 1)


def pct(m, a):
    return round(m / a * 100, 2 if RATING == "pav" else 1) if a else None


def rank_values(values, higher_better, eligible):
    """Competition ranking (1, 2, 2, 4) among eligible rows; others get None."""
    pool = sorted([v for v, ok in zip(values, eligible) if ok and v is not None],
                  reverse=higher_better)
    ranks = []
    for v, ok in zip(values, eligible):
        if not ok or v is None:
            ranks.append(None)
        else:
            ranks.append(1 + sum(1 for p in pool if (p > v if higher_better else p < v)))
    return ranks


# ---------- load + tag rounds ----------

def load(rounds=(7, 7), player_aliases=None, *, score_archive=False, listed_fsas=()):
    """rounds: elimination games per team in each round, e.g. (7, 7) for the UAAP,
    (13,) for an NCAA group stage. A team's later games are playoffs."""
    games = pd.read_csv(os.path.join(DATA, "games.csv"))
    pgs_path = os.path.join(DATA, "player_game_stats.csv")
    has_box_scores = os.path.exists(pgs_path)
    limited = score_archive or not has_box_scores
    pgs = pd.DataFrame(columns=["game_id", "team", "player", "date", "opponent", "jersey", "starter",
                                "dnp", "fouls_drawn", "penalty_fouls"] + COUNT_COLS) if not has_box_scores \
        else pd.read_csv(pgs_path)
    if RATING == "pav" and has_box_scores:
        rules = ncaa_player_disambiguations(os.path.basename(DATA))
        jersey = pgs["jersey"].astype(str).str.replace(r"\.0$", "", regex=True)
        names = (pgs["team"] + "|" + pgs["player"] + "|" + jersey).map(rules).astype("string")
        pgs["player"] = names.fillna(pgs["player"])
    if player_aliases and has_box_scores:
        aliases = (pgs["team"] + "|" + pgs["player"]).map(player_aliases).astype("string")
        pgs["player"] = aliases.fillna(pgs["player"])
        if (aliases.notna() & pgs.duplicated(["game_id", "team", "player"], keep=False)).any():
            raise ValueError("Player alias creates duplicate box-score rows")
    games["when"] = pd.to_datetime(games["date"], format="%m/%d/%y", errors="coerce")
    # game_id follows play order; use it when some dates are unknown (Seasons 84-85)
    order = ["when", "game_id"] if games["when"].notna().all() else ["game_id"]

    # one row per team per game, numbered in date order
    tg = pd.concat([
        games[["game_id", "when", "team_a", "team_b", "score_a", "score_b"]]
        .rename(columns={"team_a": "team", "team_b": "opponent", "score_a": "pts", "score_b": "opp_pts"}),
        games[["game_id", "when", "team_b", "team_a", "score_b", "score_a"]]
        .rename(columns={"team_b": "team", "team_a": "opponent", "score_b": "pts", "score_a": "opp_pts"}),
    ]).sort_values(["team"] + order)
    tg["team_game_no"] = tg.groupby("team").cumcount() + 1
    first, total = rounds[0], sum(rounds)
    tg["stage"] = tg["team_game_no"].map(
        lambda n: "r1" if n <= first else ("r2" if n <= total else "playoffs"))

    tg["win"] = tg["pts"] > tg["opp_pts"]
    pgs = pgs.merge(tg[["game_id", "team", "stage", "team_game_no", "win", "when"]], on=["game_id", "team"])
    if "penalty_fouls" not in pgs.columns:
        print("  ! no penalty_fouls column yet - run: python scrape_uaap.py --fouls")
        pgs["penalty_fouls"] = 0
    pgs["penalty_fouls"] = pgs["penalty_fouls"].fillna(0).astype(int)

    fsa = {tuple(player["id"].split("|", 1)) for player in listed_fsas if player.get("id")}
    fsa_path = os.path.join(DATA, "fsa.csv")
    if os.path.exists(fsa_path):
        f = pd.read_csv(fsa_path)
        fsa.update(zip(f["team"].str.strip(), f["player"].str.strip()))
        known = set(zip(pgs["team"], pgs["player"]))
        for k in sorted(fsa - known):
            print(f"  ! FSA not found in box scores (check spelling): {k}")
    elif not fsa and not limited and not os.path.basename(DATA).startswith("ncaa"):
        print("  (no data/fsa.csv yet - every player will show as local)")

    return games, tg, pgs, fsa, limited, order


def stage_filter(df, stage):
    if stage == "season":
        return df[df["stage"].isin(["r1", "r2"])]
    return df[df["stage"] == stage]


# ---------- standings ----------

def standings(tg_stage, h2h_diff=False):
    """h2h_diff: also break ties on head-to-head point differential (NCAA rule)."""
    tg_stage = tg_stage.assign(win=tg_stage["pts"] > tg_stage["opp_pts"])
    rows = []
    for team, d in tg_stage.groupby("team"):
        w, gp = int(d["win"].sum()), len(d)
        last = d.sort_values("team_game_no")["win"].tolist()
        streak_type = "W" if last[-1] else "L"
        streak = 0
        for x in reversed(last):
            if (x and streak_type == "W") or (not x and streak_type == "L"):
                streak += 1
            else:
                break
        rows.append({
            "team": team, "gp": gp, "w": w, "l": gp - w,
            "pct": round(w / gp, 3) if gp else 0,
            "pf": r1(d["pts"].mean()), "pa": r1(d["opp_pts"].mean()),
            "diff": r1((d["pts"] - d["opp_pts"]).mean()),
            "streak": f"{streak_type}{streak}",
        })

    def h2h_wins(team, group):
        d = tg_stage[(tg_stage["team"] == team) & (tg_stage["opponent"].isin(group))]
        return int(d["win"].sum())

    def h2h_margin(team, group):
        if not h2h_diff:
            return 0
        d = tg_stage[(tg_stage["team"] == team) & (tg_stage["opponent"].isin(group))]
        return int((d["pts"] - d["opp_pts"]).sum())

    # sort: win% -> head-to-head among tied teams -> point differential
    rows.sort(key=lambda r: -r["pct"])
    out, i = [], 0
    while i < len(rows):
        j = i
        while j < len(rows) and rows[j]["pct"] == rows[i]["pct"]:
            j += 1
        tied = rows[i:j]
        names = [r["team"] for r in tied]
        tied.sort(key=lambda r: (-h2h_wins(r["team"], names), -h2h_margin(r["team"], names), -(r["diff"] or 0)))
        out.extend(tied)
        i = j

    leader = out[0]
    for pos, r in enumerate(out, start=1):
        r["rank"] = pos
        gb = ((leader["w"] - r["w"]) + (r["l"] - leader["l"])) / 2
        r["gb"] = "—" if gb == 0 else (f"{gb:g}")
    return out


def published_seed_order(rows, config):
    """Use sourced seeds only when the computed W-L records match that snapshot."""
    published = config.get('official_elimination_order', [])
    records = lambda values: {row['team']: (row['w'], row['l']) for row in values}
    if not published or records(rows) != records(published):
        return rows
    ranks = {row['team']: row['rank'] for row in published}
    return [{**row, 'rank': ranks[row['team']]} for row in sorted(rows, key=lambda row: ranks[row['team']])]


# ---------- team stats ----------

def team_stats(pgs_stage, tg_stage):
    box = pgs_stage.groupby(["game_id", "team"])[COUNT_COLS].sum().reset_index()
    opp = box[["game_id", "team", "pts", "reb", "tov"]].rename(
        columns={"team": "opponent", "pts": "opp_pts", "reb": "opp_reb", "tov": "opp_tov"})
    box = box.merge(tg_stage[["game_id", "team", "opponent"]], on=["game_id", "team"])
    box = box.merge(opp, on=["game_id", "opponent"])
    box["poss"] = box["fga"] - box["oreb"] + box["tov"] + 0.44 * box["fta"]

    rows = []
    for team, d in box.groupby("team"):
        gp = len(d)
        s = d.sum(numeric_only=True)
        row = {"team": team, "gp": gp}
        for c in ["pts", "opp_pts", "reb", "oreb", "dreb", "ast", "stl", "blk", "tov",
                  "fgm", "fga", "fg3m", "fg3a", "ftm", "fta"]:
            row[c] = r1(s[c] / gp)
        row["diff"] = r1((s["pts"] - s["opp_pts"]) / gp)
        row["fg_pct"] = pct(s["fgm"], s["fga"])
        row["fg3_pct"] = pct(s["fg3m"], s["fg3a"])
        row["ft_pct"] = pct(s["ftm"], s["fta"])
        row["off_rtg"] = r1(s["pts"] / s["poss"] * 100)
        row["def_rtg"] = r1(s["opp_pts"] / s["poss"] * 100)
        row["net_rtg"] = r1(row["off_rtg"] - row["def_rtg"])
        rows.append(row)

    for cat, (_, hib) in TEAM_CATS.items():
        ranks = rank_values([r[cat] for r in rows], hib, [True] * len(rows))
        for r, rk in zip(rows, ranks):
            r.setdefault("ranks", {})[cat] = rk
    return sorted(rows, key=lambda r: -r["pts"])


def score_team_stats(tg_stage):
    """Team averages for seasons without box scores: scoring only."""
    rows = []
    for team, d in tg_stage.groupby("team"):
        rows.append({"team": team, "gp": len(d), "pts": r1(d["pts"].mean()), "opp_pts": r1(d["opp_pts"].mean()),
                     "diff": r1((d["pts"] - d["opp_pts"]).mean())})
    for cat in ("pts", "opp_pts", "diff"):
        ranks = rank_values([r[cat] for r in rows], TEAM_CATS[cat][1], [True] * len(rows))
        for r, rk in zip(rows, ranks):
            r.setdefault("ranks", {})[cat] = rk
    return sorted(rows, key=lambda r: -r["pts"])


# ---------- player stats ----------

def player_stats(pgs_stage, tg_stage, fsa):
    team_gp = tg_stage.groupby("team").size().to_dict()
    rows = []
    for (team, player), d in pgs_stage.groupby(["team", "player"]):
        played = d[~d["dnp"]]
        gp = len(played)
        if gp == 0:
            continue
        s = played[COUNT_COLS].sum()
        row = {
            "id": f"{team}|{player}", "player": player, "team": team,
            "jersey": str(d["jersey"].iloc[-1]), "fsa": (team, player) in fsa,
            "gp": gp, "gs": int(played["starter"].sum()) if played["starter"].notna().all() else None,
            "team_gp": team_gp.get(team, 0),
        }
        for c in ["min", "pts", "reb", "oreb", "dreb", "ast", "stl", "blk", "tov", "pf",
                  "fgm", "fga", "fg3m", "fg3a", "ftm", "fta", "plus_minus"]:
            row[c] = r1(s[c] / gp) if played[c].notna().all() else None
        row["fg_pct"] = pct(s["fgm"], s["fga"])
        row["fg3_pct"] = pct(s["fg3m"], s["fg3a"])
        row["ft_pct"] = pct(s["ftm"], s["fta"])
        tsa = 2 * (s["fga"] + 0.44 * s["fta"])
        row["ts_pct"] = r1(s["pts"] / tsa * 100) if tsa else None
        row["efg_pct"] = pct(s["fgm"] + 0.5 * s["fg3m"], s["fga"])
        row["totals"] = {c: (r1(s[c]) if c == "min" else int(s[c]))
                         for c in ["min", "pts", "reb", "ast", "stl", "blk", "tov",
                                   "pf", "plus_minus", "fgm", "fga", "fg3m", "fg3a",
                                   "ftm", "fta"]}
        row["qualified"] = gp >= math.ceil(row["team_gp"] * MIN_GAMES_SHARE)

        wins, penalties = int(played["win"].sum()), int(played["penalty_fouls"].sum())
        stat_part, tov_part, pen_part, bonus_part = rating_parts(s, wins, penalties)
        sp_total = stat_part - tov_part - pen_part + bonus_part
        row["sp"] = rating_average(sp_total, gp)
        row["sp_parts"] = {  # per-game pieces, so the site can show the working
            "stats": r1(stat_part / gp), "tov": r1(tov_part / gp),
            "penalty": r1(pen_part / gp), "bonus": r1(bonus_part / gp),
        }
        row["totals"].update({"wins": wins, "penalty_fouls": penalties, "sp": round(float(sp_total), 1)})
        rows.append(row)

    def eligible(cat, r):
        if not r["qualified"]:
            return False
        if cat in ("fg_pct", "fgm"):
            return r["totals"]["fga"] >= MIN_FGA_TOTAL
        if cat in ("fg3_pct", "fg3m"):
            return r["totals"]["fg3a"] >= MIN_3PA_TOTAL
        if cat in ("ft_pct", "ftm"):
            return r["totals"]["fta"] >= MIN_FTA_TOTAL
        return True

    for cat, (_, hib) in PLAYER_CATS.items():
        ranks = rank_values([r[cat] for r in rows], hib, [eligible(cat, r) for r in rows])
        for r, rk in zip(rows, ranks):
            r.setdefault("ranks", {})[cat] = rk
    return sorted(rows, key=lambda r: -(r["pts"] or 0))


def player_records(pgs_stage, tg_stage):
    records = []
    categories = [
        ("min", "Minutes"),
        ("pts", "Points"),
        ("reb", "Rebounds"),
        ("ast", "Assists"),
        ("stl", "Steals"),
        ("blk", "Blocks"),
        ("tov", "Turnovers"),
        ("pf", "Fouls"),
        ("plus_minus", "Plus/Minus"),
        ("fgm", "FG Made"),
        ("fga", "FG Attempted"),
        ("fg3m", "3P Made"),
        ("fg3a", "3P Attempted"),
        ("ftm", "FT Made"),
        ("fta", "FT Attempted"),
    ]
    played = pgs_stage[~pgs_stage["dnp"]]
    # Qualification is based on games played by the team, not on how many
    # games happen to have player-stat rows. Always round the 50% threshold up
    # (for example, 13 team games requires 7 player appearances).
    team_gp = tg_stage.groupby("team").size().to_dict()
    for key, label in categories:
        rows = played.groupby(["team", "player"]).agg(
            gp=("game_id", "nunique"),
            value=(key, "mean"),
        ).reset_index()
        rows["value"] = rows["value"].round(2 if RATING == "pav" else 1)
        rows = rows[rows["value"].notna()]  # a stat the sheets do not print (Season 76 plus-minus) has no leaders
        if rows.empty:
            continue
        rows = rows[
            rows.apply(
                lambda r: r["gp"] >= math.ceil(team_gp.get(r["team"], 0) * MIN_GAMES_SHARE),
                axis=1,
            )
        ]
        ordered = rows.sort_values("value", ascending=False).head(10)
        records.append({
            "key": key,
            "label": label,
            "players": [
                {"id": f"{r.team}|{r.player}", "team": r.team, "player": r.player,
                 "gp": int(r.gp), "value": r.value}
                for r in ordered.itertuples()
            ],
        })

    if played.empty:
        fouled_out = pd.DataFrame(columns=["team", "player", "gp", "value"])
    else:
        fouled_out = played.groupby(["team", "player"]).agg(
            gp=("game_id", "nunique"),
            value=("pf", lambda fouls: int((fouls >= 5).sum())),
        ).reset_index()
        fouled_out = fouled_out[
            fouled_out.apply(
                lambda r: (
                    r["gp"] >= math.ceil(team_gp.get(r["team"], 0) * MIN_GAMES_SHARE)
                    and r["value"] > 0
                ),
                axis=1,
            )
        ].sort_values(["value", "player"], ascending=[False, True]).head(10)
    records.append({
        "key": "fouled_out",
        "label": "Most Fouled Out (5 fouls)",
        "per_game": False,
        "decimals": 0,
        "players": [
            {"id": f"{r.team}|{r.player}", "team": r.team, "player": r.player,
             "gp": int(r.gp), "value": int(r.value)}
            for r in fouled_out.itertuples()
        ],
    })
    return records


def high_game_records(pgs_stage):
    categories = [
        ("min", "Minutes"),
        ("pts", "Points"),
        ("reb", "Rebounds"),
        ("ast", "Assists"),
        ("stl", "Steals"),
        ("blk", "Blocks"),
        ("tov", "Turnovers"),
        ("pf", "Fouls"),
        ("plus_minus", "Plus/Minus"),
        ("fgm", "FG Made"),
        ("fga", "FG Attempted"),
        ("fg3m", "3P Made"),
        ("fg3a", "3P Attempted"),
        ("ftm", "FT Made"),
        ("fta", "FT Attempted"),
    ]
    played = pgs_stage[~pgs_stage["dnp"]].copy()
    team_gp = pgs_stage.groupby("team")["game_id"].nunique().to_dict()
    player_gp = played.groupby(["team", "player"])["game_id"].nunique()
    qualified = {
        key for key, gp in player_gp.items()
        if gp >= math.ceil(team_gp.get(key[0], 0) * MIN_GAMES_SHARE)
    }
    if not played.empty:
        played = played[
            played.apply(lambda r: (r["team"], r["player"]) in qualified, axis=1)
        ]

    records = []
    for key, label in categories:
        if played.empty:
            leaders = []
        else:
            high = played[key].max()
            best_games = played[played[key] == high].sort_values(["date", "team", "player"])
            leaders = [
                {
                    "id": f"{r.team}|{r.player}",
                    "team": r.team,
                    "player": r.player,
                    "value": getattr(r, key),
                    "date": r.date,
                    "opp": r.opponent,
                    "game_id": int(r.game_id),
                }
                for r in best_games.itertuples()
            ]
        records.append({"key": key, "label": label, "leaders": leaders})
    return records


REGULATION_MINUTES = 40
OVERTIME_MINUTES = 5
PLAYERS_ON_COURT = 5
# Keep the total foul deduction at the limit equal to 0.4 * 6 for a six-foul game.
GAME_SCORE_FOUL_COST = 0.4 * 6 / 5


def game_score(row, game_minutes):
    production = (
        row["pts"] + 0.4 * row["fgm"] - 0.7 * row["fga"]
        - 0.4 * (row["fta"] - row["ftm"])
        + 0.7 * row["oreb"] + 0.3 * row["dreb"]
        + row["ast"] + row["stl"] + 0.7 * row["blk"]
        - row["tov"]
    )
    return round(production * REGULATION_MINUTES / game_minutes - GAME_SCORE_FOUL_COST * row["pf"], 1)


def top_game_scores(pgs_stage):
    if pgs_stage.empty:
        return []
    # Published player minutes can add up to slightly less than the actual game length.
    # Round the larger team total to the nearest regulation or overtime length.
    team_minutes = pgs_stage.groupby(["game_id", "team"])["min"].sum()
    minutes_per_period = PLAYERS_ON_COURT * OVERTIME_MINUTES
    game_lengths = (team_minutes.groupby(level="game_id").max().div(minutes_per_period)
                    .round().mul(OVERTIME_MINUTES).clip(lower=REGULATION_MINUTES))
    played = pgs_stage[~pgs_stage["dnp"]].copy()
    team_gp = pgs_stage.groupby("team")["game_id"].nunique().to_dict()
    player_gp = played.groupby(["team", "player"])["game_id"].nunique()
    qualified = {
        key for key, gp in player_gp.items()
        if gp >= math.ceil(team_gp.get(key[0], 0) * MIN_GAMES_SHARE)
    }
    if played.empty:
        return []
    played = played[
        played.apply(lambda r: (r["team"], r["player"]) in qualified, axis=1)
    ]
    if played.empty:
        return []
    played["game_minutes"] = played["game_id"].map(game_lengths)
    played["game_score"] = played.apply(lambda row: game_score(row, row["game_minutes"]), axis=1)
    played = played.dropna(subset=["game_score"]).sort_values(["game_score", "game_id", "team", "player"],
                                 ascending=[False, True, True, True]).head(10)
    return [
        {
            "game_id": int(r.game_id),
            "date": r.date,
            "team": r.team,
            "player": r.player,
            "opp": r.opponent,
            "game_score": r.game_score,
            "game_minutes": int(r.game_minutes),
            "pts": int(r.pts),
            "fgm": int(r.fgm),
            "fga": int(r.fga),
            "fg3m": int(r.fg3m),
            "ftm": int(r.ftm),
            "fta": int(r.fta),
            "oreb": int(r.oreb),
            "dreb": int(r.dreb),
            "reb": int(r.reb),
            "ast": int(r.ast),
            "stl": int(r.stl),
            "blk": int(r.blk),
            "tov": int(r.tov),
            "pf": int(r.pf),
        }
        for r in played.itertuples()
    ]


def closest_games(results, stage):
    rows = []
    for g in results:
        if stage != "season" and g["stage"] != stage:
            continue
        if stage == "season" and g["stage"] not in ("r1", "r2"):
            continue
        rows.append({
            **g,
            "margin": abs(g["score_a"] - g["score_b"]),
        })
    rows.sort(key=lambda g: (g["margin"], g["game_id"]))
    return rows[:10]


def game_logs(pgs, tg, *, exact_time=False):
    opp = tg.set_index(["game_id", "team"])[["opponent", "pts", "opp_pts", "when"]]
    logs = {}
    for _, r in pgs.sort_values(["team_game_no"]).iterrows():
        o = opp.loc[(r["game_id"], r["team"])]
        logs.setdefault(f"{r['team']}|{r['player']}", []).append({
            "game_id": int(r["game_id"]), "date": o["when"].strftime("%b %d"),
            "stage": r["stage"], "opp": o["opponent"],
            "result": f"{'W' if o['pts'] > o['opp_pts'] else 'L'} {int(o['pts'])}-{int(o['opp_pts'])}",
            "starter": bool(r["starter"]) if pd.notna(r["starter"]) else None,
            **({"seconds": round(r["min"] * 60)} if exact_time else {}),
            "min": r1(r["min"]), "pts": int(r["pts"]), "reb": int(r["reb"]),
            "ast": int(r["ast"]), "stl": int(r["stl"]), "blk": int(r["blk"]),
            "tov": int(r["tov"]), "fgm": int(r["fgm"]), "fga": int(r["fga"]),
            "fg3m": int(r["fg3m"]), "fg3a": int(r["fg3a"]), "ftm": int(r["ftm"]),
            "fta": int(r["fta"]), "pm": int(r["plus_minus"]) if pd.notna(r["plus_minus"]) else None,
            "pf": int(r["pf"]) if pd.notna(r["pf"]) else None,
        })
    return logs


def sp_trends(pgs, tg):
    """Regular-season rating averages by team game number, with DNPs held flat."""
    season_games = stage_filter(tg, "season").groupby("team").size()
    played = stage_filter(pgs, "season")
    played = played[~played["dnp"]]
    trends = {}
    for (team, player), games in played.groupby(["team", "player"]):
        by_number = games.groupby("team_game_no")
        total, appearances = 0, 0
        points = []
        for number in range(1, int(season_games[team]) + 1):
            game_sp = None
            if number in by_number.groups:
                entries = by_number.get_group(number)
                stats, turnovers, penalties, bonus = rating_parts(
                    entries[COUNT_COLS].sum(), entries["win"].sum(), entries["penalty_fouls"].sum())
                game_sp = int(stats - turnovers - penalties + bonus)
                total += game_sp
                appearances += len(entries)
            point = None
            if appearances:
                point = {"average": rating_average(total, appearances), "game_sp": game_sp}
            points.append(point)
        trends[f"{team}|{player}"] = points
    return trends


def box_scores(pgs, quarter_points=None):
    count_fields = (
        "pts", "fgm", "fga", "fg2m", "fg2a", "fg3m", "fg3a", "ftm", "fta",
        "oreb", "dreb", "reb", "ast", "tov", "stl", "blk", "pf", "fouls_drawn",
        "plus_minus", "penalty_fouls",
    )
    count_fields += tuple(field for field in ('blocks_received', 'source_ofd') if field in pgs.columns)
    scores = {}
    quarter_points = quarter_points or {}
    for row in pgs.itertuples(index=False):
        # points in quarters 1-4 and overtime, where the owner's sheet has the breakdown (Season 81)
        quarters = quarter_points.get(str(int(row.game_id)), {}).get(row.team, {})
        points = quarters.get(str(int(row.jersey))) if pd.notna(row.jersey) else None
        if points is None and quarters and not row.dnp:
            points = [0, 0, 0, 0, 0]
        scores.setdefault(int(row.game_id), {}).setdefault(row.team, []).append({
            **({"q": points} if points is not None else {}),
            "player": row.player,
            "jersey": int(row.jersey) if pd.notna(row.jersey) else None,
            "starter": bool(row.starter) if pd.notna(row.starter) else None,
            "dnp": bool(row.dnp),
            "seconds": round(row.min * 60),
            **{field: int(getattr(row, field)) if pd.notna(getattr(row, field)) else None
               for field in count_fields},
        })
    return scores


# ---------- playoffs ----------

def playoff_rounds(results, standings_rows, complete):
    """Label each playoff game. Only finished seasons get full labels:
    the last pairing is the Finals, each finalist's previous opponent is its
    semifinal, and anything earlier is a seeding playoff."""
    games = [g for g in results if g["stage"] == "playoffs"]
    if not games:
        return {}, None
    if not complete:
        return {g["game_id"]: "Playoffs" for g in games}, None

    def pair(g):
        return frozenset((g["team_a"], g["team_b"]))

    def winner(g):
        return g["team_a"] if g["score_a"] > g["score_b"] else g["team_b"]

    final_pair = pair(games[-1])
    labels, i = {}, len(games) - 1
    while i >= 0 and pair(games[i]) == final_pair:
        labels[games[i]["game_id"]] = "Finals"
        i -= 1
    semis = {}
    for team in final_pair:
        before = [g for g in games[:i + 1] if team in pair(g)]
        if not before:
            continue
        semi_pair = pair(before[-1])
        semis[team] = semi_pair
        j = len(before) - 1
        while j >= 0 and pair(before[j]) == semi_pair:
            labels[before[j]["game_id"]] = "Semifinals"
            j -= 1
    for g in games:
        labels.setdefault(g["game_id"], "Seeding playoff")

    # seeds: elimination order, with each seeding-playoff winner moved above its loser
    order = [r["team"] for r in standings_rows]
    for g in games:
        if labels[g["game_id"]] == "Seeding playoff":
            w = winner(g)
            l = g["team_b"] if w == g["team_a"] else g["team_a"]
            if order.index(w) > order.index(l):
                order.remove(w)
                order.insert(order.index(l), w)
    final_four = sorted({t for p in semis.values() for t in p}, key=order.index)

    def series(p, label):
        gs = [g for g in games if pair(g) == p and labels[g["game_id"]] == label]
        wins = {t: sum(winner(g) == t for g in gs) for t in p}
        return {
            "teams": sorted(p, key=order.index),
            "wins": wins,
            # the last game decides a series (a twice-to-beat semi can end 1-1)
            "winner": winner(gs[-1]),
            "games": [g["game_id"] for g in gs],
        }

    champion = winner(games[-1])
    bracket = {
        "seeds": final_four,
        "seeding": [{"game_id": g["game_id"], "teams": [g["team_a"], g["team_b"]], "winner": winner(g)}
                    for g in games if labels[g["game_id"]] == "Seeding playoff"],
        "semis": [series(p, "Semifinals") for p in
                  sorted(set(semis.values()), key=lambda p: min(order.index(t) for t in p))],
        "finals": series(final_pair, "Finals"),
        "champion": champion,
        "runner_up": next(t for t in final_pair if t != champion),
    }
    return labels, bracket


def configured_playoffs(results, cfg):
    """Playoffs described in season.json. Each round lists its
    series; a team can be given as a code, or as "W:<series id>" / "L:<series id>"
    for the winner/loser of an earlier series, so an unfinished bracket fills in
    as games are added.

    Series rules: "single" (one game), "ttb" (the first team is twice-to-beat:
    it needs one win, the other team needs two) and "bo3" (best of three)."""
    games = [g for g in results if g["stage"] == "playoffs"]

    def winner(g):
        return g["team_a"] if g["score_a"] > g["score_b"] else g["team_b"]

    done, labels, rounds, seed_of = {}, {}, [], {}
    for rnd in cfg["rounds"]:
        out = []
        for s in rnd["series"]:
            teams = []
            for t in s["teams"]:
                ref = re.fullmatch(r"([WL]):(\w+)", t)
                if ref:
                    prev = done.get(ref.group(2))
                    pick = prev and (prev["winner"] if ref.group(1) == "W" else prev["loser"])
                    teams.append(pick or None)
                else:
                    teams.append(t)
            sources = {i: t for i, t in enumerate(s["teams"]) if re.fullmatch(r"[WL]:\w+", t)}
            rule = s.get("rule", "single")
            game_ids = s.get("game_ids")
            gs = [g for g in games if g["game_id"] not in labels
                  and (game_ids is None or g["game_id"] in game_ids)
                  and {g["team_a"], g["team_b"]} == set(teams)] if all(teams) else []
            wins = {t: sum(winner(g) == t for g in gs) for t in teams if t}
            need = {t: (1 if rule == "single" or (rule == "ttb" and i == 0) else 2)
                    for i, t in enumerate(teams) if t}
            win_team = next((t for t in teams if t and wins[t] >= need[t]), None)
            seeds = s.get("seeds")
            if not seeds:  # carry seeds forward from earlier rounds (A1 vs. B3)
                seeds = [seed_of.get(t) for t in teams]
                seeds = seeds if all(seeds) else None
            for t, sd in zip(teams, s.get("seeds") or []):
                if t and sd:
                    seed_of.setdefault(t, sd)
            series = {
                "id": s["id"], "teams": teams, "seeds": seeds, "rule": rule,
                "wins": wins, "winner": win_team,
                "loser": next((t for t in teams if t != win_team), None) if win_team else None,
                "games": [g["game_id"] for g in gs],
                "from": {str(i): src for i, src in sources.items()},
            }
            if s.get("note"):
                series["note"] = s["note"]
            done[s["id"]] = series
            for g in gs:
                labels[g["game_id"]] = rnd["name"] if len(rnd["name"]) < 20 else rnd.get("short", rnd["name"])
            out.append(series)
        rounds.append({"name": rnd["name"], "note": rnd.get("note", ""), "series": out})
    for g in games:
        labels.setdefault(g["game_id"], "Playoffs")
        if labels[g["game_id"]] == "Playoffs":
            print(f"  ! playoff game {g['game_id']} ({g['team_a']} vs {g['team_b']}) is not in any series")

    final = done.get(cfg.get("final", "f"))
    bracket = {"format": "rounds", "rounds": rounds,
               "champion": final and final["winner"], "runner_up": final and final["loser"]}
    if final and final["games"]:
        bracket["finals"] = final
    return labels, bracket


def classic_final_four(bracket, results):
    """Turn a finished configured UAAP bracket (seeding games, Semifinals, Finals) into the
    seeds/seeding/semis/finals shape playoff_rounds() produces, so every Final Four season
    renders the same bracket. Other formats (such as Season 82's stepladder) return None."""
    names = [r["name"] for r in bracket.get("rounds", [])]
    if not bracket.get("champion") or names[-2:] != ["Semifinals", "Finals"] \
            or any(n not in ("Seeding playoffs", "Semifinals", "Finals") for n in names):
        return None
    by_id = {g["game_id"]: g for g in results}
    rounds = {r["name"]: r["series"] for r in bracket["rounds"]}
    semis = rounds["Semifinals"]
    seed_of = {t: sd for s in semis for t, sd in zip(s["teams"], s.get("seeds") or [])}
    if len(seed_of) != 4:
        return None

    def winner(game_id):
        g = by_id[game_id]
        return g["team_a"] if g["score_a"] > g["score_b"] else g["team_b"]

    def series(s):
        teams = sorted(s["teams"], key=lambda t: seed_of.get(t, 99))
        return {"teams": teams, "wins": s["wins"], "winner": s["winner"], "games": s["games"]}

    return {
        "seeds": sorted(seed_of, key=seed_of.get),
        "seeding": [{"game_id": gid, "teams": [by_id[gid]["team_a"], by_id[gid]["team_b"]], "winner": winner(gid)}
                    for s in rounds.get("Seeding playoffs", []) for gid in s["games"]],
        "semis": [series(s) for s in sorted(semis, key=lambda s: min(seed_of[t] for t in s["teams"]))],
        "finals": series(rounds["Finals"][0]),
        "champion": bracket["champion"],
        "runner_up": bracket["runner_up"],
    }


def series_averages(pgs, team, player, game_ids):
    d = pgs[(pgs["team"] == team) & (pgs["player"] == player)
            & (pgs["game_id"].isin(game_ids)) & ~pgs["dnp"]]
    if d.empty:
        return None
    s = d[COUNT_COLS].sum()
    gp = len(d)
    avg = {c: r1(s[c] / gp) for c in ["min", "pts", "reb", "ast", "stl", "blk", "tov"]}
    avg.update({"gp": gp, "fg_pct": pct(s["fgm"], s["fga"]), "fg3_pct": pct(s["fg3m"], s["fg3a"]),
                "ft_pct": pct(s["ftm"], s["fta"])})
    return avg


# ---------- player profiles across seasons ----------

def playing_year(year, season):
    """Project a Season 89 year backward, including documented residency seasons."""
    if season == PROFILE_SEASON:
        return year
    match = re.fullmatch(r"(\d+)(?:st|nd|rd|th) year", year or "")
    number = int(match.group(1)) - (PROFILE_SEASON - season) if match else 0
    return ordinal_year(number) if number >= 1 else None


def ordinal_year(number):
    suffix = {1: "st", 2: "nd", 3: "rd"}.get(number, "th")
    return f"{number}{suffix} year"


def apply_career_timelines(season, profiles, pgs):
    """Use documented debuts and season IDs across the available UAAP window."""
    path = os.path.join(DATA_ROOT, "uaap_careers.json")
    with open(path, encoding="utf-8") as f:
        careers = json.load(f)
    played_ids = set(pgs.loc[~pgs["dnp"], ["team", "player"]].itertuples(index=False, name=None))
    for career in careers:
        played = career["played"]
        ids = {str(n): career.get("ids", {}).get(str(n), career["id"]) for n in played}
        player_id = ids.get(str(season))
        if not player_id:
            continue
        if tuple(player_id.split("|", 1)) not in played_ids:
            raise ValueError(f"Season {season}: career entry has no appearance for {player_id}")
        profile = profiles.setdefault(player_id, {})
        if career.get("full_name"):
            profile["full_name"] = career["full_name"]
        profile["history_ids"] = {**profile.get("history_ids", {}), **ids}
        if career.get("history_only"):
            continue
        debut = min(played)
        excluded = career.get("timeline_excluded_seasons", [])

        def timeline_year(number):
            return ordinal_year(number - debut + 1 - sum(debut <= n <= number for n in excluded))

        notes = dict(profile.get("season_notes", {}))
        if 84 in played:
            notes["84"] = {
                "team": ids["84"].split("|", 1)[0],
                "text": "Played · full box scores unavailable",
                "source": career["source"],
            }
        transfers = career.get("transfers", {})
        if transfers:
            profile["career_movements"] = {**profile.get("career_movements", {}), **transfers}
        for gap, transfer in transfers.items():
            if int(gap) in played:
                raise ValueError(f"Season {gap}: transfer residency overlaps an appearance for {career['id']}")
            notes.setdefault(gap, {"team": transfer["team"], "text": transfer.get("reason", "Sat out for transfer residency"),
                                   "source": transfer["source"]})
        if transfers:
            limit = career.get("eligibility_limit", 5)
            deducted = sum(transfer["deducted"] for gap, transfer in transfers.items() if int(gap) <= season)
            profile.update(transfer_deductions=transfers, eligibility_limit=limit)
            if deducted:
                used = sum(n <= season for n in played) + deducted
                latest = max(gap for gap in transfers if int(gap) <= season)
                profile["transfer_eligibility"] = {
                    "deducted": deducted, "remaining": max(limit - used, 0), "after": season,
                    "cap_only": True, "source": transfers[latest]["source"],
                    "limit_source": career.get("eligibility_limit_source"),
                }
        for gap, note in career.get("notes", {}).items():
            notes.setdefault(gap, {"source": career["source"], **note})
        movements = career.get("movements", {})
        for movement_season, movement in movements.items():
            notes.setdefault(movement_season, {
                "team": movement.get("to", ids.get(movement_season, career["id"]).split("|", 1)[0]),
                "text": movement.get("reason", f"Transferred from {movement.get('from', 'another UAAP school')}"),
                "source": movement.get("source", career.get("source")),
            })
        if movements:
            profile["career_movements"] = {**profile.get("career_movements", {}), **movements}
        for n, note in notes.items():
            if int(n) >= debut:
                notes[n] = {**note, "year": timeline_year(int(n))}
        profile.update(
            year=timeline_year(season),
            timeline_debut=debut,
            competition_seasons=played,
            season_notes=notes,
        )
        if excluded:
            profile["timeline_excluded_seasons"] = excluded

    with open(os.path.join(DATA_ROOT, "uaap_career_status.json"), encoding="utf-8") as f:
        statuses = json.load(f)
    for status in statuses:
        if status["season"] != season:
            continue
        for player_id in status["players"]:
            if tuple(player_id.split("|", 1)) not in played_ids:
                raise ValueError(f"Season {season}: career status has no appearance for {player_id}")
            profiles.setdefault(player_id, {})["career_status"] = {
                "label": status["label"], "source": status["source"],
            }


def published_roster_profiles(roster, limited):
    profiles = {}
    for team, players in roster["teams"].items():
        for player in players:
            player_id = f"{team}|{player['short_name']}"
            if player_id in profiles:
                raise ValueError(f"Duplicate published roster player: {player_id}")
            if not limited:
                profiles[player_id] = {
                    "full_name": player["name"],
                    "position": player.get("position"),
                    "lineup_status": player["status"],
                    "history_ids": player.get("history_ids", {}),
                }
                continue
            profiles[player_id] = {
                "full_name": re.sub(r"\s+\(c\)$", "", player["name"]),
                "jersey": player.get("jersey"),
                "height": player.get("height"),
                "position": player.get("position"),
                "year": ordinal_year(player["year"]) if player.get("year") else None,
                "roster_status": player.get("status") or "Listed on the published roster",
                "history_ids": player.get("history_ids", {}),
            }
    return profiles


def season_profiles(season, pgs):
    """Backfill Season 89 roster details, then apply season-specific profiles."""
    path = os.path.join(DATA_ROOT, f"s{PROFILE_SEASON}", "player_profiles.json")
    profiles = {}
    if os.path.exists(path):
        with open(path, encoding="utf-8") as f:
            profiles = json.load(f)
    for profile in profiles.values():
        if "season_notes" in profile:
            profile["season_notes"] = {
                key: {"year": playing_year(profile.get("year"), int(key)), **note}
                for key, note in profile["season_notes"].items()
            }
    if season == PROFILE_SEASON:
        return profiles

    # Cross-team moves and box-score name changes are explicit. Identical
    # initials on different teams can belong to different players.
    season_ids = {
        prof.get("history_ids", {}).get(str(season), key): key
        for key, prof in profiles.items()
    }
    out = {}
    for team, player in set(zip(pgs["team"], pgs["player"])):
        key = f"{team}|{player}"
        source = season_ids.get(key)
        if not source:
            continue
        prof = dict(profiles[source])
        if source != key:
            prof["history_id"] = source
        prof.pop("note", None)
        prof.pop("jersey", None)
        prof.pop("transfer_eligibility", None)
        prof.pop("one_and_done_source", None)
        prof["year"] = playing_year(prof.get("year"), season)
        out[key] = prof

    season_path = os.path.join(DATA_ROOT, f"s{season}", "player_profiles.json")
    if os.path.exists(season_path):
        with open(season_path, encoding="utf-8") as f:
            for key, profile in json.load(f).items():
                out.setdefault(key, {}).update(profile)
    return out


def uaap_display_names(season):
    """Choose one short name for each explicitly linked set of season IDs."""
    groups = []
    with open(os.path.join(DATA_ROOT, "uaap_careers.json"), encoding="utf-8") as f:
        for career in json.load(f):
            ids = [(n, career.get("ids", {}).get(str(n), career["id"])) for n in career["played"]]
            groups.append((career["id"], ids))

    with open(os.path.join(DATA_ROOT, f"s{PROFILE_SEASON}", "player_profiles.json"), encoding="utf-8") as f:
        for player_id, profile in json.load(f).items():
            if links := profile.get("history_ids"):
                groups.append((player_id, [(PROFILE_SEASON, player_id),
                                           *((int(n), linked_id) for n, linked_id in links.items())]))

    for roster_season in (85, 84):
        with open(os.path.join(DATA_ROOT, f"s{roster_season}", "roster.json"), encoding="utf-8") as f:
            for team, players in json.load(f)["teams"].items():
                for player in players:
                    if links := player.get("history_ids"):
                        player_id = f"{team}|{player['short_name']}"
                        groups.append((player_id, [(roster_season, player_id),
                                                   *((int(n), linked_id) for n, linked_id in links.items())]))

    # Follow overlapping links before selecting a label. Earlier entries have
    # priority, so a documented career name wins over a roster abbreviation.
    neighbors = {}
    for _, ids in groups:
        for node in ids:
            neighbors.setdefault(node, set()).update(ids)
    seen = set()
    names = {}
    for preferred_id, ids in groups:
        short_name = preferred_id.split("|", 1)[1]
        pending = list(ids)
        while pending:
            node = pending.pop()
            if node in seen:
                continue
            seen.add(node)
            n, player_id = node
            if n == season and player_id.split("|", 1)[1] != short_name:
                names[player_id] = short_name
            pending.extend(neighbors[node] - seen)
    return names


def apply_canonical_uaap_names(season, profiles):
    """Give every UAAP player profile its verified, season-independent name."""
    path = os.path.join(DATA_ROOT, "uaap_player_names.json")
    with open(path, encoding="utf-8") as f:
        names = json.load(f).get(str(season), {})
    for player_id, profile in profiles.items():
        # Historical roster imports may contain players that never appear in
        # the box-score-derived canonical-name map. Keep the roster's sourced
        # full name for those cards rather than dropping the player or
        # fabricating an abbreviation.
        if player_id in names:
            profile["full_name"] = names[player_id]


def apply_canonical_ncaa_names(key, profiles, pgs):
    """Keep sourced full names separate from stable box-score player IDs."""
    path = os.path.join(DATA_ROOT, "ncaa_player_names.json")
    with open(path, encoding="utf-8") as f:
        names = json.load(f).get(key, {})
    from ncaa_history import player_history_ids
    histories = player_history_ids()
    player_ids = {f"{team}|{player}" for team, player in zip(pgs["team"], pgs["player"])}
    for player_id in player_ids:
        entry = names.get(player_id)
        if not entry:
            continue
        profiles.setdefault(player_id, {}).update(
            full_name=entry["full_name"], full_name_source=entry["source"],
            history_ids=histories.get((key, player_id), {}))


# ---------- build ----------

def ncaa_player_disambiguations(key):
    """Separate distinct players with identical source initials and surnames."""
    path = os.path.join(DATA_ROOT, "ncaa_player_disambiguations.json")
    with open(path, encoding="utf-8") as f:
        return json.load(f).get(key, {})


def ncaa_player_aliases(key):
    """Reviewed source-name variants, applied before any player aggregation."""
    path = os.path.join(DATA_ROOT, "ncaa_player_aliases.json")
    if not os.path.exists(path):
        return {}
    with open(path, encoding="utf-8") as f:
        return json.load(f).get(key, {})


def ncaa_candidate_audit(config, pgs):
    rookies = dict(config.get("rookie_candidates", {}))
    freshmen = dict(config.get("freshman_candidates", {}))
    if "rookie_audit_exclusions" not in config:
        return rookies, freshmen

    def name_key(name):
        return re.sub(r"[^a-z0-9]", "", unicodedata.normalize("NFKD", name.casefold()))

    def archived_roster(key):
        path = os.path.join(DATA_ROOT, key, "player_game_stats.csv")
        roster = pd.read_csv(path, usecols=["team", "player", "jersey", "game_id"])
        jersey = roster["jersey"].astype(str).str.replace(r"\.0$", "", regex=True)
        names = (roster["team"] + "|" + roster["player"] + "|" + jersey).map(ncaa_player_disambiguations(key)).astype("string")
        roster["player"] = names.fillna(roster["player"])
        aliases = (roster["team"] + "|" + roster["player"]).map(ncaa_player_aliases(key)).astype("string")
        roster["player"] = aliases.fillna(roster["player"])
        return roster[["team", "player", "game_id"]].drop_duplicates(["team", "player"])

    prior_seniors = {name_key(name) for key in ("ncaa100m", "ncaa101m")
                     for name in archived_roster(key)["player"]}
    junior_roster = archived_roster("ncaa101j")
    prior_juniors = junior_roster["player"].map(name_key).value_counts().to_dict()
    exclusions = config["rookie_audit_exclusions"]
    for team, player in pgs.loc[~pgs["dnp"], ["team", "player"]].drop_duplicates().itertuples(index=False):
        player_id = f"{team}|{player}"
        name = name_key(player)
        if player_id in exclusions or name in prior_seniors:
            rookies.pop(player_id, None)
            freshmen.pop(player_id, None)
            continue
        if prior_juniors.get(name) == 1:
            junior = junior_roster[junior_roster["player"].map(name_key).eq(name)].iloc[0]
            entry = {**freshmen.get(player_id, {}), "evidence": "ncaa_juniors", "confirmed": True,
                     "basis": "ncaa_juniors", "previous_school": f"{junior['team']} NCAA Season 101 juniors",
                     "previous_id": f"{junior['team']}|{junior['player']}",
                     "reason": "Present in Season 101 NCAA juniors and Season 102 seniors, with no earlier NCAA seniors record.",
                     "source": f"https://ncaa.livestats.ph/tournaments/ncaa-season-101-juniors?game_id={junior['game_id']}"}
            freshmen[player_id] = entry
            rookies[player_id] = {**rookies.get(player_id, {}), **entry}
        rookies.setdefault(player_id, freshmen.get(player_id, {"evidence": "roster"}))

    # Reviewed high-school recruits need not appear in NCAA juniors. College
    # transfers from other leagues (including overseas) are rookies only.
    review_path = os.path.join(DATA, "award_eligibility.json")
    reviewed = {}
    if os.path.exists(review_path):
        with open(review_path, encoding="utf-8") as f:
            reviewed = json.load(f)
    active_ids = set(pgs.loc[~pgs["dnp"], "team"] + "|" + pgs.loc[~pgs["dnp"], "player"])
    for player_id, decision in reviewed.items():
        if decision.get("freshman") and not decision.get("rookie"):
            raise ValueError(f"A freshman must also be an NCAA rookie: {player_id}")
        if player_id not in active_ids:
            raise ValueError(f"Reviewed eligibility has no senior appearance: {player_id}")
        if not decision.get("rookie"):
            rookies.pop(player_id, None)
            freshmen.pop(player_id, None)
            continue
        entry = {**decision, "confirmed": True, "evidence": "documented"}
        rookies[player_id] = entry
        if decision.get("freshman"):
            freshmen[player_id] = entry
        else:
            freshmen.pop(player_id, None)

    for player_id, entry in freshmen.items():
        entry.setdefault("confirmed", not bool(entry.get("evidence")))
        rookies[player_id] = {**rookies.get(player_id, {}), **entry}
    return rookies, freshmen


def build_published_standings(info, config):
    """Publish source standings without inventing per-game results or averages."""
    rows = config['published_standings']
    champion, runner_up = config.get('champion'), config.get('runner_up')
    wins = config.get('series_wins') or {}
    games = [dict(game) for game in config.get('published_playoff_games', [])]
    playoffs = None
    if games:
        labels, playoffs = configured_playoffs(games, config['playoffs'])
        for game in games:
            label = labels[game['game_id']]
            game.update(round=label, stage='extra' if label == 'Seeding playoffs' else 'playoffs')
        if config.get('championship_note'):
            playoffs['played_champion'] = playoffs['champion']
            playoffs.update(champion=champion, runner_up=runner_up)
    elif champion and runner_up and wins:
        series = dict(id='f', teams=[champion, runner_up], wins=wins, winner=champion,
                      loser=runner_up, games=[], rule='bo3', seeds=None, **{'from': {}})
        playoffs = dict(format='rounds', champion=champion, runner_up=runner_up, finals=series,
                        rounds=[dict(name='Finals', note='Published series result; individual game records unavailable', series=[series])])
    regular_games=[dict(game) for game in config.get('published_regular_games',[])]
    games.extend(regular_games)
    expected_regular_games=sum(row['gp'] or 0 for row in rows)//2
    # Historical seasons before the box-score archive still need browsable
    # player cards.  These rows are roster metadata only: no statistical
    # values are fabricated and they are kept out of statistical rankings.
    published_players = config.get("published_players", [])
    published_profiles = {}
    published_rows = []
    published_stats = {row.get("id"): row for row in config.get("published_player_stats", [])}
    for listed in published_players:
        team = listed["team"]
        short = listed.get("short_name") or listed.get("player") or listed["name"]
        player_id = listed.get("id") or f"{team}|{short}"
        listed_year = listed.get("year")
        if isinstance(listed_year, str) and listed_year.isdigit():
            listed_year = ordinal_year(int(listed_year))
        elif isinstance(listed_year, int):
            listed_year = ordinal_year(listed_year)
        published_profiles[player_id] = {
            "full_name": listed.get("name") or listed.get("full_name") or short,
            "position": listed.get("position"),
            "year": listed_year,
            "roster_status": listed.get("status", "Listed on the published roster"),
            "roster_source": listed.get("source"),
            "history_ids": listed.get("history_ids", {}),
            "season_notes": listed.get("season_notes", {}),
            "timeline_excluded_seasons": listed.get("timeline_excluded_seasons", []),
        }
        # A zero-game row is deliberately non-qualified and has null stats.
        # It lets the historical card/ROY review render without changing any
        # original statistical records or ranking values.
        published_row = {
            "id": player_id, "player": short, "team": team, "jersey": listed.get("jersey"),
            "gp": 0, "gs": 0, "team_gp": 0, "qualified": False,
            "available_qualified": False, "available_team_gp": 0,
            "sp": None, "ranks": {}, "available_ranks": {}, "roster_only": True,
        }
        if player_id in published_stats:
            published_row.update(published_stats[player_id])
            published_row["player"] = short
            published_row["team"] = team
            published_row["roster_only"] = False
            published_row["published_stats"] = True
        published_rows.append(published_row)
    eligibility = config.get("award_eligibility")
    eligibility_rules = config.get("award_eligibility_rules")
    if not eligibility:
        review_path = os.path.join(DATA_ROOT, info["folder"], "award_eligibility.json")
        if os.path.exists(review_path):
            with open(review_path, encoding="utf-8") as f:
                eligibility = json.load(f)
    data = dict(
        meta=dict(season=info['season'], key=info['key'], league=info['league'], division=info['division'],
                  title=f"UAAP {season_label(info)} Men's Basketball", academic_year=academic_year(info), complete=True, limited=True,
                  standings_snapshot=True, reference_url=uaap_wikipedia_reference(info), champion=champion, playoff_label=config.get('playoff_label','Final Four'),
                  championship_note=config.get('championship_note'),
                  postseason_note=config.get('postseason_note'),
                  regular_score_coverage=dict(available=len(regular_games),total=expected_regular_games),
                  elim_games=max(row['gp'] or 0 for row in rows), groups=None, fsa_era=True,
                  rating=dict(key='sp',label='SP',name='Statistical Points',decimals=3,estimated=True),
                  stages=[dict(id='season',label='Regular Season')], games_played=None,
                  updated=datetime.now().strftime('%b %d, %Y %I:%M %p'),
                  player_cats={k:v[0] for k,v in PLAYER_CATS.items()},
                  team_cats={k:dict(label=v[0],higher_better=v[1]) for k,v in TEAM_CATS.items()},
                  rules={}, source='Published historical UAAP standings', sources=config['sources'],note=config['note']),
        teams=info['teams'], official={'head_to_head':config.get('published_head_to_head',{})}, player_profiles=published_profiles, games=games, playoffs=playoffs,
        **({"published_roster": config["published_roster"]} if config.get("published_roster") else {}),
        stages=dict(season=dict(standings=rows,players=published_rows,teams=[],closest_games=[])),
        awards=config['awards'], rookie_candidates={},freshman_candidates={},player_of_the_week=[],
        player_of_the_week_source=None,box_scores={},logs={},
        **({"award_eligibility": eligibility} if eligibility else {}),
        **({"award_eligibility_rules": eligibility_rules} if eligibility_rules else {}))
    if eligibility:
        data["rookie_candidates"] = {row["player_id"]: row for row in eligibility if row.get("award_type") == "roy"}
    data['stages']['season']['closest_games']=closest_games(games,'season')
    if regular_games:
        team_games=[]
        for index,game in enumerate(regular_games):
            for side,other in [('a','b'),('b','a')]:
                team_games.append(dict(game_id=game['game_id'],team=game['team_'+side],opponent=game['team_'+other],
                                       pts=game['score_'+side],opp_pts=game['score_'+other],team_game_no=index))
        frame=pd.DataFrame(team_games)
        counts=frame.groupby('team').size().to_dict()
        complete_teams={row['team'] for row in rows if counts.get(row['team'])==row['gp']}
        complete_frame=frame[frame['team'].isin(complete_teams)]
        scoring=score_team_stats(complete_frame) if len(complete_frame) else []
        data['stages']['season']['teams']=scoring
        for row in rows:
            stats=next((stats for stats in scoring if stats['team']==row['team']),None)
            if stats:
                row.update(pf=stats['pts'],pa=stats['opp_pts'],diff=stats['diff'])
    playoff_games = [game for game in games if game['stage']=='playoffs']
    if playoff_games:
        team_games = []
        for index, game in enumerate(playoff_games):
            for side, other in [('a','b'),('b','a')]:
                team_games.append(dict(game_id=game['game_id'],team=game['team_'+side],opponent=game['team_'+other],
                                       pts=game['score_'+side],opp_pts=game['score_'+other],team_game_no=index))
        frame = pd.DataFrame(team_games)
        data['meta']['stages'].append(dict(id='playoffs',label=config.get('playoff_label','Final Four')))
        data['stages']['playoffs'] = dict(standings=standings(frame),teams=score_team_stats(frame),players=[],closest_games=[])
    os.makedirs(SITE_DATA,exist_ok=True)
    with open(os.path.join(SITE_DATA,info['folder']+'.json'),'w',encoding='utf-8') as f:
        json.dump(data,f,ensure_ascii=False,separators=(',',':'))
    print(f"Season {info['season']}: wrote {len(rows)} published standings rows and official awards")


SOURCE_SHEETS = os.path.join(DATA_ROOT, "source_sheets.json")
SOURCE_ASSETS = "assets/sources/"  # where the sheet images are served, relative to site/


def source_sheets():
    """Official stat-sheet images posted on X, matched to game ids (data/source_sheets.json)."""
    with open(SOURCE_SHEETS, encoding="utf-8") as f:
        sheets = json.load(f)["sheets"]
    return [{**sheet, "images": [{**image, "file": SOURCE_ASSETS + image["file"]} for image in sheet["images"]]}
            for sheet in sheets]


def attach_source_sheets(season, results):
    """Add each game's sheet images; fail if an entry's matchup does not match the game."""
    games = {g["game_id"]: g for g in results}
    for sheet in source_sheets():
        if str(sheet["season"]) != str(season):
            continue
        game = games.get(sheet["game_id"])
        a, score_a, score_b, b = re.fullmatch(r"(\w+) (\d+)-(\d+) (\w+)", sheet["matchup"]).groups()
        if not game or {(game["team_a"], game["score_a"]), (game["team_b"], game["score_b"])} != {(a, int(score_a)), (b, int(score_b))}:
            raise ValueError(f"Season {season}: source sheet {sheet['matchup']} does not match game {sheet['game_id']}")
        game["source_sheets"] = [{"kind": image["kind"], "file": image["file"], "post_url": image["post_url"]}
                                 for image in sheet["images"]]


def build_season(key):
    global DATA, RATING, SP_ASSIST_STEAL_WEIGHT
    info = tournament(key)
    season = info["season"]
    ncaa = info["league"] == "NCAA"
    uaap_juniors = info["league"] == "UAAP" and info["division"] == "Juniors'"
    uaap_seniors = not ncaa and not uaap_juniors
    DATA = os.path.join(DATA_ROOT, info["folder"])
    RATING = info["rating"]
    SP_ASSIST_STEAL_WEIGHT = 1 if not ncaa and season <= 84 else 2
    config = {}
    config_path = os.path.join(DATA, "season.json")
    if os.path.exists(config_path):
        with open(config_path, encoding="utf-8-sig") as f:
            config = json.load(f)
    if config.get('published_standings'):
        roster_path = os.path.join(DATA, "roster.json")
        if os.path.exists(roster_path):
            with open(roster_path, encoding="utf-8-sig") as f:
                config["published_roster"] = json.load(f)
        build_published_standings(info, config)
        return
    if ncaa:
        config["player_aliases"] = {**ncaa_player_aliases(key), **config.get("player_aliases", {})}
    roster_path = os.path.join(DATA, "roster.json")
    published_roster = None
    if os.path.exists(roster_path):
        with open(roster_path, encoding="utf-8-sig") as f:
            published_roster = json.load(f)
    rounds = tuple(config.get("rounds", [7, 7]))
    archive_source = config.get("box_score_source")
    games, tg, pgs, fsa, limited, order = load(
        rounds, config.get("player_aliases"), score_archive=config.get("limited", False),
        listed_fsas=config.get("fsa", []) if archive_source else (),
    )
    for foul in config.get("documented_penalty_fouls", []):
        team, player = foul["id"].split("|", 1)
        match = (pgs["game_id"].eq(foul["game_id"]) & pgs["team"].eq(team)
                 & pgs["player"].eq(player) & ~pgs["dnp"])
        if match.sum() != 1:
            raise ValueError(f"Season {season}: expected one played box-score row for {foul}")
        # Reports can confirm a foul already counted in the play-by-play.
        pgs.loc[match, "penalty_fouls"] = pgs.loc[match, "penalty_fouls"].clip(lower=foul["count"])
    if ncaa:
        foul_path = os.path.join(DATA_ROOT, "ncaa_penalty_fouls.json")
        with open(foul_path, encoding="utf-8") as f:
            foul_data = json.load(f).get(key, {})
        for foul in foul_data.get("penalties", []):
            team, player = foul["id"].split("|", 1)
            match = pgs["game_id"].eq(foul["game_id"]) & pgs["team"].eq(team) & pgs["player"].eq(player) & ~pgs["dnp"]
            if match.sum() != 1:
                raise ValueError(f"{key}: expected one played row for cached penalty foul {foul}")
            pgs.loc[match, "penalty_fouls"] = pgs.loc[match, "penalty_fouls"].clip(lower=foul["count"])
    box_score_archive = bool(archive_source and not pgs.empty)
    missing_box_scores = sorted(set(games["game_id"]) - set(pgs["game_id"])) if not pgs.empty else []
    if box_score_archive:
        team_games = set(tg[["game_id", "team"]].itertuples(index=False, name=None))
        scored_team_games = set(pgs[["game_id", "team"]].itertuples(index=False, name=None))
        missing_box_scores = sorted({game_id for game_id, _ in team_games - scored_team_games})
        limited = limited or bool(missing_box_scores)
    rating_note = config.get("rating_note") if RATING == "sp" else None
    elim_label = config.get("elim_label", "Regular Season")
    STAGES, PLAYOFF_STAGE = stage_defs(rounds, elim_label, config.get("playoff_label", "Final Four"))
    complete = bool(config.get("complete"))
    use_published_profiles = limited or box_score_archive
    roster_profiles = published_roster_profiles(published_roster, use_published_profiles) if published_roster else {}
    profiles = roster_profiles if use_published_profiles else {}
    if not use_published_profiles and uaap_seniors:
        profiles = season_profiles(season, pgs)
    player_aliases = {
        player_id: f"{player_id.split('|', 1)[0]}|{name}"
        for player_id, name in config.get("player_aliases", {}).items()
    }
    if ncaa and any(name == "RC Calimag" for name in ncaa_player_disambiguations(key).values()):
        player_aliases["SBU|R. Calimag"] = "SBU|RC Calimag"
    display_names = uaap_display_names(season) if uaap_seniors else {}
    display_names = {player_aliases.get(player_id, player_id): name
                     for player_id, name in display_names.items()}
    display_names.update(config.get("player_display_names", {}))
    for alias_id in player_aliases:
        profiles.pop(alias_id, None)
    for player_id, profile in config.get("profile_overrides", {}).items():
        profiles.setdefault(player_id, {}).update(profile)
    if uaap_seniors:  # sourced year levels and one-and-done labels for sheet-profile seasons
        with open(os.path.join(DATA_ROOT, "uaap_documented_years.json"), encoding="utf-8") as f:
            documented_years = json.load(f).get(str(season), {})
        for player_id, entry in documented_years.items():
            if player_id not in profiles:
                if "pinoybasketballmiscellany" in entry.get("year_source", ""):
                    continue  # roster-post years are matched by name, a few ids come from aliases built later
                raise ValueError(f"Season {season}: documented year has no matching player: {player_id}")
            profiles[player_id].update(entry)
    if use_published_profiles and uaap_seniors:
        # Season 84 uses the published roster as its profile source. Carry the
        # same identity links used by box-score seasons onto those cards, too.
        with open(os.path.join(DATA_ROOT, "uaap_careers.json"), encoding="utf-8") as f:
            for career in json.load(f):
                if season not in career["played"]:
                    continue
                ids = {str(n): career.get("ids", {}).get(str(n), career["id"])
                       for n in career["played"]}
                player_id = ids[str(season)]
                if player_id not in profiles:
                    continue
                profile = profiles[player_id]
                if career.get("full_name"):
                    profile["full_name"] = career["full_name"]
                profile["history_ids"] = {**profile.get("history_ids", {}), **ids}
    # Apply reviewed cross-season movement metadata to both box-score and
    # published-profile seasons so transfer/absence notes are not lost on
    # historically imported cards.
    if uaap_seniors and not (use_published_profiles and season < 76):
        apply_career_timelines(season, profiles, pgs)
    if not use_published_profiles:
        for player_id, listed in roster_profiles.items():
            profile = profiles.setdefault(player_id, {})
            profile.setdefault("full_name", listed["full_name"])
            profile["lineup_status"] = listed["lineup_status"]
            if listed["history_ids"]:
                profile["history_ids"] = {**profile.get("history_ids", {}), **listed["history_ids"]}
    for player_id, height in config.get("roster_heights", {}).items():
        if player_id not in profiles:
            raise ValueError(f"Roster height has no matching player: {player_id}")
        profiles[player_id].update(height=height, height_source=config["roster_height_source"])
    if uaap_seniors:
        with open(os.path.join(DATA_ROOT, "uaap_positions.json"), encoding="utf-8") as f:
            positions = json.load(f)["seasons"].get(str(season), {})
        for player_id, position in positions.items():
            profiles.setdefault(player_id, {})["position"] = position
        apply_canonical_uaap_names(season, profiles)
    elif ncaa:
        apply_canonical_ncaa_names(key, profiles, pgs)
    else:
        from uaap_juniors import junior_profiles
        profiles = junior_profiles(key, pgs, config)
    leaders_path = os.path.join(DATA, "game_leaders.json")
    game_leaders = {}
    if os.path.exists(leaders_path):
        with open(leaders_path, encoding="utf-8") as f:
            game_leaders = json.load(f)

    # quarter scores, team totals and game analysis for the game pages
    details_path = os.path.join(DATA, "box_score_details.json")
    box_score_details = {}
    if os.path.exists(details_path):
        with open(details_path, encoding="utf-8") as f:
            box_score_details = json.load(f)

    quarter_points_path = os.path.join(DATA, "quarter_points.json")
    quarter_points = {}
    if os.path.exists(quarter_points_path):
        with open(quarter_points_path, encoding="utf-8") as f:
            quarter_points = json.load(f)

    results = []
    stage_of = tg.set_index(["game_id", "team"])["stage"].to_dict()
    for _, g in games.sort_values(order).iterrows():
        row = {
            "game_id": int(g["game_id"]),
            "date": g["when"].strftime("%b %d, %Y") if pd.notna(g["when"]) else "",
            "venue": g["venue"] if isinstance(g["venue"], str) else "",
            "stage": stage_of.get((g["game_id"], g["team_a"])),
            "team_a": g["team_a"], "score_a": int(g["score_a"]),
            "team_b": g["team_b"], "score_b": int(g["score_b"]),
        }
        periods = box_score_details.get(str(row["game_id"]), {}).get("quarters", {}).get(g["team_a"], [])
        if ("ot" in games.columns and g["ot"]) or len(periods) > 4:
            row["ot"] = True
        if str(row["game_id"]) in game_leaders:
            row["leaders"] = game_leaders[str(row["game_id"])]
        box_score_note = config.get("box_score_notes", {}).get(str(row["game_id"]))
        if box_score_note:
            row["box_score_note"] = box_score_note
        results.append(row)

    if config.get("playoffs"):
        labels, bracket = configured_playoffs(results, config["playoffs"])
        complete = complete or bool(bracket["champion"])
        if not ncaa:
            bracket = classic_final_four(bracket, results) or bracket
    else:
        labels, bracket = playoff_rounds(results, standings(stage_filter(tg, "season"), ncaa), complete)
    extra_ids = {game_id for game_id, label in labels.items()
                 if not ncaa and label in ("Seeding playoff", "Seeding playoffs")}
    for frame in (tg, pgs):
        frame.loc[frame["game_id"].isin(extra_ids), "stage"] = "extra"
    for g in results:
        if g["game_id"] in extra_ids:
            g.update(stage="extra", round="Extra Games")
        elif g["game_id"] in labels:
            g["round"] = labels[g["game_id"]]
        elif len(rounds) == 1 and g["stage"] != "playoffs":
            g["round"] = elim_label

    # Force full stats for Seasons 76-82 even with partial box scores (to enable standings race + awards)
    if uaap_seniors and 76 <= season <= 82:
        limited = False

    stage_list = STAGES + ([PLAYOFF_STAGE] if (tg["stage"] == "playoffs").any() else [])
    stages = {}
    for st in stage_list:
        sid = st["id"]
        tgs, ps = stage_filter(tg, sid), stage_filter(pgs, sid)
        if tgs.empty:
            stages[sid] = {"standings": [], "teams": [], "players": []}
            continue
        if limited:
            players = player_stats(ps, tgs, fsa) if box_score_archive else []
            stage_incomplete = tgs["game_id"].isin(missing_box_scores).any()
            for player in players:
                if stage_incomplete:
                    player["ranks"] = {}
            stages[sid] = {"standings": standings(tgs, ncaa), "teams": team_stats(ps, tgs) if box_score_archive and not ps.empty else score_team_stats(tgs), "players": players,
                           "closest_games": closest_games(results, sid)}
            if box_score_archive:
                covered = tgs.merge(ps[["game_id", "team"]].drop_duplicates(), on=["game_id", "team"])
                available = {row["id"]: row for row in player_stats(ps, covered, fsa)} if not ps.empty else {}
                for player in players:
                    source = available[player["id"]]
                    player["available_ranks"] = source["ranks"]
                    player["available_qualified"] = source["qualified"]
                    player["available_team_gp"] = source["team_gp"]
                stages[sid].update(
                    stats_coverage={"available": int(covered["game_id"].nunique()),
                                    "total": int(tgs["game_id"].nunique()), "complete": not stage_incomplete},
                    player_records=player_records(ps, covered) if not ps.empty else [],
                    high_game_records=high_game_records(ps) if not ps.empty else [],
                    top_game_scores=top_game_scores(ps) if not ps.empty else [],
                )
            if config.get("elimination_order_unknown") and sid != "playoffs":
                for row in stages[sid]["standings"]:
                    row["streak"] = None
            continue
        players = player_stats(ps, tgs, fsa)
        stage_incomplete = bool(missing_box_scores) and tgs["game_id"].isin(missing_box_scores).any()
        stages[sid] = {
            "standings": standings(tgs, ncaa),
            "teams": team_stats(ps, tgs),
            "players": players,
            "player_records": player_records(ps, tgs),
            "high_game_records": high_game_records(ps),
            "top_game_scores": top_game_scores(ps),
            "closest_games": closest_games(results, sid),
        }
        if stage_incomplete:
            # Partial box-score coverage in an otherwise full season (Seasons 76-78):
            # show averages, ranks and records from the uploaded games only, and
            # qualify on 50% of each team's uploaded games (the limited-mode rule).
            for player in players:
                player["ranks"] = {}
            covered = (tgs.merge(ps[["game_id", "team"]].drop_duplicates(), on=["game_id", "team"])
                       if not ps.empty else tgs.iloc[0:0])
            available = ({row["id"]: row for row in player_stats(ps, covered, fsa)}
                         if not ps.empty else {})
            covered_gp = covered.groupby("team").size().to_dict()
            for player in players:
                source = available.get(player["id"])
                if source:
                    player["available_ranks"] = source["ranks"]
                    player["available_qualified"] = source["qualified"]
                    player["available_team_gp"] = source["team_gp"]
                else:
                    player["available_ranks"] = {}
                    player["available_qualified"] = False
                    player["available_team_gp"] = covered_gp.get(player["team"], 0)
            stages[sid].update(
                stats_coverage={"available": int(covered["game_id"].nunique()),
                                "total": int(tgs["game_id"].nunique()), "complete": False},
                player_records=player_records(ps, covered) if not ps.empty else [],
                high_game_records=high_game_records(ps) if not ps.empty else [],
                top_game_scores=top_game_scores(ps) if not ps.empty else [],
            )

    standings_source = None
    # Add roster-only historical cards when a season's archived box scores do
    # not contain every published roster player (notably Seasons 76 and the
    # published-standings seasons 72–75).  These rows never enter rankings.
    for listed in config.get("published_players", []):
        team = listed["team"]
        short = listed.get("short_name") or listed.get("player") or listed["name"]
        player_id = listed.get("id") or f"{team}|{short}"
        existing_row = next((row for row in stages.get("season", {}).get("players", [])
                             if row.get("id") == player_id), None)
        if existing_row is not None:
            # Published season tables fill gaps in sparse historical box-score
            # archives. Preserve the original row before using the published
            # values for the visible season card.
            stat_row = next((row for row in config.get("published_player_stats", [])
                             if row.get("id") == player_id), None)
            if stat_row:
                existing_row["box_score_stats"] = {
                    key: value for key, value in existing_row.items()
                    if key in {"gp", "gs", "min", "pts", "reb", "ast", "stl", "blk", "tov",
                               "fgm", "fga", "fg_pct", "fg3m", "fg3a", "fg3_pct", "ftm", "fta", "ft_pct"}
                }
                existing_row.update(stat_row)
                existing_row["player"] = short
                existing_row["team"] = team
                existing_row["published_stats"] = True
                existing_row["roster_only"] = False
            continue
        listed_year = listed.get("year")
        if isinstance(listed_year, str) and listed_year.isdigit():
            listed_year = ordinal_year(int(listed_year))
        elif isinstance(listed_year, int):
            listed_year = ordinal_year(listed_year)
        profiles.setdefault(player_id, {}).update({
            "full_name": listed.get("name") or listed.get("full_name") or short,
            "position": listed.get("position"), "year": listed_year,
            "roster_status": listed.get("status", "Listed on the published roster"),
            "roster_source": listed.get("source"),
            "history_ids": listed.get("history_ids", {}),
        })
        published_row = {
            "id": player_id, "player": short, "team": team,
            "jersey": listed.get("jersey"), "gp": 0, "gs": 0, "team_gp": 0,
            "qualified": False, "available_qualified": False,
            "available_team_gp": 0, "sp": None, "ranks": {},
            "available_ranks": {}, "roster_only": True,
        }
        stat_row = next((row for row in config.get("published_player_stats", []) if row.get("id") == player_id), None)
        if stat_row:
            published_row.update(stat_row)
            published_row["player"] = short
            published_row["team"] = team
            published_row["roster_only"] = False
            published_row["published_stats"] = True
        stages.setdefault("season", {}).setdefault("players", []).append(published_row)
    if uaap_seniors:
        stages['season']['standings'] = published_seed_order(stages['season']['standings'], config)
        snapshot = config.get('official_elimination_order', [])
        records = lambda values: {row['team']: (row['rank'], row['w'], row['l']) for row in values}
        if snapshot and records(snapshot) == records(stages['season']['standings']):
            standings_source = config.get('official_elimination_order_source')

    # group standings (NCAA Seasons 101+): each team's full record, ranked within its group
    groups = config.get("groups")
    if groups:
        for sid in ("season",):
            tgs = stage_filter(tg, sid)
            stages[sid]["groups"] = {}
            for name, teams in groups.items():
                rows = standings(tgs[tgs["team"].isin(teams)], h2h_diff=True) if not tgs.empty else []
                # season.json lists each group in official seed order: it settles ties
                rows.sort(key=lambda r: (-r["pct"], teams.index(r["team"])))
                for pos, r in enumerate(rows, start=1):
                    r["rank"] = pos
                stages[sid]["groups"][name] = rows

    def find_player(name, team=None):
        rows = stages["season"]["players"] + stages.get("playoffs", {}).get("players", [])
        for p in rows:
            if p["player"] == name and (team is None or p["team"] == team):
                return p
        print(f"  ! {key}: award winner {name} ({team}) not found in the box scores")
        return None

    # official full name -> box-score name ("Allen Liwag" -> "A. Liwag")
    def box_name(full_name, team):
        words = full_name.replace(".", " ").replace("-", " ").split()
        roster = sorted({p for t, p in zip(pgs["team"], pgs["player"]) if t == team})
        def surname(p):
            return p.lower().split(".", 1)[-1].strip().replace("-", " ")
        same_last = [p for p in roster if surname(p).endswith(words[-1].lower())]
        with_initial = [p for p in same_last if p[:1].lower() == words[0][:1].lower()]
        for options in (with_initial, same_last):
            if len(options) == 1:
                return options[0]
        return None

    def resolve(info):
        """An official award entry -> site player (id, box name, team, full name)."""
        explicit_id = info.get("id")
        name = (explicit_id.split("|", 1)[1] if explicit_id else info.get("player")
                or (info.get("full_name") and box_name(info["full_name"], info["team"])))
        p = find_player(name, info.get("team")) if name else None
        if not p:
            if not name:
                print(f"  ! {key}: award winner {info.get('full_name')} ({info.get('team')}) not found in the box scores")
            return {"id": None, "team": info.get("team"), "full_name": info.get("full_name") or info.get("player"),
                    "player": info.get("player") or info.get("full_name")}
        out = {"id": p["id"], "player": p["player"], "team": p["team"]}
        canonical_name = profiles.get(p["id"], {}).get("full_name")
        if info.get("full_name") or canonical_name:
            # Canonical profile names take priority over season-specific award labels.
            profiles.setdefault(p["id"], {}).setdefault("full_name", info.get("full_name"))
            out["full_name"] = canonical_name or info["full_name"]
        if "fsa" in info:
            out["fsa"] = info["fsa"]
        return out

    official = {k: config[k] for k in ("fsa", "fsa_note", "sp_leaders", "sp_leaders_note", "sp_leaders_source",
                                       "stat_leaders", "stat_leaders_note", "stat_leaders_source", "rating_note",
                                       "archived_player_stats") if k in config}
    for list_name in ("fsa", "sp_leaders", "stat_leaders"):
        for entry in official.get(list_name, []):
            canonical_name = profiles.get(entry.get("id"), {}).get("full_name")
            if canonical_name:
                entry["full_name"] = canonical_name
            if limited:
                if entry.get("id") and entry["id"] not in profiles:
                    raise ValueError(f"Season {season}: official listing has no profile for {entry['id']}")
                continue
            if entry.get("id") or not entry.get("full_name"):
                continue
            name = box_name(entry["full_name"], entry["team"])
            if name:
                entry["id"] = f"{entry['team']}|{name}"
                canonical_name = profiles.get(entry["id"], {}).get("full_name")
                if canonical_name:
                    entry["full_name"] = canonical_name

    published_sp = {}
    if config.get("use_published_regular_season_sp") or ncaa:
        players = stages["season"]["players"]
        players_by_id = {player["id"]: player for player in players}
        for entry in official.get("sp_leaders", []):
            player = players_by_id[entry["id"]]
            if ncaa:
                player["calculated_sp"] = player["sp"]
            published_sp[entry["id"]] = player["sp"] = entry["value"]
            player["published_sp"] = True
            # Reported averages are rounded, but at this precision only one whole-point total fits.
            if not ncaa:
                player["totals"]["sp"] = round(entry["value"] * player["gp"])
        ranks = rank_values([p["sp"] for p in players], True, [p["qualified"] for p in players])
        for player, rank in zip(players, ranks):
            player["ranks"]["sp"] = rank

    awards = {}
    if limited:  # keep the official winners when box-score coverage is incomplete
        awards = dict(config.get("awards") or {})
    for akey, entry in ({} if limited else (config.get("awards") or {})).items():
        if isinstance(entry, list):  # Mythical Five, All-Defensive Team
            awards[akey] = [resolve(x) for x in entry]
            continue
        awards[akey] = resolve(entry)

    # Limited archive seasons keep their published award objects instead of
    # resolving them through box scores. Normalize any linked players anyway.
    def canonicalize_linked_name(entry):
        if not isinstance(entry, dict):
            return entry
        player_id = entry.get("id")
        canonical_name = profiles.get(player_id, {}).get("full_name") if player_id else None
        return {**entry, **({"full_name": canonical_name} if canonical_name else {})}

    awards = {
        award: ([canonicalize_linked_name(item) for item in entry]
                if isinstance(entry, list) else canonicalize_linked_name(entry))
        for award, entry in awards.items()
    }

    finals_mvp = awards.get("finals_mvp")
    finals_games = ((bracket or {}).get("finals") or {}).get("games", [])
    if finals_mvp and finals_games:
        award_id = finals_mvp.get("id")
        if award_id and not pgs.empty and not set(finals_games).intersection(missing_box_scores):
            team, player = award_id.split("|", 1)
            averages = series_averages(pgs, team, player, finals_games)
            if averages:
                finals_mvp = {**finals_mvp, "averages": averages}
        elif (published := config["awards"]["finals_mvp"].get("published_averages")):
            finals_mvp = {**finals_mvp, "averages": published}
        awards["finals_mvp"] = finals_mvp

    # Collegiate Press Corps Player of the Week (official picks, from season.json)

    weekly = []
    win_of = tg.set_index(["game_id", "team"])["win"].to_dict()
    for pick in config.get("player_of_the_week") or []:
        if limited or not pick.get("full_name"):
            weekly.append({"week": pick["week"], "dates": pick.get("dates"), "team": pick.get("team"),
                           "full_name": pick.get("full_name"), "fsa": pick.get("fsa", False), "id": None})
            continue
        # "id" settles a surname two teammates share (Ricci and Rasleigh Rivero, Juan and Javi Gomez de Liano)
        name = pick["id"].split("|", 1)[1] if pick.get("id") else box_name(pick["full_name"], pick["team"])
        if not name:
            print(f"  ! {key}: Player of the Week {pick['full_name']} ({pick['team']}) not found in the box scores")
        player_id = f"{pick['team']}|{name}" if name else None
        entry = {"week": pick["week"], "dates": pick.get("dates"), "team": pick["team"],
                 "full_name": profiles.get(player_id, {}).get("full_name", pick["full_name"]),
                 "id": player_id}
        if name:
            profiles.setdefault(entry["id"], {}).setdefault("full_name", pick["full_name"])
        if name and pick.get("start"):
            d = pgs[(pgs["team"] == pick["team"]) & (pgs["player"] == name) & ~pgs["dnp"]
                    & (pgs["stage"] != "extra")
                    & (pgs["when"] >= pick["start"]) & (pgs["when"] <= pick["end"])]
            if len(d):
                wins = sum(win_of[(g, pick["team"])] for g in d["game_id"])
                s = d[COUNT_COLS].sum()
                st, to, pen, bonus = rating_parts(s, wins, int(d["penalty_fouls"].sum()))
                sp_total = st - to - pen + bonus
                entry["stats"] = {"gp": len(d), "wins": int(wins),
                                  "sp": rating_average(sp_total, len(d)),
                                  **{c: r1(s[c] / len(d)) for c in ["pts", "reb", "ast", "stl", "blk"]}}
            else:
                print(f"  ! {key}: {pick['full_name']} has no games {pick['start']} to {pick['end']}")
        weekly.append(entry)

    rookie_candidates, freshman_candidates = ncaa_candidate_audit(config, pgs)
    rookie_eligibility = config.get("rookie_eligibility")
    if uaap_seniors and season in (88, 89):
        from uaap_juniors import senior_rookies
        rookie_candidates, rookie_eligibility = senior_rookies(season, profiles, pgs, config)
    out = {
        "meta": {
            "season": season,
            "reference_url": uaap_wikipedia_reference(info),
            **({"standings_source": standings_source} if standings_source else {}),
            "key": info["key"],
            "league": info["league"],
            "division": info["division"],
            "title": f"{info['league']} {season_label(info)} {info['division']} Basketball",
            **({"academic_year": academic_year(info)} if academic_year(info) else {}),
            "playoff_label": PLAYOFF_STAGE["label"],
            "elim_games": sum(rounds),
            "groups": groups,
            "fsa_era": not ncaa,
            "rating": {"key": RATING, "label": "SP", "name": "Statistical Points", "decimals": SP_DECIMALS,
                       **({"check": rating_note} if rating_note else {}),
                       **({"published_regular_season": True} if published_sp else {})} if RATING == "sp" else {
                "key": RATING, "label": "PAV", "name": "Player Average Value", "decimals": 2,
                **({"published_regular_season": True} if published_sp else {}),
                "estimated": False, "stats_label": "Stats", "stats_title": "PTS + 2×REB + 2×AST + 2×STL + 2×BLK, per game",
                "steps": ["<code>PTS + 2×REB + 2×AST + 2×STL + 2×BLK</code>",
                          "Subtract <strong>2 × turnovers</strong>",
                          "Subtract <strong>5 points</strong> for each recorded player technical or flagrant foul",
                          f"Add <strong>{PAV_WIN_BONUS} bonus points</strong> for each team win he played in",
                          "Divide by <strong>games played</strong> (cut to two decimals, like the official PAV)"],
                "check": ("Calculated from box-score totals, wins and recorded player technical/flagrant fouls. "
                          "This formula reproduces all five published Season 102 Mythical Five PAVs. "
                          "Published values take precedence where available. Missing foul records can affect calculated PAVs.")},
            "updated": datetime.now().strftime("%b %d, %Y %I:%M %p"),
            "games_played": len(games),
            **({"pav_foul_coverage": {"missing_games": foul_data.get("missing_cache", []),
                                      "missing_play_by_play": foul_data.get("missing_play_by_play", [])}} if ncaa else {}),
            **({"missing_box_scores": missing_box_scores} if missing_box_scores else {}),
            "complete": complete,
            "stages": stage_list,
            "player_cats": {k: "PAV" if k == "sp" and RATING == "pav" else v[0]
                            for k, v in PLAYER_CATS.items()},
            "team_cats": {k: {"label": v[0], "higher_better": v[1]} for k, v in TEAM_CATS.items()},
            "rules": {
                "min_games_share": MIN_GAMES_SHARE, "min_fga_total": MIN_FGA_TOTAL,
                "min_3pa_total": MIN_3PA_TOTAL, "min_fta_total": MIN_FTA_TOTAL,
                "sp_win_bonus": PAV_WIN_BONUS if RATING == "pav" else WIN_BONUS,
                **({"sp_assist_steal_weight": SP_ASSIST_STEAL_WEIGHT} if RATING == "sp" else {}),
                "sp_penalty_points": PAV_PENALTY_FOUL_POINTS if RATING == "pav" else PENALTY_FOUL_POINTS,
            },
            "source": config.get("source") or archive_source or ("Wikipedia and pbaannual1998.neocities.org" if limited
                       else "NCAA LiveStats (ncaa.livestats.ph)" if ncaa else "UAAP LiveStats (uaap.livestats.ph)"),
            "limited": limited,
            **({"box_score_archive": True, "box_score_source": config.get("box_score_source")}
               if box_score_archive else {}),
            # rounds printed on the official sheets, when the season's full game order is unknown (Season 79)
            **({"sheet_rounds": config["sheet_rounds"]} if config.get("sheet_rounds") else {}),
            "note": config.get("note"),
            "sources": config.get("sources", []),
        },
        "official": official,
        "teams": info["teams"],
        "player_profiles": profiles,
        **({"player_display_names": display_names} if display_names else {}),
        **({"player_aliases": player_aliases} if player_aliases else {}),
        **({"published_roster": published_roster} if published_roster else {}),
        "stages": stages,
        "games": results,
        "playoffs": bracket,
        "awards": awards,
        **({"award_disqualifications": config["award_disqualifications"]} if "award_disqualifications" in config else {}),
        **({"award_eligibility": config["award_eligibility"]} if config.get("award_eligibility") else {}),
        **({"award_eligibility_rules": config["award_eligibility_rules"]} if config.get("award_eligibility_rules") else {}),
        **({"rookie_eligibility": rookie_eligibility} if rookie_eligibility else {}),
        "rookie_candidates": rookie_candidates,
        "freshman_candidates": freshman_candidates,
        "player_of_the_week": weekly,
        "player_of_the_week_source": config.get("player_of_the_week_source"),
        "box_scores": box_scores(pgs, quarter_points),
        "logs": game_logs(pgs[(pgs["stage"] != "extra") & ~pgs["dnp"]], tg, exact_time=box_score_archive or uaap_seniors),
    }

    if uaap_seniors:
        attach_source_sheets(season, results)
    if box_score_details:
        out["box_score_details"] = box_score_details

    if not limited or (box_score_archive and not missing_box_scores):
        out["sp_trends"] = sp_trends(pgs, tg)
        for player_id, value in published_sp.items():
            final_point = out["sp_trends"][player_id][-1]
            if ncaa:
                final_point["calculated_average"] = final_point["average"]
            final_point.update(average=value, published_sp=True)

    os.makedirs(SITE_DATA, exist_ok=True)
    path = os.path.join(SITE_DATA, f"{info['folder']}.json")
    with open(path, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))

    print(f"{out['meta']['title']}:")
    for st in stage_list:
        top = stages[st["id"]]["standings"][:3]
        print(f"  {st['label']:>14}: {len(stages[st['id']]['players'])} players | top 3: "
              + ", ".join(f"{r['team']} {r['w']}-{r['l']}" for r in top))
    if bracket and bracket.get("champion"):
        fin = bracket["finals"]
        print(f"  Champion: {bracket['champion']} (Finals {fin['wins'][bracket['champion']]}-"
              f"{fin['wins'][bracket['runner_up']]} vs {bracket['runner_up']})")
    print(f"  Wrote {path} ({os.path.getsize(path) // 1024} KB)")


def available_seasons():
    """Tournament keys with data: UAAP "84"-"89", NCAA "ncaa100m" ... "ncaa102j"."""
    found = []
    for d in os.listdir(DATA_ROOT):
        if not os.path.exists(os.path.join(DATA_ROOT, d, "games.csv")):
            config_path = os.path.join(DATA_ROOT, d, 'season.json')
            if not os.path.isfile(config_path):
                continue
            with open(config_path, encoding='utf-8') as f:
                if not json.load(f).get('published_standings'):
                    continue
        m = re.fullmatch(r"s(\d+)", d)
        if m:
            found.append(m.group(1))
        elif re.fullmatch(r"(?:ncaa\d+[mj]|uaap\d+j)", d):
            found.append(d)
    return found


def sort_key(key):
    """Switcher order: UAAP, then NCAA men's, then NCAA juniors'; newest first in each."""
    info = tournament(key)
    group = (0 if info["division"] == "Men's" else 1) if info["league"] == "UAAP" else (2 if info["division"] == "Men's" else 3)
    return (group, -info["season"])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--season", help="build one tournament, e.g. 89 or ncaa101m (default: everything in data/)")
    args = ap.parse_args()
    os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))  # project root

    seasons = available_seasons()
    for season in ([args.season] if args.season else seasons):
        build_season(season)

    # season list for the site's season switcher
    index = []
    for key in sorted(seasons, key=sort_key):
        info = tournament(key)
        path = os.path.join(SITE_DATA, f"{info['folder']}.json")
        if not os.path.exists(path):
            continue
        with open(path, encoding="utf-8") as f:
            d = json.load(f)
        index.append({"season": key, "number": info["season"], "league": info["league"],
                      "division": info["division"], "label": season_label(info),
                      **({"academic_year": academic_year(info)} if academic_year(info) else {}),
                      "file": f"{info['folder']}.json",
                      "complete": d["meta"]["complete"], "limited": d["meta"].get("limited", False),
                      "champion": (d.get("playoffs") or {}).get("champion") or d['meta'].get('champion')})
    with open(os.path.join(SITE_DATA, "seasons.json"), "w", encoding="utf-8") as f:
        json.dump(index, f, ensure_ascii=False, indent=1)

    # every official sheet image, for the site's Sources page
    with open(os.path.join(SITE_DATA, "source-sheets.json"), "w", encoding="utf-8") as f:
        json.dump(source_sheets(), f, ensure_ascii=False, separators=(",", ":"))

    # each league's seasons in one file, for the Team history page (UAAP men's from Season 57)
    import build_team_history
    build_team_history.main()

    # the cross-season index behind the site's search box
    import build_search_index
    build_search_index.main()

    # each league's GOAT ladder (UAAP men's Seasons 80-89); it links careers through the search index, so it runs last
    import build_goat
    build_goat.main()

    # each league's roster continuity season to season (UAAP men's Seasons 80-89), for the Team history page
    import build_continuity
    build_continuity.main()


if __name__ == "__main__":
    main()
