const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const context = vm.createContext({
  document: { addEventListener() {}, getElementById: () => ({ innerHTML: '', addEventListener() {} }) },
  location: { hash: '#/awards/mvp?season=89&stage=season' }, URLSearchParams,
});
const source = require('./site-path.cjs').appSource();
vm.runInContext(source.slice(0, source.indexOf('window.addEventListener("hashchange"')), context);
const run = code => vm.runInContext(code, context);
const plain = code => JSON.parse(run(`JSON.stringify(${code})`));
const read = key => JSON.parse(fs.readFileSync(path.join(root, `site/data/${/^\d/.test(key) ? 's' : ''}${key}.json`), 'utf8'));
context.uaap = ['89', '88', '87', '86', '85', '84'].map(read);
context.ncaa = ['ncaa102m', 'ncaa101m', 'ncaa100m'].map(read);
context.juniors = ['ncaa102j', 'ncaa101j', 'ncaa100j'].map(read);
context.catalog = JSON.parse(fs.readFileSync(path.join(root, 'site/data/seasons.json'), 'utf8'));
run('SEASONS = catalog; DATA = uaap[0]; current = parseHash(); awardHistoryArchive = { seasons: uaap, partial: false };');
const mvp = plain('awardHistoryRows("mvp", uaap)');
assert.deepEqual(mvp.map(r => r.season), [84, 85, 86, 87, 88, 89]);
assert.deepEqual(mvp.map(r => r.winner.id), ['ADMU|A. Kouame', 'UP|M. Diouf', 'DLSU|K. Quiambao', 'DLSU|K. Quiambao', 'FEU|J. Pasaol', 'NU|R. Jumamoy']);
assert.equal(mvp.at(-1).rating, 68.286);
assert.ok(mvp.every(row => Number.isFinite(row.rating)));
const mvpHtml = run('pageAwardHistory("mvp")');
for (const row of mvp) {
  assert.ok(mvpHtml.includes(`${encodeURIComponent(row.winner.id)}?season=${row.seasonKey}&stage=season`));
}
assert.ok(mvpHtml.includes('award-history-watermark'));
assert.ok(mvpHtml.includes('assets/team-logos/nu.png'));
assert.ok(mvpHtml.includes('>SP</th>'));
assert.equal(plain('awardHistoryRows("mvp", uaap, "DLSU")').length, 2);
assert.ok(plain('awardHistoryRows("mythical", uaap, "UST")').every(r => r.winner.team === 'UST'));
assert.equal(plain('awardHistoryRows("mythical", uaap)').length, 30);
const missing = plain('awardHistoryRows("foy", uaap)');
assert.ok(missing.every(r => r.winner === null), 'unrecorded categories must not invent winners');
const publishedFixture = structuredClone(context.uaap[0]);
publishedFixture.official.sp_leaders = [{ id: 'NU|R. Jumamoy', team: 'NU', value: 123.456 }];
context.publishedFixture = publishedFixture;
assert.equal(plain('awardHistoryRows("mvp", [publishedFixture])')[0].rating, 123.456);
for (const seasons of [context.uaap, context.ncaa, context.juniors]) {
  context.seasonFixtures = seasons;
  run('DATA = seasonFixtures[0]; current.season = DATA.meta.key; current.params = new URLSearchParams(); awardHistoryArchive = { seasons: seasonFixtures, partial: false };');
  for (const key of ['mvp', 'roy', 'mythical', 'foy', 'dpoy', 'mip', 'champion', 'finals_mvp']) {
    context.key = key;
    const html = run('pageAwardHistory(key)');
    if (!run('awardInLeague(key)')) { // UAAP has no Freshman, DPOY or MIP; the NCAA has no Best FSA
      assert.ok(html.includes('Award not found'), `${seasons[0].meta.key}/${key} should not be offered`);
      continue;
    }
    assert.ok(html.includes('aria-current="page"'), `${seasons[0].meta.key}/${key}`);
    assert.ok(html.includes('id="award-history-team"'));
    if (['champion', 'finals_mvp'].includes(key)) {
      assert.ok(html.includes('Final series') && html.includes('Finals MVP'));
      assert.equal(/>Finalists<\/th>/.test(html), key === 'champion', 'Finalists appear only in Champion history');
      if (key === 'finals_mvp') {
        for (const stat of ['GP', 'GS', 'MIN', 'PTS', 'REB', 'AST', 'STL', 'BLK', 'TO', 'FG%', '3P%', 'FT%']) {
          assert.ok(html.includes(`>${stat}</th>`), `${key}: missing Finals ${stat}`);
        }
      } else {
        assert.ok(!/>PTS<\/th>/.test(html), 'Champion history shows the matchup instead of player stats');
      }
      assert.ok(!/>SP<\/th>|>PAV<\/th>/.test(html), 'finals pages exclude statistical points');
    } else {
      assert.ok(html.includes(seasons[0].meta.league === 'NCAA' ? '>PAV</th>' : '>SP</th>'));
    }
  }
}
run('DATA = ncaa[0]; current.season = DATA.meta.key; awardHistoryArchive = { seasons: ncaa, partial: false };');
assert.deepEqual(plain('awardHistoryRows("mvp", ncaa)').map(r => r.rating), [52.38, 49, 45.91]);
const titles = run('pageAwards()');
for (const key of ['mvp', 'roy', 'mythical', 'foy', 'dpoy', 'mip', 'champion', 'finals_mvp']) {
  assert.ok(titles.includes(`awards/${key}?season=ncaa102m`));
}
assert.ok(titles.includes('id="award-race"'), 'award ladders stay available');
const champions = plain('awardHistoryRows("champion", ncaa)');
assert.equal(champions[0].champion, 'MU');
assert.deepEqual(champions[0].finalists, ['MU', 'CSB']);
assert.equal(champions[0].winner.id, 'MU|C. Escamis');
assert.equal(champions[0].finalsStats.gp, 2);
assert.equal(champions[0].finalsStats.pts, 24);
assert.equal(champions[0].finalsStats.ast, 4);
context.championRow = champions[0];
assert.ok(run('awardHistorySeries(championRow)').includes('MU 2–0 CSB'));
const latestFinals = champions.at(-1); // only a season without a recorded champion counts as pending
if (!latestFinals.data.playoffs?.champion) assert.ok(!latestFinals.champion && !latestFinals.winner, 'pending NCAA finals do not acquire winners');
else assert.ok(latestFinals.champion && latestFinals.winner, 'completed NCAA finals show the champion and Finals MVP');
const uaapFinals = plain('awardHistoryRows("finals_mvp", uaap)');
assert.deepEqual(uaapFinals.at(-1).finalists, ['UP', 'FEU']);
if (!uaapFinals.at(-1).data.awards?.finals_mvp) { // only an unannounced Finals MVP counts as pending
  assert.ok(!uaapFinals.at(-1).winner, 'pending UAAP Finals MVP stays pending');
  assert.equal(uaapFinals.at(-1).finalsStats, null, 'pending Finals stats stay blank');
} else {
  assert.ok(uaapFinals.at(-1).winner && uaapFinals.at(-1).finalsStats, 'completed UAAP Finals show the Finals MVP and Finals averages');
}
const up87 = uaapFinals.find(row => row.season === 87);
assert.equal(up87.finalsStats.gp, 3);
assert.equal(up87.finalsStats.pts, 41 / 3);
const finalsFixture = structuredClone(context.uaap.find(data => data.meta.season === 87));
const finalsWinner = finalsFixture.awards.finals_mvp;
finalsFixture.stages.playoffs.players.find(p => p.id === finalsWinner.id).pts = 999;
context.finalsFixture = finalsFixture;
assert.equal(plain('awardHistoryRows("finals_mvp", [finalsFixture])')[0].finalsStats.pts, 41 / 3,
  'Finals averages must not use whole-playoff averages');
