let DATA = null;          // the season being shown (data/s<season>.json)
let SEASONS = [];         // data/seasons.json, newest first
const seasonCache = {};
const app = document.getElementById("app");
const loadingMarkup = app.innerHTML;

// ---------- helpers ----------

const STAGE_IDS = ["r1", "r2", "season", "playoffs"];
const stageIds = () => DATA.meta.stages.map((s) => s.id);
const gameInStage = (game, stage) => stage === "season"
  ? game.stage === "r1" || game.stage === "r2" : game.stage === stage;
const PREDICTOR_SEASON = "89"; // the interactive Final Four predictor is for Season 89
const SEASON_85_COACHES = {
  ADMU: { name: "Tab Baldwin" },
  ADU: { name: "Nash Racela" },
  DLSU: { name: "Derrick Pumaren" },
  FEU: { name: "Olsen Racela" },
  NU: { name: "Jeff Napa" },
  UE: { name: "Jack Santiago" },
  UP: { name: "Goldwin Monteverde" },
  UST: { name: "Bal David" },
};
const SEASON_86_COACHES = {
  ...SEASON_85_COACHES,
  DLSU: { name: "Topex Robinson" },
  FEU: { name: "Denok Miranda" },
  UST: { name: "Pido Jarencio" },
};
const SEASON_87_COACHES = {
  ...SEASON_86_COACHES,
  FEU: { name: "Sean Chambers" },
};
const TEAM_COACHES = {
  84: {
    ...SEASON_85_COACHES,
    UE: {
      name: "Jamike Jarin", label: "Acting head coach (final ten games)",
      previous: { name: "Jack Santiago", label: "Head coach (first four games)", gameIds: [3, 5, 12, 16] },
    },
    UST: { name: "Jinino Manansala", interim: true },
  },
  85: SEASON_85_COACHES,
  86: SEASON_86_COACHES,
  87: SEASON_87_COACHES,
  88: {
    ...SEASON_87_COACHES,
    UE: { name: "Chris Gavina", acting: {
      name: "RJ Argamino", label: "Acting head coach (four games)", gameIds: [27, 31, 36, 39],
    } },
  },
  89: {
    ...SEASON_87_COACHES,
    ADMU: { name: "Louie Alas", interim: true },
    UE: {
      name: "Paolo Hubalde", interim: true,
      previous: { name: "Chris Gavina", label: "Head coach (first two games)", gameIds: [4, 6] },
    },
  },
};
const LEADER_CATS = ["sp", "pts", "reb", "ast", "stl", "blk", "tov", "pf", "plus_minus", "min",
  "fg_pct", "fgm", "fga", "fg3_pct", "fg3m", "fg3a", "ft_pct", "ftm", "fta"];
const PCT_SUPPORT = { fg_pct: ["fgm", "fga"], fg3_pct: ["fg3m", "fg3a"], ft_pct: ["ftm", "fta"] };

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const num = (v, d = 1) => (v === null || v === undefined ? "—" : Number(v).toFixed(d));
const signed = (v) => (v === null || v === undefined ? "—" : (v > 0 ? "+" : "") + Number(v).toFixed(1));
const rankTag = (r) => (r ? `<span class="rank ${r <= 3 ? "top" : ""}">#${r}</span>` : "");
const stageLabel = (id) => (DATA.meta.stages.find((s) => s.id === id) || {}).label || id;
// league facts for the tournament on screen (UAAP men's, or NCAA men's / juniors')
const isNcaa = () => DATA.meta.league === "NCAA";
const isJuniors = () => DATA.meta.division === "Juniors'";
const seasonName = () => isNcaa() ? `NCAA Season ${DATA.meta.season}${isJuniors() ? " Juniors" : ""}` : `Season ${DATA.meta.season}`;
const fsaEra = () => DATA.meta.fsa_era !== false; // the NCAA has no foreign student-athletes
const playoffLabel = () => DATA.meta.playoff_label || "Final Four";
// the MVP rating: UAAP Statistical Points (SP) or NCAA Player Average Value (PAV)
const RT = () => DATA.meta.rating || { key: "sp", label: "SP", name: "Statistical Points", decimals: 3 };
const rtNum = (v) => num(v, RT().decimals);
const rtPlural = () => RT().label + "s";
const teamName = (code) => DATA.teams[code] || code;
const playerDisplayName = (id, name, data = DATA) => data?.player_display_names?.[id] ?? name;
const playerLabel = (p) => playerDisplayName(p.id, p.player);
const playerLink = (p) => `<a href="${href("player/" + encodeURIComponent(p.id))}">${esc(playerLabel(p))}</a>`
  + (p.fsa ? '<span class="badge" title="Foreign Student-Athlete">FSA</span>' : "");
const icon = (name, cls = "") => `<svg class="icon${cls ? " " + cls : ""}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const teamLogoUrl = (code) => `assets/team-logos/${esc(code.toLowerCase())}.png`;
const teamLogo = (code, className = "team-logo") =>
  `<img class="${className}" src="${teamLogoUrl(code)}" alt="" decoding="async">`;

function teamLink(code, { full = false } = {}) {
  if (!Object.hasOwn(DATA.teams, code)) return esc(code);
  const name = teamName(code);
  return `<a class="team-label${full ? " team-label-full" : ""}" data-team="${esc(code)}"
    href="${href("team/" + code)}"${full ? "" : ` title="${esc(name)}" aria-label="${esc(code + " · " + name)}"`}>
    ${teamLogo(code)}<span>${esc(full ? name : code)}</span></a>`;
}

function boxScoreLink(gameId, score, won, matchup) {
  const url = href("game/" + encodeURIComponent(gameId));
  return `<a class="box-score-link ${won ? "win" : "loss"}" href="${url}"
    aria-label="${esc(`${matchup}, ${score}. View box score`)}" title="View box score">${esc(score)}</a>`;
}

function teamScore(code, opponent, score, won, gameId) {
  return `<span class="match-score">${teamLink(code)}${boxScoreLink(gameId, score, won, `${code} vs. ${opponent}`)}</span>`;
}

function parseHash() {
  const raw = location.hash.replace(/^#\/?/, "");
  const [path, query] = raw.split("?");
  const params = new URLSearchParams(query || "");
  let season = params.get("season") || "";
  if (!SEASONS.some((x) => x.season === season)) season = SEASONS[0]?.season;
  let stage = params.get("stage");
  if (!STAGE_IDS.includes(stage)) stage = "season";
  if (DATA && DATA.meta.key === season && !stageIds().includes(stage)) stage = "season";
  return { parts: path.split("/").filter(Boolean), stage, season, params };
}

let current = parseHash();

// build a link that keeps the current season and stage
function href(path, stage = current.stage, season = current.season) {
  return `#/${path}?season=${season}&stage=${stage}`;
}

function setStage(stage) {
  location.hash = href(current.parts.join("/"), stage);
}

// ---------- sortable table ----------

const sortState = {}; // tableId -> {key, dir}

function sortRows(rows, cols, tableId, defaultKey) {
  const st = sortState[tableId] || { key: defaultKey, dir: -1 };
  const col = cols.find((c) => c.key === st.key);
  if (!col) return rows;
  const get = col.sortValue || col.value || ((r) => r[col.key]);
  return [...rows].sort((a, b) => {
    const va = get(a), vb = get(b);
    if (va === null || va === undefined) return 1;
    if (vb === null || vb === undefined) return -1;
    // dir -1 = first click: high-to-low for numbers, A-to-Z for text
    if (typeof va === "string") return st.dir === -1 ? va.localeCompare(vb) : vb.localeCompare(va);
    return st.dir === -1 ? vb - va : va - vb;
  });
}

function table(tableId, cols, rows, {
  defaultKey = null, sortable = true, compact = false, scrollLabel = "",
  empty = "No games in this stage yet.", rowClass = null,
} = {}) {
  if (!sortState[tableId] && defaultKey) sortState[tableId] = { key: defaultKey, dir: -1 };
  const st = sortState[tableId] || { key: null, dir: -1 };
  const sorted = sortable && defaultKey ? sortRows(rows, cols, tableId, defaultKey) : rows;
  const head = cols.map((c) => {
    const canSort = sortable && c.sort !== false;
    const selected = canSort && st.key === c.key;
    const cls = [c.left ? "left" : "", c.sticky ? "table-sticky" : "", selected ? "sorted" : ""].join(" ");
    const isText = sorted.length && typeof (c.sortValue || c.value || ((r) => r[c.key]))(sorted[0]) === "string";
    const ascending = isText ? st.dir === -1 : st.dir === 1;
    const ariaSort = selected ? ` aria-sort="${ascending ? "ascending" : "descending"}"` : "";
    const arrow = selected ? icon(ascending ? "up" : "down", "sort-icon") : icon("sort", "sort-icon sort-idle");
    const label = canSort ? `<button type="button" class="table-sort" data-sort="${tableId}:${c.key}">${c.label}${arrow}</button>` : c.label;
    return `<th scope="col" class="${cls}"${ariaSort} title="${esc(c.title || "")}">${label}</th>`;
  }).join("");
  const body = sorted.map((r, i) => `<tr${rowClass && rowClass(r) ? ` class="${rowClass(r)}"` : ""}>` + cols.map((c) => {
    const html = c.render ? c.render(r, i) : esc(r[c.key] ?? "—");
    return `<td class="${[c.left ? "left" : "", c.sticky ? "table-sticky" : "", c.key === st.key ? "stat-selected" : ""].join(" ")}">${html}</td>`;
  }).join("") + "</tr>").join("");
  const region = scrollLabel ? ` tabindex="0" role="region" aria-label="${esc(scrollLabel)}"` : "";
  return `<div class="table-wrap${compact ? " table-compact" : ""}"${region}><table><thead><tr>${head}</tr></thead><tbody>${body ||
    `<tr><td class="left muted" colspan="${cols.length}">${esc(empty)}</td></tr>`}</tbody></table></div>`;
}

// numeric column that shows the value with its league rank underneath
function statCol(key, label, { d = 1, rank = true, title = "", fmt = null } = {}) {
  return {
    key, label, title,
    render: (r) => (fmt ? fmt(r[key]) : num(r[key], d)) + (rank && r.ranks ? rankTag(r.ranks[key]) : ""),
  };
}

app.addEventListener("click", (e) => {
  const pick = e.target.closest("[data-pick]");
  if (pick && document.activeElement === pick) pendingPickFocus = pick.dataset.pick;
  const button = e.target.closest("[data-sort]");
  if (button) {
    const focused = document.activeElement === button;
    const scrollLeft = button.closest(".table-wrap").scrollLeft;
    const [tableId, key] = button.dataset.sort.split(":");
    const st = sortState[tableId];
    sortState[tableId] = st && st.key === key ? { key, dir: -st.dir } : { key, dir: -1 };
    render();
    const next = app.querySelector(`[data-sort="${button.dataset.sort}"]`);
    if (next) {
      next.closest(".table-wrap").scrollLeft = scrollLeft;
      if (focused) next.focus({ preventScroll: true });
    }
  }
});

// ---------- stage bar ----------

function renderStageBar() {
  const bar = document.getElementById("stage-bar");
  bar.innerHTML = DATA.meta.stages.map((s) =>
    `<button type="button" class="${s.id === current.stage ? "active" : ""}" aria-pressed="${s.id === current.stage}" data-stage="${s.id}">${s.label}</button>`).join("");
  bar.querySelectorAll("button").forEach((b) => (b.onclick = () => setStage(b.dataset.stage)));
}

// ---------- pages ----------

function standingsHeader(latest) {
  const league = DATA.meta.league || "UAAP";
  const title = `${stageLabel(current.stage)} Standings`;
  const matchup = latest ? `${teamName(latest.team_a)} ${latest.score_a}, ${teamName(latest.team_b)} ${latest.score_b}. View box score.` : "";
  return `<section class="standings-header" aria-labelledby="standings-title">
    <div class="standings-heading">
      <p>${esc(league)} · Season ${esc(DATA.meta.season)}${isJuniors() ? " · Juniors" : ""}</p>
      <h1 id="standings-title">${esc(title)}</h1>
    </div>
    ${latest ? `<a class="latest-score" href="${href("game/" + latest.game_id)}" aria-label="${esc(matchup)}">
      <span class="latest-score-label">Latest result ${icon("chevron-right")}</span>
      <span class="latest-score-teams">
        <span>${teamLogo(latest.team_a)}${esc(latest.team_a)}</span>
        <strong>${esc(latest.score_a)}<small>–</small>${esc(latest.score_b)}</strong>
        <span>${teamLogo(latest.team_b)}${esc(latest.team_b)}</span>
      </span>
    </a>` : ""}
  </section>`;
}

function pageStandings() {
  const st = DATA.stages[current.stage];
  const cols = [
    { key: "rank", label: "#", sort: false },
    { key: "team", label: "Team", left: true, sort: false,
      render: (r) => teamLink(r.team, { full: true }) },
    { key: "w", label: "W", sort: false },
    { key: "l", label: "L", sort: false },
    { key: "pct", label: "PCT", sort: false, render: (r) => r.pct.toFixed(3).replace(/^0/, "") },
    { key: "gb", label: "GB", sort: false },
  ];
  if (current.stage === "season" && stageIds().includes("r1")) {
    const rec = (sid, team) => {
      const r = DATA.stages[sid].standings.find((x) => x.team === team);
      return r ? `${r.w}-${r.l}` : "—";
    };
    cols.push({ key: "r1rec", label: "1st Rd", sort: false, render: (r) => rec("r1", r.team) });
    cols.push({ key: "r2rec", label: "2nd Rd", sort: false, render: (r) => rec("r2", r.team) });
  }
  cols.push(
    { key: "pf", label: "PPG", sort: false, render: (r) => num(r.pf) },
    { key: "pa", label: "OPP PPG", sort: false, render: (r) => num(r.pa) },
    { key: "diff", label: "DIFF", sort: false, render: (r) => signed(r.diff) },
    { key: "streak", label: "Streak", sort: false,
      render: (r) => `<span class="${r.streak[0] === "W" ? "win" : "loss"}">${r.streak}</span>` },
  );

  const games = DATA.games.filter((g) => gameInStage(g, current.stage))
    .slice().reverse();
  const gameRows = games.map((g) => {
    const aWin = g.score_a > g.score_b;
    return `<tr><td class="left">${g.date ? esc(g.date) : '<span class="muted" title="Date not available">—</span>'}</td>
      <td class="left">${teamScore(g.team_a, g.team_b, g.score_a, aWin, g.game_id)}${g.ot ? ' <span class="small muted" title="Overtime">OT</span>' : ""}</td>
      <td class="left">${teamScore(g.team_b, g.team_a, g.score_b, !aWin, g.game_id)}</td>
      <td class="left muted">${esc(g.venue)}</td>
      <td class="left muted">${esc(g.round || stageLabel(g.stage))}</td></tr>`;
  }).join("");

  if (current.stage === "playoffs") {
    return `
      <h1>${esc(playoffLabel())} Results</h1>
      <div class="action-row">
        <a class="chip-link" href="${href("predictor")}">${icon("target")}${DATA.playoffs || isNcaa() ? `${esc(playoffLabel())} bracket` : "Final Four scenarios"}${icon("chevron-right", "chip-chevron")}</a>
        ${extraGamesLink()}
      </div>
      <div class="table-wrap" tabindex="0" role="region" aria-label="Final Four results"><table>
        <thead><tr><th class="left">Date</th><th class="left">Team A</th><th class="left">Team B</th><th class="left">Venue</th><th class="left">Round</th></tr></thead>
        <tbody>${gameRows}</tbody></table></div>`;
  }

  // NCAA group stage: one table per group (each team's full record, ranked within its group)
  const groups = current.stage === "season" && st.groups ? Object.entries(st.groups) : [];
  const groupNote = groups.length
    ? `<p class="muted small">Each team plays its own group twice and the other group once (${DATA.meta.elim_games} games).
        Records include every group-stage game. The top two in each group are twice-to-beat in the quarterfinals;
        No. 3 goes straight to the quarterfinals; Nos. 4 and 5 meet in the play-in.</p>` : "";
  const standingsTables = groups.length
    ? groups.map(([name, rows]) => `<h2>Group ${esc(name)}</h2>
        ${table("standings-" + name, cols, rows, { sortable: false, scrollLabel: `Group ${name} standings` })}`).join("")
    : table("standings", cols, st.standings, { sortable: false, scrollLabel: "Standings" });
  return `
    ${standingsHeader(games[0])}
    ${limitedNotice()}
    <p class="muted small">${current.stage === "season" && DATA.meta.key === PREDICTOR_SEASON && DATA.playoffs
      ? "The No. 2 and No. 4 seeds were settled by separate playoff games. The standings show elimination-round records."
      : "Ranked by win %, then head-to-head among tied teams, then point differential."}</p>
    ${groupNote}
    <div class="action-row">
      <a class="chip-link" href="${href("head-to-head")}">${icon("h2h")}Head-to-head records${icon("chevron-right", "chip-chevron")}</a>
      <a class="chip-link" href="${href("predictor")}">${icon("target")}${DATA.playoffs || isNcaa() ? `${esc(playoffLabel())} ${DATA.meta.complete ? "results" : "bracket"}` : "Final Four scenarios"}${icon("chevron-right", "chip-chevron")}</a>
      ${extraGamesLink()}
    </div>
    ${standingsTables}
    <h2>Results</h2>
    <div class="table-wrap" tabindex="0" role="region" aria-label="Game results"><table>
      <thead><tr><th class="left">Date</th><th class="left">Team A</th><th class="left">Team B</th><th class="left">Venue</th><th class="left">Round</th></tr></thead>
      <tbody>${gameRows}</tbody></table></div>`;
}

function headToHeadRecords(stage) {
  const records = new Map();
  const addResult = (team, opponent, points, opponentPoints, gameId) => {
    const key = `${team}/${opponent}`;
    if (!records.has(key)) records.set(key, { w: 0, l: 0, scores: [] });
    const record = records.get(key);
    const won = points > opponentPoints;
    record[won ? "w" : "l"]++;
    if (stage !== "season") record.scores.push({ gameId, won, score: `${won ? "W" : "L"} ${points}–${opponentPoints}` });
  };
  for (const game of DATA.games) {
    if (stage === "season" ? !["r1", "r2"].includes(game.stage) : game.stage !== stage) continue;
    addResult(game.team_a, game.team_b, game.score_a, game.score_b, game.game_id);
    addResult(game.team_b, game.team_a, game.score_b, game.score_a, game.game_id);
  }
  return records;
}

function pageHeadToHead() {
  const stage = current.stage;
  const records = headToHeadRecords(stage);
  const teams = Object.keys(DATA.teams).sort();
  const heading = stageLabel(stage);
  const columns = teams.map((team) =>
    `<th scope="col" title="${esc(teamName(team))}">${esc(team)}</th>`).join("");
  const rows = teams.map((team) => {
    let wins = 0, losses = 0;
    const cells = teams.map((opponent) => {
      if (team === opponent) return '<td class="muted" aria-label="Same team">·</td>';
      const record = records.get(`${team}/${opponent}`);
      if (!record) return '<td class="muted" aria-label="No completed game">—</td>';
      wins += record.w;
      losses += record.l;
      const result = record.w > record.l ? "win" : record.w < record.l ? "loss" : "";
      const value = stage === "season" ? `${record.w}–${record.l}` : record.scores.map(({ gameId, score, won }) =>
        boxScoreLink(gameId, score, won, `${team} vs. ${opponent}`)).join(", ");
      return `<td class="${stage === "season" ? result : ""}">${value}</td>`;
    }).join("");
    return `<tr><th scope="row" class="left table-sticky">${teamLink(team, { full: true })}</th>
      ${cells}<td><strong>${wins}–${losses}</strong></td></tr>`;
  }).join("");
  return `
    <h1>Head-to-Head · ${heading}</h1>
    <p class="muted">${stage === "season"
      ? `Read across a team’s row for its win–loss record against each opponent ${stageIds().includes("r1") ? "across both elimination rounds" : `in the ${esc(stageLabel("season").toLowerCase())}`}.`
      : "Click a final score to open the box score. The row team’s score is listed first."}
      A dash means there’s no completed game in this view.</p>
    <div class="table-wrap head-to-head" tabindex="0" role="region" aria-label="${heading} head-to-head records">
      <table><thead><tr><th scope="col" class="left table-sticky">Team</th>${columns}<th scope="col">Total W–L</th></tr></thead>
      <tbody>${rows}</tbody></table>
    </div>`;
}

function extraGamesLink() {
  return !isNcaa() && DATA.meta.season >= 84
    ? `<a class="chip-link" href="${href("extra-games", "season")}">Extra Games${icon("chevron-right", "chip-chevron")}</a>` : "";
}

function pageExtraGames() {
  const rows = DATA.games.filter((game) => game.stage === "extra");
  const cols = [
    { key: "date", label: "Date", left: true },
    { key: "team_a", label: "Team A", left: true, render: (g) => teamScore(g.team_a, g.team_b, g.score_a, g.score_a > g.score_b, g.game_id) },
    { key: "team_b", label: "Team B", left: true, render: (g) => teamScore(g.team_b, g.team_a, g.score_b, g.score_b > g.score_a, g.game_id) },
    { key: "venue", label: "Venue", left: true },
  ];
  return `<h1>${seasonName()} Extra Games</h1>
    <p class="muted">One-game tiebreakers settle ties for the No. 2 or No. 4 seed. Use the scores to open each box score. These games count only toward seeding.</p>
    ${table("extra-games", cols, rows, { sortable: false, scrollLabel: "Extra Games results", empty: "No seeding tiebreakers this season." })}`;
}

function pageGame(id) {
  const game = DATA.games.find((g) => String(g.game_id) === id);
  if (!game) return `<h1>Game not found</h1>`;

  const { team_a: a, team_b: b, score_a: scoreA, score_b: scoreB } = game;
  const summary = [[a, scoreA], [b, scoreB]].map(([team, score]) =>
    `<div class="card box-score-team" data-team="${esc(team)}">
      ${teamLink(team, { full: true })}
      <strong class="${score === Math.max(scoreA, scoreB) ? "win" : "loss"}">${score}</strong>
    </div>`).join("");
  const shooting = (key, label) => ({
    key, label, render: (p) => p.dnp ? "—" : `${p[key + "m"]}–${p[key + "a"]}`,
  });
  const count = (key, label) => ({ key, label, render: (p) => p.dnp ? "—" : p[key] ?? "—" });
  const cols = [
    { key: "player", label: "Player", left: true, sticky: true, render: (p) =>
      playerLink(p) + (p.starter ? ' <span class="small muted" title="Starter">★</span>' : "") },
    { key: "jersey", label: "#" },
    { key: "seconds", label: "MIN", render: (p) => p.dnp ? "DNP" : formatTime(p.seconds) },
    count("pts", "PTS"),
    shooting("fg", "FG"), shooting("fg2", "2PT"), shooting("fg3", "3PT"), shooting("ft", "FT"),
    count("oreb", "OREB"), count("dreb", "DREB"), count("reb", "REB"), count("ast", "AST"),
    count("stl", "STL"), count("blk", "BLK"), count("tov", "TO"), count("pf", "PF"), count("fouls_drawn", "FD"),
    { key: "plus_minus", label: "+/−", render: (p) => p.dnp ? "—" : signed(p.plus_minus).replace(".0", "") },
  ];
  const meta = `<ul class="meta-list">
      ${[["calendar", game.date], ["pin", game.venue], ["flag", (game.round || stageLabel(game.stage)) + (game.ot ? " · Overtime" : "")]].filter(([, v]) => v)
        .map(([i, v]) => `<li>${icon(i)}${esc(v)}</li>`).join("")}
    </ul>`;
  if (!DATA.box_scores?.[id]) {
    const L = game.leaders;
    const leaderRows = L ? [["pts", "Points"], ["reb", "Rebounds"], ["ast", "Assists"]].map(([k, label]) =>
      `<tr><th scope="row" class="left">${label}</th><td class="left">${esc(L.a[k] || "—")}</td><td class="left">${esc(L.b[k] || "—")}</td></tr>`).join("") : "";
    return `
      <h1>${esc(a)} vs. ${esc(b)}</h1>
      ${meta}
      <div class="box-score-summary" aria-label="Final score">${summary}</div>
      ${L ? `<h2>Game leaders</h2>
        <div class="table-wrap" tabindex="0" role="region" aria-label="Game leaders"><table>
          <thead><tr><th class="left">Stat</th><th class="left">${teamLink(a, { full: true })}</th><th class="left">${teamLink(b, { full: true })}</th></tr></thead>
          <tbody>${leaderRows}</tbody></table></div>` : ""}
      ${isLimited() ? limitedNotice(L ? "Only the final score and each team's game leaders are available." : "Only the final score is available for this game.")
        : '<p class="muted small">The archived box score was captured before the game ended. The final score and published game leaders are shown above.</p>'}`;
  }
  const boxes = [a, b].map((team) => {
    const rows = (DATA.box_scores?.[id]?.[team] || []).map((p) => ({ ...p, id: `${team}|${p.player}` }));
    return `<h2>${esc(teamName(team))}</h2>
      ${table("box-" + team, cols, rows, { sortable: false, scrollLabel: teamName(team) + " box score",
        empty: "Player box score unavailable for this team." })}`;
  }).join("");

  return `
    <h1>${esc(a)} vs. ${esc(b)} Box Score</h1>
    ${meta}
    <div class="box-score-summary" aria-label="Final score">${summary}</div>
    <p class="muted small">★ Starter. Shooting lines show makes–attempts. FD = fouls drawn.
      ${esc(DATA.meta.box_score_source || "")}</p>
    ${game.box_score_note ? `<p class="muted small">${esc(game.box_score_note.text)}
      <a href="${esc(game.box_score_note.source)}">Game recap</a></p>` : ""}
    ${boxes}`;
}

