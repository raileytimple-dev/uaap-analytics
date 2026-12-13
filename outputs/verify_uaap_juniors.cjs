const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const read = file => JSON.parse(fs.readFileSync(path.join(root, 'site/data', file), 'utf8'));
const context = vm.createContext({
  document: { addEventListener() {}, getElementById: () => ({ innerHTML: '', addEventListener() {} }) },
  location: { hash: '#/standings?season=uaap88j&stage=season' }, URLSearchParams,
});
const source = fs.readFileSync(path.join(root, 'site/app.js'), 'utf8');
vm.runInContext(source.slice(0, source.indexOf('window.addEventListener("hashchange"')), context);
const run = code => vm.runInContext(code, context);
context.catalog = read('seasons.json');
context.juniors = [read('uaap88j.json'), read('uaap87j.json')];
run('SEASONS = catalog; DATA = juniors[0]; current = parseHash();');
assert.equal(run('leagueGroups(SEASONS).filter(g => g.league === "UAAP").length'), 2);
assert.equal(run('leagueGroups(SEASONS).find(g => g.name === "UAAP Juniors\'").items.length'), 2);
for (const [data, count, champion] of [[context.juniors[0], 62, 'FEU'], [context.juniors[1], 61, 'UST']]) {
  context.fixture = data;
  run('DATA = fixture; current.season = DATA.meta.key;');
  assert.equal(data.meta.games_played, count);
  assert.equal(data.playoffs.champion, champion);
  assert.equal(data.stages.season.standings.length, 8);
  assert.ok(data.stages.season.standings.every(t => t.gp === 14));
  for (const g of data.games) {
    assert.ok(data.teams[g.team_a] && data.teams[g.team_b]);
    const box = data.box_scores[g.game_id];
    assert.ok(box, `Missing box score ${g.game_id}`);
  }
  for (const page of ['pageStandings()', 'pagePlayers()', 'pageTeams()', 'pageAwards()', 'pagePlayoffs()', 'pageRecords()']) {
    assert.ok(run(page).length > 100, `${data.meta.key}: ${page}`);
  }
  const p = data.stages.season.players[0];
  context.playerId = p.id;
  assert.ok(run('pagePlayer(playerId)').includes('player-season-history'));
  assert.ok(!run('pagePlayer(playerId)').includes('Projected eligibility:'));
  assert.ok(run('pageTeam(DATA.stages.season.players[0].team)').length > 100);
  assert.ok(run('playerHistoryRows(playerId, DATA.player_profiles[playerId], juniors)').every(r => r.seasonKey.startsWith('uaap')));
}
context.senior = read('s89.json');
run('DATA = senior; current.season = "89";');
assert.equal(run('isRookie({id:"FEU|C. Cabonilas"})'), true);
assert.equal(run('isRookie({id:"FEU|E. Gish"})'), true);
assert.equal(run('isRookie({id:"ADMU|K. Alas"})'), true);
assert.equal(run('isRookie({id:"FEU|M. Shelton"})'), false);
assert.equal(run('isRookie({id:"NU|R. Jumamoy"})'), false);
assert.ok(run('awardView = "rookie"; pageAwards()').includes('Eligibility evidence'));
console.log('UAAP juniors: complete schedules, pages, histories, division separation and senior rookie rules passed.');