finalsFixture.box_scores = {};
assert.equal(plain('awardHistoryRows("finals_mvp", [finalsFixture])')[0].finalsStats.pts, 13.7,
  'recorded Finals averages are used when Finals box scores are unavailable');
// Test the route's loading and league isolation rather than only table markup.
context.fixtures = Object.fromEntries([...context.uaap, ...context.ncaa, ...context.juniors].map(d => [d.meta.key, d]));
run('loadSeason = async key => fixtures[key]; render = () => { globalThis.rendered = pageAwardHistory(current.parts[1]); };');
(async () => {
  for (const [key, expected] of [['89', 6], ['ncaa102m', 3], ['ncaa102j', 3]]) {
    context.selectedKey = key;
    run('DATA = fixtures[selectedKey]; location.hash = "#/awards/mvp?season=" + selectedKey;');
    await run('route()');
    assert.equal(run('awardHistoryArchive.seasons.length'), expected);
    assert.ok(run('awardHistoryArchive.seasons.every(data => data.meta.league === DATA.meta.league && data.meta.division === DATA.meta.division)'));
    assert.ok(context.rendered.includes('award-history-watermark'));
  }
  console.log('Verified all eight award histories, Champion finalists, Finals MVP statistics without finalists, historical cards, pending results and league-isolated routing.');
})().catch(error => { console.error(error); process.exitCode = 1; });