const FINAL_FOUR_PICKS = [
  ["NU", "DLSU"],
  ["UP", "DLSU"],
  ["UP", "FEU"],
  ["NU", "FEU"],
];

function finalFourScenario(top, qualified) {
  const secondSeedOpponent = top === "NU" ? "UP" : "NU";
  const fourthSeedOpponent = qualified === "DLSU" ? "FEU" : "DLSU";
  const records = Object.fromEntries(Object.keys(DATA.teams).map((team) => [team, { w: 0, l: 0 }]));
  // Game 55 was the last completed game before the Nov 28 doubleheader.
  for (const game of DATA.games.filter((g) => g.game_id <= 55)) {
    const aWon = game.score_a > game.score_b;
    records[game.team_a][aWon ? "w" : "l"]++;
    records[game.team_b][aWon ? "l" : "w"]++;
  }
  for (const [winner, loser] of [[top, secondSeedOpponent], [qualified, fourthSeedOpponent]]) {
    records[winner].w++;
    records[loser].l++;
  }
  const rows = [
    [top, "1", "Final Four · twice-to-beat"],
    [secondSeedOpponent, "T-2", "Final Four · playoff for No. 2"],
    [qualified, "T-2", "Final Four · playoff for No. 2"],
    [fourthSeedOpponent, "T-4", "Playoff for the last Final Four berth"],
    ["UST", "T-4", "Playoff for the last Final Four berth"],
    ["ADMU", "6", "Eliminated"],
    ["ADU", "7", "Eliminated"],
    ["UE", "8", "Eliminated"],
  ].map(([team, place, status]) => ({ team, place, status, ...records[team] }));
  return { top, qualified, secondSeedOpponent, fourthSeedOpponent, rows };
}

// ---------- playoff bracket ----------
// Picks after Saturday live in the query string so a bracket can be shared:
//   #/predictor/<NU|UP winner>/<DLSU|FEU winner>?p2=..&p4=..&s1=..&s2=..&f=..
const BRACKET_KEYS = ["p2", "p4", "s1", "s2", "f"];

function bracketState(active, params) {
  const pick = (key, teams) => (teams.every(Boolean) && teams.includes(params.get(key)) ? params.get(key) : null);
  const other = (teams, team) => (team ? teams.find((t) => t !== team) : null);
  const g1 = ["NU", "UP"], g2 = ["FEU", "DLSU"];
  const a = [active.secondSeedOpponent, active.qualified]; // playoff for No. 2
  const b = [active.fourthSeedOpponent, "UST"];            // playoff for No. 4
  const p2 = pick("p2", a), p4 = pick("p4", b);
  const seeds = { 1: active.top, 2: p2, 3: other(a, p2), 4: p4 };
  const sf1 = [seeds[1], seeds[4]], sf2 = [seeds[2], seeds[3]];
  const s1 = pick("s1", sf1), s2 = pick("s2", sf2);
  const fin = [s1, s2];
  const f = pick("f", fin);
  return { g1, g2, a, b, p2, p4, seeds, sf1, sf2, s1, s2, fin, f, out: other(b, p4) };
}

function bracketHref(active, st, change = {}) {
  const top = change.top || active.top, qualified = change.qualified || active.qualified;
  const picks = { p2: st.p2, p4: st.p4, s1: st.s1, s2: st.s2, f: st.f, ...change };
  const qs = BRACKET_KEYS.filter((k) => picks[k]).map((k) => `${k}=${picks[k]}`).join("&");
  return `#/predictor/${top}/${qualified}?season=${current.season}${qs ? "&" + qs : ""}`;
}

let pendingPickFocus = null; // keep keyboard focus on the bracket after a pick re-renders the page

function bracketMatch({ title, note, slots, winner, pickFor, id, finalGame }) {
  const decided = Boolean(winner);
  const rows = slots.map(({ team, seed, ttb, from }) => {
    if (!team) {
      return `<div class="bk-team bk-tbd">${seed ? `<span class="bk-seed">${seed}</span>` : ""}
        <span class="bk-tbd-label">${esc(from)}</span></div>`;
    }
    const state = !decided ? "" : team === winner ? " bk-won" : " bk-lost";
    if (finalGame) {
      const score = team === finalGame.team_a ? finalGame.score_a : finalGame.score_b;
      return `<div class="bk-team${state}" data-team="${esc(team)}">
        ${teamLogo(team)}<span class="bk-name">${esc(teamName(team))}</span>
        <a href="${href("game/" + finalGame.game_id)}" aria-label="${esc(teamName(team))} ${score}, view box score">${score}</a>
      </div>`;
    }
    const pickId = `${id}:${team}`;
    const status = !decided ? "" : team === winner ? '<span class="sr-only">(picked to win)</span>' : "";
    return `<a class="bk-team${state}" data-team="${esc(team)}" data-pick="${pickId}" href="${pickFor(team)}"
        aria-label="Pick ${esc(teamName(team))} to win ${esc(title)}"${team === winner ? ' aria-current="true"' : ""}>
      ${seed ? `<span class="bk-seed" title="Seed">${seed}</span>` : ""}
      ${teamLogo(team)}<span class="bk-name">${esc(teamName(team))}</span>
      ${ttb ? '<span class="bk-ttb" title="Twice-to-beat advantage">2×</span>' : ""}
      <span class="bk-check">${icon("check")}</span>${status}
    </a>`;
  }).join("");
  return `<div class="bk-match${decided ? " bk-decided" : ""}">
    <div class="bk-head"><strong>${esc(title)}</strong>${note ? `<span>${esc(note)}</span>` : ""}</div>
    ${rows}
  </div>`;
}

function playoffBracket(active, st, topResult, berthResult) {
  const hrefFor = (key) => (team) => bracketHref(active, st, { [key]: team });
  const col = (title, sub, body, cls = "") =>
    `<section class="bk-col${cls}"><header class="bk-col-head"><h3>${title}</h3><p>${sub}</p></header><div class="bk-col-body">${body}</div></section>`;
  const loserLabel = (game) => `Loser · ${game.join(" vs. ")}`;
  const winnerLabel = (game) => `Winner · ${game.join(" vs. ")}`;

  const saturday =
    bracketMatch({ id: "g1", title: "NU vs. UP", note: topResult ? `Final · ${active.top} clinches No. 1` : "Winner clinches No. 1 + twice-to-beat",
      winner: active.top, pickFor: (t) => bracketHref(active, st, { top: t }),
      slots: st.g1.map((team) => ({ team })), finalGame: topResult }) +
    bracketMatch({ id: "g2", title: "FEU vs. DLSU", note: berthResult ? `Final · ${active.qualified} clinches a berth` : "Winner goes to the No. 2 playoff",
      winner: active.qualified, pickFor: (t) => bracketHref(active, st, { qualified: t }),
      slots: st.g2.map((team) => ({ team })), finalGame: berthResult });

  const seeding =
    bracketMatch({ id: "p2", title: "Playoff for No. 2", note: "Winner gets twice-to-beat · loser is No. 3",
      winner: st.p2, pickFor: hrefFor("p2"),
      slots: [{ team: st.a[0], from: loserLabel(st.g1) }, { team: st.a[1], from: winnerLabel(st.g2) }] }) +
    bracketMatch({ id: "p4", title: "Playoff for No. 4", note: "Winner takes the last berth · loser is out",
      winner: st.p4, pickFor: hrefFor("p4"),
      slots: [{ team: st.b[0], from: loserLabel(st.g2) }, { team: "UST" }] });

  const semis =
    bracketMatch({ id: "s1", title: "Semifinal · 1 vs. 4", note: "No. 1 needs one win, No. 4 needs two",
      winner: st.s1, pickFor: hrefFor("s1"),
      slots: [{ team: st.seeds[1], seed: 1, ttb: true }, { team: st.seeds[4], seed: 4, from: "Winner · No. 4 playoff" }] }) +
    bracketMatch({ id: "s2", title: "Semifinal · 2 vs. 3", note: "No. 2 needs one win, No. 3 needs two",
      winner: st.s2, pickFor: hrefFor("s2"),
      slots: [{ team: st.seeds[2], seed: 2, ttb: true, from: "Winner · No. 2 playoff" },
        { team: st.seeds[3], seed: 3, from: "Loser · No. 2 playoff" }] });

  const finals = bracketMatch({ id: "f", title: "Finals", note: "Best-of-three",
    winner: st.f, pickFor: hrefFor("f"),
    slots: [{ team: st.s1, from: "Winner · 1 vs. 4" }, { team: st.s2, from: "Winner · 2 vs. 3" }] });

  const champ = st.f
    ? `<div class="bk-champion" data-team="${esc(st.f)}">${icon("trophy")}${teamLogo(st.f)}
        <div><span>Season 89 champion</span><strong>${esc(teamName(st.f))}</strong></div></div>`
    : `<div class="bk-champion bk-champion-tbd">${icon("trophy")}<div><span>Season 89 champion</span><strong>Pick the Finals winner</strong></div></div>`;

  return `<div class="bracket" role="region" aria-label="Playoff bracket" tabindex="0">
    ${col("Nov 28", "Last elimination games", saturday)}
    ${col("Seeding playoffs", "One game each", seeding)}
    ${col("Final Four", "Top two seeds are twice-to-beat", semis)}
    ${col("Finals", "Winner takes the title", finals + champ, " bk-col-final")}
  </div>`;
}

function projectedRows(active, st) {
  const rows = active.rows.map((r) => {
    if (st.p2 && st.a.includes(r.team)) {
      return r.team === st.p2
        ? { ...r, place: "2", status: "Final Four · No. 2, twice-to-beat" }
        : { ...r, place: "3", status: "Final Four · No. 3" };
    }
    if (st.p4 && st.b.includes(r.team)) {
      return r.team === st.p4
        ? { ...r, place: "4", status: "Final Four · No. 4" }
        : { ...r, place: "5", status: "Eliminated" };
    }
    return r;
  });
  return rows.sort((x, y) => parseInt(x.place.replace("T-", "")) - parseInt(y.place.replace("T-", "")));
}

function pagePredictor(top, qualified) {
  const topResult = gameById(57), berthResult = gameById(56);
  const winner = (game) => game && (game.score_a > game.score_b ? game.team_a : game.team_b);
  const topWinner = winner(topResult), berthWinner = winner(berthResult);
  const resultsFinal = Boolean(topWinner && berthWinner);
  const scenarios = FINAL_FOUR_PICKS.filter(([a, b]) => (!topWinner || a === topWinner) && (!berthWinner || b === berthWinner))
    .map(([a, b]) => finalFourScenario(a, b));
  const active = scenarios.find((s) => s.top === top && s.qualified === qualified) || scenarios[0];
  const st = bracketState(active, current.params);
  const hasPicks = BRACKET_KEYS.some((k) => st[k]);
  const summary = scenarios.map((s) => {
    const selected = s === active;
    return `<tr${selected ? ' class="scenario-selected"' : ""}>
      <th scope="row" class="left"><a href="${bracketHref(active, st, { top: s.top, qualified: s.qualified })}"${selected ? ' aria-current="true"' : ""}>${s.top} and ${s.qualified}</a></th>
      <td class="left">${s.top}</td>
      <td class="left">${s.secondSeedOpponent} vs. ${s.qualified}</td>
      <td class="left">UST vs. ${s.fourthSeedOpponent}</td>
    </tr>`;
  }).join("");
  const cols = [
    { key: "place", label: "Place" },
    { key: "team", label: "Team", left: true, render: (r) => teamLink(r.team, { full: true }) },
    { key: "record", label: "W–L", render: (r) => `${r.w}–${r.l}` },
    { key: "status", label: "Final Four outcome", left: true, render: (r) => r.status === "Eliminated"
      ? `<span class="status-tag status-out">${icon("x")}Eliminated</span>` : esc(r.status) },
  ];
  return `
    <h1>Final Four Predictor</h1>
    <p class="muted">November 28, 2026 · NU vs. UP and FEU vs. DLSU</p>
    <p>${resultsFinal
      ? `${active.top} clinched No. 1 and twice-to-beat. ${active.secondSeedOpponent} plays ${active.qualified} for No. 2 and the other twice-to-beat advantage. ${active.fourthSeedOpponent} plays UST for the last Final Four berth.`
      : "The NU–UP winner takes No. 1 and twice-to-beat. The loser plays the FEU–DLSU winner for No. 2. The FEU–DLSU loser plays UST for the last Final Four berth."}</p>
    <div class="bracket-bar">
      <h2>Playoff bracket</h2>
      <p class="muted small">Click a team to advance it.${hasPicks ? ` <a class="icon-link" href="${bracketHref(active, {})}">Reset playoff picks</a>` : ""}</p>
    </div>
    ${playoffBracket(active, st, topResult, berthResult)}
    <p class="small muted bk-legend"><span class="bk-ttb">2×</span> Twice-to-beat: the higher seed advances with one win; the lower seed must win twice.</p>
    <h2>${resultsFinal ? (st.p2 || st.p4 ? "Elimination records and projected seeds" : "Final elimination standings") : `Projected standings if ${active.top} and ${active.qualified} win`}</h2>
    ${table("predictor", cols, projectedRows(active, st), { sortable: false, scrollLabel: "Elimination standings and playoff seeding",
      rowClass: (r) => (r.status === "Eliminated" ? "row-eliminated" : "") })}
    <p class="small muted">T-2 and T-4 mark ties before the one-game playoffs. Pick the playoff winners in the bracket to settle the final places. Playoff games don’t change the W–L records.</p>
    ${resultsFinal ? "" : `<h2>Saturday scenarios</h2>
    <div class="table-wrap" tabindex="0" role="region" aria-label="Saturday scenarios"><table>
      <thead><tr><th scope="col" class="left">Saturday winners</th><th scope="col" class="left">No. 1 · twice-to-beat</th>
      <th scope="col" class="left">No. 2 playoff</th><th scope="col" class="left">No. 4 playoff</th></tr></thead>
      <tbody>${summary}</tbody></table></div>`}
    <p class="small"><a class="icon-link" href="https://www.philstar.com/sports/2026/11/25/2572610/tigers-survive-claw-falcons-stay-hunt-uaap-semis-berth" target="_blank" rel="noopener">UST result and playoff scenarios${icon("external")}</a></p>`;
}

// ---------- awards race (UAAP Statistical Points) ----------
// MVP = top local, Rookie of the Year = top rookie, Best FSA = top FSA,
// Mythical Team = top 5 overall. Everyone must meet the games-played rule.

const isTwoAndThrough = (profile) => profile?.final_eligible_season?.label === "Two-and-through";
const isRookie = (p) => {
  const profile = DATA.player_profiles?.[p.id];
  return profile?.year === "1st year" && !profile.one_and_done_source && !isTwoAndThrough(profile)
    && !DATA.rookie_eligibility?.exclude?.includes(p.id);
};
const fullName = (p) => DATA.player_profiles?.[p.id]?.full_name
  || DATA.rookie_candidates?.[p.id]?.name
  || DATA.freshman_candidates?.[p.id]?.name
  || playerDisplayName(p.id, p.player);

// ---------- seasons without a complete set of player box scores ----------
// Archived seasons keep their published awards and leader lists.

const isLimited = () => Boolean(DATA.meta.limited);
const formatTime = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

function boxScoreCoverage(data, team, stage = "season") {
  const games = data.games.filter((game) =>
    gameInStage(game, stage) &&
    (!team || game.team_a === team || game.team_b === team));
  const available = games.filter((game) => data.box_scores?.[game.game_id]).length;
  return `${available} of ${games.length} ${team ? team + " " : ""}${stage === "season" ? "regular-season " : ""}games have box scores`;
}
const fsaBadge = (p) => (p?.fsa ? ' <span class="badge" title="Foreign Student-Athlete">FSA</span>' : "");
// an official name with no player page behind it
const plainName = (p) => `${esc(p.full_name || fullName(p))}${fsaBadge(p)}`;
const officialPlayerName = (p, stage = current.stage) => p.id
  ? `<a href="${href("player/" + encodeURIComponent(p.id), stage)}">${esc(p.full_name || fullName(p))}</a>${fsaBadge(p)}`
  : plainName(p);

function limitedNotice(what = "") {
  if (!isLimited()) return "";
  const sources = (DATA.meta.sources || []).map((url) => {
    const host = new URL(url).hostname.replace(/^www\.|^en\./, "");
    return `<a class="icon-link" href="${esc(url)}" target="_blank" rel="noopener">${esc(host)}${icon("external")}</a>`;
  }).join(" · ");
  return `<div class="card limited-note" role="note">${icon("info")}
    <div><strong>${DATA.meta.box_score_archive
      ? (DATA.meta.missing_box_scores?.length
        ? `${seasonName()} box scores are incomplete. ${boxScoreCoverage(DATA)}.`
        : `Box scores are available for all ${DATA.games.length} ${seasonName()} games.`)
      : `${seasonName()} has no player box scores.`}</strong>
      ${what || "Scores, standings, the bracket and the official awards and leaders are shown."}
      ${DATA.meta.note ? `<span class="muted"> ${esc(DATA.meta.note)}</span>` : ""}
      ${sources ? `<span class="limited-sources small">Sources: ${sources}</span>` : ""}</div>
  </div>`;
}

function officialLeaderTable(id, rows, valueLabel, { rank = false, decimals = null } = {}) {
  const fmt = (v) => (decimals === null ? String(v) : Number(v).toFixed(decimals));
  const cols = [
    ...(rank ? [{ key: "rank", label: "#", render: (_, i) => `<strong>${i + 1}</strong>` }] : [{ key: "cat", label: "Category", left: true }]),
    { key: "player", label: "Player", left: true, render: officialPlayerName },
    { key: "team", label: "Team", left: true, render: (r) => teamLink(r.team) },
    { key: "value", label: valueLabel, render: (r) => `<strong>${esc(fmt(r.value))}${/%$/.test(r.cat) ? "%" : ""}</strong>` },
  ];
  return table(id, cols, rows, { sortable: false, scrollLabel: valueLabel });
}

const AWARDS = {
  mvp: { label: "MVP", title: "Most Valuable Player", race: "MVP race", pick: (p) => !p.fsa, size: 1,
    who: "Local players" },
  rookie: { label: "Rookie", title: "Rookie of the Year", race: "Rookie of the Year race", pick: isRookie, size: 1,
    who: "Eligible first-year players" },
  fsa: { label: "Best FSA", title: "Best Foreign Student-Athlete", race: "Best FSA race", pick: (p) => p.fsa, size: 1,
    mustLeadOverall: true, since: 88, who: "Only if an FSA tops the overall SP race · first given in Season 88" },
  mythical: { label: "Mythical Team", title: "Mythical Team", race: "Mythical Team race", pick: () => true, size: 5,
    fsaSlot: true, who: "Top 4 locals and top eligible FSA" },
};

// NCAA PAV race; the other awards have their own qualification and ranking methods.
const NCAA_AWARDS = {
  mvp: { label: "MVP", title: "Most Valuable Player", race: "MVP race", pick: () => true, size: 1, who: "All players" },
  rookie: { label: "Rookie", title: "Rookie of the Year", race: "Rookie of the Year race",
    pick: (p) => Object.hasOwn(DATA.rookie_candidates || {}, p.id), size: 1,
    who: "First season in the NCAA seniors division" },
  freshman: { label: "Freshman", title: "Freshman of the Year", race: "Freshman of the Year race",
    pick: (p) => Object.hasOwn(DATA.freshman_candidates || {}, p.id), size: 1,
    who: "True first-year college players" },
  mythical: { label: "Mythical Five", title: "Mythical Five", race: "Mythical Five race", pick: () => true, size: 5,
    who: "All players · top 5" },
};
const isNcaa102 = () => isNcaa() && DATA.meta.season === 102;

function awardSet() {
  if (!isNcaa() && DATA.meta.season <= 86) return {
    ...AWARDS,
    mvp: { ...AWARDS.mvp, pick: () => true, who: "All players" },
    ...(DATA.rookie_eligibility ? { rookie: { ...AWARDS.rookie, who: "True freshmen from both eligible cohorts" } } : {}),
  };
  if (!isNcaa()) return AWARDS;
  if (!isNcaa102()) return NCAA_AWARDS;
  const round = DATA.playoffs?.rounds?.find((r) => r.name === "Semifinals");
  const semifinalists = new Set((round?.series || []).flatMap((series) => series.teams || []).filter(Boolean));
  return { ...NCAA_AWARDS, mvp: { ...NCAA_AWARDS.mvp,
    who: "Semifinalists eligible to win",
    canWin: (p) => semifinalists.has(p.team),
    waiting: semifinalists.size < 4,
  } };
}

let awardView = "mvp";

function usesPublishedAwardSp() {
  return RT().published_regular_season && current.stage === "season";
}

function spRanking(pick) {
  const ranked = DATA.stages[current.stage].players
    .filter((p) => p.qualified && p.sp !== null && pick(p))
    .map((p) => ({ ...p }))
    .sort((a, b) => b.sp - a.sp);
  ranked.forEach((p, i) => { p.awardRank = i && p.sp === ranked[i - 1].sp ? ranked[i - 1].awardRank : i + 1; });
  return ranked;
}


function playerSpColumn() {
  const rating = RT();
  const title = rating.published_regular_season ? "Published or calculated Statistical Points per game"
    : `${rating.estimated ? "Estimated " : ""}${rating.name} per game`;
  return { key: "sp", label: rating.label, title, render: (p) =>
    rtNum(p.sp) + rankTag(p.ranks?.sp) };
}

function awardDisqualification(id) {
  return current.stage === "r1" ? undefined : DATA.award_disqualifications?.[id];
}

