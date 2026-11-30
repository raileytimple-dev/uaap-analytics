"""
Turns the scraped CSVs into one JSON file the website reads.

Inputs (one folder per season, e.g. data/s89/):
  games.csv
  player_game_stats.csv
  fsa.csv                (optional) columns: team,player   one row per FSA
  player_profiles.json   roster details keyed by team|box-score name
  season.json            (optional) "complete" flag and official awards
  game_leaders.json      (optional) per-game leaders for seasons without box scores

Seasons 84-86 have no LiveStats box scores: their games.csv comes from
import_history.py and there is no player_game_stats.csv. Those seasons are built
in "limited" mode (scores, standings, bracket and the official awards/leaders
listed in season.json).

Output:
  site/data/s<season>.json  and  site/data/seasons.json (the season list)

Stages:
  1st Round      = each team's first 7 games (by date)
  2nd Round      = each team's games 8-14
  Regular Season = both rounds combined (id "season")
  Final Four     = every game after a team's 14th (seeding playoffs, semifinals, Finals)

Usage:
  python build_site_data.py              # every season in data/
  python build_site_data.py --season 88  # one season
"""

import argparse
import json
import math
import os
import re
from datetime import datetime

import pandas as pd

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
    m = re.fullmatch(r"ncaa(\d+)([mj])", str(key))
    if m:
        juniors = m.group(2) == "j"
        return {"key": str(key), "league": "NCAA", "season": int(m.group(1)),
                "division": "Juniors'" if juniors else "Men's", "folder": str(key),
                "teams": NCAA_JUNIORS if juniors else NCAA_MEN, "rating": "pav"}
    return {"key": str(key), "league": "UAAP", "season": int(key), "division": "Men's",
            "folder": f"s{key}", "teams": TEAM_NAMES, "rating": "sp"}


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
#   SP = ( 2 x [PTS + REB + 2 AST + 2 STL + BLK]
#          - TO - PENALTY_FOUL_POINTS x technical/unsportsmanlike fouls
#          + WIN_BONUS x wins ) / games played
# Checked against the official Season 88 SP ladder: this reproduces all 17
# published values (final ladder and 1st-round ladder) exactly.
SP_STAT_WEIGHTS = {"pts": 1, "reb": 1, "ast": 2, "stl": 2, "blk": 1}  # inside the brackets
SP_MULTIPLIER = 2
PENALTY_FOUL_POINTS = 5  # per technical / unsportsmanlike foul
WIN_BONUS = 15           # per team win the player played in

# ---- NCAA Player Average Value (PAV, the NCAA MVP race) ----
# The NCAA doesn't publish its PAV formula, and no clean formula reproduces the
# published values from the LiveStats box scores. This is an ESTIMATE, fitted to
# the nine published Season 100 PAVs (Liwag 52.38, Escamis 41.44, Barba 40.83,
# Ynot 39.64, Felebrico 39.50; juniors Daep 51.88, Penaverde 47.44,
# Roluna 46.44, Dela Rama 45.44): it lands within about 1.4 of each and ranks
# both MVPs first. The site labels it as an estimate.
PAV_STAT_WEIGHTS = {"pts": 1, "reb": 2, "ast": 1, "stl": 2, "blk": 1}
PAV_MULTIPLIER = 1
PAV_TOV = 1
PAV_PENALTY_FOUL_POINTS = 0
PAV_WIN_BONUS = 16

RATING = "sp"  # "sp" (UAAP) or "pav" (NCAA), set per tournament in build_season()


def rating_parts(s, wins, penalties):
    """Totals for one player -> (stats part, turnover part, penalty part, win bonus)."""
    if RATING == "pav":
        return (PAV_MULTIPLIER * sum(w * s[c] for c, w in PAV_STAT_WEIGHTS.items()),
                PAV_TOV * s["tov"], PAV_PENALTY_FOUL_POINTS * penalties, PAV_WIN_BONUS * wins)
    return (SP_MULTIPLIER * sum(w * s[c] for c, w in SP_STAT_WEIGHTS.items()),
            s["tov"], PENALTY_FOUL_POINTS * penalties, WIN_BONUS * wins)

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
    return None if x is None or (isinstance(x, float) and math.isnan(x)) else round(float(x), 1)


