// History, GOAT and Records for each league (UAAP men's and juniors, NCAA men's and juniors): every league gets its own
// file and its own page, and the numbers are recounted from the raw season files.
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
const cache = new Map();
const load = (key) => { if (!cache.has(key)) cache.set(key, JSON.parse(fs.readFileSync(sitePath(key), 'utf8'))); return cache.get(key); };
const rows = (block) => block.rows.map((r) => Object.fromEntries(block.fields.map((f, i) => [f, r[i]])));
const list = context.list = load('seasons');
context.rawIndex = load('search-index');
context.rawGames = load('search-games');
run('SEASONS = list; SEARCH = prepareSearchIndex(rawIndex); GAMES = prepareGameIndex(rawGames, SEARCH);');
const personOf = new Map(rows(context.rawIndex.players).map((r) => [`${r.season}|${r.id}`, r.person]));

const LEAGUES = [
  { slug: '', name: "UAAP Men's", league: 'UAAP', division: "Men's", latest: '89' },
  { slug: '-uaap-juniors', name: 'UAAP Juniors', league: 'UAAP', division: "Juniors'", latest: 'uaap88j' },
  { slug: '-ncaa', name: "NCAA Men's", league: 'NCAA', division: "Men's", latest: 'ncaa102m' },
  { slug: '-ncaa-juniors', name: 'NCAA Juniors', league: 'NCAA', division: "Juniors'", latest: 'ncaa102j' },
];
const ELIMS = ['season', 'r1', 'r2'];
const isOvertime = (data, g) => Boolean(g.ot) || Object.values(data.box_scores?.[g.game_id] || {})
  .some((side) => side.reduce((n, p) => n + (p.seconds || 0), 0) / 60 > 212.5);
const topTitles = new Set();
let checkedGames = 0;

