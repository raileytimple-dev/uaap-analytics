let DATA = null;          // the season being shown (data/s<season>.json)
let SEASONS = [];         // data/seasons.json, newest first
const seasonCache = {};
let uaapRosterReviewRequest;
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
const num = (v, d = DATA?.meta.league === "NCAA" ? 2 : 1) => (v === null || v === undefined ? "—" : Number(v).toFixed(d));
const signed = (v) => (v === null || v === undefined ? "—" : (v > 0 ? "+" : "") + num(v));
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
function abbreviatePlayerName(name) {
  const words = String(name || "").trim().split(/\s+/);
  if (words.length < 2) return words[0] || "";
  if (/^(?:\p{L}\.\s*)+/u.test(name)) return name;
  const suffix = /^(?:Jr\.?|Sr\.?|II|III|IV)$/i.test(words.at(-1)) ? words.pop() : "";
  let surname = words.pop();
  while (words.length > 1 && /^(?:de|del|dela|delos|la|las|los|san|santa|van|von)$/i.test(words.at(-1))) {
    surname = words.pop() + " " + surname;
  }
  const initials = /^[A-Z]{2,3}$/.test(words[0])
    ? [...words[0]].map((letter) => letter + ".").join(" ") : words[0][0] + ".";
  return `${initials} ${surname}${suffix ? " " + suffix : ""}`;
}
function playerFullName(p, data = DATA) {
  const id = data?.player_aliases?.[p.id] || p.id;
  return data?.player_profiles?.[id]?.full_name || p.full_name
    || data?.rookie_candidates?.[id]?.name || data?.freshman_candidates?.[id]?.name
    || p.player || p.name || id?.split("|")[1] || "";
}
function playerDisplayName(id, name, data = DATA) {
  const canonicalId = data?.player_aliases?.[id] || id;
  const canonicalShort = canonicalId?.split("|")[1];
  const display = data?.player_display_names?.[canonicalId] ?? canonicalShort ?? name;
  const short = /^(?:\p{L}\.\s*)+/u.test(display) ? display
    : /^(?:\p{L}\.\s*)+/u.test(canonicalShort || "") ? canonicalShort : null;
  if (!short) return abbreviatePlayerName(display || name);
  const full = data?.player_profiles?.[canonicalId]?.full_name;
  return full ? full[0] + short.slice(1) : short;
}
const playerLabel = (p) => p.id ? playerDisplayName(p.id, p.player || p.full_name || p.name)
  : abbreviatePlayerName(p.full_name || p.player || p.name);
