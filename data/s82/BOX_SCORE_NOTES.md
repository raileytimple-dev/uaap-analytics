# UAAP Season 82 men's basketball

Games 1–61 were transcribed from the user's sixty-one **Official Game Statistics** reports uploaded December 17, 2026. They contain 1,519 player appearances across 122 team box scores, representing 128 players. All 61 previously archived final scores, official awards and the stepladder bracket are retained.

| Games | Played | Venue |
| --- | --- | --- |
| 1–3 | September 4, 2019 | Smart Araneta Coliseum |
| 4–5 | September 7, 2019 | Smart Araneta Coliseum |
| 6–7 | September 8, 2019 | Smart Araneta Coliseum |
| 8–10 | September 11, 2019 | Smart Araneta Coliseum |
| 11–12 | September 14, 2019 | Mall of Asia Arena |
| 13–14 | September 15, 2019 | Mall of Asia Arena |
| 15–17 | September 18, 2019 | Mall of Asia Arena |
| 18–19 | September 21, 2019 | Ynares Center, Antipolo |
| 20–21 | September 22, 2019 | Ynares Center, Antipolo |
| 22–24 | September 25, 2019 | Mall of Asia Arena |
| 25–26 | September 28, 2019 | Mall of Asia Arena |
| 27–28 | September 29, 2019 | Smart Araneta Coliseum |
| 29–30 | October 5, 2019 | Mall of Asia Arena |
| 31–32 | October 6, 2019 | Mall of Asia Arena |
| 33–35 | October 9, 2019 | Smart Araneta Coliseum |
| 36–37 | October 12, 2019 | Mall of Asia Arena |
| 38–39 | October 13, 2019 | Mall of Asia Arena |
| 40–42 | October 16, 2019 | Mall of Asia Arena |
| 43–44 | October 19, 2019 | Ynares Center, Antipolo |
| 45–46 | October 20, 2019 | Ynares Center, Antipolo |
| 47–49 | October 23, 2019 | Smart Araneta Coliseum |
| 50–51 | October 26, 2019 | Ynares Center, Antipolo |
| 52–53 | October 27, 2019 | Ynares Center, Antipolo |
| 54–56 | October 30, 2019 | Mall of Asia Arena |
| 57 | November 6, 2019 | Smart Araneta Coliseum |
| 58 | November 10, 2019 | Smart Araneta Coliseum |
| 59 | November 13, 2019 | Mall of Asia Arena |
| 60 | November 16, 2019 | Smart Araneta Coliseum |
| 61 | November 20, 2019 | Mall of Asia Arena |

The printed timestamps on G2–G5, G7, G13–G14, G20–G21, G25–G26, G29–G32, G35–G39 and G42–G44 show the preceding calendar day. Actual Philippine game dates were checked against contemporaneous reports; per-game links and the original timestamps are in `official_game_metadata.json`. G4, G13, G14, G32 and G33 each include one overtime period.

## Source and generated files

- `official_box_score_rows.txt`: player lines in sheet order, with printed names, starter marks, exact minutes, shooting, rebounds, assists, steals, turnovers, blocks for/received, fouls and plus/minus.
- `official_team_totals.csv`: the printed totals and separate team rebounds/turnovers. These are never attributed to individual players.
- `official_game_metadata.json`: official sheet game numbers, confirmed dates, raw timestamps, quarter scores, referees and game-analysis tables.
- `player_game_stats.csv`: normalized player identities and the site's usual statistical schema. Two-point shooting and defensive rebounds are derived from the printed totals. Additional columns retain source names, blocks received and the source OFD column (G29 onward). OFD is kept as printed without treating it as the unavailable general fouls-drawn statistic. Defensive rebounds remain blank for the inconsistent G30 Maagdenberg row.
- `box_score_details.json`: quarter scores, printed team totals, referees, game analysis and source discrepancies for the website.
- `box_score_audit.json`: reconciliation checks and differences between printed totals and summed player rows, including separate team stats.

