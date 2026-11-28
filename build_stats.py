"""
Builds season averages, team stats and league leaders from the scraped data.

Inputs  (from scrape_uaap.py):
  data/games.csv
  data/player_game_stats.csv
  data/fsa.csv   <- you fill this in by hand: team,player  (one row per FSA)

Outputs:
  data/player_averages.csv
  data/team_averages.csv
  data/league_leaders.csv

Usage:
  pip install pandas
  python build_stats.py
"""

import os
import pandas as pd

DATA = "data"
LEADERS_TOP_N = 10
MIN_GAMES_SHARE = 0.5     # must play in 50% of the max games played to qualify
MIN_FGA_PER_GAME = 3.0    # minimum attempts for FG% / eFG% / TS% leaders
MIN_3PA_PER_GAME = 1.5
MIN_FTA_PER_GAME = 1.5


def pct(made, att):
    return (made / att * 100).where(att > 0).round(1)


def load_fsa(players):
    path = os.path.join(DATA, "fsa.csv")
    if not os.path.exists(path):
        # create a template the first time so you know what to fill in
        pd.DataFrame(columns=["team", "player"]).to_csv(path, index=False)
        print(f"Created empty {path} - add one row per FSA (team,player), then re-run.")
        return set()
    fsa = pd.read_csv(path)
    keys = set(zip(fsa["team"].str.strip(), fsa["player"].str.strip()))
    known = set(zip(players["team"], players["player"]))
    for k in keys - known:
        print(f"  ! FSA not found in box scores (check spelling): {k}")
    return keys


def player_averages(pgs, fsa_keys):
    played = pgs[~pgs["dnp"]]
    g = played.groupby(["team", "player"])
    tot = g[["min", "pts", "fgm", "fga", "fg2m", "fg2a", "fg3m", "fg3a", "ftm",
             "fta", "oreb", "dreb", "reb", "ast", "tov", "stl", "blk", "pf",
             "plus_minus"]].sum()
    tot["gp"] = g.size()
    tot["gs"] = g["starter"].sum()

    avg = pd.DataFrame(index=tot.index)
    avg["gp"] = tot["gp"]
    avg["gs"] = tot["gs"]
    for col in ["min", "pts", "reb", "oreb", "dreb", "ast", "stl", "blk", "tov",
                "pf", "fgm", "fga", "fg3m", "fg3a", "ftm", "fta", "plus_minus"]:
        avg[f"{col}_pg"] = (tot[col] / tot["gp"]).round(1)

    avg["fg_pct"] = pct(tot["fgm"], tot["fga"])
    avg["fg3_pct"] = pct(tot["fg3m"], tot["fg3a"])
    avg["ft_pct"] = pct(tot["ftm"], tot["fta"])
    # advanced
    avg["efg_pct"] = ((tot["fgm"] + 0.5 * tot["fg3m"]) / tot["fga"] * 100).where(tot["fga"] > 0).round(1)
    tsa = 2 * (tot["fga"] + 0.44 * tot["fta"])
    avg["ts_pct"] = (tot["pts"] / tsa * 100).where(tsa > 0).round(1)
    avg["ast_to"] = (tot["ast"] / tot["tov"]).where(tot["tov"] > 0).round(2)

    avg = avg.reset_index()
    avg["is_fsa"] = [(t, p) in fsa_keys for t, p in zip(avg["team"], avg["player"])]
    return avg.sort_values("pts_pg", ascending=False)