for (const L of LEAGUES) {
  const entries = list.filter((s) => s.league === L.league && s.division === L.division);
  context.entry = entries[0];
  assert.equal(run('leagueSlug(entry)'), L.slug);
  assert.equal(run('leagueTitle(entry)'), L.name);
  const keys = new Set(entries.map((e) => e.season));
  context.fixture = load(entries[0].file.replace('.json', ''));
  context.hist = load(`team-history${L.slug}`);
  context.cont = load(`continuity${L.slug}`);
  context.goat = load(`goat${L.slug}`);
  context.location.hash = `#/history?season=${L.latest}&stage=season`;
  run('DATA = fixture; current = parseHash(); teamHistory = hist; rosterContinuity = cont; goatData = goat; historyContinuityPair = null;');
  const H = context.hist, G = context.goat, C = context.cont;

  // ---- History: only this league's seasons, with the season files' standings and champions
  assert.equal(H.league, L.name);
  assert.deepEqual(H.seasons.map((s) => s.key).sort(), [...keys].sort());
  const all = [];
  for (const s of H.seasons) {
    const data = load(list.find((e) => e.season === s.key).file.replace('.json', ''));
    assert.deepEqual(s.standings.map((r) => [r.team, r.w, r.l]), data.stages.season.standings.map((r) => [r.team, r.w, r.l]));
    assert.equal(s.champion, data.playoffs.champion);
    assert.equal(s.standings.filter((r) => r.playoffs).length, 4, `${s.key}: four Final Four teams`);
    assert.equal(Boolean(s.finals), Boolean(s.champion), `${s.key}: Finals only once decided`);
    for (const x of s.early || []) assert.equal(s.standings.find((r) => r.team === x.loser).exit, x.round);
    for (const g of data.games) {
      if (![...ELIMS, 'playoffs'].includes(g.stage) || g.score_a == null) continue;
      all.push({ key: s.key, id: g.game_id, total: g.score_a + g.score_b, ot: isOvertime(data, g), a: g });
    }
  }
  // ---- lowest and highest scoring games: regulation only, the raw extremes in order
  // UAAP men's: Seasons 80-89 only (the owner's choice); the other leagues have every season on file
  const S = H.scoring, numberOf = (key) => list.find((e) => e.season === key).number;
  const scope = all.filter((g) => numberOf(g.key) >= 80), regulation = scope.filter((g) => !g.ot);
  assert.deepEqual([S.first, S.last], { '': [80, 89], '-uaap-juniors': [87, 88] }[L.slug] || [100, 102]);
  assert.equal(S.counted, regulation.length); assert.equal(S.overtime, scope.length - regulation.length);
  for (const [side, sign] of [['lowest', 1], ['highest', -1]]) {
    const totals = regulation.map((g) => g.total).sort((a, b) => sign * (a - b));
    const shown = S[side].games;
    assert.ok(shown.length >= 10 && shown.length <= 13);
    assert.deepEqual(shown.map((g) => g.total), totals.slice(0, shown.length), `${L.name} ${side}`);
    assert.equal(S[side].more, totals.filter((t) => t === shown.at(-1).total).length - shown.filter((g) => g.total === shown.at(-1).total).length);
    for (const g of shown) {
      const raw = regulation.find((x) => x.key === g.key && x.id === g.game_id).a;
      assert.equal(raw[raw.team_a === g.winner ? 'score_a' : 'score_b'], g.score[0]);
      assert.equal(raw[raw.team_a === g.loser ? 'score_a' : 'score_b'], g.score[1]);
      assert.ok(g.score[0] > g.score[1]);
      assert.equal(Boolean(g.round), raw.stage === 'playoffs');
      assert.equal(Boolean(g.date), Boolean(raw.date));
    }
  }
  assert.equal(S.overtime_high.total, Math.max(...scope.filter((g) => g.ot).map((g) => g.total)));
  checkedGames += all.length;

  const page = run('pageHistory()');
  for (const text of [`Team history <span class="league-tag">${L.name.replace("'", '&#39;')}`, 'All-time records', 'Lowest and highest scoring games',
    'is-lowest', 'is-highest', 'Champions by seed', 'Every Finals', 'Longest winning streaks', 'Win loops', 'Does continuity win?']) {
    assert.ok(page.includes(text), `${L.name} history: ${text}`);
  }
  if (L.slug) assert.ok(!/UAAP men|stepladder|Season 83/.test(page), `${L.name}: no UAAP men's text`);
  if (L.league === 'NCAA') assert.ok(!/UAAP/.test(page), 'no UAAP in the NCAA history');

  // ---- continuity: consecutive seasons of this league, players add up
  assert.deepEqual(C.transitions.map((t) => [t.from, t.to]), C.seasons.slice(1).map((n, i) => [C.seasons[i], n]));
  for (const t of C.transitions) for (const x of t.teams) {
    assert.equal(x.stayed.length + x.departed.length, x.roster_from); assert.equal(x.stayed.length + x.added.length, x.roster_to);
    const short = new Set(x.departed.map((p) => p.id));
    if (L.slug === '-uaap-juniors') assert.ok(!x.added.some((p) => short.has(p.id) && /^\w\. /.test(p.name)), 'initials-only juniors are one player');
  }

  // ---- GOAT: every official award of this league's seasons, points add up
  assert.equal(G.league, L.name);
  assert.equal('fsa' in G.points, L.league === 'UAAP'); assert.equal('dpoy' in G.points, L.league === 'NCAA');
  assert.equal(G.rating, L.league === 'NCAA' ? 'PAV' : 'SP');
  for (const n of G.seasons) {
    const data = load(list.find((e) => e.season === G.keys[n]).file.replace('.json', ''));
    const winners = ['mvp', 'finals_mvp', 'roy', L.league === 'NCAA' ? 'dpoy' : 'fsa'].filter((k) => data.awards[k]).map((k) => [k, data.awards[k].id])
      .concat((data.awards.mythical || []).map((a) => ['mythical', a.id]));
    assert.equal(G.unfinished.includes(n), !data.playoffs.champion);
    for (const [key, id] of winners) {
      const mine = G.players.filter((r) => r.seasons.some((s) => s.season === n && s.id === id && s.honors.some((h) => h.key === key)));
      assert.equal(mine.length, 1, `${L.name} S${n} ${key} ${id}`);
    }
    const champions = G.players.filter((r) => r.seasons.some((s) => s.season === n && s.honors.some((h) => h.key === 'title_key')));
    assert.equal(champions.length > 0, Boolean(data.playoffs.champion));
  }
  for (const r of G.players) {
    assert.ok(Math.abs(r.seasons.reduce((t, s) => t + s.points, 0) - r.points) < 1e-6, r.name);
    assert.ok(r.seasons.every((s) => personOf.has(`${G.keys[s.season]}|${s.id}`)), `${r.name}: only this league's seasons`);
  }
  topTitles.add(G.players[0].name);
  const goatPage = run('pageGoat()');
  assert.ok(goatPage.includes(G.players[0].name.split(' ').at(-1)) && goatPage.includes('goat-hero'));
  if (L.league === 'NCAA') assert.ok(goatPage.includes('Defensive Player of the Year 3') && !/Best FSA|UAAP| SP /.test(goatPage), 'NCAA criteria');
  assert.ok(goatPage.includes(`season=${G.keys[G.players[0].season]}`), 'links open this league');

  // ---- Records, all seasons: the raw maxima of this league only
  for (const stage of ['season', 'playoffs']) {
    context.stage = stage;
    run('current.stage = stage; recordsScope = "all";');
    const ids = rows(context.rawGames.ids);
    const stageOf = new Map(rows(context.rawIndex.games).map((g) => [`${g.season}|${g.game_id}`, g.stage]));
    const mine = rows(context.rawGames.appearances).filter((a) => keys.has(a.season)
      && (stage === 'season' ? ELIMS : ['playoffs']).includes(stageOf.get(`${a.season}|${a.game_id}`)));
    for (const stat of ['pts', 'reb', 'ast', 'stl', 'blk', 'fg3m', 'min']) {
      const top = run(`recordTop(recordsAllRows(stage).players, (r) => r.${stat}).shown[0]`);
      assert.equal(top.value, Math.max(...mine.map((a) => a[stat])), `${L.name} ${stage} ${stat}`);
      assert.ok(keys.has(top.row.season) && ids.some((x) => x.id === top.row.id));
    }
    const scored = all.filter((g) => (stage === 'season') === (g.a.stage !== 'playoffs'));
    assert.equal(run('recordTop(recordsAllRows(stage).scores, (r) => r.pts).shown[0].value'), Math.max(...scored.flatMap((g) => [g.a.score_a, g.a.score_b])));
    assert.equal(run('recordTop(recordsAllRows(stage).scores, (r) => r.pts, { low: true }).shown[0].value'), Math.min(...scored.flatMap((g) => [g.a.score_a, g.a.score_b])));
    const html = run('pageRecords()');
    for (const text of ['All seasons', 'Single-game highs', 'Biggest wins', 'Lowest-scoring games', 'Team shooting in a game']) assert.ok(html.includes(text), text);
    assert.equal(html.includes('Best season averages'), stage === 'season');
    assert.ok(!/NaN|undefined/.test(html), `${L.name} records`);
    for (const [, key] of html.matchAll(/#\/game\/\d+\?season=(\w+)/g)) assert.ok(keys.has(key), `${key} is not ${L.name}`);
  }
  run('recordsScope = "season"; current.stage = "season";');
  assert.ok(run('pageRecords()').includes('data-records-scope="all"'));
  assert.ok(!/NaN|undefined/.test(page + goatPage), `${L.name}: no broken values`);
}
// NCAA juniors Season 102: official winners on file, so the Awards page has Season 101's layout (no projected-race cards)
for (const key of ['ncaa101j', 'ncaa102j']) {
  context.fixture = load(key);
  context.location.hash = `#/awards?season=${key}&stage=season`;
  run('DATA = fixture; current = parseHash(); awardView = "mvp";');
  const html = run('pageAwards()');
  for (const title of ['Champion', 'Finals MVP', 'Most Valuable Player', 'Rookie of the Year', 'Defensive Player of the Year', 'Most Improved Player', 'Mythical Five', 'All-Defensive Team']) {
    assert.ok(html.includes(title), `${key} ${title}`);
  }
  assert.ok(!/Projected MVP|MVP ineligible|Estimated race leader/.test(html), `${key}: official results only`);
}
assert.equal(topTitles.size, 4, 'four different ladders');

console.log(`Verified History, GOAT and Records for ${LEAGUES.length} leagues: ${checkedGames} games recounted for the lowest and highest scoring lists.`);
