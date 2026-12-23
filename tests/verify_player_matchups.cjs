const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const context = vm.createContext({
  document: { addEventListener() {}, getElementById: () => ({ innerHTML: '', addEventListener() {} }) },
  location: { hash: '#/player/UST%7CM.%20Llemit?season=89&stage=season' }, URLSearchParams,
});
const source = require('./site-path.cjs').appSource();
vm.runInContext(source.slice(0, source.indexOf('window.addEventListener("hashchange"')), context);
const read = key => JSON.parse(fs.readFileSync(path.join(root, `site/data/${/^\d/.test(key) ? 's' : ''}${key}.json`), 'utf8'));
context.uaap = ['89', '88', '87', '86', '85', '84'].map(read);
context.ncaa = ['ncaa102m', 'ncaa101m', 'ncaa100m'].map(read);
context.juniors = ['ncaa102j', 'ncaa101j', 'ncaa100j'].map(read);
const run = code => vm.runInContext(code, context);
const plain = code => JSON.parse(run(`JSON.stringify(${code})`));
run('DATA = uaap[0]; current.season = "89"; current.stage = "season";');
const llemit = plain('playerHistoryRows("UST|M. Llemit", DATA.player_profiles["UST|M. Llemit"], uaap)');
assert.deepEqual(llemit.map(r => r.season), [89, 88, 87, 86]);
context.history = llemit;
const state = { opponent: 'DLSU', team: '', split: 'all', seasonKey: '88' };
context.state = state;
const model = plain('playerMatchupModel(history, uaap, state)');
const expected = context.uaap.flatMap(data => (data.logs['UST|M. Llemit'] || [])
  .filter(log => log.opp === 'DLSU' && log.stage !== 'extra')
  .map(log => data.box_scores[log.game_id].UST.find(p => p.player === 'M. Llemit'))
  .filter(p => !p.dnp));
const sum = key => expected.reduce((total, game) => total + game[key], 0);
assert.equal(model.career[0].averages.gp, expected.length);
assert.equal(model.career[0].averages.gs, expected.filter(p => p.starter).length);
assert.equal(model.career[0].averages.pts, sum('pts') / expected.length);
assert.equal(model.career[0].averages.min, sum('seconds') / expected.length / 60);
assert.equal(model.career[0].averages.fg_pct, 100 * sum('fgm') / sum('fga'));
assert.equal(model.career[0].averages.fg3_pct, 100 * sum('fg3m') / sum('fg3a'));
assert.equal(model.selectedSeason.season, 88);
assert.ok(model.selectedGames.every(g => g.season === 88 && g.opp === 'DLSU'));
const regular = plain('playerMatchupGames(history, uaap, { opponent: "DLSU", split: "season" })');
const playoffs = plain('playerMatchupGames(history, uaap, { opponent: "DLSU", split: "playoffs" })');
assert.equal(regular.games.length + playoffs.games.length, expected.length);
assert.ok(regular.games.every(g => ['r1', 'r2'].includes(g.stage)));
assert.ok(playoffs.games.every(g => g.stage === 'playoffs'));
const markup = run('playerOpponentMarkup(history, uaap, DATA, state)');
assert.ok(markup.includes('data-matchup-opponent="ADMU"'));
assert.ok(!markup.includes('data-matchup-opponent="UST"'));
assert.ok(markup.includes('data-matchup-season="88"'));
for (const game of model.selectedGames) assert.ok(markup.includes(`game/${game.game_id}?season=88`));
// Career percentages must come from all makes / all attempts, never averaged season percentages.
context.synthetic = [{ pts: 10, starter: true, seconds: 60, fgm: 1, fga: 1 },
  { pts: 20, starter: false, seconds: 120, fgm: 1, fga: 9 }];
assert.equal(plain('aggregatePlayerGames(synthetic)').averages.fg_pct, 20);
assert.equal(plain('aggregatePlayerGames([])').averages.gp, 0);
// Logs include confirmed DNPs, unlisted players and missing boxes, while averages
// still count only appearances. Future games and seeding tiebreakers stay excluded.
const playedBox = { player: 'X. Player', dnp: false, starter: true, seconds: 600, pts: 20,
  reb: 5, ast: 3, stl: 1, blk: 0, tov: 2, fgm: 7, fga: 10, fg3m: 2, fg3a: 4, ftm: 4, fta: 4, plus_minus: 8 };
