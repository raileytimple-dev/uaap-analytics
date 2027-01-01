# UAAP Season 78 (2015) men's basketball: data notes

Box scores for 58 of 61 games: 53 of 56 elimination games and all 5 Final Four and Finals games. Official games 23, 24 and 45 have no
full sheet on file, so the built season stage carries `stats_coverage = {available: 53, total: 56, complete: false}`. Stat titles stay
hidden and the season is left out of the complete-season search leader boards, but the Awards and Leaders pages now show provisional SP
races and `available_ranks` computed from the 53 uploaded games; qualification uses 50% of each team's uploaded games (the same rule
as the limited archive seasons).

The ROY race follows the true-freshman rule. Papi Sarr (Team B elevation), Chibueze Ikeh (two-year Team B residency), Edson Batiller and Joseph Nalos (college transfers) are shown as ROY-ineligible. Andrei Caracut is the official winner. Sources and player-level reasons are in `season.json`.


- `source/raw/s78-*.txt`: the official "Official Game Statistics" sheets, typed from images posted on X by @ompongski (the UAAP's
  statistician), @abscbnsports, @ImperiumDotPh (the stats provider) and one fan (game 28). Images: `source/images/`, post links:
  `source/new_images_posts.json`. Imported by `scripts/import_s76_s77_box_scores.py`; every column is checked against the printed Team and Totals lines.
- Site game ids are the official game numbers (1-56 eliminations, 57-58 Final Four, 59-61 Finals). Numbers printed on the sheets anchor the
  order; where the number is cropped off it follows the UAAP schedule.
- `source/raw/quarter_points.txt`: points by quarter for Finals Games 1 and 2 only, from the sheets posted after each quarter. Kevin Ferrer's 24 in
  the 3rd quarter of Game 2 is confirmed by a sheet for that quarter alone (`S78_Finals_G60-FEUvsUST_q3_only.jpg`).
- Every game is dated, so the season has 1st/2nd Round splits and streaks. Two overtimes in game 12, one in game 39 (from the sheets).

## Still missing

- Game 23 (ADMU 56-43 UP), 24 (UST 77-61 DLSU), 45 (FEU 82-69 ADU): only the halftime sheets were found (`*_halftime.jpg`, not imported). Dates and venues
  are from the schedule. With these three the season would be complete.

## Judgment calls

- Games 1, 16, 18 and 34 have the date or venue cropped off: dates from the posts, venues from the schedule and the other game that day.
- Games 37 (UE-UP) and 38 (FEU-DLSU) were postponed and played on November 18.
- Bench or coach fouls inside the printed total, kept on the Team line: UE 1 (game 1), ADU 2 (game 15), UP 1 (game 16), UP 2 (game 19), ADU 1 (game 25), UP 1 (game 25), FEU 1 (game 28), UP 1 (game 29), ADMU 1 (game 35), NU 1 (game 43), UP 1 (game 54), FEU 1 (game 60).
- Printed plus-minus totals that are not five times the margin, kept as printed: games 1, 3, 4, 5, 10, 11, 13, 15, 17, 18, 20, 22, 25, 26, 31, 33, 38, 39, 42, 44, 46, 47, 48, 55.
- Blocks made and blocks received that disagree between the teams, kept as printed: games 9, 13, 19, 25, 34, 39, 48.
- Team technical fouls (game, team, count): 1 (UE 5, UP 2); 2 (UST 1, ADU 1); 3 (NU 1); 4 (FEU 2); 7 (ADMU 1); 9 (UP 1); 11 (ADU 1); 12 (NU 1); 13 (ADMU 1); 14 (NU 1, UST 1); 15 (ADU 5); 16 (UP 4); 17 (UE 1); 19 (UP 2); 20 (ADMU 1); 21 (DLSU 1, UE 1); 25 (UP 3, ADU 4); 28 (FEU 2); 29 (UP 2, ADU 2); 31 (FEU 1, ADMU 1); 32 (DLSU 1); 33 (DLSU 1, UE 1); 34 (UP 1); 35 (ADMU 2, ADU 2); 37 (UE 2, UP 1); 38 (FEU 1, DLSU 1); 39 (ADU 1); 40 (ADMU 1, UST 1); 43 (NU 1); 47 (UST 1); 49 (ADU 1); 52 (DLSU 2, ADMU 1); 54 (UP 1); 56 (NU 1); 59 (FEU 1); 60 (FEU 2); 61 (UST 1).
- Foreign student-athletes: Ikeh, Sarr, Orizu, Aroga (as in Season 79) and Abdul (as in Season 77), and UP's Cheick Kone (confirmed by the owner, January 1, 2027).

