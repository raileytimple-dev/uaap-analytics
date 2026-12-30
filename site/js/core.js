// App state, formatting helpers, player/team labels, URL helpers and the sortable table.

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
  // Season 80 head coaches: the coaches at the season launch (BusinessWorld, bworldonline.com/?p=43088; Ateneo's
  // deputy Sandy Arespacochaga stood in for Tab Baldwin) and Tempo (Adamson's Franz Pumaren).
  80: {
    ADMU: { name: "Tab Baldwin" },
    ADU: { name: "Franz Pumaren" },
    DLSU: { name: "Aldin Ayo" },
    FEU: { name: "Olsen Racela" },
    NU: { name: "Jamike Jarin" },
    UE: { name: "Derrick Pumaren" },
    UP: { name: "Bo Perasol" },
    UST: { name: "Boy Sablan" },
  },
  // Season 81 head coaches: Philstar, "UAAP hoops set for Season 81" (Sept. 3, 2018), and Inquirer on Ayo (UST) and
  // Louie Gonzalez (La Salle); Joe Silva was UE's new coach.
  81: {
    ADMU: { name: "Tab Baldwin" },
    ADU: { name: "Franz Pumaren" },
    DLSU: { name: "Louie Gonzalez" },
    FEU: { name: "Olsen Racela" },
    NU: { name: "Jamike Jarin" },
    UE: { name: "Joe Silva" },
    UP: { name: "Bo Perasol" },
    UST: { name: "Aldin Ayo" },
  },
  // Season 82 head coaches as listed by the UAAP (Wikipedia, UAAP Season 82 basketball tournaments, "Coaches").
  // La Salle's Jermaine Byrd and UE's Lawrence Chongson were recognized as active consultants.
  82: {
    ADMU: { name: "Tab Baldwin" },
    ADU: { name: "Franz Pumaren" },
    DLSU: { name: "Gian Nazario", consultant: "Jermaine Byrd" },
    FEU: { name: "Olsen Racela" },
    NU: { name: "Jamike Jarin" },
    UE: { name: "Bong Tan", consultant: "Lawrence Chongson", note: "Replaced Joe Silva, who resigned the day before the opener." },
    UP: { name: "Bo Perasol" },
    UST: { name: "Aldin Ayo" },
  },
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
const seasonLabel = (season, league = DATA?.meta.league || "UAAP") => {
  const number = Number(season);
  const start = number + 1937;
  return `Season ${season}${league === "UAAP" && number >= 57 && number <= 89 ? ` (${start}–${start + 1})` : ""}`;
};
const seasonName = () => isNcaa() ? `NCAA ${seasonLabel(DATA.meta.season)}${isJuniors() ? " Juniors" : ""}` : seasonLabel(DATA.meta.season);
// The four leagues: "UAAP Men's", "UAAP Juniors", "NCAA Men's", "NCAA Juniors", and the ending of each league's own files
// (data/goat-ncaa.json; no ending for the UAAP men). Takes a season's meta or a seasons.json entry; same rule in scripts/leagues.py.
const leagueTitle = (x = DATA.meta) => `${x.league || "UAAP"} ${x.division === "Juniors'" ? "Juniors" : "Men's"}`;
const leagueSlug = (x = DATA.meta) => (x.league === "NCAA" ? "-ncaa" : x.division === "Juniors'" ? "-uaap" : "")
  + (x.division === "Juniors'" ? "-juniors" : "");
const leagueFiles = new Map(); // file name -> request
function loadLeagueFile(name, entry) {
  const file = `${name}${leagueSlug(entry)}.json`;
  if (!leagueFiles.has(file)) {
    leagueFiles.set(file, fetch(`data/${file}`, { cache: "no-cache" })
      .then((r) => { if (!r.ok) throw new Error(`${file}: HTTP ${r.status}`); return r.json(); })
      .catch((error) => { leagueFiles.delete(file); throw error; }));
  }
  return leagueFiles.get(file);
}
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
  const short = /^(?:\p{L}{1,2}\.\s*)+/u.test(display) ? display
    : /^(?:\p{L}{1,2}\.\s*)+/u.test(canonicalShort || "") ? canonicalShort : null;
  if (!short) return abbreviatePlayerName(display || name);
  const full = data?.player_profiles?.[canonicalId]?.full_name;
  return full ? full[0] + short.slice(1) : short;
}
const playerLabel = (p) => p.id ? playerDisplayName(p.id, p.player || p.full_name || p.name)
  : abbreviatePlayerName(p.full_name || p.player || p.name);
const playerLink = (p) => `<a href="${href("player/" + encodeURIComponent(p.id))}" title="${esc(playerFullName(p))}">${esc(playerLabel(p))}</a>`
  + (p.fsa ? '<span class="badge" title="Foreign Student-Athlete">FSA</span>' : "") + archiveRookieBadge(p);
const icon = (name, cls = "") => `<svg class="icon${cls ? " " + cls : ""}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const teamLogoUrl = (code) => `assets/team-logos/${esc(code.toLowerCase())}.png`;
const teamLogo = (code, className = "team-logo") =>
  `<img class="${className}" src="${teamLogoUrl(code)}" alt="" decoding="async">`;

function teamLink(code, { full = false, season = current.season } = {}) {
  if (!Object.hasOwn(DATA.teams, code)) return esc(code);
  const name = teamName(code);
  return `<a class="team-label${full ? " team-label-full" : ""}" data-team="${esc(code)}"
    href="${href("team/" + code, current.stage, season)}"${full ? "" : ` title="${esc(name)}" aria-label="${esc(code + " · " + name)}"`}>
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
    render: (r) => (fmt ? fmt(r[key]) : num(r[key], d)) + (rank ? rankTag(playerStatRanks(r)[key]) : ""),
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