context.syntheticSeason = { meta: { league: 'UAAP', season: 89, key: '89', stages: [{ id: 'season', label: 'Regular Season' }] },
  teams: { UST: 'UST', DLSU: 'DLSU' },
  games: [1, 2, 3, 4, 5, 6].map(game_id => ({ game_id, date: `Sep ${game_id}`, team_a: 'UST', team_b: 'DLSU',
    stage: game_id === 6 ? 'extra' : 'r1', round: '1st Round', score_a: game_id === 5 ? 0 : 80, score_b: game_id === 5 ? 0 : 70 })),
  logs: { 'UST|X. Player': [{ game_id: 1, stage: 'r1', opp: 'DLSU' }, { game_id: 2, stage: 'r1', opp: 'DLSU' }] },
  box_scores: { 1: { UST: [playedBox] }, 2: { UST: [{ ...playedBox, dnp: true, pts: 0 }] },
    3: { UST: [{ ...playedBox, player: 'Y. Player' }] }, 6: { UST: [playedBox] } },
};
context.syntheticHistory = [{ id: 'UST|X. Player', season: 89, seasonKey: '89', team: 'UST', shortName: 'X. Player' }];
const dnpModel = plain('playerMatchupModel(syntheticHistory, [syntheticSeason], { opponent: "DLSU", split: "all", seasonKey: "89" })');
assert.equal(dnpModel.games.length, 1);
assert.deepEqual(dnpModel.selectedGames.map(g => g.status), ['Played', 'DNP', 'DNP', 'Unavailable']);
assert.equal(dnpModel.career[0].averages.gp, 1);
assert.equal(dnpModel.career[0].averages.gs, 1);
assert.equal(dnpModel.career[0].averages.pts, 20);
assert.ok(dnpModel.selectedGames.filter(g => g.status !== 'Played').every(g => g.pts === null && g.seconds === null));
assert.ok(dnpModel.gaps.some(gap => gap.includes('1 team game has no box score')));
const dnpMarkup = run('playerOpponentMarkup(syntheticHistory, [syntheticSeason], syntheticSeason, { opponent: "DLSU", split: "all", seasonKey: "89" })');
assert.ok(dnpMarkup.includes('>DNP</span>'));
assert.ok(dnpMarkup.includes('Box score unavailable'));
for (const game of dnpModel.selectedGames) assert.ok(dnpMarkup.includes(`game/${game.game_id}?season=89`));
assert.ok(!dnpMarkup.includes('game/5?season=89'));
run('DATA = syntheticSeason; current.stage = "season"; current.season = "89";');
const mainLog = run('playerGameLogMarkup("UST|X. Player", "UST")');
assert.ok(mainLog.includes('>DNP</span>') && mainLog.includes('Box score unavailable'));
assert.ok(mainLog.includes('1st Round') && mainLog.includes('W 80-70'));
assert.ok(mainLog.includes('game/2?season=89'));
assert.ok(!mainLog.includes('null-null'));
run('DATA = ncaa[0]; current.season = "ncaa102m";');
const mangubat = plain('playerHistoryRows("JRU|L. Mangubat", DATA.player_profiles["JRU|L. Mangubat"], ncaa)');
assert.deepEqual(mangubat.map(r => [r.season, r.team]), [[102, 'JRU'], [100, 'MU']]);
context.history = mangubat;
context.state = { opponent: 'CSB', team: '', split: 'all', seasonKey: 'ncaa100m' };
const transferred = plain('playerMatchupModel(history, ncaa, state)');
assert.ok(transferred.career.some(r => r.team === 'MU'));
assert.ok(transferred.career.some(r => r.team === 'JRU'));
assert.ok(transferred.selectedGames.every(g => g.team === 'MU' && g.season === 100));
assert.ok(run('playerOpponentMarkup(history, ncaa, DATA, state)').includes('data-matchup-team'));
assert.ok(run('playerHistoryTable(history, 102)').includes('season=ncaa100m'));
assert.ok(run('careerStatsTables(history, ncaa, false)').includes('NCAA Men&#39;s Seasons 100–102'));
const muOnly = plain('playerMatchupModel(history, ncaa, { opponent: "CSB", team: "MU", split: "all" })');
assert.ok(muOnly.games.length > 0 && muOnly.games.every(g => g.team === 'MU'));
assert.equal(muOnly.career.length, 1);
// Identical abbreviated IDs can represent different juniors across seasons.
run('DATA = juniors[1];');
const eyo = plain('playerHistoryRows("EAC|E. Castillo", DATA.player_profiles["EAC|E. Castillo"], [juniors[1], juniors[0], juniors[2]])');
assert.equal(eyo.find(r => r.season === 100).id, 'EAC|E. Castillo (#10)');
assert.ok(!eyo.some(r => r.seasonKey.endsWith('m')));
// Every NCAA profile has a reciprocal career mapping and links to real player records.
let checked = 0;
for (const division of [context.ncaa, context.juniors]) {
  for (const data of division) {
    for (const [id, profile] of Object.entries(data.player_profiles)) {
      for (const [season, linkedId] of Object.entries(profile.history_ids)) {
        const linked = division.find(d => d.meta.season === Number(season));
        assert.ok(linked.player_profiles[linkedId], `${data.meta.key}/${id} links to missing ${season}/${linkedId}`);
        assert.equal(linked.player_profiles[linkedId].history_ids[data.meta.season], id);
      }
      checked++;
    }
  }
}
// Exercise the delegated controls as well as the pure rendering functions.
context.panel = { innerHTML: '', isConnected: true, removeAttribute() {},
  querySelector: () => ({ focus() {} }) };