// Award winners in SP order.
function awardWinners(award, ranked) {
  if (award.waiting) return [];
  const eligible = ranked.filter((p) => !awardDisqualification(p.id));
  if (award.fsaSlot) {
    const locals = eligible.filter((p) => !p.fsa).slice(0, award.size - 1);
    const fsa = eligible.find((p) => p.fsa);
    return eligible.filter((p) => p === fsa || locals.includes(p));
  }
  // Best FSA is only given when an FSA leads the whole SP race.
  if (award.mustLeadOverall) {
    const leader = spRanking(() => true)[0];
    if (!leader || !award.pick(leader)) return [];
  }
  return eligible.filter((p) => !award.canWin || award.canWin(p)).slice(0, award.size);
}

function awardDisqualificationBadge(p) {
  const entry = awardDisqualification(p.id);
  return entry ? ` <a class="status-tag status-blocked" href="${esc(entry.source)}"
    title="${esc(entry.reason)}">Award ineligible</a>` : "";
}

function awardPlayerLine(p) {
  return `<a class="award-player" data-team="${esc(p.team)}" href="${href("player/" + encodeURIComponent(p.id))}">
    ${teamLogo(p.team)}
    <span class="award-player-text"><strong>${esc(fullName(p))}</strong><span>${esc(teamName(p.team))}${p.fsa ? " · FSA" : ""}</span></span>
    <span class="award-sp"><strong>${rtNum(p.sp)}</strong> ${rtPlural()}</span>
  </a>`;
}

function awardCard(key) {
  const award = awardSet()[key];
  const pool = spRanking(award.pick);
  const winners = awardWinners(award, pool);
  const lead = winners[0];
  const notAwarded = () => {
    const top = pool[0];
    const overall = spRanking(() => true);
    const place = overall.findIndex((p) => p.id === top.id) + 1;
    return `<div class="award-winner"><strong class="muted">Not awarded</strong>
      <span class="award-line">No FSA tops the overall SP race. Top FSA: ${esc(fullName(top))} (${esc(top.team)}),
        ${rtNum(top.sp)} SPs, No. ${place} overall.</span></div>`;
  };
  const notYet = award.since && DATA.meta.season < award.since;
  const body = notYet
    ? `<div class="award-winner"><strong class="muted">Not yet an award</strong>
        <span class="award-line">The UAAP first gave the Best FSA award in Season ${award.since}.
          ${pool[0] ? `Top FSA by SPs: ${esc(fullName(pool[0]))} (${esc(pool[0].team)}), ${rtNum(pool[0].sp)} SPs.` : ""}</span></div>`
    : award.waiting ? '<p class="muted small award-empty">Projected MVP appears once the semifinal field is set.</p>'
    : !winners.length ? (award.mustLeadOverall && pool.length ? notAwarded()
    : '<p class="muted small award-empty">No qualified players yet.</p>')
    : award.size === 1
      ? `${teamLogo(lead.team, "award-watermark")}
        <div class="award-winner">
          ${award.canWin ? '<span class="award-line">Projected MVP</span>' : ""}
          <strong>${esc(fullName(lead))}</strong>
          <span class="award-team">${esc(teamName(lead.team))}</span>
          <span class="award-sp-big"><strong>${rtNum(lead.sp)}</strong> ${rtPlural()}</span>
          <span class="award-line">${num(lead.pts)} PTS · ${num(lead.reb)} REB · ${num(lead.ast)} AST</span>
          <a class="icon-link small" href="${href("player/" + encodeURIComponent(lead.id))}">Player page${icon("chevron-right")}</a>
        </div>`
      : `<ol class="award-list">${winners.map((p) => `<li>${awardPlayerLine(p)}</li>`).join("")}</ol>`;
  return `<section class="card award-card award-${key}"${award.size === 1 && lead ? ` data-team="${esc(lead.team)}"` : ""}>
    <header class="award-head">${icon(key === "mythical" ? "star" : "award")}
      <div><h3>${esc(award.title)}</h3><span>${esc(award.who)}</span></div></header>
    ${body}
    <button type="button" class="award-race-link" data-award="${key}">See the full race${icon("down")}</button>
  </section>`;
}

// ---------- completed Final Four (past seasons) ----------

const gameById = (id) => DATA.games.find((g) => g.game_id === id);
const shortDate = (date) => date.replace(/, \d{4}$/, "");

function seriesGameList(ids) {
  return `<ol class="bk-games">${ids.map((id, i) => {
    const g = gameById(id);
    const aWon = g.score_a > g.score_b;
    const [w, hi, lo] = aWon ? [g.team_a, g.score_a, g.score_b] : [g.team_b, g.score_b, g.score_a];
    return `<li><a href="${href("game/" + id)}" title="View box score">
      <span>G${i + 1} · ${esc(shortDate(g.date))}</span><span><strong>${esc(w)}</strong> ${hi}–${lo}</span></a></li>`;
  }).join("")}</ol>`;
}

function resultMatch({ title, note, teams, winner, wins = null, games, seedOf = () => null, ttb = () => false }) {
  const rows = teams.map((team) => `
    <div class="bk-team ${team === winner ? "bk-won" : "bk-lost"}" data-team="${esc(team)}">
      ${seedOf(team) ? `<span class="bk-seed" title="Seed">${seedOf(team)}</span>` : ""}
      ${teamLogo(team)}<a class="bk-name" href="${href("team/" + team)}">${esc(teamName(team))}</a>
      ${ttb(team) ? '<span class="bk-ttb" title="Twice-to-beat advantage">2×</span>' : ""}
      ${wins ? `<span class="bk-wins" title="Games won">${wins[team]}</span>` : `<span class="bk-check">${icon("check")}</span>`}
    </div>`).join("");
  return `<div class="bk-match bk-decided">
    <div class="bk-head"><strong>${esc(title)}</strong>${note ? `<span>${esc(note)}</span>` : ""}</div>
    ${rows}${seriesGameList(games)}
  </div>`;
}

function awardStatLine(stats, fields) {
  return fields.filter(([key]) => Number.isFinite(stats?.[key]))
    .map(([key, label]) => `${num(stats[key])} ${label}`).join(" · ");
}

function finalsMvpCard(compact = false) {
  const fm = DATA.awards?.finals_mvp;
  if (!fm) return "";
  const a = fm.averages;
  const inner = `${icon("award")}${teamLogo(fm.team)}
    <div><span>Finals MVP</span><strong>${plainName(fm)}</strong>
      ${a ? `<em>${awardStatLine(a, [["pts", "PTS"], ["reb", "REB"], ["ast", "AST"], ["blk", "BLK"]])} in ${a.gp} Finals game${a.gp === 1 ? "" : "s"}${a.source ? " · Published averages" : ""}</em>` : ""}</div>`;
  const cls = `bk-champion bk-fmvp${compact ? " bk-fmvp-compact" : ""}`;
  return fm.id
    ? `<a class="${cls}" data-team="${esc(fm.team)}" href="${href("player/" + encodeURIComponent(fm.id), "playoffs")}">${inner}</a>`
    : `<div class="${cls}" data-team="${esc(fm.team)}">${inner}</div>`;
}

function pagePlayoffs() {
  const P = DATA.playoffs;
  const seedOf = (t) => P.seeds.indexOf(t) + 1 || null;
  const col = (title, sub, body, cls = "") =>
    `<section class="bk-col${cls}"><header class="bk-col-head"><h3>${title}</h3><p>${sub}</p></header><div class="bk-col-body">${body}</div></section>`;

  const columns = [];
  if (P.seeding.length) {
    columns.push(col("Extra Games", "Tied teams play once for a seed", P.seeding.map((g) => resultMatch({
      title: `${g.teams.join(" vs. ")}`, note: "One game · winner takes the higher seed",
      teams: g.teams, winner: g.winner, games: [g.game_id],
    })).join("")));
  }
  columns.push(col("Final Four", "Top two seeds are twice-to-beat", P.semis.map((s) => {
    const [hi, lo] = s.teams;
    return resultMatch({
      title: `Semifinal · ${seedOf(hi)} vs. ${seedOf(lo)}`,
      note: `No. ${seedOf(hi)} needed one win, No. ${seedOf(lo)} needed two`,
      teams: s.teams, winner: s.winner, wins: s.wins, games: s.games, seedOf, ttb: (t) => t === hi && seedOf(t) <= 2,
    });
  }).join("")));
  const f = P.finals;
  columns.push(col("Finals", "Best-of-three", resultMatch({
    title: "Finals", note: `${teamName(P.champion)} won ${f.wins[P.champion]}–${f.wins[P.runner_up]}`,
    teams: f.teams, winner: f.winner, wins: f.wins, games: f.games, seedOf,
  })));
  columns.push(col("Champion", `${seasonName()}`, `
    <div class="bk-champion" data-team="${esc(P.champion)}">${icon("trophy")}${teamLogo(P.champion)}
      <div><span>${seasonName()} champion</span><strong>${esc(teamName(P.champion))}</strong></div></div>
    ${finalsMvpCard()}`, " bk-col-final"));

  const rows = DATA.games.filter((g) => g.stage === "playoffs").map((g) => {
    const aWin = g.score_a > g.score_b;
    return `<tr><td class="left">${esc(g.date)}</td><td class="left">${esc(g.round || "")}</td>
      <td class="left">${teamScore(g.team_a, g.team_b, g.score_a, aWin, g.game_id)}</td>
      <td class="left">${teamScore(g.team_b, g.team_a, g.score_b, !aWin, g.game_id)}</td></tr>`;
  }).join("");

  return `
    <h1>${seasonName()} Final Four</h1>
    <p class="muted">${esc(teamName(P.champion))} beat ${esc(teamName(P.runner_up))} ${f.wins[P.champion]}–${f.wins[P.runner_up]} in the Finals.</p>
    <div class="action-row">
      ${isLimited() ? "" : `<a class="chip-link" href="${href("leaders", "playoffs")}">${icon("star")}Final Four leaders${icon("chevron-right", "chip-chevron")}</a>`}
      <a class="chip-link" href="${href("awards", "season")}">${icon("award")}Season awards${icon("chevron-right", "chip-chevron")}</a>
      ${extraGamesLink()}
    </div>
    <div class="bracket bracket-results" role="region" aria-label="Final Four bracket" tabindex="0"
      style="--bk-cols: ${columns.length}">${columns.join("")}</div>
    <p class="small muted bk-legend"><span class="bk-ttb">2×</span> Twice-to-beat: the higher seed advances with one win; the lower seed must win twice. Numbers on the right are games won.</p>
    <h2>Final Four games</h2>
    <div class="table-wrap" tabindex="0" role="region" aria-label="Final Four games"><table>
      <thead><tr><th class="left">Date</th><th class="left">Round</th><th class="left">Team A</th><th class="left">Team B</th></tr></thead>
      <tbody>${rows}</tbody></table></div>`;
}

// ---------- NCAA playoffs (play-in, quarterfinals, semifinals, Finals) ----------
// DATA.playoffs.rounds comes from season.json; unfinished series show live.

const RULE_NOTES = { single: "One game", ttb: "Twice-to-beat", bo3: "Best-of-three" };

function seriesTitle(s, byId) {
  const seeds = s.seeds || [];
  if (seeds.length === 2 && seeds.every(Boolean)) return `${seeds[0]} vs. ${seeds[1]}`;
  return s.teams.map((t) => t || "TBD").join(" vs. ");
}

function sourceLabel(src, byId) {
  if (!src) return "TBD";
  const [kind, id] = src.split(":");
  const from = byId[id];
  return `${kind === "W" ? "Winner" : "Loser"} · ${from ? seriesTitle(from, byId) : id}`;
}

function seriesCard(s, byId) {
  const decided = Boolean(s.winner);
  const seedOf = (i) => (s.seeds || [])[i];
  const ttbTeam = s.rule === "ttb" ? s.teams[0] : null;
  const wins = s.wins || {};
  let status;
  if (decided) {
    status = s.rule === "single" ? `${teamName(s.winner)} won` : `${teamName(s.winner)} won ${wins[s.winner]}–${wins[s.loser]}`;
  } else if (s.games.length) {
    const [a, b] = s.teams;
    status = wins[a] === wins[b] ? `Series tied ${wins[a]}–${wins[b]}`
      : `${teamName(wins[a] > wins[b] ? a : b)} leads ${Math.max(wins[a], wins[b])}–${Math.min(wins[a], wins[b])}`;
  } else {
    status = s.note || (s.teams.every(Boolean) ? "Not played yet" : "Waiting on earlier rounds");
  }
  const rows = s.teams.map((team, i) => {
    if (!team) {
      return `<div class="bk-team bk-tbd">${seedOf(i) ? `<span class="bk-seed">${esc(seedOf(i))}</span>` : ""}
        <span class="bk-tbd-label">${esc(sourceLabel(s.from?.[i], byId))}</span></div>`;
    }
    const state = !decided ? "" : team === s.winner ? " bk-won" : " bk-lost";
    return `<div class="bk-team${state}" data-team="${esc(team)}">
      ${seedOf(i) ? `<span class="bk-seed" title="Seed">${esc(seedOf(i))}</span>` : ""}
      ${teamLogo(team)}<a class="bk-name" href="${href("team/" + team)}">${esc(teamName(team))}</a>
      ${team === ttbTeam ? '<span class="bk-ttb" title="Twice-to-beat advantage">2×</span>' : ""}
      ${s.games.length ? `<span class="bk-wins" title="Games won">${wins[team] ?? 0}</span>` : ""}
    </div>`;
  }).join("");
  return `<div class="bk-match${decided ? " bk-decided" : ""}">
    <div class="bk-head"><strong>${esc(seriesTitle(s, byId))}</strong>
      <span>${esc(RULE_NOTES[s.rule] || "")} · ${esc(status)}${!decided && s.games.length ? '<span class="bk-live">Live</span>' : ""}</span></div>
    ${rows}${s.games.length ? seriesGameList(s.games) : ""}
  </div>`;
}

function pagePlayoffRounds() {
  const P = DATA.playoffs;
  const byId = Object.fromEntries(P.rounds.flatMap((r) => r.series.map((s) => [s.id, s])));
  const col = (title, sub, body, cls = "") =>
    `<section class="bk-col${cls}"><header class="bk-col-head"><h3>${esc(title)}</h3><p>${esc(sub)}</p></header><div class="bk-col-body">${body}</div></section>`;
  const third = P.rounds.find((r) => r.name === "Third place");
  const champ = P.champion
    ? `<div class="bk-champion" data-team="${esc(P.champion)}">${icon("trophy")}${teamLogo(P.champion)}
        <div><span>${seasonName()} champion</span><strong>${esc(teamName(P.champion))}</strong></div></div>${finalsMvpCard()}`
    : `<div class="bk-champion bk-champion-tbd">${icon("trophy")}<div><span>${seasonName()} champion</span><strong>To be decided</strong></div></div>`;
  // the champion and the third-place game sit in the Finals column, so the bracket stays narrow
  const columns = P.rounds.filter((r) => r !== third).map((r) => {
    const finals = r.name === "Finals";
    return col(r.name === "Seeding playoffs" ? "Extra Games" : r.name, r.note, r.series.map((s) => seriesCard(s, byId)).join("") + (finals ? champ : "")
      + (finals && third ? `<h4 class="bk-subhead">Third place</h4>${third.series.map((s) => seriesCard(s, byId)).join("")}` : ""),
      finals ? " bk-col-final" : "");
  });

  const rows = DATA.games.filter((g) => g.stage === "playoffs").map((g) => {
    const aWin = g.score_a > g.score_b;
    return `<tr><td class="left">${esc(g.date)}</td><td class="left">${esc(g.round || "")}</td>
      <td class="left">${teamScore(g.team_a, g.team_b, g.score_a, aWin, g.game_id)}</td>
      <td class="left">${teamScore(g.team_b, g.team_a, g.score_b, !aWin, g.game_id)}</td></tr>`;
  }).join("");
  const f = P.finals;
  const ttb = P.rounds.some((r) => r.series.some((s) => s.rule === "ttb"));
  return `
    <h1>${seasonName()} ${esc(playoffLabel())}</h1>
    <p class="muted">${P.champion && f
      ? `${esc(teamName(P.champion))} beat ${esc(teamName(P.runner_up))} ${f.wins[P.champion]}–${f.wins[P.runner_up]} in the Finals.`
      : "The playoffs are still going. Series update as LiveStats posts each game."}</p>
    <div class="action-row">
      <a class="chip-link" href="${href("leaders", "playoffs")}">${icon("star")}${esc(playoffLabel())} leaders${icon("chevron-right", "chip-chevron")}</a>
      <a class="chip-link" href="${href("awards", "season")}">${icon("award")}Season awards${icon("chevron-right", "chip-chevron")}</a>
      ${extraGamesLink()}
    </div>
    <div class="bracket bracket-results bracket-rounds" role="region" aria-label="${esc(playoffLabel())} bracket" tabindex="0"
      style="--bk-cols: ${columns.length}">${columns.join("")}</div>
    <p class="small muted bk-legend">${ttb ? '<span class="bk-ttb">2×</span> Twice-to-beat: that team advances with one win; its opponent must win twice. ' : ""}${P.rounds.some((r) => r.series.some((s) => /^[AB]\d/.test((s.seeds || [])[0] || ""))) ? "Seeds like A1 mean Group A, No. 1. " : ""}Numbers on the right are games won.</p>
    <h2>${esc(playoffLabel())} games</h2>
    <div class="table-wrap" tabindex="0" role="region" aria-label="${esc(playoffLabel())} games"><table>
      <thead><tr><th class="left">Date</th><th class="left">Round</th><th class="left">Team A</th><th class="left">Team B</th></tr></thead>
      <tbody>${rows || '<tr><td class="left muted" colspan="4">No playoff games yet.</td></tr>'}</tbody></table></div>`;
}

// ---------- Player of the Week (Collegiate Press Corps) ----------

function playersOfTheWeek() {
  const picks = DATA.player_of_the_week || [];
  if (!picks.length) return "";
  const wins = {};
  const keyOf = (w) => w.id || `${w.team}|${w.full_name}`;
  picks.forEach((w) => { if (w.full_name) wins[keyOf(w)] = (wins[keyOf(w)] || 0) + 1; });
  const cards = picks.map((w) => {
    const s = w.stats;
    if (!w.full_name) {
      return `<li class="pow-card pow-none">
        <div class="pow-week"><strong>${esc(w.week)}</strong>${w.dates ? `<span>${esc(w.dates)}</span>` : ""}</div>
        <div class="pow-player"><div><span class="muted">Not awarded this week</span></div></div></li>`;
    }
    const name = esc(w.full_name);
    const count = wins[keyOf(w)];
    return `<li class="pow-card" data-team="${esc(w.team)}">
      <div class="pow-week"><strong>${esc(w.week)}</strong>${w.dates ? `<span>${esc(w.dates)}</span>` : ""}</div>
      <div class="pow-player">
        ${teamLogo(w.team)}
        <div>
          ${w.id ? `<a href="${href("player/" + encodeURIComponent(w.id))}">${name}</a>` : name}${fsaBadge(w)}
          ${count > 1 ? `<span class="pow-count" title="Player of the Week ${count} times this season">×${count}</span>` : ""}
          <span class="pow-team">${esc(teamName(w.team))}</span>
        </div>
      </div>
      ${s ? `<div class="pow-stats">${s.gp} game${s.gp === 1 ? "" : "s"} (${s.wins}–${s.gp - s.wins}) · ${num(s.pts)} PTS · ${num(s.reb)} REB · ${num(s.ast)} AST · <strong>${rtNum(s.sp)} ${rtPlural()}</strong></div>` : ""}
    </li>`;
  }).join("");
  const source = DATA.player_of_the_week_source;
  return `<h2>Player of the Week · ${seasonName()}</h2>
    <p class="muted small">Picked each week by the Collegiate Press Corps.${DATA.meta.complete ? "" : " Updated as new weeks are announced."}
      ${picks.some((w) => w.stats) ? "Stats cover the games in each published week." : ""}
      ${source ? `<a class="icon-link" href="${esc(source)}" target="_blank" rel="noopener">Source${icon("external")}</a>` : ""}</p>
    <ol class="pow-grid">${cards}</ol>`;
}

// ---------- official awards (finished seasons) ----------

function officialAwards() {
  const A = DATA.awards || {};
  const P = DATA.playoffs;
  if (!P?.champion && !Object.keys(A).length) return "";
  const seasonRow = (id) => DATA.stages.season.players.find((p) => p.id === id);
  const card = (key, title, info, body) => `
    <section class="card award-card official-card" data-team="${esc(info.team)}">
      <header class="award-head">${icon(key === "champion" ? "trophy" : "award")}
        <div><h3>${esc(title)}</h3><span class="official-tag">Official</span></div></header>
      ${teamLogo(info.team, "award-watermark")}
      <div class="award-winner">${body}</div>
    </section>`;
  const playerBody = (info, line, stage = "season") => `
    <strong>${officialPlayerName(info, stage)}</strong>
    <span class="award-team">${esc(teamName(info.team))}</span>
    ${line ? `<span class="award-line">${line}</span>` : ""}`;
  const officialSp = DATA.official?.sp_leaders || [];
  const scoringPoints = (info, row) => {
    const published = officialSp.find((entry) => (info.id && entry.id === info.id) ||
      (entry.full_name === info.full_name && entry.team === info.team));
    if (published) return `${rtNum(published.value)} official ${rtPlural()}`;
    if (!row || isLimited()) return "";
    if (RT().check && !isNcaa()) return `${rtNum(row.sp)} calculated ${rtPlural()}`;
    return RT().estimated ? "" : `${rtNum(row.sp)} ${rtPlural()}`;
  };
  const seasonStats = (info) => {
    const row = seasonRow(info.id);
    const line = awardStatLine(row, [["pts", "PTS"], ["reb", "REB"], ["ast", "AST"], ["stl", "STL"], ["blk", "BLK"]]);
    return [scoringPoints(info, row), line].filter(Boolean).join(" · ");
  };

  const cards = [];
  if (P?.champion) {
    const f = P.finals;
    cards.push(card("champion", "Champion", { team: P.champion }, `
      <strong>${esc(teamName(P.champion))}</strong>
      <span class="award-team">def. ${esc(teamName(P.runner_up))} ${f.wins[P.champion]}–${f.wins[P.runner_up]}</span>
      <a class="icon-link small" href="${href("predictor")}">${esc(playoffLabel())} bracket${icon("chevron-right")}</a>`));
  }
  if (A.finals_mvp) {
    const a = A.finals_mvp.averages;
    cards.push(card("finals_mvp", "Finals MVP", A.finals_mvp, playerBody(A.finals_mvp, a
      ? `Finals (${a.gp} games) · ${awardStatLine(a, [["pts", "PTS"], ["reb", "REB"], ["ast", "AST"],
        ["stl", "STL"], ["blk", "BLK"], ["fg_pct", "FG%"]])}${a.source ? ` · <a href="${esc(a.source)}">Published averages</a>` : ""}`
      : "", "playoffs")));
  }
  for (const [key, label] of [["mvp", "Most Valuable Player"], ["roy", "Rookie of the Year"], ["foy", "Freshman of the Year"],
    ["dpoy", "Defensive Player of the Year"], ["mip", "Most Improved Player"]]) {
    if (A[key]) cards.push(card(key, label, A[key], playerBody(A[key], seasonStats(A[key]))));
  }

  // official team selections (Mythical Five, All-Defensive Team)
  const teamList = (title, list) => !list ? "" : `
    <section class="card award-card award-mythical official-card">
      <header class="award-head">${icon("star")}
        <div><h3>${esc(title)}</h3><span class="official-tag">Official</span></div></header>
      <ol class="award-list">${list.map((p) => {
        const stats = seasonStats(p);
        const inner = `${teamLogo(p.team)}
          <span class="award-player-text"><strong>${plainName(p)}</strong><span>${esc(teamName(p.team))}</span>
          ${stats ? `<small class="muted">${stats}</small>` : ""}</span>`;
        return `<li>${p.id
          ? `<a class="award-player" data-team="${esc(p.team)}" href="${href("player/" + encodeURIComponent(p.id), "season")}">${inner}</a>`
          : `<div class="award-player" data-team="${esc(p.team)}">${inner}</div>`}</li>`;
      }).join("")}</ol>
      ${list.length > 5 && title === "Mythical Five" ? `<p class="small muted">${list.length} players were named (a tie for the last spot).</p>` : ""}
    </section>`;
  const lists = teamList("Mythical Five", A.mythical) + teamList("All-Defensive Team", A.all_defensive);

  return `<h2>Official awards · ${seasonName()}</h2>
    ${DATA.stages.season.players.length ? `<p class="muted small">Player averages use the ${esc(stageLabel("season").toLowerCase())} unless labeled Finals.</p>` : ""}
    <div class="award-grid official-grid">${cards.join("")}</div>
    ${lists ? `<div class="official-lists">${lists}</div>` : ""}`;
}