The import validates each player's scoring and shooting arithmetic, printed team playing time, score by quarter and summed player plus/minus (five times the game margin). Regulation team minutes are 200:00 and overtime team minutes are 225:00, except the explicitly documented G30 and G54 source issues below. All player shooting and scoring lines reconcile. Printed team shooting lines reconcile with player rows except the specifically documented G32 and G41 FEU free-throw attempt totals. Some printed counting-stat totals do not equal the individual rows, and G3 Adamson's printed OREB total also differs from its game-analysis OREB figure. Both records are preserved and the discrepancies are flagged; player rows are not adjusted to force a match. G8 UST and G11 UE each have only four printed starter marks; the fifth starters (Chabi Yo for UST, John Apacible for UE) come from the owner's starting lineups (December 25, 2026), listed in `STARTER_CORRECTIONS` in `scripts/import_s82_box_scores.py`. Both lineups agree with the sheet's four marks: UST Chabi Yo, Huang, Subido, Concepcion, Cansino; UE Suerte, Tolentino, Jem Cruz, Apacible, Mendoza.

Kris Pagsanjan and Harvey Pagsanjan share one identity. Matt and Mike Nieto have distinct identities, as do Javi and Juan Gomez de Liano. Source spelling variants are retained separately from display names.

All 56 elimination games and all five playoff games have verified chronological IDs and dates, with three October 23 sheet-number corrections documented below; match future uploads by both teams and the final score before assigning official numbers. Playoff IDs 57–61 remain unchanged. The complete verified schedule enables two seven-game elimination rounds and elimination streaks. Playoff games remain separate from regular-season statistics.

Unlisted players are not assumed to be DNPs. Fouls drawn and complete individual penalty-foul records are unavailable. Printed team technical-foul counts are retained where printed without assigning them to individual players. A contemporaneous report explicitly identifies Barkley Ebona’s G21 unsportsmanlike foul; that one documented penalty is applied to calculated SP and recorded in `season.json` and the audit. Player cards, leaders, statistical rankings, calculated SP, team rosters and records use uploaded games. Their rankings qualify players against 50% of their team's uploaded games and retain the usual shooting-attempt minimums. `available_ranks` is kept separate from full-season `ranks`, which remain empty while coverage is incomplete. The official award winners remain authoritative.

## Additional source exceptions in G23–G33

- G30 ADMU lists 190:10 total player minutes, and its player rows sum to that same 190:10. The 9:50 shortfall is retained and flagged; no player or missing minutes are invented.
- G30 Pat Maagdenberg lists 0 total rebounds and 1 offensive rebound. Both source values are retained. Derived defensive rebounds and his aggregate DREB average are unavailable, and this appearance cannot receive a complete Game Score.
- G32 FEU prints 7/11 free throws, while its individual rows sum to 7/9. Player attempts and the printed team total remain separate. The importer only permits this specifically declared shooting discrepancy.
- Counting-stat differences, including OFD and blocks received, are recorded in the audit. OFD is reproduced as labeled; the sheets do not provide its definition. Printed team technical fouls are not assigned to players.
- G28 Tyler Tio's line is 2/2 FG, 1/1 3P and 0/0 FT for 5 points. G31 Shaun Ildefonso's line is 5/9 FG and 0/4 FT for 10 points. G32 Kimle Bayquin is the existing Kimlee Bayquin identity.

## Additional source details in G34–G43

The G34–G43 upload contains ten complete games, G34–G43, with G34 spread over two pages. No G44 sheet was attached. The continuation's Jan Natividad and Harvey Pagsanjan rows, team stats and printed totals are included.

- G41 labels Ateneo as ATENEO; the site's existing ADMU identity is retained, with the printed label preserved in metadata.
- G41 FEU prints a free-throw total of 3/0 (10%), while the player rows sum to 3/3. The printed team line and individual attempts are both preserved. This is a specifically declared source exception, without changing the earlier G30/G32 exceptions.
- Counting-stat mismatches remain in the audit, including G40 DLSU's printed zero steals versus eight in its player rows, and G43 UST's printed three steals versus zero in its player rows. Individual statistics are not replaced with team totals or recap statistics.
- G36 NU has six printed starter marks; all six are reproduced and the game carries a starter note.
- G42 David Murrel is the existing David Murrell identity. Jun Asuncion is added to UST's uploaded roster.

All ten new games have regulation playing time. Each player's shooting/scoring arithmetic, both team minute sums, quarter sums and player plus/minus sums reconcile. All 127 player cards and all 43 uploaded game pages are checked in the rendering verification.

## G44–G55 inventory and source review

All twelve distinct matchups covering chronological G44–G55 are present. No matchup in this batch is missing. Printed labels are 44, 45, 46, 48, 49, 50, 50, 51, 52, 53, 54 and 55: the sheets omit label 47 and repeat label 50 for two different games.

