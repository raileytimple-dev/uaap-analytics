// Rookies carry an "R" wherever players are listed: player links, roster tables, award cards and search answers.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { appSource, sitePath } = require('./site-path.cjs');

const context = vm.createContext({
  document: { addEventListener() {}, getElementById: () => ({ innerHTML: '', addEventListener() {} }), querySelectorAll: () => [] },
  location: { hash: '#/players?season=89&stage=season' }, URLSearchParams, Intl,
});
const source = appSource();
vm.runInContext(source.slice(0, source.indexOf('window.addEventListener("hashchange"')), context);
const run = (code) => vm.runInContext(code, context);
const load = (key) => JSON.parse(fs.readFileSync(sitePath(key), 'utf8'));
context.list = load('seasons');
run('SEASONS = list;');

// The search index flag agrees with the site's rule for every player-season.
const index = load('search-index');
const F = index.players.fields;
const bySeason = {};
for (const row of index.players.rows) (bySeason[row[F.indexOf('season')]] ||= []).push(row);
let compared = 0, rookies = 0;
for (const entry of context.list) {
  const rows = bySeason[entry.season];
  if (!rows) continue;
  context.data = load(entry.file.replace(/\.json$/, ''));
  for (const row of rows) {
    context.id = row[F.indexOf('id')];
    const site = run('isRookie({ id }, data)');
    assert.equal(Boolean(row[F.indexOf('rookie')]), site, `${entry.season} ${context.id}`);
    compared++; rookies += site ? 1 : 0;
  }
}
assert.ok(rookies > 50, 'rookies are found across seasons');

// Player links carry exactly one R, and only for rookies.
for (const key of ['s89', 's88', 's82', 'ncaa102m']) {
  context.fixture = load(key);
  run('DATA = fixture; current = parseHash();');
  const players = context.fixture.stages.season.players;
  const rookie = players.find((p) => run(`isRookie({ id: ${JSON.stringify(p.id)} })`));
  const veteran = players.find((p) => !run(`isRookie({ id: ${JSON.stringify(p.id)} })`));
  assert.ok(rookie, `${key}: a rookie exists`);
  assert.match(run(`playerLink({ id: ${JSON.stringify(rookie.id)} })`), /badge-rookie/, `${key}: rookie link`);
  assert.doesNotMatch(run(`playerLink({ id: ${JSON.stringify(veteran.id)} })`), /badge-rookie/, `${key}: veteran link`);
  // no table row shows the R twice
  for (const page of ['pagePlayers()', 'pageLeaders()', 'pageTeam(DATA.stages.season.players[0].team)']) {
    const html = run(page);
    for (const row of html.split('<tr').slice(1)) {
      assert.ok((row.match(/badge-rookie/g) || []).length <= 1, `${key} ${page}: duplicate R in ${row.slice(0, 160)}`);
    }
  }
}

// Award history cards mark a rookie in that award's own season.
context.fixture = load('s89');
run('DATA = fixture; current = parseHash();');
const roy = context.fixture.awards?.roy;
if (roy?.id) assert.match(run(`awardHistoryPlayerCard(DATA, DATA.awards.roy)`), /badge-rookie/, 'Rookie of the Year card');

console.log(`Verified rookie flags for ${compared} player-seasons (${rookies} rookies), single R badges on links and tables, and award cards.`);