// awards page for seasons without box scores: the official results only
function pageAwardsLimited() {
  const O = DATA.official || {};
  const sp = O.sp_leaders || [];
  const fsaList = O.fsa || [];
  return `
    <h1>${seasonName()} Awards</h1>
    ${limitedNotice("The awards below are the official winners.")}
    ${officialAwards()}
    ${playersOfTheWeek()}
    <h2>Statistical Points leaders</h2>
    ${sp.length ? `<p class="muted small">${esc(O.sp_leaders_note || "Official Statistical Points")}.</p>
      ${officialLeaderTable("official-sp", sp, "SP", { rank: true, decimals: RT().decimals })}`
      : '<p class="muted">The official SP ladder for this season isn’t published on the sources used here.</p>'}
    <section class="card rules-card">
      <h3>${icon("info")}Award rules before Season 88</h3>
      <ul>
        <li><strong>FSAs could win MVP</strong>${DATA.awards?.mvp?.fsa ? ` (${esc(DATA.awards.mvp.full_name)} did this season)` : ""}. The MVP went to the top of the SP race, local or foreign.</li>
        <li><strong>One FSA spot on the Mythical Five.</strong> The other four spots go to local players.</li>
        <li><strong>No Best FSA award.</strong> It was first given in Season 88.</li>
      </ul>
    </section>
    ${fsaList.length ? `<h2>Foreign student-athletes · ${seasonName()}</h2>
      <ul class="fsa-list">${fsaList.map((p) => `<li data-team="${esc(p.team)}">${teamLogo(p.team)}<span>${officialPlayerName(p)}</span><span class="muted small">${esc(p.team)}</span></li>`).join("")}</ul>
      ${O.fsa_note ? `<p class="small muted">${esc(O.fsa_note)}</p>` : ""}` : ""}`;
}

function ncaaAwardTable(key, rows, stats, empty) {
  const cols = [
    { key: "rank", label: "#", render: (_, i) => i + 1 },
    { key: "player", label: "Player", left: true, sticky: true, render: playerLink, sortValue: playerLabel },
    { key: "team", label: "Team", left: true, render: (p) => teamLink(p.team) },
    { key: "gp", label: "GP" },
    ...stats,
  ];
  return table("ncaa-" + key, cols, rows, { sortable: false, scrollLabel: key + " candidates", empty });
}

function ncaaMipRows(players, previousPlayers) {
  const key = (p) => `${p.id}|${p.jersey}`;
  const previous = new Map(previousPlayers.filter((p) =>
    p.qualified && Number.isFinite(p.sp) && /^\d+$/.test(p.jersey)).map((p) => [key(p), p]));
  return players.filter((p) => p.qualified && Number.isFinite(p.sp) && previous.has(key(p)))
    .map((p) => {
      const prior = previous.get(key(p));
      return { ...p, priorGp: prior.gp, priorPav: prior.sp, gain: Math.round((p.sp - prior.sp) * 100) / 100 };
    }).filter((p) => p.gain > 0)
    .sort((a, b) => b.gain - a.gain || b.sp - a.sp);
}

function ncaaExtraAwards() {
  const players = DATA.stages.season.players.filter((p) => p.qualified);
  const defense = players.map((p) => ({ ...p,
    defense: Math.round((p.dreb + 2 * p.stl + 2 * p.blk) * 10) / 10,
  })).sort((a, b) => b.defense - a.defense || b.blk - a.blk || b.stl - a.stl);
  const stat = (key, label, places = 1) => ({ key, label, render: (p) => num(p[key], places) });
  const leader = (p) => p ? `<span class="muted small"> · ${esc(fullName(p))} leads</span>` : "";
  return `
    <h2>Other NCAA award races · ${esc(stageLabel("season"))}</h2>
    <p class="small muted">Site estimates use regular-season box scores and the site’s ${DATA.meta.rules.min_games_share * 100}% games-played minimum. Official awards appear above when available.</p>
    <details class="card award-watch">
      <summary><strong>Defensive Player of the Year</strong>${leader(defense[0])}</summary>
      <p class="small muted">Box-score estimate per game: defensive rebounds + 2 × steals + 2 × blocks. Off-ball defense is outside this measure.</p>
      ${ncaaAwardTable("Defensive Player of the Year", defense.slice(0, 10), [
        stat("defense", "Def. score"), stat("dreb", "DREB"), stat("stl", "STL"), stat("blk", "BLK"),
      ], "No qualified defenders yet.")}
    </details>
    <details class="card award-watch" id="ncaa-mip-watch">
      <summary><strong>Most Improved Player</strong></summary>
      <p class="small muted">Biggest gains in estimated PAV per game from the previous season. Players must qualify in both seasons and match by team, box-score name and jersey number.</p>
      <div id="ncaa-mip-results"></div>
    </details>`;
}

function bindNcaaMip() {
  const panel = document.getElementById("ncaa-mip-watch");
  if (!panel) return;
  const results = panel.querySelector("#ncaa-mip-results");
  const previous = SEASONS.find((s) => s.league === "NCAA" && s.division === DATA.meta.division
    && s.number === DATA.meta.season - 1);
  const players = DATA.stages.season.players;
  let loaded = false;
  panel.addEventListener("toggle", async () => {
    if (!panel.open || loaded) return;
    if (!previous) {
      results.textContent = "The previous season is unavailable for this division.";
      loaded = true;
      return;
    }
    loaded = true;
    results.textContent = "Loading previous season…";
    try {
      const prior = await loadSeason(previous.season);
      const rows = ncaaMipRows(players, prior.stages.season.players);
      results.innerHTML = ncaaAwardTable("Most Improved Player", rows.slice(0, 10), [
        { key: "priorGp", label: "Prior GP" },
        { key: "priorPav", label: "Prior PAV", render: (p) => num(p.priorPav, 2) },
        { key: "sp", label: "Current PAV", render: (p) => num(p.sp, 2) },
        { key: "gain", label: "PAV gain", render: (p) => "+" + num(p.gain, 2) },
      ], "No qualifying year-over-year gains found.");
    } catch {
      loaded = false;
      results.textContent = "Couldn’t load the previous season. Close and reopen this section to retry.";
    }
  });
}

const AWARD_TREND_DASHES = [
  [], [7, 4], [2, 4], [9, 3, 2, 3], [5, 3, 2, 3, 2, 3],
  [10, 5], [4, 5], [8, 3, 5, 3], [12, 3, 2, 3], [4, 3, 4, 6],
];

function awardTrendPlayers(ranked) {
  return ranked.filter((p) => DATA.sp_trends[p.id]?.length).slice(0, 10);
}

function awardTrendDashes(players) {
  const teamCounts = new Map();
  return players.map(({ team }) => {
    const index = teamCounts.get(team) ?? 0;
    teamCounts.set(team, index + 1);
    return AWARD_TREND_DASHES[index];
  });
}

function awardTrendChart(award, ranked) {
  if (!["mvp", "rookie", "freshman", "fsa"].includes(awardView) || current.stage !== "season" || !DATA.sp_trends) return "";
  const players = awardTrendPlayers(ranked);
  if (!players.length) return "";
  const dashes = awardTrendDashes(players);
  const latest = Math.max(...players.map((p) => DATA.sp_trends[p.id].length));
  const group = players.length === 10 ? "the current top 10" : "the qualified contenders";
  return `<section class="card mvp-trend" id="mvp-trend" aria-labelledby="mvp-trend-title">
    <div class="mvp-trend-header">
      <div>
        <h3 id="mvp-trend-title">${esc(award.race)} over time</h3>
        <p class="muted">Running ${esc(RT().label)} averages for ${group} after each team game.${usesPublishedAwardSp() ? " The final point uses the published season average where available." : ""}</p>
      </div>
      ${players.length > 2 ? '<button type="button" data-trend-compare>Compare top two</button>' : ""}
    </div>
    <div class="mvp-trend-plot">
      <canvas aria-hidden="true"></canvas>
      <p class="mvp-trend-empty" hidden>Select a player to show their trend.</p>
    </div>
    <div class="mvp-trend-controls">
      <label for="mvp-trend-game">Team game <output id="mvp-trend-game-number" for="mvp-trend-game">${latest}</output></label>
      <input id="mvp-trend-game" type="range" min="1" max="${latest}" value="${latest}"${latest === 1 ? " disabled" : ""}>
      <button type="button" data-trend-reset>Show all</button>
    </div>
    <div class="mvp-trend-legend" role="group" aria-label="Show or hide a player line">
      ${players.map((p, i) => `<button type="button" data-trend-player="${i}" data-team="${esc(p.team)}" aria-pressed="true">
        <svg class="mvp-trend-swatch" viewBox="0 0 24 6" aria-hidden="true">
          <line x1="0" y1="3" x2="24" y2="3" stroke-dasharray="${dashes[i].join(" ") || "none"}"/>
        </svg>
        <span><strong>${esc(fullName(p))}</strong><small>${esc(p.team)}</small></span>
        <span class="mvp-trend-value"></span>
      </button>`).join("")}
    </div>
    <p class="small muted" data-trend-summary aria-live="polite"></p>
  </section>`;
}

let awardTrendResize;

