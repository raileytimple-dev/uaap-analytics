// RAInalytics search: answers plain-English questions about UAAP and NCAA basketball.
//
// Everything runs in the browser. data/search-index.json (season rows, games, standings) loads with the
// home and answer pages; data/search-games.json (every player game and team game) loads only when a
// question needs game-level data. Both are built by scripts/build_search_index.py. A question is read in passes:
//   1. scope   - league, division, season ("NCAA 101", "UAAP juniors", "2024", "all time") and stage
//                ("regular season", "1st round", "playoffs", "semifinals", "Finals")
//   2. mode    - single game ("in a game", "career high"), averages ("per game"), totals ("in history")
//   3. subject - players (fuzzy name match), teams (names, nicknames, codes), a stat, or a shooting split
//   4. intent  - leaders, game highs, career totals, splits, team records, a player's line, player vs player,
//                team vs team, standings, champions
// and the answer is a one-sentence summary plus a table, like StatMuse.

let SEARCH = null;          // the parsed index, once loaded
let searchIndexRequest;
let GAMES = null;           // the game-level index (player and team games), loaded on demand
let gameIndexRequest;

const STAT_DEFS = {
  pts: { phrase: "scoring", label: "points", short: "PPG", total: "pts_total", words: ["points", "point", "ppg", "pts", "scoring", "scorer", "scorers", "scored", "score"] },
  reb: { phrase: "rebounding", label: "rebounds", short: "RPG", total: "reb_total", words: ["rebounds", "rebound", "rpg", "reb", "boards", "rebounding", "rebounder", "rebounders"] },
  ast: { phrase: "assists", label: "assists", short: "APG", total: "ast_total", words: ["assists", "assist", "apg", "ast", "dimes", "passer", "passers", "playmaker"] },
  stl: { phrase: "steals", label: "steals", short: "SPG", words: ["steals", "steal", "spg", "stl"] },
  blk: { phrase: "blocks", label: "blocks", short: "BPG", words: ["blocks", "block", "bpg", "blk", "swats", "blocked"] },
  tov: { phrase: "turnovers", label: "turnovers", short: "TOV", words: ["turnovers", "turnover", "tov"], lowerIsBetter: true },
  ast_to: { phrase: "assist-to-turnover ratio", label: "assist-to-turnover ratio", short: "AST/TO", ratio: true,
    words: ["assist to turnover ratio", "assists to turnover ratio", "assist-to-turnover ratio", "assists-to-turnover ratio",
      "assist turnover ratio", "assists turnover ratio", "assist to turnover", "assists to turnover", "assists to turnovers",
      "assist-to-turnover", "assist to turnovers", "ast/to", "ast/tov", "ast to", "ast-to", "a/to", "a/t", "ato", "assist ratio"] },
  pf: { phrase: "fouls", label: "fouls", short: "PF", words: ["fouls", "foul", "personal fouls", "personal foul", "pf", "fouler", "foulers", "fouled"], lowerIsBetter: true },
  min: { phrase: "minutes", label: "minutes", short: "MPG", words: ["minutes", "mpg", "min"] },
  fg_pct: { phrase: "field goal percentage", label: "field goal percentage", short: "FG%", pct: true, words: ["fg%", "field goal percentage", "field goal %", "fg pct", "field goal"] },
  fg3_pct: { phrase: "three-point percentage", label: "three-point percentage", short: "3P%", pct: true, words: ["3p%", "3pt%", "3pt percentage", "three point percentage", "three-point percentage", "3 point percentage", "3pt pct", "three point %"] },
  fg3m: { phrase: "threes made", label: "threes made", short: "3PM", total: "fg3m_total", words: ["threes", "three pointers", "three-pointers", "3s", "3pm", "triples", "3 pointers", "treys",
    "threes made", "three pointers made", "three-pointers made", "3 pointers made", "3pt made", "3pts made", "3pt fgm", "made threes"] },
  fgm: { phrase: "field goals made", label: "field goals made", short: "FGM", total: "fgm_total", words: ["field goals made", "field goal made",
    "field goals", "made field goals", "fg made", "fgm", "buckets", "made shots"] },
  fga: { phrase: "field goal attempts", label: "field goal attempts", short: "FGA", total: "fga_total", words: ["field goal attempts",
    "field goals attempted", "fg attempts", "fga", "shot attempts", "shots attempted"] },
  fg3a: { phrase: "three-point attempts", label: "three-point attempts", short: "3PA", total: "fg3a_total", words: ["three point attempts",
    "three-point attempts", "3 point attempts", "3pt attempts", "threes attempted", "3pa", "three pointers attempted"] },
  ftm: { phrase: "free throws made", label: "free throws made", short: "FTM", total: "ftm_total", words: ["free throws made", "free throw made",
    "made free throws", "ft made", "ftm"] },
  fta: { phrase: "free throw attempts", label: "free throw attempts", short: "FTA", total: "fta_total", words: ["free throw attempts",
    "free throws attempted", "ft attempts", "fta", "trips to the line"] },
  ft_pct: { phrase: "free throw percentage", label: "free throw percentage", short: "FT%", pct: true, words: ["ft%", "free throw percentage", "free throw %", "ft pct", "free throws", "free throw"] },
  plus_minus: { phrase: "plus-minus", label: "plus-minus", short: "+/-", words: ["plus minus", "plus-minus", "+/-"] },
  rating: { phrase: "Statistical Points", label: "rating", short: "SP", words: ["sp", "statistical points", "pav", "player average value", "mvp race", "rating", "efficiency", "mvp ladder"] },
};

// School names, nicknames and common short forms. Codes match DATA.teams; juniors' teams share their school's code.
const TEAM_ALIASES = {
  ADMU: ["ateneo", "admu", "blue eagles", "eagles", "blue eaglets", "eaglets"],
  ADU: ["adamson", "adu", "soaring falcons", "falcons", "baby falcons"],
  DLSU: ["la salle", "lasalle", "dlsu", "green archers", "archers", "dlsz", "junior archers", "zobel"],
  FEU: ["feu", "far eastern", "tamaraws", "tams", "baby tamaraws", "feu-d", "feu diliman"],
  NU: ["nu", "national university", "bulldogs", "bullpups", "nuns", "nu nazareth"],
  UE: ["ue", "university of the east", "red warriors", "warriors", "junior warriors"],
  UP: ["up", "up diliman", "fighting maroons", "maroons", "university of the philippines", "upis"],
  UST: ["ust", "santo tomas", "growling tigers", "tigers", "tiger cubs", "uste"],
  AU: ["arellano", "au", "chiefs", "braves"],
  CSB: ["benilde", "csb", "blazers", "st benilde", "saint benilde", "greenies", "lsgh"],
  CSJL: ["letran", "csjl", "knights", "squires"],
  EAC: ["eac", "emilio aguinaldo", "generals", "brigadiers"],
  JRU: ["jru", "jose rizal", "heavy bombers", "bombers", "light bombers"],
  LPU: ["lyceum", "lpu", "pirates", "junior pirates"],
  MU: ["mapua", "mu", "cardinals", "red robins", "malayan"],
  SBU: ["san beda", "sbu", "red lions", "red cubs"],
  SSCR: ["san sebastian", "sscr", "stags", "staglets"],
  UPHSD: ["perpetual", "uphsd", "altas", "junior altas", "perps"],
};

const NCAA_TEAMS = new Set(["AU", "CSB", "CSJL", "EAC", "JRU", "LPU", "MU", "SBU", "SSCR", "UPHSD"]);

const STOP_WORDS = new Set(("who what which whos who's the a an in of for on at to did does do is are was were be been has have had " +
  "most more top best leader leaders led lead leads leading highest high per game games average averaged averages avg " +
  "stats stat statistics line numbers how many much me show tell give find get list his her their this that these those " +
  "with by from about player players team teams season seasons szn year league ever all time alltime history historical " +
  "career careers so far currently current latest last now vs versus against and or compare compared comparison between " +
  "record records standing standings won win wins winner winners champion champions championship championships title titles " +
  "least fewest lowest worst bottom consecutive straight streak streaks row atleast without zero while playing made pt pts rebs asts fgm ftm fga fta 3pt 3pts threept treys trey fg ft min mins minute minutes figures digit digits double longest committed commited commit commits gp appearances appeared appearance number men mens men's division leaderboard rank ranked ranking rankings uaap ncaa juniors junior " +
  "jrs boys high school hs total totals overall head h2h matchup matchups each other one two three playing played play i " +
  "rookie rookies roy freshman mythical five finals final four playoff playoffs round rounds elimination fsa foreign local locals " +
  "guard guards forward forwards center centers big bigs good great better who's whose many " +
  "recorded record during single scored scoring club split splits shooting shooter shooters efficient efficiency squad squads " +
  "postseason semis semifinal semifinals elims regular in-game career-high highs offense defense defensive offensive allowed " +
  "margin blowout blowouts biggest largest leagues every any everyone across " +
  "double doubles double-double double-doubles triple triples triple-double triple-doubles quadruple quadruple-double " +
  "quintuple quintuple-double quintuple-doubles " +
  "performance performances night nights least plus more better ever").split(" "));

