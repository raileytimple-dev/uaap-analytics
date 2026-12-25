// Sources: the official stat sheets behind box scores transcribed from images.

let sourceSheets;
let sourceSheetsRequest;

function loadSourceSheets() {
  if (!sourceSheetsRequest) {
    sourceSheetsRequest = fetch("data/source-sheets.json")
      .then((response) => {
        if (!response.ok) throw new Error(`source-sheets.json: HTTP ${response.status}`);
        return response.json();
      })
      .then((sheets) => { sourceSheets = sheets; })
      .catch(() => { sourceSheetsRequest = undefined; });
  }
  return sourceSheetsRequest;
}

const SHEET_LABELS = { box_score: "Official sheet", quarter_scoring: "Scoring by quarter" };

// Links to a game's sheet images, for the box score page.
function sourceSheetLinks(game) {
  if (!game.source_sheets?.length) return "";
  const links = game.source_sheets.map((image) =>
    `<a href="${esc(image.file)}" target="_blank" rel="noopener">${esc(SHEET_LABELS[image.kind] || "Image")}</a>`);
  const post = game.source_sheets[0].post_url;
  return `<p class="muted small source-sheet-links">${icon("archive")}Source: ${links.join(" · ")}
    · <a href="${esc(post)}" target="_blank" rel="noopener">Post on X</a></p>`;
}

function pageSources() {
  if (!sourceSheets) return `<h1>Sources</h1><p>The source list could not be loaded. Reload the page to try again.</p>`;
  const cols = [
    { key: "date", label: "Date", left: true, render: (row) => esc(formatSourceDate(row.date)) },
    { key: "matchup", label: "Game", left: true, render: (row) =>
      `<a href="${href("game/" + row.game_id, "season", String(row.season))}">${esc(row.matchup.replace("-", "–"))}</a>` },
    { key: "images", label: "Images", left: true, render: (row) => row.images.map((image) =>
      `<a href="${esc(image.file)}" target="_blank" rel="noopener">${esc(SHEET_LABELS[image.kind] || "Image")}</a>`).join(" · ") },
    { key: "post", label: "Post", left: true, render: (row) =>
      `<a href="${esc(row.images[0].post_url)}" target="_blank" rel="noopener">X</a>` },
  ];
  const seasons = [...new Set(sourceSheets.map((row) => row.season))].sort((a, b) => b - a);
  const sections = seasons.map((season) => {
    const rows = sourceSheets.filter((row) => row.season === season);
    return `<h2>${esc(seasonLabel(season))} <span class="muted small">${rows.length} ${rows.length === 1 ? "game" : "games"}</span></h2>
      ${table(`sources-${season}`, cols, rows, { sortable: false, scrollLabel: `Season ${season} official sheets` })}`;
  }).join("");
  return `<section class="standings-header" aria-labelledby="sources-title">
      <div class="standings-heading"><p>UAAP Men's Basketball</p><h1 id="sources-title">Sources</h1></div>
    </section>
    <p class="muted">Official UAAP game-statistics sheets posted on X by
      <a href="https://x.com/ompongski" target="_blank" rel="noopener">@ompongski</a>. The Season 80 and 81 box scores
      for these games were transcribed from them and checked against the printed totals. Each box score links back
      to its sheet.</p>
    ${sections}`;
}

function formatSourceDate(iso) {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}