run('DATA = uaap[0];');
context.history = llemit;
run('bindPlayerOpponentStats(panel, history, uaap, DATA, false)');
context.panel.onclick({ target: { closest: selector => selector === '[data-matchup-opponent]'
  ? { dataset: { matchupOpponent: 'DLSU' } } : null } });
assert.ok(context.panel.innerHTML.includes(`Career averages vs ${context.uaap[0].teams.DLSU}`));
context.panel.onclick({ target: { closest: selector => selector === '[data-matchup-season]'
  ? { dataset: { matchupSeason: '87' } } : null } });
assert.ok(context.panel.innerHTML.includes('Season 87 (2024–2025) games vs'));
context.panel.onchange({ target: { value: 'playoffs', matches: selector => selector === '[data-matchup-stage]' } });
assert.ok(context.panel.innerHTML.includes('value="playoffs" selected'));

(async () => {
  context.catalog = JSON.parse(fs.readFileSync(path.join(root, 'site/data/seasons.json'), 'utf8'));
  context.fixtures = Object.fromEntries(context.catalog.map(row => [row.season, read(row.season)]));
  run('SEASONS = catalog; loadSeason = async (key) => fixtures[key];');
  for (const selected of [context.uaap[0], context.ncaa[0], context.juniors[0]]) {
    const keys = context.catalog.filter(row => row.league === selected.meta.league && row.division === selected.meta.division).map(row => row.season);
    context.selectedFixture = selected;
    const loaded = await run('loadPlayerHistorySeasons(selectedFixture)');
    assert.deepEqual(Array.from(loaded.seasons, d => d.meta.key).sort(), keys.sort());
    assert.equal(loaded.partial, false);
  }
  const historyPanel = { innerHTML: '', isConnected: true, removeAttribute() {} };
  context.historyPanel = historyPanel;
  run(`document.getElementById = (id) => id === "player-season-history" ? historyPanel
    : id === "player-opponent-stats" ? panel : null;
    DATA = ncaa[0]; current.season = DATA.meta.key;`);
  await run('bindPlayerHistory("JRU|L. Mangubat")');
  assert.ok(historyPanel.innerHTML.includes('Season 100'));
  assert.ok(historyPanel.innerHTML.includes('Career averages'));
  assert.ok(historyPanel.innerHTML.includes('Career totals'));
  assert.ok(context.panel.innerHTML.includes('Career averages vs'));
  assert.ok(context.panel.innerHTML.includes('data-matchup-team'));
  run('current.parts = ["player", "JRU%7CL.%20Mangubat"]; document.getElementById = () => ({ value: "ncaa100m", setAttribute() {} });');
  await run('switchSeason("ncaa100m")');
  assert.ok(context.location.hash.includes('player/MU%7CL.%20Mangubat?season=ncaa100m'));
  console.log(`Verified DNP/unavailable game rows without inflating averages, Llemit vs DLSU arithmetic, opponent controls, box-score links, async rendering and ${checked} reciprocal career mappings.`);
})().catch(error => { console.error(error); process.exitCode = 1; });
