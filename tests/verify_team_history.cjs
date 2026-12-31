// Team history page (#/history): all-time records, Finals, twice-to-beat upsets, oddities and streaks, Seasons 57-89.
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
run('SEASONS = list; DATA = fixture; current = parseHash(); teamHistory = hist;');
const H = context.hist;

// Every UAAP men's season from 57 on, oldest first; each matches its own season file.
const expected = context.list.filter((s) => s.league === 'UAAP' && s.division === "Men's" && s.number >= 57).map((s) => s.number).sort((a, b) => a - b);
assert.deepEqual(H.seasons.map((s) => s.season), expected);
for (const s of H.seasons) {
  const data = load(`s${s.season}`);
  assert.deepEqual(s.standings.map((r) => [r.team, r.w, r.l]), data.stages.season.standings.map((r) => [r.team, r.w, r.l]), `S${s.season} standings`);
  assert.equal(s.champion, data.playoffs.champion, `S${s.season} champion`);
  assert.equal(s.standings.filter((r) => r.playoffs).length, 4, `S${s.season}: four playoff teams`);
  assert.ok(s.finals.games.length >= 2 && s.finals.games.length <= 3, `S${s.season} Finals games`);
}

const facts = JSON.parse(run('JSON.stringify(historyFacts(teamHistory))'));
const team = (code) => facts.teams.find((t) => t.team === code);
// titles add up to one per season; Season 67 is FEU's (awarded) though La Salle won the series on the court
assert.equal(facts.teams.reduce((n, t) => n + t.titles, 0), H.seasons.length);
const s67 = H.seasons.find((s) => s.season === 67);
assert.equal(s67.champion, 'FEU');
assert.equal(s67.finals.played_winner, 'DLSU');
// owner's examples: four 10-win teams only in Season 68; No. 4 seed champions NU (S77) and La Salle (S88)
const tenWins = (n) => H.seasons.filter((s) => s.standings.filter((r) => r.w >= 10).length === n).map((s) => s.season);
assert.deepEqual(tenWins(4), [68]);
assert.ok([66, 67].every((x) => tenWins(3).includes(x)) && tenWins(2).includes(65));
const bySeed = (seed) => H.seasons.filter((s) => s.standings.find((r) => r.team === s.champion).seed === seed).map((s) => `${s.season}${s.champion}`);
assert.deepEqual(bySeed(4), ['77NU', '88DLSU']);
// unbeaten: UE (S70) lost the Finals, Ateneo (S82) won it
assert.deepEqual(H.seasons.flatMap((s) => s.standings.filter((r) => r.l === 0).map((r) => `${s.season}${r.team}${s.champion === r.team}`)), ['70UEfalse', '82ADMUtrue']);
// won Game 1, lost Games 2 and 3: UP in Seasons 85 and 86 among them
const reversals = H.seasons.filter((s) => s.finals.games[0].winner !== s.finals.played_winner).map((s) => `${s.season}${s.finals.games[0].winner}`);
assert.ok(reversals.includes('85UP') && reversals.includes('86UP'));
// Season 87 is the only season where every team won at least four games
assert.deepEqual(H.seasons.filter((s) => Math.min(...s.standings.map((r) => r.w)) >= 4).map((s) => s.season), [87]);
// twice-to-beat counts: holders lose it only by losing two straight games
for (const t of facts.teams) assert.ok(t.ttbLost <= t.ttb && t.facedWon <= t.faced, t.team);
assert.equal(facts.teams.reduce((n, t) => n + t.ttbLost, 0), facts.teams.reduce((n, t) => n + t.facedWon, 0));
assert.equal(team('DLSU').seasons, H.seasons.length - 1, 'La Salle missed Season 69');

// game streaks: recount the longest winning run from the raw games
const games = JSON.parse(run('JSON.stringify(historyGameRuns(teamHistory))'));
let best = 0;
for (const code of Object.keys(H.teams)) {
  let runLength = 0, previous = null;
  for (const season of Object.keys(H.streak_games).map(Number).sort((a, b) => a - b)) {
    if (previous && H.seasons.some((s) => s.season > previous && s.season < season)) runLength = 0; // a season with undated games in between
    previous = season;
    for (const [a, b, winner] of H.streak_games[season]) {
      if (a !== code && b !== code) continue;
      runLength = winner === code ? runLength + 1 : 0;
      best = Math.max(best, runLength);
    }
  }
}
assert.equal(games.won[0].count, best);