const normalizeText = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .toLowerCase().replace(/[’‘]/g, "'").replace(/[^a-z0-9%+/'.\- ]+/g, " ").replace(/\s+/g, " ").trim();

function loadSearchIndex() {
  if (SEARCH) return Promise.resolve(SEARCH);
  searchIndexRequest ||= fetch(`data/search-index.json?v=${Date.now()}`, { cache: "no-store" })
    .then((r) => { if (!r.ok) throw new Error(`search-index.json: HTTP ${r.status}`); return r.json(); })
    .then((raw) => (SEARCH = prepareSearchIndex(raw)))
    .catch((error) => { searchIndexRequest = undefined; throw error; });
  return searchIndexRequest;
}

function loadGameIndex() {
  if (GAMES) return Promise.resolve(GAMES);
  gameIndexRequest ||= loadSearchIndex()
    .then(() => fetch(`data/search-games.json?v=${Date.now()}`, { cache: "no-store" }))
    .then((r) => { if (!r.ok) throw new Error(`search-games.json: HTTP ${r.status}`); return r.json(); })
    .then((raw) => (GAMES = prepareGameIndex(raw, SEARCH)))
    .catch((error) => { gameIndexRequest = undefined; throw error; });
  return gameIndexRequest;
}

// Load whatever a question needs before the answer page renders.
async function prepareAnswer(question) {
  await loadSearchIndex();
  if (question && !GAMES && GAME_INTENTS.has(parseQuestion(question).intent)) await loadGameIndex();
}

function prepareGameIndex(raw, search) {
  const rowsOf = ({ fields, rows }) => rows.map((row) => Object.fromEntries(fields.map((f, i) => [f, row[i]])));
  const ids = rowsOf(raw.ids);
  const gameOf = new Map(search.games.map((g) => [`${g.season}|${g.game_id}`, g]));
  const attach = (row) => {
    const game = gameOf.get(`${row.season}|${row.game_id}`);
    return { ...row, meta: search.seasonByKey.get(row.season), game, stage: game?.stage, round: game?.round || "" };
  };
  const appearances = rowsOf(raw.appearances).map((row) => {
    const who = ids[row.pid];
    const person = search.personById.get(who.person);
    return { ...attach(row), person: who.person, id: who.id, name: person?.name || who.name, rookie: who.rookie };
  });
  const teamGames = rowsOf(raw.team_games).map((row) => ({ ...attach(row), margin: row.pts - row.opp_pts }));
  // points by quarter (Season 79-81 sheets and Season 87-89 play-by-play), joined to the player's appearance
  const byGame = new Map(appearances.map((r) => [`${r.season}|${r.game_id}|${r.person}`, r]));
  const quarters = raw.quarters ? rowsOf(raw.quarters).map((row) => {
    const who = ids[row.pid];
    const person = who.person;
    const seen = byGame.get(`${row.season}|${row.game_id}|${person}`);
    return seen ? { ...seen, q1: row.q1, q2: row.q2, q3: row.q3, q4: row.q4, ot: row.ot } : null;
  }).filter(Boolean) : [];
  return { appearances, teamGames, quarters };
}

function prepareSearchIndex(raw) {
  const rowsOf = ({ fields, rows }) => rows.map((row) => Object.fromEntries(fields.map((f, i) => [f, row[i]])));
  const seasons = raw.seasons;
  const seasonByKey = new Map(seasons.map((s) => [s.key, s]));
  const players = rowsOf(raw.players).map((p) => ({ ...p, meta: seasonByKey.get(p.season),
    ast_to: p.tov_total > 0 && p.ast_total != null ? p.ast_total / p.tov_total : null }));
  const people = new Map();
  for (const p of players) {
    if (!people.has(p.person)) people.set(p.person, { id: p.person, rows: [], tokens: new Set(), names: new Set() });
    const person = people.get(p.person);
    person.rows.push(p);
    person.names.add(p.name);
    for (const token of normalizeText(p.name).split(" ")) if (token.length > 1 && !/\.$/.test(token)) person.tokens.add(token);
  }
  for (const person of people.values()) {
    person.rows.sort((a, b) => seasonOrder(b.meta) - seasonOrder(a.meta));
    person.latest = person.rows[0];
    person.name = person.latest.name; // the newest season's spelling; every variant still matches
    person.surname = normalizeText(person.name).split(" ").filter((t) => !/^(jr|sr|ii|iii|iv)\.?$/.test(t)).at(-1);
  }
  for (const row of raw.reserve?.rows || []) { // on a roster, in no box score (Seasons 84, 85, 89 list their reserves)
    const person = people.get(row[0]);
    if (person) (person.reserve ||= []).push({ season: row[1], team: row[2] });
  }
  const aliasList = Object.entries(TEAM_ALIASES).flatMap(([code, names]) => names.map((name) => [normalizeText(name), code]))
    .sort((a, b) => b[0].length - a[0].length);
  return {
    seasons, seasonByKey, players, people: [...people.values()], personById: people,
    teams: raw.teams, aliasList,
    games: rowsOf(raw.games), standings: rowsOf(raw.standings),
  };
}

// Newer seasons sort first; UAAP and NCAA numbers are both in calendar order.
const seasonOrder = (meta) => (meta.league === "NCAA" ? meta.number - 13 : meta.number);
const groupOf = (meta) => `${meta.league}|${meta.division}`;
const seasonsIn = (league, division) => SEARCH.seasons.filter((s) => s.league === league && s.division === division)
  .sort((a, b) => b.number - a.number);
const leagueName = (meta) => meta.league === "NCAA"
  ? `NCAA ${meta.division === "Juniors'" ? "Juniors" : "Men's"}` : meta.division === "Juniors'" ? "UAAP Juniors" : "UAAP";
const seasonTitle = (meta) => `${leagueName(meta)} Season ${meta.number}`;
const searchTeamName = (code, key) => SEARCH.teams[key]?.[code] || Object.values(SEARCH.teams).find((t) => t[code])?.[code] || code;
const askUrl = (q) => `#/ask?season=${encodeURIComponent(current.season)}&stage=season&q=${encodeURIComponent(q)}`;

// ---------- reading the question ----------

// ---------- stat lines: "20 points 20 rebounds", "20-20", "30-point games", "triple-double" ----------

const LINE_KEYS = ["pts", "reb", "ast", "stl", "blk", "fg3m"];
const LINE_WORDS = {
  pts: ["points", "point", "pts", "pt", "ppg"],
  reb: ["rebounds", "rebound", "rebs", "reb", "rbs", "boards", "rpg"],
  ast: ["assists", "assist", "asts", "ast", "dimes", "apg"],
  stl: ["steals", "steal", "stls", "stl", "spg"],
  blk: ["blocks", "block", "blks", "blk", "swats", "bpg"],
  fg3m: ["threes", "three pointers", "three-pointers", "triples", "treys"],
};
const LINE_NOUN = { pts: "points", reb: "rebounds", ast: "assists", stl: "steals", blk: "blocks", fg3m: "threes" };
const DOUBLE_NAMES = { 2: "double-double", 3: "triple-double", 4: "quadruple-double", 5: "quintuple-double" };
const DOUBLE_WORDS = { double: 2, triple: 3, quadruple: 4, quintuple: 5 };
const DOUBLE_RE = /\b(double|triple|quadruple|quintuple)[- ]?doubles?\b/;
// "4x4": 4+ in at least four of points, rebounds, assists, steals and blocks; "5x5": 5+ in all five
const MULTI_RE = /(?:^|\s)(\d{1,2})\s*(?:x|by)\s*([2-5])(?=s?(?:[\s,.!?]|$))/;
// A double-double count with its per-stat minimum: { doubles, each } (each 10 for a double-double), or null.
function parseMulti(t) {
  const dbl = DOUBLE_RE.exec(t);
  if (dbl) return { doubles: DOUBLE_WORDS[dbl[1]], each: 10, match: dbl[0] };
  const mx = MULTI_RE.exec(t);
  if (mx && Number(mx[1]) >= 1 && Number(mx[1]) <= 30) return { doubles: Number(mx[2]), each: Number(mx[1]), match: mx[0] };
  return null;
}
// "triple-double", "4x4" (a 10x3 is a triple-double)
const multiName = (x) => (x.each ?? 10) === 10 ? DOUBLE_NAMES[x.doubles] : `${x.each}x${x.doubles}`;
const multiDetail = (x) => (x.each ?? 10) === 10 ? "" : ` (${x.each}+ in ${x.doubles === 5 ? "all five of" : `${x.doubles} of`} points, rebounds, assists, steals and blocks)`;
const multiCount = (row, x) => DOUBLE_KEYS.filter((k) => (row[k] ?? 0) >= (x.each ?? 10)).length;
const DOUBLE_KEYS = ["pts", "reb", "ast", "stl", "blk"];

// A stat line in the question: minimums per stat and/or a double-double count, or null. Season numbers, years,
// "top 10" and shooting splits are removed first so their numbers are not read as minimums.
function parseStatLine(text) {
  let t = ` ${text} `
    .replace(/\b(?:season|szn|s)\s*\d{2,3}\b|\b\d{2,3}(?:st|nd|rd|th)\s+season\b|\b(?:uaap|ncaa)\s+\d{2,3}\b|\b(?:19[89]\d|20[0-3]\d)\b/g, " ")
    .replace(/\b\d{2}\s*[-/ ]\s*\d{2}\s*[-/ ]\s*\d{2,3}\b/g, " ")
    .replace(/\b(?:top|last|first|past|over)\s+\d+\b/g, " ")
    // "5 3-pointers" counts threes; "3 point percentage" is not a stat line
    .replace(/(^|\s)3[- ]?(?:pointers?|ptrs?|pm|s)(?=\s|$)/g, "$1threes").replace(/(^|\s)3[- ]?(?:point|pt)\b/g, "$1three-point");
  const multi = parseMulti(t);
  if (multi) t = t.replace(multi.match, " ");
  const minimums = {};
  for (const key of LINE_KEYS) {
    const words = LINE_WORDS[key].map((w) => w.replace(/[-]/g, "\\-")).join("|");
    const re = new RegExp(`(?:^|\\s)(?:at least\\s+)?(\\d{1,3})\\s*(?:\\+|or more|plus|or better)?\\s*-?\\s*(?:${words})(?=[\\s,.!]|$)`, "g");
    for (const m of t.matchAll(re)) {
      const n = Number(m[1]);
      if (n >= 1 && n <= 150) minimums[key] = Math.max(minimums[key] || 0, n);
    }
  }
  // "20-20", "30/10", "20 20 game": points and rebounds
  if (!Object.keys(minimums).length) {
    const pair = /(?:^|\s)(\d{2})\s*(?:[-/]|-?\s*and\s*-?)\s*(\d{2})(?=\s|$)/.exec(t)
      || /(?:^|\s)(\d{2})\s+(\d{2})\s+(?:games?|club|performances?|nights?)\b/.exec(t);
    if (pair && Number(pair[1]) >= 10 && Number(pair[1]) <= 70 && Number(pair[2]) >= 10 && Number(pair[2]) <= 40) {
      minimums.pts = Number(pair[1]); minimums.reb = Number(pair[2]);
    }
  }
  const doubles = multi?.doubles || 0, each = multi?.each ?? 10;
  return Object.keys(minimums).length || doubles ? { minimums, doubles, each } : null;
}

// The stats a row is judged on: the minimums asked for, plus its 10+ categories for a double-double question.
const lineKeys = (line, row = null) => {
  const keys = LINE_KEYS.filter((k) => line.minimums[k] != null);
  if (line.doubles) for (const k of DOUBLE_KEYS) if (!keys.includes(k) && (!row || row[k] >= (line.each ?? 10))) keys.push(k);
  return keys;
};
const meetsLine = (row, line) => Object.entries(line.minimums).every(([k, n]) => (row[k] ?? -1) >= n)
  && (!line.doubles || multiCount(row, line) >= line.doubles);
function lineText(line) {
  const parts = LINE_KEYS.filter((k) => line.minimums[k] != null).map((k) => `${line.minimums[k]}+ ${LINE_NOUN[k]}`);
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}` : parts[0] || "";
  if (line.doubles) return `a ${multiName(line)}${multiDetail(line)}${list ? ` with ${list}` : ""}`;
  return `a game with ${list}`;
}

// ---------- season averages: "players who average 15 5 5", "20 and 10", "4+ stocks", "10+3+3, 15+5+5" ----------

const AVG_KEYS = ["pts", "reb", "ast", "stl", "blk", "stocks", "fg3m", "min"];
const AVG_ORDER = ["pts", "reb", "ast", "stl", "blk"];  // bare numbers: "20 5 and 5" is points, rebounds, assists
const AVG_WORDS = { ...LINE_WORDS, stocks: ["stocks", "stock"], min: ["minutes", "minute", "mins", "min", "mpg"],
  fg3m: [...LINE_WORDS.fg3m, "3pm", "3s"] };
const AVG_NOUN = { ...LINE_NOUN, stocks: "stocks", min: "minutes" };
const avgValue = (row, key) => (key === "stocks" ? (row.stl == null || row.blk == null ? null : row.stl + row.blk) : row[key]);

// Each line a question asks for, as per-game minimums, or null. Commas separate lines only when a part repeats
// a stat or is its own run of bare numbers ("10 + 3 + 3, 15 + 5 + 5"); "15 ppg, 5 rpg, 5 apg" is one line.
function parseAverageLines(question) {
  const t = ` ${String(question || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9+/'.,&\- ]+/g, " ").replace(/\s+/g, " ")} `
    .replace(/\b(?:season|szn|s)\s*\d{2,3}\b|\b\d{2,3}(?:st|nd|rd|th)\s+season\b|\b(?:uaap|ncaa)\s+\d{2,3}\b|\b(?:19[89]\d|20[0-3]\d)\b/g, " ")
    .replace(/\b(?:top|last|first|past)\s+\d+\b/g, " ")
    .replace(/(^|\s)3[- ]?(?:pointers?|ptrs?|s)(?=\s|$)/g, "$1threes");
  const phrases = AVG_KEYS.flatMap((key) => AVG_WORDS[key].map((w) => [w, key])).sort((a, b) => b[0].length - a[0].length);
  const wordRe = new RegExp(String.raw`(\d{1,2}(?:\.\d)?)\s*(?:\+|or more|plus|or better)?\s*-?\s*(${phrases.map(([w]) => w.replace(/[-]/g, "\\-")).join("|")})(?=[\s,.!)]|$)`, "g");
  const keyOf = new Map(phrases);
  const lines = [];
  let current = null;
  for (const part of t.split(/[,;]|\s(?:or|then|vs)\s/)) {
    const worded = {};
    for (const m of part.matchAll(wordRe)) worded[keyOf.get(m[2])] = Number(m[1]);
    if (Object.keys(worded).length) {
      if (current && !Object.keys(worded).some((k) => k in current)) Object.assign(current, worded);
      else { if (current) lines.push(current); current = worded; }
      continue;
    }
    const numbers = [...part.matchAll(/(?<![\w.])(\d{1,2}(?:\.\d)?)(?![\w.])/g)].map((m) => Number(m[1]));
    if (numbers.length >= 2 && numbers.length <= 5) {
      if (current) lines.push(current);
      current = null;
      lines.push(Object.fromEntries(numbers.map((n, i) => [AVG_ORDER[i], n])));
    }
  }
  if (current) lines.push(current);
  return lines.filter((line) => Object.values(line).every((n) => n > 0)).length ? lines.filter((line) => Object.values(line).every((n) => n > 0)) : null;
}

function avgLineText(line, { short = false } = {}) {
  const keys = AVG_KEYS.filter((k) => line[k] != null);
  if (short) return keys.map((k) => `${line[k]} ${statLabel(k === "stocks" ? "stocks" : k)}`).join(" · ");
  const parts = keys.map((k) => `${line[k]}+ ${AVG_NOUN[k]}`);
  return parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}` : parts[0];
}

// ---------- streaks: "most consecutive games with 10+ points", "...with no turnovers while playing 10+ min" ----------

// Words for each stat a streak can test, longest first when matched.
const STREAK_WORDS = {
  fgm: ["field goals made", "field goal made", "made field goals", "made field goal", "fg made", "fgm", "field goals", "field goal",
    "made shots", "made shot", "buckets", "bucket", "fg"],
  // "3pt", "3 pointers", "3s", "3pm" are rewritten to "threept" first, so their 3 is never read as a count
  fg3m: ["threept made", "threept", "three pointers made", "three-pointers made", "three pointer made", "threes made", "three made",
    "three pointers", "three-pointers", "three pointer", "three-pointer", "threes", "three", "triples", "treys", "trey"],
  ftm: ["free throws made", "free throw made", "made free throws", "made free throw", "ft made", "ftm", "free throws", "free throw", "ft"],
  fga: ["field goal attempts", "field goals attempted", "fga", "shot attempts"],
  fta: ["free throw attempts", "free throws attempted", "fta"],
  pts: ["points", "point", "pts", "pt"],
  reb: ["rebounds", "rebound", "rebs", "reb", "boards", "board"],
  ast: ["assists", "assist", "asts", "ast", "dimes", "dime"],
  stl: ["steals", "steal", "stls", "stl"],
  blk: ["blocks", "block", "blks", "blk"],
  tov: ["turnovers", "turnover", "tovs", "tov", "tos"],
  pf: ["personal fouls", "fouls", "foul", "pf"],
  min: ["minutes", "minute", "mins", "min"],
};
const STREAK_NOUN = { fgm: ["field goal made", "field goals made"], fg3m: ["three made", "threes made"], ftm: ["free throw made", "free throws made"],
  fga: ["field goal attempt", "field goal attempts"], fta: ["free throw attempt", "free throw attempts"], pts: ["point", "points"],
  reb: ["rebound", "rebounds"], ast: ["assist", "assists"], stl: ["steal", "steals"], blk: ["block", "blocks"], tov: ["turnover", "turnovers"],
  pf: ["foul", "fouls"], min: ["minutes", "minutes"] };
const STREAK_PHRASES = Object.entries(STREAK_WORDS).flatMap(([key, words]) => words.map((w) => [w, key])).sort((a, b) => b[0].length - a[0].length);
const STREAK_RE = new RegExp(String.raw`(?:\b(at ?least|minimum of|min of|more than|over)\s+)?(?:(\d+(?:\s*(?:,|and|or|&)\s*\d+)*)|\b(a|an|one|no|zero|any|without(?:\s+(?:a|an|any))?)\b)?\s*(\+|or more|plus)?\s*(?:of\s+)?(?<![a-z])(${STREAK_PHRASES.map(([w]) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})(?![a-z0-9])`, "g");
const STREAK_KEY = new Map(STREAK_PHRASES);

// The streak a question asks for: { conds: [{ key, min } | { key, max }], doubles, thresholds: { key, values } | null,
// played } or null. `played` (no stat named) is a run of games played without missing one.
function parseStreak(question) {
  const text = ` ${String(question || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9%+/'.,&\- ]+/g, " ").replace(/\s+/g, " ")} `
    .replace(/\b(?:season|szn|s)\s*\d{2,3}\b/g, " ").replace(/\b(19[89]\d|20[0-3]\d)\b/g, " ")
    .replace(/\b(top|last|first|past)\s+\d+\b/g, " ")
    .replace(/\b3\s*-?\s*(?:pts?|points?|pointers?|pm|s)\b(?:\s*(?:fg|fgs|shots?|field goals?))?/g, " threept ")
    .replace(/\bthreept\s+(?:fg\s+)?made\b/g, " threept made ")
    // "scoring in double figures", "double-digit rebounds": 10+
    .replace(/\bdouble[- ]?(?:figures?|digits?)(?:\s+(?:in\s+)?(rebounds?|rebs|assists?|asts|points?|pts|steals?|blocks?))?/g, (m, w) => ` 10 ${w || "points"} `);
  if (!/\b(consecutive|straight|in a row|streaks?|row)\b/.test(text)) return null;
  const conds = [];
  let thresholds = null;
  const multiLine = parseMulti(text);
  const doubles = multiLine?.doubles || 0, each = multiLine?.each ?? 10;
  const scan = doubles ? text.replace(multiLine.match, " ") : text;
  for (const m of scan.matchAll(STREAK_RE)) {
    const [, bound, numbers, word, , phrase] = m;
    const key = STREAK_KEY.get(phrase);
    if (key === "fg3m" && phrase === "three" && /^\s*(?:straight|consecutive|games?)\b/.test(scan.slice(m.index + m[0].length))) continue; // "three straight games"
    const values = numbers ? numbers.split(/\s*(?:,|and|or|&)\s*/).map(Number) : [];
    const more = /more than|over/.test(bound || "") ? 1 : 0;
    let cond;
    if (/^(no|zero|without)/.test(word || "") || (values.length === 1 && values[0] === 0)) cond = { key, max: 0 };
    else if (values.length) cond = { key, min: values[0] + more };
    else if (word) cond = { key, min: 1 };
    else {
      const last = conds.at(-1); // "at least an FGM, 3PT made and free throw made": the quantity carries over
      cond = last ? { key, ...(last.max != null ? { max: last.max } : { min: last.min }) } : { key, min: 1 };
    }
    const seen = conds.find((c) => c.key === key);
    if (seen) { // "10 pts, 15 pts, 20 pts": the same stat again is another threshold
      if (cond.min != null && seen.min != null) (seen.values ||= [seen.min]).push(cond.min);
    } else conds.push({ ...cond, values: values.length > 1 ? values.map((v) => v + more) : undefined });
  }
  const multi = conds.find((c) => c.values?.length > 1);
  if (multi) thresholds = { key: multi.key, values: [...new Set(multi.values)].sort((a, b) => a - b) };
  for (const c of conds) delete c.values;
  const played = !conds.length && !doubles;
  if (played && !/\b(games?|appearances?)\b/.test(text)) return null;
  return { conds, doubles, each, thresholds, played };
}

const streakNoun = (key, n) => STREAK_NOUN[key][n === 1 ? 0 : 1];
function streakText(streak) {
  if (streak.played) return "games played";
  const parts = streak.conds.map((c) => (c.max != null ? `no ${streakNoun(c.key, 2)}` : `${c.min}+ ${streakNoun(c.key, c.min)}`));
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}` : parts[0] || "";
  if (streak.doubles) return `${multiName(streak)}s${multiDetail(streak)}${list ? ` with ${list}` : ""}`;
  return `games with ${list}`;
}
const meetsStreak = (row, streak) => streak.conds.every((c) => (c.max != null ? (row[c.key] ?? 0) <= c.max : (row[c.key] ?? -1) >= c.min))
  && (!streak.doubles || multiCount(row, streak) >= streak.doubles);

function parseQuestion(question) {
  const text = ` ${normalizeText(question)} `;
  const q = { text, raw: question, stat: null, perGame: true, ascending: false, teams: [], people: [],
    league: null, division: null, seasonNumber: null, allTime: false, intent: null };

  if (/\b(ncaa)\b/.test(text)) q.league = "NCAA";
  if (/\buaap\b/.test(text)) q.league = "UAAP";
  if (/\b(juniors?|jrs|boys|high school|hs|u19)\b/.test(text)) q.division = "Juniors'";
  if (/\b(all[ -]?time|ever|history|historically|in a season|single season)\b/.test(text)) q.allTime = true;
  if (/\b(total|totals|how many)\b/.test(text)) q.perGame = false;
  if (/\b(least|fewest|lowest|worst|bottom)\b/.test(text)) q.ascending = true;

  // stage: Finals, semifinals, playoffs, rounds or the regular season
  if (/\bfinal four\b|\bf4\b|\bplayoffs?\b|\bpost-?season\b/.test(text)) q.stage = "playoffs";
  if (/\bsemi-?finals?\b|\bsemis\b/.test(text)) q.stage = "semifinals";
  if (/\bfinals\b|\bchampionship series\b|\bthe final\b/.test(text.replace(/final four/g, ""))) q.stage = "finals";
  if (/\b(first|1st) round\b/.test(text)) q.stage = "r1";
  if (/\b(second|2nd) round\b/.test(text)) q.stage = "r2";
  if (/\bregular season\b|\belims?\b|\belimination(s| round)?\b/.test(text)) q.stage = "regular";

  // mode: a single game, per-game averages, or totals across a career
  q.perGameWords = /\b(per game|ppg|rpg|apg|spg|bpg|mpg|average|averages|averaged|averaging|avg)\b/.test(text);
  q.seasonWords = /\b(in a season|single season|single-season|one season|season high)\b/.test(text);
  // "in a game", "in a Finals game", "single playoff game", "career high", ...
  if (/\b(?:a|one|single|in)\s+(?:(?:finals?|semi-?finals?|playoffs?|final four|elimination|regular[- ]season|1st[- ]round|2nd[- ]round)\s+)?game\b|\bsingle-game\b|\bcareer[ -]highs?\b|\bgame[ -]highs?\b|\b(?:highest|best) games?\b/.test(text)) q.mode = "game";
  else if (/\b(career|careers|tenure|history|historically|all[ -]?time|ever|in total)\b/.test(text) && !q.perGameWords && !q.seasonWords) q.mode = "career";
  q.allLeagues = /\b(all leagues|every league|any league|across leagues|everyone|whole tournament|all tournaments)\b/.test(text);
  q.teamMode = /\b(team|teams|squad|squads|offense|defense|defensive|offensive|allowed|margin|blowouts?|biggest win|largest win)\b/.test(text);

  q.streak = parseStreak(question); // "most consecutive games with 10+ points"
  // shooting splits: "50 40 90", "40-40-80", "50/40/90 club", "best shooting split"
  // ("Season 79 20-20" is a season and a points-rebounds pair, not 79/20/20)
  const split = /\b(\d{2})\s*[-/ ]\s*(\d{2})\s*[-/ ]\s*(\d{2,3})\b/.exec(text.replace(/\b(?:season|szn|s)\s*\d{2,3}\b/g, " "));
  if (q.streak) { /* "5, 10, 15, 20 rebounds in a row" are thresholds */ }
  else if (split && Number(split[1]) <= 100 && Number(split[2]) <= 100 && Number(split[3]) <= 100 && !/\bseason\s*\d/.test(split[0])) {
    q.split = [Number(split[1]), Number(split[2]), Number(split[3])];
  } else if (/\b(shooting splits?|best shooters?|best shooting|shooting efficiency|most efficient shooters?)\b/.test(text)) {
    q.split = [0, 0, 0];
  }

  const seasonText = q.split && split ? text.replace(split[0], " ") : text; // a shooting split's numbers are not a season
  const season = /\b(?:season|szn|s)\s*(\d{2,3})\b/.exec(seasonText) || /\b(\d{2,3})(?:st|nd|rd|th)\s+season\b/.exec(seasonText)
    || /\b(?:uaap|ncaa)\s+(\d{2,3})\b/.exec(seasonText);
  const year = /\b(19[89]\d|20[0-3]\d)\b/.exec(seasonText);
  if (season) q.seasonNumber = Number(season[1]);
  else if (year) q.year = Number(year[1]);
  if (q.seasonNumber >= 90 && !q.league) q.league = "NCAA";

  let rest = text;
  // stats: longest phrases first so "three point percentage" beats "point"
  const statPhrases = Object.entries(STAT_DEFS).flatMap(([key, def]) => def.words.map((w) => [w, key]))
    .sort((a, b) => b[0].length - a[0].length);
  for (const [phrase, key] of statPhrases) {
    const pattern = new RegExp(`(^|\\s)${phrase.replace(/[.*+?^${}()|[\]\\%/]/g, "\\$&")}(?=\\s|$)`);
    if (pattern.test(rest)) { q.stat ||= key; rest = rest.replace(pattern, " "); }
  }
  if (!q.stat && /\b(mvp|best player|most valuable)\b/.test(rest)) q.stat = "rating";

  // teams: names and nicknames ("up" only counts as a word on its own)
  const found = [];
  for (const [alias, code] of SEARCH.aliasList) {
    const pattern = new RegExp(`(^|\\s)${alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=\\s|$)`, "g");
    const at = rest.search(pattern);
    if (at >= 0) {
      found.push([at, code]);
      rest = rest.replace(pattern, (match) => " ".repeat(match.length)); // keep positions for later aliases
    }
  }
  for (const [, code] of found.sort((x, y) => x[0] - y[0])) if (!q.teams.includes(code)) q.teams.push(code);
  if (!q.league && q.teams.length) {
    q.league = NCAA_TEAMS.has(q.teams[0]) ? "NCAA" : "UAAP";
  }

  // players: split "x vs y" style questions into one name per side
  const sides = rest.split(/\s(?:vs\.?|versus|against|and|or|compared to|compare|with)\s/);
  for (const side of sides) {
    const person = matchPerson(side, q);
    if (person && !q.people.includes(person)) q.people.push(person);
  }
  if (!q.league && q.people.length) q.league = q.people[0].latest.meta.league;
  if (!q.division && q.people.length) q.division = q.people[0].latest.meta.division;

  q.scope = resolveScope(q);
  // season averages: "players who average 15 5 5", "20 and 10 in a season", "4+ stocks" (a "20/10/10" is not a shooting split)
  if (q.split && q.perGameWords && q.split[2] < 30) q.split = null;
  q.avgLines = !q.split && !q.teamMode && !q.streak && q.mode !== "game" && (q.perGameWords || q.seasonWords) ? parseAverageLines(question) : null;
  q.line = q.split || q.teamMode ? null : parseStatLine(text);
  // "most games played", "Alarcon games played", "how many games did Alarcon play" (not games won)
  q.gamesPlayed = !q.line && !q.split && !q.teamMode && !/\b(won|wins?|winning|lost|loss|losses)\b/.test(text)
    && /\b(games? played|played (?:in )?(?:the )?(?:most|fewest) games|games? appeared|appearances|gp|(?:most|fewest|career|total) games|how many games|number of games)\b/.test(text);
  const gameStage = q.stage && q.stage !== "regular";
  // winning percentage of players ("highest winning percentage in their UAAP career, minimum 10 games", "Cagulangan win loss record")
  q.winPct = !q.line && !q.split && !q.teamMode && !q.streak && q.people.length <= 1
    && /\b(?:(?:winning|win|loss|losing)\s+(?:percentage|pct|rate|record|%)|win[- ]loss|w-l|(?:best|worst)\s+record)\b/.test(text)
    && (q.people.length === 1 || /\b(?:players?|who|career|their|his|her|worst|best|highest|lowest)\b/.test(text));
  // stats the box scores do not carry: technical fouls and dunks
  q.unavailable = /\b(?:technical fouls?|techs?|techn fouls?|dunks?|slam dunks?)\b/.test(text) ? "dunks" : "";
  // a player's points in one quarter ("most points in the 3rd quarter", "points by quarter", "Juan Gomez De Liano 4th quarter points")
  const quarterWord = text.match(/\b(1st|2nd|3rd|4th|first|second|third|fourth)\s+(?:quarter|qtr|period)\b|\bquarter\s*([1-4])\b/);
  q.quarterPoints = !q.unavailable && !q.teamMode && !q.split && !q.line
    && (quarterWord || /\bby quarter\b|\bper quarter\b|\beach quarter\b|\bquarter splits?\b/.test(text)) && /\b(?:points?|pts|ppg|scor\w*|buckets?|averag\w*)\b/.test(text);
  q.quarterAverage = /\b(?:averag\w*|avg|ppg|per game|splits?)\b/.test(text)
    || (q.people.length === 1 && /\b(?:per quarter|by quarter|each quarter)\b/.test(text));
  // "most points in the 4th quarter total", "... in history", "... in a season": add each player's quarter points over many games
  q.quarterTotal = /\b(?:totals?|career|history|all[- ]time|overall|combined|tenure|altogether|in a season|per season|by season|each season|season totals?)\b/.test(text) && !/\b(?:in a game|single game|one game)\b/.test(text);
  q.quarterBySeason = /\b(?:in a season|per season|by season|each season|season totals?)\b/.test(text);
  q.quarterNo = quarterWord ? ({ "1st": 1, first: 1, "2nd": 2, second: 2, "3rd": 3, third: 3, "4th": 4, fourth: 4 }[quarterWord[1]] || Number(quarterWord[2])) : 0;
  // Career length: "played 5+ years", "5 or more seasons", "spent 3+ years in the UAAP"
  q.careerYears = null;
  const careerYearsMatch = text.match(/\b(?:played|spent|in|for)\s+(\d+)\+?\s*(?:years?|seasons?|szns?)\b/i);
  if (careerYearsMatch && !q.people.length && !q.stat) {
    const num = parseInt(careerYearsMatch[1]);
    if (num >= 1 && num <= 15) {
      q.careerYears = num;
      q.careerExact = !/\+|\b(?:or more|at least|plus)\b/.test(text) && !/\b(?:at least|over|more than)\s+\d/.test(text);
    }
  }
  // "most SP accumulated", "total SP in history", "career SP", "Quiambao accumulated SP": SP summed over games, split by round
  q.spTotal = q.stat === "rating" && !q.teamMode && !q.split && !q.line && !q.streak && !q.quarterPoints
    && /\b(?:accumulat\w*|cumulative|totals?|combined|altogether|tenure|career|sum)\b/.test(text)
    && !/\b(?:per game|average|avg)\b/.test(text);
  q.spBySeason = /\b(?:in a season|per season|by season|each season|single[- ]season|season totals?)\b/.test(text);
  if (q.unavailable) q.intent = "unavailable";
  else if (q.spTotal) q.intent = "spTotals";
  else if (q.careerYears) q.intent = "careerLength";
  else if (q.quarterPoints) q.intent = "quarterPoints";
  else if (q.winPct) q.intent = "winPct";
  else if (q.streak && q.people.length <= 1 && !q.teamMode) q.intent = "streak";
  else if (/\b(won|winner|winners|champion|champions|championships?|titles?)\b/.test(text) && !q.people.length && !q.stat && !q.split && !q.line) q.intent = "champions";
  else if (q.split) q.intent = "splits";
  else if (q.avgLines && q.people.length <= 1) q.intent = "seasonLine";
  else if (q.line && q.people.length <= 1) q.intent = "statLine";
  else if (q.gamesPlayed && q.people.length <= 1) q.intent = "gamesPlayed";
  else if (q.people.length >= 2) q.intent = "compare";
  else if (q.people.length === 1) q.intent = q.mode === "game" ? "playerGames" : gameStage ? "playerStage"
    : q.stat && !["rating", "plus_minus"].includes(q.stat) && (q.mode === "career" || (!q.perGame && !q.scope.explicit)) ? "careerTotals" : "player";
  else if (q.teamMode && (q.stat || q.mode || /\b(scoring|offense|defense|allowed|margin|blowouts?|win)\b/.test(text))) q.intent = "teamStats";
  else if (q.teams.length >= 2) q.intent = "h2h";
  else if (/\b(standings?|table|rankings?|seed|seeds|seeding)\b/.test(text) && !q.stat) q.intent = "standings";
  else if (q.stat || q.mode === "game") {
    q.stat ||= "pts";
    q.intent = q.mode === "game" ? "gameHighs"
      : gameStage ? "stageStats"
      : (q.mode === "career" || (!q.perGame && !q.scope.explicit && !STAT_DEFS[q.stat].total)) && !["rating", "plus_minus"].includes(q.stat) ? "careerTotals"
      : "leaders";
  }
  else if (q.teams.length === 1) q.intent = q.mode === "game" ? "teamStats" : "team";
  else q.intent = "unknown";
  return q;
}

function nameTokens(text) {
  return normalizeText(text).split(" ").filter((t) => t.length > 1 && !STOP_WORDS.has(t) && !/^\d+$/.test(t)
    && !/^s\d+$/.test(t));
}

function editDistanceAtMostOne(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0, j = 0, edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++edits > 1) return false;
    if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; }
  }
  return edits + (a.length - i) + (b.length - j) <= 1;
}

function scorePerson(person, tokens) {
  let score = 0, surname = false;
  for (const t of tokens) {
    let best = 0;
    for (const name of person.tokens) {
      if (name === t) best = Math.max(best, 3);
      else if (t.length >= 3 && name.startsWith(t)) best = Math.max(best, 2);
      else if (t.length >= 5 && editDistanceAtMostOne(t, name)) best = Math.max(best, 1.5);
    }
    if (best && (t === person.surname || (t.length >= 3 && person.surname?.startsWith(t)) ||
      (t.length >= 5 && editDistanceAtMostOne(t, person.surname || "")))) surname = true;
    score += best;
  }
  return surname ? score + 1 : score / 2;
}

function matchPerson(text, q) {
  const tokens = nameTokens(text);
  if (!tokens.length) return null;
  const ranked = rankPeople(tokens, q);
  return ranked[0] && ranked[0].score >= 2.5 ? ranked[0].person : null; // 2.5 = a near-miss surname
}

function rankPeople(tokens, q = {}) {
  return SEARCH.people.map((person) => {
    let score = scorePerson(person, tokens);
    if (score > 0) {
      // prefer the league, team and season the question mentions, then recent players
      if (q.league && person.latest.meta.league === q.league) score += 0.5;
      if (q.teams?.some((code) => person.rows.some((r) => r.team === code))) score += 1;
      // "Pasaol season 81": Alvin (UE, Seasons 80-81), not Janrey (FEU, Season 89)
      if (q.seasonNumber && person.rows.some((r) => r.meta?.number === q.seasonNumber)) score += 1;
      else if (q.year && person.rows.some((r) => r.meta && [q.year - 1937, q.year - 1938, q.year - 1924, q.year - 1925].includes(r.meta.number))) score += 1;
      score += Math.min(person.rows.length, 4) * 0.05 + seasonOrder(person.latest.meta) / 10000;
    }
    return { person, score };
  }).filter((x) => x.score > 0).sort((a, b) => b.score - a.score);
}

function resolveScope(q) {
  const league = q.league || "UAAP";
  const division = q.division || "Men's";
  const group = seasonsIn(league, division);
  let seasons = group;
  if (q.seasonNumber) seasons = group.filter((s) => s.number === q.seasonNumber);
  else if (q.year) {
    const number = q.year - (league === "NCAA" ? 1924 : 1937);
    seasons = group.filter((s) => s.number === number || s.number === number - 1).slice(0, 1);
  }
  const latest = group.find((s) => s.has_players) || group[0];
  // "this season", "current season": the latest season with player stats
  const thisSeason = !q.seasonNumber && !q.year && /\b(this|current|latest) (season|year)\b/.test(q.text || "");
  if (thisSeason && latest) seasons = [latest];
  const explicit = Boolean(q.seasonNumber || q.year || (thisSeason && latest));
  return { league, division, seasons, explicit, latest };
}

// ---------- answers ----------

// Per-game values always show one decimal; ratings use the league's own precision (SP 3, PAV 2).
const fmtStat = (value, key, { total = false, meta = null } = {}) => value == null ? "—"
  : total || key === "gp" ? String(Math.round(value))
  : key === "rating" ? Number(value).toFixed(meta?.rating === "PAV" ? 2 : 3)
  : STAT_DEFS[key]?.pct ? `${Number(value).toFixed(1)}%`
  : STAT_DEFS[key]?.ratio ? Number(value).toFixed(2)
  : key === "plus_minus" ? (value > 0 ? "+" : "") + Number(value).toFixed(1)
  : Number(value).toFixed(1);
const statShort = (key, meta) => key === "rating" ? (meta?.rating || "SP") : STAT_DEFS[key].short;
const statValue = (row, key, perGame = true) => !perGame && STAT_DEFS[key]?.total ? row[STAT_DEFS[key].total] : row[key];
const ordinal = (n) => {
  const suffixes = ["th", "st", "nd", "rd"], v = n % 100;
  return n + (suffixes[(v - 20) % 10] || suffixes[v] || suffixes[0]);
};
const playerUrl = (row) => `#/player/${encodeURIComponent(row.id)}?season=${encodeURIComponent(row.season)}&stage=${row.stage === "playoffs" ? "playoffs" : "season"}`;
const searchTeamUrl = (code, key) => `#/team/${encodeURIComponent(code)}?season=${encodeURIComponent(key)}&stage=season`;

function teamChip(code, key, { full = false } = {}) {
  const name = searchTeamName(code, key);
  return `<a class="team-label${full ? " team-label-full" : ""}" data-team="${esc(code)}" href="${searchTeamUrl(code, key)}" title="${esc(name)}">
    ${teamLogo(code)}<span>${esc(full ? name : code)}</span></a>`;
}

function personLink(row, label = row.name) {
  return `<a href="${playerUrl(row)}">${esc(label)}</a>${row.fsa ? ' <span class="badge" title="Foreign Student-Athlete">FSA</span>' : ""}${row.rookie ? ROOKIE_BADGE : ""}`;
}

function rankIn(row, key, rows) {
  const def = STAT_DEFS[key];
  const pool = rows.filter((r) => qualifiedFor(r, key) && r[key] != null);
  if (!qualifiedFor(row, key) || row[key] == null) return null;
  const better = pool.filter((r) => (def.lowerIsBetter ? r[key] < row[key] : r[key] > row[key])).length;
  return better + 1;
}

// Regular-season rows only; Final Four-only rows (a season whose elimination box scores are missing) never enter leader boards or splits.
const seasonRows = (key) => SEARCH.players.filter((p) => p.season === key && p.stage !== "playoffs");
// Assist-to-turnover ratio needs this many assists (a season, one season's stage, or a career) and at least one turnover.
const RATIO_MINIMUM = { season: 30, stage: 10, career: 100 };
const ATTEMPTS = { fg_pct: "fga_total", fg3_pct: "fg3a_total", ft_pct: "fta_total" };
// Same rule as the site's leader boards: qualified by games, plus the season's attempt minimum for percentages.
function qualifiedFor(row, key) {
  if (!row.qualified) return false;
  if (key === "ast_to") return row.ast_to != null && (row.ast_total ?? 0) >= RATIO_MINIMUM.season;
  const minimum = row.meta?.min_attempts?.[key];
  return !ATTEMPTS[key] || minimum == null || (row[ATTEMPTS[key]] ?? 0) >= minimum;
}

const SEASON_COLUMNS = (meta, highlight) => [
  { key: "gp", label: "GP" },
  ...["pts", "reb", "ast", "stl", "blk"].map((key) => ({ key, label: { pts: "PTS", reb: "REB", ast: "AST", stl: "STL", blk: "BLK" }[key], render: (r) => fmtStat(r[key], key) })),
  { key: "fg_pct", label: "FG%", render: (r) => fmtStat(r.fg_pct, "fg_pct").replace("%", "") },
  { key: "fg3_pct", label: "3P%", render: (r) => fmtStat(r.fg3_pct, "fg3_pct").replace("%", "") },
  { key: "ft_pct", label: "FT%", render: (r) => fmtStat(r.ft_pct, "ft_pct").replace("%", "") },
  { key: "rating", label: meta?.rating || "SP", title: "Statistical Points (UAAP) or Player Average Value (NCAA)", render: (r) => fmtStat(r.rating, "rating", { meta: r.meta || meta }) },
].map((col) => (col.key === highlight ? { ...col, label: `<strong>${col.label}</strong>` } : col));

function answerCard({ headline, sub = "", team = null, seasonKey = null, body = "", links = [], related = [] }) {
  return `<article class="answer" ${team ? `data-team="${esc(team)}"` : ""}>
      <div class="answer-head">
        ${team ? teamLogo(team, "answer-logo") : `<span class="answer-mark" aria-hidden="true">${icon("search")}</span>`}
        <div>
          <p class="answer-headline">${headline}</p>
          ${sub ? `<p class="answer-sub">${sub}</p>` : ""}
        </div>
      </div>
      ${links.length ? `<div class="answer-links">${links.map(([url, label]) => `<a class="chip-link" href="${url}">${esc(label)}${icon("chevron-right", "chip-chevron")}</a>`).join("")}</div>` : ""}
    </article>
    ${body}
    ${related.length ? `<section class="related" aria-labelledby="related-title"><h2 id="related-title">Related questions</h2>
      <div class="ask-suggestions">${related.map((r) => `<a class="ask-chip" href="${askUrl(r)}">${esc(r)}</a>`).join("")}</div></section>` : ""}`;
}

// The top ten as ranked bars above the answer table. None for "fewest"/"lowest" questions, where the
// longest bar would not be the answer.
function answerBars(rows, ascending, label, { name, detail, value, display, parts = null, unit = "" }) {
  if (ascending) return "";
  return barListMarkup(rows.slice(0, 10).map((r) => ({ name: name(r), detail: detail(r), value: value(r), display: display(r),
    tipName: r.name, tipUnit: unit, parts: parts?.(r) || null })), label);
}

// A player total split by stage for stacked bars: [{ key, value, display }] from aggregate()'s stage sums.
// None when the question names a stage (every bar would be one color).
const stageParts = (q, key, format) => (q.stage ? null
  : (r) => BAR_PARTS.map(([stage]) => { const v = r.stages?.[stage]?.[key] ?? 0; return { key: stage, value: v, display: format(v) }; }));

function answerLeaders(q) {
  const { scope } = q;
  const key = q.stat;
  const def = STAT_DEFS[key];
  const ascending = q.ascending;
  const perGame = q.perGame || !def.total;
  const valueOf = (r) => statValue(r, key, perGame);
  const allTime = q.allTime && !scope.explicit;
  const seasons = allTime ? scope.seasons.filter((s) => s.has_players) : [scope.explicit ? scope.seasons[0] : scope.latest].filter(Boolean);
  if (!seasons.length || !seasons.some((s) => s.has_players)) return answerNoStats(q, seasons[0]);
  if (!allTime && seasons[0].stats_complete === false) {
    const [available, total] = seasons[0].coverage || [];
    return answerUnknown(q, `${seasonTitle(seasons[0])} has box scores for only ${available} of ${total} regular-season games, so it has no leaders. Its player pages show the games on file.`);
  }
  let rows = seasons.flatMap((s) => seasonRows(s.key)).filter((r) => qualifiedFor(r, key) && valueOf(r) != null);
  if (q.teams.length) rows = rows.filter((r) => q.teams.includes(r.team));
  rows.sort((a, b) => (ascending ? valueOf(a) - valueOf(b) : valueOf(b) - valueOf(a)));
  const top = rows.slice(0, allTime ? 25 : 15);
  if (!top.length) return answerUnknown(q, "No qualified players match that question.");
  const leader = top[0];
  const meta = seasons[0];
  const phrase = key === "rating" ? (meta.rating === "PAV" ? "Player Average Value" : "Statistical Points") : def.phrase;
  const where = allTime ? `in ${leagueName(meta)} since Season ${Math.min(...seasons.map((s) => s.number))}`
    : `in ${seasonTitle(meta)}`;
  const shown = (row) => `${fmtStat(valueOf(row), key, { total: !perGame, meta: row.meta })}${def.pct ? "" : " " + (perGame ? statShort(key, row.meta) : def.label)}`;
  const teamNote = q.teams.length ? ` for ${esc(searchTeamName(leader.team, leader.season))}` : "";
  const headline = allTime
    ? `${personLink(leader)} has the ${ascending ? "lowest" : def.lowerIsBetter ? "highest" : "best"} single-season ${esc(phrase)} mark${teamNote} ${esc(where)}: <strong>${shown(leader)}</strong> in Season ${leader.meta.number}.`
    : ascending
      ? `${personLink(leader)} had the ${def.pct || def.ratio || ["rating", "plus_minus", "min"].includes(key) ? "lowest" : "fewest"} ${esc(key === "rating" ? phrase : def.label)}${teamNote} in ${esc(seasonTitle(meta))}, ${def.pct ? "shooting" : perGame && !def.ratio ? "averaging" : "with"} <strong>${shown(leader)}</strong>.`
      : `${personLink(leader)} led ${esc(q.teams.length ? searchTeamName(leader.team, leader.season) : seasonTitle(meta))} in ${esc(phrase)}${q.teams.length ? ` in ${esc(seasonTitle(meta))}` : ""}, ${def.pct ? "shooting" : perGame && key !== "rating" && !def.ratio ? "averaging" : "with"} <strong>${shown(leader)}</strong>.`;
  const cols = [
    { key: "rank", label: "#", sort: false, render: (r, i) => i + 1 },
    { key: "name", label: "Player", left: true, sticky: true, render: (r) => personLink(r) },
    { key: "team", label: "Team", left: true, render: (r) => teamChip(r.team, r.season) },
    ...(allTime ? [{ key: "season", label: "Season", left: true, render: (r) => `S${r.meta.number}` }] : []),
    { key: "value", label: `<strong>${esc(perGame ? statShort(key, meta) : "Total")}</strong>`, render: (r) => `<strong>${fmtStat(valueOf(r), key, { total: !perGame, meta: r.meta })}</strong>` },
    ...(def.ratio ? [{ key: "ast", label: "AST", render: (r) => fmtStat(r.ast, "ast") }, { key: "tov", label: "TOV", render: (r) => fmtStat(r.tov, "tov") }] : []),
    ...SEASON_COLUMNS(meta).filter((c) => c.key !== key && !(def.ratio && c.key === "ast")),
  ];
  const others = ["pts", "reb", "ast", "rating"].filter((k) => k !== key).slice(0, 2);
  return answerCard({
    headline, team: leader.team, seasonKey: leader.season,
    sub: `${allTime ? "Best single seasons" : "Leaders"} among qualified players${q.teams.length ? ` on ${esc(q.teams.map((t) => searchTeamName(t, leader.season)).join(", "))}` : ""} · ${esc(leagueName(meta))}`,
    links: allTime ? [] : [...(def.ratio ? [] : [[`#/rankings/${key === "rating" ? "sp" : key}?season=${encodeURIComponent(meta.key)}&stage=season`, `Full ${def.label} ranking`]]),
      [`#/leaders?season=${encodeURIComponent(meta.key)}&stage=season`, `${leagueName(meta)} S${meta.number} leaders`]],
    body: answerBars(top, ascending, "Leaders", { name: (r) => personLink(r),
      detail: (r) => (allTime ? `${r.team} · S${r.meta.number}` : r.team), value: valueOf,
      display: (r) => fmtStat(valueOf(r), key, { total: !perGame, meta: r.meta }) })
      + table(`ask-leaders`, cols, top, { sortable: false, scrollLabel: "Leaders" }),
    related: [
      ...others.map((k) => `Most ${STAT_DEFS[k].label === "rating" ? "SP" : STAT_DEFS[k].label} ${leagueName(meta)} Season ${meta.number}`),
      `${leader.name} career stats`,
      allTime ? `Most ${def.label} ${leagueName(meta)} Season ${seasons[0].number}` : `Most ${def.label} in a season all time ${leagueName(meta)}`,
    ],
  });
}

// "Players who average 15 5 5 in a season": every qualified player-season that meets each line, best first.
function answerSeasonLine(q) {
  const { scope } = q;
  const person = q.people[0];
  const seasons = (scope.explicit ? scope.seasons : scope.seasons).filter((s) => s.has_players);
  if (!seasons.length) return answerNoStats(q, scope.seasons[0]);
  const skipped = seasons.filter((s) => s.stats_complete === false);
  if (scope.explicit && skipped.length === seasons.length) {
    const [available, total] = seasons[0].coverage || [];
    return answerUnknown(q, `${seasonTitle(seasons[0])} has box scores for only ${available} of ${total} regular-season games, so its averages do not qualify.`);
  }
  let pool = seasons.flatMap((s) => seasonRows(s.key)).filter((r) => qualifiedFor(r, "pts"));
  if (q.teams.length) pool = pool.filter((r) => q.teams.includes(r.team));
  if (person) pool = pool.filter((r) => r.person === person.id);
  const meta = seasons[0];
  const numbers = seasons.filter((s) => s.stats_complete !== false).map((s) => s.number);
  const where = scope.explicit ? `in ${seasonTitle(meta)}` : `in ${leagueName(meta)} Seasons ${numberRanges(numbers)}`;
  const forTeam = q.teams.length ? ` for ${searchTeamName(q.teams[0], meta.key)}` : "";
  const meets = (r, line) => Object.entries(line).every(([k, n]) => (avgValue(r, k) ?? -1) >= n);
  // best first: the line's first stat, then the rest in order
  const order = (line) => (a, b) => {
    for (const k of AVG_KEYS.filter((x) => line[x] != null)) if (avgValue(b, k) !== avgValue(a, k)) return avgValue(b, k) - avgValue(a, k);
    return 0;
  };
  const closeness = (r, line) => Math.min(...Object.entries(line).map(([k, n]) => (avgValue(r, k) ?? 0) / n));
  const cols = (line) => [
    { key: "rank", label: "#", render: (r, i) => i + 1 },
    ...(person ? [] : [{ key: "name", label: "Player", left: true, sticky: true, render: (r) => personLink(r) }]),
    { key: "team", label: "Team", left: true, render: (r) => teamChip(r.team, r.season) },
    { key: "season", label: "Season", left: true, render: (r) => `S${r.meta.number}` },
    { key: "gp", label: "GP" },
    ...["pts", "reb", "ast", "stl", "blk", ...(line.stocks != null ? ["stocks"] : []), ...(line.fg3m != null ? ["fg3m"] : []), ...(line.min != null ? ["min"] : [])]
      .map((k) => ({ key: k, label: line[k] != null ? `<strong>${esc(statLabel(k))}</strong>` : esc(statLabel(k)),
        render: (r) => (line[k] != null ? `<strong>${fmtStat(avgValue(r, k), k === "stocks" ? "pts" : k)}</strong>` : fmtStat(avgValue(r, k), k === "stocks" ? "pts" : k)) })),
    { key: "rating", label: meta.rating || "SP", render: (r) => fmtStat(r.rating, "rating", { meta: r.meta }) },
  ];
  const results = q.avgLines.map((line) => {
    const rows = pool.filter((r) => meets(r, line)).sort(order(line));
    const counts = new Map();
    for (const r of rows) counts.set(r.person, (counts.get(r.person) || 0) + 1);
    const most = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
    return { line, rows, most: most && most[1] > 1 ? { row: rows.find((r) => r.person === most[0]), n: most[1] } : null };
  });
  const sub = `Per-game averages over a full regular season · qualified players (the season's games rule)${q.stage && q.stage !== "regular" ? " · playoff averages are not included" : ""}`
    + `${skipped.length && !scope.explicit ? ` · Season${skipped.length > 1 ? "s" : ""} ${skipped.map((s) => s.number).join(", ")} left out (box scores incomplete)` : ""}`
    + `${!scope.explicit ? ` · seasons before ${Math.min(...seasons.map((s) => s.number))} have no box scores` : ""}`;
  const who = (r) => (person ? `S${r.meta.number}` : seasons.length === 1 ? personLink(r) : `${personLink(r)} (S${r.meta.number})`);
  const related = ["Players who average 20 and 10", "Players who average 15 5 5", "Players who average 2 steals and 2 blocks",
    "Players who average 4 stocks", "Players who average 10 3 3, 15 5 5, 20 5 5"].filter((x) => normalizeText(x) !== normalizeText(q.raw)).slice(0, 4);
  const team = results[0].rows[0]?.team || person?.latest.team || q.teams[0] || null;
  const sentence = ({ line, rows, most }, place = "") => {
    const what = esc(avgLineText(line)) + place;
    if (!rows.length) return `no ${person ? "season" : "player"} averaged ${what}`;
    if (person) return `<strong>${rows.length}</strong> season${rows.length === 1 ? "" : "s"} with ${what} (${rows.map((r) => `S${r.meta.number}`).join(", ")})`;
    return `<strong>${rows.length}</strong> player-season${rows.length === 1 ? "" : "s"} averaged ${what}${rows.length === 1 ? `: ${who(rows[0])}` : `, led by ${who(rows[0])}`}`
      + (most ? `; ${personLink(most.row)} did it ${most.n} times` : "");
  };
  const subject = person ? `<a href="${playerUrl(person.latest)}">${esc(person.name)}</a>` : "";
  if (results.length > 1) {
    const headline = `${subject ? `${subject}: ` : ""}${esc(capitalize(where))}${esc(forTeam)}: ${results.map((r) => sentence(r)).join("; ")}.`;
    const summary = table("ask-avg-lines", [
      { key: "what", label: "Averages", left: true, render: (r) => esc(capitalize(avgLineText(r.line))) },
      { key: "n", label: `<strong>${person ? "Seasons" : "Player-seasons"}</strong>`, render: (r) => `<strong>${r.rows.length}</strong>` },
      { key: "best", label: "Best", left: true, render: (r) => (r.rows[0] ? who(r.rows[0]) : "—") },
    ], results, { sortable: false, scrollLabel: "Season averages" });
    const sections = results.filter((r) => r.rows.length).map(({ line, rows }) => `<h2 class="ask-subhead">${esc(capitalize(avgLineText(line)))} per game</h2>`
      + table("ask-avg-line", cols(line), rows.slice(0, 50), { sortable: false, scrollLabel: "Player-seasons" })).join("");
    return answerCard({ headline, sub, team, body: summary + sections, related });
  }
  const { line, rows } = results[0];
  if (!rows.length) {
    const near = pool.slice().sort((a, b) => closeness(b, line) - closeness(a, line)).slice(0, 10);
    return answerCard({
      headline: `${subject ? `${subject} has` : "No qualified player has"} ${subject ? "no season" : "averaged"} ${subject ? "averaging " : ""}${esc(avgLineText(line))} per game${esc(forTeam)} ${esc(where)}.`,
      sub, team: near[0]?.team || team,
      body: near.length ? `<h2 class="ask-subhead">Closest</h2>` + table("ask-avg-line", cols(line), near, { sortable: false, scrollLabel: "Closest player-seasons" }) : "",
      related,
    });
  }
  const headline = `${subject ? `${subject}: ` : ""}${capitalize(sentence(results[0], esc(`${forTeam} ${where}`)))}.`;
  return answerCard({ headline, sub, team, body: table("ask-avg-line", cols(line), rows.slice(0, 100), { sortable: false, scrollLabel: "Player-seasons" }), related });
}

// ---------- game-level answers (search-games.json) ----------

const GAME_INTENTS = new Set(["quarterPoints", "winPct", "streak", "statLine", "gamesPlayed", "gameHighs", "careerTotals", "stageStats", "teamStats", "playerGames", "playerStage", "splits"]);
const STAGE_TEXT = { regular: "the regular season", r1: "the 1st round", r2: "the 2nd round", playoffs: "the playoffs",
  semifinals: "the semifinals", finals: "the Finals" };
const STAGE_GAME = { regular: "regular-season", r1: "1st-round", r2: "2nd-round", playoffs: "playoff", semifinals: "semifinal", finals: "Finals" };
const COUNTING = ["min", "pts", "reb", "ast", "stl", "blk", "tov", "fgm", "fga", "fg3m", "fg3a", "ftm", "fta", "pf"];
const PCT_PARTS = { fg_pct: ["fgm", "fga"], fg3_pct: ["fg3m", "fg3a"], ft_pct: ["ftm", "fta"] };
// Minimum attempts for a percentage in one game, one season's stage, or a career.
const PCT_MINIMUM = { game: { fg_pct: 10, fg3_pct: 5, ft_pct: 6 }, stage: { fg_pct: 15, fg3_pct: 8, ft_pct: 8, ast_to: RATIO_MINIMUM.stage },
  career: { fg_pct: 100, fg3_pct: 50, ft_pct: 50, ast_to: RATIO_MINIMUM.career } };

function inStage(row, stage) {
  if (!stage) return true;
  if (stage === "regular") return row.stage === "r1" || row.stage === "r2";
  if (stage === "r1" || stage === "r2") return row.stage === stage;
  if (row.stage !== "playoffs") return false;
  if (stage === "finals") return /^finals?$/i.test(row.round);
  if (stage === "semifinals") return /semi/i.test(row.round);
  return true;
}

function gameScopeSeasons(q) {
  const groups = q.allLeagues ? [...new Set(SEARCH.seasons.map(groupOf))] : [`${q.scope.league}|${q.scope.division}`];
  let seasons = SEARCH.seasons.filter((s) => (s.has_games ?? s.has_players) && groups.includes(groupOf(s)));
  if (q.scope.explicit) seasons = seasons.filter((s) => q.scope.seasons.some((x) => x.key === s.key));
  return seasons;
}

function spanText(q, seasons) {
  if (!seasons.length) return "";
  if (q.scope.explicit && seasons.length === 1) return `in ${seasons[0].stats_complete === false ? "the box scores on file for " : ""}${seasonTitle(seasons[0])}`;
  const first = Math.min(...seasons.map((s) => s.number));
  return q.allLeagues ? "across every league on RAInalytics" : `in ${leagueName(seasons[0])} since Season ${first}`;
}

const pctOf = (made, att) => (att ? (made / att) * 100 : null);
function statOf(row, key, minimums = null) {
  if (PCT_PARTS[key]) {
    const [made, att] = PCT_PARTS[key];
    return row[att] >= (minimums?.[key] ?? 1) ? pctOf(row[made], row[att]) : null;
  }
  if (key === "ast_to") return row.tov > 0 && row.ast >= (minimums?.ast_to ?? 1) ? row.ast / row.tov : null;
  if (key === "plus_minus") return row.pm ?? null;
  if (key === "rating") return null;
  return row[key] ?? null;
}

const gameUrl = (row) => `#/game/${row.game_id}?season=${encodeURIComponent(row.season)}&stage=season`;
const appearanceUrl = (row) => `#/player/${encodeURIComponent(row.id)}?season=${encodeURIComponent(row.season)}&stage=${row.stage === "playoffs" ? "playoffs" : "season"}`;
const roundName = (row) => (row.round && !/^(Regular Season|Group Stage|Extra Games)$/.test(row.round) ? row.round
  : ({ r1: "1st Round", r2: "2nd Round", playoffs: "Playoffs" })[row.stage] || row.round || "");
function resultText(row) {
  const g = row.game;
  if (!g) return "—";
  const [mine, theirs] = g.team_a === row.team ? [g.score_a, g.score_b] : [g.score_b, g.score_a];
  return `${mine > theirs ? "W" : "L"} ${mine}–${theirs}`;
}
const shotLine = (row, made, att) => (row[att] == null ? "—" : `${row[made]}-${row[att]}`);
const seasonTag = (meta) => `${meta.league === "UAAP" && meta.division === "Men's" ? "" : leagueName(meta) + " "}S${meta.number}`;
const capitalize = (text) => text.replace(/^./, (c) => c.toUpperCase());
function countText(value, key) {
  const def = STAT_DEFS[key];
  if (def?.pct) return `${Number(value).toFixed(1)}%`;
  if (key === "min") return `${Math.round(value)} minutes`;
  const unit = key === "opp_pts" ? "points" : def?.label || key;
  const shown = Number.isInteger(value) ? value.toLocaleString("en-US") : Number(value).toFixed(1);
  return `${shown} ${Number(value) === 1 ? unit.replace(/s$/, "") : unit}`;
}
const STAT_CODES = { stocks: "STK", fgm: "FGM", fga: "FGA", fg3a: "3PA", ftm: "FTM", fta: "FTA", pts: "PTS", reb: "REB", ast: "AST", stl: "STL", blk: "BLK", tov: "TOV", pf: "PF", min: "MIN", fg3m: "3PM", plus_minus: "+/-" };
const statLabel = (key) => STAT_CODES[key] || STAT_DEFS[key]?.short || key.toUpperCase();

function gameColumns(key, { player = true } = {}) {
  return [
    { key: "rank", label: "#", render: (r, i) => i + 1 },
    ...(player ? [{ key: "name", label: "Player", left: true, sticky: true, render: (r) => `<a href="${appearanceUrl(r)}">${esc(r.name)}</a>${r.rookie ? ROOKIE_BADGE : ""}` }] : []),
    { key: "team", label: "Team", left: true, render: (r) => teamChip(r.team, r.season) },
    { key: "date", label: "Game", left: true, render: (r) => `<a href="${gameUrl(r)}">${esc(r.game?.date || "Game " + r.game_id)}</a> <span class="muted small">${esc(seasonTag(r.meta))}</span>` },
    { key: "opp", label: "Opp", left: true, render: (r) => teamChip(r.opp, r.season) },
    { key: "result", label: "Result", left: true, render: (r) => `<a class="box-score-link ${resultText(r)[0] === "W" ? "win" : "loss"}" href="${gameUrl(r)}">${resultText(r)}</a>` },
    { key: "round", label: "Round", left: true, render: (r) => esc(roundName(r)) },
    { key: "value", label: `<strong>${esc(statLabel(key))}</strong>`, render: (r) => `<strong>${STAT_DEFS[key]?.pct ? Number(r.value).toFixed(1) : r.value}</strong>` },
    ...["min", "pts", "reb", "ast", "stl", "blk"].filter((k) => k !== key).map((k) => ({ key: k, label: k.toUpperCase(), render: (r) => r[k] ?? "—" })),
    { key: "fg", label: "FG", render: (r) => shotLine(r, "fgm", "fga") },
    { key: "fg3", label: "3P", render: (r) => shotLine(r, "fg3m", "fg3a") },
    { key: "ft", label: "FT", render: (r) => shotLine(r, "ftm", "fta") },
  ];
}

// Sum game rows per player (or per player-season): totals, games, seasons and teams.
function aggregate(rows, { bySeason = false } = {}) {
  const groups = new Map();
  for (const row of rows) {
    const id = bySeason ? `${row.person}|${row.season}` : row.person;
    if (!groups.has(id)) groups.set(id, { person: row.person, name: row.name, gp: 0, seasons: new Set(), teams: new Set(), latest: row,
      pm: 0, ...Object.fromEntries(COUNTING.map((k) => [k, 0])),
      stages: Object.fromEntries(["r1", "r2", "playoffs"].map((s) => [s, { gp: 0, ...Object.fromEntries(COUNTING.map((k) => [k, 0])) }])) });
    const g = groups.get(id);
    g.gp++; g.seasons.add(row.season); g.teams.add(row.team);
    for (const k of COUNTING) g[k] += row[k] || 0;
    const part = g.stages[row.stage]; // the stage split behind stacked bars
    if (part) { part.gp++; for (const k of COUNTING) part[k] += row[k] || 0; }
    g.pm += row.pm || 0;
    if (seasonOrder(row.meta) > seasonOrder(g.latest.meta) || (row.season === g.latest.season && row.game_id > g.latest.game_id)) g.latest = row;
  }
  return [...groups.values()].map((g) => ({ ...g, season: g.latest.season, meta: g.latest.meta, id: g.latest.id, team: g.latest.team }));
}

function seasonsText(group) {
  const numbers = [...group.seasons].map((k) => SEARCH.seasonByKey.get(k).number).sort((a, b) => a - b);
  return numbers.length === 1 ? `S${numbers[0]}` : `S${numbers[0]}–${numbers.at(-1)}`;
}

function totalsColumns(key, { perGame = false, seasonCol = false } = {}) {
  const def = STAT_DEFS[key];
  const avg = (r, k) => (r.gp ? (r[k] / r.gp).toFixed(1) : "—");
  return [
    { key: "rank", label: "#", render: (r, i) => i + 1 },
    { key: "name", label: "Player", left: true, sticky: true, render: (r) => `<a href="${appearanceUrl(r.latest)}">${esc(r.name)}</a>` },
    { key: "team", label: "Team", left: true, render: (r) => [...r.teams].map((t) => teamChip(t, r.season)).join(" ") },
    { key: "season", label: seasonCol ? "Season" : "Seasons", left: true, render: (r) => esc(seasonCol ? seasonTag(r.meta) : seasonsText(r)) },
    { key: "gp", label: "GP" },
    { key: "value", label: `<strong>${esc(def.pct || def.ratio || perGame ? def.short : capitalize(def.label))}</strong>`,
      render: (r) => `<strong>${def.ratio ? Number(r.value).toFixed(2) : def.pct || perGame ? Number(r.value).toFixed(1) : Math.round(r.value).toLocaleString("en-US")}</strong>` },
    ...(def.ratio ? [{ key: "tov", label: perGame ? "TOV/G" : "TOV", render: (r) => (perGame ? avg(r, "tov") : r.tov.toLocaleString("en-US")) }] : []),
    ...(key === "min" && !perGame ? [{ key: "mpg", label: "MPG", render: (r) => (r.gp ? (r.min / r.gp).toFixed(1) : "—") }] : []),
    ...["pts", "reb", "ast", "stl", "blk"].filter((k) => k !== key).map((k) => ({ key: k, label: perGame ? `${k.toUpperCase()}/G` : k.toUpperCase(),
      render: (r) => (perGame ? avg(r, k) : r[k].toLocaleString("en-US")) })),
    { key: "fg", label: "FG%", render: (r) => (r.fga ? pctOf(r.fgm, r.fga).toFixed(1) : "—") },
    { key: "fg3", label: "3P%", render: (r) => (r.fg3a ? pctOf(r.fg3m, r.fg3a).toFixed(1) : "—") },
    { key: "ft", label: "FT%", render: (r) => (r.fta ? pctOf(r.ftm, r.fta).toFixed(1) : "—") },
  ];
}

function scopedAppearances(q, seasons) {
  const keys = new Set(seasons.map((s) => s.key));
  return GAMES.appearances.filter((r) => keys.has(r.season) && inStage(r, q.stage)
    && (!q.teams.length || q.teams.includes(r.team)));
}

function answerGameHighs(q) {
  const key = q.stat;
  const def = STAT_DEFS[key];
  if (def.ratio) return answerUnknown(q, "Assist-to-turnover ratio is a season or career stat (a game without a turnover has no ratio). Try \"best assist to turnover ratio\" or \"most assists in a game\".");
  const seasons = gameScopeSeasons(q);
  const rows = scopedAppearances(q, seasons).map((r) => ({ ...r, value: statOf(r, key, PCT_MINIMUM.game) }))
    .filter((r) => r.value != null)
    .sort((a, b) => (q.ascending ? a.value - b.value : b.value - a.value) || seasonOrder(b.meta) - seasonOrder(a.meta));
  if (!rows.length) return answerUnknown(q, `No ${q.stage ? STAGE_GAME[q.stage] + " " : ""}games match that question.`);
  const best = rows[0];
  const tied = rows.filter((r) => r.value === best.value).length - 1;
  const team = q.teams.length ? ` for ${esc(searchTeamName(q.teams[0], best.season))}` : "";
  const headline = `<a href="${appearanceUrl(best)}">${esc(best.name)}</a> had the ${q.ascending ? "fewest" : def.pct ? "best" : "most"} ${esc(def.label)} in a ${q.stage ? esc(STAGE_GAME[q.stage]) + " " : ""}game${team} ${esc(spanText(q, seasons))}: <strong>${countText(best.value, key)}</strong> vs ${esc(searchTeamName(best.opp, best.season))} on ${esc(best.game?.date || "")} (${esc(seasonTag(best.meta))}, ${esc(roundName(best))})${tied ? `, tied with ${tied} other${tied === 1 ? "" : "s"}` : ""}.`;
  return answerCard({
    headline, team: best.team,
    sub: `Single-game ${esc(def.label)}${def.pct ? ` (minimum ${PCT_MINIMUM.game[key]} attempts)` : ""} · ${q.stage ? esc(STAGE_TEXT[q.stage]) : "every regular-season and playoff game"} · seeding games excluded`,
    links: [[gameUrl(best), "Box score"], [appearanceUrl(best), `${best.name} profile`]],
    body: answerBars(rows, q.ascending, "Best games", { name: (r) => `<a href="${appearanceUrl(r)}">${esc(r.name)}</a>`,
      detail: (r) => `${r.team} vs ${r.opp} · ${seasonTag(r.meta)}`, value: (r) => r.value,
      display: (r) => (def.pct ? Number(r.value).toFixed(1) : String(r.value)) })
      + table("ask-games", gameColumns(key), rows.slice(0, 25), { sortable: false, scrollLabel: "Games" }),
    related: [`Most ${def.label} in history`, `${best.name} career high ${def.label}`,
      q.stage === "finals" ? "Most points in a Finals game" : `Most ${def.label} in a Finals game`, "Highest scoring team in a game"]
      .filter((r) => normalizeText(r) !== normalizeText(q.raw)),
  });
}

// Every single game that meets a stat line (regular season and playoffs of every season with box scores, unless the
// question names a season, stage, team or player), best first, plus who has the most of them.
function lineColumns(keys, { player = true } = {}) {
  return [
    { key: "rank", label: "#", render: (r, i) => i + 1 },
    ...(player ? [{ key: "name", label: "Player", left: true, sticky: true, render: (r) => `<a href="${appearanceUrl(r)}">${esc(r.name)}</a>${r.rookie ? ROOKIE_BADGE : ""}` }] : []),
    // the stats the question asks about come first, so they show on a phone without scrolling
    ...keys.map((k) => ({ key: k, label: `<strong>${esc(statLabel(k))}</strong>`, render: (r) => `<strong>${r[k] ?? "—"}</strong>` })),
    { key: "team", label: "Team", left: true, render: (r) => teamChip(r.team, r.season) },
    { key: "date", label: "Game", left: true, render: (r) => `<a href="${gameUrl(r)}">${esc(r.game?.date || "Game " + r.game_id)}</a> <span class="muted small">${esc(seasonTag(r.meta))}</span>` },
    { key: "opp", label: "Opp", left: true, render: (r) => teamChip(r.opp, r.season) },
    { key: "result", label: "Result", left: true, render: (r) => `<a class="box-score-link ${resultText(r)[0] === "W" ? "win" : "loss"}" href="${gameUrl(r)}">${resultText(r)}</a>` },
    { key: "round", label: "Round", left: true, render: (r) => esc(roundName(r)) },
    ...["min", "pts", "reb", "ast", "stl", "blk"].filter((k) => !keys.includes(k)).map((k) => ({ key: k, label: k.toUpperCase(),
      render: (r) => (r[k] == null ? "—" : k === "min" ? Number(r[k]).toFixed(1) : r[k]) })),
    { key: "fg", label: "FG", render: (r) => shotLine(r, "fgm", "fga") },
    { key: "fg3", label: "3P", render: (r) => shotLine(r, "fg3m", "fg3a") },
    { key: "ft", label: "FT", render: (r) => shotLine(r, "ftm", "fta") },
  ];
}

const STAT_LINE_LIMIT = 100;
function answerStatLine(q) {
  const line = q.line;
  const seasons = gameScopeSeasons(q);
  const person = q.people[0];
  const what = lineText(line);
  const where = q.stage ? ` in ${STAGE_TEXT[q.stage]}` : "";
  const forTeam = q.teams.length ? ` for ${searchTeamName(q.teams[0], seasons[0]?.key)}` : "";
  if (!seasons.length) return answerUnknown(q, `${q.scope.seasons[0] ? seasonTitle(q.scope.seasons[0]) : "That season"} has no box scores on file, so single-game lines are not available.`);
  const pool = person ? personAppearances(q).filter((r) => !q.teams.length || q.teams.includes(r.team)) : scopedAppearances(q, seasons);
  const keys = lineKeys(line);
  const total = (r) => lineKeys(line, r).reduce((s, k) => s + (r[k] || 0), 0);
  const rows = pool.filter((r) => meetsLine(r, line))
    .sort((a, b) => total(b) - total(a) || keys.reduce((d, k) => d || (b[k] || 0) - (a[k] || 0), 0)
      || seasonOrder(b.meta) - seasonOrder(a.meta) || b.game_id - a.game_id);
  const span = person ? (q.scope.explicit ? `in ${seasonTitle(q.scope.seasons[0])}` : "in his career") : spanText(q, seasons);
  const statsOf = (r) => lineKeys(line, r).map((k) => `${r[k]} ${statLabel(k)}`).join(", ");
  const gameText = (r) => `${statsOf(r)} vs ${esc(searchTeamName(r.opp, r.season))} on ${esc(r.game?.date || "")} (${esc(seasonTag(r.meta))}, ${esc(roundName(r))})`;
  const sub = `${line.doubles && !Object.keys(line.minimums).length ? capitalize(`${multiName(line)}s${multiDetail(line)}`) : capitalize(what.replace(/^a game with /, "games with "))} · ${q.stage ? esc(STAGE_TEXT[q.stage]) : "regular season and playoffs"} · ${q.scope.explicit ? "" : "every season with box scores · "}seeding games excluded`;
  const related = [
    !line.doubles && "Triple-doubles", line.doubles !== 2 && "Most double-doubles", !(line.each === 4 && line.doubles === 4) && "Players who recorded a 4x4",
    !(line.each === 5 && line.doubles === 5) && "5x5 games", "30 point games",
    !(line.minimums.pts === 20 && line.minimums.reb === 20) && "20 points 20 rebounds in a game", "Most points in a game",
  ].filter(Boolean).filter((r) => normalizeText(r) !== normalizeText(q.raw)).slice(0, 4);

  if (!rows.length) {
    const who = person ? `<a href="${playerUrl(person.latest)}">${esc(person.name)}</a> has no` : "No player has had";
    // "5x5": nobody has one, so show the games that came closest (most categories at the mark, then the most toward it)
    const near = line.doubles && !Object.keys(line.minimums).length ? pool.filter((r) => multiCount(r, line) > 0)
      .sort((a, b) => multiCount(b, line) - multiCount(a, line)
        || DOUBLE_KEYS.reduce((s, k) => s + Math.min(b[k] || 0, line.each), 0) - DOUBLE_KEYS.reduce((s, k) => s + Math.min(a[k] || 0, line.each), 0)
        || seasonOrder(b.meta) - seasonOrder(a.meta) || b.game_id - a.game_id).slice(0, 10) : [];
    const closest = near[0] ? ` Closest: <a href="${appearanceUrl(near[0])}">${esc(near[0].name)}</a>, ${line.each}+ in ${multiCount(near[0], line)} (${DOUBLE_KEYS.map((k) => `${near[0][k] ?? 0} ${statLabel(k)}`).join(", ")}) vs ${esc(searchTeamName(near[0].opp, near[0].season))} on ${esc(near[0].game?.date || "")} (${esc(seasonTag(near[0].meta))}).` : "";
    return answerCard({
      headline: `${who} ${person ? esc(what.replace(/^a game with /, "games with ").replace(/^a /, "")) : esc(what)}${esc(where)}${esc(forTeam)} ${esc(span)}${person ? ` (${pool.length} games on file)` : ""}.${closest}`,
      sub, team: near[0]?.team || person?.latest.team || q.teams[0] || null, related,
      body: near.length ? `<h3 class="ask-subhead">Closest games</h3>` + table("ask-lines", lineColumns(DOUBLE_KEYS, { player: !person }), near, { sortable: false, scrollLabel: "Games" }) : "",
    });
  }
  const byPlayer = aggregate(rows).sort((a, b) => b.gp - a.gp || seasonOrder(b.meta) - seasonOrder(a.meta));
  const played = (r) => [seasonOrder(r.meta), Date.parse(r.game?.date || "") || 0, r.game_id];
  const later = (a, b) => { const x = played(a), y = played(b); return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]; };
  const latest = rows.reduce((m, r) => (later(r, m) > 0 ? r : m), rows[0]);
  const best = rows[0];
  const nGames = `${rows.length} game${rows.length === 1 ? "" : "s"}`;
  let headline;
  if (person) {
    const count = line.doubles && !Object.keys(line.minimums).length
      ? `${rows.length} ${multiName(line)}${rows.length === 1 ? "" : "s"}` : `${nGames} with ${what.replace(/^a game with /, "")}`;
    headline = `<a href="${appearanceUrl(best)}">${esc(best.name)}</a> has <strong>${esc(count)}</strong>${esc(where)} ${esc(span)}. Best: ${gameText(best)}.`;
  } else if (byPlayer.length === 1) {
    headline = `Only <a href="${appearanceUrl(best)}">${esc(best.name)}</a> has had ${esc(what)}${esc(where)}${esc(forTeam)} ${esc(span)}${rows.length > 1 ? ` (<strong>${nGames}</strong>)` : ""}: ${gameText(best)}.`;
  } else {
    const top = byPlayer[0];
    const most = top.gp > 1 && top.gp > (byPlayer[1]?.gp || 0)
      ? ` <a href="${appearanceUrl(top.latest)}">${esc(top.name)}</a> has the most (${top.gp}).` : "";
    headline = `<strong>${byPlayer.length} players</strong> have had ${esc(what)}${esc(where)}${esc(forTeam)} ${esc(span)}, in <strong>${nGames}</strong>.${most} Best: <a href="${appearanceUrl(best)}">${esc(best.name)}</a>, ${gameText(best)}.${latest !== best ? ` Latest: <a href="${appearanceUrl(latest)}">${esc(latest.name)}</a>, ${gameText(latest)}.` : ""}`;
  }
  const bars = person || byPlayer.length < 3 ? "" : answerBars(byPlayer, false, "Most games", {
    name: (r) => `<a href="${appearanceUrl(r.latest)}">${esc(r.name)}</a>`, detail: (r) => `${[...r.teams].join(", ")} · ${seasonsText(r)}`,
    value: (r) => r.gp, display: (r) => String(r.gp), parts: stageParts(q, "gp", String), unit: "games" });
  const shown = rows.slice(0, STAT_LINE_LIMIT);
  return answerCard({
    headline, sub, team: best.team,
    links: [[gameUrl(best), "Box score"], [appearanceUrl(best), `${best.name} profile`]],
    body: bars + (rows.length > shown.length ? `<p class="muted small">The ${shown.length} best of ${rows.length} games.</p>` : "")
      + table("ask-lines", lineColumns(keys, { player: !person }), shown, { sortable: false, scrollLabel: "Games" }),
    related,
  });
}

// Each team's games in date order, flagged with whether its box score is on file. Built once.
let TEAM_SCHEDULES = null;
function teamSchedules() {
  if (TEAM_SCHEDULES) return TEAM_SCHEDULES;
  const boxed = new Set(GAMES.teamGames.map((g) => `${g.season}|${g.game_id}|${g.team}`));
  const map = new Map();
  for (const g of SEARCH.games) {
    if (!["r1", "r2", "playoffs"].includes(g.stage) || !Number.isFinite(g.score_a) || !Number.isFinite(g.score_b)) continue;
    for (const team of [g.team_a, g.team_b]) {
      const key = `${g.season}|${team}`;
      if (!map.has(key)) map.set(key, []);
      map.get(key).push({ game_id: g.game_id, stage: g.stage, round: g.round || "", when: Date.parse(g.date) || 0, boxed: boxed.has(`${g.season}|${g.game_id}|${team}`) });
    }
  }
  for (const list of map.values()) {
    list.sort((a, b) => a.when - b.when || a.game_id - b.game_id);
    list.index = new Map(list.map((g, i) => [g.game_id, i]));
  }
  return (TEAM_SCHEDULES = map);
}

// The team's games (in the asked stage) between two appearances of a player, across a season break too.
function gamesBetween(a, b, stage) {
  const schedules = teamSchedules();
  const first = schedules.get(`${a.season}|${a.team}`), second = schedules.get(`${b.season}|${b.team}`);
  if (!first || !second) return [];
  const i = first.index.get(a.game_id), j = second.index.get(b.game_id);
  const gap = first === second ? first.slice(i + 1, j) : [...first.slice(i + 1), ...second.slice(0, j)];
  // A season in between with no box scores: any game there could have ended the run.
  const lost = SEARCH.seasons.find((s) => groupOf(s) === groupOf(a.meta) && !(s.has_games ?? s.has_players)
    && s.number > a.meta.number && s.number < b.meta.number);
  if (lost) return [{ season: lost.key, boxed: false }];
  // Undated elimination games (Season 76) could fall anywhere, so they count as in between.
  const undated = stage && !["regular", "r1", "r2"].includes(stage) ? []
    : [...new Set([first, second])].flatMap((list) => list.filter((g) => !g.when && g.stage !== "playoffs"));
  return [...undated, ...gap.filter((g) => g.when && inStage(g, stage))];
}

const playedOrder = (r) => [seasonOrder(r.meta), Date.parse(r.game?.date || "") || 0, r.game_id];
const byPlayedOrder = (a, b) => { const x = playedOrder(a), y = playedOrder(b); return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]; };

// Every run of consecutive games played that meet the streak. A DNP does not end a run (games played, as the NBA
// counts them); a team game without a box score does, and for "games played" any team game the player missed does.
function streakRuns(pool, streak, stage) {
  const byPerson = new Map();
  for (const r of pool) {
    if (!byPerson.has(r.person)) byPerson.set(r.person, []);
    byPerson.get(r.person).push(r);
  }
  const runs = [];
  for (const rows of byPerson.values()) {
    rows.sort(byPlayedOrder);
    let run = null;
    const close = () => { if (run) runs.push(run); run = null; };
    rows.forEach((r, i) => {
      if (run && i && gamesBetween(rows[i - 1], r, stage).some((g) => streak.played || !g.boxed)) close();
      if (streak.played || meetsStreak(r, streak)) (run ||= { person: r.person, name: r.name, rows: [], last: rows.at(-1) }).rows.push(r);
      else close();
    });
    close();
  }
  return runs.map((run) => ({ ...run, len: run.rows.length, start: run.rows[0], end: run.rows.at(-1),
    teams: [...new Set(run.rows.map((r) => r.team))], reachesLast: run.rows.at(-1) === run.last }))
    .sort((a, b) => b.len - a.len || byPlayedOrder(b.end, a.end));
}

function answerStreak(q) {
  const base = q.streak;
  const seasons = gameScopeSeasons(q);
  const person = q.people[0];
  if (!seasons.length) return answerUnknown(q, `${q.scope.seasons[0] ? seasonTitle(q.scope.seasons[0]) : "That season"} has no box scores on file, so streaks are not available.`);
  const keys = new Set(seasons.map((s) => s.key));
  const pool = (person ? personAppearances(q).filter((r) => keys.has(r.season)) : scopedAppearances(q, seasons))
    .filter((r) => !q.teams.length || q.teams.includes(r.team));
  const latestKey = [...seasons].sort((a, b) => seasonOrder(b) - seasonOrder(a))[0].key;
  const variants = base.thresholds
    ? base.thresholds.values.map((v) => ({ ...base, thresholds: null, conds: base.conds.map((c) => (c.key === base.thresholds.key ? { key: c.key, min: v } : c)) }))
    : [base];
  const where = person ? (q.scope.explicit ? `in ${seasonTitle(q.scope.seasons[0])}` : "in the box scores on file") : spanText(q, seasons);
  const stageNote = q.stage ? ` in ${STAGE_TEXT[q.stage]}` : "";
  const forTeam = q.teams.length ? ` for ${searchTeamName(q.teams[0], seasons[0].key)}` : "";
  const dateCell = (r) => `<a href="${gameUrl(r)}">${esc(r.game?.date || "Game " + r.game_id)}</a> <span class="muted small">${esc(seasonTag(r.meta))}</span>`;
  const span = (run) => (run.len === 1 ? `on ${esc(run.start.game?.date || "")} (${esc(seasonTag(run.start.meta))})`
    : `from ${esc(run.start.game?.date || "")} (${esc(seasonTag(run.start.meta))}) to ${esc(run.end.game?.date || "")} (${esc(seasonTag(run.end.meta))})`);
  const active = (run) => run.reachesLast && run.end.season === latestKey;
  const link = (run) => `<a href="${appearanceUrl(run.end)}">${esc(run.name)}</a>`;
  const sub = `${esc(capitalize(streakText(base).replace(/^games with /, "")))} in a row · consecutive games played${esc(stageNote)} · `
    + `${base.played ? "a missed game ends a streak" : "a DNP does not end a streak"}; a team game without a box score does · seeding games excluded · ${esc(gamesCoverageText(seasons))}`;
  const avgKey = (v) => v.conds.find((c) => c.min != null && c.key !== "min")?.key || "pts";
  const cols = (v, withPlayer) => [
    { key: "rank", label: "#", render: (r, i) => i + 1 },
    ...(withPlayer ? [{ key: "name", label: "Player", left: true, sticky: true, render: (r) => link(r) }] : []),
    { key: "len", label: "<strong>Games</strong>", render: (r) => `<strong>${r.len}</strong>` },
    { key: "from", label: "From", left: true, render: (r) => dateCell(r.start) },
    { key: "to", label: "To", left: true, render: (r) => dateCell(r.end) },
    { key: "team", label: "Team", left: true, render: (r) => r.teams.map((t) => teamChip(t, r.end.season)).join(" ") },
    { key: "avg", label: `${esc(statLabel(avgKey(v)))}/G`, render: (r) => (r.rows.reduce((s, x) => s + (x[avgKey(v)] || 0), 0) / r.len).toFixed(1) },
    { key: "status", label: "Status", left: true, render: (r) => (active(r) ? '<span class="status-tag">Active</span>' : "") },
  ];
  const related = ["Most consecutive games with 20+ points", "Most consecutive double-doubles", "Most consecutive games with a three",
    "Most consecutive games with no turnovers while playing 10+ minutes", "Most consecutive games played"]
    .filter((r) => normalizeText(r) !== normalizeText(q.raw)).slice(0, 4);
  const results = variants.map((v) => {
    const runs = streakRuns(pool, v, q.stage);
    const best = [];
    const seen = new Set();
    for (const run of runs) if (!seen.has(run.person)) { seen.add(run.person); best.push(run); }
    return { v, runs, best };
  });
  const team = (results[0].best[0] || {}).end?.team || person?.latest.team || q.teams[0] || null;

  if (results.length > 1) { // "10, 15, 20 and 25 points": one line and one table per threshold
    const headline = `Longest streaks${esc(forTeam)}${esc(stageNote)} ${esc(where)}: ${results.map(({ v, best }) => {
      const what = esc(streakText(v).replace(/^games with /, ""));
      return best[0] ? `${what}, ${link(best[0])} <strong>${best[0].len}</strong>` : `${what}, none`;
    }).join("; ")}.`;
    const summary = table("ask-streaks", [
      { key: "what", label: "Streak", left: true, render: (r) => esc(capitalize(streakText(r.v).replace(/^games with /, ""))) },
      { key: "name", label: "Player", left: true, render: (r) => (r.best[0] ? link(r.best[0]) : "—") },
      { key: "len", label: "<strong>Games</strong>", render: (r) => `<strong>${r.best[0]?.len ?? 0}</strong>` },
      { key: "from", label: "From", left: true, render: (r) => (r.best[0] ? dateCell(r.best[0].start) : "—") },
      { key: "to", label: "To", left: true, render: (r) => (r.best[0] ? dateCell(r.best[0].end) : "—") },
    ], results, { sortable: false, scrollLabel: "Longest streaks" });
    const sections = results.filter((r) => r.best.length).map(({ v, best, runs }) => `<h2 class="ask-subhead">${esc(capitalize(streakText(v)))} in a row</h2>`
      + table("ask-streak-list", cols(v, !person), person ? runs.slice(0, 10) : best.slice(0, 10), { sortable: false, scrollLabel: "Streaks" })).join("");
    return answerCard({ headline, sub, team, body: summary + sections, related });
  }

  const { v, runs, best } = results[0];
  const what = esc(streakText(v));
  if (!best.length) {
    return answerCard({ headline: `${person ? `<a href="${playerUrl(person.latest)}">${esc(person.name)}</a> has` : "No player has had"} no ${what}${esc(forTeam)}${esc(stageNote)} ${esc(where)}.`, sub, team, related });
  }
  let headline;
  if (person) {
    const mine = best[0];
    const others = streakRuns(scopedAppearances(q, seasons).filter((r) => !q.teams.length || q.teams.includes(r.team)), v, q.stage);
    const leaders = [];
    const seen = new Set();
    for (const run of others) if (!seen.has(run.person)) { seen.add(run.person); leaders.push(run); }
    const rank = leaders.filter((r) => r.len > mine.len).length + 1;
    headline = `${link(mine)}'s longest streak of ${what}${esc(stageNote)} is <strong>${mine.len} straight game${mine.len === 1 ? "" : "s"}</strong>, ${span(mine)}${active(mine) ? ", still active" : ""}: <strong>${rank === 1 ? "the longest" : `${ordinal(rank)} longest`}</strong> ${esc(spanText(q, seasons))}.`;
  } else {
    const top = best[0];
    const tied = best.filter((r) => r.len === top.len).length - 1;
    const next = best.find((r) => r.len < top.len);
    headline = `${link(top)} has the longest streak of ${what}${esc(forTeam)}${esc(stageNote)} ${esc(where)}: <strong>${top.len} straight game${top.len === 1 ? "" : "s"}</strong>, ${span(top)}${active(top) ? ", still active" : ""}${tied ? `, tied with ${tied} other${tied === 1 ? "" : "s"}` : ""}.${next && !tied ? ` Next: ${link(next)}, ${next.len}.` : ""}`;
  }
  const shown = person ? runs.slice(0, 15) : best.slice(0, 25);
  return answerCard({
    headline, sub, team,
    links: [[gameUrl(best[0].start), "Streak start"], [gameUrl(best[0].end), "Streak end"]],
    body: (person ? "" : answerBars(best, false, "Longest streaks", { name: (r) => link(r), detail: (r) => `${r.teams.join("/")} · ${seasonsText({ seasons: new Set(r.rows.map((x) => x.season)) })}`,
      value: (r) => r.len, display: (r) => String(r.len), unit: "games" }))
      + table("ask-streak-list", cols(v, !person), shown, { sortable: false, scrollLabel: "Streaks" }),
    related,
  });
}

// "80–82 and 84–89" from a list of season numbers.
function numberRanges(numbers) {
  const parts = [];
  for (const n of [...new Set(numbers)].sort((a, b) => a - b)) {
    const last = parts.at(-1);
    if (last && n === last[1] + 1) last[1] = n; else parts.push([n, n]);
  }
  const text = parts.map(([a, b]) => (a === b ? `${a}` : `${a}–${b}`));
  return text.length > 1 ? `${text.slice(0, -1).join(", ")} and ${text.at(-1)}` : text[0] || "";
}

// What the games-played count rests on: the seasons with box scores, and any with games missing.
function gamesCoverageText(seasons) {
  const byLeague = new Map();
  for (const s of seasons) byLeague.set(leagueName(s), [...(byLeague.get(leagueName(s)) || []), s.number]);
  const list = [...byLeague].map(([league, numbers]) => `${league} Season${numbers.length > 1 ? "s" : ""} ${numberRanges(numbers)}`).join("; ");
  const partial = seasons.filter((s) => s.stats_complete === false && s.coverage?.[1])
    .map((s) => `${leagueName(s)} Season ${s.number} has ${s.coverage[0]} of ${s.coverage[1]} elimination games`);
  return `Counted from box scores (${list})${partial.length ? `; ${partial.join("; ")}` : ""}`;
}

// "Most games played", "Alarcon games played": games with a box-score appearance, regular season and
// playoffs; DNPs and seeding games are not games played.
function answerGamesPlayed(q) {
  const seasons = gameScopeSeasons(q);
  const person = q.people[0];
  if (!seasons.length) return answerUnknown(q, `${q.scope.seasons[0] ? seasonTitle(q.scope.seasons[0]) : "That season"} has no box scores on file, so games played are not available.`);
  const keys = new Set(seasons.map((s) => s.key));
  const pool = (person ? personAppearances(q).filter((r) => keys.has(r.season)) : scopedAppearances(q, seasons))
    .filter((r) => !q.teams.length || q.teams.includes(r.team));
  const kind = q.stage ? `${STAGE_GAME[q.stage]} games` : "games";
  const forTeam = q.teams.length ? ` for ${searchTeamName(q.teams[0], seasons[0].key)}` : "";
  const used = seasons.filter((s) => pool.some((r) => r.season === s.key));
  const sub = `Games played · ${q.stage ? esc(STAGE_TEXT[q.stage]) : "regular season and playoffs"} · DNPs and seeding games excluded · ${esc(gamesCoverageText(person ? used : seasons))}`;
  const related = ["Most points in history", "Most Finals games played", "Most double-doubles", "20 points 20 rebounds in a game"]
    .filter((r) => normalizeText(r) !== normalizeText(q.raw)).slice(0, 3);
  if (!pool.length) {
    return answerCard({ headline: person ? `<a href="${playerUrl(person.latest)}">${esc(person.name)}</a> has no ${esc(kind)}${esc(forTeam)} in the box scores on file.`
      : `No ${esc(kind)}${esc(forTeam)} match that question.`, sub, team: person?.latest.team || q.teams[0] || null, related });
  }
  const stageCount = (rows) => {
    const counts = new Map();
    for (const r of rows) {
      const c = counts.get(r.key) || { reg: 0, po: 0 };
      if (r.row.stage === "playoffs") c.po++; else c.reg++;
      counts.set(r.key, c);
    }
    return counts;
  };
  const split = (r) => (q.stage ? "" : ` (${r.reg} regular season, ${r.po} playoff${r.po === 1 ? "" : "s"})`);
  const totals = [
    { key: "min", label: "MIN", render: (r) => Math.round(r.min).toLocaleString("en-US") },
    ...["pts", "reb", "ast"].map((k) => ({ key: k, label: k.toUpperCase(), render: (r) => r[k].toLocaleString("en-US") })),
  ];
  const stageCols = q.stage ? [] : [{ key: "reg", label: "Reg" }, { key: "po", label: "Playoffs" }];

  if (person) {
    const counts = stageCount(pool.map((row) => ({ key: row.season, row })));
    const bySeason = aggregate(pool, { bySeason: true }).map((r) => ({ ...r, ...counts.get(r.season) }))
      .sort((a, b) => seasonOrder(a.meta) - seasonOrder(b.meta));
    const all = { gp: pool.length, ...[...counts.values()].reduce((s, c) => ({ reg: s.reg + c.reg, po: s.po + c.po }), { reg: 0, po: 0 }) };
    const latest = aggregate(pool)[0].latest;
    const span = q.scope.explicit && used.length === 1 ? ` in ${seasonTitle(used[0])}`
      : ` in ${used.length} season${used.length === 1 ? "" : "s"} with box scores (${seasonsText({ seasons: new Set(used.map((s) => s.key)) })})`;
    const parts = q.stage ? "" : `: ${all.reg} regular season and ${all.po} playoff${all.po === 1 ? "" : "s"},`;
    const headline = `<a href="${appearanceUrl(latest)}">${esc(latest.name)}</a> has played <strong>${all.gp} ${esc(kind)}</strong>${esc(forTeam)}${parts}${esc(span)}.`;
    const cols = [
      { key: "season", label: "Season", left: true, render: (r) => `<a href="${appearanceUrl(r.latest)}">${esc(seasonTag(r.meta))}</a>` },
      { key: "team", label: "Team", left: true, render: (r) => [...r.teams].map((t) => teamChip(t, r.season)).join(" ") },
      { key: "gp", label: "<strong>GP</strong>", render: (r) => `<strong>${r.gp}</strong>` },
      ...stageCols, ...totals,
    ];
    return answerCard({
      headline, sub, team: latest.team,
      links: [[appearanceUrl(latest), `${latest.name} profile`]],
      body: table("ask-gp-player", cols, bySeason, { sortable: false, scrollLabel: "Games by season" }),
      related: [`${latest.name} career high`, ...related].slice(0, 4),
    });
  }

  const counts = stageCount(pool.map((row) => ({ key: row.person, row })));
  const rows = aggregate(pool).map((r) => ({ ...r, ...counts.get(r.person) }))
    .sort((a, b) => (q.ascending ? a.gp - b.gp : b.gp - a.gp) || b.min - a.min);
  const best = rows[0];
  const tied = rows.filter((r) => r.gp === best.gp).length - 1;
  const where = esc(spanText(q, seasons));
  const headline = `<a href="${appearanceUrl(best.latest)}">${esc(best.name)}</a> has played the ${q.ascending ? "fewest" : "most"} ${esc(kind)}${esc(forTeam)} ${where}: <strong>${best.gp}</strong>${split(best)}${q.scope.explicit && seasons.length === 1 ? "" : `, ${esc(seasonsText(best))}`} with ${esc([...best.teams].map((t) => searchTeamName(t, best.season)).join(" and "))}${tied ? `, tied with ${tied} other${tied === 1 ? "" : "s"}` : ""}.`;
  const cols = [
    { key: "rank", label: "#", render: (r, i) => i + 1 },
    { key: "name", label: "Player", left: true, sticky: true, render: (r) => `<a href="${appearanceUrl(r.latest)}">${esc(r.name)}</a>` },
    { key: "gp", label: "<strong>GP</strong>", render: (r) => `<strong>${r.gp}</strong>` },
    ...stageCols,
    { key: "team", label: "Team", left: true, render: (r) => [...r.teams].map((t) => teamChip(t, r.season)).join(" ") },
    { key: "season", label: "Seasons", left: true, render: (r) => esc(seasonsText(r)) },
    ...totals,
  ];
  return answerCard({
    headline, sub, team: best.team,
    links: [[appearanceUrl(best.latest), `${best.name} profile`]],
    body: answerBars(rows, q.ascending, "Most games", { name: (r) => `<a href="${appearanceUrl(r.latest)}">${esc(r.name)}</a>`,
      detail: (r) => `${[...r.teams].join("/")} · ${seasonsText(r)}`, value: (r) => r.gp, display: (r) => String(r.gp),
      parts: stageParts(q, "gp", String), unit: "games" })
      + table("ask-gp", cols, rows.slice(0, 25), { sortable: false, scrollLabel: "Games played" }),
    related: [`${best.name} games played`, ...related].slice(0, 4),
  });
}

// "Highest winning percentage in their UAAP career, minimum 10 games", "Cagulangan win loss record": the team's
// result in every game the player appeared in (regular season and playoffs; seeding games excluded).
function answerWinPct(q) {
  const seasons = gameScopeSeasons(q);
  const person = q.people[0];
  if (!seasons.length) return answerUnknown(q, "That season has no box scores on file, so win-loss records are not available.");
  const keys = new Set(seasons.map((s) => s.key));
  const minMatch = String(q.raw || "").toLowerCase().match(/(?:min(?:imum)?(?:\s+of)?|at least|with|over)\s*(\d{1,3})\s*(?:\+\s*)?(?:games?|gp)\b/)
    || String(q.raw || "").toLowerCase().match(/\b(\d{1,3})\s*\+?\s*games? (?:minimum|min)\b/);
  const min = minMatch ? Math.max(1, Number(minMatch[1])) : q.stage ? 3 : 10;
  const pool = (person ? personAppearances(q).filter((r) => keys.has(r.season)) : scopedAppearances(q, seasons))
    .filter((r) => (!q.teams.length || q.teams.includes(r.team)) && (r.win === 0 || r.win === 1));
  const kind = q.stage ? `${STAGE_GAME[q.stage]} games` : "games";
  const sub = `Team result in games the player appeared in · ${q.stage ? esc(STAGE_TEXT[q.stage]) : "regular season and playoffs"} · DNPs and seeding games excluded · ${esc(gamesCoverageText(seasons))}`;
  const related = ["Highest winning percentage minimum 10 games", "Worst winning percentage minimum 10 games", "Most games played", "Cagulangan win loss record"]
    .filter((r) => normalizeText(r) !== normalizeText(q.raw)).slice(0, 3);
  const pct = (w, g) => (g ? (w / g) * 100 : 0);
  const fmt = (w, g) => `${pct(w, g).toFixed(1)}%`;
  const tally = (rows) => {
    const groups = new Map();
    for (const r of rows) {
      const id = r.person;
      const g = groups.get(id) || { person: id, name: r.name, latest: r, w: 0, l: 0, po: [0, 0], teams: new Set(), seasons: new Set() };
      if (r.win) g.w++; else g.l++;
      if (r.stage === "playoffs") g.po[r.win ? 0 : 1]++;
      g.teams.add(r.team); g.seasons.add(r.season);
      if (seasonOrder(r.meta) > seasonOrder(g.latest.meta) || (r.season === g.latest.season && r.game_id > g.latest.game_id)) g.latest = r;
      groups.set(id, g);
    }
    return [...groups.values()].map((g) => ({ ...g, gp: g.w + g.l, pct: pct(g.w, g.w + g.l), team: g.latest.team, season: g.latest.season, meta: g.latest.meta }));
  };
  if (person) {
    if (!pool.length) return answerCard({ headline: `<a href="${playerUrl(person.latest)}">${esc(person.name)}</a> has no ${esc(kind)} in the box scores on file.`, sub, team: person.latest.team, related });
    const [all] = tally(pool);
    const bySeason = [...new Set(pool.map((r) => r.season))].map((s) => ({ s, ...tally(pool.filter((r) => r.season === s))[0], meta: pool.find((r) => r.season === s).meta }))
      .sort((a, b) => seasonOrder(a.meta) - seasonOrder(b.meta));
    const cols = [
      { key: "season", label: "Season", left: true, render: (r) => `<a href="${appearanceUrl(r.latest)}">${esc(seasonTag(r.meta))}</a>` },
      { key: "team", label: "Team", left: true, render: (r) => [...r.teams].map((t) => teamChip(t, r.season)).join(" ") },
      { key: "w", label: "W" }, { key: "l", label: "L" }, { key: "gp", label: "GP" },
      { key: "pct", label: "<strong>Win %</strong>", render: (r) => `<strong>${fmt(r.w, r.gp)}</strong>` },
      { key: "po", label: "Playoffs", render: (r) => (r.po[0] + r.po[1] ? `${r.po[0]}–${r.po[1]}` : "N/A") },
    ];
    const f4 = all.po[0] + all.po[1] ? ` and ${all.po[0]}–${all.po[1]} in the playoffs` : "; the player did not play in a playoff game";
    return answerCard({
      headline: `<a href="${appearanceUrl(all.latest)}">${esc(all.name)}</a>'s teams went <strong>${all.w}–${all.l}</strong> (${fmt(all.w, all.gp)}) in the ${all.gp} ${esc(kind)} they played${f4}.`,
      sub, team: all.team, links: [[appearanceUrl(all.latest), `${all.name} profile`]],
      body: table("ask-winpct-player", cols, bySeason, { sortable: false, scrollLabel: "Win-loss record by season" }),
      related: [`${all.name} games played`, ...related].slice(0, 4),
    });
  }
  const rows = tally(pool).filter((r) => r.gp >= min)
    .sort((a, b) => (q.ascending ? a.pct - b.pct : b.pct - a.pct) || b.gp - a.gp);
  if (!rows.length) return answerCard({ headline: `No player has ${min}+ ${esc(kind)} in that scope.`, sub, related });
  const best = rows[0];
  const tied = rows.filter((r) => r.pct === best.pct && r.gp === best.gp).length - 1;
  const where = esc(spanText(q, seasons));
  const headline = `<a href="${appearanceUrl(best.latest)}">${esc(best.name)}</a> has the ${q.ascending ? "lowest" : "highest"} winning percentage ${where} (minimum ${min} ${esc(kind)}): <strong>${fmt(best.w, best.gp)}</strong>, ${best.w}–${best.l}, ${esc(seasonsText(best))} with ${esc([...best.teams].map((t) => searchTeamName(t, best.season)).join(" and "))}${tied ? `, tied with ${tied} other${tied === 1 ? "" : "s"}` : ""}.`;
  const cols = [
    { key: "rank", label: "#", render: (r, i) => i + 1 },
    { key: "name", label: "Player", left: true, sticky: true, render: (r) => `<a href="${appearanceUrl(r.latest)}">${esc(r.name)}</a>` },
    { key: "pct", label: "<strong>Win %</strong>", render: (r) => `<strong>${fmt(r.w, r.gp)}</strong>` },
    { key: "w", label: "W" }, { key: "l", label: "L" }, { key: "gp", label: "GP" },
    { key: "po", label: "Playoffs", render: (r) => (r.po[0] + r.po[1] ? `${r.po[0]}–${r.po[1]}` : "—") },
    { key: "team", label: "Team", left: true, render: (r) => [...r.teams].map((t) => teamChip(t, r.season)).join(" ") },
    { key: "season", label: "Seasons", left: true, render: (r) => esc(seasonsText(r)) },
  ];
  return answerCard({
    headline, sub: `${sub} · minimum ${min} ${q.stage ? kind : "games"} (add “minimum of 20 games” to change it)`, team: best.team,
    links: [[appearanceUrl(best.latest), `${best.name} profile`]],
    body: answerBars(rows, q.ascending, "Win %", { name: (r) => `<a href="${appearanceUrl(r.latest)}">${esc(r.name)}</a>`,
      detail: (r) => `${r.w}–${r.l} · ${[...r.teams].join("/")} · ${seasonsText(r)}`, value: (r) => r.pct, display: (r) => fmt(r.w, r.gp), unit: "%" })
      + table("ask-winpct", cols, rows.slice(0, 25), { sortable: false, scrollLabel: "Winning percentage" }),
    related: [`${best.name} win loss record`, ...related].slice(0, 4),
  });
}

// "Players who played 5+ years", "players who played 2 seasons": the seasons a player actually appeared in a box score, Seasons 76-89,
// across teams (a transfer is one player) and ignoring gaps: S80 and S84 is 2, Hill (ADU S80, DLSU S82) is 2, Lojera (ADU S80, DLSU S82 and S84) is 3.
// A season on a roster without playing (a reserve year, where the roster lists reserves) is counted separately, so Bautista and Macalalag are
// both 5 played and 6 with the reserve year. "N" alone means exactly N (played, or with the reserve year); "N+" or "at least N" means N or more.
function answerCareerLength(q) {
  const yearsNeeded = q.careerYears || 5;
  const exact = !!q.careerExact;
  const minSeason = 76, maxSeason = 89;
  const inRange = (key) => { const m = SEARCH.seasonByKey.get(key); return m && m.league === "UAAP" && m.division === "Men's" && m.number >= minSeason && m.number <= maxSeason; };
  const all = SEARCH.people
    .map((person) => {
      const mine = person.rows.filter((r) => inRange(r.season));
      if (!mine.length) return null;
      const number = (key) => SEARCH.seasonByKey.get(key).number;
      const played = [...new Set(mine.map((r) => number(r.season)))].sort((x, y) => x - y);
      const reserve = [...new Set((person.reserve || []).filter((r) => inRange(r.season)).map((r) => number(r.season)))].filter((n) => !played.includes(n));
      const total = played.length + reserve.length;
      const matches = exact ? played.length === yearsNeeded || (reserve.length > 0 && total === yearsNeeded) : total >= yearsNeeded;
      if (!matches) return null;
      const regular = mine.filter((r) => r.stage !== "playoffs");
      const gp = regular.reduce((n, r) => n + (r.gp || 0), 0);
      const pts = regular.reduce((n, r) => n + (r.pts_total || 0), 0);
      const bySeason = [...mine].sort((x, y) => number(x.season) - number(y.season));
      const path = []; // teams in the order played, so a transfer reads ADU → DLSU
      for (const r of bySeason) if (path.at(-1)?.team !== r.team) path.push({ team: r.team, season: r.season });
      return { id: person.id, name: person.name, latest: bySeason.at(-1), played: played.length, reserve: reserve.length, total, path,
        minSeason: played[0], maxSeason: played.at(-1), gp, ppg: gp ? pts / gp : null };
    })
    .filter(Boolean)
    .sort((a, b) => (b.played - a.played) || (b.total - a.total) || (b.gp - a.gp) || (a.minSeason - b.minSeason));
  const what = `${exact ? "exactly " : ""}${yearsNeeded}${exact ? "" : "+"} season${yearsNeeded === 1 && exact ? "" : "s"}`;
  if (!all.length) return answerCard({ headline: `No players played ${esc(what)} in the UAAP (Seasons ${minSeason}–${maxSeason}) on file.` });
  const rows = all.slice(0, 100);
  const best = rows[0];
  const reserveNote = (r) => (r.reserve ? ` (+${r.reserve} reserve)` : "");
  const headline = `<strong>${all.length} player${all.length === 1 ? "" : "s"}</strong> played ${esc(what)} in the UAAP (S${minSeason}–${maxSeason}), led by <a href="${playerUrl(best.latest)}">${esc(best.name)}</a> (${best.played} season${best.played === 1 ? "" : "s"}${reserveNote(best)}, ${best.minSeason === best.maxSeason ? `S${best.minSeason}` : `S${best.minSeason}–${best.maxSeason}`}).`;
  const teams = (r) => r.path.map((x) => teamChip(x.team, x.season)).join(' <span class="muted">→</span> ');
  const cols = [
    { key: "rank", label: "#", render: (r, i) => i + 1 },
    { key: "name", label: "Player", left: true, sticky: true, render: (r) => `<a href="${playerUrl(r.latest)}">${esc(r.name)}</a>` },
    { key: "played", label: "<strong>Played</strong>", render: (r) => `<strong>${r.played}</strong>` },
    { key: "reserve", label: "Reserve", render: (r) => (r.reserve ? `+${r.reserve}` : "—") },
    { key: "minSeason", label: "From", render: (r) => `S${r.minSeason}` },
    { key: "maxSeason", label: "To", render: (r) => `S${r.maxSeason}` },
    { key: "team", label: "Teams", left: true, render: teams },
    { key: "gp", label: "GP" },
    { key: "ppg", label: "PPG", render: (r) => (r.ppg == null ? "—" : r.ppg.toFixed(1)) },
  ];
  const reserveSeasons = [...new Set((SEARCH.people.flatMap((p) => p.reserve || [])).map((r) => SEARCH.seasonByKey.get(r.season)?.number))].filter(Boolean).sort((x, y) => x - y);
  const partial = SEARCH.seasons.filter((s) => inRange(s.key) && s.stats_complete === false && s.coverage?.[1])
    .map((s) => `Season ${s.number} has ${s.coverage[0]} of ${s.coverage[1]} elimination games`);
  const sub = `Seasons with a box-score appearance, counted across teams (a transfer is one player) and skipping gaps or sit-out years · "Reserve" = a roster season with no games, only where the roster lists reserves (Seasons ${numberRanges(reserveSeasons)}) · GP and PPG are regular season`
    + (partial.length ? ` · Box scores are incomplete: ${partial.join("; ")}, so a player's season there counts only if they appear in them` : "")
    + (all.length > rows.length ? ` · showing the top ${rows.length} of ${all.length}` : "");
  return answerCard({
    headline, sub,
    body: table("ask-career-length", cols, rows, { sortable: false, scrollLabel: "Players by seasons played" }),
    related: ["Players who played 1 season", "Players who played 2 seasons", "Players who played 3 seasons", "Players who played 5+ years"].filter((r) => normalizeText(r) !== normalizeText(q.raw)).slice(0, 3),
  });
}

// "Most SP accumulated", "total SP in history", "Quiambao career SP": Statistical Points added up (not per game), split into the
// 1st round, 2nd round and playoffs so the stacked bars show where they were earned. Season rows come from the search index;
// seasons whose box scores are incomplete are left out, as in the leader boards. UAAP only (the NCAA's PAV is not summed).
function answerSpTotals(q) {
  if (q.scope.league !== "UAAP") return answerUnknown(q, "Accumulated SP is a UAAP stat. The NCAA rates players by PAV per game, which has no round totals.");
  if (q.stage === "finals" || q.stage === "semifinals") return answerUnknown(q, "SP totals are kept for the 1st round, 2nd round and playoffs as a whole, not for the Finals alone.");
  const group = `${q.scope.league}|${q.scope.division}`;
  let pool = SEARCH.seasons.filter((s) => groupOf(s) === group && s.has_players);
  if (q.scope.explicit) pool = pool.filter((s) => q.scope.seasons.some((x) => x.key === s.key));
  const left = pool.filter((s) => s.stats_complete === false);
  const seasons = pool.filter((s) => s.stats_complete !== false);
  if (!seasons.length) return answerUnknown(q, "That season has no complete box scores on file, so its SP cannot be added up.");
  const keys = new Set(seasons.map((s) => s.key));
  const want = { r1: !q.stage || q.stage === "regular" || q.stage === "r1", r2: !q.stage || q.stage === "regular" || q.stage === "r2", playoffs: !q.stage || q.stage === "playoffs" };
  const bySeason = q.spBySeason || seasons.length === 1;
  const perSeason = new Map(); // one entry per player and season; the career board rolls these up
  const groups = perSeason;
  for (const r of SEARCH.people.flatMap((person) => person.rows)) {
    if (!keys.has(r.season)) continue;
    const unsplit = r.sp_r1 == null && r.sp_r2 == null && r.sp_reg ? r.sp_reg : 0; // a season with no round split counts in the total only
    const id = `${r.person}|${r.season}`;
    const g = groups.get(id) || { person: r.person, name: r.name, latest: r, teams: new Set(), seasons: new Set(), r1: 0, r2: 0, playoffs: 0, other: 0, meta: r.meta };
    g.r1 += want.r1 ? r.sp_r1 || 0 : 0;
    g.r2 += want.r2 ? r.sp_r2 || 0 : 0;
    g.playoffs += want.playoffs ? r.sp_po || 0 : 0;
    g.other += !q.stage || q.stage === "regular" ? unsplit : 0;
    g.teams.add(r.team); g.seasons.add(r.season);
    if (seasonOrder(r.meta) > seasonOrder(g.latest.meta)) { g.latest = r; g.meta = r.meta; }
    groups.set(id, g);
  }
  const person = q.people[0];
  const seasonRows = [...perSeason.values()].map((g) => ({ ...g, team: g.latest.team, season: g.latest.season, value: g.r1 + g.r2 + g.playoffs + g.other })).filter((r) => r.value > 0);
  const careers = new Map();
  for (const r of seasonRows) {
    const c = careers.get(r.person) || { ...r, teams: new Set(), seasons: new Set(), r1: 0, r2: 0, playoffs: 0, other: 0, value: 0 };
    for (const k of ["r1", "r2", "playoffs", "other", "value"]) c[k] += r[k];
    r.teams.forEach((t) => c.teams.add(t)); r.seasons.forEach((x) => c.seasons.add(x));
    if (seasonOrder(r.meta) > seasonOrder(c.meta)) { c.latest = r.latest; c.meta = r.meta; c.team = r.team; c.season = r.season; }
    careers.set(r.person, c);
  }
  const rows = (bySeason ? seasonRows : [...careers.values()])
    .sort((a, b) => (q.ascending ? a.value - b.value : b.value - a.value) || a.name.localeCompare(b.name));
  if (!rows.length) return answerUnknown(q);
  const fmt = (v) => Math.round(v).toLocaleString("en-US");
  const key = (stage, name) => `<i class="bar-key is-${stage}" aria-hidden="true"></i>${name}`;
  const kind = q.stage ? esc(STAGE_TEXT[q.stage].replace(/^the /, "")) + " " : bySeason ? "" : "career ";
  const sub = `Statistical Points added up over every game, not per game · <span class="bar-legend-inline">${key("r1", "1st round")} ${key("r2", "2nd round")} ${key("playoffs", "Playoffs")}</span>`
    + ` · UAAP ${esc(numberRanges(seasons.map((s) => s.number)))}${left.length ? `; Season${left.length > 1 ? "s" : ""} ${esc(numberRanges(left.map((s) => s.number)))} left out (incomplete box scores)` : ""}`;
  const partsOf = (r) => [["r1", r.r1], ["r2", r.r2], ["playoffs", r.playoffs]].map(([k, v]) => ({ key: k, value: v, display: fmt(v) }));
  const colHead = (stage, name) => key(stage, name);
  // "1,637 in the 1st round, 1,611 in the 2nd round, 531 in the playoffs": a named round leaves out the others
  const splitText = (x) => [["1st round", x.r1, !q.stage || x.r1 > 0], ["2nd round", x.r2, !q.stage || x.r2 > 0], ["playoffs", x.playoffs, x.playoffs > 0]]
    .filter(([, , show]) => show).map(([name, v]) => `${fmt(v)} in the ${name}`).join(", ");
  const cell = (v) => (v ? fmt(v) : "—");
  const related = ["Most SP accumulated in a season", "Most points in history", "Most games played", "Highest winning percentage minimum 10 games"];

  if (person) {
    const mine = seasonRows.filter((r) => r.person === person.id);
    const all = careers.get(person.id);
    if (!mine.length || !all) return answerUnknown(q, `${person.name} has no SP on file in that scope.`);
    const rank = [...careers.values()].filter((c) => c.value > all.value).length + 1;
    const cols = [
      { key: "season", label: "Season", left: true, render: (r) => `<a href="${appearanceUrl(r.latest)}">${esc(seasonTag(r.meta))}</a>` },
      { key: "team", label: "Team", left: true, render: (r) => teamChip(r.team, r.season) },
      { key: "value", label: "<strong>Total SP</strong>", render: (r) => `<strong>${fmt(r.value)}</strong>` },
      { key: "r1", label: colHead("r1", "1st round"), render: (r) => cell(r.r1) },
      { key: "r2", label: colHead("r2", "2nd round"), render: (r) => cell(r.r2) },
      { key: "playoffs", label: colHead("playoffs", "Playoffs"), render: (r) => cell(r.playoffs) },
    ];
    const bySeasonRows = [...mine].sort((a, b) => seasonOrder(a.meta) - seasonOrder(b.meta));
    const split = splitText(all);
    return answerCard({
      headline: `<a href="${appearanceUrl(mine[0].latest)}">${esc(person.name)}</a> has accumulated <strong>${fmt(all.value)} SP</strong> (${esc(split)}), ${esc(ordinal(rank))} ${esc(spanTextSp(q, seasons))}.`,
      sub, team: person.latest.team,
      body: table("ask-sp-player", cols, bySeasonRows, { sortable: false, scrollLabel: "SP by season" }),
      related: [`${person.name} career points`, ...related].slice(0, 4),
    });
  }

  const best = rows[0];
  const cols = [
    { key: "rank", label: "#", render: (r, i) => i + 1 },
    { key: "name", label: "Player", left: true, sticky: true, render: (r) => `<a href="${appearanceUrl(r.latest)}">${esc(r.name)}</a>` },
    { key: "team", label: "Team", left: true, render: (r) => [...r.teams].map((t) => teamChip(t, r.season)).join(" ") },
    { key: "season", label: bySeason ? "Season" : "Seasons", left: true, render: (r) => esc(bySeason ? seasonTag(r.meta) : seasonsText(r)) },
    { key: "value", label: "<strong>Total SP</strong>", render: (r) => `<strong>${fmt(r.value)}</strong>` },
    { key: "r1", label: colHead("r1", "1st round"), render: (r) => cell(r.r1) },
    { key: "r2", label: colHead("r2", "2nd round"), render: (r) => cell(r.r2) },
    { key: "playoffs", label: colHead("playoffs", "Playoffs"), render: (r) => cell(r.playoffs) },
  ];
  const split = splitText(best);
  const when = bySeason ? (seasons.length === 1 ? `in ${esc(seasonTitle(seasons[0]))}` : `in a single season (${esc(seasonTag(best.meta))})`) : esc(spanTextSp(q, seasons));
  return answerCard({
    headline: `<a href="${appearanceUrl(best.latest)}">${esc(best.name)}</a> has the ${q.ascending ? "fewest" : "most"} ${kind}SP accumulated ${when}: <strong>${fmt(best.value)}</strong> (${esc(split)}).`,
    sub, team: best.team,
    links: [[appearanceUrl(best.latest), `${best.name} profile`]],
    body: answerBars(rows, q.ascending, "SP accumulated", { name: (r) => `<a href="${appearanceUrl(r.latest)}">${esc(r.name)}</a>`,
      detail: (r) => `${[...r.teams].join("/")} · ${bySeason ? seasonTag(r.meta) : seasonsText(r)}`, value: (r) => r.value, display: (r) => fmt(r.value),
      parts: partsOf, unit: "SP" })
      + table("ask-sp-totals", cols, rows.slice(0, 25), { sortable: false, scrollLabel: "SP accumulated" }),
    related: related.slice(0, 4),
  });
}
const spanTextSp = (q, seasons) => (q.scope.explicit && seasons.length === 1 ? `in ${seasonTitle(seasons[0])}` : `in UAAP history (Seasons ${numberRanges(seasons.map((s) => s.number))})`);

// "Lagat points per quarter", "ppg by quarter", "best 4th quarter ppg": scoring averages by quarter over the games with a breakdown
// (regular season unless a stage is named, like the season PPG).
function answerQuarterAverages(q, pool, sub, related) {
  const person = q.people[0];
  const n = q.quarterNo;
  const label = ["", "1st", "2nd", "3rd", "4th"];
  const rowsOf = (list) => {
    const groups = new Map();
    for (const r of list) {
      const id = q.scope.explicit || person ? `${r.person}|${r.season}` : r.person;
      const g = groups.get(id) || { person: r.person, name: r.name, latest: r, gp: 0, q: [0, 0, 0, 0, 0], pts: 0, teams: new Set(), seasons: new Set() };
      g.gp++; g.teams.add(r.team); g.seasons.add(r.season);
      [r.q1, r.q2, r.q3, r.q4, r.ot].forEach((v, i) => { g.q[i] += v || 0; });
      g.pts += r.pts;
      if (seasonOrder(r.meta) > seasonOrder(g.latest.meta) || (r.season === g.latest.season && r.game_id > g.latest.game_id)) g.latest = r;
      groups.set(id, g);
    }
    return [...groups.values()].map((g) => ({ ...g, season: g.latest.season, meta: g.latest.meta, team: g.latest.team,
      avg: g.q.map((v) => v / g.gp), ppg: g.q.reduce((a, b) => a + b, 0) / g.gp }));
  };
  const f = (v) => v.toFixed(1);
  const scopeNote = q.stage ? "" : " · regular season";
  if (person) {
    const own = pool.filter((r) => q.stage || r.stage === "r1" || r.stage === "r2");
    if (!own.length) return answerCard({ headline: `${esc(person.name)} has no games with a points-by-quarter breakdown${q.stage ? " in that stage" : " in the regular season"}.`, sub, related });
    const seasons = rowsOf(own).sort((a, b) => seasonOrder(a.meta) - seasonOrder(b.meta));
    const all = rowsOf(own.map((r) => ({ ...r, season: "all", meta: r.meta })))[0];
    const total = { gp: own.length, q: [0, 0, 0, 0, 0] };
    own.forEach((r) => [r.q1, r.q2, r.q3, r.q4, r.ot].forEach((v, i) => { total.q[i] += v || 0; }));
    const avg = total.q.map((v) => v / total.gp);
    const name = all.name;
    const cols = [
      { key: "season", label: "Season", left: true, render: (r) => (r.career ? "<strong>Career</strong>" : `<a href="${appearanceUrl(r.latest)}">${esc(seasonTag(r.meta))}</a>`) },
      { key: "team", label: "Team", left: true, render: (r) => (r.career ? "" : [...r.teams].map((t) => teamChip(t, r.season)).join(" ")) },
      { key: "gp", label: "GP" },
      { key: "ppg", label: "<strong>PPG</strong>", render: (r) => `<strong>${f(r.ppg)}</strong>` },
      ...[0, 1, 2, 3].map((i) => ({ key: "q" + i, label: `Q${i + 1}`, render: (r) => f(r.avg[i]) })),
      ...(total.q[4] ? [{ key: "ot", label: "OT", render: (r) => f(r.avg[4]) }] : []),
    ];
    const rowsShown = [...seasons, { career: true, gp: total.gp, ppg: avg.reduce((a, b) => a + b, 0), avg }];
    return answerCard({
      headline: `<a href="${appearanceUrl(all.latest)}">${esc(name)}</a> scores <strong>${f(avg[0])}</strong> in the 1st quarter, <strong>${f(avg[1])}</strong> in the 2nd, <strong>${f(avg[2])}</strong> in the 3rd and <strong>${f(avg[3])}</strong> in the 4th${total.q[4] ? `, plus ${f(avg[4])} in overtime` : ""}: ${f(avg.reduce((a, b) => a + b, 0))} points per game over ${total.gp} games with a breakdown.`,
      sub: `${sub}${scopeNote}`, team: all.team, links: [[appearanceUrl(all.latest), `${name} profile`]],
      body: table("ask-quarter-avg-player", cols, rowsShown, { sortable: false, scrollLabel: "Points per game by quarter" }),
      related: [`${name} games played`, ...related].slice(0, 4),
    });
  }
  const list = pool.filter((r) => q.stage || r.stage === "r1" || r.stage === "r2");
  const min = q.scope.explicit ? 8 : 10;
  const rows = rowsOf(list).filter((r) => r.gp >= min);
  if (!rows.length) return answerCard({ headline: `No player has ${min}+ games with a points-by-quarter breakdown in that scope.`, sub, related });
  const key = (r) => (n ? r.avg[n - 1] : r.ppg);
  rows.sort((a, b) => (q.ascending ? key(a) - key(b) : key(b) - key(a)) || b.gp - a.gp);
  const best = rows[0];
  const what = n ? `${label[n]}-quarter scoring average` : "scoring average";
  const cols = [
    { key: "rank", label: "#", render: (r, i) => i + 1 },
    { key: "name", label: "Player", left: true, sticky: true, render: (r) => `<a href="${appearanceUrl(r.latest)}">${esc(r.name)}</a>` },
    { key: "v", label: `<strong>${n ? "Q" + n : "PPG"}</strong>`, render: (r) => `<strong>${f(key(r))}</strong>` },
    { key: "gp", label: "GP" },
    ...[0, 1, 2, 3].filter((i) => i !== n - 1).map((i) => ({ key: "q" + i, label: `Q${i + 1}`, render: (r) => f(r.avg[i]) })),
    { key: "ppg", label: "PPG", render: (r) => f(r.ppg) },
    { key: "team", label: "Team", left: true, render: (r) => [...r.teams].map((t) => teamChip(t, r.season)).join(" ") },
    { key: "season", label: "Seasons", left: true, render: (r) => esc(seasonsText(r)) },
  ];
  return answerCard({
    headline: `<a href="${appearanceUrl(best.latest)}">${esc(best.name)}</a> has the ${q.ascending ? "lowest" : "highest"} ${what}: <strong>${f(key(best))}</strong> over ${best.gp} games (${esc(seasonsText(best))}, ${esc([...best.teams].join("/"))}).`,
    sub: `${sub}${scopeNote} · minimum ${min} games with a breakdown`, team: best.team,
    links: [[appearanceUrl(best.latest), `${best.name} profile`]],
    body: answerBars(rows, q.ascending, n ? `${label[n]} quarter PPG` : "PPG", { name: (r) => `<a href="${appearanceUrl(r.latest)}">${esc(r.name)}</a>`,
      detail: (r) => `${[...r.teams].join("/")} · ${seasonsText(r)} · ${r.gp} GP`, value: (r) => key(r), display: (r) => f(key(r)) })
      + table("ask-quarter-avg", cols, rows.slice(0, 25), { sortable: false, scrollLabel: "Points per game by quarter" }),
    related: [`${best.name} points per quarter`, ...related].slice(0, 4),
  });
}

// A player's points in one quarter. Only some games have them (Season 79-81 sheets, Season 87-89 play-by-play), so every answer says
// how many games it rests on.
function answerQuarterPoints(q) {
  const person = q.people[0];
  const all = GAMES.quarters || [];
  const n = q.quarterNo;
  const keys = q.scope.explicit ? new Set(q.scope.seasons.map((s) => s.key)) : null;
  const pool = all.filter((r) => (!keys || keys.has(r.season)) && inStage(r, q.stage) && (!q.teams.length || q.teams.includes(r.team))
    && (!person || r.person === person.id));
  const games = new Set(pool.map((r) => `${r.season}|${r.game_id}`)).size;
  const seasonsUsed = [...new Set(all.map((r) => r.season))].map((s) => seasonTag(SEARCH.seasonByKey.get(s))).join(", ");
  const sub = `Points by quarter · games with a breakdown: ${seasonsUsed}, ${new Set(all.map((r) => `${r.season}|${r.game_id}`)).size} games (official sheets for Seasons 76, 77 and 79 to 81, play-by-play for 87-89) · overtime points are not in a quarter`;
  const related = ["Most points in the 4th quarter", "Most points in the 1st quarter", "Most points in the 3rd quarter", "Most points in a game"]
    .filter((r) => normalizeText(r) !== normalizeText(q.raw)).slice(0, 3);
  if (!pool.length) {
    return answerCard({ headline: `No game with a points-by-quarter sheet matches that question.`, sub, related });
  }
  if (q.quarterAverage) return answerQuarterAverages(q, pool, sub, related);
  const cols = (quarter) => [
    { key: "rank", label: "#", render: (r, i) => i + 1 },
    { key: "name", label: "Player", left: true, sticky: true, render: (r) => `<a href="${appearanceUrl(r)}">${esc(r.name)}</a>` },
    ...(quarter ? [{ key: "v", label: `<strong>Q${quarter}</strong>`, render: (r) => `<strong>${r["q" + quarter]}</strong>` }] : []),
    ...[1, 2, 3, 4].filter((k) => k !== quarter).map((k) => ({ key: "q" + k, label: `Q${k}` })),
    { key: "ot", label: "OT", render: (r) => r.ot || "" },
    { key: "pts", label: "PTS" },
    { key: "team", label: "Team", left: true, render: (r) => teamChip(r.team, r.season) },
    { key: "date", label: "Game", left: true, render: (r) => `<a href="${gameUrl(r)}">${esc(r.game?.date || "Game " + r.game_id)}</a> <span class="muted small">${esc(seasonTag(r.meta))}</span>` },
    { key: "opp", label: "Opp", left: true, render: (r) => teamChip(r.opp, r.season) },
  ];
  const ordinal = ["", "1st", "2nd", "3rd", "4th"];
  if (person) {
    const rows = pool.slice().sort((a, b) => (n ? b["q" + n] - a["q" + n] : b.pts - a.pts));
    const sum = (k) => rows.reduce((s, r) => s + r[k], 0);
    const best = rows[0];
    const headline = n
      ? `<a href="${appearanceUrl(best)}">${esc(best.name)}</a>'s best ${ordinal[n]} quarter: <strong>${best["q" + n]} points</strong> vs ${esc(searchTeamName(best.opp, best.season))} (${esc(seasonTag(best.meta))}). Over ${rows.length} games with the breakdown, ${sum("q" + n)} of ${sum("pts")} points came in the ${ordinal[n]} quarter.`
      : `<a href="${appearanceUrl(best)}">${esc(best.name)}</a> scored ${sum("q1")} in the 1st quarter, ${sum("q2")} in the 2nd, ${sum("q3")} in the 3rd and ${sum("q4")} in the 4th over ${rows.length} games with the breakdown.`;
    return answerCard({ headline, sub, team: best.team, links: [[appearanceUrl(best), `${best.name} profile`]],
      body: table("ask-quarters-player", cols(n), rows.slice(0, 25), { sortable: false, scrollLabel: "Points by quarter" }), related });
  }
  if (n && q.quarterTotal) {
    const groups = new Map();
    for (const r of pool) {
      const id = q.quarterBySeason || q.scope.explicit ? `${r.person}|${r.season}` : r.person;
      const g = groups.get(id) || { person: r.person, name: r.name, latest: r, gp: 0, total: 0, pts: 0, teams: new Set(), seasons: new Set() };
      g.gp++; g.total += r["q" + n] || 0; g.pts += r.pts; g.teams.add(r.team); g.seasons.add(r.season);
      if (seasonOrder(r.meta) > seasonOrder(g.latest.meta) || (r.season === g.latest.season && r.game_id > g.latest.game_id)) g.latest = r;
      groups.set(id, g);
    }
    const rows = [...groups.values()].map((g) => ({ ...g, season: g.latest.season, meta: g.latest.meta, team: g.latest.team }))
      .sort((a, b) => (q.ascending ? a.total - b.total : b.total - a.total) || b.gp - a.gp);
    const best = rows[0];
    const span = q.quarterBySeason || q.scope.explicit ? seasonTag(best.meta) : seasonsText(best);
    const headline = `<a href="${appearanceUrl(best.latest)}">${esc(best.name)}</a> has the ${q.ascending ? "fewest" : "most"} ${ordinal[n]}-quarter points${q.quarterBySeason ? " in a season" : q.scope.explicit ? "" : " in history"}: <strong>${best.total}</strong> over ${best.gp} games with a breakdown (${esc(span)}, ${esc([...best.teams].join("/"))}).`;
    return answerCard({ headline, sub: `${sub} · totals count only games with a breakdown, so players in partly covered seasons are undercounted`, team: best.team,
      links: [[appearanceUrl(best.latest), `${best.name} profile`]],
      body: answerBars(rows, q.ascending, `${ordinal[n]} quarter points`, { name: (r) => `<a href="${appearanceUrl(r.latest)}">${esc(r.name)}</a>`,
        detail: (r) => `${[...r.teams].join("/")} · ${seasonsText(r)} · ${r.gp} GP`, value: (r) => r.total, display: (r) => String(r.total) })
        + table("ask-quarters-total", [
          { key: "rank", label: "#", render: (r, i) => i + 1 },
          { key: "name", label: "Player", left: true, sticky: true, render: (r) => `<a href="${appearanceUrl(r.latest)}">${esc(r.name)}</a>` },
          { key: "total", label: `<strong>Q${n} PTS</strong>`, render: (r) => `<strong>${r.total}</strong>` },
          { key: "gp", label: "GP" },
          { key: "per", label: "Per game", render: (r) => (r.total / r.gp).toFixed(1) },
          { key: "pts", label: "Total PTS" },
          { key: "team", label: "Team", left: true, render: (r) => [...r.teams].map((t) => teamChip(t, r.season)).join(" ") },
          { key: "season", label: "Seasons", left: true, render: (r) => esc(seasonsText(r)) },
        ], rows.slice(0, 25), { sortable: false, scrollLabel: "Quarter points total" }),
      related: [`Most points in the ${ordinal[n]} quarter`, `Most points in the ${ordinal[n]} quarter in a season`, ...related].slice(0, 3) });
  }
  if (n) {
    const rows = pool.slice().sort((a, b) => (q.ascending ? a["q" + n] - b["q" + n] : b["q" + n] - a["q" + n]) || b.pts - a.pts);
    const best = rows[0];
    const tied = rows.filter((r) => r["q" + n] === best["q" + n]).length - 1;
    const headline = `<a href="${appearanceUrl(best)}">${esc(best.name)}</a> has the ${q.ascending ? "fewest" : "most"} points in the ${ordinal[n]} quarter: <strong>${best["q" + n]}</strong> vs ${esc(searchTeamName(best.opp, best.season))} on ${esc(best.game?.date || "")} (${esc(seasonTag(best.meta))})${tied ? `, tied with ${tied} other${tied === 1 ? "" : "s"}` : ""}.`;
    return answerCard({ headline, sub, team: best.team, links: [[gameUrl(best), "Box score"], [appearanceUrl(best), `${best.name} profile`]],
      body: answerBars(rows, q.ascending, `${ordinal[n]} quarter`, { name: (r) => `<a href="${appearanceUrl(r)}">${esc(r.name)}</a>`,
        detail: (r) => `${r.team} vs ${r.opp} · ${seasonTag(r.meta)}`, value: (r) => r["q" + n], display: (r) => String(r["q" + n]) })
        + table("ask-quarters", cols(n), rows.slice(0, 25), { sortable: false, scrollLabel: "Points in the quarter" }),
      related });
  }
  // "points by quarter": the best single quarter of each
  const bestOf = [1, 2, 3, 4].map((k) => pool.slice().sort((a, b) => b["q" + k] - a["q" + k])[0]);
  const rows = bestOf.map((r, i) => ({ ...r, quarter: i + 1, value: r["q" + (i + 1)] }));
  return answerCard({
    headline: `The most points in a single quarter: ${rows.map((r) => `<strong>${r.value}</strong> in the ${ordinal[r.quarter]} (${esc(r.name)})`).join(", ")}.`,
    sub, team: rows[0].team,
    body: table("ask-quarters-best", [
      { key: "quarter", label: "Quarter", left: true, render: (r) => ordinal[r.quarter] },
      { key: "value", label: "<strong>PTS</strong>", render: (r) => `<strong>${r.value}</strong>` },
      { key: "name", label: "Player", left: true, render: (r) => `<a href="${appearanceUrl(r)}">${esc(r.name)}</a>` },
      { key: "team", label: "Team", left: true, render: (r) => teamChip(r.team, r.season) },
      { key: "opp", label: "Opp", left: true, render: (r) => teamChip(r.opp, r.season) },
      { key: "date", label: "Game", left: true, render: (r) => `<a href="${gameUrl(r)}">${esc(r.game?.date || "Game " + r.game_id)}</a>` },
    ], rows, { sortable: false, scrollLabel: "Best quarter" }),
    related,
  });
}

// Technical fouls and dunks are not in any box score on file: say so and point to what the site does have.
function answerUnavailable(q) {
  const dunks = /dunk/.test(String(q.raw).toLowerCase());
  const head = dunks ? "Dunks" : "Technical fouls";
  return answerCard({
    headline: `<strong>${esc(head)}</strong> are not searchable by player yet.`,
    sub: `Player ${dunks ? "dunks" : "technical fouls"} are only in the play-by-play (Seasons 87-89) and the team counts printed on the Season 80-82 stat sheets; no box score lists them, so the site cannot rank them across seasons today.`,
    related: ["Most fouls in a game", "Most career fouls", "Most blocks in a game", "Most free throws made in history"],
  });
}

function answerCareerTotals(q) {
  const key = q.stat;
  const def = STAT_DEFS[key];
  const seasons = gameScopeSeasons(q);
  const person = q.people[0];
  const minimum = q.stage && q.stage !== "regular" ? PCT_MINIMUM.stage : PCT_MINIMUM.career;
  const rate = def.pct || def.ratio; // a percentage or ratio, not a count
  const rows = aggregate(scopedAppearances(q, seasons))
    .map((r) => ({ ...r, value: rate ? statOf(r, key, minimum) : r[key] }))
    .filter((r) => r.value != null)
    .sort((a, b) => (q.ascending ? a.value - b.value : b.value - a.value) || a.gp - b.gp);
  if (!rows.length) return answerUnknown(q);
  const shown = (v) => (def.ratio ? Number(v).toFixed(2) : def.pct ? Number(v).toFixed(1) : Math.round(v).toLocaleString("en-US")); // minutes are summed decimals
  const perGameText = (r) => (rate || !r.gp ? "" : `, ${(r.value / r.gp).toFixed(1)} per game`);
  const kind = q.stage ? STAGE_GAME[q.stage] : "career";
  const where = esc(spanText(q, seasons));
  const sub = `${q.stage ? esc(capitalize(STAGE_TEXT[q.stage].replace(/^the /, ""))) + " games only" : "Regular season and playoffs combined; seeding games excluded"}${rate ? ` · minimum ${minimum[key]} ${def.ratio ? "assists" : "attempts"}` : ""} · ${esc(gamesCoverageText(seasons))}`;
  const related = [`Most ${def.label} in a game`, `Most ${def.label} in the Finals`, "Most games played", "50 40 90"];

  if (person) {
    const mine = rows.find((r) => r.person === person.id);
    if (!mine) return answerUnknown(q, `${person.name} has no ${q.stage ? STAGE_GAME[q.stage] + " " : ""}games in the box scores on file.`);
    const rank = rows.filter((r) => (q.ascending ? r.value < mine.value : r.value > mine.value)).length + 1;
    const own = q.scope.explicit && seasons.length === 1 ? (q.stage ? STAGE_GAME[q.stage] : "") : kind; // "career" only across seasons
    const value = rate ? `a ${shown(mine.value)}${def.pct ? "%" : ""} ${own} ${def.label}`.replace(/\s+/g, " ") : `${shown(mine.value)} ${own} ${def.label}`.replace(/\s+/g, " ");
    const detail = def.ratio ? `(${mine.ast} AST, ${mine.tov} TOV) in ${mine.gp} games` : def.pct ? `(${mine[PCT_PARTS[key][0]]}-${mine[PCT_PARTS[key][1]]}) in ${mine.gp} games` : `in ${mine.gp} games${perGameText(mine).replace(/^, /, " (")})`;
    const place = `${rank === 1 ? "the" : ordinal(rank)} ${q.ascending ? (rate ? "lowest" : "fewest") : rate ? "best" : "most"}${rate ? ` among players with ${minimum[key]}+ ${def.ratio ? "assists" : "attempts"}` : ""}`;
    const headline = `<a href="${appearanceUrl(mine.latest)}">${esc(mine.name)}</a> has <strong>${esc(value)}</strong> ${esc(detail)}, ${esc(seasonsText(mine))}: <strong>${esc(place)}</strong> ${where}.`;
    const bySeason = aggregate(scopedAppearances(q, seasons).filter((r) => r.person === person.id), { bySeason: true })
      .map((r) => ({ ...r, value: rate ? statOf(r, key, null) : r[key] }))
      .sort((a, b) => seasonOrder(a.meta) - seasonOrder(b.meta));
    return answerCard({
      headline, sub, team: mine.team,
      links: [[appearanceUrl(mine.latest), `${mine.name} profile`]],
      body: table("ask-totals-player", totalsColumns(key, { seasonCol: true }).filter((c) => c.key !== "rank" && c.key !== "name"), bySeason.filter((r) => r.value != null), { sortable: false, scrollLabel: "By season" }),
      related: [`Most ${kind} ${def.label}`, `${mine.name} career high`, `${mine.name} games played`, ...related].slice(0, 4),
    });
  }

  const best = rows[0];
  const parts = (r) => (def.ratio ? `${r.ast} AST, ${r.tov} TOV` : `${r[PCT_PARTS[key]?.[0]]}-${r[PCT_PARTS[key]?.[1]]}`);
  const headline = rate
    ? `<a href="${appearanceUrl(best.latest)}">${esc(best.name)}</a> has the ${q.ascending ? "lowest" : "best"} ${esc(kind)} ${esc(def.label)} ${where}: <strong>${def.ratio ? shown(best.value) : countText(best.value, key)}</strong> (${parts(best)}${def.ratio ? ` in ${best.gp} games` : ""}).`
    : `<a href="${appearanceUrl(best.latest)}">${esc(best.name)}</a> has the ${q.ascending ? "fewest" : "most"} ${esc(kind)} ${esc(def.label)} ${where}: <strong>${shown(best.value)}</strong> in ${best.gp} games${perGameText(best)} (${esc(seasonsText(best))}).`;
  return answerCard({
    headline, team: best.team, sub,
    links: [[appearanceUrl(best.latest), `${best.name} profile`]],
    body: answerBars(rows, q.ascending, "Career totals", { name: (r) => `<a href="${appearanceUrl(r.latest)}">${esc(r.name)}</a>`,
      detail: (r) => `${[...r.teams].join("/")} · ${seasonsText(r)}`, value: (r) => r.value, display: (r) => shown(r.value),
      parts: rate ? null : stageParts(q, key, shown), unit: def.label })
      + table("ask-totals", totalsColumns(key), rows.slice(0, 25), { sortable: false, scrollLabel: "Career totals" }),
    related: [`${best.name} career ${def.label}`, `Most ${def.label} in a game`, `Most ${def.label} in the Finals`, "Most games played"],
  });
}

function answerStageStats(q) {
  const seasons = gameScopeSeasons(q);
  if (!q.scope.explicit && !q.perGameWords) return answerCareerTotals(q); // "most points in the Finals" = all-time Finals totals
  const key = q.stat;
  const def = STAT_DEFS[key];
  const minGames = { finals: 2, semifinals: 1, playoffs: 2, r1: 4, r2: 4 }[q.stage] || 1;
  const perGame = q.perGameWords && !def.pct && !def.ratio;
  const rows = aggregate(scopedAppearances(q, seasons), { bySeason: true })
    .filter((r) => !perGame || r.gp >= minGames)
    .map((r) => ({ ...r, value: def.pct || def.ratio ? statOf(r, key, PCT_MINIMUM.stage) : perGame ? r[key] / r.gp : r[key] }))
    .filter((r) => r.value != null)
    .sort((a, b) => (q.ascending ? a.value - b.value : b.value - a.value));
  if (!rows.length) return answerUnknown(q, `No ${STAGE_GAME[q.stage]} games match that question.`);
  const best = rows[0];
  const value = perGame ? `${best.value.toFixed(1)} ${def.short}` : countText(best.value, key);
  const where = q.scope.explicit ? `of ${seasonTitle(best.meta)}` : spanText(q, seasons);
  const headline = `<a href="${appearanceUrl(best.latest)}">${esc(best.name)}</a> ${perGame ? "averaged" : "had"} the ${q.ascending ? "fewest" : "most"} ${esc(def.label)} in ${esc(STAGE_TEXT[q.stage])} ${esc(where)}: <strong>${value}</strong> in ${best.gp} game${best.gp === 1 ? "" : "s"}${q.scope.explicit ? "" : ` (${esc(seasonTag(best.meta))})`}.`;
  return answerCard({
    headline, team: best.team,
    sub: `${perGame ? `Per game, minimum ${minGames} game${minGames === 1 ? "" : "s"}` : "Totals"} · ${esc(STAGE_TEXT[q.stage])}`,
    links: [[appearanceUrl(best.latest), `${best.name} profile`]],
    body: answerBars(rows, q.ascending, "Players", { name: (r) => `<a href="${appearanceUrl(r.latest)}">${esc(r.name)}</a>`,
      detail: (r) => `${[...r.teams].join("/")} · ${seasonTag(r.meta)}`, value: (r) => r.value,
      display: (r) => (def.ratio ? Number(r.value).toFixed(2) : def.pct || perGame ? Number(r.value).toFixed(1) : r.value.toLocaleString("en-US")) })
      + table("ask-stage", totalsColumns(key, { perGame, seasonCol: true }), rows.slice(0, 25), { sortable: false, scrollLabel: "Players" }),
    related: [`Most ${def.label} in a ${STAGE_GAME[q.stage]} game`, `Most ${def.label} in ${STAGE_TEXT[q.stage]} history`],
  });
}

function answerSplits(q) {
  const [a, b, c] = q.split;
  const any = a + b + c === 0;
  const career = q.mode === "career";
  const fromGames = career || (q.stage && q.stage !== "regular");
  // season splits need regular-season rows (a season may have only Final Four box scores)
  const seasons = gameScopeSeasons(q).filter((s) => fromGames || s.has_players);
  const minimum = fromGames ? (career && !q.stage ? PCT_MINIMUM.career : PCT_MINIMUM.stage) : null;
  let rows;
  if (fromGames) {
    rows = aggregate(scopedAppearances(q, seasons), { bySeason: !career })
      .map((r) => ({ ...r, fg: statOf(r, "fg_pct", minimum), fg3: statOf(r, "fg3_pct", minimum), ft: statOf(r, "ft_pct", minimum),
        link: appearanceUrl(r.latest), label: career ? seasonsText(r) : seasonTag(r.meta), ppg: r.gp ? r.pts / r.gp : null,
        fgaShown: r.fga, fg3aShown: r.fg3a, ftaShown: r.fta }));
  } else {
    const keys = new Set(seasons.map((s) => s.key));
    rows = SEARCH.players.filter((r) => keys.has(r.season) && r.stage !== "playoffs" && (!q.teams.length || q.teams.includes(r.team))
      && ["fg_pct", "fg3_pct", "ft_pct"].every((k) => qualifiedFor(r, k)))
      .map((r) => ({ ...r, fg: r.fg_pct, fg3: r.fg3_pct, ft: r.ft_pct, link: playerUrl(r), label: seasonTag(r.meta), ppg: r.pts,
        teams: new Set([r.team]), fgaShown: r.fga_total, fg3aShown: r.fg3a_total, ftaShown: r.fta_total }));
  }
  rows = rows.filter((r) => r.fg != null && r.fg3 != null && r.ft != null)
    .map((r) => ({ ...r, sum: r.fg + r.fg3 + r.ft, short: Math.max(0, a - r.fg) + Math.max(0, b - r.fg3) + Math.max(0, c - r.ft) }));
  if (!rows.length) return answerUnknown(q, "No players have enough attempts for a shooting split in that range.");
  const matches = rows.filter((r) => r.short === 0).sort((x, y) => y.sum - x.sum);
  const shown = (any || matches.length ? matches : [...rows].sort((x, y) => x.short - y.short || y.sum - x.sum)).slice(0, 25);
  const fmt = (r) => `${r.fg.toFixed(1)} / ${r.fg3.toFixed(1)} / ${r.ft.toFixed(1)}`;
  const where = esc(spanText(q, seasons));
  const unit = career ? "career" : fromGames ? `${STAGE_GAME[q.stage]} run` : "season";
  const target = `${a}/${b}/${c}`;
  const top = shown[0];
  const headline = any
    ? `<a href="${top.link}">${esc(top.name)}</a> has the best shooting split for a ${esc(unit)} ${where}: <strong>${fmt(top)}</strong> (${esc(top.label)}).`
    : matches.length
      ? `<strong>${matches.length}</strong> player${matches.length === 1 ? "" : "s"} shot ${target} or better for a ${esc(unit)} ${where}, led by <a href="${top.link}">${esc(top.name)}</a> at <strong>${fmt(top)}</strong> (${esc(top.label)}).`
      : `No player shot ${target} for a ${esc(unit)} ${where}. The closest was <a href="${top.link}">${esc(top.name)}</a> at <strong>${fmt(top)}</strong> (${esc(top.label)}).`;
  const pctCell = (value, goal, attempts, label) =>
    `<strong class="${goal && value >= goal ? "split-hit" : ""}">${value.toFixed(1)}</strong> <span class="muted small">${attempts} ${label}</span>`;
  const cols = [
    { key: "rank", label: "#", render: (r, i) => i + 1 },
    { key: "name", label: "Player", left: true, sticky: true, render: (r) => `<a href="${r.link}">${esc(r.name)}</a>${!career && r.rookie ? ROOKIE_BADGE : ""}` },
    { key: "team", label: "Team", left: true, render: (r) => [...r.teams].map((t) => teamChip(t, r.season)).join(" ") },
    { key: "label", label: career ? "Seasons" : "Season", left: true, render: (r) => esc(r.label) },
    { key: "gp", label: "GP" },
    { key: "fg", label: "<strong>FG%</strong>", render: (r) => pctCell(r.fg, a, r.fgaShown, "FGA") },
    { key: "fg3", label: "<strong>3P%</strong>", render: (r) => pctCell(r.fg3, b, r.fg3aShown, "3PA") },
    { key: "ft", label: "<strong>FT%</strong>", render: (r) => pctCell(r.ft, c, r.ftaShown, "FTA") },
    { key: "sum", label: "Total", title: "FG% + 3P% + FT%", render: (r) => r.sum.toFixed(1) },
    { key: "ppg", label: "PPG", render: (r) => (r.ppg == null ? "—" : r.ppg.toFixed(1)) },
  ];
  return answerCard({
    headline, team: top.team || [...top.teams][0],
    sub: `FG% / 3P% / FT% · ${minimum ? `minimum ${minimum.fg_pct} FGA, ${minimum.fg3_pct} 3PA and ${minimum.ft_pct} FTA` : "each season's leader-board attempt minimums"}${!any && !matches.length ? " · closest players shown" : ""}`,
    body: table("ask-splits", cols, shown, { sortable: false, scrollLabel: "Shooting splits" }),
    related: ["50 40 90", "40 40 80", "45 45 90", "Best shooting split career", "50 40 90 NCAA"]
      .filter((r) => normalizeText(r) !== normalizeText(q.raw)).slice(0, 4),
  });
}

function answerTeamStats(q) {
  if (STAT_DEFS[q.stat]?.ratio) return answerUnknown(q, "Team assist-to-turnover ratios are not available yet. Try \"best assist to turnover ratio\" for players.");
  const seasons = gameScopeSeasons(q);
  const keys = new Set(seasons.map((s) => s.key));
  const text = q.text;
  let key = q.stat || "pts";
  let ascending = q.ascending;
  if (/\b(allowed|defense|defensive)\b/.test(text)) { key = "opp_pts"; ascending = !/\bmost\b/.test(text); }
  if (/\b(margin|blowouts?|biggest win|largest win)\b/.test(text)) { key = "margin"; ascending = false; }
  const gameMode = q.mode === "game" || /\b(blowouts?|biggest win|largest win)\b/.test(text);
  const base = GAMES.teamGames.filter((r) => keys.has(r.season) && inStage(r, q.stage) && (!q.teams.length || q.teams.includes(r.team)));
  const label = key === "opp_pts" ? "points allowed" : key === "margin" ? "margin" : STAT_DEFS[key]?.label || key;
  const short = key === "opp_pts" ? "OPP" : key === "margin" ? "+/-" : statLabel(key);
  const where = spanText(q, seasons);
  const shot = (r, m, a) => `${r[m]}-${r[a]}`;
  if (gameMode) {
    const rows = base.map((r) => ({ ...r, value: PCT_PARTS[key] ? statOf(r, key) : r[key] })).filter((r) => r.value != null)
      .sort((x, y) => (ascending ? x.value - y.value : y.value - x.value));
    if (!rows.length) return answerUnknown(q);
    const best = rows[0];
    const verb = key === "opp_pts" ? `allowed the ${ascending ? "fewest" : "most"} points`
      : key === "margin" ? "had the biggest win" : `had the ${ascending ? "fewest" : "most"} ${label}`;
    const value = key === "margin" ? `${best.pts}–${best.opp_pts}` : countText(key === "opp_pts" ? best.opp_pts : best.value, key);
    const headline = `${esc(searchTeamName(best.team, best.season))} ${esc(verb)} in a ${q.stage ? esc(STAGE_GAME[q.stage]) + " " : ""}game ${esc(where)}: <strong>${value}</strong> vs ${esc(searchTeamName(best.opp, best.season))} on ${esc(best.game?.date || "")} (${esc(seasonTag(best.meta))}, ${esc(roundName(best))}).`;
    const cols = [
      { key: "rank", label: "#", render: (r, i) => i + 1 },
      { key: "team", label: "Team", left: true, sticky: true, render: (r) => teamChip(r.team, r.season, { full: true }) },
      { key: "date", label: "Game", left: true, render: (r) => `<a href="${gameUrl(r)}">${esc(r.game?.date || "")}</a> <span class="muted small">${esc(seasonTag(r.meta))}</span>` },
      { key: "opp", label: "Opp", left: true, render: (r) => teamChip(r.opp, r.season) },
      { key: "result", label: "Result", left: true, render: (r) => `<a class="box-score-link ${r.win ? "win" : "loss"}" href="${gameUrl(r)}">${r.win ? "W" : "L"} ${r.pts}–${r.opp_pts}</a>` },
      { key: "round", label: "Round", left: true, render: (r) => esc(roundName(r)) },
      { key: "value", label: `<strong>${esc(short)}</strong>`, render: (r) => `<strong>${PCT_PARTS[key] ? r.value.toFixed(1) : (key === "margin" && r.value > 0 ? "+" : "") + r.value}</strong>` },
      { key: "fg", label: "FG", render: (r) => shot(r, "fgm", "fga") }, { key: "fg3", label: "3P", render: (r) => shot(r, "fg3m", "fg3a") },
      { key: "ft", label: "FT", render: (r) => shot(r, "ftm", "fta") },
      ...["reb", "ast", "stl", "blk", "tov"].filter((k) => k !== key).map((k) => ({ key: k, label: k.toUpperCase() })),
    ];
    return answerCard({
      headline, team: best.team, sub: `Team games · ${q.stage ? esc(STAGE_TEXT[q.stage]) : "regular season and playoffs"} · seeding games excluded`,
      links: [[gameUrl(best), "Box score"]],
      body: answerBars(rows, ascending, "Team games", { name: (r) => esc(searchTeamName(r.team, r.season)),
        detail: (r) => `vs ${r.opp} · ${seasonTag(r.meta)}`, value: (r) => r.value,
        display: (r) => (PCT_PARTS[key] ? r.value.toFixed(1) : `${key === "margin" ? "+" : ""}${r.value}`) })
        + table("ask-team-games", cols, rows.slice(0, 25), { sortable: false, scrollLabel: "Team games" }),
      related: ["Biggest win in history", "Fewest points allowed in a game", "Highest scoring team in a season", "Most threes by a team in a game"]
        .filter((r) => normalizeText(r) !== normalizeText(q.raw)),
    });
  }
  // per-game averages for each team season
  const groups = new Map();
  for (const r of base) {
    const id = `${r.season}|${r.team}`;
    if (!groups.has(id)) groups.set(id, { season: r.season, meta: r.meta, team: r.team, gp: 0, w: 0, opp_pts: 0, margin: 0,
      ...Object.fromEntries(COUNTING.map((k) => [k, 0])) });
    const g = groups.get(id);
    g.gp++; g.w += r.win; g.opp_pts += r.opp_pts; g.margin += r.margin;
    for (const k of COUNTING) g[k] += r[k] || 0;
  }
  const rows = [...groups.values()].filter((g) => g.gp >= 3)
    .map((g) => ({ ...g, value: PCT_PARTS[key] ? statOf(g, key) : g[key] / g.gp }))
    .filter((g) => g.value != null)
    .sort((x, y) => (ascending ? x.value - y.value : y.value - x.value));
  if (!rows.length) return answerUnknown(q);
  const best = rows[0];
  const avg = (r, k) => (r[k] / r.gp).toFixed(1);
  const what = key === "opp_pts" ? `${ascending ? "fewest" : "most"} points allowed per game` : key === "margin" ? "best scoring margin"
    : key === "pts" ? (ascending ? "lowest scoring average" : "highest scoring average") : `${ascending ? "fewest" : "most"} ${label} per game`;
  const headline = `${esc(searchTeamName(best.team, best.season))} had the ${esc(what)} ${esc(q.scope.explicit ? `in ${seasonTitle(best.meta)}` : `for a season ${where}`)}: <strong>${PCT_PARTS[key] ? best.value.toFixed(1) + "%" : best.value.toFixed(1)}</strong>${q.scope.explicit ? "" : ` (${esc(seasonTag(best.meta))})`}.`;
  const cols = [
    { key: "rank", label: "#", render: (r, i) => i + 1 },
    { key: "team", label: "Team", left: true, sticky: true, render: (r) => teamChip(r.team, r.season, { full: true }) },
    { key: "season", label: "Season", left: true, render: (r) => esc(seasonTag(r.meta)) },
    { key: "gp", label: "GP" }, { key: "wl", label: "W-L", render: (r) => `${r.w}–${r.gp - r.w}` },
    { key: "value", label: `<strong>${esc(short)}${PCT_PARTS[key] ? "" : "/G"}</strong>`, render: (r) => `<strong>${r.value.toFixed(1)}</strong>` },
    ...["pts", "opp_pts", "margin"].filter((k) => k !== key).map((k) => ({ key: k, label: { pts: "PPG", opp_pts: "OPP", margin: "+/-" }[k], render: (r) => avg(r, k) })),
    { key: "fg", label: "FG%", render: (r) => (r.fga ? pctOf(r.fgm, r.fga).toFixed(1) : "—") },
    { key: "fg3", label: "3P%", render: (r) => (r.fg3a ? pctOf(r.fg3m, r.fg3a).toFixed(1) : "—") },
    { key: "ft", label: "FT%", render: (r) => (r.fta ? pctOf(r.ftm, r.fta).toFixed(1) : "—") },
    ...["reb", "ast", "tov"].map((k) => ({ key: k, label: k.toUpperCase(), render: (r) => avg(r, k) })),
  ];
  return answerCard({
    headline, team: best.team, sub: `Team per-game averages · ${q.stage ? esc(STAGE_TEXT[q.stage]) : "regular season and playoffs"} · minimum 3 games`,
    body: answerBars(rows, ascending, "Team seasons", { name: (r) => esc(searchTeamName(r.team, r.season)),
      detail: (r) => seasonTag(r.meta), value: (r) => r.value, display: (r) => r.value.toFixed(1) })
      + table("ask-team-seasons", cols, rows.slice(0, 25), { sortable: false, scrollLabel: "Team seasons" }),
    related: ["Highest scoring team in a game", "Best defense all time", "Biggest win in history"]
      .filter((r) => normalizeText(r) !== normalizeText(q.raw)),
  });
}

function personAppearances(q) {
  const person = q.people[0];
  const keys = q.scope.explicit ? new Set(q.scope.seasons.map((s) => s.key)) : null;
  return GAMES.appearances.filter((r) => r.person === person.id && (!keys || keys.has(r.season)) && inStage(r, q.stage));
}

function answerPlayerGames(q) {
  const person = q.people[0];
  const key = q.stat || "pts";
  const def = STAT_DEFS[key];
  const games = personAppearances(q);
  const rows = games.map((r) => ({ ...r, value: statOf(r, key, PCT_MINIMUM.game) })).filter((r) => r.value != null)
    .sort((a, b) => b.value - a.value || seasonOrder(b.meta) - seasonOrder(a.meta));
  if (!rows.length) return answerUnknown(q, `No ${person.name} games match that question.`);
  const best = rows[0];
  const kind = q.scope.explicit ? `${seasonTitle(best.meta)} high` : q.stage ? `${STAGE_GAME[q.stage]} high` : "career high";
  const headline = `<a href="${appearanceUrl(best)}">${esc(best.name)}'s</a> ${esc(kind)} in ${esc(def.label)} is <strong>${countText(best.value, key)}</strong>, vs ${esc(searchTeamName(best.opp, best.season))} on ${esc(best.game?.date || "")} (${esc(seasonTag(best.meta))}, ${esc(roundName(best))}).`;
  const highs = ["pts", "reb", "ast", "stl", "blk", "fg3m"].map((k) => {
    const top = games.reduce((m, r) => (r[k] > (m?.[k] ?? -1) ? r : m), null);
    return top ? `<li><span>${esc(statLabel(k))}</span><a href="${gameUrl(top)}"><strong>${top[k]}</strong> vs ${esc(top.opp)} · ${esc(seasonTag(top.meta))}</a></li>` : "";
  }).join("");
  return answerCard({
    headline, team: best.team,
    sub: `${games.length} games${q.stage ? ` in ${esc(STAGE_TEXT[q.stage])}` : ""} · box scores on file`,
    links: [[appearanceUrl(best), `${best.name} profile`], [gameUrl(best), "Box score"]],
    body: `<ul class="career-highs" aria-label="Highs">${highs}</ul>${table("ask-player-games", gameColumns(key, { player: false }), rows.slice(0, 15), { sortable: false, scrollLabel: "Best games" })}`,
    related: [`${best.name} stats`, `${best.name} finals stats`, `Most ${def.label} in a game`],
  });
}

function answerPlayerStage(q) {
  const person = q.people[0];
  const games = personAppearances(q);
  const rows = aggregate(games, { bySeason: true }).sort((a, b) => seasonOrder(b.meta) - seasonOrder(a.meta));
  if (!rows.length) return answerUnknown(q, `${person.name} has no ${STAGE_GAME[q.stage]} games on file.`);
  const r = rows[0];
  const avg = (row, k) => (row[k] / row.gp).toFixed(1);
  const headline = `<a href="${appearanceUrl(r.latest)}">${esc(r.name)}</a> averaged <strong>${avg(r, "pts")}</strong> points, <strong>${avg(r, "reb")}</strong> rebounds and <strong>${avg(r, "ast")}</strong> assists in ${r.gp} ${esc(STAGE_GAME[q.stage])} game${r.gp === 1 ? "" : "s"} in ${esc(seasonTitle(r.meta))}.`;
  const total = rows.length > 1 ? { ...aggregate(games)[0], career: true } : null;
  const cols = [
    { key: "season", label: "Season", left: true, sticky: true, render: (row) => (row.career ? "<strong>Total</strong>" : esc(seasonTag(row.meta))) },
    { key: "team", label: "Team", left: true, render: (row) => (row.career ? "" : teamChip(row.team, row.season)) },
    { key: "gp", label: "GP" },
    ...["min", "pts", "reb", "ast", "stl", "blk", "tov"].map((k) => ({ key: k, label: k.toUpperCase(), render: (row) => avg(row, k) })),
    { key: "fg", label: "FG%", render: (row) => (row.fga ? pctOf(row.fgm, row.fga).toFixed(1) : "—") },
    { key: "fg3", label: "3P%", render: (row) => (row.fg3a ? pctOf(row.fg3m, row.fg3a).toFixed(1) : "—") },
    { key: "ft", label: "FT%", render: (row) => (row.fta ? pctOf(row.ftm, row.fta).toFixed(1) : "—") },
  ];
  return answerCard({
    headline, team: r.team, sub: `Per-game averages in ${esc(STAGE_TEXT[q.stage])}`,
    links: [[appearanceUrl(r.latest), `${r.name} profile`]],
    body: table("ask-player-stage", cols, total ? [...rows, total] : rows, { sortable: false, rowClass: (row) => (row.career ? "row-total" : "") }),
    related: [`${r.name} career high`, `${r.name} stats`, `Most points in ${STAGE_TEXT[q.stage]} history`],
  });
}

function answerNoStats(q, meta) {
  return answerUnknown(q, meta ? `${seasonTitle(meta)} has results and standings on this site, but no player box scores.` : "");
}

function answerPlayer(q) {
  const person = q.people[0];
  let rows = person.rows;
  if (q.scope.explicit) rows = rows.filter((r) => q.scope.seasons.some((s) => s.key === r.season));
  if (!rows.length) rows = person.rows;
  const latest = rows[0];
  const meta = latest.meta;
  const key = q.stat;
  // a season with only Final Four box scores is described as that, not as a full season
  const where = `${seasonTitle(meta)}${latest.stage === "playoffs" ? " Final Four" : ""}`
    + (latest.stage !== "playoffs" && meta.stats_complete === false ? ` (${latest.gp} game${latest.gp === 1 ? "" : "s"} with box scores)` : "");
  let headline;
  if (key && rows.length === 1 || (key && q.scope.explicit)) {
    const def = STAT_DEFS[key];
    const perGame = q.perGame || !def.total;
    const value = statValue(latest, key, perGame);
    const rank = rankIn(latest, key, seasonRows(latest.season));
    headline = `${personLink(latest)} ${perGame && !def.ratio ? "averaged" : "had"} <strong>${fmtStat(value, key)}</strong>${key === "rating" || def.pct ? "" : ` ${esc(perGame ? statShort(key, meta) : def.label)}`}${key === "rating" ? ` ${esc(statShort(key, meta))}` : def.pct ? ` ${esc(def.label)}` : ""} for ${esc(searchTeamName(latest.team, latest.season))} in ${latest.stage === "playoffs" ? "the " : ""}${esc(where)}${rank ? `, ${ordinal(rank)} in the league` : ""}.`;
  } else if (key && rows.length > 1) {
    const def = STAT_DEFS[key];
    const sorted = [...rows].filter((r) => r[key] != null).sort((a, b) => (def.lowerIsBetter ? a[key] - b[key] : b[key] - a[key]));
    const best = sorted[0];
    const unit = (r) => `<strong>${fmtStat(r[key], key)}</strong>${def.pct || key === "rating" ? "" : " " + esc(statShort(key, r.meta))}`;
    headline = def.lowerIsBetter && sorted.length > 1 // fouls, turnovers: "best" would mean fewest, so name both ends
      ? `${personLink(latest)} averaged the most ${esc(def.label)} in Season ${sorted.at(-1).meta.number}, ${unit(sorted.at(-1))}, and the fewest in Season ${best.meta.number}, ${unit(best)}.`
      : `${personLink(latest)}'s best ${esc(def.label)} season was Season ${best.meta.number}, with ${unit(best)}.`;
  } else {
    headline = `${personLink(latest)} averaged <strong>${fmtStat(latest.pts, "pts")}</strong> points, <strong>${fmtStat(latest.reb, "reb")}</strong> rebounds and <strong>${fmtStat(latest.ast, "ast")}</strong> assists for ${esc(searchTeamName(latest.team, latest.season))} in ${latest.stage === "playoffs" ? "the " : ""}${esc(where)}.`;
  }
  const regular = rows.filter((r) => r.stage !== "playoffs");
  const career = regular.length > 1 ? careerLine(regular) : null;
  const cols = [
    { key: "season", label: "Season", left: true, sticky: true, render: (r) => r.career ? "<strong>Career</strong>"
      : `<a href="${playerUrl(r)}">${esc(leagueName(r.meta))} S${r.meta.number}</a>${r.stage === "playoffs" ? ' <span class="muted small">Final Four only</span>' : ""}` },
    { key: "team", label: "Team", left: true, render: (r) => r.career ? "" : teamChip(r.team, r.season) },
    ...SEASON_COLUMNS(meta, key),
  ];
  const tableRows = career ? [...rows, career] : rows;
  const aliases = [...person.names].filter((n) => n !== person.name && !/^\p{L}{1,2}\./u.test(n));
  return answerCard({
    headline, team: latest.team, seasonKey: latest.season,
    sub: `${rows.length} season${rows.length === 1 ? "" : "s"} · regular-season averages${aliases.length ? ` · also listed as ${esc(aliases.join(", "))}` : ""}`,
    links: [[playerUrl(latest), `${person.name} profile`], [searchTeamUrl(latest.team, latest.season), `${searchTeamName(latest.team, latest.season)} S${meta.number}`]],
    body: table("ask-player", cols, tableRows, { sortable: false, scrollLabel: `${person.name} by season`,
      rowClass: (r) => (r.career ? "row-total" : "") }),
    related: relatedForPlayer(person, latest),
  });
}

function careerLine(rows) {
  const gp = rows.reduce((sum, r) => sum + (r.gp || 0), 0);
  if (!gp) return null;
  const weighted = (key) => {
    const usable = rows.filter((r) => r[key] != null && r.gp);
    const games = usable.reduce((sum, r) => sum + r.gp, 0);
    return games ? usable.reduce((sum, r) => sum + r[key] * r.gp, 0) / games : null;
  };
  return { career: true, season: rows[0].season, meta: { ...rows[0].meta }, gp, team: "",
    ...Object.fromEntries(["pts", "reb", "ast", "stl", "blk", "fg_pct", "fg3_pct", "ft_pct", "rating"].map((k) => [k, weighted(k)])) };
}

function relatedForPlayer(person, latest) {
  const meta = latest.meta;
  const teammate = seasonRows(latest.season).filter((r) => r.team === latest.team && r.person !== person.id && r.qualified)
    .sort((a, b) => b.rating - a.rating)[0];
  const rival = seasonRows(latest.season).filter((r) => r.team !== latest.team && r.qualified).sort((a, b) => b.rating - a.rating)[0];
  return [
    rival && `${person.name} vs ${rival.name}`,
    `${searchTeamName(latest.team, latest.season)} leaders ${leagueName(meta)} Season ${meta.number}`,
    teammate && `${teammate.name} stats`,
    `Most points ${leagueName(meta)} Season ${meta.number}`,
  ].filter(Boolean);
}

function answerCompare(q) {
  const [a, b] = q.people;
  const pick = (person) => (q.scope.explicit ? person.rows.find((r) => q.scope.seasons.some((s) => s.key === r.season)) : null) || person.latest;
  const rows = [pick(a), pick(b)];
  const keys = ["pts", "reb", "ast", "stl", "blk", "fg_pct", "fg3_pct", "ft_pct", "rating"];
  const lead = (key) => {
    const [x, y] = rows.map((r) => r[key]);
    if (x == null || y == null || x === y) return null;
    return STAT_DEFS[key].lowerIsBetter ? (x < y ? 0 : 1) : (x > y ? 0 : 1);
  };
  const wins = [0, 0];
  for (const key of keys) { const w = lead(key); if (w !== null) wins[w]++; }
  const leader = wins[0] === wins[1] ? null : wins[0] > wins[1] ? 0 : 1;
  const label = (r) => `${esc(r.name)} (${esc(r.team)}, ${esc(leagueName(r.meta))} S${r.meta.number})`;
  const headline = leader === null
    ? `${personLink(rows[0])} and ${personLink(rows[1])} split the major categories, ${wins[0]}–${wins[1]}.`
    : `${personLink(rows[leader])} leads ${personLink(rows[1 - leader])} in <strong>${wins[leader]} of ${keys.length}</strong> major categories.`;
  const body = `<div class="compare" role="table" aria-label="Player comparison">
      <div class="compare-row compare-head" role="row">
        ${rows.map((r, i) => `<div class="compare-player" role="columnheader" data-team="${esc(r.team)}">${teamLogo(r.team)}<span>${personLink(r)}<small>${esc(r.team)} · ${esc(leagueName(r.meta))} S${r.meta.number} · ${r.gp} GP</small></span></div>${i === 0 ? '<div class="compare-stat" role="columnheader">Stat</div>' : ""}`).join("")}
      </div>
      ${keys.map((key) => {
        const w = lead(key);
        const cell = (i) => `<div class="compare-value${w === i ? " compare-lead" : ""}" role="cell">${fmtStat(rows[i][key], key)}</div>`;
        return `<div class="compare-row" role="row">${cell(0)}<div class="compare-stat" role="rowheader">${esc(statShort(key, rows[0].meta))}</div>${cell(1)}</div>`;
      }).join("")}
    </div>`;
  return answerCard({
    headline, sub: `${label(rows[0])} vs ${label(rows[1])} · regular-season averages`,
    links: rows.map((r) => [playerUrl(r), `${r.name} profile`]),
    body,
    related: [`${a.name} career stats`, `${b.name} career stats`,
      `${searchTeamName(rows[0].team, rows[0].season)} vs ${searchTeamName(rows[1].team, rows[1].season)}`].filter((x, i) => i < 2 || rows[0].team !== rows[1].team),
  });
}

function answerHeadToHead(q) {
  const [a, b] = q.teams;
  const keys = new Set((q.scope.explicit ? q.scope.seasons : seasonsIn(q.scope.league, q.scope.division)).map((s) => s.key));
  const games = SEARCH.games.filter((g) => keys.has(g.season) && ((g.team_a === a && g.team_b === b) || (g.team_a === b && g.team_b === a)))
    .map((g) => ({ ...g, meta: SEARCH.seasonByKey.get(g.season), winner: g.score_a > g.score_b ? g.team_a : g.team_b }))
    .sort((x, y) => seasonOrder(y.meta) - seasonOrder(x.meta) || y.game_id - x.game_id);
  if (!games.length) return answerUnknown(q, `No games between ${a} and ${b} are recorded in that range.`);
  const winsA = games.filter((g) => g.winner === a).length, winsB = games.length - winsA;
  const nameA = searchTeamName(a, games[0].season), nameB = searchTeamName(b, games[0].season);
  const span = q.scope.explicit ? `in ${seasonTitle(games[0].meta)}`
    : `since ${leagueName(games[0].meta)} Season ${Math.min(...games.map((g) => g.meta.number))}`;
  const ahead = winsA === winsB ? null : winsA > winsB ? [nameA, winsA, winsB] : [nameB, winsB, winsA];
  const headline = ahead ? `${esc(ahead[0])} ${q.scope.explicit ? "went" : "is"} <strong>${ahead[1]}–${ahead[2]}</strong> against ${esc(ahead[0] === nameA ? nameB : nameA)} ${esc(span)}.`
    : `${esc(nameA)} and ${esc(nameB)} are even at <strong>${winsA}–${winsB}</strong> ${esc(span)}.`;
  const stageName = (s) => ({ r1: "1st Round", r2: "2nd Round", playoffs: "Playoffs", season: "Regular Season" })[s] || s;
  const cols = [
    { key: "season", label: "Season", left: true, render: (g) => `S${g.meta.number}` },
    { key: "date", label: "Date", left: true, render: (g) => esc(g.date || "—") },
    { key: "stage", label: "Stage", left: true, render: (g) => esc(stageName(g.stage)) },
    { key: "result", label: "Result", left: true, render: (g) => {
      const loser = g.winner === g.team_a ? g.team_b : g.team_a;
      const [ws, ls] = g.score_a > g.score_b ? [g.score_a, g.score_b] : [g.score_b, g.score_a];
      return `<span class="h2h-result">${teamChip(g.winner, g.season)} <a class="box-score-link win" href="#/game/${g.game_id}?season=${encodeURIComponent(g.season)}&stage=season">${ws}–${ls}</a> ${teamChip(loser, g.season)}</span>`;
    } },
  ];
  return answerCard({
    headline, team: ahead ? (ahead[0] === nameA ? a : b) : a,
    sub: `${games.length} game${games.length === 1 ? "" : "s"} · ${esc(leagueName(games[0].meta))}${q.scope.explicit ? "" : " · every season on file"}`,
    links: [[`#/head-to-head?season=${encodeURIComponent(games[0].season)}&stage=season`, `Head-to-head grid S${games[0].meta.number}`]],
    body: table("ask-h2h", cols, games.slice(0, 60), { sortable: false, scrollLabel: "Games" }),
    related: [`${nameA} leaders`, `${nameB} leaders`, `${leagueName(games[0].meta)} Season ${games[0].meta.number} standings`],
  });
}

function standingsFor(key) {
  return SEARCH.standings.filter((s) => s.season === key).sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99));
}

function answerStandings(q) {
  const meta = q.scope.explicit ? q.scope.seasons[0] : seasonsIn(q.scope.league, q.scope.division)[0];
  if (!meta) return answerUnknown(q);
  const rows = standingsFor(meta.key);
  if (!rows.length) return answerUnknown(q, `${seasonTitle(meta)} standings are not available.`);
  const top = rows[0];
  const cols = [
    { key: "rank", label: "#", render: (r) => r.rank ?? "—" },
    { key: "team", label: "Team", left: true, sticky: true, render: (r) => teamChip(r.team, meta.key, { full: true }) },
    { key: "w", label: "W" }, { key: "l", label: "L" },
    { key: "pct", label: "PCT", render: (r) => r.w + r.l ? (r.w / (r.w + r.l)).toFixed(3).replace(/^0/, "") : "—" },
    { key: "pf", label: "PPG", render: (r) => fmtStat(r.pf, "pts") },
    { key: "pa", label: "OPP", render: (r) => fmtStat(r.pa, "pts") },
  ];
  return answerCard({
    headline: `${esc(searchTeamName(top.team, meta.key))} finished first in ${esc(seasonTitle(meta))} at <strong>${top.w}–${top.l}</strong>${meta.champion ? `; ${esc(searchTeamName(meta.champion, meta.key))} won the title` : ""}.`,
    team: top.team, sub: `${esc(seasonTitle(meta))} · elimination-round standings`,
    links: [[`#/standings?season=${encodeURIComponent(meta.key)}&stage=season`, "Full standings"]],
    body: table("ask-standings", cols, rows, { sortable: false, scrollLabel: "Standings" }),
    related: [`Who won ${leagueName(meta)} Season ${meta.number}?`, `Most points ${leagueName(meta)} Season ${meta.number}`, `${searchTeamName(top.team, meta.key)} leaders Season ${meta.number}`],
  });
}

function answerChampions(q) {
  let seasons = q.scope.explicit ? q.scope.seasons : seasonsIn(q.scope.league, q.scope.division);
  const pending = q.scope.explicit && seasons.length === 1 && !seasons[0].champion ? seasons[0] : null;
  if (pending) return answerUnknown(q, `${seasonTitle(pending)} does not have a recorded champion yet.`);
  seasons = seasons.filter((s) => s.champion);
  if (q.teams.length) seasons = seasons.filter((s) => q.teams.includes(s.champion));
  if (!seasons.length) return answerUnknown(q, q.teams.length ? `No ${q.teams[0]} titles are recorded in the seasons on file.` : "");
  const first = seasons[0];
  const headline = q.teams.length
    ? `${esc(searchTeamName(q.teams[0], first.key))} won <strong>${seasons.length}</strong> ${esc(leagueName(first))} title${seasons.length === 1 ? "" : "s"} in the seasons on file, most recently Season ${first.number}.`
    : q.scope.explicit
      ? `${esc(searchTeamName(first.champion, first.key))} won ${esc(seasonTitle(first))}${first.runner_up ? `, beating ${esc(searchTeamName(first.runner_up, first.key))} in the Finals` : ""}.`
      : `${esc(searchTeamName(first.champion, first.key))} won the most recent ${esc(leagueName(first))} title, in Season ${first.number}.`;
  const cols = [
    { key: "season", label: "Season", left: true, render: (s) => `<a href="#/awards/champion?season=${encodeURIComponent(s.key)}&stage=season">Season ${s.number}</a>${s.year ? ` <span class="muted small">${esc(s.year)}</span>` : ""}` },
    { key: "champion", label: "Champion", left: true, render: (s) => teamChip(s.champion, s.key, { full: true }) },
    { key: "runner_up", label: "Runner-up", left: true, render: (s) => s.runner_up ? teamChip(s.runner_up, s.key, { full: true }) : '<span class="muted">—</span>' },
  ];
  const counts = Object.entries(seasons.reduce((acc, s) => ({ ...acc, [s.champion]: (acc[s.champion] || 0) + 1 }), {}))
    .sort((x, y) => y[1] - x[1]);
  return answerCard({
    headline, team: q.teams[0] || first.champion,
    sub: q.teams.length || q.scope.explicit ? esc(leagueName(first)) : `Most titles on file: ${counts.slice(0, 3).map(([code, n]) => `${esc(code)} ${n}`).join(" · ")}`,
    links: [[`#/awards/champion?season=${encodeURIComponent(first.key)}&stage=season`, "Champion history"]],
    body: table("ask-champions", cols, seasons, { sortable: false, scrollLabel: "Champions" }),
    related: [`${leagueName(first)} Season ${first.number} standings`, `Most points ${leagueName(first)} Season ${first.number}`],
  });
}

function answerTeam(q) {
  const code = q.teams[0];
  const group = seasonsIn(q.scope.league, q.scope.division).filter((s) => SEARCH.teams[s.key]?.[code]);
  const meta = (q.scope.explicit ? q.scope.seasons.find((s) => SEARCH.teams[s.key]?.[code]) : null) || group[0];
  if (!meta) return answerUnknown(q);
  const standing = standingsFor(meta.key).find((s) => s.team === code);
  const roster = seasonRows(meta.key).filter((r) => r.team === code).sort((a, b) => (b.rating ?? -99) - (a.rating ?? -99));
  const name = searchTeamName(code, meta.key);
  const headline = standing
    ? `${esc(name)} went <strong>${standing.w}–${standing.l}</strong> in ${esc(seasonTitle(meta))}, ${ordinal(standing.rank)} in the standings${meta.champion === code ? " and won the title" : ""}.`
    : `${esc(name)} in ${esc(seasonTitle(meta))}.`;
  const cols = [
    { key: "name", label: "Player", left: true, sticky: true, render: (r) => personLink(r) },
    ...SEASON_COLUMNS(meta),
  ];
  return answerCard({
    headline, team: code,
    sub: roster.length ? `${roster.length} players · sorted by ${esc(meta.rating || "SP")}` : esc(leagueName(meta)),
    links: [[searchTeamUrl(code, meta.key), `${name} team page`]],
    body: roster.length ? table("ask-team", cols, roster, { sortable: false, scrollLabel: `${name} players` }) : "",
    related: [`${name} titles`, `Most points ${name} Season ${meta.number}`, `${leagueName(meta)} Season ${meta.number} standings`],
  });
}

function answerUnknown(q, reason = "") {
  const tokens = nameTokens(q?.raw || "");
  const people = tokens.length ? rankPeople(tokens, q).slice(0, 6).map((x) => x.person) : [];
  return `<article class="answer answer-empty">
      <div class="answer-head"><span class="answer-mark" aria-hidden="true">${icon("info")}</span>
        <div><p class="answer-headline">${reason ? esc(reason) : "I couldn't answer that one yet."}</p>
        <p class="answer-sub">Try a player, a team, a stat or a season, like the examples below.</p></div></div>
    </article>
    ${people.length ? `<h2>Did you mean</h2><ul class="person-results">${people.map((p) => `<li data-team="${esc(p.latest.team)}">${teamLogo(p.latest.team)}
      <a href="${askUrl(p.name + " stats")}">${esc(p.name)}</a><span class="muted small">${esc(p.latest.team)} · ${esc(leagueName(p.latest.meta))} S${p.latest.meta.number}</span></li>`).join("")}</ul>` : ""}
    <h2>Try asking</h2>${suggestionChips()}`;
}

function suggestionList() {
  const latest = SEARCH ? seasonsIn("UAAP", "Men's").find((s) => s.has_players) : null;
  const ncaa = SEARCH ? seasonsIn("NCAA", "Men's").find((s) => s.has_players) : null;
  const star = latest ? seasonRows(latest.key).filter((r) => r.qualified).sort((a, b) => b.rating - a.rating)[0] : null;
  return [
    latest && `Who led UAAP Season ${latest.number} in scoring?`,
    "Most points in history",
    "Most assists in a Finals game",
    "20 points 20 rebounds in a game",
    "50 40 90",
    star && `${star.name} career high`,
    "Highest scoring team in a game",
    "UP vs La Salle",
    ncaa && `Most rebounds NCAA Season ${ncaa.number}`,
  ].filter(Boolean);
}

function suggestionChips() {
  return `<div class="ask-suggestions">${suggestionList().map((s) => `<a class="ask-chip" href="${askUrl(s)}">${esc(s)}</a>`).join("")}</div>`;
}

// A line under game-level answers that rest on a season with missing box scores (Seasons 76 and 77). Streaks and games
// played already say so in their own sub-line.
function partialSeasonNote(q) {
  if (!GAME_INTENTS.has(q.intent) || ["streak", "gamesPlayed"].includes(q.intent)) return "";
  const person = q.people[0];
  const partial = gameScopeSeasons(q).filter((s) => s.stats_complete === false && s.coverage?.[1]
    && (!person || GAMES.appearances.some((r) => r.person === person.id && r.season === s.key)));
  return partial.length ? `<p class="muted small">${partial.map((s) => `${esc(seasonTitle(s))} has box scores for only ${s.coverage[0]} of ${s.coverage[1]} elimination games, so its other games are not counted.`).join(" ")}</p>` : "";
}

function answerQuestion(question) {
  const q = parseQuestion(question);
  if (GAME_INTENTS.has(q.intent) && !GAMES) return `<p class="card">Loading game logs…</p>`;
  return answerFor(q) + partialSeasonNote(q);
}

function answerFor(q) {
  switch (q.intent) {
    case "unavailable": return answerUnavailable(q);
    case "winPct": return answerWinPct(q);
    case "careerLength": return answerCareerLength(q);
    case "spTotals": return answerSpTotals(q);
    case "quarterPoints": return answerQuarterPoints(q);
    case "streak": return answerStreak(q);
    case "seasonLine": return answerSeasonLine(q);
    case "statLine": return answerStatLine(q);
    case "gamesPlayed": return answerGamesPlayed(q);
    case "gameHighs": return answerGameHighs(q);
    case "careerTotals": return answerCareerTotals(q);
    case "stageStats": return answerStageStats(q);
    case "teamStats": return answerTeamStats(q);
    case "playerGames": return answerPlayerGames(q);
    case "playerStage": return answerPlayerStage(q);
    case "splits": return answerSplits(q);
    case "champions": return answerChampions(q);
    case "compare": return answerCompare(q);
    case "player": return answerPlayer(q);
    case "h2h": return answerHeadToHead(q);
    case "standings": return answerStandings(q);
    case "leaders": return answerLeaders(q);
    case "team": return answerTeam(q);
    default: return answerUnknown(q);
  }
}

function askForm(id, value = "", { large = false } = {}) {
  return `<form class="ask-form${large ? " ask-form-lg" : ""}" role="search" data-ask-form>
      <label class="sr-only" for="${id}">Ask about UAAP and NCAA basketball</label>
      ${icon("search")}
      <input id="${id}" name="q" type="search" autocomplete="off" spellcheck="false" value="${esc(value)}"
        placeholder="Ask anything, e.g. “Who led UAAP Season 89 in assists?”" aria-autocomplete="list" aria-expanded="false">
      <button type="submit" class="ask-submit">Ask</button>
      <ul class="ask-typeahead" role="listbox" hidden></ul>
    </form>`;
}

function pageAsk() {
  const question = current.params.get("q") || "";
  document.title = question ? `${question} · RAInalytics` : "Ask · RAInalytics";
  if (!SEARCH) return `<p class="card error">Search could not load. Reload the page to try again.</p>`;
  return `<section class="ask-page">
      ${askForm("ask-page-input", question)}
      ${question ? `<p class="ask-echo">${esc(question)}</p>${answerQuestion(question)}` : `<h1>Ask RAInalytics</h1>${suggestionChips()}`}
    </section>`;
}

// ---------- search box behaviour (header and page forms) ----------

function typeaheadItems(value) {
  if (!SEARCH || value.trim().length < 2) return [];
  const tokens = nameTokens(value);
  const people = tokens.length ? rankPeople(tokens).filter((x) => x.score >= 2).slice(0, 5) : [];
  const text = ` ${normalizeText(value)} `;
  const teams = SEARCH.aliasList.filter(([alias]) => alias.length > 2 && (alias.startsWith(normalizeText(value).trim()) || text.includes(` ${alias} `)))
    .map(([, code]) => code).filter((code, i, all) => all.indexOf(code) === i).slice(0, 2);
  return [
    { label: value.trim(), hint: "Ask", url: askUrl(value.trim()) },
    ...people.map(({ person }) => ({ label: person.name, hint: `${person.latest.team} · ${leagueName(person.latest.meta)} S${person.latest.meta.number}`,
      url: askUrl(`${person.name} stats`), team: person.latest.team })),
    ...teams.map((code) => {
      const key = SEARCH.seasons.find((s) => SEARCH.teams[s.key]?.[code])?.key;
      return { label: searchTeamName(code, key), hint: "Team", url: askUrl(searchTeamName(code, key)), team: code };
    }),
  ];
}

function bindAskForms(root = document) {
  root.querySelectorAll("[data-ask-form]").forEach((form) => {
    if (form.dataset.bound) return;
    form.dataset.bound = "1";
    const input = form.querySelector("input");
    const list = form.querySelector(".ask-typeahead");
    let items = [], active = -1;
    const close = () => { list.hidden = true; input.setAttribute("aria-expanded", "false"); active = -1; };
    const paint = () => {
      list.innerHTML = items.map((item, i) => `<li role="option" id="${input.id}-opt-${i}" aria-selected="${i === active}" data-index="${i}"${item.team ? ` data-team="${esc(item.team)}"` : ""}>
        ${item.team ? teamLogo(item.team) : icon("search")}<span>${esc(item.label)}</span><small>${esc(item.hint)}</small></li>`).join("");
      list.hidden = !items.length;
      input.setAttribute("aria-expanded", String(!list.hidden));
      if (active >= 0) input.setAttribute("aria-activedescendant", `${input.id}-opt-${active}`); else input.removeAttribute("aria-activedescendant");
    };
    const go = (url) => { close(); input.blur(); location.hash = url.slice(1); };
    input.addEventListener("input", async () => {
      if (!SEARCH) await loadSearchIndex().catch(() => null);
      items = typeaheadItems(input.value);
      active = -1;
      paint();
    });
    input.addEventListener("focus", () => { loadSearchIndex().catch(() => null); });
    input.addEventListener("keydown", (e) => {
      if (list.hidden) return;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        active = (active + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
        paint();
      } else if (e.key === "Escape") close();
    });
    list.addEventListener("mousedown", (e) => {
      const li = e.target.closest("[data-index]");
      if (li) { e.preventDefault(); go(items[Number(li.dataset.index)].url); }
    });
    input.addEventListener("blur", () => setTimeout(close, 120));
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      if (active >= 0 && items[active]) return go(items[active].url);
      const value = input.value.trim();
      if (value) go(askUrl(value));
    });
  });
}