function bindAwardTrend() {
  awardTrendResize?.disconnect();
  awardTrendResize = undefined;
  const panel = document.getElementById("mvp-trend");
  if (!panel) return;

  const players = awardTrendPlayers(spRanking(awardSet()[awardView].pick));
  const ratingLabel = RT().label;
  const series = players.map((p) => DATA.sp_trends[p.id]);
  const visible = new Set(players.map((_, i) => i));
  const plot = panel.querySelector(".mvp-trend-plot");
  const canvas = plot.querySelector("canvas");
  const ctx = canvas.getContext("2d");
  const slider = panel.querySelector("input");
  const output = panel.querySelector("output");
  const summary = panel.querySelector("[data-trend-summary]");
  const empty = panel.querySelector(".mvp-trend-empty");
  const buttons = [...panel.querySelectorAll("[data-trend-player]")];
  const colors = buttons.map((button) => getComputedStyle(button).getPropertyValue("--team-highlight").trim());
  const dashes = awardTrendDashes(players);
  const latest = Number(slider.max);
  const inset = { left: 46, right: 14, top: 14, bottom: 44 };
  const values = series.flat().filter(Boolean).map((point) => point.average);
  const step = Math.max(5, Math.ceil((Math.max(...values) - Math.min(...values)) / 30) * 5);
  const low = Math.floor(Math.min(...values) / step) * step;
  const high = Math.max(low + step, Math.ceil(Math.max(...values) / step) * step);
  let selected = latest;

  function draw() {
    if (!ctx) return;
    const { width, height } = canvas.getBoundingClientRect();
    if (width <= inset.left + inset.right || height <= inset.top + inset.bottom) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const w = width - inset.left - inset.right;
    const h = height - inset.top - inset.bottom;
    const x = (game) => inset.left + w * (latest === 1 ? 0.5 : (game - 1) / (latest - 1));
    const y = (average) => inset.top + h * (high - average) / (high - low);
    const theme = getComputedStyle(panel);
    const grid = theme.getPropertyValue("--line").trim();
    const muted = theme.getPropertyValue("--muted").trim();

    ctx.font = "12px system-ui";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    for (let tick = low; tick <= high; tick += step) {
      const yy = y(tick);
      ctx.fillStyle = muted;
      ctx.fillText(tick, inset.left - 8, yy);
      ctx.strokeStyle = grid;
      ctx.beginPath();
      ctx.moveTo(inset.left, yy);
      ctx.lineTo(width - inset.right, yy);
      ctx.stroke();
    }
    ctx.textAlign = "center";
    ctx.fillStyle = muted;
    const tickEvery = Math.max(1, Math.ceil((latest - 1) / Math.max(1, Math.floor(w / 30))));
    for (let game = 1; game <= latest; game++) {
      if (game === latest || ((game - 1) % tickEvery === 0 && latest - game >= tickEvery)) {
        ctx.fillText(game, x(game), height - 30);
      }
    }
    ctx.fillText("Team game", inset.left + w / 2, height - 10);
    ctx.save();
    ctx.translate(10, inset.top + h / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(`${ratingLabel} per game`, 0, 0);
    ctx.restore();

    ctx.strokeStyle = muted;
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.moveTo(x(selected), inset.top);
    ctx.lineTo(x(selected), inset.top + h);
    ctx.stroke();
    ctx.setLineDash([]);

    for (const [i, points] of series.entries()) {
      if (!visible.has(i)) continue;
      ctx.strokeStyle = ctx.fillStyle = colors[i];
      ctx.lineWidth = i < 2 ? 2.6 : 1.8;
      ctx.lineJoin = "round";
      ctx.setLineDash(dashes[i]);
      ctx.beginPath();
      points.forEach((point, j) => {
        if (!point) return;
        ctx.lineTo(x(j + 1), y(point.average));
      });
      ctx.stroke();
      ctx.setLineDash([]);
      const point = points[selected - 1];
      if (point) {
        ctx.beginPath();
        ctx.arc(x(selected), y(point.average), 4, 0, 2 * Math.PI);
        ctx.fill();
      }
    }
  }

  function selectGame(game) {
    selected = game;
    slider.value = output.value = String(game);
    const points = series.map((track) => track[game - 1]);
    buttons.forEach((button, i) => {
      const point = points[i];
      button.setAttribute("aria-pressed", String(visible.has(i)));
      const label = button.querySelector(".mvp-trend-value");
      label.textContent = point ? rtNum(point.average) : "—";
      const detail = point?.published_sp ? "Published final average" : point
        ? (point.game_sp === null ? "Sat out" : `${point.game_sp} ${ratingLabel} that game`) : "No average yet";
      button.title = detail;
      button.setAttribute("aria-label", `${fullName(players[i])}, ${point ? `${label.textContent} ${ratingLabel} per game, ` : ""}${detail}`);
    });
    const leader = [...visible].filter((i) => points[i])
      .sort((a, b) => points[b].average - points[a].average)[0];
    summary.textContent = leader === undefined ? "" :
      `After team game ${game}, ${fullName(players[leader])} leads the players shown at ${rtNum(points[leader].average)} ${ratingLabel} per game.`;
    empty.hidden = visible.size > 0;
    draw();
  }

  slider.addEventListener("input", () => selectGame(Number(slider.value)));
  canvas.addEventListener("pointerdown", (event) => {
    const { left, width } = canvas.getBoundingClientRect();
    const fraction = (event.clientX - left - inset.left) / (width - inset.left - inset.right);
    selectGame(Math.max(1, Math.min(latest, 1 + Math.round(fraction * (latest - 1)))));
  });
  buttons.forEach((button, i) => button.addEventListener("click", () => {
    if (visible.has(i)) visible.delete(i);
    else visible.add(i);
    selectGame(selected);
  }));
  panel.querySelector("[data-trend-reset]").addEventListener("click", () => {
    players.forEach((_, i) => visible.add(i));
    selectGame(selected);
  });
  panel.querySelector("[data-trend-compare]")?.addEventListener("click", () => {
    visible.clear();
    visible.add(0).add(1);
    selectGame(selected);
  });
  awardTrendResize = new ResizeObserver(draw);
  awardTrendResize.observe(plot);
  selectGame(latest);
}

function pageAwards() {
  if (isLimited()) return pageAwardsLimited();
  const R = DATA.meta.rules;
  const bonus = R.sp_win_bonus;
  const spStats = R.sp_assist_steal_weight === 1 ? "PTS + REB + AST + STL + BLK" : "PTS + REB + 2×AST + 2×STL + BLK";
  const AW = awardSet();
  if (!AW[awardView]) awardView = "mvp";
  const award = AW[awardView];
  const ranked = spRanking(award.pick);
  const rt = RT();
  const publishedAwardSp = usesPublishedAwardSp();
  const official = officialAwards();
  const rookieEligibility = DATA.rookie_eligibility;
  const stageComplete = current.stage === "season"
    && DATA.stages.season.standings.every((team) => team.gp >= DATA.meta.elim_games);

  const toggle = `<div class="seg" role="group" aria-label="Award race">
    ${Object.entries(AW).map(([k, a]) =>
      `<button type="button" data-award="${k}" aria-pressed="${awardView === k}" class="${awardView === k ? "active" : ""}">${a.label}</button>`).join("")}
  </div>`;

  const cols = [
    { key: "rank", label: "#", render: (p) => `<strong>${p.awardRank}</strong>` },
    { key: "player", label: "Player", left: true, sticky: true, sortValue: playerLabel,
      render: (p) => playerLink(p) + (isRookie(p) && awardView !== "rookie" ? ' <span class="badge badge-rookie" title="Rookie">R</span>' : "")
        + awardDisqualificationBadge(p)
        + (inLine(p) && award.canWin ? ' <span class="status-tag">Projected MVP</span>' : "")
        + (award.canWin && !award.waiting && !award.canWin(p) ? ' <span class="status-tag status-blocked" title="Team did not reach the semifinals">MVP ineligible</span>' : "")
        + (blocked(p) ? ' <span class="status-tag status-blocked" title="Only one FSA can make the Mythical Team">FSA limit</span>' : "") },
    { key: "team", label: "Team", left: true, render: (p) => teamLink(p.team) },
    { key: "gp", label: "GP" },
    { key: "wins", label: "W", title: "Team wins in games he played", render: (p) => p.totals.wins },
    { key: "sp", label: rt.label, title: `${rt.name} per game`, render: (p) =>
      `<strong class="sp-value">${rtNum(p.sp)}</strong>` },
    { key: "stats", label: rt.stats_label || "Stats ×2", title: rt.stats_title || `2 × (${spStats}), per game`,
      render: (p) => num(p.sp_parts.stats) },
    { key: "tov", label: "−TO", title: "Turnovers per game", render: (p) => `<span class="sp-minus">−${num(p.sp_parts.tov)}</span>` },
    ...(!isNcaa() || R.sp_penalty_points ? [{ key: "pen", label: "−T/U/DQ", title: R.sp_penalty_points
      ? `${R.sp_penalty_points} points per recorded technical, unsportsmanlike, or disqualifying foul, per game`
      : "Technical and unsportsmanlike foul deductions unavailable",
      render: (p) => !R.sp_penalty_points ? '<span class="muted">—</span>' : p.totals.penalty_fouls
        ? `<span class="sp-minus" title="${p.totals.penalty_fouls} total">−${num(p.sp_parts.penalty)}</span>` : '<span class="muted">0</span>' }] : []),
    ...(bonus ? [{ key: "bonus", label: "+Wins", title: `${bonus} points per win, per game`,
      render: (p) => `<span class="sp-plus">+${num(p.sp_parts.bonus)}</span>` }] : []),
    { key: "pts", label: "PTS", render: (p) => num(p.pts) },
    { key: "reb", label: "REB", render: (p) => num(p.reb) },
    { key: "ast", label: "AST", render: (p) => num(p.ast) },
    { key: "stl", label: "STL", render: (p) => num(p.stl) },
    { key: "blk", label: "BLK", render: (p) => num(p.blk) },
  ];

  const winners = awardWinners(award, ranked);
  const winnerIds = new Set(winners.map((p) => p.id));
  const inLine = (p) => winnerIds.has(p.id);
  const cutoff = winners.length ? winners[winners.length - 1].sp : Infinity;
  // an FSA who scored enough to make the team but is shut out by the one-FSA cap
  const blocked = (p) => award.fsaSlot && p.fsa && !awardDisqualification(p.id) && !inLine(p) && p.sp >= cutoff;
  const disqualifications = ranked.flatMap((p) => {
    const entry = awardDisqualification(p.id);
    return entry ? [`<p class="small muted">${esc(entry.reason)} <a href="${esc(entry.source)}">${esc(entry.source_label || "Commissioner’s explanation")}</a></p>`] : [];
  });
  return `
    <h1>${seasonName()} Awards</h1>
    ${isNcaa() ? official : ""}
    ${isNcaa() && !isNcaa102() ? ncaaExtraAwards() : ""}
    ${isNcaa102() ? "" : playersOfTheWeek()}
    ${isNcaa() && DATA.official?.sp_leaders?.length ? `<h2>Official PAVs</h2>
      <p class="muted small">${esc(DATA.official.sp_leaders_note || "Official Player Average Values")}. The race below is this site's estimate from the LiveStats box scores.</p>
      ${officialLeaderTable("official-pav", DATA.official.sp_leaders, "PAV", { rank: true, decimals: 2 })}` : ""}
    <h2>${esc(rt.name)} race${rt.estimated && !publishedAwardSp ? " (estimated)" : ""} · ${stageLabel(current.stage)}</h2>
    <p class="muted">${isNcaa()
      ? `The NCAA picks its MVP and Mythical Five by ${esc(rt.name)} (${rt.label}) per game. The PAVs here are estimates from the LiveStats box scores (see “How PAVs are counted”).`
      : esc(rt.check || "Every award is decided by UAAP Statistical Points (SPs) per game.")} ${current.stage === "season"
      ? (DATA.meta.complete || stageComplete ? `Final ${esc(stageLabel("season").toLowerCase())} numbers (${DATA.meta.elim_games || 14} games).` : `Projected from the ${esc(stageLabel("season").toLowerCase())} so far.`)
      : current.stage === "playoffs" ? `${esc(playoffLabel())} games only.` : `${stageLabel(current.stage)} only.`}</p>
    <div class="award-grid${isNcaa() && !isNcaa102() ? " award-grid-2" : ""}">
      ${Object.keys(AW).map(awardCard).join("")}
    </div>

    <h2 id="award-race">${esc(award.race)} · ${stageLabel(current.stage)}</h2>
    <div class="filters">${toggle}
      <span class="muted small">${award.canWin ? "All qualified players are ranked by estimated PAV. Only semifinalists can win MVP." : esc(award.who) + (publishedAwardSp ? " · Official scores use the published totals. Game-by-game breakdowns use documented fouls." : award.mustLeadOverall || award.fsaSlot ? "" : ` · ${award.size === 1 ? "the leader wins" : `top ${award.size} make the team`}`)}</span></div>
    ${awardTrendChart(award, ranked)}
    ${table("award-race", cols, ranked, { sortable: false, scrollLabel: award.race, empty: "No qualified players yet.",
      rowClass: (p) => (inLine(p) ? "row-award" : blocked(p) || awardDisqualification(p.id) ? "row-blocked" : "") })}
    ${disqualifications.join("")}

    <details class="sp-formula card">
      <summary class="sp-formula-head">${icon("info")}<strong>How ${rtPlural()} are counted</strong></summary>
      ${rt.steps ? `<ol>${rt.steps.map((x) => `<li>${x}</li>`).join("")}</ol>
      ${rt.check ? `<p class="small muted">${esc(rt.check)}</p>` : ""}` : `<ol>
        <li><code>${spStats}</code></li>
        <li>Multiply the result by <strong>2</strong></li>
        <li>Subtract <strong>turnovers</strong>${R.sp_penalty_points ? ` and <strong>${R.sp_penalty_points} points</strong> per recorded technical, unsportsmanlike, or disqualifying foul` : ""}</li>
        <li>Add <strong>${bonus} bonus points</strong> for each team win he played in</li>
        <li>Divide by <strong>games played</strong></li>
      </ol>
      <p class="small muted">${esc(rt.check || "Checked against the official Season 88 SP ladder: this formula reproduces every published value exactly.")}</p>`}
    </details>
    <p class="note">Players must appear in at least ${R.min_games_share * 100}% of their team’s games in the stage to qualify.
      ${isNcaa() ? `For NCAA Season 102 MVP, the player’s team must also have reached the semifinals. Rookie of the Year covers first-time NCAA seniors players; Freshman of the Year is limited to true first-year college players.`
        : rookieEligibility ? `${esc(rookieEligibility.description)} <a href="${esc(rookieEligibility.source)}">Reporting on the freshman cohorts</a>`
          : `Rookies are players listed as 1st year.${R.sp_penalty_points ? " Player foul deductions use available LiveStats play-by-play and documented rulings." : ""}`}
      ${isNcaa() ? "" : "One-and-done and two-and-through players are ineligible for Rookie of the Year."}</p>
    ${isNcaa102() ? ncaaExtraAwards() + playersOfTheWeek() : ""}
    ${isNcaa() ? "" : official}
    ${!isNcaa() && DATA.official?.sp_leaders?.length ? `<h2>Official Statistical Points</h2>
      <p class="muted small">${esc(DATA.official.sp_leaders_note)}.</p>
      ${officialLeaderTable("official-sp", DATA.official.sp_leaders, "SP", { rank: true, decimals: rt.decimals })}` : ""}`;
}

function bindAwardToggle() {
  bindNcaaMip();
  bindAwardTrend();
  document.querySelectorAll("[data-award]").forEach((b) => (b.onclick = () => {
    awardView = b.dataset.award;
    const fromCard = b.classList.contains("award-race-link");
    render();
    if (fromCard) document.getElementById("award-race")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }));
}

let leaderFilter = "all"; // all | local | fsa

function filterByOrigin(players) {
  if (!fsaEra()) return players;
  if (leaderFilter === "fsa") return players.filter((p) => p.fsa);
  if (leaderFilter === "local") return players.filter((p) => !p.fsa);
  return players;
}

function originToggle() {
  if (!fsaEra()) return "";
  return `<div class="seg" id="origin-seg">
    ${["all", "local", "fsa"].map((k) => `<button type="button" data-origin="${k}" aria-pressed="${leaderFilter === k}" class="${leaderFilter === k ? "active" : ""}">
      ${{ all: "All players", local: "Locals", fsa: "FSA" }[k]}</button>`).join("")}</div>`;
}

function bindOriginToggle() {
  document.querySelectorAll("[data-origin]").forEach((b) =>
    (b.onclick = () => { leaderFilter = b.dataset.origin; render(); }));
}

function rankedFor(cat) {
  return filterByOrigin(DATA.stages[current.stage].players)
    .filter((p) => p.ranks && p.ranks[cat])
    .sort((a, b) => a.ranks[cat] - b.ranks[cat]);
}

function pageLeadersLimited() {
  const O = DATA.official || {};
  return `
    <h1>${seasonName()} League Leaders</h1>
    ${limitedNotice("These are the official season leaders.")}
    ${O.stat_leaders?.length ? `<h2>Season stat leaders</h2>
      <p class="muted small">${esc(O.stat_leaders_note || "Official averages")}.</p>
      ${officialLeaderTable("official-stats", O.stat_leaders, "Average")}` : ""}
    ${O.sp_leaders?.length ? `<h2>Statistical Points leaders</h2>
      <p class="muted small">${esc(O.sp_leaders_note || "Official Statistical Points")}.</p>
      ${officialLeaderTable("official-sp-leaders", O.sp_leaders, "SP", { rank: true, decimals: RT().decimals })}` : ""}`;
}

function pageLeaders() {
  if (isLimited()) return pageLeadersLimited();
  const cats = DATA.meta.player_cats;
  const cards = LEADER_CATS.map((cat) => {
    const top = rankedFor(cat).slice(0, 5);
    const cols = [
      { key: "rank", label: "#", render: (p) => esc(p.ranks[cat]) },
      { key: "player", label: "Player", left: true, render: playerLink },
      { key: "team", label: "Team", left: true, render: (p) => teamLink(p.team) },
      { key: cat, label: cat.endsWith("pct") ? "%" : "Avg", render: (p) => cat === "sp"
        ? `<strong>${rtNum(p.sp)}</strong>` : `<strong>${num(p[cat])}</strong>` },
    ];
    return `<section class="card leader-card">
      <h3>${esc(cats[cat])}${cat.endsWith("pct") ? "" : " per game"} <a class="icon-link" href="${href("rankings/" + cat)}">Full ranking${icon("chevron-right")}</a></h3>
      ${table("leader-" + cat, cols, top, { sortable: false, compact: true, empty: "No qualified players yet." })}
    </section>`;
  }).join("");

  const R = DATA.meta.rules;
  return `
    <h1>${stageLabel(current.stage)} League Leaders</h1>
    <div class="filters">${originToggle()}</div>
    <div class="leader-grid">${cards}</div>
    <p class="note">Numbers on the left are league ranks among all qualified players.
      To qualify, a player must play in at least ${R.min_games_share * 100}% of his team's games in the stage.
      FG% and FGM also need ${R.min_fga_total}+ total FGA; 3P% and 3PM need ${R.min_3pa_total}+ total 3PA;
      FT% and FTM need ${R.min_fta_total}+ total FTA.</p>`;
}

function pageRanking(cat) {
  if (isLimited()) return pageLeadersLimited();
  const label = DATA.meta.player_cats[cat];
  if (!label) return `<p>Unknown category.</p>`;
  const rows = rankedFor(cat);
  const cols = [
    { key: "rank", label: "Rank", render: (p) => `<strong>${p.ranks[cat]}</strong>` },
    { key: "player", label: "Player", left: true, render: playerLink },
    { key: "team", label: "Team", left: true, render: (p) => teamLink(p.team) },
    { key: "gp", label: "GP" },
    { key: cat, label: esc(label), render: (p) => cat === "sp"
      ? `<strong>${rtNum(p.sp)}</strong>` : `<strong>${num(p[cat])}</strong>` },
  ];
  if (PCT_SUPPORT[cat]) {
    const [m, a] = PCT_SUPPORT[cat];
    cols.push({ key: m, label: m.toUpperCase().replace("FG3", "3P") + "/G", render: (p) => num(p[m]) });
    cols.push({ key: a, label: a.toUpperCase().replace("FG3", "3P") + "/G", render: (p) => num(p[a]) });
    cols.push({ key: "tot", label: "Total", render: (p) => `${p.totals[m]}-${p.totals[a]}` });
  } else {
    cols.push({ key: "tot", label: "Total", render: (p) => num(p.totals[cat], cat === "min" ? 1 : 0) });
  }
  const others = LEADER_CATS.map((c) =>
    `<a href="${href("rankings/" + c)}" class="cat-pill${c === cat ? " active" : ""}"${c === cat ? ' aria-current="page"' : ""}>${esc(DATA.meta.player_cats[c])}</a>`).join("");
  return `
    <h1>${stageLabel(current.stage)} Ranking: ${esc(label)}</h1>
    <div class="filters">${originToggle()}</div>
    <nav class="cat-pills" aria-label="Ranking categories">${others}</nav>
    ${table("ranking", cols, rows, { sortable: false, scrollLabel: label + " rankings", empty: "No qualified players yet." })}`;
}

// filters for the players page
const pf = { team: "", q: "", qualified: false };

function qualifiedForPlayerColumn(player, key) {
  if (!player.qualified) return false;
  const rules = DATA.meta.rules;
  if (key === "fg_pct" || key === "fgm") return player.totals.fga >= rules.min_fga_total;
  if (key === "fg3_pct" || key === "fg3m") return player.totals.fg3a >= rules.min_3pa_total;
  if (key === "ft_pct" || key === "ftm") return player.totals.fta >= rules.min_fta_total;
  return true;
}

function playerRosterCols(showTeam = true) {
  const cols = [
    { key: "player", label: "Player", left: true, sticky: true, render: playerLink, sortValue: playerLabel },
  ];
  if (showTeam) cols.push({ key: "team", label: "Team", left: true, render: (p) => teamLink(p.team), sortValue: (p) => p.team });
  cols.push(
    { key: "jersey", label: "#", title: "Jersey number", render: (p) => esc(p.jersey), sortValue: (p) => Number(p.jersey) },
    ...(!isNcaa() ? [{ key: "position", label: "POS", title: "Position", value: (p) => p.position || DATA.player_profiles?.[p.id]?.position,
      render: (p) => esc(p.position || DATA.player_profiles?.[p.id]?.position || "—") }] : []),
  );
  return cols;
}

function playerCols({ showTeam = true, showYear = false } = {}) {
  return [
    ...playerRosterCols(showTeam),
    ...(showYear ? [{ key: "year", label: "Year", left: true,
      sortValue: (p) => playerSeasonStanding(p).rank,
      render: (p) => esc(playerSeasonStanding(p).label || "—"),
    }] : []),
    { key: "gp", label: "GP" }, { key: "gs", label: "GS" },
    ...(!isLimited() ? [playerSpColumn()] : []),
    statCol("pts", "PTS"), statCol("min", "MIN"), statCol("reb", "REB"), statCol("ast", "AST"),
    statCol("stl", "STL"), statCol("blk", "BLK"), statCol("tov", "TO", { rank: false }),
    statCol("pf", "PF", { rank: false }), statCol("plus_minus", "+/-", { rank: false, fmt: signed }),
    statCol("fgm", "FGM"), statCol("fga", "FGA"), statCol("fg_pct", "FG%"),
    statCol("fg3m", "3PM"), statCol("fg3a", "3PA"), statCol("fg3_pct", "3P%"),
    statCol("ftm", "FTM"), statCol("fta", "FTA"), statCol("ft_pct", "FT%"),
  ];
}

function rosterPlayer(id, profile) {
  const [team] = id.split("|");
  return { id, team, player: profile.full_name, jersey: profile.jersey, fsa: profile.fsa };
}

function hasCompleteBoxScoreArchive() {
  return DATA.meta.box_score_archive && !DATA.meta.missing_box_scores?.length;
}

function seasonAppearanceIds() {
  return new Set([...DATA.stages.season.players, ...(DATA.stages.playoffs?.players || [])].map((p) => p.id));
}

function playersWithoutAppearances() {
  const profiles = Object.entries(DATA.player_profiles || {}).map(([id, profile]) => rosterPlayer(id, profile));
  if (isNcaa()) {
    const activeIds = seasonAppearanceIds();
    return profiles.filter((p) => !activeIds.has(p.id));
  }
  const stage = DATA.stages[current.stage];
  const teams = new Set(stage.standings.filter((team) => team.gp > 0).map((team) => team.team));
  const activeIds = new Set(stage.players.map((p) => p.id));
  const roster = new Map([...profiles, ...DATA.stages.season.players, ...(DATA.stages.playoffs?.players || [])]
    .map((p) => [p.id, p]));
  return [...roster.values()].filter((p) => teams.has(p.team) && !activeIds.has(p.id));
}

function dnpRoster(tableId, rows, showTeam = true) {
  if (!rows.length) return "";
  if (!isNcaa()) return `<h2>Reserves · ${stageLabel(current.stage)}</h2>
    ${table(tableId, playerRosterCols(showTeam), rows, { sortable: false, scrollLabel: "Reserves" })}`;
  const cols = [{ key: "player", label: "Player", left: true, render: playerLink }];
  if (showTeam) cols.push({ key: "team", label: "Team", left: true, render: (p) => teamLink(p.team) });
  const showReserves = hasCompleteBoxScoreArchive();
  cols.push({ key: "status", label: "Status", render: () => `<span class="status-tag">${showReserves ? "Reserve" : "DNP"}</span>` });
  return `<h2>${showReserves ? "Reserves" : "No appearances recorded"} · ${seasonName()}</h2>
    ${table(tableId, cols, rows, { sortable: false })}`;
}

function pagePlayersLimited() {
  const roster = DATA.published_roster;
  return `
    <h1>${seasonName()} ${roster ? "Rosters" : "Players"}</h1>
    ${roster ? publishedRosterTable(roster) : limitedNotice("Player stats need box scores, which aren't available for this season.")}
    ${DATA.meta.box_score_archive ? `<div class="action-row">
      <a class="chip-link" href="${href("players", "season")}">Player stats${icon("chevron-right", "chip-chevron")}</a>
    </div>
    <h2>Available box scores</h2>
      <ul>${DATA.games.filter((game) => DATA.box_scores[game.game_id]).map((game) =>
        `<li><a href="${href("game/" + game.game_id)}">${esc(game.date)} · ${game.team_a} ${game.score_a}–${game.score_b} ${game.team_b}</a></li>`).join("")}</ul>` : ""}
    <div class="action-row">
      <a class="chip-link" href="${href("leaders")}">${icon("star")}Official stat leaders${icon("chevron-right", "chip-chevron")}</a>
      <a class="chip-link" href="${href("awards")}">${icon("award")}Awards and Mythical Five${icon("chevron-right", "chip-chevron")}</a>
      ${!isNcaa() ? `<a class="chip-link" href="${href("career-coverage", "season")}">Career stats coverage${icon("chevron-right", "chip-chevron")}</a>` : ""}
    </div>`;
}

function publishedRosterTable(roster, code) {
  const showRosterDetails = isLimited() || DATA.meta.box_score_archive;
  const activeIds = seasonAppearanceIds();
  const completeArchive = hasCompleteBoxScoreArchive();
  const normalize = (value) => value.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "");
  const query = normalize(pf.q.trim());
  const teamFilter = code || pf.team;
  const teams = Object.entries(roster.teams).filter(([team]) => !teamFilter || team === teamFilter);
  const aliases = new Set(Object.entries(DATA.player_aliases || {})
    .filter(([alias]) => normalize(alias.split("|")[1]).includes(query))
    .map(([, id]) => id));
  const rows = teams.flatMap(([team, players]) => players
      .filter((player) => code || aliases.has(`${team}|${player.short_name}`) ||
        [player.name, player.short_name, playerDisplayName(`${team}|${player.short_name}`, player.short_name)]
          .some((name) => normalize(name).includes(query)))
      .map((player) => {
        const id = `${team}|${player.short_name}`;
        return { ...player, team, status: activeIds.has(id) ? "Lineup" : completeArchive ? "Reserve" : player.status };
      }));
  const cols = [
    ...(showRosterDetails ? [{ key: "jersey", label: "#" }] : []),
    { key: "name", label: "Player", left: true, render: (p) =>
      `<a href="${href("player/" + encodeURIComponent(`${p.team}|${p.short_name}`), "season")}">${esc(playerDisplayName(`${p.team}|${p.short_name}`, p.short_name))}</a>` },
    ...(!code ? [{ key: "team", label: "Team", left: true, render: (p) => teamLink(p.team) }] : []),
    ...(rows.some((p) => p.status) || teams.some(([, players]) => players.some((p) => p.status))
      ? [{ key: "status", label: "Roster status", left: true }] : []),
    ...(showRosterDetails ? [
      { key: "position", label: "Position", left: true },
      { key: "height", label: "Height", left: true, render: (p) => p.height ? esc(formatPlayerHeight(p.height)) : "—" },
      { key: "year", label: "Listed year" },
    ] : []),
  ];
  const filters = code ? "" : `<div class="filters">
    <label class="search-field">${icon("search")}<span class="sr-only">Search players</span>
      <input type="search" id="pf-q" placeholder="Search player…" value="${esc(pf.q)}" /></label>
    <select id="pf-team" aria-label="Team"><option value="">All teams</option>
      ${Object.keys(roster.teams).map((team) =>
        `<option value="${esc(team)}"${pf.team === team ? " selected" : ""}>${esc(teamName(team))}</option>`).join("")}
    </select>
    <span class="muted small">${rows.length} listed ${rows.length === 1 ? "player" : "players"}</span>
  </div>`;
  const lineupTeams = roster.lineup_teams || [];
  const lineupNote = code
    ? (lineupTeams.includes(code) ? "Player names cross-checked against the Smart GigaPlay lineup graphic." : "")
    : (lineupTeams.length ? `Smart GigaPlay lineup coverage · ${lineupTeams.join(", ")}.` : "");
  return `${code && isLimited() ? "<h2>Roster</h2>" : ""}
    <p class="muted small">${showRosterDetails ? `Playing years come from the published roster. ${DATA.meta.box_score_archive
        ? `${boxScoreCoverage(DATA, code)}.` : "Season 84 player box scores are incomplete."}
      <a href="${esc(roster.source)}">Roster source</a>
      ${esc(lineupNote)} ${esc(roster.lineup_notes?.[teamFilter] || "")}` : esc(roster.source_label)}</p>
    ${filters}
    ${table("published-roster", cols, rows, { sortable: false, scrollLabel: "Published roster",
      empty: "No roster entries match these filters." })}`;
}

function pagePlayers() {
  const archiveStats = DATA.meta.box_score_archive;
  if (isLimited() && !archiveStats) return pagePlayersLimited();
  const stagePlayers = DATA.stages[current.stage].players;
  const showRanks = !archiveStats || stagePlayers.some((player) => Object.keys(player.ranks || {}).length);
  const query = pf.q.trim().toLowerCase();
  const aliasMatches = new Set(Object.entries(DATA.player_aliases || {})
    .filter(([alias]) => alias.split("|")[1].toLowerCase().includes(query))
    .map(([, playerId]) => playerId));
  const matchesFilters = (p) => (!pf.team || p.team === pf.team) &&
    (!query || p.player.toLowerCase().includes(query) || playerLabel(p).toLowerCase().includes(query) ||
      aliasMatches.has(p.id) ||
      DATA.player_profiles?.[p.id]?.full_name?.toLowerCase().includes(query));
  let rows = filterByOrigin(stagePlayers).filter(matchesFilters);
  const dnp = pf.qualified ? [] : filterByOrigin(playersWithoutAppearances()).filter(matchesFilters);
  const selectedStat = (sortState.players || { key: "pts" }).key;
  if (pf.qualified) rows = rows.filter((p) => qualifiedForPlayerColumn(p, selectedStat));

  const shootingRule = {
    fg_pct: " + 30 FGA", fgm: " + 30 FGA",
    fg3_pct: " + 30 3PA", fg3m: " + 30 3PA",
    ft_pct: " + 30 FTA", ftm: " + 30 FTA",
  }[selectedStat] || "";

  const teamOpts = Object.keys(DATA.teams).sort().map((t) =>
    `<option value="${t}" ${pf.team === t ? "selected" : ""}>${t}</option>`).join("");
  return `
    <h1>${stageLabel(current.stage)} Player Stats</h1>
    <div class="filters">
      <label class="search-field">${icon("search")}<span class="sr-only">Search players</span>
        <input type="search" id="pf-q" placeholder="Search player…" value="${esc(pf.q)}" /></label>
      <select id="pf-team" aria-label="Team"><option value="">All teams</option>${teamOpts}</select>
      ${originToggle()}
      <label class="check" title="Applies the qualification rules for the selected stat"><input type="checkbox" id="pf-qual" ${pf.qualified ? "checked" : ""}/> Qualified only (50% of team games${shootingRule})</label>
      <span class="muted small">${rows.length} ${rows.length === 1 ? "player" : "players"} · per-game averages · ${showRanks
        ? "#n = league rank" : esc(boxScoreCoverage(DATA, pf.team, current.stage))} · click a column to sort</span>
    </div>
    <p class="muted small">Year shows class standing or a documented One-and-done or Two-and-through designation. A dash means the year is unconfirmed.</p>
    ${table("players", playerCols({ showYear: true }), rows, {
      defaultKey: "pts", scrollLabel: "Player stats", empty: "No player stats match these filters.",
    })}
    ${dnpRoster("players-dnp", dnp)}`;
}

function bindPlayerFilters() {
  const q = document.getElementById("pf-q");
  if (!q) return;
  q.oninput = () => { pf.q = q.value; render(); const el = document.getElementById("pf-q"); el.focus(); el.setSelectionRange(el.value.length, el.value.length); };
  document.getElementById("pf-team").onchange = (e) => { pf.team = e.target.value; render(); };
  const qualified = document.getElementById("pf-qual");
  if (qualified) qualified.onchange = (e) => { pf.qualified = e.target.checked; render(); };
}

const playerYearHistory = new Map();

function playerSeasonStanding(player, data = DATA, documentedYear) {
  const profile = data.player_profiles?.[player.id];
  const year = profile?.year || documentedYear || playerYearHistory.get(data.meta.key)?.get(player.id);
  if (profile?.one_and_done_source || year === "One-and-done") return { label: "One-and-done", rank: 6 };
  if (isTwoAndThrough(profile) || year === "Two-and-through") return { label: "Two-and-through", rank: 7 };
  const ordinal = Number(/^([1-9]\d*)(?:st|nd|rd|th) year$/i.exec(year || "")?.[1]) || null;
  const label = profile?.college_standing || (ordinal
    ? ["Freshman", "Sophomore", "Junior", "Senior"][Math.min(ordinal, 4) - 1] : "");
  const rank = ({ Freshman: 1, Sophomore: 2, Junior: 3, Senior: 4, "Graduate student": 5 })[label] ?? null;
  return { label, rank };
}

async function loadPlayerYearHistory(selected) {
  const key = selected.meta.key;
  if (playerYearHistory.has(key) || selected.meta.league === "NCAA") return;
  const missing = new Set(Object.values(selected.stages).flatMap(({ players }) => players || [])
    .map((player) => player.id).filter((id) => !selected.player_profiles?.[id]?.year));
  if (!missing.size) return;
  const { seasons, partial } = await loadPlayerHistorySeasons(selected);
  const years = new Map();
  for (const id of missing) {
    const row = playerHistoryRows(id, selected.player_profiles?.[id], seasons)
      .find((entry) => entry.season === selected.meta.season);
    if (row?.year && !row.yearIsMinimum) years.set(id, row.year);
  }
  if (!partial || !playerYearHistory.has(key)) playerYearHistory.set(key, years);
}

function timelineYears(rows, verifiedDebut, excludedSeasons = []) {
  const appearances = rows.filter((row) => row.competed);
  const firstRecorded = appearances.at(-1)?.season;
  const listedDebut = appearances.slice().reverse().map((row) => {
    if (row.honors.some(({ key }) => key === "roy")) return row.season;
    const year = row.year?.match(/^(\d+)(?:st|nd|rd|th) (?:year|UAAP season)$/);
    return year ? row.season - Number(year[1]) + 1 : undefined;
  }).find((debut) => debut && debut <= firstRecorded);
  const debut = verifiedDebut ?? listedDebut ?? firstRecorded;
  for (const row of rows) {
    const year = debut ? row.season - debut + 1 - excludedSeasons.filter((n) => n >= debut && n <= row.season).length : 0;
    if (year < 1 || (!row.competed && !row.documentedSeason)) {
      row.year = undefined;
      continue;
    }
    row.year = `${year}${{ 1: "st", 2: "nd", 3: "rd" }[year] || "th"} year`;
    row.yearIsMinimum = !verifiedDebut && !listedDebut;
  }
  return rows;
}

function transferEligibilityFields(eligibility) {
  if (!eligibility) return "";
  const seasons = (n) => `${n} ${n === 1 ? "season" : "seasons"}`;
  const remaining = Number.isInteger(eligibility.remaining)
    ? `${seasons(eligibility.remaining)} after Season ${eligibility.after}${eligibility.cap_only ? " (under the cap)" : eligibility.estimated ? " (projected)" : ""}`
    : "Unconfirmed";
  return `
    <div><dt>Eligibility remaining:</dt><dd>${esc(remaining)}</dd></div>
    <div><dt>Transfer deduction:</dt><dd>${seasons(eligibility.deducted)}</dd></div>`;
}

