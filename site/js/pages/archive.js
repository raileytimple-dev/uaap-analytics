// Source archive: original posts and images behind historical seasons.

// ---------- source archive ----------

const ARCHIVE_ROOT = "assets/uaap-archive/";
let archiveData;
let archiveRequest;
const hasSourceArchive = (data) => data?.meta.league === "UAAP" && data.meta.division === "Men's";

function loadArchive(data = DATA) {
  if (!hasSourceArchive(data)) return Promise.resolve();
  if (!archiveRequest) {
    const files = ["media-index.json", "season-79-posts.json", "season-80-results.json"];
    archiveRequest = Promise.all(files.map((file) => fetch(ARCHIVE_ROOT + file)
      .then((response) => {
        if (!response.ok) throw new Error(`${file}: HTTP ${response.status}`);
        return response.json();
      })))
      .then(([media, ...seasons]) => {
        archiveData = { ...media, seasons: Object.fromEntries(seasons.map((data) => [data.season, data])) };
      })
      .catch(() => { archiveRequest = undefined; });
  }
  return archiveRequest;
}

const sourceFile = (file, label) => `<a href="${ARCHIVE_ROOT}${esc(file)}">${esc(label)}</a>`;
const sourcePost = (url, label = "Source post") => `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(label)}</a>`;

function archiveSeasonPosts({ season, account, results, standings, awards = [], updates = [] }, view) {
  const dateCol = { key: "date", label: "Date", left: true };
  const sourceCol = { key: "source", label: "Source", render: (row) => sourcePost(row.post_url, "Post") };
  const resultCols = [
    dateCol,
    { key: "result", label: "Final score", left: true, render: (row) =>
      `<span class="match-score">${archiveTeam(row.winner)} <strong>${esc(row.winner_score)}–${esc(row.loser_score)}</strong> ${archiveTeam(row.loser)}</span>` },
    { key: "round", label: "Stage", left: true, render: (row) => esc(row.round || "Regular season") },
    sourceCol,
  ];
  const teams = ["ADMU", "ADU", "DLSU", "FEU", "NU", "UE", "UP", "UST"];
  const standingsCols = [
    dateCol,
    ...teams.map((team) => ({ key: team, label: team, render: (row) => esc(row.records[team]) })),
    sourceCol,
  ];
  const awardCols = [
    { key: "award", label: "Award", left: true },
    { key: "recipient", label: "Recipient", left: true },
    sourceCol,
  ];
  const updateCols = [dateCol, { key: "summary", label: "Update", left: true }, sourceCol];
  const options = (label) => ({ sortable: false, scrollLabel: `Season ${season} ${label}` });
  if (view === "results") return `<p class="muted small">Final scores posted by ${sourcePost(account, "@UAAP_Season80")}.</p>
    ${table(`archive-${season}-results`, resultCols, results, options("posted game results"))}`;
  if (view === "standings") {
    const latest = standings[0];
    const records = Object.entries(latest.records).map(([team, record]) => {
      const [w, l] = record.split("-").map(Number);
      return { team, w, l, pct: w / (w + l) };
    });
    const recordCols = [
      { key: "team", label: "Team", left: true, render: (row) => archiveTeam(row.team) },
      { key: "w", label: "W" },
      { key: "l", label: "L" },
      { key: "pct", label: "PCT", render: (row) => Number.isFinite(row.pct) ? row.pct.toFixed(3).replace(/^0/, "") : "—" },
    ];
    return `<p class="muted small">Latest archived standings · ${esc(latest.date)} · ${sourcePost(latest.post_url)}</p>
      ${table(`archive-${season}-latest-standings`, recordCols, records, options("latest archived standings"))}
      <h2>Standings by date</h2>
      ${table(`archive-${season}-standings`, standingsCols, standings, options("posted standings updates"))}`;
  }
  if (view === "awards") return table(`archive-${season}-awards`, awardCols, awards, options("posted awards"));
  return table(`archive-${season}-updates`, updateCols, updates, options("other basketball updates"));
}

