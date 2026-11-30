let DATA = null;          // the season being shown (data/s<season>.json)
let SEASONS = [];         // data/seasons.json, newest first
const seasonCache = {};
const app = document.getElementById("app");
const loadingMarkup = app.innerHTML;

// ---------- helpers ----------

const STAGE_IDS = ["r1", "r2", "season", "playoffs"];
const stageIds = () => DATA.meta.stages.map((s) => s.id);
const PREDICTOR_SEASON = "89"; // the interactive Final Four predictor is for Season 89
const TEAM_COACHES = {
  ADMU: { name: "Louie Alas", interim: true },
  ADU: { name: "Nash Racela" },
  DLSU: { name: "Topex Robinson" },
  FEU: { name: "Sean Chambers" },
  NU: { name: "Jeff Napa" },
  UE: {
    name: "Paolo Hubalde", interim: true, record: "1–11",
    previous: { name: "Chris Gavina", record: "0–2" },
  },
  UP: { name: "Goldwin Monteverde" },
  UST: { name: "Pido Jarencio" },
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
const RT = () => DATA.meta.rating || { key: "sp", label: "SP", name: "Statistical Points", decimals: 1 };
const rtNum = (v) => num(v, RT().decimals);
const rtPlural = () => RT().label + "s";
const teamName = (code) => DATA.teams[code] || code;
const playerLink = (p) => `<a href="${href("player/" + encodeURIComponent(p.id))}">${esc(p.player)}</a>`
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

  const games = DATA.games.filter((g) => current.stage === "season" ? g.stage !== "playoffs" : g.stage === current.stage)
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
    <p class="muted small">Ranked by win %, then head-to-head among tied teams, then point differential.</p>
    ${groupNote}
    <div class="action-row">
      <a class="chip-link" href="${href("head-to-head")}">${icon("h2h")}Head-to-head records${icon("chevron-right", "chip-chevron")}</a>
      <a class="chip-link" href="${href("predictor")}">${icon("target")}${DATA.playoffs || isNcaa() ? `${esc(playoffLabel())} ${DATA.meta.complete ? "results" : "bracket"}` : "Final Four scenarios"}${icon("chevron-right", "chip-chevron")}</a>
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

function pageGame(id) {
  const game = DATA.games.find((g) => String(g.game_id) === id);
  if (!game) return `<h1>Game not found</h1>`;

  const { team_a: a, team_b: b, score_a: scoreA, score_b: scoreB } = game;
  const summary = [[a, scoreA], [b, scoreB]].map(([team, score]) =>
    `<div class="card box-score-team" data-team="${esc(team)}">
      ${teamLink(team, { full: true })}
      <strong class="${score === Math.max(scoreA, scoreB) ? "win" : "loss"}">${score}</strong>
    </div>`).join("");
  const formatTime = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  const shooting = (key, label) => ({
    key, label, render: (p) => p.dnp ? "—" : `${p[key + "m"]}–${p[key + "a"]}`,
  });
  const count = (key, label) => ({ key, label, render: (p) => p.dnp ? "—" : p[key] });
  const cols = [
    { key: "player", label: "Player", left: true, sticky: true, render: (p) =>
      playerLink(p) + (p.starter ? ' <span class="small muted" title="Starter">★</span>' : "") },
    { key: "jersey", label: "#" },
    { key: "seconds", label: "MIN", render: (p) => p.dnp ? "DNP" : formatTime(p.seconds) },
    count("pts", "PTS"),
    shooting("fg", "FG"), shooting("fg2", "2PT"), shooting("fg3", "3PT"), shooting("ft", "FT"),
    count("oreb", "OREB"), count("dreb", "DREB"), count("reb", "REB"), count("ast", "AST"),
    count("stl", "STL"), count("blk", "BLK"), count("tov", "TO"), count("pf", "PF"), count("fouls_drawn", "FD"),
    { key: "plus_minus", label: "+/−", render: (p) => p.dnp ? "—" : `${p.plus_minus > 0 ? "+" : ""}${p.plus_minus}` },
  ];
  const meta = `<ul class="meta-list">
      ${[["calendar", game.date], ["pin", game.venue], ["flag", (game.round || stageLabel(game.stage)) + (game.ot ? " · Overtime" : "")]].filter(([, v]) => v)
        .map(([i, v]) => `<li>${icon(i)}${esc(v)}</li>`).join("")}
    </ul>`;
  if (isLimited()) {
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
      ${limitedNotice(L ? "Only the final score and each team's game leaders are available." : "Only the final score is available for this game.")}`;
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
    <p class="muted small">★ Starter. Shooting lines show makes–attempts. FD = fouls drawn.</p>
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

const ROOKIE_YEARS = ["1st year"]; // one-and-done players are not rookies
const isRookie = (p) => ROOKIE_YEARS.includes(DATA.player_profiles?.[p.id]?.year);
const fullName = (p) => DATA.player_profiles?.[p.id]?.full_name
  || DATA.rookie_candidates?.[p.id]?.name
  || DATA.freshman_candidates?.[p.id]?.name
  || p.player;

// ---------- seasons without box scores (84-86) ----------
// Only scores, the bracket and the official awards/leaders exist for these seasons.

const isLimited = () => Boolean(DATA.meta.limited);
const fsaBadge = (p) => (p?.fsa ? ' <span class="badge" title="Foreign Student-Athlete">FSA</span>' : "");
// an official name with no player page behind it
const plainName = (p) => `${esc(p.full_name)}${fsaBadge(p)}`;

function limitedNotice(what = "") {
  if (!isLimited()) return "";
  const sources = (DATA.meta.sources || []).map((url) => {
    const host = new URL(url).hostname.replace(/^www\.|^en\./, "");
    return `<a class="icon-link" href="${esc(url)}" target="_blank" rel="noopener">${esc(host)}${icon("external")}</a>`;
  }).join(" · ");
  return `<div class="card limited-note" role="note">${icon("info")}
    <div><strong>${seasonName()} has no player box scores.</strong>
      ${what || "Scores, standings, the bracket and the official awards and leaders are shown."}
      ${DATA.meta.note ? `<span class="muted"> ${esc(DATA.meta.note)}</span>` : ""}
      ${sources ? `<span class="limited-sources small">Sources: ${sources}</span>` : ""}</div>
  </div>`;
}

function officialLeaderTable(id, rows, valueLabel, { rank = false, decimals = null } = {}) {
  const fmt = (v) => (decimals === null ? String(v) : Number(v).toFixed(decimals));
  const cols = [
    ...(rank ? [{ key: "rank", label: "#", render: (_, i) => `<strong>${i + 1}</strong>` }] : [{ key: "cat", label: "Category", left: true }]),
    { key: "player", label: "Player", left: true, render: (r) => plainName(r) },
    { key: "team", label: "Team", left: true, render: (r) => teamLink(r.team) },
    { key: "value", label: valueLabel, render: (r) => `<strong>${esc(fmt(r.value))}${/%$/.test(r.cat) ? "%" : ""}</strong>` },
  ];
  return table(id, cols, rows, { sortable: false, scrollLabel: valueLabel });
}

const AWARDS = {
  mvp: { label: "MVP", title: "Most Valuable Player", race: "MVP race", pick: (p) => !p.fsa, size: 1,
    who: "Local players" },
  rookie: { label: "Rookie", title: "Rookie of the Year", race: "Rookie of the Year race", pick: isRookie, size: 1,
    who: "First-year players (one-and-done excluded)" },
  fsa: { label: "Best FSA", title: "Best Foreign Student-Athlete", race: "Best FSA race", pick: (p) => p.fsa, size: 1,
    mustLeadOverall: true, since: 88, who: "Only if an FSA tops the overall SP race · first given in Season 88" },
  mythical: { label: "Mythical Team", title: "Mythical Team", race: "Mythical Team race", pick: () => true, size: 5,
    maxFsa: 1, who: "All players · only 1 FSA allowed" },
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

function spRanking(pick) {
  const ranked = DATA.stages[current.stage].players
    .filter((p) => p.qualified && p.sp !== null && pick(p))
    .sort((a, b) => b.sp - a.sp)
    .map((p) => ({ ...p }));
  ranked.forEach((p, i) => { p.awardRank = i && p.sp === ranked[i - 1].sp ? ranked[i - 1].awardRank : i + 1; });
  return ranked;
}

// Award winners in SP order, honouring the FSA cap (the Mythical Team allows one FSA).
function awardWinners(award, ranked) {
  if (award.waiting) return [];
  // Best FSA is only given when an FSA leads the whole SP race.
  if (award.mustLeadOverall) {
    const leader = spRanking(() => true)[0];
    if (!leader || !award.pick(leader)) return [];
  }
  const winners = [];
  let fsaCount = 0;
  for (const p of ranked) {
    if (winners.length === award.size) break;
    if (award.canWin && !award.canWin(p)) continue;
    if (p.fsa && award.maxFsa !== undefined) {
      if (fsaCount >= award.maxFsa) continue;
      fsaCount++;
    }
    winners.push(p);
  }
  return winners;
}

function awardPlayerLine(p) {
  return `<a class="award-player" data-team="${esc(p.team)}" href="${href("player/" + encodeURIComponent(p.id))}">
    ${teamLogo(p.team)}
    <span class="award-player-text"><strong>${esc(fullName(p))}</strong><span>${esc(teamName(p.team))}</span></span>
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
        ${num(top.sp)} SPs, No. ${place} overall.</span></div>`;
  };
  const notYet = award.since && DATA.meta.season < award.since;
  const body = notYet
    ? `<div class="award-winner"><strong class="muted">Not yet an award</strong>
        <span class="award-line">The UAAP first gave the Best FSA award in Season ${award.since}.
          ${pool[0] ? `Top FSA by SPs: ${esc(fullName(pool[0]))} (${esc(pool[0].team)}), ${num(pool[0].sp)} SPs.` : ""}</span></div>`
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

function finalsMvpCard(compact = false) {
  const fm = DATA.awards?.finals_mvp;
  if (!fm) return "";
  const a = fm.averages;
  const inner = `${icon("award")}${teamLogo(fm.team)}
    <div><span>Finals MVP</span><strong>${fm.id ? esc(fullName({ id: fm.id, player: fm.player })) : plainName(fm)}</strong>
      ${a ? `<em>${num(a.pts)} PTS · ${num(a.reb)} REB · ${num(a.ast)} AST in ${a.gp} Finals game${a.gp === 1 ? "" : "s"}</em>` : ""}</div>`;
  const cls = `bk-champion bk-fmvp${compact ? " bk-fmvp-compact" : ""}`;
  return fm.id
    ? `<a class="${cls}" data-team="${esc(fm.team)}" href="${href("player/" + encodeURIComponent(fm.id))}">${inner}</a>`
    : `<div class="${cls}" data-team="${esc(fm.team)}">${inner}</div>`;
}

function pagePlayoffs() {
  const P = DATA.playoffs;
  const seedOf = (t) => P.seeds.indexOf(t) + 1 || null;
  const col = (title, sub, body, cls = "") =>
    `<section class="bk-col${cls}"><header class="bk-col-head"><h3>${title}</h3><p>${sub}</p></header><div class="bk-col-body">${body}</div></section>`;

  const columns = [];
  if (P.seeding.length) {
    columns.push(col("Seeding playoffs", "Tied teams play once for a spot", P.seeding.map((g) => resultMatch({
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
    return col(r.name, r.note, r.series.map((s) => seriesCard(s, byId)).join("") + (finals ? champ : "")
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
  const playerBody = (info, line) => `
    <strong>${info.id
      ? `<a href="${href("player/" + encodeURIComponent(info.id))}">${esc(fullName({ id: info.id, player: info.player }))}</a>`
      : plainName(info)}</strong>
    <span class="award-team">${esc(teamName(info.team))}</span>
    <span class="award-line">${line}</span>`;
  const officialSp = DATA.official?.sp_leaders || [];
  const seasonLine = (info) => {
    if (!info.id) {
      const i = officialSp.findIndex((r) => r.full_name === info.full_name && r.team === info.team);
      return i >= 0 ? `Official SPs: ${officialSp[i].value} (No. ${i + 1})` : "";
    }
    const p = seasonRow(info.id);
    return p ? `${esc(stageLabel("season"))}: ${rtNum(p.sp)} ${rtPlural()} · ${num(p.pts)} PTS · ${num(p.reb)} REB · ${num(p.ast)} AST` : "";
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
      ? `Finals (${a.gp} games): ${num(a.pts)} PTS · ${num(a.reb)} REB · ${num(a.ast)} AST · ${num(a.stl)} STL · ${num(a.fg_pct)} FG%`
      : "")));
  }
  if (A.mvp) cards.push(card("mvp", "Most Valuable Player", A.mvp, playerBody(A.mvp, seasonLine(A.mvp))));
  if (A.roy) cards.push(card("roy", "Rookie of the Year", A.roy, playerBody(A.roy, seasonLine(A.roy))));
  if (A.foy) cards.push(card("foy", "Freshman of the Year", A.foy, playerBody(A.foy, seasonLine(A.foy))));
  if (A.dpoy) cards.push(card("dpoy", "Defensive Player of the Year", A.dpoy, playerBody(A.dpoy, seasonLine(A.dpoy))));
  if (A.mip) cards.push(card("mip", "Most Improved Player", A.mip, playerBody(A.mip, seasonLine(A.mip))));

  // official team selections (Mythical Five, All-Defensive Team)
  const teamList = (title, list) => !list ? "" : `
    <section class="card award-card award-mythical official-card">
      <header class="award-head">${icon("star")}
        <div><h3>${esc(title)}</h3><span class="official-tag">Official</span></div></header>
      <ol class="award-list">${list.map((p) => {
        const inner = `${teamLogo(p.team)}
          <span class="award-player-text"><strong>${p.id ? esc(fullName({ id: p.id, player: p.player })) : plainName(p)}</strong><span>${esc(teamName(p.team))}</span></span>`;
        const row = p.id && seasonRow(p.id);
        const value = row ? `<span class="award-sp"><strong>${rtNum(row.sp)}</strong> ${rtPlural()}</span>` : "";
        return `<li>${p.id
          ? `<a class="award-player" data-team="${esc(p.team)}" href="${href("player/" + encodeURIComponent(p.id))}">${inner}${value}</a>`
          : `<div class="award-player" data-team="${esc(p.team)}">${inner}</div>`}</li>`;
      }).join("")}</ol>
      ${list.length > 5 && title === "Mythical Five" ? `<p class="small muted">${list.length} players were named (a tie for the last spot).</p>` : ""}
      ${list.filter((p) => p.fsa).length > 1 ? `<p class="small muted">${list.filter((p) => p.fsa).length} FSAs made the team: there was no one-FSA limit this season.</p>` : ""}
    </section>`;
  const lists = teamList("Mythical Five", A.mythical) + teamList("All-Defensive Team", A.all_defensive);

  return `<h2>Official awards · ${seasonName()}</h2>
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
    ${limitedNotice("The awards below are the official winners; there are no box scores to rebuild the SP race.")}
    ${officialAwards()}
    ${playersOfTheWeek()}
    <h2>Statistical Points leaders</h2>
    ${sp.length ? `<p class="muted small">${esc(O.sp_leaders_note || "Official Statistical Points")}.</p>
      ${officialLeaderTable("official-sp", sp, "SP", { rank: true })}`
      : '<p class="muted">The official SP ladder for this season isn’t published on the sources used here.</p>'}
    <section class="card rules-card">
      <h3>${icon("info")}Award rules before Season 88</h3>
      <ul>
        <li><strong>FSAs could win MVP</strong>${DATA.awards?.mvp?.fsa ? ` (${esc(DATA.awards.mvp.full_name)} did this season)` : ""}. The MVP went to the top of the SP race, local or foreign.</li>
        <li><strong>No FSA limit on the Mythical Five.</strong> The top five in SPs made the team, however many were FSAs.</li>
        <li><strong>No Best FSA award.</strong> It was first given in Season 88.</li>
      </ul>
    </section>
    ${fsaList.length ? `<h2>Foreign student-athletes · ${seasonName()}</h2>
      <ul class="fsa-list">${fsaList.map((p) => `<li data-team="${esc(p.team)}">${teamLogo(p.team)}<span>${esc(p.full_name)}</span><span class="muted small">${esc(p.team)}</span></li>`).join("")}</ul>
      ${O.fsa_note ? `<p class="small muted">${esc(O.fsa_note)}</p>` : ""}` : ""}`;
}

function ncaaAwardTable(key, rows, stats, empty) {
  const cols = [
    { key: "rank", label: "#", render: (_, i) => i + 1 },
    { key: "player", label: "Player", left: true, sticky: true, render: playerLink },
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
        <p class="muted">Running ${esc(RT().label)} averages for ${group} after each team game.</p>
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
      label.textContent = point ? point.average.toFixed(2) : "—";
      const detail = point ? (point.game_sp === null ? "Sat out" : `${point.game_sp} ${ratingLabel} that game`) : "No average yet";
      button.title = detail;
      button.setAttribute("aria-label", `${fullName(players[i])}, ${point ? `${label.textContent} ${ratingLabel} per game, ` : ""}${detail}`);
    });
    const leader = [...visible].filter((i) => points[i])
      .sort((a, b) => points[b].average - points[a].average)[0];
    summary.textContent = leader === undefined ? "" :
      `After team game ${game}, ${fullName(players[leader])} leads the players shown at ${points[leader].average.toFixed(2)} ${ratingLabel} per game.`;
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
  const AW = awardSet();
  if (!AW[awardView]) awardView = "mvp";
  const award = AW[awardView];
  const ranked = spRanking(award.pick);
  const rt = RT();
  const stageComplete = current.stage === "season"
    && DATA.stages.season.standings.every((team) => team.gp >= DATA.meta.elim_games);

  const toggle = `<div class="seg" role="group" aria-label="Award race">
    ${Object.entries(AW).map(([k, a]) =>
      `<button type="button" data-award="${k}" aria-pressed="${awardView === k}" class="${awardView === k ? "active" : ""}">${a.label}</button>`).join("")}
  </div>`;

  const cols = [
    { key: "rank", label: "#", render: (p) => `<strong>${p.awardRank}</strong>` },
    { key: "player", label: "Player", left: true, sticky: true,
      render: (p) => playerLink(p) + (isRookie(p) && awardView !== "rookie" ? ' <span class="badge badge-rookie" title="Rookie">R</span>' : "")
        + (inLine(p) && award.canWin ? ' <span class="status-tag">Projected MVP</span>' : "")
        + (award.canWin && !award.waiting && !award.canWin(p) ? ' <span class="status-tag status-blocked" title="Team did not reach the semifinals">MVP ineligible</span>' : "")
        + (blocked(p) ? ' <span class="status-tag status-blocked" title="Only one FSA can make the Mythical Team">FSA limit</span>' : "") },
    { key: "team", label: "Team", left: true, render: (p) => teamLink(p.team) },
    { key: "gp", label: "GP" },
    { key: "wins", label: "W", title: "Team wins in games he played", render: (p) => p.totals.wins },
    { key: "sp", label: rt.label, title: `${rt.name} per game`, render: (p) => `<strong class="sp-value">${rtNum(p.sp)}</strong>` },
    { key: "stats", label: rt.stats_label || "Stats ×2", title: rt.stats_title || "2 × (PTS + REB + 2×AST + 2×STL + BLK), per game",
      render: (p) => num(p.sp_parts.stats) },
    { key: "tov", label: "−TO", title: "Turnovers per game", render: (p) => `<span class="sp-minus">−${num(p.sp_parts.tov)}</span>` },
    ...(R.sp_penalty_points ? [{ key: "pen", label: "−T/U", title: `${R.sp_penalty_points} points per technical / unsportsmanlike foul, per game`,
      render: (p) => p.totals.penalty_fouls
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
  const blocked = (p) => award.maxFsa !== undefined && p.fsa && !inLine(p) && p.sp >= cutoff;
  return `
    <h1>${seasonName()} Awards</h1>
    ${officialAwards()}
    ${isNcaa() && !isNcaa102() ? ncaaExtraAwards() : ""}
    ${isNcaa102() ? "" : playersOfTheWeek()}
    ${isNcaa() && DATA.official?.sp_leaders?.length ? `<h2>Official PAVs</h2>
      <p class="muted small">${esc(DATA.official.sp_leaders_note || "Official Player Average Values")}. The race below is this site's estimate from the LiveStats box scores.</p>
      ${officialLeaderTable("official-pav", DATA.official.sp_leaders, "PAV", { rank: true, decimals: 2 })}` : ""}
    <h2>${esc(rt.name)} race${rt.estimated ? " (estimated)" : ""} · ${stageLabel(current.stage)}</h2>
    <p class="muted">${isNcaa()
      ? `The NCAA picks its MVP and Mythical Five by ${esc(rt.name)} (${rt.label}) per game. The PAVs here are estimates from the LiveStats box scores (see “How PAVs are counted”).`
      : "Every award is decided by UAAP Statistical Points (SPs) per game."} ${current.stage === "season"
      ? (DATA.meta.complete || stageComplete ? `Final ${esc(stageLabel("season").toLowerCase())} numbers (${DATA.meta.elim_games || 14} games).` : `Projected from the ${esc(stageLabel("season").toLowerCase())} so far.`)
      : current.stage === "playoffs" ? `${esc(playoffLabel())} games only.` : `${stageLabel(current.stage)} only.`}</p>
    <div class="award-grid${isNcaa() && !isNcaa102() ? " award-grid-2" : ""}">
      ${Object.keys(AW).map(awardCard).join("")}
    </div>

    <h2 id="award-race">${esc(award.race)} · ${stageLabel(current.stage)}</h2>
    <div class="filters">${toggle}
      <span class="muted small">${award.canWin ? "All qualified players are ranked by estimated PAV. Only semifinalists can win MVP." : esc(award.who) + (award.mustLeadOverall ? "" : ` · ${award.size === 1 ? "the leader wins" : `top ${award.size} make the team`}`)}</span></div>
    ${awardTrendChart(award, ranked)}
    ${table("award-race", cols, ranked, { sortable: false, scrollLabel: award.race, empty: "No qualified players yet.",
      rowClass: (p) => (inLine(p) ? "row-award" : blocked(p) ? "row-blocked" : "") })}

    <details class="sp-formula card">
      <summary class="sp-formula-head">${icon("info")}<strong>How ${rtPlural()} are counted</strong></summary>
      ${rt.steps ? `<ol>${rt.steps.map((x) => `<li>${x}</li>`).join("")}</ol>
      ${rt.check ? `<p class="small muted">${esc(rt.check)}</p>` : ""}` : `<ol>
        <li><code>PTS + REB + (AST × 2) + (STL × 2) + BLK</code></li>
        <li>Multiply the result by <strong>2</strong></li>
        <li>Subtract <strong>turnovers</strong> and <strong>${R.sp_penalty_points} points</strong> per technical / unsportsmanlike foul</li>
        <li>Add <strong>${bonus} bonus points</strong> for each team win he played in</li>
        <li>Divide by <strong>games played</strong></li>
      </ol>
      <p class="small muted">Checked against the official Season 88 SP ladder: this formula reproduces every published value exactly.</p>`}
    </details>
    <p class="note">Players must appear in at least ${R.min_games_share * 100}% of their team’s games in the stage to qualify.
      ${isNcaa() ? `For NCAA Season 102 MVP, the player’s team must also have reached the semifinals. Rookie of the Year covers first-time NCAA seniors players; Freshman of the Year is limited to true first-year college players.` : `Rookies are players listed as 1st year; one-and-done players are not eligible. Technical and unsportsmanlike fouls come from the LiveStats play-by-play;
      team and bench technicals aren’t charged to a player.`}</p>
    ${isNcaa102() ? ncaaExtraAwards() + playersOfTheWeek() : ""}`;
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
    ${limitedNotice("These are the official season leaders; full rankings need box scores.")}
    ${O.stat_leaders?.length ? `<h2>Season stat leaders</h2>
      <p class="muted small">${esc(O.stat_leaders_note || "Official averages")}.</p>
      ${officialLeaderTable("official-stats", O.stat_leaders, "Average")}` : ""}
    ${O.sp_leaders?.length ? `<h2>Statistical Points leaders</h2>
      <p class="muted small">${esc(O.sp_leaders_note || "Official Statistical Points")}.</p>
      ${officialLeaderTable("official-sp-leaders", O.sp_leaders, "SP", { rank: true })}` : ""}`;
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
      { key: cat, label: cat.endsWith("pct") ? "%" : "Avg", render: (p) => `<strong>${cat === "sp" ? rtNum(p[cat]) : num(p[cat])}</strong>` },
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
    { key: cat, label: esc(label), render: (p) => `<strong>${cat === "sp" ? rtNum(p[cat]) : num(p[cat])}</strong>` },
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

function playerCols({ showTeam = true } = {}) {
  const cols = [
    { key: "player", label: "Player", left: true, sticky: true, render: playerLink },
  ];
  if (showTeam) cols.push({ key: "team", label: "Team", left: true, render: (p) => teamLink(p.team), sortValue: (p) => p.team });
  cols.push(
    { key: "jersey", label: "#", title: "Jersey number", render: (p) => esc(p.jersey), sortValue: (p) => Number(p.jersey) },
    { key: "gp", label: "GP" }, { key: "gs", label: "GS" },
    statCol("sp", RT().label, { title: `${RT().name} per game`, d: RT().decimals }),
    statCol("pts", "PTS"), statCol("min", "MIN"), statCol("reb", "REB"), statCol("ast", "AST"),
    statCol("stl", "STL"), statCol("blk", "BLK"), statCol("tov", "TO", { rank: false }),
    statCol("pf", "PF", { rank: false }), statCol("plus_minus", "+/-", { rank: false, fmt: signed }),
    statCol("fgm", "FGM"), statCol("fga", "FGA"), statCol("fg_pct", "FG%"),
    statCol("fg3m", "3PM"), statCol("fg3a", "3PA"), statCol("fg3_pct", "3P%"),
    statCol("ftm", "FTM"), statCol("fta", "FTA"), statCol("ft_pct", "FT%"),
  );
  return cols;
}

function rosterPlayer(id, profile) {
  const [team] = id.split("|");
  return { id, team, player: profile.full_name, jersey: profile.jersey, fsa: profile.fsa };
}

function playersWithoutAppearances() {
  const activeIds = new Set(DATA.stages.season.players.map((p) => p.id));
  return Object.entries(DATA.player_profiles || {})
    .filter(([id]) => !activeIds.has(id))
    .map(([id, profile]) => rosterPlayer(id, profile));
}

function dnpRoster(tableId, rows, showTeam = true) {
  if (!rows.length) return "";
  const cols = [{ key: "player", label: "Player", left: true, render: playerLink }];
  if (showTeam) cols.push({ key: "team", label: "Team", left: true, render: (p) => teamLink(p.team) });
  cols.push({ key: "status", label: "Status", render: () => '<span class="status-tag">DNP</span>' });
  return `<h2>No appearances recorded · Season 89</h2>
    ${table(tableId, cols, rows, { sortable: false })}`;
}

function pagePlayersLimited() {
  return `
    <h1>${seasonName()} Players</h1>
    ${limitedNotice("Player stats need box scores, which aren't available for this season.")}
    <div class="action-row">
      <a class="chip-link" href="${href("leaders")}">${icon("star")}Official stat leaders${icon("chevron-right", "chip-chevron")}</a>
      <a class="chip-link" href="${href("awards")}">${icon("award")}Awards and Mythical Five${icon("chevron-right", "chip-chevron")}</a>
    </div>`;
}

function pagePlayers() {
  if (isLimited()) return pagePlayersLimited();
  const query = pf.q.trim().toLowerCase();
  const matchesFilters = (p) => (!pf.team || p.team === pf.team) &&
    (!query || p.player.toLowerCase().includes(query) ||
      DATA.player_profiles?.[p.id]?.full_name?.toLowerCase().includes(query));
  let rows = filterByOrigin(DATA.stages[current.stage].players).filter(matchesFilters);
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
      <span class="muted small">${rows.length} players · per-game averages · #n = league rank · click a column to sort</span>
    </div>
    ${table("players", playerCols(), rows, {
      defaultKey: "pts", scrollLabel: "Player stats", empty: "No player stats match these filters.",
    })}
    ${dnpRoster("players-dnp", dnp)}`;
}

function bindPlayerFilters() {
  const q = document.getElementById("pf-q");
  if (!q) return;
  q.oninput = () => { pf.q = q.value; render(); const el = document.getElementById("pf-q"); el.focus(); el.setSelectionRange(el.value.length, el.value.length); };
  document.getElementById("pf-team").onchange = (e) => { pf.team = e.target.value; render(); };
  document.getElementById("pf-qual").onchange = (e) => { pf.qualified = e.target.checked; render(); };
}

const PLAYING_YEAR_LABELS = {
  "1st year": "1st Year (Freshman)",
  "2nd year": "2nd Year (Sophomore)",
  "3rd year": "3rd Year (Junior)",
  "4th year": "4th Year (Senior)",
  "5th year": "5th Year (Senior)",
};
const playingYearLabel = (year) => PLAYING_YEAR_LABELS[year] || year || "Unconfirmed";

function transferEligibilityFields(eligibility) {
  if (!eligibility) return "";
  const seasons = (n) => `${n} ${n === 1 ? "season" : "seasons"}`;
  const remaining = Number.isInteger(eligibility.remaining)
    ? `${seasons(eligibility.remaining)} after Season ${eligibility.after}${eligibility.estimated ? " (projected)" : ""}`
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

const FIRST_PLAYER_HISTORY_SEASON = 87;

function playerHistoryRows(id, profile, seasons) {
  const statsBySeason = new Map(seasons.map((data) => [data.meta.season, data]));
  const notes = profile?.season_notes || {};
  const played = profile?.competition_seasons || [];
  const seasonNumbers = [...new Set([...statsBySeason.keys(), ...Object.keys(notes).map(Number)])];
  return seasonNumbers.filter((season) => season <= seasons[0].meta.season).sort((a, b) => b - a).flatMap((season) => {
    const data = statsBySeason.get(season);
    const seasonId = profile?.history_ids?.[season] || profile?.history_id || id;
    const stats = data?.stages.season.players.find((p) => p.id === seasonId);
    const playedYear = played.includes(season) ? played.filter((n) => n <= season).length : undefined;
    if (stats) return [{ ...stats, season, playedYear, year: data.player_profiles?.[seasonId]?.year }];
    const note = notes[season];
    return note ? [{ season, team: note.team, year: note.year, playedYear, note }] : [];
  });
}

function playerHistoryTable(rows, activeSeason) {
  const cols = [
    { key: "season", label: "Season", left: true, sticky: true, render: (r) => {
      const label = `Season ${r.season}`;
      return r.id && r.season !== activeSeason
        ? `<a href="${href("player/" + encodeURIComponent(r.id), "season", String(r.season))}">${label}</a>`
        : `<strong>${label}</strong>`;
    } },
    { key: "team", label: "Team", left: true, render: (r) =>
      r.note ? `${esc(r.team)} · <a href="${esc(r.note.source)}">${esc(r.note.text)}</a>` : esc(r.team) },
    { key: "year", label: "Timeline year", left: true, render: (r) => esc(playingYearLabel(r.year)) },
    ...(rows.some((r) => r.playedYear) ? [{ key: "playedYear", label: "Season played" }] : []),
    { key: "gp", label: "GP" }, { key: "gs", label: "GS" },
    ...[
      ["min", "MIN"], ["pts", "PTS"], ["reb", "REB"], ["ast", "AST"], ["stl", "STL"],
      ["blk", "BLK"], ["tov", "TO"], ["fg_pct", "FG%"], ["fg3_pct", "3P%"], ["ft_pct", "FT%"],
    ].map(([key, label]) => statCol(key, label, { rank: false })),
  ];
  return table("player-history", cols, rows, { sortable: false, compact: true,
    scrollLabel: "Player season history", empty: "No regular-season appearances in the available box scores." });
}

async function bindPlayerHistory(id) {
  const panel = document.getElementById("player-season-history");
  if (!panel) return;
  const selected = DATA;
  const earlier = SEASONS.filter((s) => s.league === "UAAP" && !s.limited
    && s.number >= FIRST_PLAYER_HISTORY_SEASON && s.number < selected.meta.season)
    .sort((a, b) => b.number - a.number);
  const loaded = await Promise.allSettled(earlier.map((s) => loadSeason(s.season)));
  if (!panel.isConnected) return;
  const seasons = [selected, ...loaded.flatMap((result) => result.status === "fulfilled" ? [result.value] : [])];
  const rows = playerHistoryRows(id, selected.player_profiles?.[id], seasons);
  panel.innerHTML = playerHistoryTable(rows, selected.meta.season)
    + (loaded.some((result) => result.status === "rejected")
      ? '<p class="small muted">Some earlier seasons could not load. Reload the page to try again.</p>' : "");
  panel.removeAttribute("aria-busy");
}

function pagePlayer(id) {
  if (isLimited()) return pagePlayersLimited();
  const splits = stageIds().map((sid) => {
    const p = DATA.stages[sid].players.find((x) => x.id === id);
    return p ? { ...p, stageId: sid } : null;
  }).filter(Boolean);
  const profiles = DATA.player_profiles || {};
  const profile = Object.hasOwn(profiles, id) ? profiles[id] : null;
  if (!splits.length && !profile) return `<p>Player not found.</p>`;
  const p = splits[splits.length - 1] || rosterPlayer(id, profile);
  const year = profile?.year;
  const eligibility = profile?.transfer_eligibility;
  const finalEligibleSeason = profile?.final_eligible_season;
  const playedSeasons = profile?.competition_seasons?.filter((season) => season <= DATA.meta.season).length;
  const history = !isNcaa() && DATA.meta.season >= FIRST_PLAYER_HISTORY_SEASON ? `
    <h2>Season history</h2>
    <p class="muted small">Regular-season averages and shooting percentages. Timeline year includes documented sit-out years. Season played counts actual competition when the full history is known.</p>
    <div id="player-season-history" aria-busy="true"><p class="muted small">Loading season history…</p></div>` : "";
  const header = `
    <section class="card player-profile" data-team="${esc(p.team)}" aria-labelledby="player-name">
      ${teamLogo(p.team, "player-watermark")}
      <div class="player-head">
        ${p.jersey ? `<span class="player-number">#${esc(p.jersey)}</span>` : ""}
        <div class="player-identity">
          <h1 id="player-name">${esc(profile?.full_name || p.player)}${p.fsa ? ' <span class="badge">FSA</span>' : ""}</h1>
          <a class="player-team" href="${href("team/" + p.team)}">${esc(teamName(p.team))}</a>
        </div>
      </div>
      ${isNcaa() ? "" : `<dl class="player-details">
        <div><dt>Height:</dt><dd>${esc(formatPlayerHeight(profile?.height))}</dd></div>
        <div><dt>Timeline year:</dt><dd>${profile?.one_and_done_source
          ? `<a href="${esc(profile.one_and_done_source)}">${esc(playingYearLabel(year))}</a>`
          : esc(playingYearLabel(year))}</dd></div>
        ${playedSeasons ? `<div><dt>UAAP seasons played:</dt><dd>${playedSeasons}</dd></div>` : ""}
        ${finalEligibleSeason ? `<div><dt>UAAP eligibility:</dt><dd><a href="${esc(finalEligibleSeason.source)}">${esc(finalEligibleSeason.label)} · Season ${esc(finalEligibleSeason.season)} is his ${finalEligibleSeason.season > DATA.meta.season ? "expected " : ""}final playing year</a></dd></div>` : ""}
        ${transferEligibilityFields(eligibility)}
      </dl>${eligibility ? `<p class="note">${eligibility.detail ? esc(eligibility.detail) + " " : ""}<a href="${esc(eligibility.source)}">Eligibility source</a></p>` : ""}`}
    </section>`;

  if (!splits.length) {
    return `${header}
      <p><strong>DNP</strong> · No appearances recorded in the ${seasonName()} box scores on this site.</p>
      ${profile.note ? `<p class="muted">${esc(profile.note)}</p>` : ""}
      ${history}`;
  }

  const splitCols = [
    { key: "stage", label: "Stage", left: true, render: (r) => `<strong>${stageLabel(r.stageId)}</strong>` },
    { key: "gp", label: "GP" }, { key: "gs", label: "GS" },
    statCol("sp", RT().label, { title: `${RT().name} per game`, d: RT().decimals }),
    statCol("min", "MIN"), statCol("pts", "PTS"), statCol("reb", "REB"), statCol("ast", "AST"),
    statCol("stl", "STL"), statCol("blk", "BLK"), statCol("tov", "TO", { rank: false }),
    statCol("pf", "PF", { rank: false }), statCol("plus_minus", "+/-", { rank: false, fmt: signed }),
    statCol("fgm", "FGM"), statCol("fga", "FGA"), statCol("fg_pct", "FG%"),
    statCol("fg3m", "3PM"), statCol("fg3a", "3PA"), statCol("fg3_pct", "3P%"),
    statCol("ftm", "FTM"), statCol("fta", "FTA"), statCol("ft_pct", "FT%"),
    statCol("ts_pct", "TS%", { rank: false, title: "True shooting %" }),
  ];

  const logs = (DATA.logs[id] || []).filter((g) =>
    current.stage === "season" ? g.stage !== "playoffs" : g.stage === current.stage);
  const logCols = [
    { key: "date", label: "Date", left: true },
    { key: "stage", label: "Round", left: true, render: (g) => esc(gameById(g.game_id)?.round || stageLabel(g.stage)) },
    { key: "opp", label: "Opp", left: true, render: (g) => teamLink(g.opp) },
    { key: "result", label: "Result", left: true, render: (g) =>
      boxScoreLink(g.game_id, g.result, g.result[0] === "W", `Game vs. ${g.opp}`) },
    { key: "min", label: "MIN", render: (g) => num(g.min) },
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
    ${table("splits", splitCols, splits, { sortable: false })}
    <p class="note">#n under each number is his league rank for that round. No rank means he didn't meet the qualifying minimum.</p>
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

function teamCoachLines(code) {
  const coach = DATA.meta.key === "89" ? TEAM_COACHES[code] : null;
  if (!coach) return "";
  const role = coach.interim ? "Interim head coach" : "Head coach";
  const line = (label, { name, record }) => `
    <p class="team-coach small muted">
      ${icon("clipboard")}
      <span>${label}: <strong>${esc(name)}</strong>${record ? ` <span class="coach-record">(${esc(record)})</span>` : ""}</span>
    </p>`;
  return (coach.previous ? line("Head coach (first two games)", coach.previous) : "") + line(role, coach);
}

function pageTeams() {
  const rows = DATA.stages[current.stage].teams;
  const coaches = Object.keys(DATA.teams).map((code) => `
    <li class="card team-coach-card">
      ${teamLink(code, { full: true })}
      ${teamCoachLines(code)}
    </li>`).join("");
  return `
    <h1>${stageLabel(current.stage)} Team Stats</h1>
    ${limitedNotice("Team scoring comes from the final scores; other team stats need box scores.")}
    ${DATA.meta.key === "89" ? `<section aria-labelledby="team-coaches-heading">
      <h2 id="team-coaches-heading">Season 89 Coaches</h2>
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
    (current.stage === "season" ? g.stage !== "playoffs" : g.stage === current.stage));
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
    ${isLimited() ? teamOfficialPlayers(code) : `<h2>Roster · ${stageLabel(current.stage)}</h2>
    ${table("roster", playerCols({ showTeam: false }), roster, { defaultKey: "pts", scrollLabel: "Roster stats" })}
    ${dnpRoster("roster-dnp", dnp, false)}`}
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
    const key = p.full_name;
    if (!notes.has(key)) notes.set(key, { p, items: [] });
    notes.get(key).items.push(text);
  };
  add(A.mvp, "MVP"); add(A.roy, "Rookie of the Year"); add(A.finals_mvp, "Finals MVP");
  (A.mythical || []).forEach((p) => add(p, "Mythical Five"));
  (O.sp_leaders || []).forEach((p, i) => add(p, `No. ${i + 1} in SPs (${p.value})`));
  (O.stat_leaders || []).forEach((p) => add(p, `${p.cat} leader (${p.value})`));
  (DATA.player_of_the_week || []).forEach((w) => w.full_name && add(w, `Player of the Week (${w.week})`));
  (O.fsa || []).forEach((p) => add(p, "Foreign student-athlete"));
  const rows = [...notes.values()].map(({ p, items }) =>
    `<li><strong>${esc(p.full_name)}</strong>${fsaBadge(p)}<span class="muted small">${esc(items.join(" · "))}</span></li>`).join("");
  return `<h2>Notable players · ${seasonName()}</h2>
    ${rows ? `<ul class="notable-list">${rows}</ul>` : '<p class="muted">No players from this team appear in the official award or leader lists.</p>'}
    <p class="small muted">Full rosters and player stats aren't available for this season.</p>`;
}

// ---------- records ----------

function pageRecordsLimited() {
  const stage = current.stage;
  const games = DATA.games.filter((g) => stage === "season" ? g.stage !== "playoffs" : g.stage === stage);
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
  return `
    <h1>${stageLabel(stage)} Records</h1>
    ${limitedNotice("Records here come from the final scores; player records need box scores.")}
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
        return `${player ? playerLink(player) : esc(r.player)}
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
    const player = playersById.get(`${r.team}|${r.player}`);
    return `<tr><td>${i + 1}</td><td class="left">${player ? playerLink(player) : esc(r.player)}</td>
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

// ---------- router ----------

// ---------- back button ----------
// In-app trail of visited pages: one entry per path, so switching stages
// on a page doesn't make "Back" just undo the stage change.
const trail = [];

function trackTrail() {
  const path = current.parts.join("/");
  const last = trail[trail.length - 1];
  const prev = trail[trail.length - 2];
  if (last && last.path === path) return;
  if (prev && prev.path === path) { trail.pop(); return; } // went back
  trail.push({ path, parts: current.parts.slice() });
}

function routeLabel(parts) {
  const [page, arg] = parts;
  switch (page) {
    case undefined: case "": return "Standings";
    case "head-to-head": return "Head-to-Head";
    case "predictor": return DATA.playoffs || DATA.meta.key !== PREDICTOR_SEASON ? playoffLabel() : "Predictor";
    case "leaders": return "Leaders";
    case "rankings": return `${DATA.meta.player_cats[arg] || "Category"} ranking`;
    case "players": return "Players";
    case "records": return "Records";
    case "awards": case "mvp": return "Awards";
    case "teams": return "Teams";
    case "team": return teamName(arg);
    case "player": {
      const id = decodeURIComponent(arg || "");
      return DATA.player_profiles?.[id]?.full_name || id.split("|")[1] || "player";
    }
    case "game": {
      const g = DATA.games.find((x) => String(x.game_id) === arg);
      return g ? `${g.team_a} vs. ${g.team_b}` : "game";
    }
    default: return "previous page";
  }
}

// Detail pages get a back button; without in-app history it goes to the parent page.
const BACK_FALLBACK = { game: [""], rankings: ["leaders"], player: ["players"], team: ["teams"] };

function backButton(page) {
  const fallback = BACK_FALLBACK[page];
  if (!fallback) return "";
  const target = trail.length > 1 ? trail[trail.length - 2].parts : fallback;
  return `<a class="back-btn" href="${href(target.join("/"))}">${icon("back")}<span>Back to <strong>${esc(routeLabel(target))}</strong></span></a>`;
}

// ---------- seasons ----------

function loadSeason(season) {
  if (seasonCache[season]) return Promise.resolve(seasonCache[season]);
  const info = SEASONS.find((x) => x.season === season);
  return fetch(`data/${info.file}?v=${Date.now()}`, { cache: "no-store" })
    .then((r) => { if (!r.ok) throw new Error(`${info.file}: HTTP ${r.status}`); return r.json(); })
    .then((d) => (seasonCache[season] = d));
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
function route() {
  current = parseHash();
  if (DATA && DATA.meta.key === current.season) { render(); return Promise.resolve(); }
  app.innerHTML = loadingMarkup;
  return loadSeason(current.season).then((d) => { showSeason(d); render(); }).catch(showLoadError);
}

// Switching seasons keeps the page when it exists in every season.
function switchSeason(season) {
  const [page] = current.parts;
  const keep = { player: "players", game: "", predictor: "predictor" };
  const path = page in keep ? keep[page] : current.parts.join("/");
  location.hash = href(path, current.stage, season);
}

function render() {
  current = parseHash();
  trackTrail();
  const [page, arg, secondArg] = current.parts;
  const showStages = page !== "predictor" && page !== "game";
  document.getElementById("stage-bar").hidden = !showStages;
  if (showStages) renderStageBar();
  const back = backButton(page);
  document.getElementById("page-nav").innerHTML = back;
  document.getElementById("toolbar").classList.toggle("toolbar-empty", !showStages && !back);

  const navKey = { leaders: "leaders", rankings: "leaders", players: "players", player: "players",
    records: "records", awards: "awards", mvp: "awards", teams: "teams", team: "teams", predictor: "predictor", "head-to-head": "head-to-head" }[page] || "standings";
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
  switch (page) {
    case "leaders": html = pageLeaders(); break;
    case "rankings": html = pageRanking(arg); break;
    case "records": html = pageRecords(); break;
    case "awards": case "mvp": html = pageAwards(); break;
    case "players": html = pagePlayers(); break;
    case "player": html = pagePlayer(decodeURIComponent(arg || "")); break;
    case "teams": html = pageTeams(); break;
    case "team": html = pageTeam(arg); break;
    case "game": html = pageGame(arg); break;
    case "head-to-head": html = pageHeadToHead(); break;
    case "predictor": html = DATA.playoffs?.format === "rounds" ? pagePlayoffRounds()
      : DATA.playoffs ? pagePlayoffs()
      : DATA.meta.key === PREDICTOR_SEASON ? pagePredictor(arg, secondArg)
      : `<h1>${esc(playoffLabel())}</h1><p class="muted">The bracket appears once this season's playoffs are complete.</p>`; break;
    default: html = pageStandings();
  }
  app.innerHTML = html;
  if (page === "player") bindPlayerHistory(decodeURIComponent(arg || ""));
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