const html = run('pageHistory()');
for (const heading of ['All-time records', 'Champions by seed', 'Every Finals', 'Twice-to-beat teams that lost both games',
  'Unbeaten in the eliminations', '.500 or better, no Final Four', 'Losing record, in the Final Four', 'Every team won at least',
  'Winless seasons', 'Titles in a row', 'Longest losing streaks']) {
  assert.ok(html.includes(heading), `section: ${heading}`);
}
assert.ok(html.includes('history-mark'), 'Season 69 asterisk');
// .500 seasons are neither winning nor losing records; the ".500 or better/worse" cards count them.
const seasonRun = (test) => run(`historySeasonRuns(historyFacts(teamHistory).seasons, ${test})[0]`);
const best500 = seasonRun('(s, r) => r.w >= r.l'), worst500 = seasonRun('(s, r) => r.w <= r.l');
assert.deepEqual([best500.team, best500.count, best500.from.season, best500.to.season], ['ADMU', 24, 62, 86]);
assert.deepEqual([worst500.team, worst500.count, worst500.from.season, worst500.to.season], ['UP', 20, 61, 80]);
assert.equal(seasonRun('(s, r) => r.w > r.l').count, 14, 'a .500 season ends a winning-record run');
for (const heading of ['.500 or better in a row', '.500 or worse in a row']) assert.ok(html.includes(heading), heading);
// La Salle's Season 69 suspension is skipped, not a break: its Final Four and .500-or-better runs go S57–S71 (14 seasons).
const dlsu = (test) => run(`historySeasonRuns(historyFacts(teamHistory).seasons, ${test}).filter((r) => r.team === 'DLSU')[0]`);
for (const test of ['(s, r) => r.playoffs', '(s, r) => r.w >= r.l']) {
  const r = dlsu(test);
  assert.equal(`${r.count} ${r.from.season}-${r.to.season} skips ${r.skipped.map((x) => x.season)}`, "14 57-71 skips 69", test);
}
assert.ok(html.includes('not S69, suspended'), 'the skipped suspension is named');
run('historyWinsThreshold = 12;');
assert.ok(run('pageHistory()').includes('Teams with 12+ wins'));

// Win loops: every link is a real win that season, the loop visits every team once, and the loop count and the
// no-loop seasons match a brute-force search over the season's games.
let loops = 0;
for (const s of H.seasons) {
  const data = load(`s${s.season}`);
  const teams = data.stages.season.standings.map((r) => r.team);
  const beat = new Map(teams.map((t) => [t, new Set()]));
  for (const g of data.games) {
    if (!['season', 'r1', 'r2', 'playoffs'].includes(g.stage) || g.score_a == null || g.score_a === g.score_b) continue;
    const [w, l] = g.score_a > g.score_b ? [g.team_a, g.team_b] : [g.team_b, g.team_a];
    if (beat.has(w) && beat.has(l)) beat.get(w).add(l);
  }
  let count = 0;
  const walk = (path) => {
    if (path.length === teams.length) { if (beat.get(path.at(-1)).has(path[0])) count++; return; }
    for (const next of beat.get(path.at(-1))) if (!path.includes(next)) walk([...path, next]);
  };
  walk([teams[0]]);
  const w = s.win_loop;
  if (w.loop) {
    assert.equal(w.loop.length, teams.length);
    assert.deepEqual([...new Set(w.loop.map((l) => l.winner))].sort(), [...teams].sort());
    w.loop.forEach((l, i) => {
      assert.ok(beat.get(l.winner).has(l.loser), `S${s.season}: ${l.winner} beat ${l.loser}`);
      assert.equal(l.loser, w.loop[(i + 1) % w.loop.length].winner);
    });
    assert.equal(w.count, count, `S${s.season} loop count`);
    loops++;
  } else {
    assert.equal(count, 0, `S${s.season}: a loop exists`);
    assert.ok(w.reasons.length >= 1);
  }
}
const loopOf = (n) => H.seasons.find((s) => s.season === n).win_loop;
assert.match(loopOf(88).reasons[0], /^UE did not beat anyone \(0–14/);
assert.match(loopOf(82).reasons[0], /^No one beat ADMU/);
assert.match(loopOf(77).reasons[0], /UP and ADU beat only each other/);
assert.match(loopOf(57).reasons[0], /^Only 16 of the 42 elimination games are on file/);
assert.equal(loopOf(89).loop[0].winner, 'UP', 'the loop starts with the champion');
assert.ok(html.includes('Win loops') && html.includes('who beat'));

console.log(`Verified the team history: ${H.seasons.length} seasons, titles, seeds, unbeaten and winless teams, Finals reversals, twice-to-beat counts and a ${best}-game winning streak.`);