function formatPlayerHeight(height) {
  const match = /^(\d+)'(\d|1[01])$/.exec(height || "");
  if (!match) return height || "Unlisted";
  const [, feet, inches] = match;
  const cm = Math.round((Number(feet) * 12 + Number(inches)) * 2.54);
  return `${feet}′${inches}″ (${cm} cm)`;
}

const FIRST_PLAYER_HISTORY_SEASON = 84;

const HISTORY_AWARD_LABELS = {
  mvp: "MVP", finals_mvp: "Finals MVP", roy: "Rookie of the Year",
  mythical: "Mythical Five",
};

function finalFourResult(bracket, team) {
  const semi = bracket?.semis?.find((series) => series.teams.includes(team));
  if (!semi) return "";

  const finals = bracket.finals;
  const reachedFinals = finals?.teams.includes(team);
  const series = reachedFinals ? finals : semi;
  const winner = series.winner;
  if (!winner) return "Reached the Final Four. Result pending.";
  const loser = series.teams.find((entry) => entry !== winner);
  const seed = (entry) => `No. ${bracket.seeds.indexOf(entry) + 1} ${entry}`;
  const score = `${series.wins[winner]}–${series.wins[loser]}`;
  if (reachedFinals) {
    const finish = winner === team ? "Won the championship" : "Lost in the Finals";
    return `${finish}. ${winner} def. ${loser}, ${score}.`;
  }
  if (winner === team) return "Won the semifinal. Finals result pending.";
  return `Lost in the semifinals. ${seed(winner)} def. ${seed(loser)}, ${score}. ${seed(semi.teams[0])} had the twice-to-beat advantage.`;
}

function playerHistoryRows(id, profile, seasons) {
  const statsBySeason = new Map(seasons.map((data) => [data.meta.season, data]));
  const activeSeason = seasons[0].meta.season;
  const archive = statsBySeason.get(FIRST_PLAYER_HISTORY_SEASON);
  const rosterProfiles = archive?.player_profiles || {};
  const knownIds = { ...profile?.history_ids, [activeSeason]: id };
  const archiveId = knownIds[FIRST_PLAYER_HISTORY_SEASON];
  const rosterId = activeSeason === FIRST_PLAYER_HISTORY_SEASON || Object.hasOwn(rosterProfiles, archiveId)
    ? archiveId
    : Object.keys(rosterProfiles).find((key) =>
      Object.entries(rosterProfiles[key].history_ids || {}).some(([n, value]) => knownIds[n] === value));
  const roster = rosterProfiles[rosterId];
  const initialIds = { ...roster?.history_ids, ...knownIds };
  const relatedProfiles = seasons.flatMap((data) => {
    const number = data.meta.season;
    const profiles = data.player_profiles || {};
    const knownId = initialIds[number];
    if (knownId) return profiles[knownId] ? [{ id: knownId, number, profile: profiles[knownId] }] : [];
    const match = Object.entries(profiles).find(([, candidate]) =>
      Object.entries(candidate.history_ids || {}).some(([n, value]) => initialIds[n] === value));
    return match ? [{ id: match[0], number, profile: match[1] }] : [];
  });
  const historyIds = Object.assign({}, ...relatedProfiles.map((match) =>
    ({ ...match.profile.history_ids, [match.number]: match.id })), initialIds);
  const careerProfile = profile?.competition_seasons ? profile :
    relatedProfiles.find((match) => match.profile.competition_seasons)?.profile;
  const notes = Object.assign({}, ...relatedProfiles.map((match) => match.profile.season_notes), profile?.season_notes);
  const played = careerProfile?.competition_seasons || [];
  const transfers = careerProfile?.transfer_deductions || {};
  const seasonNumbers = [...new Set([...statsBySeason.keys(), ...Object.keys(notes).map(Number)])];
  const rows = seasonNumbers.filter((season) => season >= FIRST_PLAYER_HISTORY_SEASON).sort((a, b) => b - a).flatMap((season) => {
    const data = statsBySeason.get(season);
    const archived = season === FIRST_PLAYER_HISTORY_SEASON && roster;
    const note = notes[season] || (archived ? {
      team: rosterId.split("|")[0], text: roster.roster_status,
      source: (roster.roster_status === "Reserve" && archive.published_roster.reserve_sources?.[rosterId.split("|")[0]])
        || archive.published_roster.source,
    } : undefined);
    const [currentTeam, boxName] = (profile?.history_id || id).split("|");
    const seasonId = archived ? rosterId : historyIds[season] ||
      (!roster || season === activeSeason ? `${note?.team || currentTeam}|${boxName}` : undefined);
    const stats = data?.stages.season.players.find((p) => p.id === seasonId);
    const playoffStats = data?.stages.playoffs?.players.find((p) => p.id === seasonId);
    const seasonProfile = data?.player_profiles?.[seasonId];
    const officialStats = data?.official?.archived_player_stats?.[seasonId];
    const statKeys = { "Points per game": "pts", "Rebounds per game": "reb", "Assists per game": "ast",
      "Steals per game": "stl", "Blocks per game": "blk" };
    const archiveStats = archived ? {
      ...Object.fromEntries((data.official?.stat_leaders || [])
        .filter(({ id, cat }) => id === seasonId && statKeys[cat])
        .map(({ cat, value }) => [statKeys[cat], value])),
      ...officialStats,
    } : null;
    const team = stats?.team || playoffStats?.team || note?.team || (seasonProfile ? seasonId.split("|")[0] : undefined);
    const fullName = seasonProfile?.full_name || profile?.full_name;
    const honors = Object.entries(HISTORY_AWARD_LABELS).flatMap(([key, label]) => {
      const award = data?.awards?.[key];
      if (!award) return [];
      return [award].flat().filter((winner) => winner.id ? winner.id === seasonId
        : winner.full_name && (winner.full_name === fullName || (archived && rosterId ===
          `${winner.team}|${winner.full_name[0]}. ${winner.full_name.split(" ").at(-1)}`))
          && (team ? winner.team === team : data.meta.limited))
        .map((winner) => ({ key, label, team: winner.team }));
    });
    if (!stats && !playoffStats && !note && !honors.length && !seasonProfile) return [];

    const seasonTeam = team || honors[0]?.team;
    const playedYear = played.includes(season) ? played.filter((n) => n <= season).length : undefined;
    const transfer = transfers[season];
    const eligibilityUsed = (playedYear || transfer) && careerProfile?.eligibility_limit
      ? played.filter((n) => n <= season).length + Object.entries(transfers)
        .reduce((total, [n, entry]) => total + (Number(n) <= season ? entry.deducted : 0), 0)
      : undefined;
    const competed = stats || playoffStats || playedYear || honors.length || (archiveStats && Object.keys(archiveStats).length);
    const linkId = stats?.id || playoffStats?.id || (seasonProfile ? seasonId : undefined);
    return [{
      ...stats,
      ...(!stats ? archiveStats : {}),
      id: linkId,
      shortName: linkId?.split("|")[1],
      displayName: linkId && playerDisplayName(linkId, linkId.split("|")[1], data),
      season,
      team: seasonTeam,
      height: seasonProfile?.height,
      heightSource: seasonProfile?.height_source || (archived ? archive.published_roster.source : undefined),
      playedYear,
      transfer,
      eligibilityUsed,
      eligibilityLimit: careerProfile?.eligibility_limit,
      archiveIncomplete: Boolean(archived && (competed ||
        (roster.roster_status !== "Reserve" && !(careerProfile?.timeline_debut > season)))),
      competed: Boolean(competed),
      documentedSeason: Boolean(notes[season]),
      year: archived ? (competed ? note?.year || seasonProfile?.year : undefined) : seasonProfile?.year || note?.year,
      status: seasonProfile?.career_status,
      playoffGames: playoffStats?.gp,
      note: stats || playoffStats ? undefined : note,
      listedReserve: !stats && !playoffStats && !note && seasonProfile?.lineup_status === "Reserve",
      rosterOnly: Boolean(seasonProfile && !archived && !stats && !playoffStats && !note),
      statsSource: !stats && archiveStats && Object.keys(archiveStats).length ? officialStats?.source || data.official.stat_leaders_source : "",
      honors,
      champion: Boolean(competed && seasonTeam && data?.playoffs?.champion === seasonTeam),
      finalFour: competed && seasonTeam ? finalFourResult(data?.playoffs, seasonTeam) : "",
    }];
  });
  return timelineYears(rows, careerProfile?.timeline_debut, careerProfile?.timeline_excluded_seasons);
}

function playerProfileAwards(rows) {
  const seasons = rows.filter((row) => row.champion || row.honors.length);
  if (!seasons.length) return "";
  return `<h2 id="player-awards-title">Awards</h2>
    <ul class="player-award-seasons">${seasons.map((row) => `<li>
      <h3>Season ${row.season} <span>· ${esc(row.team)}</span></h3>
      <ul class="player-award-list">
        ${row.champion ? `<li>${icon("trophy", "history-champion")} Champion</li>` : ""}
        ${row.honors.map(({ key, label }) =>
          `<li>${key === "mvp" ? icon("star", "player-award-star") : ""}${esc(label)}</li>`).join("")}
      </ul>
    </li>`).join("")}</ul>`;
}

function playerHistoryHeight(rows, activeSeason) {
  return rows.filter((row) => row.height && row.id)
    .sort((a, b) => Math.abs(a.season - activeSeason) - Math.abs(b.season - activeSeason) || a.season - b.season)[0];
}

const CAREER_COUNT_STATS = [
  ["pts", "PTS"], ["reb", "REB"],
  ["ast", "AST"], ["stl", "STL"], ["blk", "BLK"], ["tov", "TO"],
];
const CAREER_SHOOTING_STATS = [
  ["fg_pct", "FG%", "FGM–FGA", "fgm", "fga"],
  ["fg3_pct", "3P%", "3PM–3PA", "fg3m", "fg3a"],
  ["ft_pct", "FT%", "FTM–FTA", "ftm", "fta"],
];

function playerCareerStats(rows, seasons, partial = false, split = "all") {
  const dataBySeason = new Map(seasons.map((data) => [data.meta.season, data]));
  const includesStage = (stage) => stage !== "extra" && (split === "all" || gameInStage({ stage }, split));
  const gaps = [];
  const games = [];
  for (const row of rows) {
    if (row.season < FIRST_PLAYER_HISTORY_SEASON) continue;
    const data = dataBySeason.get(row.season);
    const teamGames = data?.games.filter((game) => includesStage(game.stage) &&
      (game.team_a === row.team || game.team_b === row.team)) || [];
    if (row.archiveIncomplete) {
      if (!data?.meta.box_score_archive) {
        if (split === "all" || teamGames.length) gaps.push(`Season ${row.season} player box scores are unavailable`);
        continue;
      }
      if (teamGames.some((game) => !data.box_scores[game.game_id]?.[row.team])) {
        gaps.push(`Season ${row.season} has incomplete box scores for ${row.team}`);
        continue;
      }
    }
    if (!row.competed) continue;
    const expected = split === "all" ? (row.gp || 0) + (row.playoffGames || 0)
      : data?.stages[split]?.players.find((player) => player.id === row.id)?.gp || 0;
    const recorded = (data?.logs?.[row.id] || []).flatMap(({ game_id, stage }) => {
      if (!includesStage(stage)) return [];
      const player = data.box_scores?.[game_id]?.[row.team]?.find((entry) => entry.player === row.shortName);
      return player && !player.dnp ? [player] : [];
    });
    if ((split === "all" && !expected) || expected !== recorded.length ||
      teamGames.some((game) => !data.box_scores?.[game.game_id]?.[row.team])) {
      gaps.push(`Season ${row.season} has missing box scores for ${row.team}`);
    }
    games.push(...recorded);
  }

  if (partial) gaps.push("Some seasons could not load");
  if (gaps.length) return { averages: {}, totals: {}, gaps };
  if (!games.length && (split === "all" || !rows.some((row) => row.competed))) {
    return { averages: {}, totals: {}, gaps: ["No recorded game appearances"] };
  }

  const countKeys = ["seconds", ...CAREER_COUNT_STATS.map(([key]) => key),
    ...CAREER_SHOOTING_STATS.flatMap(([, , , made, attempted]) => [made, attempted])];
  const totals = {
    gp: games.length,
    gs: games.every((game) => typeof game.starter === "boolean")
      ? games.filter((game) => game.starter).length : undefined,
    ...Object.fromEntries(countKeys.map((key) => [key, games.every((game) => Number.isFinite(game[key]))
      ? games.reduce((sum, game) => sum + game[key], 0) : undefined])),
  };
  const pct = (made, attempted) => totals[attempted] > 0 && Number.isFinite(totals[made])
    ? 100 * totals[made] / totals[attempted] : undefined;
  const average = (key) => games.length && Number.isFinite(totals[key]) ? totals[key] / games.length : undefined;
  const minutes = average("seconds");
  const averages = {
    gp: totals.gp, gs: totals.gs, min: minutes == null ? undefined : minutes / 60,
    ...Object.fromEntries(CAREER_COUNT_STATS.map(([key]) => [key, average(key)])),
    ...Object.fromEntries(CAREER_SHOOTING_STATS.map(([key, , , made, attempted]) => [key, pct(made, attempted)])),
  };
  const unavailable = [["gs", "GS"], ["seconds", "MIN"], ...CAREER_COUNT_STATS]
    .filter(([key]) => totals[key] == null)
    .map(([, label]) => label);
  for (const [, label, , made, attempted] of CAREER_SHOOTING_STATS) {
    if (totals[made] == null || totals[attempted] == null) unavailable.push(label);
  }
  if (unavailable.length) gaps.push(`Missing statistics: ${unavailable.join(", ")}`);
  return { averages, totals, gaps };
}

function careerStatsTables(history, seasons, partial) {
  const rows = [
    ["all", "Career total"], ["r1", "1st Round"], ["r2", "2nd Round"],
    ["season", "Regular Season"], ["playoffs", "Final Four"],
  ].map(([split, label]) => ({ label, ...playerCareerStats(history, seasons, partial, split) }));
  const round = { key: "label", label: "Round", left: true, sticky: true };
  const games = [["gp", "GP"], ["gs", "GS"]];
  const averageCols = [round,
    ...[...games, ["min", "MIN"], ...CAREER_COUNT_STATS, ...CAREER_SHOOTING_STATS].map(([key, label]) => ({
      key, label, render: ({ averages }) => Number.isFinite(averages[key])
        ? num(averages[key], key === "gp" || key === "gs" ? 0 : 1) : "",
    })),
  ];
  const totalCols = [round,
    ...games.map(([key, label]) => ({ key, label, render: ({ totals }) => totals[key] ?? "" })),
    { key: "seconds", label: "MIN", render: ({ totals }) => totals.seconds == null ? "" : formatTime(totals.seconds) },
    ...CAREER_COUNT_STATS.map(([key, label]) => ({ key, label, render: ({ totals }) => totals[key] ?? "" })),
    ...CAREER_SHOOTING_STATS.map(([key, , label, made, attempted]) => ({ key, label,
      render: ({ totals }) => totals[made] == null || totals[attempted] == null ? "" : `${totals[made]}–${totals[attempted]}`,
    })),
  ];
  const gaps = [...new Set(rows.flatMap((row) => row.gaps))];
  return `<h2>Career averages</h2>
    <p class="muted small">Per game across UAAP Seasons 84–89. The full career row includes regular-season and playoff games.</p>
    ${table("career-averages", averageCols, rows, { sortable: false, compact: true, scrollLabel: "Career averages by round" })}
    <h2>Career totals</h2>
    <p class="muted small">Totals across UAAP Seasons 84–89. Shooting columns show makes and attempts.</p>
    ${table("career-totals", totalCols, rows, { sortable: false, compact: true, scrollLabel: "Career totals by round" })}
    ${gaps.length ? `<p class="muted small">${esc(gaps.join(". "))}. <a href="${href("career-coverage", "season")}">See affected players</a></p>` : ""}`;
}

function careerCoverageRows(seasons) {
  const seen = new Set();
  const result = [];
  const dataBySeason = new Map(seasons.map((data) => [data.meta.season, data]));
  for (const data of [...seasons].sort((a, b) => b.meta.season - a.meta.season)) {
    const profiles = data.player_profiles || {};
    const ids = new Set([...Object.keys(profiles),
      ...Object.values(data.stages).flatMap((stage) => stage.players.map((player) => player.id))]);
    for (const id of ids) {
      if (seen.has(`${data.meta.season}|${id}`)) continue;
      const history = playerHistoryRows(id, profiles[id], [data, ...seasons.filter((entry) => entry !== data)]);
      for (const row of history) if (row.id) seen.add(`${row.season}|${row.id}`);
      const { gaps } = playerCareerStats(history, seasons);
      if (!gaps.length) continue;
      const name = history.map((row) => dataBySeason.get(row.season)?.player_profiles?.[row.id]?.full_name)
        .find(Boolean) || playerDisplayName(id, id.split("|")[1], data);
      result.push({ id, season: data.meta.season, name, team: id.split("|")[0], gaps });
    }
  }
  return result.sort((a, b) => a.name.localeCompare(b.name) || a.team.localeCompare(b.team));
}

function pageCareerCoverage() {
  return `<h1>Career stats coverage</h1>
    <div id="career-coverage" aria-busy="true"><p class="muted small">Checking game records…</p></div>`;
}

async function bindCareerCoverage() {
  const panel = document.getElementById("career-coverage");
  const { seasons, partial } = await loadPlayerHistorySeasons(DATA);
  if (!panel?.isConnected) return;
  const rows = careerCoverageRows(seasons);
  const cols = [
    { key: "name", label: "Player", left: true, render: (row) =>
      `<a href="${href("player/" + encodeURIComponent(row.id), "season", String(row.season))}">${esc(row.name)}</a>` },
    { key: "team", label: "Team", left: true },
    { key: "gaps", label: "Missing career stats", left: true, render: (row) => esc(row.gaps.join(". ")) },
  ];
  panel.innerHTML = `<p class="muted small">${rows.length} players have missing career statistics.${partial ? " Some seasons could not load." : ""}</p>`
    + table("career-coverage-table", cols, rows, { sortable: false, scrollLabel: "Players with missing career statistics",
      empty: "No missing career statistics in the loaded seasons." });
  panel.removeAttribute("aria-busy");
}

function playerHistoryTable(rows, activeSeason) {
  const cols = [
    { key: "season", label: "Season", left: true, sticky: true, render: (r) => {
      const label = `Season ${r.season}`;
      return r.id && r.season !== activeSeason
        ? `<a href="${href("player/" + encodeURIComponent(r.id), "season", String(r.season))}">${label}</a>`
        : `<strong>${label}</strong>`;
    } },
    ...(rows.some((r) => r.displayName) ? [{ key: "displayName", label: "Player", left: true, render: (r) =>
      r.id && r.season !== activeSeason
        ? `<a href="${href("player/" + encodeURIComponent(r.id), "season", String(r.season))}">${esc(r.displayName)}</a>`
        : esc(r.displayName),
    }] : []),
    { key: "team", label: "Team", left: true, render: (r) => `
      <span class="history-team">${esc(r.team)}${r.champion
        ? `<span class="history-champion" role="img" aria-label="Champion" title="Champion">${icon("trophy")}</span>`
        : ""}${r.finalFour ? `<a class="history-final-four" href="${href("predictor", "season", String(r.season))}"
        title="${esc(r.finalFour)}" aria-label="Final Four bracket. ${esc(r.finalFour)}"><span aria-hidden="true">🍀</span></a>` : ""}</span>
      ${r.note ? `<a class="history-note" href="${esc(r.note.source)}">${esc(r.transfer ? "Redshirted during transfer residency" : r.note.text)}</a>` : ""}
      ${r.listedReserve ? '<span class="history-note muted">Listed as a reserve</span>' : ""}
      ${r.rosterOnly ? '<span class="history-note muted">No recorded appearances</span>' : ""}
      ${r.statsSource ? `<a class="history-note" href="${esc(r.statsSource)}">Published averages</a>` : ""}` },
    { key: "year", label: "Timeline year", left: true,
      render: (r) => `${esc(r.year || "—")}${r.yearIsMinimum ? '<sup aria-label="or later">*</sup>' : ""}`,
    },
    ...(rows.some((r) => r.playedYear) ? [{ key: "playedYear", label: "Season played" }] : []),
    ...(rows.some((r) => r.eligibilityLimit) ? [{ key: "eligibilityUsed", label: "Eligibility used",
      render: (r) => r.eligibilityUsed == null ? "—" : `${r.eligibilityUsed} / ${r.eligibilityLimit}${r.transfer
        ? `<a class="history-note" href="${esc(r.transfer.source)}">+${r.transfer.deducted} transfer</a>` : ""}`,
    }] : []),
    { key: "gp", label: "GP" }, { key: "gs", label: "GS" },
    ...[
      ["min", "MIN"], ["pts", "PTS"], ["reb", "REB"], ["ast", "AST"], ["stl", "STL"],
      ["blk", "BLK"], ["tov", "TO"], ["fg_pct", "FG%"], ["fg3_pct", "3P%"], ["ft_pct", "FT%"],
    ].map(([key, label]) => statCol(key, label, { rank: false })),
    ...(rows.some((r) => r.playoffGames) ? [{ key: "playoffGames", label: "Playoff GP",
      render: (r) => r.playoffGames ? `<a href="${href("player/" + encodeURIComponent(r.id), "playoffs", String(r.season))}"
        aria-label="Season ${r.season} playoff game log">${r.playoffGames}</a>` : "—",
    }] : []),
    ...(rows.some((r) => r.status) ? [{ key: "status", label: "Status", left: true,
      render: (r) => r.status ? `<a href="${esc(r.status.source)}">${esc(r.status.label)}</a>` : "",
    }] : []),
  ];
  return table("player-history", cols, rows, { sortable: false, compact: true,
    scrollLabel: "Player season history", empty: "No regular-season appearances in the available box scores." })
    + (rows.some((row) => row.yearIsMinimum) ? '<p class="muted small">* Earliest available game record used. The player may have started earlier.</p>' : "")
    + (rows.some((row) => row.eligibilityLimit) ? '<p class="muted small">Eligibility used counts seasons played and transfer deductions. The remaining balance is subject to UAAP age and high-school graduation cutoffs.</p>' : "");
}

async function loadPlayerHistorySeasons(selected) {
  const otherSeasons = SEASONS.filter((s) => s.league === "UAAP" &&
    s.number >= FIRST_PLAYER_HISTORY_SEASON && s.season !== selected.meta.key);
  const loaded = await Promise.allSettled(otherSeasons.map((s) => loadSeason(s.season)));
  return {
    seasons: [selected, ...loaded.flatMap((result) => result.status === "fulfilled" ? [result.value] : [])],
    partial: loaded.some((result) => result.status === "rejected"),
  };
}

