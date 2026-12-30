// Checks the chart data: axis maximums, the player trend (season order, gaps, partial seasons), the game-by-game
// columns, team margins, the standings race and the ranked bars in Ask answers.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { appSource, sitePath } = require('./site-path.cjs');

const context = vm.createContext({ document: { addEventListener() {}, getElementById: () => ({ innerHTML: '', addEventListener() {} }),
  querySelectorAll: () => [] }, location: { hash: '#/ask?season=89&stage=season' }, URLSearchParams, URL, Intl });
const source = appSource();
vm.runInContext(source.slice(0, source.indexOf('window.addEventListener("hashchange"')), context);
const evaluate = (code) => vm.runInContext(code, context);

for (const [value, max] of [[0, 1], [0.4, 0.4], [7, 8], [11.5, 15], [14.2, 15], [16, 20], [17.6, 20], [62, 80]]) {
  assert.equal(Number(evaluate(`chartNiceMax(${value})`).toFixed(6)), max, `chartNiceMax(${value})`);
}

const seasons = JSON.parse(fs.readFileSync(sitePath('seasons'), 'utf8'))
  .filter((s) => s.league === 'UAAP' && s.division === "Men's" && s.number >= 57)
  .map((s) => JSON.parse(fs.readFileSync(sitePath(s.file.replace('.json', '')), 'utf8')));
function trend(season, id) {
  context.fx = { ordered: [seasons.find((d) => d.meta.season === season), ...seasons.filter((d) => d.meta.season !== season)], id };
  const rows = evaluate('DATA = fx.ordered[0]; playerTrendRows(playerHistoryRows(fx.id, DATA.player_profiles[fx.id], fx.ordered), fx.ordered)');
  return JSON.parse(JSON.stringify(rows.map((t) => ({ season: t.row.season, partial: t.partial, gap: t.gap }))));  // plain objects from the vm
}

// Season 83 was not held: Season 82 to Season 84 is not a gap.
assert.deepEqual(trend(85, 'ADMU|A. Kouame'), [
  { season: 81, partial: false, gap: false }, { season: 82, partial: false, gap: false }, { season: 84, partial: false, gap: false }, { season: 85, partial: false, gap: false }]);
// Seasons 80-82 have every box score; Season 79 has only some, so its point is hollow.
assert.deepEqual(trend(82, 'DLSU|A. Melecio'), [
  { season: 79, partial: true, gap: false },
  { season: 80, partial: false, gap: false }, { season: 81, partial: false, gap: false }, { season: 82, partial: false, gap: false }]);
// One season of games draws no chart.
assert.equal(evaluate('playerTrendMarkup([{ row: { season: 89 } }])'), '');

// Columns: the data end is rounded, the baseline is square.
assert.equal(evaluate('chartColumnPath(10, 20, 100, 40)'), 'M10.0,100.0V44.0Q10.0,40.0 14.0,40.0H26.0Q30.0,40.0 30.0,44.0V100.0Z');
assert.equal(evaluate('chartColumnPath(10, 20, 100, 160)'), 'M10.0,100.0V156.0Q10.0,160.0 14.0,160.0H26.0Q30.0,160.0 30.0,156.0V100.0Z');

const byKey = (key) => seasons.find((d) => d.meta.key === key);
const plain = (code) => JSON.parse(evaluate(`JSON.stringify(${code})`));

// Game by game: one column per team game; DNPs and games without box scores are baseline dots.
context.fx = byKey('89');
const lagat = plain(`(() => { DATA = fx; const logs = playerSeasonGameLog({ id: 'UE|T. Lagat', team: 'UE', shortName: 'T. Lagat' }, DATA,
  (stage) => gameInStage({ stage }, 'season'));
  const s = playerGameSummary(logs, 'pts');
  return { games: logs.length, bars: playerGameBars(logs, 'pts', 'PTS', 'points').map((b) => [b.value, b.missing]),
    high: s.high.pts, highIndex: s.highIndex, average: s.average, played: s.played }; })()`);
assert.equal(lagat.games, 14);
assert.equal(lagat.bars.filter(([, missing]) => !missing).length, lagat.played);
assert.equal(lagat.high, Math.max(...lagat.bars.filter(([, m]) => !m).map(([v]) => v)));
assert.equal(lagat.bars[lagat.highIndex][0], lagat.high);
assert.equal(Number((lagat.average).toFixed(1)), 20.7, 'Lagat averaged 20.7 PPG in Season 89');
// A game without a box score is a dot, not a zero: Season 81 is complete, so drop game 11 (UE) from a copy.
context.fx = byKey('81');
const pasaolLog = (drop) => plain(`(() => { DATA = Object.assign({}, fx, { box_scores: Object.fromEntries(Object.entries(fx.box_scores)
  .filter(([id]) => id !== '${drop}')) }); const logs = playerSeasonGameLog({ id: 'UE|A. Pasaol', team: 'UE', shortName: 'A. Pasaol' }, DATA,
  (stage) => gameInStage({ stage }, 'season')); return playerGameSummary(logs, 'pts'); })()`);