def team_averages(pgs, games):
    tg = pgs.groupby(["game_id", "team", "opponent"])[
        ["pts", "fgm", "fga", "fg3m", "fg3a", "ftm", "fta", "oreb", "dreb",
         "reb", "ast", "tov", "stl", "blk"]].sum().reset_index()

    # attach opponent's points to each team-game
    opp = tg[["game_id", "team", "pts", "reb", "tov"]].rename(
        columns={"team": "opponent", "pts": "opp_pts", "reb": "opp_reb", "tov": "opp_tov"})
    tg = tg.merge(opp, on=["game_id", "opponent"])
    tg["win"] = tg["pts"] > tg["opp_pts"]
    # possessions estimate (basic NBA-style formula)
    tg["poss"] = tg["fga"] - tg["oreb"] + tg["tov"] + 0.44 * tg["fta"]

    g = tg.groupby("team")
    out = pd.DataFrame({
        "gp": g.size(),
        "w": g["win"].sum(),
    })
    out["l"] = out["gp"] - out["w"]
    for col in ["pts", "opp_pts", "reb", "oreb", "ast", "stl", "blk", "tov", "fg3m"]:
        out[f"{col}_pg"] = g[col].mean().round(1)
    s = g[["fgm", "fga", "fg3m", "fg3a", "ftm", "fta", "pts", "opp_pts", "poss"]].sum()
    out["fg_pct"] = pct(s["fgm"], s["fga"])
    out["fg3_pct"] = pct(s["fg3m"], s["fg3a"])
    out["ft_pct"] = pct(s["ftm"], s["fta"])
    out["off_rating"] = (s["pts"] / s["poss"] * 100).round(1)
    out["def_rating"] = (s["opp_pts"] / s["poss"] * 100).round(1)
    out["net_rating"] = (out["off_rating"] - out["def_rating"]).round(1)
    return out.reset_index().sort_values(["w", "net_rating"], ascending=False)


def league_leaders(avg):
    min_gp = avg["gp"].max() * MIN_GAMES_SHARE
    q = avg[avg["gp"] >= min_gp]

    categories = {
        "Points": ("pts_pg", q),
        "Rebounds": ("reb_pg", q),
        "Assists": ("ast_pg", q),
        "Steals": ("stl_pg", q),
        "Blocks": ("blk_pg", q),
        "3-Pointers Made": ("fg3m_pg", q),
        "FG%": ("fg_pct", q[q["fga_pg"] >= MIN_FGA_PER_GAME]),
        "3P%": ("fg3_pct", q[q["fg3a_pg"] >= MIN_3PA_PER_GAME]),
        "FT%": ("ft_pct", q[q["fta_pg"] >= MIN_FTA_PER_GAME]),
        "True Shooting %": ("ts_pct", q[q["fga_pg"] >= MIN_FGA_PER_GAME]),
        "Plus/Minus": ("plus_minus_pg", q),
    }
    rows = []
    for name, (col, pool) in categories.items():
        top = pool.nlargest(LEADERS_TOP_N, col)
        for rank, (_, r) in enumerate(top.iterrows(), start=1):
            rows.append({"category": name, "rank": rank, "player": r["player"],
                         "team": r["team"], "is_fsa": r["is_fsa"],
                         "gp": r["gp"], "value": r[col]})
    return pd.DataFrame(rows)


def main():
    games = pd.read_csv(os.path.join(DATA, "games.csv"))
    pgs = pd.read_csv(os.path.join(DATA, "player_game_stats.csv"))
    fsa_keys = load_fsa(pgs)

    avg = player_averages(pgs, fsa_keys)
    teams = team_averages(pgs, games)
    leaders = league_leaders(avg)

    avg.to_csv(os.path.join(DATA, "player_averages.csv"), index=False)
    teams.to_csv(os.path.join(DATA, "team_averages.csv"), index=False)
    leaders.to_csv(os.path.join(DATA, "league_leaders.csv"), index=False)

    print("\nTop 5 scorers:")
    print(avg.head(5)[["player", "team", "gp", "pts_pg", "reb_pg", "ast_pg", "ts_pct", "is_fsa"]].to_string(index=False))
    print("\nStandings:")
    print(teams[["team", "w", "l", "pts_pg", "opp_pts_pg", "net_rating"]].to_string(index=False))
    print(f"\nFSA players found: {avg['is_fsa'].sum()}")


if __name__ == "__main__":
    main()
