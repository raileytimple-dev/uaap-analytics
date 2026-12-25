// Roster continuity on the History page: who stayed, departed and joined each UAAP men's team season to season
// (Seasons 80-89), recounted from the box-score index, plus the Season 81 notes for Rivero and Webb.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { appSource, sitePath } = require('./site-path.cjs');

const context = vm.createContext({
  document: { addEventListener() {}, getElementById: () => ({ innerHTML: '', addEventListener() {} }), querySelectorAll: () => [] },
  location: { hash: '#/history?season=89&stage=season' }, URLSearchParams, Intl,
});
const source = appSource();
vm.runInContext(source.slice(0, source.indexOf('window.addEventListener("hashchange"')), context);
const run = (code) => vm.runInContext(code, context);
const load = (key) => JSON.parse(fs.readFileSync(sitePath(key), 'utf8'));
context.list = load('seasons');
context.fixture = load('s89');
context.hist = load('team-history');
context.cont = load('continuity');
run('SEASONS = list; DATA = fixture; current = parseHash(); teamHistory = hist; rosterContinuity = cont;');
const C = context.cont;
const rows = (block) => block.rows.map((r) => Object.fromEntries(block.fields.map((f, i) => [f, r[i]])));
const index = load('search-index');
const games = load('search-games');
const ids = rows(games.ids);
const stage = new Map(rows(index.games).map((g) => [`${g.season}|${g.game_id}`, g.stage]));

// raw rosters: season -> team -> person -> regular-season minutes
const roster = {};
for (const a of rows(games.appearances)) {
  if (!a.min || !C.seasons.includes(Number(a.season))) continue;
  const team = ((roster[a.season] ||= {})[a.team] ||= new Map());
  const person = ids[a.pid].person;
  team.set(person, (team.get(person) || 0) + (['r1', 'r2', 'season'].includes(stage.get(`${a.season}|${a.game_id}`)) ? a.min : 0));
}

assert.deepEqual(C.transitions.map((t) => `${t.from}-${t.to}`), ['80-81', '81-82', '82-84', '84-85', '85-86', '86-87', '87-88', '88-89']);
assert.equal(C.transitions.find((t) => t.to === 84).gap, 'Season 83 was not held');
let checked = 0;
for (const t of C.transitions) {
  assert.equal(t.teams.length, 8, `S${t.from}-S${t.to}: eight teams`);
  for (const x of t.teams) {
    const before = roster[t.from][x.team], after = roster[t.to][x.team];
    const stayed = [...before.keys()].filter((p) => after.has(p));
    assert.equal(x.roster_from, before.size); assert.equal(x.roster_to, after.size);
    assert.equal(x.stayed.length, stayed.length, `${x.team} S${t.from}-S${t.to} stayed`);
    assert.equal(x.stayed.length + x.departed.length, x.roster_from);
    assert.equal(x.stayed.length + x.added.length, x.roster_to);
    const total = [...before.values()].reduce((a, b) => a + b, 0);
    const back = stayed.reduce((a, p) => a + before.get(p), 0);
    assert.ok(Math.abs(x.returning_min_pct - Math.round(1000 * back / total) / 10) < 0.051, `${x.team} S${t.from}-S${t.to} minutes`);
    assert.equal(x.record_to.w + x.record_to.l, 14, `${x.team} S${t.to} record`);
    checked++;
  }
}

// Ricci Rivero left La Salle after Season 80 and played for UP in Season 82; Noah Webb came back to UP in Season 82.
const team = (from, code) => C.transitions.find((t) => t.from === from).teams.find((x) => x.team === code);
const rivero = team(80, 'DLSU').departed.find((p) => p.short === 'R. Rivero');
assert.deepEqual([rivero.to, rivero.to_season], ['UP', 82]);
assert.equal(team(81, 'UP').added.find((p) => p.short === 'R. Rivero').how, 'transfer');
assert.equal(team(81, 'UP').added.find((p) => p.short === 'N. Webb').how, 'returning');
assert.equal(team(80, 'UST').added.find((p) => p.short === 'C. Cansino').how, 'rookie');
const s84 = load('s84').player_profiles;
assert.match(s84['UP|R. Rivero'].season_notes['81'].text, /transfer residency/);
assert.match(s84['UP|N. Webb'].season_notes['81'].text, /bone spurs/);

const html = run('pageHistory()');
for (const text of ['Roster continuity', 'Does continuity win?', 'By team', 'Season to season', 'Who stayed, left and joined', 'S88 → S89']) {
  assert.ok(html.includes(text), text);
}
run('historyContinuityPair = "82-84";');
assert.ok(run('pageHistory()').includes('these rosters are two years apart'));

console.log(`Verified roster continuity: ${checked} team-season pairs recounted from the box scores, transfers, returnees and rookies.`);