| Chronological ID | Printed number | Played | Matchup | Score |
| --- | --- | --- | --- | --- |
| 47 | 48 | October 23 | NU–UP | 77–80 |
| 48 | 49 | October 23 | Adamson–FEU | 60–63 |
| 49 | 50 | October 23 | DLSU–UST | 80–79 |
| 50 | 50 | October 26 | NU–Ateneo | 51–88 |

The October 23 order is checked against the contemporary schedule (NU–UP at 10:30, Adamson–FEU at 12:30, then DLSU–UST) and match reports. The raw source rows use the unique chronological IDs, and metadata retains every printed number, the schedule link and a numbering note. These notes appear on the affected game pages. Games are matched to the archive by both teams and final scores, so neither printed Game 50 overwrites the other.

G54 contains incomplete listed minutes: UE's rows and total are 162:32 (37:28 short), while NU's are 193:08 (6:52 short). NU's listed player plus/minus sums to -6 rather than -10 for its two-point defeat. These exact exceptions are declared in metadata and visible on the game page; no missing player or minutes are invented. The uploaded player scoring lines still sum to the printed 79–77 final, although some recap player figures differ. Player statistics reproduce the supplied sheet. The [ESPN recap supplied for G54](https://www.espn.ph/basketball/colleges/story/_/id/27962451/ue-ends-season-82-campaign-win-nu) is linked as an additional game reference; the prior schedule source is retained in metadata.

Other printed counting-stat discrepancies remain separate from player rows. G44's James Tempral and G50's Troy Mallilin are linked to the existing James Tempra and Troy Mallillin identities. JL Capulong is added to Adamson's uploaded roster.

Two additional individual foul records have direct supporting reports: Aljun Melecio's G44 flopping technical and Nick Abanto's two G45 unsportsmanlike fouls, including the commissioner's retrospective upgrade. These count toward calculated SP without altering printed personal fouls or assigning the entire team technical total to a player. The original G21 Ebona record remains intact.

The G44–G55 batch left G56 and the five playoff box scores missing; the next upload below completes their coverage. G1–G43 player rows, all 61 final scores, standings, official awards and the bracket are preserved. Verification covers all 55 uploaded game pages and all 128 player cards.

## G56–G61: completed game coverage

G55 was submitted again and confirmed as the already imported DLSU 89–63 Adamson report; it was not added twice. The six new reports complete all 56 regular-season games and all five playoff games. There are 1,519 listed appearances and 128 player identities across 122 team box scores.

The verified schedule now enables first- and second-round splits, complete coverage-based statistical rankings and streaks. Regular-season statistics exclude the five playoff games; playoff statistics cover only G57–G61. Full team statistics are available for stages with complete game coverage. Official award selections remain authoritative; calculated SP retains its incomplete individual foul-record caveat.

- January 1, 2027: G54 and G57 were re-read in full against the owner's clearer images and nine typing errors fixed. G54: Suerte 2 blocks, Mendoza 2 steals, Neil Tolentino 1 steal, Gallego 2 offensive rebounds, Oczon 2 blocks. G57: Subido 0 fouls, Cansino 1 and Ando 0 blocks received, LJ Gonzales +1, so FEU's plus/minus now adds up to the expected -50. G54's Team line: UE 1 offensive rebound, NU 1 turnover.
- G60 prints MOA as the venue. Contemporary Finals Game 1 reports confirm Smart Araneta Coliseum. The game record uses the confirmed venue and preserves the printed venue and correction note.
- G30/G54 incomplete minutes, the G30 defensive-rebound inconsistency, the G32/G41 team free-throw discrepancies and prior printed counting-stat differences remain explicitly documented. Complete game coverage does not erase source-quality limitations. Unlisted players are not automatically marked DNP.
- Finals MVP Thirdy Ravena is linked to his player profile and his two Finals box scores: 32 and 17 points, averaging 24.5. Official season MVP, ROY and Mythical Five selections are unchanged.

The original and reorganized project copies are synchronized after every Season 82 batch rebuild. Their standings pages report 56 of 56 regular-season games, and their playoff results report 5 of 5 games. Verification covers every game page and all 128 player cards.

## Rebuild

From the repository root:

```powershell
python import_s82_box_scores.py
python build_site_data.py --season 82
node outputs/verify_s82_box_scores.cjs
```

`import_older_seasons.py` reapplies these sheets after regenerating Season 82 so the score-only import cannot erase the uploaded box scores. The importer validates before writing and can be rerun safely.
