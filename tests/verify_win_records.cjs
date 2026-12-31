// "Winning record" on the player page: the team's results in games the player appeared in.
// Recounts every player of the five UP players who reached three straight Finals (Seasons 84-86) from the raw
// per-player game logs, and checks the N/A wording for a player who never made the Final Four.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const context = vm.createContext({
  document: { addEventListener() {}, getElementById: () => ({ innerHTML: '', addEventListener() {} }) },
  location: { hash: '#/player/UP%7CC.%20Cansino?season=86&stage=season' }, URLSearchParams,
});
vm.runInContext(require('./site-path.cjs').appSource().replace(/window\.addEventListener\("hashchange"[\s\S]*$/, ''), context);
const read = (key) => JSON.parse(fs.readFileSync(path.join(root, `site/data/s${key}.json`), 'utf8'));
const keys = fs.readdirSync(path.join(root, 'site/data')).filter((f) => /^s\d+\.json$/.test(f))
  .map((f) => Number(f.slice(1, -5))).filter((n) => n >= 57 && n <= 89).sort((a, b) => b - a);
context.uaap = keys.map(read);
const run = (code) => vm.runInContext(code, context);
const plain = (code) => JSON.parse(run(`JSON.stringify(${code})`));
run('DATA = uaap[0]; current.season = "89"; current.stage = "season";');

const maroon5 = ['UP|C. Cansino', 'UP|C. Tamayo', 'UP|J. Cagulangan', 'UP|M. Diouf', 'UP|Z. Lucero'];
const tally = (logs, test) => logs.filter(test).reduce((r, g) => (g.result[0] === 'W' ? [r[0] + 1, r[1]] : [r[0], r[1] + 1]), [0, 0]);
const summary = {};
for (const id of maroon5) {
  const seasons = run(`uaap.filter((d) => ${JSON.stringify(Object.keys(context.uaap.reduce((a, d) => (d.logs?.[id] ? { ...a, [d.meta.key]: 1 } : a, {}))))}.includes(d.meta.key))`);
  const selected = context.uaap.find((d) => d.logs?.[id]);
  assert.ok(selected, `${id} has game logs`);
  run(`DATA = uaap.find((d) => d.logs && d.logs[${JSON.stringify(id)}])`);
  context.id = id;
  const list = plain('uaap.filter((d) => d.logs && d.logs[id]).map((d) => d.meta.season)');
  context.pool = context.uaap.filter((d) => d.logs?.[id]);
  run('pool.sort((a, b) => b.meta.season - a.meta.season); DATA = pool[0];');
  const rows = plain('playerHistoryRows(id, DATA.player_profiles[id], pool)');
  const entries = plain('playerRecordEntries(playerHistoryRows(id, DATA.player_profiles[id], pool), pool)');
  assert.deepEqual(entries.map((e) => e.season), list.slice().sort((a, b) => a - b), `${id}: one entry per season played`);
  for (const e of entries) {
    const data = context.uaap.find((d) => d.meta.season === e.season);
    const logs = data.logs[id].filter((g) => g.stage !== 'extra');
    assert.deepEqual(e.reg, tally(logs, (g) => g.stage !== 'playoffs'), `${id} S${e.season} regular season`);
    assert.deepEqual(e.po, tally(logs, (g) => g.stage === 'playoffs'), `${id} S${e.season} Final Four`);
    assert.deepEqual(e.r1, tally(logs, (g) => g.stage === 'r1'), `${id} S${e.season} 1st round`);
    assert.deepEqual(e.r2, tally(logs, (g) => g.stage === 'r2'), `${id} S${e.season} 2nd round`);
    assert.equal(e.splitRounds, true);
    assert.ok(e.po[0] + e.po[1] > 0 && e.teamPlayoffs > 0, `${id} S${e.season}: UP reached the Final Four`);
  }
  const total = plain('playerRecordTotals(playerRecordEntries(playerHistoryRows(id, DATA.player_profiles[id], pool), pool))');
  summary[id] = { reg: total.reg, po: total.po, seasons: entries.map((e) => e.season) };
  const html = run('playerRecordMarkup(playerHistoryRows(id, DATA.player_profiles[id], pool), pool)');
  assert.match(html, /Winning record/);
  assert.match(html, /Career/);
  assert.ok(!/N\/A: the player did not make/.test(html.replace(/title="[^"]*"/g, '')) || false, `${id} made the Final Four`);
}

// A player whose teams never reached the Final Four: N/A with the reason.
const never = context.uaap.flatMap((d) => Object.keys(d.logs || {}).map((id) => [d, id]))
  .find(([d, id]) => d.meta.season >= 84 && d.logs[id].length >= 10
    && !d.games.some((g) => g.stage === 'playoffs' && (g.team_a === id.split('|')[0] || g.team_b === id.split('|')[0]))
    && !context.uaap.some((o) => o !== d && o.logs?.[id]));
assert.ok(never, 'found a one-season player on a team that missed the Final Four');
context.id = never[1];
context.pool = [never[0]];
run('DATA = pool[0];');
const markup = run('playerRecordMarkup(playerHistoryRows(id, DATA.player_profiles[id], pool), pool)');
assert.match(markup, /did not make the Final Four in their entire career/);
assert.match(markup, />N\/A</);

for (const [id, s] of Object.entries(summary)) console.log(id, 'reg', s.reg.join('-'), 'F4', s.po.join('-'), 'seasons', s.seasons.join(','));

// Search: highest / worst winning percentage and the questions the box scores cannot answer.
const idx = JSON.parse(fs.readFileSync(path.join(root, 'site/data/search-index.json'), 'utf8'));
const sctx = vm.createContext({ document: { addEventListener() {}, getElementById: () => ({ innerHTML: '', addEventListener() {} }), querySelectorAll: () => [] },
  location: { hash: '#/ask?season=89&stage=season' }, URLSearchParams, Intl });
vm.runInContext(require('./site-path.cjs').appSource().replace(/window\.addEventListener\("hashchange"[\s\S]*$/, ''), sctx);
sctx.raw = idx;
sctx.list = JSON.parse(fs.readFileSync(path.join(root, 'site/data/seasons.json'), 'utf8'));
sctx.games = JSON.parse(fs.readFileSync(path.join(root, 'site/data/search-games.json'), 'utf8'));
vm.runInContext('SEASONS = list; current = parseHash(); SEARCH = prepareSearchIndex(raw); GAMES = prepareGameIndex(games, SEARCH);', sctx);
const ask = (question) => { sctx.question = question; return vm.runInContext('[parseQuestion(question).intent, answerQuestion(question)]', sctx); };
const plainText = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
for (const [question, intent] of [['highest winning percentage in their uaap career minimum of 10 games', 'winPct'],
  ['worst winning percentage minimum 10 games', 'winPct'], ['Cagulangan win loss record', 'winPct'],
  ['most technical fouls', 'unavailable'], ['most dunks', 'unavailable'], ['most points in the 3rd quarter', 'quarterPoints'], ['points by quarter', 'quarterPoints']]) {
  const [got] = ask(question);
  assert.equal(got, intent, question);
}
// recount the leaders from the raw appearances
const pct = (ascending) => {
  const byPerson = new Map();
  for (const r of vm.runInContext("GAMES.appearances", sctx)) {
    if (r.stage === 'extra' || (r.win !== 0 && r.win !== 1)) continue;
    const g = byPerson.get(r.person) || [0, 0];
    g[r.win ? 0 : 1]++; byPerson.set(r.person, g);
  }
  const rows = [...byPerson.values()].filter((g) => g[0] + g[1] >= 10).map((g) => g[0] / (g[0] + g[1]) * 100);
  return ascending ? Math.min(...rows) : Math.max(...rows);
};
assert.match(plainText(ask('highest winning percentage minimum 10 games')[1]), new RegExp(pct(false).toFixed(1).replace('.', '\\.') + '%'));
assert.match(plainText(ask('worst winning percentage minimum 10 games')[1]), new RegExp(pct(true).toFixed(1).replace('.', '\\.') + '%'));
assert.match(plainText(ask('Cagulangan win loss record')[1]), /went 52–15 \(77\.6%\)/);
assert.match(plainText(ask('most technical fouls')[1]), /are not searchable by player yet/);

// Points by quarter (Season 81 sheets): recount from the raw box scores and check the search answer.
const s81 = JSON.parse(fs.readFileSync(path.join(root, 'site/data/s81.json'), 'utf8'));
let best = 0;
for (const [gameId, sides] of Object.entries(s81.box_scores)) {
  const game = s81.games.find((g) => g.game_id === Number(gameId));
  if (!game || game.stage === 'extra') continue;
  for (const rows of Object.values(sides)) for (const r of rows) if (r.q) {
    assert.equal(r.q.reduce((a, b) => a + b, 0), r.pts, `game ${gameId} ${r.player}: quarters add to points`);
    best = Math.max(best, r.q[3]);
  }
}
assert.equal(best, 18, 'best 4th quarter in the Season 81 sheets (Ravena, Finals Game 2)');
assert.match(plainText(ask('most points in the 4th quarter')[1]), /Ravena has the most points in the 4th quarter: 18 /);
// totals: summed over the games with a breakdown, for history and for a season
for (const [text, re] of [['most points in 4th quarter total', /most 4th-quarter points in history: \d+/], ['most points in the 4th quarter in history', /in history: \d+/],
  ['most points in the 4th quarter in a season', /in a season: \d+/], ['most 4th quarter points total season 89', /most 4th-quarter points: \d+/]]) {
  const out = plainText(ask(text)[1]);
  assert.match(out, re, text);
}
{
  const rows = vm.runInContext('GAMES.quarters', sctx);
  const sums = new Map();
  for (const r of rows) sums.set(r.person, (sums.get(r.person) || 0) + r.q4);
  const top = Math.max(...sums.values());
  assert.match(plainText(ask('most points in 4th quarter total')[1]), new RegExp(`in history: ${top}\\b`), 'career 4th-quarter total recounted');
}
assert.match(plainText(ask('points by quarter')[1]), /18 in the 4th/);

// Points per game by quarter, Seasons 87-89 (from the play-by-play): every box row adds up, and a player with a breakdown in
// every regular-season game gets the same PPG from the quarters as from the box scores.
for (const key of ['87', '88', '89']) {
  const data = JSON.parse(fs.readFileSync(path.join(root, `site/data/s${key}.json`), 'utf8'));
  let rowsWithQ = 0;
  for (const sides of Object.values(data.box_scores)) for (const rows of Object.values(sides)) for (const r of rows) if (r.q) {
    rowsWithQ++;
    assert.equal(r.q.reduce((a, b) => a + b, 0), r.pts, `S${key} ${r.player}: quarters add to points`);
  }
  assert.ok(rowsWithQ > 1000, `S${key} has quarter rows`);
}
{
  const s89 = JSON.parse(fs.readFileSync(path.join(root, 'site/data/s89.json'), 'utf8'));
  const lagat = [];
  for (const g of s89.games) {
    if (!['r1', 'r2'].includes(g.stage)) continue;
    const row = (s89.box_scores[g.game_id]?.UE || []).find((p) => p.player === 'T. Lagat');
    if (row && !row.dnp) lagat.push(row);
  }
  assert.ok(lagat.length >= 13 && lagat.every((r) => r.q), 'every Lagat regular-season game has a breakdown');
  const total = lagat.reduce((a, r) => a + r.pts, 0), q1 = lagat.reduce((a, r) => a + r.q[0], 0);
  const answer = plainText(ask('Lagat points per quarter')[1]);
  assert.match(answer, /Kristopher Lagat scores/);
  assert.ok(answer.includes(`S89 UE ${lagat.length} ${(total / lagat.length).toFixed(1)} ${(q1 / lagat.length).toFixed(1)}`), 'season row of Lagat matches the box scores');
}
console.log('Verified winning records for the UP Finals five and the N/A wording.');
