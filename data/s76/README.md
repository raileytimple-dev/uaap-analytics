# UAAP Season 76 box scores

Eight of 63 games have a box score: official game 36 (site game 51), the No. 2 seed playoff (57), the three Final Four games (58-60)
and the three Finals games (61-63). They come from official UAAP "Official Game Statistics" sheets (the owner's screenshots, and
@ompongski's posts in `source/images/`, links in `source/new_images_posts.json`), typed in `source/raw/` and imported by
`scripts/import_s76_s77_box_scores.py`. Site ids 1-56 are not official numbers; 57-63 are.

- Quarter points: games 60-63 (`source/raw/quarter_points.txt`). Those games also have plus-minus, from the same pages. No quarters page for 51, 57-59.
- Printed as is: Ateneo's Totals on sheet 36 are one higher than its rows in rebounds and fouls; in game 62 the plus-minus columns add up to
  +40 and -40 for a 7-point game (35 expected).
- `s76-gadu-admu` and `s76-overall rank` (in `data/s76/`) are Season 77 pages.
- Team technical fouls in Finals Game 1: none. These sheets have no dunk count.

## Dates

Only games with a sheet carry a printed date. The others (`SCHEDULED` in the importer):
- 2nd round: the UAAP schedule of August 5, 2013 (`source/images/S76_R2_schedule.jpg`). Its August 21 games were postponed (Typhoon Maring, per
  Wikipedia's 2013 UST team page): UST-Ateneo (sheet 36) and UE-UP were both played on September 18 at Araneta (Inquirer, September 19, 2013, "yesterday").
- 1st round: the schedule published by Rappler (June 29-July 28; July 17 from MyKiru's copy), read through search excerpts because the sites refuse automated reading.
- Checks: on this calendar every team's order of opponents, results and overtimes (112 team-games) equals the round-by-round table on
  Wikipedia's Season 76 page, and Wikipedia's 2013 UST and FEU team pages give the same dates for their 26 games. Wikipedia's FEU page puts the
  September 1 UST game at MOA; the UAAP schedule and the UST page say Araneta, which is used.
- Games 39 (UE-FEU) and 53 (UST-FEU) went to two overtimes; the site marks them "OT".

| Site game | Date | Venue | Game | Box score |
|---|---|---|---|---|
| 21 | 06/29/13 | MOA | DLSU 58, UST 63 (OT) |  |
| 26 | 06/29/13 | MOA | FEU 89, UE 78 |  |
| 6 | 06/30/13 | MOA | ADU 79, UP 67 |  |
| 11 | 06/30/13 | MOA | ADMU 54, NU 64 |  |
| 10 | 07/03/13 | MOA | ADMU 75, FEU 79 (OT) |  |
| 20 | 07/03/13 | MOA | DLSU 96, UP 84 |  |
| 7 | 07/06/13 | Araneta | ADU 62, UST 67 |  |
| 33 | 07/06/13 | Araneta | NU 67, UE 71 |  |
| 9 | 07/07/13 | MOA | ADMU 73, DLSU 82 |  |
| 27 | 07/07/13 | MOA | FEU 75, UP 57 |  |
| 5 | 07/10/13 | Araneta | ADU 78, UE 71 |  |
| 35 | 07/10/13 | Araneta | NU 71, UST 67 |  |
| 17 | 07/13/13 | MOA | DLSU 79, FEU 83 (OT) |  |
| 42 | 07/13/13 | MOA | UE 77, UST 88 |  |
| 1 | 07/14/13 | MOA | ADU 59, ADMU 71 |  |
| 34 | 07/14/13 | MOA | NU 74, UP 60 |  |
| 12 | 07/17/13 | MOA | ADMU 68, UE 72 |  |
| 25 | 07/17/13 | MOA | FEU 87, NU 83 |  |
| 4 | 07/20/13 | MOA | ADU 68, NU 66 |  |
| 19 | 07/20/13 | MOA | DLSU 83, UE 85 |  |
| 13 | 07/21/13 | MOA | ADMU 72, UP 64 |  |
| 28 | 07/21/13 | MOA | FEU 77, UST 67 |  |
| 2 | 07/24/13 | Araneta | ADU 67, DLSU 70 |  |
| 49 | 07/24/13 | Araneta | UP 69, UST 79 |  |
| 14 | 07/27/13 | Araneta | ADMU 61, UST 57 |  |
| 41 | 07/27/13 | Araneta | UE 62, UP 57 |  |
| 3 | 07/28/13 | Araneta | ADU 71, FEU 74 |  |
| 18 | 07/28/13 | Araneta | DLSU 56, NU 63 |  |
| 15 | 08/14/13 | Araneta | DLSU 70, ADU 69 (OT) |  |
| 32 | 08/14/13 | Araneta | NU 59, FEU 58 |  |
| 44 | 08/15/13 | Araneta | UP 59, ADMU 67 |  |
| 55 | 08/15/13 | Araneta | UST 67, UE 68 |  |
| 24 | 08/18/13 | MOA | FEU 66, DLSU 75 |  |
| 29 | 08/18/13 | MOA | NU 80, ADU 48 |  |
| 45 | 08/24/13 | Araneta | UP 63, DLSU 85 |  |
| 54 | 08/24/13 | Araneta | UST 61, NU 75 |  |
| 8 | 08/25/13 | Araneta | ADMU 79, ADU 66 |  |
| 39 | 08/25/13 | Araneta | UE 94, FEU 98 (OT) |  |
| 23 | 08/28/13 | Araneta | FEU 73, ADMU 92 |  |
| 50 | 08/28/13 | Araneta | UST 80, ADU 67 |  |
| 40 | 08/31/13 | Araneta | UE 73, NU 81 |  |
| 43 | 08/31/13 | Araneta | UP 53, ADU 67 |  |
| 16 | 09/01/13 | Araneta | DLSU 66, ADMU 64 |  |
| 53 | 09/01/13 | Araneta | UST 79, FEU 78 (OT) |  |
| 38 | 09/04/13 | Araneta | UE 65, DLSU 75 (OT) |  |
| 47 | 09/04/13 | Araneta | UP 62, NU 79 |  |
| 22 | 09/07/13 | MOA | FEU 92, ADU 80 |  |
| 56 | 09/07/13 | MOA | UST 63, UP 39 |  |
| 31 | 09/08/13 | MOA | NU 55, DLSU 57 |  |
| 37 | 09/08/13 | MOA | UE 72, ADMU 77 |  |
| 30 | 09/11/13 | MOA | NU 70, ADMU 65 |  |
| 46 | 09/11/13 | MOA | UP 69, FEU 87 |  |
| 36 | 09/14/13 | MOA | UE 77, ADU 60 |  |
| 52 | 09/14/13 | MOA | UST 64, DLSU 69 |  |
| 48 | 09/18/13 | Araneta | UP 73, UE 76 |  |
| 51 | 09/18/13 | Araneta | UST 82, ADMU 74 | yes |
| 57 | 09/21/13 | MOA | DLSU 74, FEU 69 | yes |
| 58 | 09/22/13 | Araneta | NU 62, UST 71 | yes |
| 59 | 09/25/13 | MOA | DLSU 71, FEU 68 | yes |
| 60 | 09/28/13 | MOA | NU 69, UST 76 | yes |
| 61 | 10/02/13 | Araneta | DLSU 72, UST 73 | yes |
| 62 | 10/05/13 | Araneta | DLSU 77, UST 70 | yes |
| 63 | 10/12/13 | MOA | DLSU 71, UST 69 (OT) | yes |