## Names joined to the neighbouring seasons (same team and surname)

Same jersey as Season 77 or 79: Rodolfo = Jayjay Alejandro (NU, already joined in Season 77), Adven = Jess Diputado (NU #5), Joe = Allen Trinidad (FEU #4),
Manuel = Vince Tolentino (ADMU #5), Piero = Dominic Longa (UP #10; "Pio" in Season 82), JR = Rey Gallarza (UP #11), Enrique = Riq Caunan (UST #11),
Marvin = Dean Marvin Lee (UST #9). Other jersey: Andres = Paul Desiderio (UP #17; @pauldesiderio17's line matches the sheet), Matthew = Matt Nieto (ADMU #6, twin of Mike).
Spelling: Trater = Tratter (DLSU).

Transfers linked in `data/uaap_careers.json` (owner approved, January 1, 2027): Hubert Cani (ADMU to FEU), Jerie Pingoy (ADMU to ADU), Arvin Tolentino (ADMU to FEU),
John Apacible (ADMU to UE), Jordan Sta Ana (UE to UST), Cristian/Chris Garcia (ADU to UST), Gwayne/Gabrielle Capacio (ADMU to DLSU), Jose Carlo/Carlos Escalambre (ADU to UST).
The last three keep each season's printed first name.

Owner roster corrections (January 1, 2027): Hubert Cani was at Ateneo in Season 78 and transferred to FEU in Season 79. Anton Asistio and Thirdy Ravena were
relegated to Ateneo's Team B in Season 78. Kib Montalbo's Season 78 absence was not because of a torn ACL. Ateneo's Kris Porter is the older brother of
Kristian Porter, who later played at UST. John Apacible at UE is the same player who appeared for Ateneo in Seasons 77 and 78.

**Montalbo ACL conflict, left open:** the owner's correction above says Kib Montalbo's Season 78 absence was *not* because of a torn ACL,
but public reporting is explicit that he tore his ACL in DLSU's 2015 Filoil preseason game against UE and missed all of Season 78
([Rappler](https://rappler.com/sports/university/uaap/dlsu/144753-montalbo-acl-injury-blessing),
[Spin.ph](https://www.spin.ph/basketball/kib-montalbo-la-salle-roger-montalbo-university-of-the-east-2015-filoil-flying-v-hanes-premier-cup),
[SunStar](https://sunstar.com.ph/more-articles/montalbo-gets-collegiate-basketball-recognition),
[Manila Times](https://manilatimes.net/2016/09/26/sports/la-salles-montalbo-bags-pow-plum/288041)). The box scores confirm only that he has
zero Season 78 rows (he appears in S76, S77, S79 and S80). No injury reason is shown on his player page until the owner rules on the conflict.

Season 78 absence notes now appear on the player pages as `season_notes."78"` in the neighbouring season's `profile_overrides`:
Thirdy Ravena (academic ineligibility, relegated to Team B; [Rappler](https://rappler.com/sports/uaap/95399-thirdy-ravena-ineligible)),
Anton Asistio (sent down to Team B from the 16-man roster; [Rappler](https://rappler.com/sports/uaap/anton-asistio-team-b-to-champion-completes-ateneo-blue-eagles-journey))
and Clint Doliguez (left off the roster; listed among Ateneo's losses in the
[S78 preview](https://tiebreakertimes.com.ph/tbt/ateneo-blue-eagles-uaap-s78-starter-pack/34738)).

## Rookie years and the Seasons 76-80 rookie races

The Awards page rookie race for Seasons 76-80 uses the Year 1 rows of the Pinoy Basketball Miscellany season rosters (a 2025 transcription
with a YR column and previous school):
[S76](https://pinoybasketballmiscellany.blogspot.com/2025/07/uaap-season-76-mens-basketball-rosters.html),
[S77](https://pinoybasketballmiscellany.blogspot.com/2025/08/uaap-season-77-mens-basketball-rosters.html),
[S78](https://pinoybasketballmiscellany.blogspot.com/2025/09/uaap-season-78-mens-basketball-rosters.html),
[S79](https://pinoybasketballmiscellany.blogspot.com/2025/09/uaap-season-79-mens-basketball-rosters.html),
[S80](https://pinoybasketballmiscellany.blogspot.com/2025/09/uaap-season-80-mens-basketball-rosters.html). The year entries are in
`data/uaap_documented_years.json` and each season's `rookie_eligibility` block cites the same URL. Year 1 players matched to box-score ids:
S76 5 (only one is in the single uploaded regular-season game), S77 43, S78 49, S79 36, S80 24.

College transfers and returning players are not marked as rookies even where the roster prints YR 1: S76 Newsome and Perkins (US colleges)
and Rosario (TIP); S77 Sargent (Phoenix College) and Tratter (DeAnza); S78 Escalambre (trans from UP), Torralba (EAC/Texas-Pan American),
Trinidad (Orange Coast College), Ebona (CIT) and Arong (USPF); S79 Manganti (Maine-Presque Isle), Mbala (Southwestern residency) and Pate
(St. Benilde), plus Kyles Lao (prior S77 box score; the blog's S79 YR 1 is an error); S80 Tero, Santillan, Gonzales (St. Clare/UV),
Bartlett (NU), Manzo (UV), Ramirez (Humber College) and Gabe Capacio (the owner-approved Capacio career link puts him at Ateneo S76-78).
The official ROY ids resolve for S77 Arvin Tolentino, S78 Andrei Caracut, S79 Aljun Melecio and S80 Juan Gomez de Liano. S76 winner
Kyles Jefferson Lao has no Season 76 box-score row (all UP games are missing), so his award stays an unlinked official name and the S76
regular-season rookie race contains only Vince Tolentino; the other four S76 rookies on file (Montalbo, Reyes, Salem, Alejandro) are
playoff-only.

Not linked, for the owner to confirm:

- Another first name, same team and jersey: UP's Christopher (S78-79) / Angelo Vito (S77) #15, Christian (S78-79) / Dave Moralde (S77) #8, Henry (S77-78) / Renzar Asilum (S79) #14,
  UST's Sheak (S76-78) / Jon Sheriff (S79) #6. Season 76's Manuel Tolentino (ADMU #14) may be Vince Tolentino.

Season 78 was a score-only "published standings" season, converted on 2027-01-01 (old file: `source/published_season.json`). Do not run
`import_published_standings.py`; it would undo this.

## Game map

| Official no. = site game | Date | Game | Box score |
|---|---|---|---|
| 1 | 09/05/15 | UE 55, UP 62 | yes |
| 2 | 09/05/15 | ADU 64, UST 70 | yes |
| 3 | 09/06/15 | DLSU 67, NU 63 | yes |
| 4 | 09/06/15 | ADMU 64, FEU 88 | yes |
| 5 | 09/09/15 | DLSU 66, UP 71 | yes |
| 6 | 09/09/15 | FEU 71, UST 72 | yes |
| 7 | 09/12/15 | ADU 60, ADMU 84 | yes |
| 8 | 09/12/15 | NU 71, UE 76 | yes |
| 9 | 09/13/15 | UP 59, UST 67 | yes |
| 10 | 09/13/15 | DLSU 75, FEU 93 | yes |
| 11 | 09/16/15 | ADU 78, UE 89 | yes |
| 12 | 09/16/15 | ADMU 74, NU 70 (2OT) | yes |
| 13 | 09/19/15 | ADMU 77, UE 72 | yes |
| 14 | 09/19/15 | NU 55, UST 54 | yes |
| 15 | 09/20/15 | ADU 71, DLSU 88 | yes |
| 16 | 09/20/15 | FEU 75, UP 58 | yes |
| 17 | 09/23/15 | FEU 92, UE 81 | yes |
| 18 | 09/23/15 | ADU 54, NU 75 | yes |
| 19 | 09/26/15 | NU 68, UP 52 | yes |
| 20 | 09/26/15 | ADMU 58, UST 68 | yes |
| 21 | 09/27/15 | DLSU 71, UE 64 | yes |
| 22 | 09/27/15 | ADU 60, FEU 64 | yes |
| 23 | 09/30/15 | ADMU 56, UP 43 | halftime only |
| 24 | 09/30/15 | DLSU 61, UST 77 | halftime only |
| 25 | 10/04/15 | ADU 73, UP 68 | yes |
| 26 | 10/04/15 | ADMU 76, DLSU 80 | yes |
| 27 | 10/07/15 | UE 76, UST 83 | yes |
| 28 | 10/07/15 | FEU 61, NU 59 | yes |
| 29 | 10/10/15 | UP 89, ADU 84 | yes |
| 30 | 10/10/15 | UE 52, NU 47 | yes |
| 31 | 10/11/15 | FEU 66, ADMU 61 | yes |
| 32 | 10/11/15 | UST 81, DLSU 79 | yes |
| 33 | 10/14/15 | UE 64, DLSU 72 | yes |
| 34 | 10/14/15 | UP 57, FEU 68 | yes |
| 35 | 10/17/15 | ADMU 87, ADU 72 | yes |
| 36 | 10/17/15 | UST 65, NU 57 | yes |
| 37 | 11/18/15 | UP 67, UE 79 | yes |
| 38 | 11/18/15 | FEU 71, DLSU 68 | yes |
| 39 | 10/21/15 | NU 85, ADU 79 (OT) | yes |
| 40 | 10/21/15 | UST 74, ADMU 80 | yes |
| 41 | 10/24/15 | DLSU 74, ADU 75 | yes |
| 42 | 10/24/15 | UE 67, FEU 71 | yes |
| 43 | 10/25/15 | NU 59, ADMU 68 | yes |
| 44 | 10/25/15 | UST 83, UP 76 | yes |
| 45 | 10/28/15 | FEU 82, ADU 69 | halftime only |
| 46 | 10/28/15 | NU 81, DLSU 73 | yes |
| 47 | 11/04/15 | UST 77, UE 91 | yes |
| 48 | 11/04/15 | UP 65, ADMU 74 | yes |
| 49 | 11/07/15 | UE 71, ADU 74 | yes |
| 50 | 11/07/15 | UST 85, FEU 76 | yes |
| 51 | 11/08/15 | UP 69, NU 75 | yes |
| 52 | 11/08/15 | DLSU 62, ADMU 73 | yes |
| 53 | 11/11/15 | UST 78, ADU 63 | yes |
| 54 | 11/11/15 | UP 68, DLSU 72 | yes |
| 55 | 11/14/15 | UE 74, ADMU 69 | yes |
| 56 | 11/14/15 | NU 70, FEU 68 | yes |
| 57 | 11/21/15 | FEU 76, ADMU 74 | yes |
| 58 | 11/22/15 | UST 64, NU 55 | yes |
| 59 | 11/25/15 | UST 64, FEU 75 | yes |
| 60 | 11/28/15 | UST 62, FEU 56 | yes |
| 61 | 12/02/15 | UST 62, FEU 67 | yes |