assert.equal(pasaolLog('none').unavailable, 0, 'Season 81 has every box score');
const partial = pasaolLog('11');
assert.ok(partial.unavailable === 1 && partial.played > 0, 'a game without a box score shows as a dot');

// Team margins: wins above zero, losses below, in game order.
context.fx = byKey('88');
const margins = plain(`(() => { DATA = fx; return teamMarginRows('NU', DATA.games.filter((g) => (g.team_a === 'NU' || g.team_b === 'NU') && gameInStage(g, 'season'))).map((r) => r.margin); })()`);
const nu = byKey('88').stages.season.standings.find((r) => r.team === 'NU');
assert.equal(margins.length, nu.w + nu.l);
assert.equal(margins.filter((m) => m > 0).length, nu.w);
assert.equal(evaluate('marginText(-18)'), '−18');
assert.equal(evaluate('marginText(25)'), '+25');

// Standings race: only for fully dated elimination rounds that match every team's W-L.
for (const key of ['80', '81', '82', '84', '85', '86', '87', '88', '89']) {
  context.fx = byKey(key);
  const race = plain('standingsRace(fx, "season")');
  assert.ok(race, `Season ${key} has a standings race`);
  for (const row of byKey(key).stages.season.standings) {
    const line = race.find((l) => l.key === row.team);
    assert.equal(line.values.length, row.w + row.l + 1, `Season ${key} ${row.team} games`);
    assert.equal(line.values.at(-1), row.w - row.l, `Season ${key} ${row.team} finishes at W minus L`);
  }
  assert.deepEqual(race.map((l) => l.key), byKey(key).stages.season.standings.map((r) => r.team), 'race lines follow the standings order');
}
for (const key of ['57', '64', '79']) {  // incomplete games, or undated
  context.fx = byKey(key);
  assert.equal(evaluate('standingsRace(fx, "season")'), null, `Season ${key} has no standings race`);
}

// Ranked bars: at least three rows, none negative; the leader is first and full width.
const bars = evaluate(`barListMarkup([{ name: 'A', value: 20, display: '20.0' }, { name: 'B', value: 10, display: '10.0' },
  { name: 'C', value: 5, display: '5.0' }], 'Test')`);
assert.match(bars, /class="is-first"[\s\S]*width:100\.0%[\s\S]*width:50\.0%[\s\S]*width:25\.0%/);
assert.equal(evaluate(`barListMarkup([{ name: 'A', value: 2 }, { name: 'B', value: 1 }], 'Test')`), '');
assert.equal(evaluate(`barListMarkup([{ name: 'A', value: 2 }, { name: 'B', value: 1 }, { name: 'C', value: -1 }], 'Test')`), '');

// Ask answers carry the bars for "most" questions and none for "fewest" ones.
context.raw = JSON.parse(fs.readFileSync(sitePath('search-index'), 'utf8'));
context.list = JSON.parse(fs.readFileSync(sitePath('seasons'), 'utf8'));
context.games = JSON.parse(fs.readFileSync(sitePath('search-games'), 'utf8'));
evaluate('SEASONS = list; current = parseHash(); SEARCH = prepareSearchIndex(raw); GAMES = prepareGameIndex(games, SEARCH);');
const ask = (question) => { context.question = question; return evaluate('answerQuestion(question)'); };
for (const question of ['Who led UAAP Season 89 in scoring?', 'most assists in a Finals game', 'most points in history',
  'highest scoring team in a game', 'biggest win in history']) {
  const html = ask(question);
  assert.equal((html.match(/<li/g) || []).length >= 3 && /class="bar-list[" ]/.test(html), true, `bars for "${question}"`);
  assert.ok(html.search(/class="bar-list[" ]/) < html.indexOf('<table'), `bars sit above the table for "${question}"`);
}
assert.match(ask('Who led UAAP Season 89 in scoring?'), /class="is-first"[\s\S]*Lagat[\s\S]*20\.7/);
assert.ok(!ask('fewest turnovers uaap 89').includes('bar-list'), 'no bars for a "fewest" question');
// career totals stack by stage: a legend, one segment per stage played, a tooltip; a season leader board does not
const stackedHtml = ask('most points in history');
assert.ok(stackedHtml.includes('bar-list is-stacked') && stackedHtml.includes('bar-legend') && stackedHtml.includes('bar-seg is-r1') && stackedHtml.includes('bar-tip'), 'stacked stage bars');
assert.ok(!ask('Who led UAAP Season 89 in scoring?').includes('is-stacked'), 'season leaders keep plain bars');

console.log('Verified chart axis maximums, player trend seasons, game-by-game columns, team margins, standings races and Ask bars (plain and stacked by stage).');