const playerLink = (p) => `<a href="${href("player/" + encodeURIComponent(p.id))}" title="${esc(playerFullName(p))}">${esc(playerLabel(p))}</a>`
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
      ${game.box_score_note.source ? `<a href="${esc(game.box_score_note.source)}">Game recap</a>` : ""}</p>` : ""}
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
  if (isNcaa()) {
    const entry = DATA.rookie_candidates?.[p.id];
    return Boolean(entry && (entry.confirmed || !entry.evidence));
  }
  const profile = DATA.player_profiles?.[p.id];
  if (DATA.rookie_eligibility?.mode === "verified_high_school") {
    return DATA.rookie_candidates?.[p.id]?.confirmed === true
      && !DATA.rookie_eligibility.exclude?.includes(p.id);
  }
  return profile?.year === "1st year" && !profile.one_and_done_source && !isTwoAndThrough(profile)
    && !DATA.rookie_eligibility?.exclude?.includes(p.id);
};
function rosterEligibilityBadges(p) {
  if (!isNcaa()) return "";
  const id = DATA.player_aliases?.[p.id] || p.id;
  const entry = DATA.freshman_candidates?.[id];
  const freshman = Boolean(entry && (entry.confirmed || !entry.evidence));
  return (isRookie({ id }) || freshman
    ? ' <span class="badge badge-rookie" title="Rookie" aria-label="Rookie">R</span>' : "")
    + (freshman
      ? ' <span class="badge badge-freshman" title="Freshman" aria-label="Freshman">F</span>' : "");
}
function rosterEligibilityLegend() {
  return isNcaa() ? '<p class="muted small">R = Rookie · F = Freshman. Freshmen are also rookies.</p>' : "";
}
const fullName = (p) => playerFullName(p);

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
const plainName = (p) => `<span title="${esc(fullName(p))}">${esc(playerLabel(p))}</span>${fsaBadge(p)}`;
const officialPlayerName = (p, stage = current.stage) => p.id
  ? `<a href="${href("player/" + encodeURIComponent(p.id), stage)}" title="${esc(fullName(p))}">${esc(playerLabel(p))}</a>${fsaBadge(p)}`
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
    candidateKey: "rookie_candidates", officialKey: "roy",
    who: "First NCAA seniors season, including college transfers from other leagues or abroad. Eligible freshmen can also win Rookie of the Year. Unverified newcomers are flagged." },
  freshman: { label: "Freshman", title: "Freshman of the Year", race: "Freshman of the Year race",
    pick: (p) => Object.hasOwn(DATA.freshman_candidates || {}, p.id), size: 1,
    candidateKey: "freshman_candidates", officialKey: "foy",
    who: "First college season after high school: NCAA juniors, UAAP, provincial or overseas schools. Season 101 juniors entering Season 102 seniors qualify. All eligible freshmen also enter Rookie of the Year." },
  mythical: { label: "Mythical Five", title: "Mythical Five", race: "Mythical Five race", pick: () => true, size: 5,
    who: "All players · top 5" },
};
const isNcaa102 = () => isNcaa() && DATA.meta.season === 102;
const NCAA_EXTRA_RACES = {
  dpoy: { label: "DPOY", title: "Defensive Player of the Year", race: "Defensive Player of the Year race",
    metric: "defense", unit: "Estimated DSP", decimals: 2, size: 5,
    who: "Estimated Defensive Statistical Points per regular-season game: total rebounds + steals + blocks." },
  mip: { label: "Most Improved", title: "Most Improved Player", race: "Most Improved Player race",
    metric: "gain", unit: "PAV gain", decimals: 2, size: 1,
    who: "Change in calculated PAV per game from the previous season. Players must qualify in both seasons and match by team, box-score name and jersey number." },
};
let ncaaAwardBaseline;

function previousNcaaSeason(data) {
  return SEASONS.find((s) => s.league === "NCAA" && s.division === data.meta.division
    && s.number === data.meta.season - 1);
}

function awardSet() {
  if (!isNcaa() && isJuniors()) return {
    mvp: AWARDS.mvp,
    mythical: AWARDS.mythical,
    fsa: { ...AWARDS.fsa, since: 87, who: "Highest-ranked foreign student-athlete · introduced in juniors in Season 87" },
  };
  if (!isNcaa() && DATA.meta.season <= 86) return {
    ...AWARDS,
    mvp: { ...AWARDS.mvp, pick: () => true, who: "All players" },
    ...(DATA.rookie_eligibility ? { rookie: { ...AWARDS.rookie, who: "True freshmen from both eligible cohorts" } } : {}),
  };
  if (!isNcaa()) return { ...AWARDS,
    ...(DATA.rookie_eligibility?.mode === "verified_high_school" ? {
      rookie: { ...AWARDS.rookie, candidateKey: "rookie_candidates", who: "Verified high-school entrants without prior college or senior-league play" },
    } : {}),
  };
  const awards = { ...NCAA_AWARDS, ...NCAA_EXTRA_RACES };
  if (!Object.keys(DATA.rookie_candidates || {}).length) delete awards.rookie;
  if (!Object.keys(DATA.freshman_candidates || {}).length) delete awards.freshman;
  if (isNcaa102()) {
    const round = DATA.playoffs?.rounds?.find((r) => r.name === "Semifinals");
    const semifinalists = new Set((round?.series || []).flatMap((series) => series.teams || []).filter(Boolean));
    awards.mvp = { ...awards.mvp,
      who: "Semifinalists eligible to win",
      canWin: (p) => semifinalists.has(p.team),
      waiting: semifinalists.size < 4,
    };
  }
  return awards;
}

let awardView = "mvp";

function usesPublishedAwardSp() {
  return RT().published_regular_season;
}

function spRanking(pick, stage = current.stage) {
  const ranked = DATA.stages[stage].players
    .filter((p) => p.qualified && p.sp !== null && pick(p))
    .map((p) => ({ ...p }))
    .sort((a, b) => b.sp - a.sp);
  ranked.forEach((p, i) => { p.awardRank = i && p.sp === ranked[i - 1].sp ? ranked[i - 1].awardRank : i + 1; });
  return ranked;
}


function playerSpColumn() {
  const rating = RT();
  const title = isNcaa() ? "Player Average Value per game; published official values where available, calculated otherwise"
    : rating.published_regular_season ? "Published or calculated Statistical Points per game"
    : `${rating.estimated ? "Estimated " : ""}${rating.name} per game`;
  return { key: "sp", label: rating.label, title, render: (p) =>
    rtNum(p.sp) + rankTag(p.ranks?.sp) };
}

function awardDisqualification(id) {
  return DATA.award_disqualifications?.[id];
}

// Award winners in SP order.
function awardWinners(award, ranked) {
  if (award.waiting) return [];
  const eligible = ranked.filter((p) => !awardDisqualification(p.id));
  if (award.candidateKey) {
    const winner = DATA.awards?.[award.officialKey]?.id;
    if (winner) return ranked.filter((p) => p.id === winner);
    return eligible.filter((p) => {
      const entry = DATA[award.candidateKey][p.id];
      return entry?.confirmed || !entry?.evidence;
    }).slice(0, award.size);
  }
  if (award.fsaSlot) {
    const locals = eligible.filter((p) => !p.fsa).slice(0, award.size - 1);
    const fsa = eligible.find((p) => p.fsa);
    return eligible.filter((p) => p === fsa || locals.includes(p));
  }
  // Best FSA is only given when an FSA leads the whole SP race.
  if (award.mustLeadOverall) {
    const leader = spRanking(() => true, "season")[0];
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
  return `<a class="award-player" data-team="${esc(p.team)}" href="${href("player/" + encodeURIComponent(p.id), "season")}">
    ${teamLogo(p.team)}
    <span class="award-player-text"><strong title="${esc(fullName(p))}">${esc(playerLabel(p))}</strong><span>${esc(teamName(p.team))}${p.fsa ? " · FSA" : ""}</span></span>
    <span class="award-sp"><strong>${rtNum(p.sp)}</strong> ${rtPlural()}</span>
  </a>`;
}

function awardCard(key) {
  const award = awardSet()[key];
  if (award.metric) {
    const lead = awardRanking(award)[0];
    return `<section class="card award-card"${lead ? ` data-team="${esc(lead.team)}"` : ""}>
      <header class="award-head">${icon("award")}<div><h3>${awardTitleLink(key, award.title)}</h3><span>Estimated race leader</span></div></header>
      ${lead ? `${teamLogo(lead.team, "award-watermark")}<div class="award-winner">
        <strong><a href="${href("player/" + encodeURIComponent(lead.id), "season")}" title="${esc(fullName(lead))}">${esc(playerLabel(lead))}</a></strong><span class="award-team">${esc(teamName(lead.team))}</span>
        <span class="award-sp-big"><strong>${awardMetricValue(award, lead[award.metric])}</strong> ${award.unit}</span>
      </div>` : `<p class="muted small award-empty">${awardRaceEmpty(award)}</p>`}
      <button type="button" class="award-race-link" data-award="${key}">See the full race${icon("down")}</button>
    </section>`;
  }
  const pool = awardRanking(award);
  const winners = awardWinners(award, pool);
  const lead = winners[0];
  const notAwarded = () => {
    const top = pool[0];
    const overall = spRanking(() => true);
    const place = overall.findIndex((p) => p.id === top.id) + 1;
    return `<div class="award-winner"><strong class="muted">Not awarded</strong>
      <span class="award-line">No FSA tops the overall SP race. Top FSA: ${esc(playerLabel(top))} (${esc(top.team)}),
        ${rtNum(top.sp)} SPs, No. ${place} overall.</span></div>`;
  };
  const notYet = award.since && DATA.meta.season < award.since;
  const body = notYet
    ? `<div class="award-winner"><strong class="muted">Not yet an award</strong>
        <span class="award-line">The UAAP first gave the Best FSA award in Season ${award.since}.
          ${pool[0] ? `Top FSA by SPs: ${esc(playerLabel(pool[0]))} (${esc(pool[0].team)}), ${rtNum(pool[0].sp)} SPs.` : ""}</span></div>`
    : award.waiting ? '<p class="muted small award-empty">Projected MVP appears once the semifinal field is set.</p>'
    : !winners.length ? (award.candidateKey && pool.length ? '<p class="muted small award-empty">Eligibility needs confirmation. See the candidate list.</p>'
    : award.mustLeadOverall && pool.length ? notAwarded()
    : '<p class="muted small award-empty">No qualified players yet.</p>')
    : award.size === 1
      ? `${teamLogo(lead.team, "award-watermark")}
        <div class="award-winner">
          ${award.canWin ? '<span class="award-line">Projected MVP</span>' : ""}
          <strong title="${esc(fullName(lead))}">${esc(playerLabel(lead))}</strong>
          <span class="award-team">${esc(teamName(lead.team))}</span>
          <span class="award-sp-big"><strong>${rtNum(lead.sp)}</strong> ${rtPlural()}</span>
          <span class="award-line">${num(lead.pts)} PTS · ${num(lead.reb)} REB · ${num(lead.ast)} AST</span>
          <a class="icon-link small" href="${href("player/" + encodeURIComponent(lead.id), "season")}">Player page${icon("chevron-right")}</a>
        </div>`
      : `<ol class="award-list">${winners.map((p) => `<li>${awardPlayerLine(p)}</li>`).join("")}</ol>`;
  return `<section class="card award-card award-${key}"${award.size === 1 && lead ? ` data-team="${esc(lead.team)}"` : ""}>
    <header class="award-head">${icon(key === "mythical" ? "star" : "award")}
      <div><h3>${awardTitleLink(key, award.title)}</h3><span>${esc(award.who)}</span></div></header>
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
    status = wins[a] === wins[b] ? `Series tied ${wins[a]}–${wins[b]}${s.rule === "bo3" && wins[a] === 1 ? " · Game 3 next" : ""}`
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
    const name = esc(playerLabel(w));
    const count = wins[keyOf(w)];
    return `<li class="pow-card" data-team="${esc(w.team)}">
      <div class="pow-week"><strong>${esc(w.week)}</strong>${w.dates ? `<span>${esc(w.dates)}</span>` : ""}</div>
      <div class="pow-player">
        ${teamLogo(w.team)}
        <div>
          ${w.id ? `<a href="${href("player/" + encodeURIComponent(w.id))}" title="${esc(fullName(w))}">${name}</a>` : name}${fsaBadge(w)}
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

const AWARD_HISTORY = {
  mvp: "Most Valuable Player", roy: "Rookie of the Year", mythical: "Mythical Five",
  foy: "Freshman of the Year", dpoy: "Defensive Player of the Year", mip: "Most Improved Player",
  champion: "Champion", finals_mvp: "Finals MVP",
};
const awardHistoryKey = (key) => ({ rookie: "roy", freshman: "foy" })[key] || key;
const awardTitleLink = (key, label) => AWARD_HISTORY[awardHistoryKey(key)]
  ? `<a class="award-title-link" href="${href("awards/" + awardHistoryKey(key), "season")}">${esc(label)}</a>` : esc(label);
let awardHistoryArchive;

function awardHistoryNav(active = "", team = "") {
  return `<nav class="cat-pills award-history-nav" aria-label="Award winners by season">
    ${Object.entries(AWARD_HISTORY).map(([key, label]) => `<a class="cat-pill${active === key ? " active" : ""}"
      href="${href("awards/" + key, "season")}${team ? "&team=" + encodeURIComponent(team) : ""}"
      ${active === key ? 'aria-current="page"' : ""}>${esc(({ mvp: "MVP", roy: "ROY", dpoy: "DPOY", mip: "MIP" })[key] || label)}</a>`).join("")}
  </nav>`;
}

function awardHistoryEntryPoints() {
  return `<section class="award-history-entry" aria-label="Award history">
    <h2>Award history</h2><p class="muted small">Select an award to see its winners across seasons.</p>
    ${awardHistoryNav()}</section>`;
}

function awardFinalSeries(data) {
  return data.playoffs?.finals || data.playoffs?.rounds?.find((round) => round.name === "Finals")?.series?.[0];
}

function awardFinalsStats(data, winner, series) {
  if (!winner) return null;
  const id = data.player_aliases?.[winner.id] || winner.id;
  const shortName = id?.split("|")[1];
  const games = series?.games || [];
  if (shortName && games.length && games.every((gameId) => data.box_scores?.[gameId]?.[winner.team]?.length)) {
    const appearances = games.flatMap((gameId) => {
      const player = data.box_scores[gameId][winner.team].find((p) => p.player === shortName);
      return player && !player.dnp ? [player] : [];
    });
    if (appearances.length) return aggregatePlayerGames(appearances).averages;
  }
  return winner.averages || null;
}

function awardHistoryRows(key, seasons, team = "") {
  return [...seasons].sort((a, b) => a.meta.season - b.meta.season).flatMap((data) => {
    const base = { data, season: data.meta.season, seasonKey: data.meta.key };
    if (["champion", "finals_mvp"].includes(key)) {
      const series = awardFinalSeries(data);
      const champion = data.playoffs?.champion || series?.winner;
      const runnerUp = data.playoffs?.runner_up || series?.teams?.find((code) => code !== champion);
      const finalists = (series?.teams || [champion, runnerUp]).filter((code) => Object.hasOwn(data.teams, code));
      const winner = data.awards?.finals_mvp;
      if (team && !(key === "finals_mvp" ? winner?.team === team : champion === team)) return [];
      return [{ ...base, series, champion, runnerUp, finalists, winner,
        finalsStats: awardFinalsStats(data, winner, series) }];
    }
    const winners = [data.awards?.[key]].flat().filter(Boolean);
    if (!winners.length) return team ? [] : [{ ...base, winner: null }];
    return winners.filter((winner) => !team || winner.team === team).map((winner) => {
      const published = data.official?.sp_leaders?.find((entry) => (winner.id && entry.id === winner.id)
        || (entry.team === winner.team && entry.full_name === winner.full_name));
      const stats = data.stages.season.players.find((p) => p.id === winner.id);
      return { ...base, winner, rating: published?.value ?? stats?.sp, published: Boolean(published || stats?.published_sp) };
    });
  });
}

function awardHistoryPlayerCard(data, winner, stage = "season") {
  if (!winner) return `<span class="muted">${data.meta.complete ? "No winner recorded" : "Not yet announced"}</span>`;
  const id = data.player_aliases?.[winner.id] || winner.id;
  const name = playerFullName({ ...winner, id }, data);
  const label = id ? playerDisplayName(id, winner.player || winner.full_name, data) : abbreviatePlayerName(name);
  const content = `${teamLogo(winner.team, "award-history-watermark")}${teamLogo(winner.team)}
    <span><strong>${esc(label)}</strong>${id ? '<small>View player card</small>' : ""}</span>`;
  return id ? `<a class="award-history-player" data-team="${esc(winner.team)}" title="${esc(name)}"
    href="${href("player/" + encodeURIComponent(id), stage, data.meta.key)}">${content}</a>`
    : `<div class="award-history-player" data-team="${esc(winner.team)}" title="${esc(name)}">${content}</div>`;
}

function awardHistoryTeam(data, code, watermark = false) {
  if (!code || !Object.hasOwn(data.teams, code)) return '<span class="muted">Pending</span>';
  return `<a class="${watermark ? "award-history-player" : "team-label"}" data-team="${esc(code)}"
    href="${href("team/" + code, "season", data.meta.key)}">${watermark ? teamLogo(code, "award-history-watermark") : ""}
    ${teamLogo(code)}<span>${esc(data.teams[code])}</span></a>`;
}

function awardHistorySeries(row) {
  if (!row.series || row.finalists.length < 2) return '<span class="muted">Finalists pending</span>';
  const [first, second] = row.champion ? [row.champion, row.runnerUp] : row.finalists;
  const wins = row.series.wins || {};
  const score = Number.isFinite(wins[first]) && Number.isFinite(wins[second]) ? `${wins[first]}–${wins[second]}` : "—";
  return `<a href="${href("predictor", "playoffs", row.seasonKey)}">${esc(first)} ${score} ${esc(second)}</a>
    ${row.champion ? "" : '<span class="history-note muted">Series in progress</span>'}`;
}

function pageAwardHistory(requestedKey) {
  const key = awardHistoryKey(requestedKey);
  if (!Object.hasOwn(AWARD_HISTORY, key)) return '<h1>Award not found</h1>';
  const { seasons, partial } = awardHistoryArchive || { seasons: [DATA], partial: true };
  const team = current.params.get("team") || "";
  const rows = awardHistoryRows(key, seasons, team);
  const finals = key === "champion" || key === "finals_mvp";
  const rating = isNcaa() ? "PAV" : "SP";
  const cols = [{ key: "season", label: "Season", left: true, sticky: true, render: (row) =>
    `<a href="${href("awards", "season", row.seasonKey)}">Season ${row.season}</a>` }];
  if (finals) {
    cols.push(...(key === "finals_mvp" ? [{ key: "winner", label: "Finals MVP", left: true,
      render: (row) => awardHistoryPlayerCard(row.data, row.winner, "playoffs") }] : []),
      { key: "champion", label: "Champion", left: true, render: (row) => awardHistoryTeam(row.data, row.champion, true) },
      ...(key === "champion" ? [{ key: "finalists", label: "Finalists", left: true, render: (row) => row.finalists.length
        ? row.finalists.map((code) => awardHistoryTeam(row.data, code)).join('<span class="history-note muted">vs</span>')
        : '<span class="muted">Pending</span>' }] : []),
      { key: "series", label: "Final series", left: true, render: awardHistorySeries },
      ...(key === "champion" ? [{ key: "winner", label: "Finals MVP", left: true,
        render: (row) => awardHistoryPlayerCard(row.data, row.winner, "playoffs") }] : []),
      ...(key === "finals_mvp" ? matchupAverageColumns(DATA).map((col) => ({ ...col, title: "Finals MVP statistics during the Finals series",
        render: (row) => col.render({ averages: row.finalsStats || {} }) })) : []));
  } else {
    cols.push({ key: "winner", label: key === "mythical" ? "Selection" : "Winner", left: true,
      render: (row) => awardHistoryPlayerCard(row.data, row.winner) },
    { key: "team", label: "Team", left: true, render: (row) => row.winner ? awardHistoryTeam(row.data, row.winner.team) : "—" },
    { key: "rating", label: rating, render: (row) => Number.isFinite(row.rating)
      ? `<strong title="${row.published ? "Published" : "Calculated"} ${rating}">${num(row.rating, row.data.meta.rating?.decimals ?? (isNcaa() ? 2 : 3))}</strong>` : "—" });
  }
  const numbers = seasons.map((data) => data.meta.season);
  return `<h1>${esc(AWARD_HISTORY[key])} · ${isNcaa() ? `NCAA ${esc(DATA.meta.division)}` : "UAAP"}</h1>
    <p class="muted">Seasons ${Math.min(...numbers)}–${Math.max(...numbers)}${key === "champion" ? " · Finalists, series results and Finals MVPs."
      : finals ? " · Final series results and Finals MVP averages during the Finals." : ` · ${rating} figures use the elimination / group stage.`}</p>
    ${awardHistoryNav(key, team)}
    <div class="filters"><label>Winning team <select id="award-history-team" aria-label="Filter award winners by team">
      <option value="">All teams</option>${Object.keys(DATA.teams).map((code) => `<option value="${esc(code)}"${team === code ? " selected" : ""}>${esc(teamName(code))}</option>`).join("")}
    </select></label></div>
    ${partial ? '<p class="muted small">Some seasons could not load. Reload to see the complete history.</p>' : ""}
    ${table("award-history", cols, rows, { sortable: false, scrollLabel: AWARD_HISTORY[key] + " winners by season",
      empty: "No recorded winners for this team in the available seasons." })}`;
}

function bindAwardHistoryFilter() {
  const select = document.getElementById("award-history-team");
  if (select) select.onchange = () => {
    location.hash = href("awards/" + awardHistoryKey(current.parts[1]), "season")
      + (select.value ? "&team=" + encodeURIComponent(select.value) : "");
  };
}

function officialAwards() {
  const A = DATA.awards || {};
  const P = DATA.playoffs;
  if (!P?.champion && !Object.keys(A).length) return "";
  const seasonRow = (id) => DATA.stages.season.players.find((p) => p.id === id);
  const card = (key, title, info, body) => `
    <section class="card award-card official-card" data-team="${esc(info.team)}">
      <header class="award-head">${icon(key === "champion" ? "trophy" : "award")}
        <div><h3>${awardTitleLink(key, title)}</h3><span class="official-tag">Official</span></div></header>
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
    const f = awardFinalSeries(DATA);
    cards.push(card("champion", "Champion", { team: P.champion }, `
      <strong>${esc(teamName(P.champion))}</strong>
      <span class="award-team">def. ${esc(teamName(P.runner_up))} ${f?.wins?.[P.champion] ?? "—"}–${f?.wins?.[P.runner_up] ?? "—"}</span>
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
        <div><h3>${awardTitleLink(title === "Mythical Five" ? "mythical" : "", title)}</h3><span class="official-tag">Official</span></div></header>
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
    ${awardHistoryEntryPoints()}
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

function ncaaMipRows(players, previousPlayers) {
  const key = (p) => `${p.id}|${p.jersey}`;
  const previous = new Map(previousPlayers.filter((p) =>
    p.qualified && Number.isFinite(p.sp) && /^\d+$/.test(p.jersey)).map((p) => [key(p), p]));
  return players.filter((p) => p.qualified && Number.isFinite(p.sp) && previous.has(key(p)))
    .map((p) => {
      const prior = previous.get(key(p));
      const priorPav = prior.calculated_sp ?? prior.estimated_sp ?? prior.sp;
      const estimate = p.calculated_sp ?? p.estimated_sp ?? p.sp;
      return { ...p, sp: estimate, priorGp: prior.gp, priorPav, gain: Math.round((estimate - priorPav) * 100) / 100 };
    }).filter((p) => p.gain > 0)
    .sort((a, b) => b.gain - a.gain || b.sp - a.sp);
}

const defensiveScore = (p) => p.reb + p.stl + p.blk;

function ncaaDefenseRows(players) {
  return players.filter((p) => p.qualified).map((p) => {
    const trend = ncaaDefenseTrend(p);
    return { ...p, trend, defense: trend.at(-1)?.average };
  }).filter((p) => Number.isFinite(p.defense))
    .sort((a, b) => b.defense - a.defense || b.blk - a.blk || b.stl - a.stl);
}

function ncaaDefenseTrend(p) {
  let total = 0;
  let appearances = 0;
  return DATA.games.filter((g) => gameInStage(g, "season") && (g.team_a === p.team || g.team_b === p.team))
    .map((g) => {
      const box = DATA.box_scores?.[g.game_id]?.[p.team]?.find((row) => row.player === p.player && !row.dnp);
      const score = box ? defensiveScore(box) : null;
      if (box) {
        total += score;
        appearances++;
      }
      return appearances ? { average: total / appearances, game_sp: score } : null;
    });
}

function awardRanking(award) {
  if (!award.metric) return spRanking(award.pick, "season");
  const players = DATA.stages.season.players;
  const rows = award.metric === "defense" ? ncaaDefenseRows(players)
    : ncaaMipRows(players, ncaaAwardBaseline?.stages.season.players || []);
  return rows.map((p, i) => ({ ...p, awardRank: i + 1 }));
}

function awardMetricValue(award, value) {
  if (!award.metric) return rtNum(value);
  return (award.metric === "gain" && value > 0 ? "+" : "") + num(value, award.decimals);
}

function awardRaceEmpty(award) {
  if (award.metric === "gain") {
    if (ncaaAwardBaseline) return "No qualifying year-over-year gains found.";
    const season = DATA.meta.season - 1;
    return previousNcaaSeason(DATA) ? `Season ${season} data could not load. Reload the page to try again.`
      : `Season ${season} box scores are unavailable for this division, so PAV gains can’t be calculated.`;
  }
  return "No qualified players yet.";
}

const AWARD_TREND_DASHES = [
  [], [7, 4], [2, 4], [9, 3, 2, 3], [5, 3, 2, 3, 2, 3],
  [10, 5], [4, 5], [8, 3, 5, 3], [12, 3, 2, 3], [4, 3, 4, 6],
];

function awardTrendPlayers(award, ranked) {
  return ranked.map((p) => {
    const pavTrend = DATA.sp_trends?.[p.id];
    const points = award.metric === "defense" ? p.trend : award.metric === "gain"
      ? pavTrend?.map((point) => point && { ...point,
        average: Math.round(((point.calculated_average ?? point.estimated_average ?? point.average) - p.priorPav) * 100) / 100,
      }) : pavTrend;
    return { ...p, points };
  }).filter((p) => p.points?.length).slice(0, 10);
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
  if (!award.metric && !award.candidateKey && !["mvp", "rookie", "freshman", "fsa"].includes(awardView)) return "";
  const players = awardTrendPlayers(award, ranked);
  if (!players.length) return "";
  const dashes = awardTrendDashes(players);
  const latest = Math.max(...players.map((p) => p.points.length));
  const group = players.length === 10 ? "the current top 10" : "the qualified contenders";
  return `<section class="card mvp-trend" id="mvp-trend" aria-labelledby="mvp-trend-title">
    <div class="mvp-trend-header">
      <div>
        <h3 id="mvp-trend-title">${esc(award.race)} over time</h3>
        <p class="muted">${award.metric === "gain" ? `Running PAV per game minus each player’s Season ${DATA.meta.season - 1} average for ${group}.`
          : `Running ${esc(award.unit || RT().label)} averages for ${group} after each team game.`}
          ${!award.metric && usesPublishedAwardSp() ? "The final point uses the published season average where available." : ""}</p>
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
        <span><strong title="${esc(fullName(p))}">${esc(playerLabel(p))}</strong><small>${esc(p.team)}</small></span>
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

  const award = awardSet()[awardView];
  const players = awardTrendPlayers(award, awardRanking(award));
  const ratingLabel = award.unit || RT().label;
  const series = players.map((p) => p.points);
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
      label.textContent = point ? awardMetricValue(award, point.average) : "—";
      const detail = point?.published_sp ? "Published final average" : point
        ? (point.game_sp === null ? "Sat out" : `${point.game_sp} ${award.metric === "gain" ? "PAV" : ratingLabel} that game`) : "No average yet";
      button.title = detail;
      button.setAttribute("aria-label", `${fullName(players[i])}, ${point ? `${label.textContent} ${ratingLabel} per game, ` : ""}${detail}`);
    });
    const leader = [...visible].filter((i) => points[i])
      .sort((a, b) => points[b].average - points[a].average)[0];
    summary.textContent = leader === undefined ? "" :
      `After team game ${game}, ${fullName(players[leader])} leads the players shown at ${awardMetricValue(award, points[leader].average)} ${ratingLabel} per game.`;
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
  const ranked = awardRanking(award);
  const rt = RT();
  const publishedAwardSp = usesPublishedAwardSp();
  const official = officialAwards();
  const officialAwardsPublished = Boolean(DATA.awards?.mvp || DATA.awards?.mythical?.length);
  const rookieEligibility = DATA.rookie_eligibility;
  const stageComplete = DATA.stages.season.standings.every((team) => team.gp >= DATA.meta.elim_games);
  const defenseTeamLabel = DATA.awards?.all_defensive?.length ? "Estimated DSP top five" : "Projected All-Defensive";
  const metricLeaderLabel = awardView === "dpoy"
    ? (DATA.awards?.dpoy ? "Estimated DSP leader" : "Projected DPOY")
    : (DATA.awards?.mip ? "Calculated PAV gain leader" : "Projected MIP");
  const candidateStatus = (p) => {
    const entry = DATA[award.candidateKey]?.[p.id];
    const freshman = DATA.freshman_candidates?.[p.id];
    const confirmed = entry?.confirmed || (entry && !entry.evidence);
    const label = !confirmed ? "Unverified newcomer"
      : !isNcaa() ? (entry.basis === "uaap_juniors" ? "Rookie · UAAP juniors"
        : entry.basis === "overseas_high_school" ? "Rookie · overseas high school" : "Verified rookie")
      : freshman ? (entry?.basis === "ncaa_juniors" ? "Freshman + rookie · NCAA juniors"
        : entry?.basis === "overseas_high_school" ? "Freshman + rookie · overseas high school" : "Freshman + rookie")
      : entry?.basis === "overseas_college_transfer" ? "Rookie only · overseas college transfer"
      : entry?.basis === "college_transfer" ? "Rookie only · college transfer" : "Documented NCAA rookie";
    const detail = [entry?.previous_school, entry?.reason].filter(Boolean).join(". ");
    return entry?.source ? `<a href="${esc(entry.source)}" title="${esc(detail)}">${esc(label)}</a>`
      : `<span title="${esc(detail || "First NCAA seniors season still needs confirmation.")}">${esc(label)}</span>`;
  };

  const toggle = `<div class="seg" role="group" aria-label="Award race">
    ${Object.entries(AW).map(([k, a]) =>
      `<button type="button" data-award="${k}" aria-pressed="${awardView === k}" class="${awardView === k ? "active" : ""}">${a.label}</button>`).join("")}
  </div>`;

  const cols = [
    { key: "rank", label: "#", render: (p) => `<strong>${p.awardRank}</strong>` },
    { key: "player", label: "Player", left: true, sticky: true, sortValue: playerLabel,
      render: (p) => `<a href="${href("player/" + encodeURIComponent(p.id), "season")}" title="${esc(fullName(p))}">${esc(playerLabel(p))}</a>`
        + (isRookie(p) && awardView !== "rookie" ? ' <span class="badge badge-rookie" title="Rookie">R</span>' : "")
        + awardDisqualificationBadge(p)
        + (award.metric && p.awardRank === 1 ? ` <span class="status-tag">${metricLeaderLabel}</span>` : "")
        + (awardView === "dpoy" && inLine(p) && p.awardRank > 1 ? ` <span class="status-tag">${defenseTeamLabel}</span>` : "")
        + (officialWinnerIds.has(p.id) ? ` <span class="status-tag">${awardView === "mythical" ? "Official selection" : "Official winner"}</span>` : "")
        + (inLine(p) && award.canWin && !officialWinnerIds.size ? ' <span class="status-tag">Projected MVP</span>' : "")
        + (award.canWin && !award.waiting && !award.canWin(p) ? ' <span class="status-tag status-blocked" title="Team did not reach the NCAA semifinals">MVP ineligible</span>' : "")
        + (blocked(p) ? ' <span class="status-tag status-blocked" title="Only one FSA can make the Mythical Team">FSA limit</span>' : "") },
    { key: "team", label: "Team", left: true, render: (p) => teamLink(p.team) },
    ...(award.candidateKey ? [{ key: "eligibility", label: "Eligibility evidence", left: true, render: candidateStatus }] : []),
    { key: "gp", label: "GP" },
    { key: "wins", label: "W", title: "Team wins in games he played", render: (p) => p.totals.wins },
    { key: "sp", label: rt.label, title: `${rt.name} per game`, render: (p) =>
      `<strong class="sp-value">${rtNum(p.sp)}</strong>` },
    { key: "stats", label: rt.stats_label || "Stats ×2", title: rt.stats_title || `2 × (${spStats}), per game`,
      render: (p) => num(p.sp_parts.stats) },
    { key: "tov", label: isNcaa() ? "−2TO" : "−TO", title: isNcaa() ? "Two points deducted per turnover, per game" : "Turnovers per game", render: (p) => `<span class="sp-minus">−${num(p.sp_parts.tov)}</span>` },
    ...(!isNcaa() || R.sp_penalty_points ? [{ key: "pen", label: isNcaa() ? "−T/F" : "−T/U/DQ", title: R.sp_penalty_points
      ? `${R.sp_penalty_points} points per recorded ${isNcaa() ? "player technical or flagrant" : "technical, unsportsmanlike, or disqualifying"} foul, per game`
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

  const metricColumn = { key: award.metric, label: award.unit, render: (p) =>
    `<strong class="sp-value">${awardMetricValue(award, p[award.metric])}</strong>` };
  const raceCols = award.metric === "defense" ? [...cols.slice(0, 4), metricColumn,
    { key: "reb", label: "REB", render: (p) => num(p.reb) }, ...cols.slice(-2)]
    : award.metric === "gain" ? [...cols.slice(0, 4),
      { key: "priorGp", label: `S${DATA.meta.season - 1} GP` },
      { key: "priorPav", label: `S${DATA.meta.season - 1} PAV`, render: (p) => num(p.priorPav, 2) },
      { key: "sp", label: `S${DATA.meta.season} PAV`, render: (p) => num(p.sp, 2) },
      metricColumn] : cols;

  const officialWinners = awardView === "mythical" ? DATA.awards?.mythical
    : awardView === "rookie" ? [DATA.awards?.roy]
    : awardView === "freshman" ? [DATA.awards?.foy]
    : [DATA.awards?.[awardView]];
  const officialWinnerIds = new Set((officialWinners || []).filter(Boolean).map((p) => p.id));
  const winners = officialWinnerIds.size
    ? ranked.filter((p) => officialWinnerIds.has(p.id))
    : awardWinners(award, ranked);
  const winnerIds = new Set(winners.map((p) => p.id));
  const inLine = (p) => winnerIds.has(p.id);
  const cutoff = winners.length ? winners[winners.length - 1].sp : Infinity;
  // an FSA who scored enough to make the team but is shut out by the one-FSA cap
  const blocked = (p) => award.fsaSlot && p.fsa && !awardDisqualification(p.id) && !inLine(p) && p.sp >= cutoff;
  const disqualifications = ranked.flatMap((p) => {
    const entry = awardDisqualification(p.id);
    return entry ? [`<p class="small muted">${esc(entry.reason)} <a href="${esc(entry.source)}">${esc(entry.source_label || "Commissioner’s explanation")}</a></p>`] : [];
  });
  const pendingRookies = awardView === "rookie" && DATA.rookie_eligibility?.mode === "verified_high_school"
    ? Object.entries(DATA.rookie_candidates || {}).filter(([, entry]) => !entry.confirmed) : [];
  const pendingRookieList = pendingRookies.length ? `<details class="card"><summary>Newcomers awaiting eligibility evidence · ${pendingRookies.length}</summary>
    <p class="muted small">These players are excluded from the rookie race until their high-school pathway and prior league experience are verified.</p>
    <ul>${pendingRookies.map(([id]) => `<li>${playerLink({ id })} · ${esc(id.split("|")[0])}</li>`).join("")}</ul></details>` : "";
  const freshmanEntries = awardView === "freshman" && isNcaa()
    ? Object.entries(DATA.freshman_candidates || {}) : [];
  const freshmanAppearances = new Map([
    ...(DATA.stages.playoffs?.players || []), ...DATA.stages.season.players,
  ].map((p) => [p.id, p]));
  const unrankedFreshmen = freshmanEntries.filter(([id]) => !ranked.some((p) => p.id === id));
  const freshmanCountNote = freshmanEntries.length ? `
    <p class="muted small">${freshmanEntries.length} identified freshmen across all 10 schools; ${ranked.length} meet the group-stage games-played minimum and appear in this award ladder. ${unrankedFreshmen.length} are listed separately below.</p>` : "";
  const unrankedFreshmanList = unrankedFreshmen.length ? `
    <details class="card"><summary>Other identified freshmen · ${unrankedFreshmen.length} below the award games-played minimum</summary>
      <p class="muted small">These players are still freshmen. They are outside the award ladder because they did not play enough group-stage games.</p>
      <ul>${unrankedFreshmen.map(([id, entry]) => {
        const p = freshmanAppearances.get(id);
        const regular = DATA.stages.season.players.find((row) => row.id === id);
        const gp = regular?.gp || 0;
        return `<li>${officialPlayerName(p || { id, full_name: entry.name }, "season")} · ${esc(id.split("|")[0])} · ${gp} group-stage games${entry.source ? ` · <a href="${esc(entry.source)}">Eligibility source</a>` : ""}</li>`;
      }).join("")}</ul>
    </details>` : "";
  return `
    <h1>${seasonName()} Awards</h1>
    ${awardHistoryEntryPoints()}
    ${isNcaa() ? official : ""}
    ${!isNcaa() ? playersOfTheWeek() : ""}
    ${isNcaa() && officialAwardsPublished ? "" : `<h2>${esc(rt.name)} race${rt.estimated && !publishedAwardSp ? " (estimated)" : ""}</h2>
    <p class="muted">${isNcaa()
      ? `The NCAA picks its MVP and Mythical Five by ${esc(rt.name)} (${rt.label}) per game. PAVs use box-score totals, wins and recorded technical/flagrant fouls (see “How PAVs are counted”).`
      : esc(rt.check || "Every award is decided by UAAP Statistical Points (SPs) per game.")} ${DATA.meta.complete || stageComplete
      ? `Final ${esc(stageLabel("season").toLowerCase())} numbers (${DATA.meta.elim_games || 14} games).`
      : `Projected from the ${esc(stageLabel("season").toLowerCase())} so far.`}</p>
    <div class="award-grid">
      ${Object.keys(AW).map(awardCard).join("")}
    </div>`}

    <h2 id="award-race">${esc(award.race)}</h2>
    ${freshmanCountNote}
    <div class="filters">${toggle}
      <span class="muted small">${award.metric || award.candidateKey ? esc(award.who) : award.canWin ? "All qualified players are ranked by PAV. Only semifinalists can win MVP." : esc(award.who) + (publishedAwardSp ? " · Official scores use the published totals. Game-by-game breakdowns use documented fouls." : award.mustLeadOverall || award.fsaSlot ? "" : ` · ${award.size === 1 ? "the leader wins" : `top ${award.size} make the team`}`)}</span></div>
    ${awardTrendChart(award, ranked)}
    ${table("award-race", raceCols, ranked, { sortable: false, scrollLabel: award.race, empty: awardRaceEmpty(award),
      rowClass: (p) => (inLine(p) ? "row-award" : blocked(p) || awardDisqualification(p.id) ? "row-blocked" : "") })}
    ${disqualifications.join("")}
    ${unrankedFreshmanList}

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
    ${isNcaa() ? '<p class="note">PAV is calculated from totals before division. Adding the displayed two-decimal breakdowns can differ slightly because each column is rounded separately.</p>' : ""}
    ${isNcaa() && (DATA.meta.pav_foul_coverage?.missing_games?.length || DATA.meta.pav_foul_coverage?.missing_play_by_play?.length) ? '<p class="note">Some games lack play-by-play foul records. Calculated PAVs for affected players may omit technical/flagrant foul deductions.</p>' : ""}
    <p class="note">Players must appear in at least ${R.min_games_share * 100}% of their team’s group-stage games to qualify.
      ${isNcaa() ? (isNcaa102() ? "For NCAA Season 102 MVP, the player’s team must also have reached the semifinals." : "")
        : isJuniors() ? "Juniors statistics are kept separate from seniors and U16."
        : rookieEligibility ? `${esc(rookieEligibility.description)} <a href="${esc(rookieEligibility.source)}">Eligibility evidence</a>`
          : `Rookies are players listed as 1st year.${R.sp_penalty_points ? " Player foul deductions use available LiveStats play-by-play and documented rulings." : ""}`}
      ${isNcaa() || isJuniors() ? "" : "One-and-done and two-and-through players are ineligible for Rookie of the Year."}</p>
    ${pendingRookieList}
    ${isNcaa() ? playersOfTheWeek() : ""}
    ${isNcaa() ? "" : official}
    ${!isNcaa() && DATA.official?.sp_leaders?.length ? `<h2>Official Statistical Points</h2>
      <p class="muted small">${esc(DATA.official.sp_leaders_note)}.</p>
      ${officialLeaderTable("official-sp", DATA.official.sp_leaders, "SP", { rank: true, decimals: rt.decimals })}` : ""}`;
}

function bindAwardToggle() {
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

function playerRosterCols(showTeam = true, showEligibility = false) {
  const cols = [
    { key: "player", label: "Player", left: true, sticky: true,
      render: (p) => playerLink(p) + (showEligibility ? rosterEligibilityBadges(p) : ""), sortValue: playerLabel },
  ];
  if (showTeam) cols.push({ key: "team", label: "Team", left: true, render: (p) => teamLink(p.team), sortValue: (p) => p.team });
  cols.push(
    { key: "jersey", label: "#", title: "Jersey number", render: (p) => esc(p.jersey), sortValue: (p) => Number(p.jersey) },
    ...(!isNcaa() ? [{ key: "position", label: "POS", title: "Position", value: (p) => p.position || DATA.player_profiles?.[p.id]?.position,
      render: (p) => esc(p.position || DATA.player_profiles?.[p.id]?.position || "—") }] : []),
  );
  return cols;
}

function playerCols({ showTeam = true, showYear = false, showEligibility = false } = {}) {
  return [
    ...playerRosterCols(showTeam, showEligibility),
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

function uaapRosterStatus(id, activeIds, listedStatus) {
  if (activeIds?.has(id)) return { label: "Lineup" };
  const reviewed = DATA.roster_review?.[id];
  if (reviewed) return reviewed;
  const profile = DATA.player_profiles?.[id];
  const label = listedStatus || profile?.lineup_status || profile?.roster_status;
  return { label: ["Lineup", "Reserve"].includes(label) ? label : "Unverified" };
}

function rosterStatusMarkup(status) {
  return status.source
    ? `<a href="${esc(status.source)}">${esc(status.label)}</a>`
    : esc(status.label);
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
  if (!isNcaa()) {
    const activeIds = seasonAppearanceIds();
    const cols = [...playerRosterCols(showTeam), {
      key: "status", label: "Roster status", left: true,
      render: (p) => rosterStatusMarkup(uaapRosterStatus(p.id, activeIds)),
    }];
    return `<h2>Reserves and other roster entries · ${stageLabel(current.stage)}</h2>
      ${table(tableId, cols, rows, { sortable: false, scrollLabel: "Reserves and other roster entries" })}`;
  }
  const cols = [{ key: "player", label: "Player", left: true,
    render: (p) => playerLink(p) + (!showTeam ? rosterEligibilityBadges(p) : "") }];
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
    ${missingBirthdaysLink()}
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
        return { ...player, team, status: uaapRosterStatus(id, activeIds, player.status) };
      }));
  const cols = [
    ...(showRosterDetails ? [{ key: "jersey", label: "#" }] : []),
    { key: "name", label: "Player", left: true, render: (p) =>
      `<a href="${href("player/" + encodeURIComponent(`${p.team}|${p.short_name}`), "season")}" title="${esc(playerFullName({ id: `${p.team}|${p.short_name}`, full_name: p.name }))}">${esc(playerDisplayName(`${p.team}|${p.short_name}`, p.short_name))}</a>`
      + (code ? rosterEligibilityBadges({ id: `${p.team}|${p.short_name}` }) : "") },
    ...(!code ? [{ key: "team", label: "Team", left: true, render: (p) => teamLink(p.team) }] : []),
    { key: "status", label: "Roster status", left: true,
      sortValue: (p) => p.status.label, render: (p) => rosterStatusMarkup(p.status) },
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
    ${code && isLimited() ? rosterEligibilityLegend() : ""}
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
    ${!isNcaa() ? `<div class="action-row">${missingBirthdaysLink()}</div>` : ""}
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
  if (data.meta.division === "Juniors'") return { label: "", rank: null };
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
  foy: "Freshman of the Year",
  dpoy: "Defensive Player of the Year", mip: "Most Improved Player",
  mythical: "Mythical Five",
};

function finalFourResult(bracket, team) {
  const semis = bracket?.semis || bracket?.rounds?.find((round) => round.name === "Semifinals")?.series;
  const semi = semis?.find((series) => series.teams.includes(team));
  if (!semi) return "";

  const finals = bracket.finals || bracket.rounds?.find((round) => round.name === "Finals")?.series?.[0];
  const reachedFinals = finals?.teams.includes(team);
  const series = reachedFinals ? finals : semi;
  const winner = series.winner;
  if (!winner) return "Reached the Final Four. Result pending.";
  const loser = series.teams.find((entry) => entry !== winner);
  const seed = (entry) => bracket.seeds?.includes(entry) ? `No. ${bracket.seeds.indexOf(entry) + 1} ${entry}` : entry;
  const score = `${series.wins[winner]}–${series.wins[loser]}`;
  if (reachedFinals) {
    const finish = winner === team ? "Won the championship" : "Lost in the Finals";
    return `${finish}. ${winner} def. ${loser}, ${score}.`;
  }
  if (winner === team) return "Won the semifinal. Finals result pending.";
  return `Lost in the semifinals. ${seed(winner)} def. ${seed(loser)}, ${score}.${bracket.seeds || semi.rule === "ttb" ? ` ${seed(semi.teams[0])} had the twice-to-beat advantage.` : ""}`;
}

function playerHistoryRows(id, profile, seasons) {
  if (seasons[0].meta.league === "NCAA" || seasons[0].meta.division === "Juniors'") return ncaaPlayerHistoryRows(id, profile, seasons);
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
      seasonKey: data?.meta.key || String(season),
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

function ncaaPlayerHistoryRows(id, profile, seasons) {
  const selected = seasons[0];
  const ids = { ...profile?.history_ids, [selected.meta.season]: id };
  const rows = [...seasons].sort((a, b) => b.meta.season - a.meta.season).flatMap((data) => {
    const season = data.meta.season;
    const playerId = ids[season];
    if (!playerId) return [];
    const stats = data.stages.season.players.find((p) => p.id === playerId);
    const playoffs = data.stages.playoffs?.players.find((p) => p.id === playerId);
    const listed = data.player_profiles?.[playerId];
    if (!stats && !playoffs && !listed) return [];
    const team = (stats || playoffs)?.team || playerId.split("|")[0];
    const honors = Object.entries(HISTORY_AWARD_LABELS).flatMap(([key, label]) =>
      [data.awards?.[key]].flat().filter((winner) => winner?.id === playerId)
        .map(() => ({ key, label, team })));
    return [{ ...stats, id: playerId, season, seasonKey: data.meta.key, team,
      shortName: playerId.split("|")[1], displayName: playerDisplayName(playerId, null, data),
      year: listed?.year, honors, competed: Boolean(stats || playoffs),
      playoffGames: playoffs?.gp, rosterOnly: !stats && !playoffs,
      champion: Boolean((stats || playoffs) && data.playoffs?.champion === team),
      finalFour: stats || playoffs ? finalFourResult(data.playoffs, team) : "",
    }];
  });
  const documentedDebut = seasons.filter((data) => {
    const playerId = ids[data.meta.season];
    const candidate = data.rookie_candidates?.[playerId];
    return candidate && (candidate.confirmed || !candidate.evidence);
  }).map((data) => data.meta.season);
  return timelineYears(rows, documentedDebut.length ? Math.min(...documentedDebut) : undefined);
}

function playerProfileAwards(rows) {
  const seasons = rows.filter((row) => row.champion || row.honors.length);
  if (!seasons.length) return "";
  return `<h2 id="player-awards-title">Awards</h2>
    <ul class="player-award-seasons">${seasons.map((row) => `<li>
      <h3>Season ${row.season} <span>· ${esc(row.team)}</span></h3>
      <ul class="player-award-list">
        ${row.champion ? `<li>${icon("trophy", "history-champion")} <a href="${href("awards/champion", "season", row.seasonKey || String(row.season))}">Champion</a></li>` : ""}
        ${row.honors.map(({ key, label }) =>
          `<li>${key === "mvp" ? icon("star", "player-award-star") : ""}<a href="${href("awards/" + key, "season", row.seasonKey || String(row.season))}">${esc(label)}</a></li>`).join("")}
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
  if (gaps.length && seasons[0].meta.league !== "NCAA") return { averages: {}, totals: {}, gaps };
  if (!games.length && (split === "all" || !rows.some((row) => row.competed))) {
    return { averages: {}, totals: {}, gaps: ["No recorded game appearances"] };
  }

  const aggregate = aggregatePlayerGames(games);
  return { ...aggregate, gaps: [...gaps, ...aggregate.gaps] };
}

function aggregatePlayerGames(games) {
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
  return { averages, totals, gaps: unavailable.length ? [`Missing statistics: ${unavailable.join(", ")}`] : [] };
}

function careerStatsTables(history, seasons, partial) {
  const ncaa = seasons[0].meta.league === "NCAA";
  const coverage = ncaa ? `NCAA ${seasons[0].meta.division} Seasons 100–102`
    : seasons[0].meta.division === "Juniors'" ? "UAAP Juniors Seasons 87–88" : "UAAP Seasons 84–89";
  const splits = ncaa ? [["all", "Career total"], ["season", "Elimination / Group Stage"], ["playoffs", "Playoffs"]] : [
    ["all", "Career total"], ["r1", "1st Round"], ["r2", "2nd Round"],
    ["season", "Regular Season"], ["playoffs", "Final Four"],
  ];
  const rows = splits.map(([split, label]) => ({ label, ...playerCareerStats(history, seasons, partial, split) }));
  const round = { key: "label", label: "Round", left: true, sticky: true };
  const games = [["gp", "GP"], ["gs", "GS"]];
  const averageCols = [round,
    ...[...games, ["min", "MIN"], ...CAREER_COUNT_STATS, ...CAREER_SHOOTING_STATS].map(([key, label]) => ({
      key, label, render: ({ averages }) => Number.isFinite(averages[key])
        ? num(averages[key], key === "gp" || key === "gs" ? 0 : ncaa ? 2 : 1) : "",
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
    <p class="muted small">Per game across ${esc(coverage)}. The full career row includes regular-season and playoff games.</p>
    ${table("career-averages", averageCols, rows, { sortable: false, compact: true, scrollLabel: "Career averages by round" })}
    <h2>Career totals</h2>
    <p class="muted small">Totals across ${esc(coverage)}. Shooting columns show makes and attempts.</p>
    ${table("career-totals", totalCols, rows, { sortable: false, compact: true, scrollLabel: "Career totals by round" })}
    ${gaps.length ? `<p class="muted small">${esc(gaps.join(". "))}.${!ncaa ? ` <a href="${href("career-coverage", "season")}">See affected players</a>` : ""}</p>` : ""}`;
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

function missingBirthdaysLink() {
  return isNcaa() || isJuniors() ? "" : `<a class="chip-link" href="${href("players/birthdays", "season")}">Missing birthdays by season</a>`;
}

function missingBirthdayRows(data) {
  const profiles = data.player_profiles || {};
  const ids = new Set([...Object.keys(profiles),
    ...Object.values(data.stages).flatMap(({ players }) => players.map(({ id }) => id))]);
  return [...ids].flatMap((id) => {
    const birth = playerBirthDetails(id);
    if (birth?.date) return [];
    const [team, shortName] = id.split("|");
    return [{ id, team, name: profiles[id]?.full_name || shortName, birth: birth?.label }];
  }).sort((a, b) => a.team.localeCompare(b.team) || a.name.localeCompare(b.name));
}

function pageMissingBirthdays() {
  return `<h1>Missing birthdays by season</h1>
    <p class="muted">UAAP men's basketball player cards with no full date of birth. Players can appear in multiple seasons.</p>
    <div id="missing-birthdays" aria-busy="true"><p class="muted small">Checking player cards…</p></div>`;
}

async function bindMissingBirthdays() {
  const panel = document.getElementById("missing-birthdays");
  const { seasons, partial } = await loadPlayerHistorySeasons(DATA);
  if (!panel?.isConnected) return;
  const sections = [...seasons].sort((a, b) => a.meta.season - b.meta.season).map((data) => {
    const season = data.meta.season;
    const rows = missingBirthdayRows(data);
    const cols = [
      { key: "name", label: "Player", left: true, render: (row) =>
        `<a href="${href("player/" + encodeURIComponent(row.id), "season", data.meta.key)}" title="${esc(row.name)}">${esc(playerDisplayName(row.id, row.name, data))}</a>` },
      { key: "team", label: "Team", left: true },
      { key: "birth", label: "Birth information on card", left: true, render: (row) => esc(row.birth || "Missing") },
    ];
    return `<details class="card"${season === DATA.meta.season ? " open" : ""}>
      <summary>Season ${season} · ${rows.length} missing full birthdays</summary>
      ${table(`missing-birthdays-${season}`, cols, rows, { sortable: false, empty: "Every card has a full birthday." })}
    </details>`;
  });
  panel.innerHTML = (partial ? '<p class="muted">Some seasons could not load. Reload to check the full list.</p>' : "")
    + sections.join("");
  panel.removeAttribute("aria-busy");
}
async function bindCareerCoverage() {
  const panel = document.getElementById("career-coverage");
  const { seasons, partial } = await loadPlayerHistorySeasons(DATA);
  if (!panel?.isConnected) return;
  const rows = careerCoverageRows(seasons);
  const cols = [
    { key: "name", label: "Player", left: true, render: (row) =>
      `<a href="${href("player/" + encodeURIComponent(row.id), "season", String(row.season))}" title="${esc(row.name)}">${esc(playerDisplayName(row.id, row.name, seasons.find((data) => data.meta.season === row.season)))}</a>` },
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
        ? `<a href="${href("player/" + encodeURIComponent(r.id), "season", r.seasonKey || String(r.season))}">${label}</a>`
        : `<strong>${label}</strong>`;
    } },
    ...(rows.some((r) => r.displayName) ? [{ key: "displayName", label: "Player", left: true, render: (r) =>
      r.id && r.season !== activeSeason
        ? `<a href="${href("player/" + encodeURIComponent(r.id), "season", r.seasonKey || String(r.season))}">${esc(r.displayName)}</a>`
        : esc(r.displayName),
    }] : []),
    { key: "team", label: "Team", left: true, render: (r) => `
      <span class="history-team">${esc(r.team)}${r.champion
        ? `<span class="history-champion" role="img" aria-label="Champion" title="Champion">${icon("trophy")}</span>`
        : ""}${r.finalFour ? `<a class="history-final-four" href="${href("predictor", "season", r.seasonKey || String(r.season))}"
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
    ].map(([key, label]) => statCol(key, label, { rank: false, d: isNcaa() ? 2 : 1 })),
    ...(rows.some((r) => r.playoffGames) ? [{ key: "playoffGames", label: "Playoff GP",
      render: (r) => r.playoffGames ? `<a href="${href("player/" + encodeURIComponent(r.id), "playoffs", r.seasonKey || String(r.season))}"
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
  const ncaa = selected.meta.league === "NCAA";
  const otherSeasons = SEASONS.filter((s) => s.league === selected.meta.league &&
    s.division === selected.meta.division && s.number >= (ncaa ? 100 : FIRST_PLAYER_HISTORY_SEASON) &&
    s.number <= (ncaa ? 102 : 89) && s.season !== selected.meta.key);
  const loaded = await Promise.allSettled(otherSeasons.map((s) => loadSeason(s.season)));
  return {
    seasons: [selected, ...loaded.flatMap((result) => result.status === "fulfilled" ? [result.value] : [])],
    partial: loaded.some((result) => result.status === "rejected"),
  };
}

async function bindPlayerHistory(id) {
  const panel = document.getElementById("player-season-history");
  if (!panel) return;
  const opponentPanel = document.getElementById("player-opponent-stats");
  const awards = document.getElementById("player-profile-awards");
  const selected = DATA;
  const { seasons, partial } = await loadPlayerHistorySeasons(selected);
  if (!panel.isConnected) return;
  const profile = selected.player_profiles?.[id];
  const rows = playerHistoryRows(id, profile, seasons);
  const selectedRow = rows.find((row) => row.season === selected.meta.season);
  const ageField = document.getElementById("player-age-eligibility");
  if (ageField) {
    const remaining = remainingUaapSeasons(id, profile, rows, seasons, playerBirthDetails(id).date);
    ageField.textContent = remaining === null ? "Five-season maximum reached"
      : partial ? "Unavailable while season history is incomplete"
        : remaining === 0 ? `No seasons remaining after Season ${selected.meta.season}`
          : `Up to ${remaining} ${remaining === 1 ? "season" : "seasons"} after Season ${selected.meta.season}`;
  }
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
  if (opponentPanel?.isConnected) bindPlayerOpponentStats(opponentPanel, rows, seasons, selected, partial);
}

function playerSeasonGameLog(row, data, includeStage) {
  const logs = new Map((data.logs?.[row.id] || []).map((log) => [log.game_id, log]));
  const statKeys = ["starter", "seconds", "min", "pts", "reb", "ast", "stl", "blk", "tov", "fgm", "fga", "fg3m", "fg3a", "ftm", "fta", "pm"];
  return data.games.filter((game) => includeStage(game.stage)
    && (game.team_a === row.team || game.team_b === row.team)
    && Number.isFinite(game.score_a) && Number.isFinite(game.score_b) && game.score_a !== game.score_b)
    .map((game) => {
      const log = logs.get(game.game_id);
      const boxTeam = data.box_scores?.[game.game_id]?.[row.team];
      const box = boxTeam?.find((p) => p.player === row.shortName);
      const available = Boolean(boxTeam?.length);
      const status = !available ? "Unavailable" : !box || box.dnp ? "DNP" : "Played";
      const home = game.team_a === row.team;
      const us = home ? game.score_a : game.score_b, them = home ? game.score_b : game.score_a;
      const stats = status === "Played" ? { ...log, ...box, pm: box.plus_minus }
        : Object.fromEntries(statKeys.map((key) => [key, null]));
      return { ...stats, game_id: game.game_id, date: log?.date || game.date, stage: game.stage,
        result: `${us > them ? "W" : "L"} ${us}-${them}`, opp: home ? game.team_b : game.team_a,
        season: data.meta.season, seasonKey: data.meta.key, team: row.team, status,
        dnp: status === "DNP", round: game.round || data.meta.stages?.find((s) => s.id === game.stage)?.label
          || ({ r1: "1st Round", r2: "2nd Round", playoffs: "Playoffs" })[game.stage] || game.stage,
        timelineYear: row.year, yearIsMinimum: row.yearIsMinimum };
    });
}

function playerGameStatus(game) {
  return `<span class="status-tag">${game.status === "Unavailable" ? "Box score unavailable" : esc(game.status)}</span>`;
}

function playerMatchupGames(history, seasons, { opponent = "", team = "", split = "all" } = {}) {
  const bySeason = new Map(seasons.map((data) => [data.meta.season, data]));
  const games = [], gameLog = [], gaps = [], seen = new Set();
  const includeStage = (stage) => ["r1", "r2", "playoffs"].includes(stage)
    && (split === "all" || gameInStage({ stage }, split));
  for (const row of history) {
    if (!row.id || (team && row.team !== team)) continue;
    const data = bySeason.get(row.season);
    if (!data) continue;
    for (const log of playerSeasonGameLog(row, data, includeStage)) {
      if (opponent && log.opp !== opponent) continue;
      const key = `${data.meta.key}/${log.game_id}/${row.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      gameLog.push(log);
      if (log.status === "Played") games.push(log);
    }
    const missing = gameLog.filter((game) => game.seasonKey === data.meta.key && game.team === row.team && game.status === "Unavailable");
    if (missing.length) gaps.push(`Season ${row.season}: ${missing.length} team ${missing.length === 1 ? "game has" : "games have"} no box score`);
  }
  return { games, gameLog, gaps: [...new Set(gaps)] };
}

function playerMatchupModel(history, seasons, state) {
  const { games, gameLog, gaps } = playerMatchupGames(history, seasons, state);
  const rows = history.filter((row) => row.id && (!state.team || state.team === row.team)).map((row) => ({
    ...row, ...aggregatePlayerGames(games.filter((game) => game.seasonKey === row.seasonKey && game.team === row.team)),
  }));
  const teams = [...new Set(history.map((row) => row.team).filter(Boolean))];
  const career = [{ team: state.team || (teams.length === 1 ? teams[0] : "All player teams"), ...aggregatePlayerGames(games) },
    ...(!state.team && teams.length > 1 ? teams.map((team) => ({ team,
      ...aggregatePlayerGames(games.filter((game) => game.team === team)),
    })) : [])];
  const selectedSeason = rows.find((row) => row.seasonKey === state.seasonKey)
    || rows.find((row) => row.averages.gp > 0) || rows[0];
  return { rows, career, games, gameLog, gaps, selectedSeason,
    selectedGames: gameLog.filter((game) => game.seasonKey === selectedSeason?.seasonKey) };
}

function matchupAverageColumns(data) {
  return [["gp", "GP"], ["gs", "GS"], ["min", "MIN"], ...CAREER_COUNT_STATS, ...CAREER_SHOOTING_STATS]
    .map(([key, label]) => ({ key, label, render: ({ averages }) =>
      Number.isFinite(averages[key]) ? num(averages[key], ["gp", "gs"].includes(key) ? 0 : data.meta.league === "NCAA" ? 2 : 1) : "—",
    }));
}

function playerOpponentMarkup(history, seasons, selected, state, partial = false) {
  const model = playerMatchupModel(history, seasons, state);
  const { rows, career, selectedSeason, selectedGames } = model;
  const averageCols = matchupAverageColumns(selected);
  const ownTeams = [...new Set(history.map((row) => row.team).filter(Boolean))];
  const opponents = Object.keys(selected.teams).filter((code) => ownTeams.length > 1 || !ownTeams.includes(code));
  const opponentName = selected.teams[state.opponent] || state.opponent;
  const teamLabel = (code) => selected.meta.league === "UAAP" && code === "ADMU" ? "Ateneo" : code;
  const seasonCols = [
    { key: "season", label: "Season", left: true, sticky: true, render: (row) =>
      `<button type="button" class="opponent-season-button" data-matchup-season="${esc(row.seasonKey)}"
        aria-controls="opponent-game-log" aria-pressed="${row.seasonKey === selectedSeason?.seasonKey}"
        aria-label="Show Season ${row.season} box scores against ${esc(state.opponent)}">Season ${row.season}</button>` },
    { key: "team", label: "Player team", left: true, render: (row) => esc(row.team) },
    { key: "year", label: "Timeline year", left: true, render: (row) => `${esc(row.year || "—")}${row.yearIsMinimum ? '<sup aria-label="or later">*</sup>' : ""}` },
    ...averageCols,
  ];
  const logCols = [
    { key: "date", label: "Date", left: true }, { key: "round", label: "Round", left: true },
    { key: "team", label: "Player team", left: true },
    { key: "status", label: "Status", left: true, render: playerGameStatus },
    { key: "result", label: "Result / Box score", left: true, render: (game) =>
      `<a href="${href("game/" + encodeURIComponent(game.game_id), game.stage === "playoffs" ? "playoffs" : "season", game.seasonKey)}"
        aria-label="Season ${game.season} ${esc(game.team)} vs ${esc(game.opp)} box score">${esc(game.result)}</a>` },
    { key: "starter", label: "GS", render: (game) => game.starter == null ? "—" : game.starter ? 1 : 0 },
    { key: "seconds", label: "MIN", render: (game) => game.seconds == null ? "—" : formatTime(game.seconds) },
    ...CAREER_COUNT_STATS.map(([key, label]) => ({ key, label, render: (game) => game[key] ?? "—" })),
    ...CAREER_SHOOTING_STATS.map(([, , label, made, attempted]) => ({ key: made, label,
      render: (game) => game[made] == null || game[attempted] == null ? "—" : `${game[made]}–${game[attempted]}` })),
  ];
  const gaps = [...new Set([...model.gaps, ...rows.flatMap((row) => row.gaps),
    ...(partial ? ["Some seasons could not load"] : [])])];
  return `<p class="muted small">Choose an opponent to see season and career averages. Click a season to view its games and box scores, including DNPs. Averages and GP count played games only; seeding tiebreakers are excluded.</p>
    <div class="opponent-tabs" role="group" aria-label="Opponent team">
      ${opponents.map((code) => `<button type="button" data-matchup-opponent="${esc(code)}" aria-pressed="${code === state.opponent}"
        class="chip-link${code === state.opponent ? " active" : ""}">${teamLogo(code)}${esc(teamLabel(code))}</button>`).join("")}
    </div>
    <div class="filters opponent-filters">
      <label>Games <select data-matchup-stage aria-label="Opponent statistics games">
        ${[["all", "All games"], ["season", selected.meta.league === "NCAA" ? "Elimination / Group Stage" : "Regular Season"], ["playoffs", "Playoffs"]]
          .map(([value, label]) => `<option value="${value}"${state.split === value ? " selected" : ""}>${label}</option>`).join("")}
      </select></label>
      ${ownTeams.length > 1 ? `<label>Player team <select data-matchup-team aria-label="Filter by player team">
        <option value="">All player teams</option>${ownTeams.map((code) => `<option value="${esc(code)}"${state.team === code ? " selected" : ""}>${esc(code)}</option>`).join("")}
      </select></label>` : ""}
    </div>
    <h3>Season averages vs ${esc(opponentName)}</h3>
    ${table("opponent-seasons", seasonCols, rows, { sortable: false, compact: true, scrollLabel: "Season averages against opponent",
      rowClass: (row) => row.seasonKey === selectedSeason?.seasonKey ? "row-opponent-selected" : "",
      empty: "No recorded seasons for this player." })}
    ${rows.some((row) => row.yearIsMinimum) ? '<p class="muted small">* Earliest available game record used. The player may have started earlier.</p>' : ""}
    <h3>Career averages vs ${esc(opponentName)}</h3>
    ${table("opponent-career", [{ key: "team", label: "Player team", left: true, sticky: true }, ...averageCols], career,
      { sortable: false, compact: true, scrollLabel: "Career averages against opponent" })}
    ${gaps.length ? `<p class="muted small">${esc(gaps.join(". "))}. Averages cover available box scores.</p>` : ""}
    <div id="opponent-game-log" role="region" aria-label="Selected season opponent game log" aria-live="polite">
      <h3>${selectedSeason ? `Season ${selectedSeason.season}` : "Season"} games vs ${esc(opponentName)}</h3>
      ${table("opponent-log", logCols, selectedGames, { sortable: false, compact: true, scrollLabel: "Games against opponent",
        empty: "No completed team games against this opponent for the selected season and filters." })}
    </div>`;
}

function bindPlayerOpponentStats(panel, history, seasons, selected, partial) {
  const ownTeams = new Set(history.map((row) => row.team));
  const state = { opponent: Object.keys(selected.teams).find((code) => !ownTeams.has(code)) || Object.keys(selected.teams)[0],
    team: "", split: "all", seasonKey: selected.meta.key };
  const draw = () => { panel.innerHTML = playerOpponentMarkup(history, seasons, selected, state, partial); };
  panel.onclick = (event) => {
    const opponent = event.target.closest("[data-matchup-opponent]");
    const season = event.target.closest("[data-matchup-season]");
    if (!opponent && !season) return;
    if (opponent) { state.opponent = opponent.dataset.matchupOpponent; state.seasonKey = null; }
    if (season) state.seasonKey = season.dataset.matchupSeason;
    draw();
    panel.querySelector(opponent ? `[data-matchup-opponent="${state.opponent}"]`
      : `[data-matchup-season="${state.seasonKey}"]`)?.focus({ preventScroll: true });
  };
  panel.onchange = (event) => {
    const control = event.target;
    if (control.matches("[data-matchup-stage]")) state.split = control.value;
    else if (control.matches("[data-matchup-team]")) state.team = control.value;
    else return;
    state.seasonKey = null;
    const selector = control.matches("[data-matchup-stage]") ? "[data-matchup-stage]" : "[data-matchup-team]";
    draw(); panel.querySelector(selector)?.focus({ preventScroll: true });
  };
  draw();
  panel.removeAttribute("aria-busy");
}

// Each Basketball Zone entry uses the matching player IDs, ISO birth date, and post ID.
const BASKETBALL_ZONE_BIRTHDAYS = [
  [["ADMU|A. Balogun"], "2001-12-19", "536499628729458"],
  [["ADMU|A. Bongo"], "2003-03-15", "639197245126362"],
  [["ADMU|A. Cainglet"], "2006-03-30", "513711147674973"],
  [["ADMU|B. Andrade"], "1996-07-26", "447933864252702"],
  [["ADMU|B. Ballungay", "ADMU|K. Ballungay"], "2001-11-14", "1096591522720263"],
  [["ADMU|C. Koon"], "2001-02-06", "858442083201876"],
  [["ADMU|D. Escobar"], "2002-02-06", "1038804518498964"],
  [["ADMU|D. Ildefonso"], "2000-04-14", "972438861802197"],
  [["ADMU|F. Padrigao", "ADMU|R. Padrigao", "UST|F. Padrigao"], "2002-03-11", "1090938056618943"],
  [["ADMU|G. Chiu"], "2001-05-18", "981491654230251"],
  [["ADMU|G. Gomez", "ADMU|V. Gomez"], "2000-03-20", "919779703734780"],
  [["ADMU|G. Mamuyac"], "1999-03-05", "1096590872720328"],
  [["ADMU|G. Rogers"], "2004-12-04", "1112976274415121"],
  [["ADMU|I. Espinosa"], "2003-04-10", "629688022743951"],
  [["ADMU|J. Bahay"], "2005-04-09", "639196748459745"],
  [["ADMU|J. Credo"], "1999-09-08", "781294847583267"],
  [["ADMU|J. Lazaro"], "2002-06-11", "1050140334032049"],
  [["ADMU|J. Lazo"], "2002-07-17", "847117091001042"],
  [["ADMU|J. Leal"], "2007-09-09", "976671678045582"],
  [["ADMU|J. Mendoza"], "1998-01-31", "1010944524618297"],
  [["ADMU|K. Alas"], "2007-04-04", "1010101368035946"],
  [["ADMU|K. Gamber"], "2004-12-21", "1027830816263001"],
  [["ADMU|K. Ladi"], "2000-09-13", "982833004096116"],
  [["ADMU|K. Ong"], "2001-11-06", "496029446109810"],
  [["ADMU|K. Porter", "UST|K. Porter"], "2005-07-08", "836586748720743"],
  [["ADMU|L. Fjellvang"], "2006-12-01", "841580524888032"],
  [["ADMU|L. Nieto"], "2005-02-11", "1027779879601428"],
  [["ADMU|M. Amos", "DLSU|M. Amos"], "2004-08-21", "1187625040283577"],
  [["ADMU|M. Asoro"], "2004-02-23", "795613386151413"],
  [["ADMU|R. Berjay"], "1999-09-08", "1108151734897575"],
  [["ADMU|R. Celis", "CSB|R. Celis"], "2003-12-07", "976240468088703"],
  [["ADMU|R. Verano"], "1997-11-16", "858456983200386"],
  [["ADMU|S. Baruwa"], "2006-10-05", "1082820630764019"],
  [["ADMU|S. Belangel"], "1999-06-27", "650813060631447"],
  [["ADMU|S. Tuano"], "2005-04-20", "1010095458036537"],
  [["ADMU|T. Mallilin"], "1999-01-04", "738113901901362"],
  [["ADMU|T. Roberts"], "2002-12-20", "1129965949382820"],
  [["ADMU|T. Tio"], "1998-04-05", "1097585949287487"],
  [["ADMU|W. Espina"], "2005-09-15", "1027780709601345"],
  [["ADU|A. Fransman"], "2001-06-20", "1067745005604915"],
  [["ADU|A. Ignacio"], "2002-07-23", "474778941568194"],
  [["ADU|A. Ronzone"], "2001-01-09", "792564543122964"],
  [["ADU|A. Torres", "ADU|R. Torres"], "2001-11-20", "1027784952934254"],
  [["ADU|C. Manzano"], "2003-03-05", "982093417503408"],
  [["ADU|C. Ronzone"], "2001-01-09", "724132763299476"],
  [["ADU|D. Hanapi"], "2001-07-31", "1082484797464269"],
  [["ADU|F. Dignadice"], "2002-07-08", "983659727346777"],
  [["ADU|H. Demisana", "ADU|K. Demisina"], "2004-11-08", "740822104963875"],
  [["ADU|J. Artango"], "2006-08-22", "650407187338701"],
  [["ADU|J. Barcelona"], "2001-12-11", "792171919828893"],
  [["ADU|J. Calisay"], "2001-06-18", "729859752726777"],
  [["ADU|J. Jaymalin"], "2002-07-25", "1066909332355149"],
  [["ADU|J. Lastimosa"], "1998-07-01", "642845061428247"],
  [["ADU|J. Sabandal"], "2000-03-21", "1131774789201936"],
  [["ADU|J. Yerro"], "2000-05-24", "743498208029598"],
  [["ADU|K. Canete", "ADU|K. Cañete"], "2002-08-25", "723977526648333"],
  [["ADU|L. Mangaron"], "2006-01-09", "1027822679597148"],
  [["ADU|M. Anabo", "ADU|E. Anabo"], "2003-06-21", "723980556648030"],
  [["ADU|M. Barasi", "ADU|M. Barasi Jr.", "ADU|M. Barasi Jr"], "2000-08-09", "887815510264533"],
  [["ADU|M. Edding"], "2003-10-02", "724017183311034"],
  [["ADU|M. Erolon", "ADU|J. Erolon"], "2002-06-24", "1072959278416821"],
  [["ADU|M. Montebon"], "2003-01-25", "741352844910801"],
  [["ADU|P. Jonah"], "2006-05-05", "1141557674890314"],
  [["ADU|T. Peromingan"], "1997-02-26", "1057234906655925"],
  [["ADU|V. Magbuhos"], "1999-10-07", "1069254828787266"],
  [["DLSU|A. Konov"], "2005-10-14", "529955579383863"],
  [["DLSU|B. Daja"], "2007-01-10", "781405524238866"],
  [["DLSU|B. Nwankwo"], "2001-01-21", "783941487318603"],
  [["DLSU|D. Cuajao"], "2001-01-30", "1086040267108722"],
  [["DLSU|D. Dagdag"], "2005-08-24", "781334397579312"],
  [["DLSU|D. Dungo"], "2004-10-19", "970885611957522"],
  [["DLSU|E. Abadam"], "2004-02-23", "1011766641202752"],
  [["DLSU|E. Gollena"], "2003-04-01", "751761847203234"],
  [["DLSU|G. Gomez"], "2007-02-08", "976236378089112"],
  [["DLSU|G. Quines"], "2007-01-31", "790203876692364"],
  [["DLSU|J. Baltazar"], "1997-02-19", "867052232340861"],
  [["DLSU|J. Cortez"], "2002-05-12", "1157393003306781"],
  [["DLSU|J. Policarpio"], "2001-12-16", "552178160494938"],
  [["DLSU|J. Tovera"], "2008-07-11", "1067952322250850"],
  [["DLSU|K. Lojera"], "1995-10-16", "734752088904210"],
  [["DLSU|L. Daep"], "2006-05-18", "682968127415940"],
  [["DLSU|L. Ramiro"], "2002-07-19", "790909873288431"],
  [["DLSU|M. Alao", "UST|M. Alao"], "2004-01-19", "1016632997382783"],
  [["DLSU|M. Nonoy"], "2000-07-24", "532478655798222"],
  [["DLSU|M. Phillips"], "2002-07-06", "790044680041617"],
  [["DLSU|M. Rubico"], "2005-01-26", "1018317273881022"],
  [["DLSU|N. Montecillo"], "2003-11-08", "794496172929801"],
  [["DLSU|P. Turco"], "1999-09-01", "729858849393534"],
  [["DLSU|R. Melencio"], "2004-01-12", "1027831726262910"],
  [["DLSU|R. Sharma"], "2007-04-12", "543716651341089"],
  [["DLSU|V. David", "DLSU|J. David"], "2000-01-06", "981484907564259"],
  [["FEU|A. Sandagon"], "1999-03-10", "763692589343493"],
  [["FEU|B. Sajonia"], "2000-07-04", "980872994292117"],
  [["FEU|C. Amos"], "2007-01-25", "779069827805769"],
  [["FEU|D. Celzo"], "2000-04-25", "1095919752787440"],
  [["FEU|E. Gish"], "2008-01-18", "1115212060858209"],
  [["FEU|J. Bautista", "FEU|K. Bautista"], "2001-07-29", "1012313397814743"],
  [["FEU|J. Daa"], "2005-10-14", "744996317879787"],
  [["FEU|J. Jones"], "2006-03-25", "620638800315540"],
  [["FEU|J. Pasaol"], "2003-06-11", "1012312597814823"],
  [["FEU|J. Tempra"], "1999-03-17", "669281195451300"],
  [["FEU|K. Mongcopa"], "2004-11-13", "848003384245746"],
  [["FEU|L. Felipe"], "2004-04-27", "748222037557215"],
  [["FEU|L. Salangsang"], "2005-06-19", "744998437879575"],
  [["FEU|M. Konateh"], "2005-06-20", "630242079355212"],
  [["FEU|M. Ona"], "2000-09-29", "1070117832034299"],
  [["FEU|M. Shelton"], "2004-04-10", "670046532041433"],
  [["FEU|M. Songcuya"], "2001-07-30", "583258070720280"],
  [["FEU|N. Duque"], "2006-03-12", "620636840315736"],
  [["FEU|N. Owens"], "2001-06-16", "932236279155789"],
  [["FEU|P. Galvez"], "2002-12-09", "771068601939225"],
  [["FEU|P. Sleat"], "2001-08-05", "1048516214194461"],
  [["FEU|R. Abarrientos"], "1999-09-14", "551365090576245"],
  [["FEU|R. Alforque"], "2000-06-16", "1052895597089856"],
  [["FEU|R. Competente"], "2005-01-23", "752460253800060"],
  [["FEU|R. Montemayor"], "2001-06-05", "779074334471985"],
  [["FEU|S. Hall"], "2006-08-14", "534233285622759"],
  [["FEU|V. Pre", "UP|V. Pre"], "2005-07-03", "973693131676770"],
  [["FEU|X. Torres"], "2000-09-23", "859315723114512"],
  [["NU|C. Cartel"], "2006-11-29", "1018559680523448"],
  [["NU|C. Libang"], "2001-02-13", "1078432061202876"],
  [["NU|D. Laconsay"], "2002-08-21", "1017744920604924"],
  [["NU|D. Miranda"], "2005-04-06", "970908288621921"],
  [["NU|D. Reyes"], "2004-06-24", "661873129525440"],
  [["NU|E. Dela Cruz", "NU|M. Dela Cruz"], "2000-10-01", "932190589160358"],
  [["NU|E. Felicilda", "UP|J. Felicilda", "UP|E. Felicida"], "2001-10-21", "1126859479693467"],
  [["NU|E. Joson"], "1997-05-22", "982089024170514"],
  [["NU|E. Serrano"], "2003-07-10", "1017783263934423"],
  [["NU|G. Santiago"], "2000-11-16", "1131728085873273"],
  [["NU|J. Clemente"], "1998-07-15", "871191625260255"],
  [["NU|J. Figueroa"], "2002-04-20", "1127388236307258"],
  [["NU|J. Galinato"], "1998-11-11", "1015176674195082"],
  [["NU|J. Gulapa"], "2003-09-28", "740675651645187"],
  [["NU|J. Manansala", "NU|I. Manansala"], "2001-10-05", "1122964990082916"],
  [["NU|J. Navarro"], "2004-10-24", "724018109977608"],
  [["NU|J. Palacielo", "NU|P. Palacielo"], "2003-05-02", "749405174105568"],
  [["NU|J. Tibayan"], "1999-01-27", "1106184488427633"],
  [["NU|K. Baclaan", "DLSU|K. Baclaan"], "2003-01-02", "751751823870903"],
  [["NU|K. Figueroa"], "2006-09-08", "1136634658715949"],
  [["NU|K. Perciano"], "2004-04-21", "1013373051042111"],
  [["NU|L. Casinillo"], "2002-12-08", "749685580744194"],
  [["NU|M. Alfanta"], "2005-12-21", "682189574160462"],
  [["NU|M. Diassana"], "2003-12-19", "1017778350601581"],
  [["NU|M. Malonzo"], "1999-10-23", "730186222694130"],
  [["NU|M. Padrones", "NU|K. Padrones"], "2003-03-11", "1017745637271519"],
  [["NU|M. Parks", "NU|B. Parks"], "2000-11-06", "748615880851164"],
  [["NU|N. Enriquez", "NU|S. Enriquez"], "2003-02-05", "724172629962156"],
  [["NU|N. Tulabut"], "2002-10-04", "1018487450530671"],
  [["NU|O. John"], "2002-06-27", "847971327582285"],
  [["NU|P. Francisco"], "2001-09-13", "748615074184578"],
  [["NU|P. Ramos"], "1999-04-05", "492425103136911"],
  [["NU|R. Abiera"], "2002-08-24", "1028514086194674"],
  [["NU|R. Jumamoy"], "2003-06-08", "724132009966218"],
  [["NU|R. Minerva"], "1999-08-10", "1132973585748723"],
  [["NU|R. Torres", "UP|R. Torres"], "2001-07-11", "1039603301752419"],
  [["NU|T. Flores"], "1998-03-31", "652553833790703"],
  [["NU|T. Garcia"], "2004-09-24", "629531112759642"],
  [["NU|V. Reyes"], "2004-09-25", "723978776648208"],
  [["UE|A. Beltran"], "1999-03-26", "840507781661973"],
  [["UE|A. Maglupay"], "2003-04-25", "1017740047272078"],
  [["UE|A. Sawat"], "1998-06-13", "730138842698868"],
  [["UE|C. Cruz Dumont", "UE|C. Cruz-Dumont"], "2003-12-31", "794038896308862"],
  [["UE|C. Escamis"], "2000-10-13", "504983408547747"],
  [["UE|C. Lingolingo", "UE|W. Lingolingo"], "2003-12-11", "498251835887571"],
  [["UE|C. Payawal"], "1997-06-02", "1024941599885256"],
  [["UE|D. Caoile"], "2000-06-15", "847957954250289"],
  [["UE|D. Despi"], "2005-05-18", "724225086623577"],
  [["UE|D. Fikes"], "2004-01-02", "1137242145321867"],
  [["UE|D. Robles"], "2002-10-22", "500316142347807"],
  [["UE|D. Santos"], "2007-04-16", "781416634237755"],
  [["UE|G. Carillo"], "2005-02-08", "496021076110647"],
  [["UE|G. Wilson"], "2001-05-29", "1108153454897403"],
  [["UE|H. Cruz-Dumont", "ADU|H. Cruz-Dumont"], "2002-06-01", "745742164471869"],
  [["UE|J. Abate"], "2000-12-24", "1122961603416588"],
  [["UE|J. Antiporda"], "1998-07-18", "523926576653430"],
  [["UE|J. Cruz-Dumont"], "2000-10-14", "787560723623346"],
  [["UE|J. Jimenez", "UE|D. Jimenez"], "2004-01-08", "528626699516751"],
  [["UE|J. Soriano"], "1999-10-18", "738864658492953"],
  [["UE|J. Stevens", "UP|J. Stevens", "UP|G. Stevens"], "2004-05-18", "751754307203988"],
  [["UE|J. Tulabut"], "2001-07-24", "1017740947271988"],
  [["UE|Jem Cruz"], "1996-12-02", "1051085937270822"],
  [["UE|K. Dungca"], "2006-11-29", "535544358824985"],
  [["UE|M. Pascual"], "2001-07-24", "834685208910897"],
  [["UE|M. Tanedo"], "2006-05-30", "841992001513551"],
  [["UE|N. Mulingtapang"], "2004-05-13", "955254056854011"],
  [["UE|O. Ajani"], "2006-07-14", "792522016460550"],
  [["UE|R. Go"], "2005-05-26", "930162912696459"],
  [["UE|R. Maga", "UP|R. Maga"], "2001-12-02", "639207538458666"],
  [["UE|R. Malaga III", "UE|T. Malaga"], "2005-01-29", "724025693310183"],
  [["UE|R. Remogat", "UP|R. Remogat"], "2004-09-15", "748217564224329"],
  [["UE|T. Lagat"], "2006-01-18", "847973360915415"],
  [["UP|A. Eusebio"], "2002-02-22", "1016505657395517"],
  [["UP|A. Poyos"], "2002-11-25", "761781322867953"],
  [["UP|B. Lina"], "2001-03-14", "976243391421744"],
  [["UP|C. Cansino"], "1999-10-27", "867770395602378"],
  [["UP|C. Catapusan"], "1998-01-29", "860154293030655"],
  [["UP|C. Tamayo"], "2001-02-13", "593331053046315"],
  [["UP|D. Walker"], "2003-02-26", "1023507096695373"],
  [["UP|E. Dimaculangan"], "2002-10-04", "1067948972251185"],
  [["UP|F. Lopez"], "2003-05-17", "629527202760033"],
  [["UP|G. Abadiano"], "2001-03-08", "487876266925128"],
  [["UP|H. Alarcon"], "2002-03-18", "931562165889867"],
  [["UP|J. Bayla"], "2005-11-21", "748214297557989"],
  [["UP|J. Cagulangan"], "2000-01-24", "378062164573206"],
  [["UP|J. Gob"], "1997-03-21", "767781675601251"],
  [["UP|J. Payosing", "SBU|J. Payosing"], "2002-11-18", "1072957775083638"],
  [["UP|L. `Andres", "UP|J. Andres", "UP|L. Andres"], "2004-08-07", "753103687069050"],
  [["UP|L. Pablo", "DLSU|L. Pablo"], "2004-06-05", "970883291957754"],
  [["UP|M. Belmonte"], "2004-10-19", "504977981881623"],
  [["UP|M. Diouf"], "1999-02-25", "926264566419627"],
  [["UP|M. Palanca", "UP|C. Palanca"], "2005-09-16", "841593131553438"],
  [["UP|M. Yniguez"], "2004-05-03", "605875555125198"],
  [["UP|R. Calimag"], "2001-01-30", "497739515938803"],
  [["UP|R. Ogana"], "2005-08-11", "770966351949450"],
  [["UP|R. Rivero"], "1998-05-25", "872080901837994"],
  [["UP|S. Alter"], "2004-05-22", "506717725040982"],
  [["UP|S. Gagate", "DLSU|S. Gagate"], "2004-05-24", "1011769267869156"],
  [["UP|S. Torculas"], "2004-07-20", "792203523159066"],
  [["UP|T. Fortea"], "2001-07-03", "749754170737335"],
  [["UP|Z. Lucero"], "1999-04-05", "869189298793821"],
  [["UST|A. Acido"], "2004-10-10", "1013935504319199"],
  [["UST|A. Ando"], "1999-10-25", "910231691356248"],
  [["UST|A. Canoy"], "2000-10-25", "1057236136655802"],
  [["UST|A. Crisostomo", "UST|G. Crisostomo"], "2003-02-28", "1013936160985800"],
  [["UST|B. Bangco"], "2001-09-29", "754609033585182"],
  [["UST|B. Santos"], "1997-05-26", "984470313932385"],
  [["UST|C. Bucsit"], "2005-08-14", "1016631020716314"],
  [["UST|C. Esteban"], "2006-08-04", "1016959894016760"],
  [["UST|C. Lane"], "1999-09-08", "1134252985620783"],
  [["UST|C. Manaytay"], "1999-11-02", "911014571277960"],
  [["UST|C. Manding"], "2006-03-11", "680724167640336"],
  [["UST|D. Sevilla"], "2002-01-20", "1143970524649029"],
  [["UST|E. Laure"], "2003-03-23", "759961293049956"],
  [["UST|I. Calum"], "2003-07-26", "798735002505918"],
  [["UST|J. Gesalem", "UST|R. Gesalam"], "1999-09-02", "977068218005928"],
  [["UST|J. Gomez de Liano"], "2000-08-25", "843748654671219"],
  [["UST|K. Buenaflor"], "2005-11-19", "1013936820985734"],
  [["UST|K. Canete"], "2006-07-08", "552825143763573"],
  [["UST|K. Duremdes"], "2003-02-15", "506810811698340"],
  [["UST|L. Estacio"], "2001-09-07", "1024999913212758"],
  [["UST|N. Cabañero", "UST|N. Cabanero"], "2003-10-03", "1030226602690089"],
  [["UST|R. Mantua", "ADU|R. Mantua"], "2002-04-12", "724030029976416"],
  [["UST|S. Concepcion"], "1997-01-23", "504936728552415"],
  [["UST|S. Moore"], "2004-03-11", "783948500651235"],
  [["UST|Z. Mahmood"], "2005-06-24", "846447681067983"],
];

const PLAYER_BIRTH_DETAILS = [
  {
    ids: ["ADMU|I. Fornilos"],
    date: "1999-02-03",
    label: "February 3, 1999",
    reported: true,
    source: "https://en.wikipedia.org/wiki/Zamboanga_Sikat#Current_roster",
  },
  {
    ids: ["ADMU|A. Kouame"],
    date: "1997-12-15",
    label: "December 15, 1997",
    source: "https://www.fiba.basketball/en/players/197075-ange-kouame",
  },
  {
    ids: ["ADU|L. Douanga"],
    date: "1999-01-15",
    label: "January 15, 1999",
    source: "https://www.bagency-csa.com/lendadouanga",
  },
  {
    ids: ["DLSU|F. Escandor"],
    date: "1999-03-18",
    label: "March 18, 1999",
    source: "https://www.phoenixfuels.ph/phoenix-fuel-masters/",
  },
  {
    ids: ["DLSU|K. Quiambao"],
    date: "2001-04-22",
    label: "April 22, 2001",
    source: "https://www.fiba.basketball/en/players/268353-kevin-quiambao",
  },
  {
    ids: ["DLSU|S. Winston"],
    date: "1998-07-22",
    label: "July 22, 1998",
    source: "https://www.fiba.basketball/en/players/328659-deschon-winston",
  },
  {
    ids: ["FEU|J. Ramirez"],
    date: "2000-02-22",
    label: "February 22, 2000",
    source: "https://www.fiba.basketball/en/players/255024-joshua-ramirez",
  },
  {
    ids: ["UE|K. Pagsanjan", "UE|H. Pagsanjan"],
    date: "1999-01-02",
    label: "January 2, 1999",
    source: "https://www.fiba.basketball/en/players/216469-kris-harvey-pagsanjan",
  },
  {
    ids: ["UP|H. Galinato"],
    date: "1997-09-09",
    label: "September 9, 1997",
    source: "https://www.easl.basketball/players/HenryGalinatoJr",
  },
  {
    ids: ["UP|J. Spencer"],
    date: "2000-03-22",
    label: "March 22, 2000",
    source: "https://eftokyo-z.jp/news/250703-01",
  },
  {
    ids: ["DLSU|J. Macalalag"],
    date: "2003-06-13",
    label: "June 13, 2003",
    source: "https://thewednesdayherald.net/wp-content/uploads/2023/10/The-Wednesday-Herald-Vol-41-No.-33-July-5-11-2023-issue.pdf#page=6",
  },
  {
    ids: ["DLSU|R. Cortez", "DLSU|R. Gonzales"],
    date: "2002-10-23",
    label: "October 23, 2002",
    source: "https://www.fiba.basketball/en/players/235823-raven-angelo-cortez",
  },
  {
    ids: ["DLSU|P. Estacio", "DLSU|Z. Estacio", "SBU|A. Estacio", "SBU|Z. Estacio"],
    date: "2002-04-05",
    label: "April 5, 2002",
    reported: true,
    source: "https://www.facebook.com/LourdesSchoolManda/posts/we-wish-grade-school-son-of-lourdes-penny-estacio-all-blessings-for-his-collegia/927144844497175/",
  },
  {
    ids: ["DLSU|A. Buensalida", "CSJL|A. Buensalida"],
    date: "2002-06-14",
    label: "June 14, 2002",
    reported: true,
    source: "https://www.facebook.com/gwapogibasketballzone/posts/basketball-player-profile-name-aaron-james-buensalida-height-65-birthday-june-14/758571213188964/",
  },
  {
    ids: ["DLSU|E. Nelle"],
    date: "1998-06-08",
    label: "June 8, 1998",
    source: "https://www.fiba.basketball/en/players/224193-evan-heinrich-nelle",
  },
  {
    ids: ["UP|F. Nnoruka"],
    date: "2002-04-30",
    label: "April 30, 2002",
    source: "https://www.fiba.basketball/en/players/338071-francis-nnoruka",
  },
  {
    ids: ["ADU|A. Perez", "ADU|L. Perez"],
    date: "2006-06-13",
    label: "June 13, 2006",
    source: "https://www.fiba.basketball/en/players/282400-louis-allen-perez",
  },
  {
    ids: ["FEU|B. Bienes"],
    date: "1996-09-13",
    label: "September 13, 1996",
    source: "https://www.fiba.basketball/en/history/258-fiba-u18-asia-cup/5953/players",
  },
  {
    ids: ["UP|C. Briones"],
    date: "2002-06-12",
    label: "June 12, 2002",
    inferred: true,
    source: "https://www.abs-cbn.com/sports/basketball/2025/6/12/filoil-briones-stars-as-up-regains-winning-ways-vs-feu-1913",
  },
  {
    ids: ["UST|C. Akowe"],
    date: "2005-12-05",
    label: "December 5, 2005",
    inferred: true,
    source: "https://tiebreakertimes.com.ph/tbt/nuns-rising-star-akowe-celebrates-18th-birthday-with-winning-performance",
  },
  {
    ids: ["UP|C. Gonzales"],
    date: "2000-06-27",
    label: "June 27, 2000",
    reported: true,
    source: "https://scoutbasketball.com/player/cyril-gonzales",
  },
  {
    ids: ["ADMU|D. Adili"],
    date: "2005-04-14",
    label: "April 14, 2005",
    reported: true,
    source: "https://www.pep.ph/peptionary/192658/chukwuemeka-divine-adili-a738-20260619-lfrm",
  },
  {
    ids: ["ADU|E. Medina", "ADU|J. Medina"],
    date: "2006-02-21",
    label: "February 21, 2006",
    source: "https://www.fiba.basketball/en/players/365706-john-earl-medina",
  },
  {
    ids: ["UST|G. Robinson"],
    date: "2001-09-23",
    label: "September 23, 2001",
    reported: true,
    source: "https://www.facebook.com/gwapogibasketballzone/posts/816367994075952/",
  },
  {
    ids: ["UST|I. Lazarte"],
    date: "2001-06-15",
    label: "June 15, 2001",
    reported: true,
    source: "https://www.facebook.com/gwapogibasketballzone/posts/1081698164209599/",
  },
  {
    ids: ["ADU|J. Colonia"],
    date: "1999-02-23",
    label: "February 23, 1999",
    source: "https://www.fiba.basketball/en/players/216460-jed-cedrick-colonia",
  },
  {
    ids: ["ADMU|J. Obasa"],
    date: "1999-04-14",
    label: "April 14, 1999",
    reported: true,
    source: "https://basketball.asia-basket.com/player/Joseph-Obasa/742374",
  },
  {
    ids: ["UP|J. Coronel"],
    date: "2004-03-24",
    label: "March 24, 2004",
    source: "https://www.fiba.basketball/en/players/322002-joshua-caleb-coronel",
  },
  {
    ids: ["UP|D. Ududo"],
    date: "2004-06-16",
    label: "June 16, 2004",
    source: "https://www.aubl.com/zh/players/kingsleyonyedikachiududo",
  },
  {
    ids: ["DLSU|K. Sardon"],
    date: "2008-01-21",
    label: "January 21, 2008",
    source: "https://www.fiba.basketball/en/players/416415-kyle-nino-sardon",
  },
  {
    ids: ["UST|K. Magdangal"],
    date: "2004-08-06",
    label: "August 6, 2004",
    reported: true,
    source: "https://www.facebook.com/gwapogibasketballzone/posts/751770003869085/",
  },
  {
    ids: ["UST|L. Jumawan"],
    date: "2004-04-16",
    label: "April 16, 2004",
    source: "https://nsudemons.com/sports/mens-basketball/roster/landyn-jumawan/10239",
  },
  {
    ids: ["FEU|L. Gonzales"],
    date: "1998-12-19",
    label: "December 19, 1998",
    reported: true,
    source: "https://basketball.realgm.com/player/Ljay-Gonzales/GameLogs/259499",
  },
  {
    ids: ["UE|L. Villegas"],
    date: "1997-09-05",
    label: "September 5, 1997",
    reported: true,
    source: "https://basketball.realgm.com/player/Luis-Villegas/GameLogs/224226",
  },
  {
    ids: ["FEU|M. Burgos"],
    date: "2006-11-06",
    label: "November 6, 2006",
    source: "https://www.fiba.basketball/en/players/364431-marc-daniel-javier-burgos",
  },
  {
    ids: ["ADMU|M. Daves"],
    date: "1999-02-12",
    label: "February 12, 1999",
    reported: true,
    source: "https://basketball.realgm.com/player/Matthew-Daves/Summary/224236",
  },
  {
    ids: ["UST|M. Tounkara"],
    date: "2003-06-30",
    label: "June 30, 2003",
    source: "https://www.fiba.basketball/en/players/268408-hinda-madu-dit-mohamed-tounkara",
  },
  {
    ids: ["UP|Q. Millora-Brown"],
    date: "2000-08-09",
    label: "August 9, 2000",
    source: "https://www.fiba.basketball/en/players/386297-quentin-millora-brown",
  },
  {
    ids: ["UST|R. Yongco"],
    label: "July 1997",
    reported: true,
    source: "https://qa.philstar.com/sports/2015/01/31/1418614/st-jude-star-shows-way-pcyaa",
  },
  {
    ids: ["NU|S. Ildefonso"],
    date: "1997-09-30",
    label: "September 30, 1997",
    source: "https://www.easl.basketball/cn/players/shaunildefonso",
  },
  {
    ids: ["UST|V. Ventulan"],
    date: "2000-01-26",
    label: "January 26, 2000",
    source: "https://avemariagyrenes.com/sports/mens-basketball/roster/vince-ventulan/5844",
  },
  {
    ids: ["FEU|C. Cabonilas"],
    date: "2006-06-05",
    label: "June 5, 2006",
    source: "https://www.fiba.basketball/en/players/364432-wilhalm-lawrence-superales-cabonilas",
  },
];

function playerBirthDetails(id) {
  if (isJuniors()) return null;
  return PLAYER_BIRTH_DETAILS.find(({ ids }) => ids.includes(id)) || basketballZoneBirth(id);
}

function playerBirthField(birth) {
  if (!birth) return "";
  const label = birth.date
    ? `<time datetime="${esc(birth.date)}">${esc(birth.label)}</time>`
    : esc(birth.label);
  const sourceNote = birth.inferred ? " (inferred from reports)" : birth.reported ? " (reported)" : "";
  return `<div><dt>${birth.date ? "Birthday" : "Birth information"}:</dt><dd>
    <a href="${esc(birth.source)}">${label}</a>${sourceNote}
  </dd></div>`;
}

const birthDateFormat = new Intl.DateTimeFormat("en-US", {
  dateStyle: "long",
  timeZone: "UTC",
});

function basketballZoneBirth(id) {
  const entry = BASKETBALL_ZONE_BIRTHDAYS.find(([ids]) => ids.includes(id));
  if (!entry) return null;
  const [, date, postId] = entry;
  return {
    date,
    label: birthDateFormat.format(new Date(date)),
    reported: true,
    source: `https://www.facebook.com/gwapogibasketballzone/posts/${postId}/`,
  };
}

const UAAP_ELIGIBILITY_WINDOW_EXCEPTIONS = {
  84: { opening: "2022-03-26", end: "2022-06-05" },
  85: { opening: "2022-10-01", end: "2023-05-27" },
};

const SEASON_84_AGE_EXEMPTION = {
  cutoff: "2022-05-31",
  maxAge: 26,
  source: "https://feuadvocate.net/uaap-talk-2-highlights-new-guidelines-on-maximum-allowable-benefits-age-limit/",
};

function uaapEligibilityWindow(season) {
  const openingYear = 2023 + (season - 86);
  return UAAP_ELIGIBILITY_WINDOW_EXCEPTIONS[season] || {
    opening: `${openingYear}-09-01`,
    end: `${openingYear + 1}-05-31`,
  };
}

function uaapAgeOn(birthday, day) {
  return Number(day.slice(0, 4)) - Number(birthday.slice(0, 4))
    - Number(day.slice(5) < birthday.slice(5));
}

function uaapAgeWindow(season, birthday) {
  const { opening, end } = uaapEligibilityWindow(season);
  return { openingAge: uaapAgeOn(birthday, opening), endAge: uaapAgeOn(birthday, end) };
}

function remainingUaapSeasons(id, profile, rows, seasons, birthday) {
  const active = seasons[0].meta.season;
  const history = new Map(rows.map((row) => [row.season, row]));
  const played = new Set();
  const deductions = new Map();
  let cap = 5;
  let final = Infinity;
  for (const data of seasons) {
    const season = data.meta.season;
    const profiles = data.player_profiles || {};
    const matchingNames = profile?.full_name
      ? Object.keys(profiles).filter((key) => profiles[key].full_name === profile.full_name) : [];
    const row = history.get(season);
    const playerId = season === active ? id
      : profile?.history_ids?.[season] || (matchingNames.length === 1 ? matchingNames[0] : row?.id);
    const entry = profiles[playerId];
    if ((row?.competed && (!row.id || row.id === playerId)) || Object.values(data.stages).some(({ players }) =>
      players.some((player) => player.id === playerId && player.gp > 0))) played.add(season);
    if (!entry) continue;
    for (const playedSeason of entry.competition_seasons || []) played.add(playedSeason);
    for (const [year, transfer] of Object.entries(entry.transfer_deductions || {})) {
      deductions.set(Number(year), transfer.deducted);
    }
    cap = Math.min(cap, entry.eligibility_limit ?? 5);
    final = Math.min(final, entry.final_eligible_season?.season ?? Infinity);
    if (entry.one_and_done_source || entry.year === "One-and-done") final = Math.min(final, season);
  }
  // Season 83 (2020–21) was canceled and cannot consume a playing year.
  const playedCount = [...played].filter((season) => season !== 83 && season <= active).length;
  if (playedCount >= 5) return null;
  const deducted = [...deductions].reduce((sum, [season, count]) => sum + (season <= active ? count : 0), 0);
  let remaining = 0;
  for (let season = active + 1; remaining < cap - playedCount - deducted && season <= final; season++) {
    if (uaapAgeWindow(season, birthday).endAge > 25) break;
    remaining++;
  }
  return remaining;
}

function playerUaapAgeFields(birthday, season) {
  if (!birthday) return "";
  const { openingAge, endAge } = uaapAgeWindow(season, birthday);
  const { opening, end } = uaapEligibilityWindow(season);
  const from = birthDateFormat.format(new Date(opening));
  const through = birthDateFormat.format(new Date(end));
  let ageNote = endAge > 25 ? `Above the age limit by ${esc(through)}` : "";
  if (season === 84 && endAge > 25) {
    const { cutoff, maxAge, source } = SEASON_84_AGE_EXEMPTION;
    const cutoffLabel = birthDateFormat.format(new Date(cutoff));
    ageNote = uaapAgeOn(birthday, cutoff) <= maxAge
      ? `May qualify for the <a href="${esc(source)}">Season 84 pandemic age exemption</a> (2019–20 enrollment and a playing year remaining required)`
      : `Above the <a href="${esc(source)}">Season 84 pandemic age limit</a> by ${esc(cutoffLabel)}`;
  }
  return `<div><dt>Tournament age:</dt><dd title="Season window from ${esc(from)} through ${esc(through)}">${openingAge === endAge ? openingAge : `${openingAge}–${endAge}`}
    ${ageNote ? ` · ${ageNote}` : ""}</dd></div>
    <div><dt>Projected eligibility:</dt><dd id="player-age-eligibility"
      title="Based on documented appearances and eligibility limits. Players must be 25 or younger through the last day of each season’s eligibility window.">Checking season history…</dd></div>`;
}

function playerGameLogMarkup(id, team) {
  const logs = playerSeasonGameLog({ id, team, shortName: id.split("|")[1] }, DATA,
    (stage) => gameInStage({ stage }, current.stage));
  const shooting = (game, made, attempted) => game[made] == null || game[attempted] == null
    ? "—" : `${game[made]}-${game[attempted]}`;
  const cols = [
    { key: "date", label: "Date", left: true },
    { key: "round", label: "Round", left: true },
    { key: "opp", label: "Opp", left: true, render: (g) => teamLink(g.opp) },
    { key: "result", label: "Result / Box score", left: true, render: (g) =>
      boxScoreLink(g.game_id, g.result, g.result[0] === "W", `Game vs. ${g.opp}`) },
    { key: "status", label: "Status", left: true, render: playerGameStatus },
    { key: "min", label: "MIN", render: (g) => g.seconds == null ? num(g.min) : formatTime(g.seconds) },
    ...CAREER_COUNT_STATS.map(([key, label]) => ({ key, label })),
    { key: "fg", label: "FG", render: (g) => shooting(g, "fgm", "fga") },
    { key: "3p", label: "3P", render: (g) => shooting(g, "fg3m", "fg3a") },
    { key: "ft", label: "FT", render: (g) => shooting(g, "ftm", "fta") },
    { key: "pm", label: "+/-", render: (g) => signed(g.pm).replace(".0", "") },
  ];
  return `<h2>Game log · ${stageLabel(current.stage)}</h2>
    ${table("log", cols, logs, { sortable: false, empty: "No completed team games in this stage." })}`;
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
  const birth = playerBirthDetails(id);
  const birthField = playerBirthField(birth);
  const finalEligibleSeason = profile?.final_eligible_season;
  const playedSeasons = profile?.competition_seasons?.filter((season) => season <= DATA.meta.season).length;
  const history = DATA.meta.season >= (isNcaa() ? 100 : FIRST_PLAYER_HISTORY_SEASON) ? `
    <h2>Season history</h2>
    <p class="muted small">Regular-season averages and shooting percentages. Timeline year includes documented sit-out years. Season played counts years with game appearances when the full history is known.</p>
    <div id="player-season-history" aria-busy="true"><p class="muted small">Loading season history…</p></div>
    <section aria-labelledby="player-opponent-heading">
      <h2 id="player-opponent-heading">Stat Against Team</h2>
      <div id="player-opponent-stats" aria-busy="true"><p class="muted small">Loading opponent statistics…</p></div>
    </section>` : "";
  const header = `
    <section class="card player-profile" data-team="${esc(p.team)}" aria-labelledby="player-name">
      ${teamLogo(p.team, "player-watermark")}
      <div class="player-head">
        ${p.jersey ? `<span class="player-number">#${esc(p.jersey)}</span>` : ""}
        <div class="player-identity">
          <h1 id="player-name">${esc(fullName(p))}${p.fsa ? ' <span class="badge">FSA</span>' : ""}</h1>
          <a class="player-team" href="${href("team/" + p.team)}">${esc(teamName(p.team))}</a>
        </div>
      </div>
      ${isNcaa() || isJuniors() ? (birthField ? `<dl class="player-details">${birthField}</dl>` : "") : `<dl class="player-details">
        <div><dt>Height:</dt><dd id="player-height">${profile?.height_source && profile.height
          ? `<a href="${esc(profile.height_source)}">${esc(formatPlayerHeight(profile.height))}</a>`
          : esc(formatPlayerHeight(profile?.height))}</dd></div>
        <div><dt>Year:</dt><dd id="player-class-year">${esc(year || "Unconfirmed")}</dd></div>
        ${birthField}
        ${playerUaapAgeFields(birth?.date, DATA.meta.season)}
        ${profile?.career_status ? `<div><dt>Status:</dt><dd><a href="${esc(profile.career_status.source)}">${esc(profile.career_status.label)}</a></dd></div>` : ""}
        ${playedSeasons ? `<div><dt>UAAP seasons played:</dt><dd>${playedSeasons}</dd></div>` : ""}
        ${profile?.one_and_done_source ? `<div><dt>UAAP eligibility:</dt><dd><a href="${esc(profile.one_and_done_source)}">One-and-done</a></dd></div>` : ""}
        ${finalEligibleSeason ? `<div><dt>UAAP eligibility:</dt><dd><a href="${esc(finalEligibleSeason.source)}">${esc(finalEligibleSeason.label)} · Season ${esc(finalEligibleSeason.season)} is his ${finalEligibleSeason.season > DATA.meta.season ? "expected " : ""}final playing year</a></dd></div>` : ""}
        ${transferEligibilityFields(eligibility)}
      </dl>${eligibility ? `<p class="note">${eligibility.detail ? esc(eligibility.detail) + " " : ""}<a href="${esc(eligibility.source)}">Eligibility source</a>${eligibility.limit_source ? ` · <a href="${esc(eligibility.limit_source)}">Original eligibility limit</a>` : ""}</p>` : ""}`}
      ${history ? '<section id="player-profile-awards" aria-labelledby="player-awards-title" hidden></section>' : ""}
    </section>`;

  if (!isNcaa() && !splits.length) {
    const status = uaapRosterStatus(p.id);
    return `${header}
      <p class="muted">${status.label !== "Unverified" ? rosterStatusMarkup(status) + ". " : ""}No appearances recorded in the ${seasonName()} box scores.${boxScoreArchive
        ? ` ${esc(boxScoreCoverage(DATA, p.team))}.` : ""}</p>
      ${profile?.note ? `<p class="muted">${esc(profile.note)}</p>` : ""}
      ${history}
      ${playerGameLogMarkup(id, p.team)}`;
  }
  if (!splits.length) {
    return `${header}
      <p><strong>DNP</strong> · No appearances recorded in the ${seasonName()} box scores on this site.</p>
      ${profile.note ? `<p class="muted">${esc(profile.note)}</p>` : ""}
      ${history}
      ${playerGameLogMarkup(id, p.team)}`;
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

  return `${header}
    ${history}
    <h2>Averages by round</h2>
    ${boxScoreArchive ? `<p class="muted small">${esc(boxScoreCoverage(DATA, p.team))}. Averages use the available box scores.</p>` : ""}
    ${table("splits", splitCols, splits, { sortable: false })}
    ${!boxScoreArchive || splits.some((row) => Object.keys(row.ranks || {}).length)
      ? `<p class="note">#n under each number is his league rank for that round. Ranks use the qualifying minimums.</p>` : ""}
    ${playerGameLogMarkup(id, p.team)}`;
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
    ${rosterEligibilityLegend()}
    ${table("roster", playerCols({ showTeam: false, showEligibility: true }), roster, { defaultKey: "pts", scrollLabel: "Roster stats" })}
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
  add(A.dpoy, "Defensive Player of the Year"); add(A.mip, "Most Improved Player");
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
    case "awards": return arg ? AWARD_HISTORY[awardHistoryKey(arg)] || "Award history" : "Awards";
    case "mvp": return "Awards";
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
  const fallback = page === "awards" && current.parts[1] ? ["awards"] : BACK_FALLBACK[page];
  if (!fallback) return "";
  const target = trail[trail.length - 2];
  const url = target ? href(target.path, target.stage, target.season) : href(fallback.join("/"));
  return `<a class="back-btn" href="${url}">${icon("back")}<span>Back to <strong>${esc(target?.label || routeLabel(fallback))}</strong></span></a>`;
}

// ---------- seasons ----------

function loadUaapRosterReview() {
  if (!uaapRosterReviewRequest) {
    uaapRosterReviewRequest = fetch("data/uaap-reserve-review.json")
      .then((response) => response.ok ? response.json() : {})
      .catch(() => ({}));
  }
  return uaapRosterReviewRequest;
}

function loadSeason(season) {
  if (!seasonCache[season]) {
    const info = SEASONS.find((x) => x.season === season);
    seasonCache[season] = fetch(`data/${info.file}?v=${Date.now()}`, { cache: "no-store" })
      .then((r) => { if (!r.ok) throw new Error(`${info.file}: HTTP ${r.status}`); return r.json(); })
      .then(async (data) => {
        if (!data.meta.league || data.meta.league === "UAAP") {
          const review = await loadUaapRosterReview();
          data.roster_review = review[season];
        }
        return data;
      })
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
    const name = `${league} ${division}`;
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
    if (page === "players" && !arg && requestedHash === location.hash) {
      await loadPlayerYearHistory(seasonData);
    }
    const previous = ["awards", "mvp"].includes(page) && !arg && seasonData.meta.league === "NCAA"
      ? previousNcaaSeason(seasonData) : undefined;
    const baseline = previous ? await loadSeason(previous.season).catch(() => undefined) : undefined;
    const awardArchive = page === "awards" && arg ? await loadPlayerHistorySeasons(seasonData) : undefined;
    if (requestedHash !== location.hash) return;
    ncaaAwardBaseline = baseline;
    if (awardArchive) awardHistoryArchive = awardArchive;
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
  if (page === "player" && SEASONS.some((entry) => entry.season === season && entry.league === DATA.meta.league
    && entry.division === DATA.meta.division)) {
    const currentUrl = location.hash;
    const selected = DATA;
    const requestedId = decodeURIComponent(arg);
    const id = selected.player_aliases?.[requestedId] || requestedId;
    const { seasons } = await loadPlayerHistorySeasons(selected);
    if (location.hash !== currentUrl || document.getElementById("season-select").value !== season) return;
    const row = playerHistoryRows(id, selected.player_profiles?.[id], seasons)
      .find((row) => (row.seasonKey || String(row.season)) === season);
    if (row?.id) path = "player/" + encodeURIComponent(row.id);
  }
  location.hash = href(path, current.stage, season);
}

function render() {
  current = parseHash();
  trackTrail();
  const [page, arg, secondArg] = current.parts;
  const showStages = !["predictor", "game", "coach", "career-coverage", "extra-games", "archive", "awards", "mvp"].includes(page) &&
    !(page === "player" && isLimited() && !DATA.meta.box_score_archive && DATA.published_roster) &&
    !(page === "players" && (arg === "roster" || arg === "birthdays"));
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
    case "awards": html = arg ? pageAwardHistory(arg) : pageAwards(); break;
    case "mvp": html = pageAwards(); break;
    case "players": html = arg === "birthdays" && !isNcaa() ? pageMissingBirthdays()
      : arg === "roster" && DATA.published_roster ? pagePlayersLimited() : pagePlayers(); break;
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
  if (page === "awards" && arg) bindAwardHistoryFilter();
  if (page === "career-coverage" && !isNcaa()) bindCareerCoverage();
  if (page === "players" && arg === "birthdays" && !isNcaa()) bindMissingBirthdays();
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