def pct(m, a):
    return round(m / a * 100, 1) if a else None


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

def load(rounds=(7, 7), player_aliases=None):
    """rounds: elimination games per team in each round, e.g. (7, 7) for the UAAP,
    (13,) for an NCAA group stage. A team's later games are playoffs."""
    games = pd.read_csv(os.path.join(DATA, "games.csv"))
    pgs_path = os.path.join(DATA, "player_game_stats.csv")
    limited = not os.path.exists(pgs_path)
    pgs = pd.DataFrame(columns=["game_id", "team", "player", "date", "opponent", "jersey", "starter",
                                "dnp", "fouls_drawn", "penalty_fouls"] + COUNT_COLS) if limited \
        else pd.read_csv(pgs_path)
    if player_aliases and not limited:
        aliases = (pgs["team"] + "|" + pgs["player"]).map(player_aliases)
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
    if not limited and "penalty_fouls" not in pgs.columns:
        print("  ! no penalty_fouls column yet - run: python scrape_uaap.py --fouls")
        pgs["penalty_fouls"] = 0
    pgs["penalty_fouls"] = pgs["penalty_fouls"].fillna(0).astype(int)

    fsa = set()
    fsa_path = os.path.join(DATA, "fsa.csv")
    if os.path.exists(fsa_path):
        f = pd.read_csv(fsa_path)
        fsa = set(zip(f["team"].str.strip(), f["player"].str.strip()))
        known = set(zip(pgs["team"], pgs["player"]))
        for k in sorted(fsa - known):
            print(f"  ! FSA not found in box scores (check spelling): {k}")
    elif not limited and not os.path.basename(DATA).startswith("ncaa"):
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
        played = d[d["min"] > 0]
        gp = len(played)
        if gp == 0:
            continue
        s = played[COUNT_COLS].sum()
        row = {
            "id": f"{team}|{player}", "player": player, "team": team,
            "jersey": str(d["jersey"].iloc[-1]), "fsa": (team, player) in fsa,
            "gp": gp, "gs": int(played["starter"].sum()), "team_gp": team_gp.get(team, 0),
        }
        for c in ["min", "pts", "reb", "oreb", "dreb", "ast", "stl", "blk", "tov", "pf",
                  "fgm", "fga", "fg3m", "fg3a", "ftm", "fta", "plus_minus"]:
            row[c] = r1(s[c] / gp)
        row["fg_pct"] = pct(s["fgm"], s["fga"])
        row["fg3_pct"] = pct(s["fg3m"], s["fg3a"])
        row["ft_pct"] = pct(s["ftm"], s["fta"])
        tsa = 2 * (s["fga"] + 0.44 * s["fta"])
        row["ts_pct"] = round(s["pts"] / tsa * 100, 1) if tsa else None
        row["efg_pct"] = pct(s["fgm"] + 0.5 * s["fg3m"], s["fga"])
        row["totals"] = {c: (round(float(s[c]), 1) if c == "min" else int(s[c]))
                         for c in ["min", "pts", "reb", "ast", "stl", "blk", "tov",
                                   "pf", "plus_minus", "fgm", "fga", "fg3m", "fg3a",
                                   "ftm", "fta"]}
        row["qualified"] = gp >= math.ceil(row["team_gp"] * MIN_GAMES_SHARE)

        wins, penalties = int(played["win"].sum()), int(played["penalty_fouls"].sum())
        stat_part, tov_part, pen_part, bonus_part = rating_parts(s, wins, penalties)
        sp_total = stat_part - tov_part - pen_part + bonus_part
        row["sp"] = r1(sp_total / gp) if RATING == "sp" else math.floor(sp_total / gp * 100) / 100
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
    played = pgs_stage[pgs_stage["min"] > 0]
    # Qualification is based on games played by the team, not on how many
    # games happen to have player-stat rows. Always round the 50% threshold up
    # (for example, 13 team games requires 7 player appearances).
    team_gp = tg_stage.groupby("team").size().to_dict()
    for key, label in categories:
        rows = played.groupby(["team", "player"]).agg(
            gp=("game_id", "nunique"),
            value=(key, "mean"),
        ).reset_index()
        rows["value"] = rows["value"].round(1)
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
    played = pgs_stage[pgs_stage["min"] > 0].copy()
    team_gp = pgs_stage.groupby("team")["game_id"].nunique().to_dict()
    player_gp = played.groupby(["team", "player"])["game_id"].nunique()
    qualified = {
        key for key, gp in player_gp.items()
        if gp >= math.ceil(team_gp.get(key[0], 0) * MIN_GAMES_SHARE)
    }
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
    # Published player minutes can add up to slightly less than the actual game length.
    # Round the larger team total to the nearest regulation or overtime length.
    team_minutes = pgs_stage.groupby(["game_id", "team"])["min"].sum()
    minutes_per_period = PLAYERS_ON_COURT * OVERTIME_MINUTES
    game_lengths = (team_minutes.groupby(level="game_id").max().div(minutes_per_period)
                    .round().mul(OVERTIME_MINUTES).clip(lower=REGULATION_MINUTES))
    played = pgs_stage[pgs_stage["min"] > 0].copy()
    team_gp = pgs_stage.groupby("team")["game_id"].nunique().to_dict()
    player_gp = played.groupby(["team", "player"])["game_id"].nunique()
    qualified = {
        key for key, gp in player_gp.items()
        if gp >= math.ceil(team_gp.get(key[0], 0) * MIN_GAMES_SHARE)
    }
    played = played[
        played.apply(lambda r: (r["team"], r["player"]) in qualified, axis=1)
    ]
    played["game_minutes"] = played["game_id"].map(game_lengths)
    played["game_score"] = played.apply(lambda row: game_score(row, row["game_minutes"]), axis=1)
    played = played.sort_values(["game_score", "game_id", "team", "player"],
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
        if stage == "season" and g["stage"] == "playoffs":
            continue
        rows.append({
            **g,
            "margin": abs(g["score_a"] - g["score_b"]),
        })
    rows.sort(key=lambda g: (g["margin"], g["game_id"]))
    return rows[:10]


def game_logs(pgs, tg):
    opp = tg.set_index(["game_id", "team"])[["opponent", "pts", "opp_pts", "when"]]
    logs = {}
    for _, r in pgs.sort_values(["team_game_no"]).iterrows():
        o = opp.loc[(r["game_id"], r["team"])]
        logs.setdefault(f"{r['team']}|{r['player']}", []).append({
            "game_id": int(r["game_id"]), "date": o["when"].strftime("%b %d"),
            "stage": r["stage"], "opp": o["opponent"],
            "result": f"{'W' if o['pts'] > o['opp_pts'] else 'L'} {int(o['pts'])}-{int(o['opp_pts'])}",
            "starter": bool(r["starter"]),
            "min": r1(r["min"]), "pts": int(r["pts"]), "reb": int(r["reb"]),
            "ast": int(r["ast"]), "stl": int(r["stl"]), "blk": int(r["blk"]),
            "tov": int(r["tov"]), "fgm": int(r["fgm"]), "fga": int(r["fga"]),
            "fg3m": int(r["fg3m"]), "fg3a": int(r["fg3a"]), "ftm": int(r["ftm"]),
            "fta": int(r["fta"]), "pm": int(r["plus_minus"]),
        })
    return logs


def sp_trends(pgs, tg):
    """Regular-season rating averages by team game number, with DNPs held flat."""
    season_games = stage_filter(tg, "season").groupby("team").size()
    played = stage_filter(pgs, "season")
    played = played[played["min"] > 0]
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
                average = total / appearances
                average = math.floor(average * 100) / 100 if RATING == "pav" else round(average, 2)
                point = {"average": average, "game_sp": game_sp}
            points.append(point)
        trends[f"{team}|{player}"] = points
    return trends


def box_scores(pgs):
    count_fields = (
        "pts", "fgm", "fga", "fg2m", "fg2a", "fg3m", "fg3a", "ftm", "fta",
        "oreb", "dreb", "reb", "ast", "tov", "stl", "blk", "pf", "fouls_drawn",
        "plus_minus",
    )
    scores = {}
    for row in pgs.itertuples(index=False):
        scores.setdefault(int(row.game_id), {}).setdefault(row.team, []).append({
            "player": row.player,
            "jersey": int(row.jersey) if pd.notna(row.jersey) else None,
            "starter": bool(row.starter),
            "dnp": bool(row.dnp),
            "seconds": round(row.min * 60),
            **{field: int(getattr(row, field)) for field in count_fields},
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
    """Playoffs described in season.json (the NCAA formats). Each round lists its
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
            gs = ([g for g in games if {g["team_a"], g["team_b"]} == set(teams)] if all(teams) else [])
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


def series_averages(pgs, team, player, game_ids):
    d = pgs[(pgs["team"] == team) & (pgs["player"] == player)
            & (pgs["game_id"].isin(game_ids)) & (pgs["min"] > 0)]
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
    return f"{number}{ {1: 'st', 2: 'nd', 3: 'rd'}.get(number, 'th') } year" if number >= 1 else None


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


# ---------- build ----------

def build_season(key):
    global DATA, RATING
    info = tournament(key)
    season = info["season"]
    ncaa = info["league"] == "NCAA"
    DATA = os.path.join(DATA_ROOT, info["folder"])
    RATING = info["rating"]
    config = {}
    config_path = os.path.join(DATA, "season.json")
    if os.path.exists(config_path):
        with open(config_path, encoding="utf-8") as f:
            config = json.load(f)
    rounds = tuple(config.get("rounds", [7, 7]))
    games, tg, pgs, fsa, limited, order = load(rounds, config.get("player_aliases"))
    elim_label = config.get("elim_label", "Regular Season")
    STAGES, PLAYOFF_STAGE = stage_defs(rounds, elim_label, config.get("playoff_label", "Final Four"))
    complete = bool(config.get("complete"))
    profiles = {} if (limited or ncaa) else season_profiles(season, pgs)
    leaders_path = os.path.join(DATA, "game_leaders.json")
    game_leaders = {}
    if os.path.exists(leaders_path):
        with open(leaders_path, encoding="utf-8") as f:
            game_leaders = json.load(f)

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
        if "ot" in games.columns and g["ot"]:
            row["ot"] = True
        if str(row["game_id"]) in game_leaders:
            row["leaders"] = game_leaders[str(row["game_id"])]
        results.append(row)

    stage_list = STAGES + ([PLAYOFF_STAGE] if (tg["stage"] == "playoffs").any() else [])
    stages = {}
    for st in stage_list:
        sid = st["id"]
        tgs, ps = stage_filter(tg, sid), stage_filter(pgs, sid)
        if tgs.empty:
            stages[sid] = {"standings": [], "teams": [], "players": []}
            continue
        if limited:
            stages[sid] = {"standings": standings(tgs, ncaa), "teams": score_team_stats(tgs), "players": [],
                           "closest_games": closest_games(results, sid)}
            continue
        stages[sid] = {
            "standings": standings(tgs, ncaa),
            "teams": team_stats(ps, tgs),
            "players": player_stats(ps, tgs, fsa),
            "player_records": player_records(ps, tgs),
            "high_game_records": high_game_records(ps),
            "top_game_scores": top_game_scores(ps),
            "closest_games": closest_games(results, sid),
        }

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

    if config.get("playoffs"):
        labels, bracket = configured_playoffs(results, config["playoffs"])
        complete = complete or bool(bracket["champion"])
    else:
        labels, bracket = playoff_rounds(results, stages["season"]["standings"], complete)
    for g in results:
        if g["game_id"] in labels:
            g["round"] = labels[g["game_id"]]
        elif len(rounds) == 1 and g["stage"] != "playoffs":
            g["round"] = elim_label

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
        name = info.get("player") or (info.get("full_name") and box_name(info["full_name"], info["team"]))
        p = find_player(name, info.get("team")) if name else None
        if not p:
            if not name:
                print(f"  ! {key}: award winner {info.get('full_name')} ({info.get('team')}) not found in the box scores")
            return {"id": None, "team": info.get("team"), "full_name": info.get("full_name") or info.get("player"),
                    "player": info.get("player") or info.get("full_name")}
        out = {"id": p["id"], "player": p["player"], "team": p["team"]}
        if info.get("full_name"):  # players who aren't on a Season 89 roster
            profiles.setdefault(p["id"], {}).setdefault("full_name", info["full_name"])
            out["full_name"] = info["full_name"]
        return out

    awards = {}
    if limited:  # no box scores: show the official winners as listed
        awards = dict(config.get("awards") or {})
    for akey, entry in ({} if limited else (config.get("awards") or {})).items():
        if isinstance(entry, list):  # Mythical Five, All-Defensive Team
            awards[akey] = [resolve(x) for x in entry]
            continue
        award = resolve(entry)
        if akey == "finals_mvp" and bracket and bracket.get("finals") and award["id"]:
            award["averages"] = series_averages(pgs, award["team"], award["player"], bracket["finals"]["games"])
        awards[akey] = award

    # Collegiate Press Corps Player of the Week (official picks, from season.json)

    weekly = []
    win_of = tg.set_index(["game_id", "team"])["win"].to_dict()
    for pick in config.get("player_of_the_week") or []:
        if limited or not pick.get("full_name"):
            weekly.append({"week": pick["week"], "dates": pick.get("dates"), "team": pick.get("team"),
                           "full_name": pick.get("full_name"), "fsa": pick.get("fsa", False), "id": None})
            continue
        name = box_name(pick["full_name"], pick["team"])
        if not name:
            print(f"  ! {key}: Player of the Week {pick['full_name']} ({pick['team']}) not found in the box scores")
        entry = {"week": pick["week"], "dates": pick.get("dates"), "team": pick["team"],
                 "full_name": pick["full_name"], "id": f"{pick['team']}|{name}" if name else None}
        if name:
            profiles.setdefault(entry["id"], {}).setdefault("full_name", pick["full_name"])
        if name and pick.get("start"):
            d = pgs[(pgs["team"] == pick["team"]) & (pgs["player"] == name) & (pgs["min"] > 0)
                    & (pgs["when"] >= pick["start"]) & (pgs["when"] <= pick["end"])]
            if len(d):
                wins = sum(win_of[(g, pick["team"])] for g in d["game_id"])
                s = d[COUNT_COLS].sum()
                st, to, pen, bonus = rating_parts(s, wins, int(d["penalty_fouls"].sum()))
                sp_total = st - to - pen + bonus
                entry["stats"] = {"gp": len(d), "wins": int(wins),
                                  "sp": r1(sp_total / len(d)) if RATING == "sp" else math.floor(sp_total / len(d) * 100) / 100,
                                  **{c: r1(s[c] / len(d)) for c in ["pts", "reb", "ast", "stl", "blk"]}}
            else:
                print(f"  ! {key}: {pick['full_name']} has no games {pick['start']} to {pick['end']}")
        weekly.append(entry)

    out = {
        "meta": {
            "season": season,
            "key": info["key"],
            "league": info["league"],
            "division": info["division"],
            "title": f"{info['league']} Season {season} {info['division']} Basketball",
            "playoff_label": PLAYOFF_STAGE["label"],
            "elim_games": sum(rounds),
            "groups": groups,
            "fsa_era": not ncaa,
            "rating": {"key": RATING, "label": "SP", "name": "Statistical Points", "decimals": 1} if RATING == "sp" else {
                "key": RATING, "label": "PAV", "name": "Player Average Value", "decimals": 2,
                "estimated": True, "stats_label": "Stats", "stats_title": "PTS + 2×REB + AST + 2×STL + BLK, per game",
                "steps": ["<code>PTS + (REB × 2) + AST + (STL × 2) + BLK</code>",
                          "Subtract <strong>turnovers</strong>",
                          f"Add <strong>{PAV_WIN_BONUS} bonus points</strong> for each team win he played in",
                          "Divide by <strong>games played</strong> (cut to two decimals, like the official PAV)"],
                "check": ("The NCAA doesn't publish how PAV is calculated, so this is an estimate fitted to the nine published "
                          "Season 100 PAVs (Liwag 52.38, Daep 51.88, Escamis 41.44 and others). It comes within about 1.4 points "
                          "of each one. Official PAVs, where published, are listed with the awards.")},
            "updated": datetime.now().strftime("%b %d, %Y %I:%M %p"),
            "games_played": len(games),
            "complete": complete,
            "stages": stage_list,
            "player_cats": {k: ("PAV (estimated)" if k == "sp" and RATING == "pav" else v[0]) for k, v in PLAYER_CATS.items()},
            "team_cats": {k: {"label": v[0], "higher_better": v[1]} for k, v in TEAM_CATS.items()},
            "rules": {
                "min_games_share": MIN_GAMES_SHARE, "min_fga_total": MIN_FGA_TOTAL,
                "min_3pa_total": MIN_3PA_TOTAL, "min_fta_total": MIN_FTA_TOTAL,
                "sp_win_bonus": PAV_WIN_BONUS if RATING == "pav" else WIN_BONUS,
                "sp_penalty_points": PAV_PENALTY_FOUL_POINTS if RATING == "pav" else PENALTY_FOUL_POINTS,
            },
            "source": ("Wikipedia and pbaannual1998.neocities.org" if limited
                       else "NCAA LiveStats (ncaa.livestats.ph)" if ncaa else "UAAP LiveStats (uaap.livestats.ph)"),
            "limited": limited,
            "note": config.get("note"),
            "sources": config.get("sources", []),
        },
        "official": {k: config[k] for k in ("fsa", "fsa_note", "sp_leaders", "sp_leaders_note",
                                             "stat_leaders", "stat_leaders_note", "rating_note") if k in config},
        "teams": info["teams"],
        "player_profiles": profiles,
        "stages": stages,
        "games": results,
        "playoffs": bracket,
        "awards": awards,
        "rookie_candidates": config.get("rookie_candidates", {}),
        "freshman_candidates": config.get("freshman_candidates", {}),
        "player_of_the_week": weekly,
        "player_of_the_week_source": config.get("player_of_the_week_source"),
        "box_scores": {} if limited else box_scores(pgs),
        "logs": {} if limited else game_logs(pgs, tg),
    }

    if not limited and (not ncaa or season == 102):
        out["sp_trends"] = sp_trends(pgs, tg)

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
            continue
        m = re.fullmatch(r"s(\d+)", d)
        if m:
            found.append(m.group(1))
        elif re.fullmatch(r"ncaa\d+[mj]", d):
            found.append(d)
    return found


def sort_key(key):
    """Switcher order: UAAP, then NCAA men's, then NCAA juniors'; newest first in each."""
    info = tournament(key)
    group = 0 if info["league"] == "UAAP" else (1 if info["division"] == "Men's" else 2)
    return (group, -info["season"])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--season", help="build one tournament, e.g. 89 or ncaa101m (default: everything in data/)")
    args = ap.parse_args()
    os.chdir(os.path.dirname(os.path.abspath(__file__)))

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
                      "division": info["division"], "label": f"Season {info['season']}",
                      "file": f"{info['folder']}.json",
                      "complete": d["meta"]["complete"], "limited": d["meta"].get("limited", False),
                      "champion": (d.get("playoffs") or {}).get("champion")})
    with open(os.path.join(SITE_DATA, "seasons.json"), "w", encoding="utf-8") as f:
        json.dump(index, f, ensure_ascii=False, indent=1)


if __name__ == "__main__":
    main()