function archiveTeam(code) {
  return `<span class="team-label" data-team="${esc(code)}">${teamLogo(code)}<span>${esc(code)}</span></span>`;
}

function archiveNav(items, active, label) {
  return `<nav class="stage-bar archive-nav" aria-label="${label}">${items.map(([id, text, url]) =>
    `<a href="${url}"${id === active ? ' class="active" aria-current="page"' : ""}>${text}</a>`).join("")}</nav>`;
}

function pageArchive(requestedSeason, requestedView) {
  if (!hasSourceArchive(DATA)) return `<h1>${esc(DATA.meta.league)} ${esc(DATA.meta.division)} Archive</h1>
    <p class="muted">No archive content is available for this tournament yet.</p>`;
  const archive = archiveData;
  if (!archive) return `<h1>UAAP Stats Archive</h1><p>The archive could not be loaded. Reload the page to try again.</p>`;
  const dashboardSeasons = SEASONS.filter((row) => row.league === "UAAP" && row.division === "Men's" && row.number < 84).map((row) => row.number);
  const seasons = [...new Set([...archive.images.map((row) => row.season), ...dashboardSeasons, 76, 79, 80, 81, 82])].sort((a, b) => b - a);
  const season = seasons.includes(Number(requestedSeason)) ? Number(requestedSeason) : seasons[0];
  const posts = archive.seasons[season];
  const views = [["media", "Box scores & media"]];
  if (posts?.results.length) views.push(["results", "Game results"]);
  if (posts?.standings.length) views.push(["standings", "Standings"]);
  if (posts?.awards?.length) views.push(["awards", "Awards"]);
  if (posts?.updates?.length) views.push(["updates", "Updates"]);
  const [view, title] = views.find(([id]) => id === requestedView) || views[0];
  const url = (year, tab = "") => href(`archive/${year}${tab ? "/" + tab : ""}`);
  const seasonNav = archiveNav(seasons.map((year) => [year, seasonLabel(year), url(year, view)]), season, "Archive season");
  const viewNav = views.length > 1 ? archiveNav(views.map(([id, name]) => [id, name, url(season, id)]), view, "Archive section") : "";
  const cols = [
    { key: "date", label: "Date", left: true },
    { key: "title", label: "Matchup or topic", left: true },
    { key: "type", label: "Format", left: true },
    { key: "links", label: "Sources", left: true, render: (row) =>
      `${sourceFile(row.image_file, "Image")} · ${sourcePost(row.post_url, "Post")}` },
  ];
  const content = view === "media"
    ? table("archive-" + season, cols, archive.images.filter((row) => row.season === season).reverse(),
      { sortable: false, scrollLabel: `Season ${season} source images` })
    : archiveSeasonPosts(posts, view);
  return `<section class="standings-header" aria-labelledby="archive-title">
      <div class="standings-heading"><p>UAAP Men's Basketball Archive · ${seasonLabel(season)}</p><h1 id="archive-title">${title}</h1></div>
    </section>
    <div class="filters">${seasonNav}${viewNav}</div>
    ${dashboardSeasons.includes(season) || [76, 79, 80, 81, 82].includes(season) ? `<section class="card limited-note"><div><strong>Explore ${seasonLabel(season)}</strong><p>Browse standings, playoffs, awards and teams in the full season layout. Player box scores, complete rosters and SP breakdowns remain to be added where unavailable.</p><a class="chip-link" href="${href("standings", "season", String(season))}">Open season ${icon("chevron-right")}</a></div></section>` : ""}
    ${content}
    <p class="small muted">${sourceFile("media-index.json", "Media index")} ·
      ${sourceFile("season-79-posts.json", "Season 79 post data")} ·
      ${sourceFile("season-80-results.json", "Season 80 results and standings data")} ·
      ${sourceFile("historical-media-posts.json", "Historical post data")}</p>`;
}
