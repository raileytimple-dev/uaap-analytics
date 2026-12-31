// Seasons 84-89: quarter scores, team totals, game analysis and the matching page sections.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const site = path.join(__dirname, '..', 'site');
const context = vm.createContext({document:{addEventListener(){},getElementById:()=>({innerHTML:'',addEventListener(){}})},location:{hash:'#/?season=84'},URLSearchParams,URL});
const source = require('./site-path.cjs').appSource();
vm.runInContext(source.slice(0, source.indexOf('window.addEventListener("hashchange"')), context);
const run = (code) => vm.runInContext(code, context);
const sum = (list) => list.reduce((total, value) => total + value, 0);

for (const season of [84, 85, 86, 87, 88, 89]) {
  const data = context.fixture = JSON.parse(fs.readFileSync(path.join(site, 'data', `s${season}.json`), 'utf8'));
  run('DATA=fixture; current={...parseHash(), stage:"season", season:DATA.meta.key}');
  let quarters = 0;
  for (const game of data.games) {
    const sheet = data.box_score_details[game.game_id];
    for (const [team, score] of [[game.team_a, game.score_a], [game.team_b, game.score_b]]) {
      const at = `S${season} G${game.game_id} ${team}`;
      assert.equal(sheet.totals[team].pts, score, at);
      assert.equal(sheet.analysis[team].starter_points + sheet.analysis[team].bench_points, score, at);
      if (sheet.quarters) {
        assert.equal(sum(sheet.quarters[team]), score, at);
        assert.equal(sheet.quarters[team].length > 4, Boolean(game.ot), `${at} overtime`);
      }
    }
    if (sheet.quarters) quarters += 1;
    const page = run(`pageGame('${game.game_id}')`);
    assert(page.includes('Team totals') && page.includes('Game analysis'));
    assert.equal(page.includes('Quarter scoring'), Boolean(sheet.quarters));
    assert(!/undefined|NaN|Printed team totals/.test(page), `S${season} G${game.game_id}`);
  }
  assert.equal(quarters, season === 84 ? 60 : data.games.length);
  const standings = run('pageStandings()');
  assert(standings.includes('Box scores are available for all') && standings.includes('56 of 56 regular-season games'));
  for (const id of Object.keys(data.player_profiles)) {
    const page = run(`pagePlayer(${JSON.stringify(id)})`);
    assert(!/undefined|NaN/.test(page), id);
  }
  assert(run(`pagePlayer(${JSON.stringify(data.stages.season.players[0].id)})`).includes('player-stat-summary'));
}
context.fixture = JSON.parse(fs.readFileSync(path.join(site, 'data', 'ncaa102m.json'), 'utf8'));
run('DATA=fixture; current={...parseHash(), stage:"season", season:DATA.meta.key}');
assert(!run('pageStandings()').includes('Box scores are available'));
console.log('Verified Seasons 84-89: game details add up and every game and player page renders.');
