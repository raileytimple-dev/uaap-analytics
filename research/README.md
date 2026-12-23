# Research material

Raw sources gathered while building the datasets. Nothing on the website reads this folder directly;
the site publishes its own curated copy under `site/assets/uaap-archive/`.

## twitter/

Posts from public X/Twitter accounts used to verify scores, standings, awards and box scores.

| Path | What it is |
| --- | --- |
| `twitter/posts.json` | **Start here.** One row per post from every file below, deduplicated, with a consistent shape: `post_id`, `account`, `url`, `date` (Asia/Manila), `season`, `kinds`, `text`, `game` (teams and score), `media` (remote URL and local file), `verified_from`, `found_in` (source files). Generated; do not edit. |
| `twitter/ompongski/` | Posts by @ompongski, a UAAP statistician account. His official game-statistics sheets supply Season 81's La Salle elimination box scores (`data/s81/source/ompongski_official_sheets.csv`), and his Season 89 summary confirms the site's calculated SP. Contents: box-score and standings images (`media/`), the Season 89 statistical summary PDF and its extracted Statistical Points, and hand-verified stat extracts. |
| `twitter/uaap_season80/` | Posts by @UAAP_Season80 covering Seasons 79–80 results, standings and updates. |

After adding or correcting any source file, regenerate the catalog:

```powershell
python scripts/build_twitter_catalog.py
```

Source files keep their original layouts so earlier imports stay reproducible. Images named by post ID
(for example `media/2128051978278424596.jpg`) are full box-score sheets saved from that post.

## uaap-player-verification/

Roster, birth-date and reserve audits for UAAP Seasons 84–89, with the scripts that produced them. The
resulting workbooks are in `reports/uaap-player-verification/`.
