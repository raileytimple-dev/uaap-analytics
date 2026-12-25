// Records page (#/records): Players and Teams views, recounted from the raw season files.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { appSource, sitePath } = require('./site-path.cjs');

const context = vm.createContext({
  document: { addEventListener() {}, getElementById: () => ({ innerHTML: '', addEventListener() {} }), querySelectorAll: () => [] },
  location: { hash: '#/records?season=89&stage=season' }, URLSearchParams, Intl,
});
const source = appSource();
vm.runInContext(source.slice(0, source.indexOf('window.addEventListener("hashchange"')), context);
const run = (code) => vm.runInContext(code, context);
const load = (key) => JSON.parse(fs.readFileSync(sitePath(key), 'utf8'));
context.list = load('seasons');

const COUNTS = ['pts', 'reb', 'oreb', 'dreb', 'ast', 'stl', 'blk', 'tov', 'pf', 'fgm', 'fga', 'fg2m', 'fg2a', 'fg3m', 'fg3a', 'ftm', 'fta'];
const inStage = (g, stage) => (stage === 'season' ? g.stage === 'r1' || g.stage === 'r2' : g.stage === stage);

for (const [key, stage] of [['s89', 'season'], ['s89', 'playoffs'], ['s80', 'season'], ['s81', 'season'], ['ncaa102m', 'season'], ['uaap88j', 'season']]) {
  const data = load(key);
  context.fixture = data;
  run(`SEASONS = list; DATA = fixture; current = parseHash(); current.stage = ${JSON.stringify(stage)};`);
  const games = data.games.filter((g) => inStage(g, stage) && data.box_scores[g.game_id]);
  assert.ok(games.length, `${key} ${stage} has games`);

  // Players: the best game in each stat is the raw maximum over every appearance (no DNPs, no seeding games).
  const players = games.flatMap((g) => [g.team_a, g.team_b].flatMap((t) => data.box_scores[g.game_id][t].filter((p) => !p.dnp)));
  for (const stat of COUNTS) {
    const best = run(`recordTop(recordPlayerRows(recordGames(current.stage)), (r) => r.${stat})`);
    assert.equal(best.shown[0].value, Math.max(...players.map((p) => p[stat] || 0)), `${key} ${stage} player ${stat}`);
    assert.ok(best.shown.length <= 5);
    // "+N more" counts the other games equal to the fifth value
    const fifth = best.shown.at(-1).value;
    if (best.shown.length === 5) assert.equal(best.more, players.filter((p) => (p[stat] || 0) === fifth).length - best.shown.filter((x) => x.value === fifth).length, `${key} ${stat} ties`);
  }
  // Percentages need the minimum attempts; the best FG% is the raw best among qualified games.
  const fgBest = run('recordTop(recordPlayerRows(recordGames(current.stage)).filter((r) => r.fga >= 10), (r) => recordPct(r, "fg") + r.fgm / 1e4)');
  assert.ok(fgBest.shown.every((x) => x.row.fga >= 10));
  const qualified = players.filter((p) => p.fga >= 10).map((p) => p.fgm / p.fga);
  assert.ok(Math.abs(fgBest.shown[0].row.fgm / fgBest.shown[0].row.fga - Math.max(...qualified)) < 1e-9, `${key} best FG%`);

  // Teams: the printed or official totals where the game has them, else the player rows added up.
  const teams = games.flatMap((g) => [g.team_a, g.team_b].map((t) => {
    const printed = data.box_score_details?.[g.game_id]?.totals?.[t];
    const sum = Object.fromEntries(COUNTS.map((s) => [s, data.box_scores[g.game_id][t].filter((p) => !p.dnp).reduce((a, p) => a + (p[s] || 0), 0)]));
    return { ...sum, ...(printed ? Object.fromEntries(COUNTS.filter((s) => printed[s] != null).map((s) => [s, printed[s]])) : {}),
      pts: t === g.team_a ? g.score_a : g.score_b, quarters: data.box_score_details?.[g.game_id]?.quarters?.[t] };
  }));
  for (const stat of COUNTS) {
    const best = run(`recordTop(recordTeamRows(recordGames(current.stage)), (r) => r.${stat})`);
    assert.equal(best.shown[0].value, Math.max(...teams.map((t) => t[stat])), `${key} ${stage} team ${stat}`);
  }
  // Quarters and halves: only games with published quarter scores; halves leave out overtime.
  const withQ = teams.filter((t) => t.quarters?.length >= 4);
  for (const [name, idx] of [['q1', [0]], ['q4', [3]], ['h1', [0, 1]], ['h2', [2, 3]]]) {
    const best = run(`recordTop(recordTeamRows(recordGames(current.stage)).filter((r) => r.quarters), (r) => ${JSON.stringify(idx)}.reduce((s, i) => s + r.quarters[i], 0))`);
    if (!withQ.length) assert.equal(best.shown.length, 0, `${key} has no quarter scores`);
    else assert.equal(best.shown[0].value, Math.max(...withQ.map((t) => idx.reduce((s, i) => s + t.quarters[i], 0))), `${key} ${name}`);
  }

  // Both views render; the chosen view is the one shown.
  for (const view of ['players', 'teams']) {
    const html = run(`recordsView = ${JSON.stringify(view)}; pageRecords()`);
    assert.ok(html.includes('data-records-view="players"') && html.includes('data-records-view="teams"'), `${key} toggle`);
    assert.ok(html.includes(`data-records-view="${view}" aria-selected="true"`), `${key} ${view} selected`);
    for (const heading of ['Single-game highs', 'Shooting in a game', 'Top 10 Game Scores', 'Single-game team highs', 'Team shooting in a game', 'Quarters and halves']) {
      assert.ok(html.includes(heading), `${key} ${stage}: ${heading}`);
    }
    assert.equal(html.includes('Quarter scores are not on file'), !withQ.length, `${key} quarter note`);
  }
}

// Seasons 80 and 81 use their sheets' printed totals: the player rows plus the Team line.
for (const key of ['s80', 's81']) {
  const data = load(key);
  const details = Object.entries(data.box_score_details || {});
  assert.ok(details.length >= 59, `${key} printed totals`);
  for (const [id, sheet] of details) {
    for (const [team, t] of Object.entries(sheet.totals)) {
      const rows = data.box_scores[id][team].filter((p) => !p.dnp);
      const sum = (s) => rows.reduce((a, p) => a + (p[s] || 0), 0);
      assert.equal(t.reb, sum('reb') + t.team_reb, `${key} game ${id} ${team} rebounds`);
      assert.equal(t.tov, sum('tov') + t.team_tov, `${key} game ${id} ${team} turnovers`);
      assert.equal(t.pts, sum('pts'), `${key} game ${id} ${team} points`);
      assert.equal(t.dreb, t.reb - t.oreb);
    }
  }
}
// Season 80's record night: Alvin Pasaol's 49 points against La Salle (Oct 4, 2017).
context.fixture = load('s80');
run('DATA = fixture; current.stage = "season";');
const pasaol = run('recordTop(recordPlayerRows(recordGames("season")), (r) => r.pts).shown[0]');
assert.equal(pasaol.row.id, 'UE|A. Pasaol');
assert.equal(pasaol.value, 49);

console.log('Verified records: player and team single-game highs, shooting minimums, quarter and half scoring, ties, printed Season 80-81 totals and both views.');