async function bindPlayerHistory(id) {
  const panel = document.getElementById("player-season-history");
  if (!panel) return;
  const awards = document.getElementById("player-profile-awards");
  const selected = DATA;
  const { seasons, partial } = await loadPlayerHistorySeasons(selected);
  if (!panel.isConnected) return;
  const profile = selected.player_profiles?.[id];
  const rows = playerHistoryRows(id, profile, seasons);
  const selectedRow = rows.find((row) => row.season === selected.meta.season);
  const heightField = document.getElementById("player-height");
  if (heightField && !selectedRow?.height) {
    const listed = playerHistoryHeight(rows, selected.meta.season);
    if (listed) {
      const source = listed.heightSource || href("player/" + encodeURIComponent(listed.id), "season", String(listed.season));
      heightField.innerHTML = `<a href="${esc(source)}" title="Height listed in Season ${listed.season}">${esc(formatPlayerHeight(listed.height))}</a>`;
    }
  }
  const yearField = document.getElementById("player-class-year");
  if (yearField) {
    const documentedYear = selectedRow?.yearIsMinimum ? undefined : selectedRow?.year;
    yearField.textContent = playerSeasonStanding({ id }, selected, documentedYear).label || "Unconfirmed";
  }
  if (awards) {
    const markup = playerProfileAwards(rows);
    awards.innerHTML = markup;
    awards.hidden = !markup;
  }
  panel.innerHTML = playerHistoryTable(rows, selected.meta.season)
    + (partial
      ? '<p class="small muted">Some seasons could not load. Reload the page to try again.</p>' : "")
    + careerStatsTables(rows, seasons, partial);
  panel.removeAttribute("aria-busy");
}

function pagePlayer(id) {
  if (isLimited() && !DATA.published_roster) return pagePlayersLimited();
  const splits = stageIds().map((sid) => {
    const p = DATA.stages[sid].players.find((x) => x.id === id);
    return p ? { ...p, stageId: sid } : null;
  }).filter(Boolean);
  const profiles = DATA.player_profiles || {};
  const profile = Object.hasOwn(profiles, id) ? profiles[id] : null;
  if (!splits.length && !profile) return `<p>Player not found.</p>`;
  const p = splits[splits.length - 1] || rosterPlayer(id, profile);
  const boxScoreArchive = DATA.meta.box_score_archive;
  const year = playerSeasonStanding({ id }).label;
  const eligibility = profile?.transfer_eligibility;
  const finalEligibleSeason = profile?.final_eligible_season;
  const playedSeasons = profile?.competition_seasons?.filter((season) => season <= DATA.meta.season).length;
  const history = !isNcaa() && DATA.meta.season >= FIRST_PLAYER_HISTORY_SEASON ? `
    <h2>Season history</h2>
    <p class="muted small">Regular-season averages and shooting percentages. Timeline year includes documented sit-out years. Season played counts years with game appearances when the full history is known.</p>
    <div id="player-season-history" aria-busy="true"><p class="muted small">Loading season history…</p></div>` : "";
  const header = `
    <section class="card player-profile" data-team="${esc(p.team)}" aria-labelledby="player-name">
      ${teamLogo(p.team, "player-watermark")}
      <div class="player-head">
        ${p.jersey ? `<span class="player-number">#${esc(p.jersey)}</span>` : ""}
        <div class="player-identity">
          <h1 id="player-name">${esc(profile?.full_name || playerDisplayName(p.id, p.player))}${p.fsa ? ' <span class="badge">FSA</span>' : ""}</h1>
          <a class="player-team" href="${href("team/" + p.team)}">${esc(teamName(p.team))}</a>
        </div>
      </div>
      ${isNcaa() ? "" : `<dl class="player-details">
        <div><dt>Height:</dt><dd id="player-height">${profile?.height_source && profile.height
          ? `<a href="${esc(profile.height_source)}">${esc(formatPlayerHeight(profile.height))}</a>`
          : esc(formatPlayerHeight(profile?.height))}</dd></div>
        <div><dt>Year:</dt><dd id="player-class-year">${esc(year || "Unconfirmed")}</dd></div>
        ${profile?.career_status ? `<div><dt>Status:</dt><dd><a href="${esc(profile.career_status.source)}">${esc(profile.career_status.label)}</a></dd></div>` : ""}
        ${playedSeasons ? `<div><dt>UAAP seasons played:</dt><dd>${playedSeasons}</dd></div>` : ""}
        ${profile?.one_and_done_source ? `<div><dt>UAAP eligibility:</dt><dd><a href="${esc(profile.one_and_done_source)}">One-and-done</a></dd></div>` : ""}
        ${finalEligibleSeason ? `<div><dt>UAAP eligibility:</dt><dd><a href="${esc(finalEligibleSeason.source)}">${esc(finalEligibleSeason.label)} · Season ${esc(finalEligibleSeason.season)} is his ${finalEligibleSeason.season > DATA.meta.season ? "expected " : ""}final playing year</a></dd></div>` : ""}
        ${transferEligibilityFields(eligibility)}
      </dl>${eligibility ? `<p class="note">${eligibility.detail ? esc(eligibility.detail) + " " : ""}<a href="${esc(eligibility.source)}">Eligibility source</a>${eligibility.limit_source ? ` · <a href="${esc(eligibility.limit_source)}">Original eligibility limit</a>` : ""}</p>` : ""}`}
      ${history ? '<section id="player-profile-awards" aria-labelledby="player-awards-title" hidden></section>' : ""}
    </section>`;

  if (profile?.roster_status && !splits.length) {
    return `${header}
      <p class="muted">${hasCompleteBoxScoreArchive() ? "Reserve" : esc(profile.roster_status)}. ${boxScoreArchive
        ? `No appearances in the available box scores. ${esc(boxScoreCoverage(DATA, p.team))}.`
        : "Season 84 box scores are incomplete."}</p>
      ${history}`;
  }
  if (!splits.length) {
    return `${header}
      <p><strong>DNP</strong> · No appearances recorded in the ${seasonName()} box scores on this site.</p>
      ${profile.note ? `<p class="muted">${esc(profile.note)}</p>` : ""}
      ${history}`;
  }

  const splitCols = [
    { key: "stage", label: "Stage", left: true, render: (r) => `<strong>${stageLabel(r.stageId)}</strong>` },
    { key: "gp", label: "GP" }, { key: "gs", label: "GS" },
    ...(!isLimited() ? [playerSpColumn()] : []),
    statCol("min", "MIN"), statCol("pts", "PTS"), statCol("reb", "REB"), statCol("ast", "AST"),
    statCol("stl", "STL"), statCol("blk", "BLK"), statCol("tov", "TO", { rank: false }),
    statCol("pf", "PF", { rank: false }), statCol("plus_minus", "+/-", { rank: false, fmt: signed }),
    statCol("fgm", "FGM"), statCol("fga", "FGA"), statCol("fg_pct", "FG%"),
    statCol("fg3m", "3PM"), statCol("fg3a", "3PA"), statCol("fg3_pct", "3P%"),
    statCol("ftm", "FTM"), statCol("fta", "FTA"), statCol("ft_pct", "FT%"),
    statCol("ts_pct", "TS%", { rank: false, title: "True shooting %" }),
  ];

  const logs = (DATA.logs[id] || []).filter((g) =>
    gameInStage(g, current.stage));
  const logCols = [
    { key: "date", label: "Date", left: true },
    { key: "stage", label: "Round", left: true, render: (g) => esc(gameById(g.game_id)?.round || stageLabel(g.stage)) },
    { key: "opp", label: "Opp", left: true, render: (g) => teamLink(g.opp) },
    { key: "result", label: "Result", left: true, render: (g) =>
      boxScoreLink(g.game_id, g.result, g.result[0] === "W", `Game vs. ${g.opp}`) },
    { key: "min", label: "MIN", render: (g) => g.seconds == null ? num(g.min) : formatTime(g.seconds) },
    { key: "pts", label: "PTS" }, { key: "reb", label: "REB" }, { key: "ast", label: "AST" },
    { key: "stl", label: "STL" }, { key: "blk", label: "BLK" }, { key: "tov", label: "TO" },
    { key: "fg", label: "FG", render: (g) => `${g.fgm}-${g.fga}` },
    { key: "3p", label: "3P", render: (g) => `${g.fg3m}-${g.fg3a}` },
    { key: "ft", label: "FT", render: (g) => `${g.ftm}-${g.fta}` },
    { key: "pm", label: "+/-", render: (g) => signed(g.pm).replace(".0", "") },
  ];

  return `${header}
    ${history}
    <h2>Averages by round</h2>
    ${boxScoreArchive ? `<p class="muted small">${esc(boxScoreCoverage(DATA, p.team))}. Averages use the available box scores.</p>` : ""}
    ${table("splits", splitCols, splits, { sortable: false })}
    ${!boxScoreArchive || splits.some((row) => Object.keys(row.ranks || {}).length)
      ? `<p class="note">#n under each number is his league rank for that round. Ranks use the qualifying minimums.</p>` : ""}
    <h2>Game log · ${stageLabel(current.stage)}</h2>
    ${table("log", logCols, logs, { sortable: false })}`;
}

function teamCols() {
  const cats = DATA.meta.team_cats;
  const c = (k, label, opts = {}) => ({ ...statCol(k, label, opts), title: cats[k] ? cats[k].label : "" });
  if (isLimited()) {
    return [
      { key: "team", label: "Team", left: true, sticky: true, render: (r) => teamLink(r.team, { full: true }), sortValue: (r) => teamName(r.team) },
      { key: "gp", label: "GP" }, c("pts", "PTS"), c("opp_pts", "OPP"), c("diff", "DIFF", { fmt: signed }),
    ];
  }
  return [
    { key: "team", label: "Team", left: true, sticky: true, render: (r) => teamLink(r.team, { full: true }), sortValue: (r) => teamName(r.team) },
    { key: "gp", label: "GP" },
    c("pts", "PTS"), c("opp_pts", "OPP"), c("diff", "DIFF", { fmt: signed }),
    c("reb", "REB"), c("ast", "AST"), c("stl", "STL"), c("blk", "BLK"), c("tov", "TO"),
    c("fgm", "FGM"), c("fga", "FGA"), c("fg_pct", "FG%"),
    c("fg3m", "3PM"), c("fg3a", "3PA"), c("fg3_pct", "3P%"),
    c("ftm", "FTM"), c("fta", "FTA"), c("ft_pct", "FT%"),
    c("off_rtg", "ORTG"), c("def_rtg", "DRTG"), c("net_rtg", "NET", { fmt: signed }),
  ];
}

const coachId = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
const coachStints = (coach) => [coach.previous, coach, coach.acting].filter(Boolean);

function coachAssignments(id) {
  const assignments = [];
  for (const [season, teams] of Object.entries(TEAM_COACHES)) {
    for (const [code, coach] of Object.entries(teams)) {
      const stint = coachStints(coach).find((s) => coachId(s.name) === id);
      if (stint) assignments.push({ season, code, coach, stint });
    }
  }
  return assignments.reverse();
}

function coachGames(data, code, coach, stint) {
  const assignedElsewhere = new Set(coachStints(coach).filter((s) => s !== stint).flatMap((s) => s.gameIds || []));
  return data.games.filter((game) => (game.team_a === code || game.team_b === code)
    && !["scheduled", "upcoming"].includes(game.stage)
    && Number.isFinite(game.score_a) && Number.isFinite(game.score_b) && game.score_a !== game.score_b
    && (stint.gameIds ? stint.gameIds.includes(game.game_id) : !assignedElsewhere.has(game.game_id)));
}

function coachRecord(games, code) {
  const wins = games.filter((g) => (g.score_a > g.score_b ? g.team_a : g.team_b) === code).length;
  return { wins, losses: games.length - wins };
}

const coachRecordText = ({ wins, losses }) => `${wins}–${losses}`;

function coachPostseasonAccolades(data, code, games, isLeadCoach) {
  const playoffs = data.playoffs;
  const finalsIds = playoffs?.finals?.games || [];
  const isFinals = (game) => game.stage === "playoffs" && (finalsIds.includes(game.game_id) || /^finals\b/i.test(game.round || ""));
  const coachedFinals = games.filter(isFinals);
  const semifinals = playoffs?.semis
    || playoffs?.rounds?.find((round) => /^semifinals\b/i.test(round.name))?.series || [];
  const series = semifinals.find((match) => match.teams.includes(code));
  const played = series?.games || [];
  const qualified = series && (played.length ? games.some((game) => played.includes(game.game_id)) : isLeadCoach);
  let honor = qualified ? "Final Four" : "";
  if (coachedFinals.length) {
    const titleGame = data.games.findLast((game) => isFinals(game) && (game.team_a === code || game.team_b === code)
      && (game.score_a > game.score_b ? game.team_a : game.score_b > game.score_a ? game.team_b : null) === code);
    honor = playoffs?.champion === code && coachedFinals.includes(titleGame) ? "Champion" : "Finalist";
  }
  const advantage = series?.rule === "ttb" ? series.teams[series.seeds?.findIndex((seed) => seed === 1 || seed === 2)]
    : playoffs?.semis && series?.teams.find((team) => playoffs.seeds?.slice(0, 2).includes(team));
  let ttb = "";
  if (advantage && series.winner && series.winner !== advantage && games.some((game) => game.game_id === played.at(-1))) {
    ttb = code === advantage ? "TTB" : code === series.winner ? "Comeback" : "";
  }
  return { honor, ttb };
}

function coachAccoladeBadge(label, season = "") {
  const badges = {
    Champion: ["gold", icon("trophy"), "Won the championship"],
    Finalist: ["silver", icon("trophy"), "Reached the Finals"],
    "Final Four": ["clover", '<span aria-hidden="true">🍀</span>', "Reached the Final Four"],
    TTB: ["ttb", "", "Lost a series while holding the twice-to-beat advantage"],
    Comeback: ["comeback", "", "Won a series against a team with the twice-to-beat advantage"],
  };
  if (!label) return "";
  const [style, symbol, meaning] = badges[label];
  return `<span class="badge coach-badge coach-badge-${style}" title="${meaning}">${symbol}${season ? `Season ${esc(season)} · ` : ""}${label}</span>`;
}

function coachAccoladeLegend() {
  return `<div class="coach-legend small muted" aria-label="Coach accolade legend">
    <strong>Accolade legend</strong>
    ${["Champion", "Finalist", "Final Four", "TTB", "Comeback"].map((label) => coachAccoladeBadge(label)).join("")}
    <span>TTB means lost with twice-to-beat. Comeback means won against twice-to-beat.</span>
  </div>`;
}

let coachSeasonData = {};

function pageCoach(id) {
  const assignments = coachAssignments(id);
  if (!assignments.length) return "<h1>Coach not found</h1>";
  const rows = assignments.map(({ season, code, coach, stint }) => {
    const data = coachSeasonData[season];
    const games = coachGames(data, code, coach, stint);
    return {
      season, code, name: stint.name, team: data.teams[code], gp: games.length,
      ...coachPostseasonAccolades(data, code, games, coach === stint),
      ...coachRecord(games, code),
      regular: coachRecord(games.filter((g) => gameInStage(g, "season")), code),
      extra: coachRecord(games.filter((g) => g.stage === "extra"), code),
      playoffs: coachRecord(games.filter((g) => g.stage === "playoffs"), code),
    };
  });
  const [latest] = rows;
  const finalFour = rows.filter((row) => row.honor);
  const finals = finalFour.filter((row) => row.honor !== "Final Four");
  const championships = finals.filter((row) => row.honor === "Champion").length;
  const sum = (key, split) => rows.reduce((total, row) => total + (split ? row[split][key] : row[key]), 0);
  const career = { gp: sum("gp"), wins: sum("wins"), losses: sum("losses") };
  for (const split of ["regular", "extra", "playoffs"]) {
    career[split] = { wins: sum("wins", split), losses: sum("losses", split) };
  }
  const pct = (row) => row.gp ? `${(100 * row.wins / row.gp).toFixed(1)}%` : "—";
  const stats = [
    { key: "gp", label: "GP" }, { key: "wins", label: "W" }, { key: "losses", label: "L" },
    { key: "pct", label: "Win %", render: pct },
    { key: "regular", label: "Regular season", render: (row) => coachRecordText(row.regular) },
    { key: "extra", label: "Extra Games", render: (row) => coachRecordText(row.extra) },
    { key: "playoffs", label: "Playoffs", render: (row) => coachRecordText(row.playoffs) },
  ];
  const seasons = [
    { key: "season", label: "Season", left: true, render: (row) => `Season ${esc(row.season)}` },
    { key: "team", label: "Team", left: true, render: (row) =>
      `<a href="${href("team/" + row.code, "season", row.season)}">${esc(row.team)}</a>` },
    { key: "honor", label: "Accolades", left: true, render: (row) =>
      coachAccoladeBadge(row.honor) + coachAccoladeBadge(row.ttb) || "—" },
    ...stats,
  ];
  return `<section class="card player-profile" data-team="${esc(latest.code)}" aria-labelledby="coach-name">
      ${teamLogo(latest.code, "player-watermark")}
      <div class="player-head"><div class="player-identity">
        <h1 id="coach-name">${esc(latest.name)}</h1>
        <a class="player-team" href="${href("team/" + latest.code, "season", latest.season)}">${esc(latest.team)} · Season ${esc(latest.season)}</a>
      </div></div>
      <dl class="player-details">
        <div><dt>Career W–L</dt><dd>${coachRecordText(career)}</dd></div>
        <div><dt>Games coached</dt><dd>${career.gp}</dd></div>
        <div><dt>Win percentage</dt><dd>${pct(career)}</dd></div>
        ${finalFour.length ? `<div><dt>Championships</dt><dd>${championships}</dd></div>
        <div><dt>Finals appearances</dt><dd>${finals.length}</dd></div>
        <div><dt>Final Four appearances</dt><dd>${finalFour.length}</dd></div>` : ""}
      </dl>
      ${finalFour.length ? `<p aria-label="Season accolades">${finalFour.map((row) =>
        coachAccoladeBadge(row.honor, row.season) + coachAccoladeBadge(row.ttb, row.season)).join(" ")}</p>` : ""}
    </section>
    <h2>Career totals</h2>
    <p class="muted small">Records cover completed UAAP men's games from Seasons ${Object.keys(TEAM_COACHES).at(0)}–${Object.keys(TEAM_COACHES).at(-1)}. The total includes regular-season games, Extra Games and playoffs.</p>
    ${table("coach-career", stats, [career], { sortable: false, scrollLabel: "Coach career totals" })}
    <h2>Season history</h2>
    ${coachAccoladeLegend()}
    ${table("coach-seasons", seasons, rows, { sortable: false, scrollLabel: "Coach season history" })}`;
}

function teamCoachLines(code) {
  const coach = TEAM_COACHES[DATA.meta.key]?.[code];
  if (!coach) return "";
  const role = coach.interim ? "Interim head coach" : "Head coach";
  const line = (stint) => {
    const games = coachGames(DATA, code, coach, stint);
    const { honor, ttb } = coachPostseasonAccolades(DATA, code, games, coach === stint);
    return `
    <p class="team-coach small muted">
      ${icon("clipboard")}
      <span>${stint.label || role}: <strong><a href="${href("coach/" + coachId(stint.name))}">${esc(stint.name)}</a></strong>
        <span class="coach-record" title="Season win–loss record">(${coachRecordText(coachRecord(games, code))})</span>${coachAccoladeBadge(honor)}${coachAccoladeBadge(ttb)}</span>
    </p>`;
  };
  return coachStints(coach).map(line).join("");
}

function pageTeams() {
  const rows = DATA.stages[current.stage].teams;
  const coachList = TEAM_COACHES[DATA.meta.key];
  const coaches = Object.keys(coachList || {}).map((code) => `
    <li class="card team-coach-card">
      ${teamLink(code, { full: true })}
      ${teamCoachLines(code)}
    </li>`).join("");
  return `
    <h1>${stageLabel(current.stage)} Team Stats</h1>
    ${limitedNotice("Team scoring averages come from the final scores.")}
    ${coachList ? `<section aria-labelledby="team-coaches-heading">
      <h2 id="team-coaches-heading">${seasonName()} Coaches</h2>
      ${coachAccoladeLegend()}
      <ul class="team-coaches-grid">${coaches}</ul>
    </section>` : ""}
    <p class="muted small">Per-game averages. #n = rank among the ${Object.keys(DATA.teams).length} teams (for OPP, TO and DRTG, lower is better).
      ORTG/DRTG = points scored/allowed per 100 possessions.</p>
    ${table("teams", teamCols(), rows, { defaultKey: "pts", scrollLabel: "Team stats" })}`;
}

function pageTeam(code) {
  if (!Object.hasOwn(DATA.teams, code)) return `<p>Team not found.</p>`;
  const records = stageIds().map((sid) => {
    const s = DATA.stages[sid].standings.find((r) => r.team === code);
    return s ? `<div class="card team-stage-record"><div class="muted small">${stageLabel(sid)}</div>
      <div class="team-stage-value">${s.w}-${s.l}</div>
      <div class="small muted">#${s.rank} in standings</div></div>` : "";
  }).join("");

  const ts = DATA.stages[current.stage].teams.find((t) => t.team === code);
  const roster = DATA.stages[current.stage].players.filter((p) => p.team === code);
  const dnp = playersWithoutAppearances().filter((p) => p.team === code);
  const games = DATA.games.filter((g) => (g.team_a === code || g.team_b === code) &&
    gameInStage(g, current.stage));
  const gameRows = games.map((g) => {
    const home = g.team_a === code;
    const us = home ? g.score_a : g.score_b, them = home ? g.score_b : g.score_a;
    const opp = home ? g.team_b : g.team_a;
    return `<tr><td class="left">${esc(g.date)}</td><td class="left">${esc(g.round || stageLabel(g.stage))}</td>
      <td class="left">${teamLink(opp)}</td>
      <td class="left">${boxScoreLink(g.game_id, `${us > them ? "W" : "L"} ${us}–${them}`, us > them, `${code} vs. ${opp}`)}</td></tr>`;
  }).join("");

  return `
    <div class="team-overview" data-team="${esc(code)}">
      <div class="team-heading">
        ${teamLogo(code)}
        <div>
          <h1>${esc(teamName(code))}</h1>
          ${teamCoachLines(code)}
        </div>
      </div>
      <div class="team-stage-grid">${records}</div>
    </div>
    <h2>${stageLabel(current.stage)} team averages</h2>
    ${ts ? table("team-one", teamCols().slice(1), [ts], { sortable: false, scrollLabel: "Team averages" }) : "<p class='muted'>No games yet.</p>"}
    ${isLimited() ? (DATA.published_roster?.teams[code] ? publishedRosterTable(DATA.published_roster, code) : "")
      + teamOfficialPlayers(code) : `<h2>Roster · ${stageLabel(current.stage)}</h2>
    ${table("roster", playerCols({ showTeam: false }), roster, { defaultKey: "pts", scrollLabel: "Roster stats" })}
    ${dnpRoster("roster-dnp", dnp, false)}
    ${DATA.published_roster?.teams[code] ? `<details class="card">
      <summary>Official lineup and reserves</summary>
      ${publishedRosterTable(DATA.published_roster, code)}
    </details>` : ""}`}
    <h2>Games</h2>
    <div class="table-wrap" tabindex="0" role="region" aria-label="Team game results"><table><thead><tr><th class="left">Date</th><th class="left">Round</th><th class="left">Opponent</th><th class="left">Result</th></tr></thead>
    <tbody>${gameRows}</tbody></table></div>`;
}

// a team's players in the official awards and leader lists (seasons without box scores)
function teamOfficialPlayers(code) {
  const A = DATA.awards || {}, O = DATA.official || {};
  const notes = new Map();
  const add = (p, text) => {
    if (!p || p.team !== code) return;
    const key = p.id || p.full_name;
    if (!notes.has(key)) notes.set(key, { p, items: [] });
    notes.get(key).items.push(text);
  };
  add(A.mvp, "MVP"); add(A.roy, "Rookie of the Year"); add(A.finals_mvp, "Finals MVP");
  (A.mythical || []).forEach((p) => add(p, "Mythical Five"));
  (O.sp_leaders || []).forEach((p, i) => add(p, `No. ${i + 1} in SPs (${rtNum(p.value)})`));
  (O.stat_leaders || []).forEach((p) => add(p, `${p.cat} leader (${p.value})`));
  (DATA.player_of_the_week || []).forEach((w) => w.full_name && add(w, `Player of the Week (${w.week})`));
  (O.fsa || []).forEach((p) => add(p, "Foreign student-athlete"));
  const rows = [...notes.values()].map(({ p, items }) =>
    `<li><strong>${officialPlayerName(p)}</strong><span class="muted small">${esc(items.join(" · "))}</span></li>`).join("");
  return `<h2>Notable players · ${seasonName()}</h2>
    ${rows ? `<ul class="notable-list">${rows}</ul>` : '<p class="muted">No players from this team appear in the official award or leader lists.</p>'}
    <p class="small muted">Full rosters and player stats aren't available for this season.</p>`;
}

