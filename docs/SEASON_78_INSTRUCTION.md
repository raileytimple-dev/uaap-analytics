# Season 78 Data Collection Instruction

**Status:** Score-only placeholder season (no box scores, no dates)

---

## Overview

Season 78 (2014–2015) has only published standings from the UAAP — final regular season records, no game-by-game data, no dates, and no player statistics. It was not fully covered in the available archives.

**Current data:**
- Final standings with W-L records
- No individual game scores
- No box scores (player stats)
- No dates (games marked as undated)
- No game leaders or player statistics
- Marked as `limited: true` and `complete: true` (indicating it has standings but nothing more)

---

## Why Season 78 Matters (and Doesn't)

✅ **Exists in the site:**
- Finals bracket and winner (UST champion)
- Final standings with records
- Used to break win/loss streaks between Season 77 and Season 79

❌ **Missing:**
- Game-by-game box scores
- Player statistics
- Game dates (games cannot be ordered or filtered by round)
- Player of the Week awards
- Stat leaders or titles
- Search results for Season 78 (search skips it)

---

## What Would Be Needed to Complete Season 78

To make Season 78 a full season like Season 79–89, you would need:

### **1. Game Scores and Dates**
- **Source:** UAAP official schedule, Wikipedia (Season 78 page), news archives (Inquirer, Rappler, Tiebreaker Times, ABS-CBN)
- **Format:** `data/s78/games.csv` with columns:
  ```
  season,game_id,date,time,venue,team_a,score_a,team_b,score_b,winner
  ```
- **Example:**
  ```
  78,1,07/12/15,2:30 PM,Smart Araneta Coliseum,UST,70,ADMU,65,UST
  ```

### **2. Box Scores (Player Statistics)**
- **Source:** Official UAAP sheets (if archived by @ompongski or the owner)
- **Format:** `data/s78/player_game_stats.csv` with:
  - Game ID, Team, Jersey, Player name, Minutes, Points, Rebounds, Assists, etc.
- **Note:** These are rarely available for older seasons; Season 78 may not have official sheets in public archives

### **3. Points by Quarter (Optional)**
- **Source:** "Quarter page" images if sheets exist
- **Format:** `data/s78/source/raw/quarter_points.txt`
- **Coverage:** Would enable quarter-by-quarter analysis

---

## Current Limitations (Hard Stops)

1. **No game-level data** — the season cannot be searched or viewed game-by-game
2. **No dates** — games cannot be ordered, filtered by round, or used for streaks
3. **No player stats** — no leaders, no GOAT points, no player history
4. **Archive likelihood low** — older UAAP seasons (pre-2017) rarely have full box score archives

---

## Recommended Action

**Leave Season 78 as is.** It is intentionally a "score-only" placeholder that:
- Provides final standings for reference
- Ends win/loss streaks between Season 77 and 79 (breaking continuity correctly)
- Does not clutter search or leader boards with incomplete data

**Focus effort on:**
- **Seasons 76, 77:** Complete remaining 1st/2nd round games if sheets exist
- **Seasons 79–89:** Already nearly complete; focus on outliers (Season 89 game 65 quarter points, etc.)
- **Seasons 82, 84–86:** Add points by quarter if sheets become available

---

## If You Find Season 78 Data

If you locate official UAAP sheets, Wikipedia game archives, or news recaps for Season 78:

### **Step 1: Gather Dates**
Search for a dated schedule or reconstruction:
```
from:ompongski season 78 July 2015
site:inquirer.net "season 78" 2015
site:wikipedia.org "UAAP Season 78"
```

### **Step 2: Type Dates into `games.csv`**
```
data/s78/games.csv:
season,game_id,date,time,venue,team_a,score_a,team_b,score_b,winner
78,1,07/12/15,2:30 PM,Araneta,UST,70,ADMU,65,UST
...
```

### **Step 3: (Optional) Type Box Scores**
If sheets exist, type them into:
```
data/s78/source/raw/s78-g<num>.txt (format: TEAM jersey name q1 q2 q3 q4 ... pts reb ast etc)
```

### **Step 4: Run Importers**
```bash
py -3.14 scripts/import_s78_box_scores.py  # (create this if needed)
py -3.14 scripts/build_site_data.py --season 78
py -3.14 scripts/build_search_index.py
bash tests/run_all.sh
```

---

## Summary

**Season 78 is intentionally incomplete.** It serves as a placeholder to maintain historical continuity but does not have the box-score data needed to become a full searchable season. Unless official box scores are discovered in an archive, leave it as is and focus on Seasons 76–77 (high-value completions) and 79–89 (nearly done).