// ---------- records ----------

function pageRecordsLimited() {
  const stage = current.stage;
  const games = DATA.games.filter((g) => gameInStage(g, stage));
  const teamGames = games.flatMap((g) => [
    { ...g, team: g.team_a, opp: g.team_b, pts: g.score_a, opp_pts: g.score_b },
    { ...g, team: g.team_b, opp: g.team_a, pts: g.score_b, opp_pts: g.score_a },
  ]);
  const top = (rows, key) => [...rows].sort((a, b) => b[key] - a[key] || a.game_id - b.game_id).slice(0, 10);
  const gameRow = (g, i, value) => `<tr><td>${i + 1}</td><td class="left">${g.date ? esc(g.date) : "—"}</td>
    <td class="left">${teamScore(g.team, g.opp, g.pts, g.pts > g.opp_pts, g.game_id)}</td>
    <td class="left">${teamScore(g.opp, g.team, g.opp_pts, g.opp_pts > g.pts, g.game_id)}</td>
    <td><strong>${value}</strong></td></tr>`;
  const section = (title, label, rows, valueOf) => `<h2>${title}</h2>
    <div class="table-wrap" tabindex="0" role="region" aria-label="${esc(title)}"><table>
      <thead><tr><th>#</th><th class="left">Date</th><th class="left">Team</th><th class="left">Opponent</th><th>${label}</th></tr></thead>
      <tbody>${rows.map((g, i) => gameRow(g, i, valueOf(g))).join("")}</tbody></table></div>`;
  const winners = teamGames.filter((g) => g.pts > g.opp_pts).map((g) => ({ ...g, margin: g.pts - g.opp_pts }));
  const totals = games.map((g) => ({ ...g, team: g.team_a, opp: g.team_b, pts: g.score_a, opp_pts: g.score_b, total: g.score_a + g.score_b }));
  const close = (DATA.stages[stage].closest_games || []).map((g) => ({ ...g, team: g.team_a, opp: g.team_b, pts: g.score_a, opp_pts: g.score_b }));
  const leaders = stage === "season" ? DATA.official?.stat_leaders : undefined;
  return `
    <h1>${stageLabel(stage)} Records</h1>
    ${limitedNotice(leaders?.length ? "Published player averages and team records are available." :
      "Team records are based on the final scores.")}
    ${leaders?.length ? `<h2>Published player leaders</h2>
      ${officialLeaderTable("archived-player-records", leaders, "Average")}` : ""}
    ${section("Most points by a team", "PTS", top(teamGames, "pts"), (g) => g.pts)}
    ${section("Biggest wins", "Margin", top(winners, "margin"), (g) => g.margin)}
    ${section("Highest-scoring games", "Total", top(totals, "total"), (g) => g.total)}
    ${section("Closest games", "Margin", close, (g) => g.margin)}`;
}

function pageRecords() {
  if (isLimited()) return pageRecordsLimited();
  const stage = DATA.stages[current.stage];
  const playersById = new Map(stage.players.map((p) => [p.id, p]));
  const highRecordCards = (stage.high_game_records || []).map((record) => {
    const cols = [
      { key: "player", label: "Player", left: true, render: (r) => {
        const player = playersById.get(r.id);
        return `${player ? playerLink(player) : esc(playerDisplayName(r.id, r.player))}
          <div class="record-matchup">${teamLink(r.team)} <span>vs</span> ${teamLink(r.opp)}</div>`;
      } },
      { key: "date", label: "Date" },
      { key: "value", label: "Best", render: (r) => `<strong>${num(r.value, record.key === "min" ? 1 : 0)}</strong>` },
    ];
    return `<section class="card leader-card"><h3>${esc(record.label)}</h3>
      ${table("high-" + record.key, cols, record.leaders, { sortable: false, compact: true })}</section>`;
  }).join("");

  const recordCards = (stage.player_records || []).map((record) => {
    const cols = [
      { key: "rank", label: "#", render: (_, i) => i + 1 },
      { key: "player", label: "Player", left: true, render: playerLink },
      { key: "team", label: "Team", left: true, render: (p) => teamLink(p.team) },
      { key: "gp", label: "GP" },
      { key: "value", label: record.per_game === false ? "Value" : "Avg",
        render: (p) => `<strong>${num(p.value, record.decimals ?? 1)}</strong>` },
    ];
    const suffix = record.per_game === false ? "" : " per game";
    return `<section class="card leader-card"><h3>${esc(record.label)}${suffix}</h3>
      ${table("record-" + record.key, cols, record.players, { sortable: false, compact: true })}</section>`;
  }).join("");

  const madeAttempts = (made, attempts) => Number.isInteger(made) && Number.isInteger(attempts)
    ? `${made}–${attempts}` : "—";
  const scoreRows = (stage.top_game_scores || []).map((r, i) => {
    const id = `${r.team}|${r.player}`;
    const player = playersById.get(id);
    return `<tr><td>${i + 1}</td><td class="left">${player ? playerLink(player) : esc(playerDisplayName(id, r.player))}</td>
      <td class="left">${teamLink(r.team)}</td><td class="left">${teamLink(r.opp)}</td>
      <td>${esc(r.date)}</td><td>${esc(r.game_minutes ?? "—")}</td><td><strong>${num(r.game_score)}</strong></td>
      <td>${r.pts}</td><td>${madeAttempts(r.fgm, r.fga)}</td><td>${esc(r.fg3m ?? "—")}</td><td>${madeAttempts(r.ftm, r.fta)}</td>
      <td>${esc(r.oreb ?? "—")}</td><td>${esc(r.dreb ?? "—")}</td><td>${r.reb}</td>
      <td>${r.ast}</td><td>${r.stl}</td><td>${r.blk}</td><td>${r.tov}</td><td>${esc(r.pf ?? "—")}</td></tr>`;
  }).join("");

  const closeRows = (stage.closest_games || []).map((g, i) =>
    `<tr><td>${i + 1}</td><td class="left">${esc(g.date)}</td>
      <td class="left">${teamScore(g.team_a, g.team_b, g.score_a, g.score_a > g.score_b, g.game_id)}</td>
      <td class="left">${teamScore(g.team_b, g.team_a, g.score_b, g.score_b > g.score_a, g.game_id)}</td>
      <td><strong>${g.margin}</strong></td></tr>`).join("");

  return `
    <h1>${stageLabel(current.stage)} Records</h1>
    <h2>Single-game highs</h2>
    <div class="leader-grid">${highRecordCards}</div>
    <h2>Per-game leaders</h2>
    <div class="leader-grid">${recordCards}</div>
    <h2>Top 10 Game Scores</h2>
    <p class="note">Game Score adjusts overtime performances to 40 minutes and deducts 0.48 points per personal foul. Made threes already count toward points and field goals.</p>
    <div class="table-wrap" tabindex="0" role="region" aria-label="Top game scores"><table>
      <thead><tr><th>#</th><th class="left">Player</th><th class="left">Team</th><th class="left">Opp</th><th>Date</th><th>Game min</th><th>GmSc</th><th>PTS</th>
        <th title="Field goals made–attempted">FG</th><th title="Three-pointers made">3PM</th><th title="Free throws made–attempted">FT</th>
        <th title="Offensive rebounds">OR</th><th title="Defensive rebounds">DR</th><th>REB</th>
        <th>AST</th><th>STL</th><th>BLK</th><th>TOV</th><th>PF</th></tr></thead>
      <tbody>${scoreRows}</tbody></table></div>
    <h2>Top 10 Closest Games</h2>
    <div class="table-wrap" tabindex="0" role="region" aria-label="Closest games"><table>
      <thead><tr><th>#</th><th class="left">Date</th><th class="left">Team A</th><th class="left">Team B</th><th>Margin</th></tr></thead>
      <tbody>${closeRows}</tbody></table></div>`;
}

// ---------- source archive ----------

const ARCHIVE_ROOT = "assets/uaap-archive/";
let archiveData;
let archiveRequest;

function loadArchive() {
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
  const archive = archiveData;
  if (!archive) return `<h1>UAAP Stats Archive</h1><p>The archive could not be loaded. Reload the page to try again.</p>`;
  const seasons = [...new Set(archive.images.map((row) => row.season))].sort((a, b) => b - a);
  const season = seasons.includes(Number(requestedSeason)) ? Number(requestedSeason) : seasons[0];
  const posts = archive.seasons[season];
  const views = [["media", "Box scores & media"]];
  if (posts?.results.length) views.push(["results", "Game results"]);
  if (posts?.standings.length) views.push(["standings", "Standings"]);
  if (posts?.awards?.length) views.push(["awards", "Awards"]);
  if (posts?.updates?.length) views.push(["updates", "Updates"]);
  const [view, title] = views.find(([id]) => id === requestedView) || views[0];
  const url = (year, tab = "") => href(`archive/${year}${tab ? "/" + tab : ""}`);
  const seasonNav = archiveNav(seasons.map((year) => [year, `Season ${year}`, url(year, view)]), season, "Archive season");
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
      <div class="standings-heading"><p>UAAP Men's Basketball Archive · Season ${season}</p><h1 id="archive-title">${title}</h1></div>
    </section>
    <div class="filters">${seasonNav}${viewNav}</div>
    ${content}
    <p class="small muted">${sourceFile("media-index.json", "Media index")} ·
      ${sourceFile("season-79-posts.json", "Season 79 post data")} ·
      ${sourceFile("season-80-results.json", "Season 80 results and standings data")} ·
      ${sourceFile("historical-media-posts.json", "Historical post data")}</p>`;
}

// ---------- router ----------

// ---------- back button ----------
// In-app trail of visited pages: one entry per path, so switching stages
// on a page doesn't make "Back" just undo the stage change.
const trail = [];

function trackTrail() {
  const path = current.parts.join("/");
  const last = trail[trail.length - 1];
  const prev = trail[trail.length - 2];
  if (last?.path === path && last.season === current.season) {
    last.stage = current.stage;
    return;
  }
  if (prev?.path === path && prev.season === current.season) { trail.pop(); return; }
  trail.push({ path, season: current.season, stage: current.stage, label: routeLabel(current.parts) });
}

function routeLabel(parts) {
  const [page, arg] = parts;
  switch (page) {
    case undefined: case "": return "Standings";
    case "head-to-head": return "Head-to-Head";
    case "extra-games": return "Extra Games";
    case "predictor": return DATA.playoffs || DATA.meta.key !== PREDICTOR_SEASON ? playoffLabel() : "Predictor";
    case "leaders": return "Leaders";
    case "rankings": return `${DATA.meta.player_cats[arg] || "Category"} ranking`;
    case "players": return "Players";
    case "career-coverage": return "Career Stats Coverage";
    case "records": return "Records";
    case "archive": return "Archive";
    case "awards": case "mvp": return "Awards";
    case "teams": return "Teams";
    case "team": return teamName(arg);
    case "coach": return coachAssignments(arg)[0]?.stint.name || "Coach";
    case "player": {
      const id = decodeURIComponent(arg || "");
      return DATA.player_profiles?.[id]?.full_name || playerDisplayName(id, id.split("|")[1]) || "player";
    }
    case "game": {
      const g = DATA.games.find((x) => String(x.game_id) === arg);
      return g ? `${g.team_a} vs. ${g.team_b}` : "game";
    }
    default: return "previous page";
  }
}

// Detail pages get a back button; without in-app history it goes to the parent page.
const BACK_FALLBACK = { game: [""], rankings: ["leaders"], player: ["players"], team: ["teams"], coach: ["teams"],
  "career-coverage": ["players"] };

function backButton(page) {
  const fallback = BACK_FALLBACK[page];
  if (!fallback) return "";
  const target = trail[trail.length - 2];
  const url = target ? href(target.path, target.stage, target.season) : href(fallback.join("/"));
  return `<a class="back-btn" href="${url}">${icon("back")}<span>Back to <strong>${esc(target?.label || routeLabel(fallback))}</strong></span></a>`;
}

// ---------- seasons ----------

function loadSeason(season) {
  if (!seasonCache[season]) {
    const info = SEASONS.find((x) => x.season === season);
    seasonCache[season] = fetch(`data/${info.file}?v=${Date.now()}`, { cache: "no-store" })
      .then((r) => { if (!r.ok) throw new Error(`${info.file}: HTTP ${r.status}`); return r.json(); })
      .catch((error) => {
        delete seasonCache[season];
        throw error;
      });
  }
  return seasonCache[season];
}

function showSeason(d) {
  DATA = d;
  const m = d.meta;
  document.title = `${m.title || `UAAP Season ${m.season} Men's Basketball`} Stats`;
  document.getElementById("footer-meta").innerHTML =
    `${esc(m.title)} · ${m.games_played} games · Data: ${esc(m.source)} · Updated ${esc(m.updated)}`;
  // the season picker lists only this league and division's seasons
  const group = LEAGUE_GROUPS.find((g) => g.items.some((x) => x.season === m.key));
  const select = document.getElementById("season-select");
  select.innerHTML = (group?.items || []).map((x) =>
    `<option value="${esc(x.season)}">${esc(x.label || `Season ${x.season}`)}${x.champion ? "" : " · live"}</option>`).join("");
  select.value = m.key;
  const league = m.league || "UAAP";
  document.querySelector(".brand-text").innerHTML = `${esc(league)} <span>${m.division === "Juniors'" ? "Juniors" : "Stats"}</span>`;
  document.getElementById("league-button").setAttribute("aria-label", `${group?.name || league}: switch league`);
  renderLeagueMenu(group);
}

// ---------- league switcher (the logo): UAAP, NCAA Men's, NCAA Juniors' ----------
let LEAGUE_GROUPS = [];

function leagueGroups(list) {
  const groups = [];
  for (const x of list) {
    const league = x.league || "UAAP", division = x.division || "Men's";
    const name = league === "UAAP" ? "UAAP Men's" : `${league} ${division}`;
    let g = groups.find((y) => y.name === name);
    if (!g) groups.push(g = { name, league, division, items: [] });
    g.items.push(x);
  }
  return groups;
}

function renderLeagueMenu(active) {
  const menu = document.getElementById("league-menu");
  menu.innerHTML = LEAGUE_GROUPS.map((g) => {
    const nums = g.items.map((x) => x.number ?? Number(x.season)).filter(Number.isFinite);
    const range = nums.length ? `Seasons ${Math.min(...nums)}–${Math.max(...nums)}` : "";
    const on = g === active;
    return `<a role="menuitem" class="league-item${on ? " active" : ""}" href="#" data-league="${esc(g.name)}"${on ? ' aria-current="true"' : ""}>
      <span class="league-item-name">${esc(g.name)}</span><span class="league-item-sub">${esc(range)}</span>
      ${on ? icon("check") : ""}</a>`;
  }).join("");
  menu.querySelectorAll("[data-league]").forEach((a) => (a.onclick = (e) => {
    e.preventDefault();
    closeLeagueMenu();
    const g = LEAGUE_GROUPS.find((y) => y.name === a.dataset.league);
    if (g && g !== active) switchSeason(g.items[0].season); // newest season of that league
  }));
}

function closeLeagueMenu() {
  document.getElementById("league-menu").hidden = true;
  document.getElementById("league-button").setAttribute("aria-expanded", "false");
}

document.getElementById("league-button").addEventListener("click", () => {
  const menu = document.getElementById("league-menu");
  const open = menu.hidden;
  menu.hidden = !open;
  document.getElementById("league-button").setAttribute("aria-expanded", String(open));
  if (open) menu.querySelector(".league-item")?.focus();
});
document.addEventListener("click", (e) => { if (!e.target.closest("#league-switch")) closeLeagueMenu(); });
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !document.getElementById("league-menu").hidden) {
    closeLeagueMenu();
    document.getElementById("league-button").focus();
  }
});

// Re-render, loading another season's data first when the URL asks for one.
async function route() {
  current = parseHash();
  const requestedHash = location.hash;
  const { season, parts: [page, arg] } = current;
  const switchData = DATA?.meta.key !== season;
  if (switchData) app.innerHTML = loadingMarkup;
  try {
    const coachData = page === "coach" ? Promise.all(coachAssignments(arg)
      .map(({ season: year }) => loadSeason(year).then((data) => [year, data]))) : undefined;
    const [seasonData, , coachSeasons] = await Promise.all([
      switchData ? loadSeason(season) : DATA, page === "archive" ? loadArchive() : undefined, coachData,
    ]);
    if (page === "players" && arg !== "roster" && requestedHash === location.hash) {
      await loadPlayerYearHistory(seasonData);
    }
    if (requestedHash !== location.hash) return;
    if (switchData) showSeason(seasonData);
    if (coachSeasons) coachSeasonData = Object.fromEntries(coachSeasons);
    render();
  } catch (error) {
    if (requestedHash === location.hash) showLoadError(error);
  }
}

// Switching seasons keeps the page when it exists in every season.
async function switchSeason(season) {
  const [page, arg] = current.parts;
  const keep = { player: "players", game: "", predictor: "predictor" };
  let path = page in keep ? keep[page] : current.parts.join("/");
  if (page === "player" && !isNcaa() && SEASONS.some((entry) => entry.season === season && entry.league === "UAAP")) {
    const currentUrl = location.hash;
    const selected = DATA;
    const requestedId = decodeURIComponent(arg);
    const id = selected.player_aliases?.[requestedId] || requestedId;
    const { seasons } = await loadPlayerHistorySeasons(selected);
    if (location.hash !== currentUrl || document.getElementById("season-select").value !== season) return;
    const row = playerHistoryRows(id, selected.player_profiles?.[id], seasons)
      .find((row) => String(row.season) === season);
    if (row?.id) path = "player/" + encodeURIComponent(row.id);
  }
  location.hash = href(path, current.stage, season);
}

function render() {
  current = parseHash();
  trackTrail();
  const [page, arg, secondArg] = current.parts;
  const showStages = !["predictor", "game", "coach", "career-coverage", "extra-games", "archive"].includes(page) &&
    !(page === "player" && isLimited() && !DATA.meta.box_score_archive && DATA.published_roster) &&
    !(page === "players" && arg === "roster");
  document.getElementById("stage-bar").hidden = !showStages;
  if (showStages) renderStageBar();
  const back = backButton(page);
  document.getElementById("page-nav").innerHTML = back;
  document.getElementById("toolbar").classList.toggle("toolbar-empty", !showStages && !back);

  const navKey = { leaders: "leaders", rankings: "leaders", players: "players", player: "players", "career-coverage": "players",
    records: "records", archive: "archive", awards: "awards", mvp: "awards", teams: "teams", team: "teams", coach: "teams", predictor: "predictor", "head-to-head": "head-to-head" }[page] || "standings";
  document.querySelectorAll("[data-nav]").forEach((a) => {
    const active = a.dataset.nav === navKey;
    a.classList.toggle("active", active);
    if (active) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    const base = a.getAttribute("href").split("?")[0].replace(/^#\//, "");
    a.setAttribute("href", href(base));
  });
  const playoffNav = document.querySelector('[data-nav="predictor"] span');
  if (playoffNav) playoffNav.textContent = DATA.playoffs || DATA.meta.key !== PREDICTOR_SEASON ? playoffLabel() : "Predictor";

  let html;
  const requestedPlayer = page === "player" ? decodeURIComponent(arg || "") : "";
  const playerId = DATA.player_aliases?.[requestedPlayer] || requestedPlayer;
  switch (page) {
    case "leaders": html = pageLeaders(); break;
    case "rankings": html = pageRanking(arg); break;
    case "records": html = pageRecords(); break;
    case "archive": html = pageArchive(arg, secondArg); break;
    case "awards": case "mvp": html = pageAwards(); break;
    case "players": html = arg === "roster" && DATA.published_roster ? pagePlayersLimited() : pagePlayers(); break;
    case "career-coverage": html = isNcaa() ? pagePlayers() : pageCareerCoverage(); break;
    case "player": html = pagePlayer(playerId); break;
    case "teams": html = pageTeams(); break;
    case "team": html = pageTeam(arg); break;
    case "coach": html = pageCoach(arg); break;
    case "game": html = pageGame(arg); break;
    case "extra-games": html = pageExtraGames(); break;
    case "head-to-head": html = pageHeadToHead(); break;
    case "predictor": html = DATA.playoffs?.format === "rounds" ? pagePlayoffRounds()
      : DATA.playoffs ? pagePlayoffs()
      : DATA.meta.key === PREDICTOR_SEASON ? pagePredictor(arg, secondArg)
      : `<h1>${esc(playoffLabel())}</h1><p class="muted">The bracket appears once this season's playoffs are complete.</p>`; break;
    default: html = pageStandings();
  }
  const missingPlayoffs = DATA.games.filter((game) => game.stage === "playoffs"
    && DATA.meta.missing_box_scores?.includes(game.game_id)).length;
  const playoffCoverage = current.stage === "playoffs" && !["game", "coach", "archive"].includes(page) && missingPlayoffs
    ? `<p class="card limited-note" role="note">Player stats exclude ${missingPlayoffs} playoff games without a complete box score. The bracket and game results cover every game.</p>` : "";
  app.innerHTML = playoffCoverage + html;
  if (page === "player") bindPlayerHistory(playerId);
  if (page === "career-coverage" && !isNcaa()) bindCareerCoverage();
  bindOriginToggle();
  bindAwardToggle();
  bindPlayerFilters();
  centerActiveNav();
  if (pendingPickFocus) {
    const target = app.querySelector(`[data-pick="${pendingPickFocus}"]`);
    if (target) target.focus({ preventScroll: true });
    pendingPickFocus = null;
  }
}

// keep the active tab visible when the nav scrolls sideways on phones
function centerActiveNav() {
  const nav = document.querySelector(".main-nav");
  const active = nav.querySelector(".active");
  if (active && nav.scrollWidth > nav.clientWidth) {
    nav.scrollLeft = active.offsetLeft - (nav.clientWidth - active.offsetWidth) / 2;
  }
}

window.addEventListener("hashchange", () => {
  const before = current.parts[0], beforeSeason = current.season;
  route().then(() => {
    // bracket picks stay in place; every other navigation starts at the top
    if (before === "predictor" && current.parts[0] === "predictor" && beforeSeason === current.season) return;
    window.scrollTo(0, 0);
  });
});

const toTop = document.getElementById("to-top");
window.addEventListener("scroll", () => { toTop.hidden = window.scrollY < 600; }, { passive: true });
toTop.addEventListener("click", () => {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
  document.getElementById("league-button").focus({ preventScroll: true });
});

function showLoadError(err) {
  app.innerHTML = `<p class="card error">Couldn't load the stats. Run <code>python build_site_data.py</code>, and open the site
    through a local server (VS Code Live Server, or <code>python -m http.server</code> in the site folder), not by double-clicking index.html.</p>
    <pre class="muted small">${esc(err)}</pre>`;
}

fetch(`data/seasons.json?v=${Date.now()}`, { cache: "no-store" })
  .then((r) => { if (!r.ok) throw new Error(`seasons.json: HTTP ${r.status}`); return r.json(); })
  .then((list) => {
    SEASONS = list;
    LEAGUE_GROUPS = leagueGroups(list);
    const select = document.getElementById("season-select");
    select.onchange = () => switchSeason(select.value);
    return route();
  })
  .catch(showLoadError);
