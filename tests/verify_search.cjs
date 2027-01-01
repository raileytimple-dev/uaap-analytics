// Checks that RAInalytics search understands typical questions and answers them from the real index.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { root, appSource } = require('./site-path.cjs');

const context = vm.createContext({
  document: { addEventListener() {}, getElementById: () => ({ innerHTML: '', addEventListener() {} }), querySelectorAll: () => [] },
  location: { hash: '#/ask?season=89&stage=season' }, URLSearchParams, Intl,
});
const source = appSource();
vm.runInContext(source.slice(0, source.indexOf('window.addEventListener("hashchange"')), context);
const run = (code) => vm.runInContext(code, context);
context.raw = JSON.parse(fs.readFileSync(path.join(root, 'site/data/search-index.json'), 'utf8'));
context.list = JSON.parse(fs.readFileSync(path.join(root, 'site/data/seasons.json'), 'utf8'));
context.games = JSON.parse(fs.readFileSync(path.join(root, 'site/data/search-games.json'), 'utf8'));
run('SEASONS = list; current = parseHash(); SEARCH = prepareSearchIndex(raw); GAMES = prepareGameIndex(games, SEARCH);');

const parse = (question) => { context.question = question; return JSON.parse(run('JSON.stringify((() => { const q = parseQuestion(question); return { intent: q.intent, stat: q.stat, teams: q.teams, people: q.people.map((p) => p.name), league: q.scope.league, division: q.scope.division, seasons: q.scope.seasons.map((s) => s.key), explicit: q.scope.explicit, perGame: q.perGame, allTime: q.allTime, split: q.split, mode: q.mode, stage: q.stage }; })())')); };
const answer = (question) => { context.question = question; return run('answerQuestion(question)'); };
const text = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').replace(/ ([.,;:])/g, '$1');

// leaders, with league, season and stat synonyms
let q = parse('Who led UAAP Season 89 in scoring?');
assert.deepEqual([q.intent, q.stat, q.league, q.seasons[0]], ['leaders', 'pts', 'UAAP', '89']);
assert.match(text(answer('Who led UAAP Season 89 in scoring?')), /Kristopher Lagat led UAAP Season 89 in scoring, averaging 20\.7 PPG\./);
q = parse('most boards ncaa 101');
assert.deepEqual([q.intent, q.stat, q.league, q.seasons[0]], ['leaders', 'reb', 'NCAA', 'ncaa101m']);
q = parse('top 3p% s88');
assert.deepEqual([q.stat, q.seasons[0]], ['fg3_pct', '88']);
q = parse('mvp race season 87');
assert.deepEqual([q.intent, q.stat], ['leaders', 'rating']);
q = parse('fewest turnovers uaap 89');
assert.equal(q.stat, 'tov');
assert.match(text(answer('Best 3P% in a season all time')), /best single-season three-point percentage mark in UAAP since Season \d+: [\d.]+% in Season \d+/);
q = parse('UAAP juniors season 88 assists');
assert.deepEqual([q.division, q.seasons[0]], ["Juniors'", 'uaap88j']);
q = parse('total points ust 2025');
assert.deepEqual([q.perGame, q.teams, q.seasons[0]], [false, ['UST'], '88']);

// players: full names, surnames, typos and accents, career linking
q = parse('Kristopher Lagat stats');
assert.deepEqual([q.intent, q.people[0]], ['player', 'Kristopher Lagat']);
assert.match(text(answer('lagat')), /Kristopher Lagat averaged 20\.7 points/);
assert.ok(answer('Kristopher Lagat stats').includes('row-total'), 'two seasons get a career row');
assert.equal(parse('quiambo').people[0], 'Kevin Quiambao', 'one-letter typo');
assert.equal(parse('simon penafiel').people[0], 'Simon Penafiel', 'accents are optional');
assert.equal(parse('Penny Estacio').people[0], 'Anfernee Estacio', 'older spellings find the same player');
assert.match(text(answer('llemit points season 89')), /Mark Allen Llemit averaged 16\.1 PPG .* in UAAP Season 89, \d+(st|nd|rd|th) in the league/);

// comparisons and head-to-head
q = parse('Lagat vs Llemit');
assert.deepEqual([q.intent, q.people], ['compare', ['Kristopher Lagat', 'Mark Allen Llemit']]);
assert.match(answer('Lagat vs Llemit'), /class="compare"/);
q = parse('UP vs La Salle');
assert.deepEqual([q.intent, q.teams], ['h2h', ['UP', 'DLSU']]);
assert.match(text(answer('UP vs La Salle season 89')), /(went|even at) \d+–\d+/);
q = parse('san beda vs letran');
assert.deepEqual([q.intent, q.league], ['h2h', 'NCAA']);

// teams, standings, champions
assert.match(text(answer('Ateneo season 85')), /Ateneo Blue Eagles went \d+–\d+ in UAAP Season 85/);
assert.match(text(answer('who won season 82')), /Ateneo Blue Eagles won UAAP Season 82/);
assert.match(text(answer('UP titles')), /UP Fighting Maroons won \d+ UAAP titles/);
assert.equal(parse('uaap 89 standings').intent, 'standings');
assert.match(text(answer('ncaa 102 standings')), /finished first in NCAA Men's Season 102/);

// graceful misses
assert.match(text(answer('asdfghjkl')), /couldn't answer that one yet/);
assert.match(text(answer('most points season 70')), /no player box scores/);

// typeahead
context.value = 'quiam';
assert.ok(run('typeaheadItems(value)').some((item) => item.label === 'Kevin Quiambao'));


// Game-level questions, checked against values computed straight from search-games.json.
const G = context.games;
// game-level answers start at the first UAAP season with any box scores (Season 81 has its Final Four)
const firstRows = Math.min(...context.raw.seasons.filter((s) => s.league === 'UAAP' && s.division === "Men's" && s.has_players).map((s) => s.number));
const firstGames = Math.min(...context.raw.seasons.filter((s) => s.league === 'UAAP' && s.division === "Men's" && s.has_games).map((s) => s.number));
const field = (section, name) => G[section].fields.indexOf(name);
const ap = G.appearances.rows, A = (n) => field('appearances', n);
const uaapSeniors = new Set(context.raw.seasons.filter((s) => s.league === 'UAAP' && s.division === "Men's").map((s) => s.key));
const roundOf = new Map(context.raw.games.rows.map((g) => [`${g[0]}|${g[1]}`, g[context.raw.games.fields.indexOf('round')]]));
const finalsAssists = Math.max(...ap.filter((r) => uaapSeniors.has(r[A('season')]) && roundOf.get(`${r[A('season')]}|${r[A('game_id')]}`) === 'Finals').map((r) => r[A('ast')]));
q = parse('most assists recorded in a game during finals');
assert.deepEqual([q.intent, q.stat], ['gameHighs', 'ast']);
assert.match(text(answer('most assists recorded in a game during finals')), new RegExp(`in a Finals game in UAAP since Season ${firstGames}: ${finalsAssists} assists`));
const careerPoints = new Map();
for (const r of ap) if (uaapSeniors.has(r[A('season')])) { const person = G.ids.rows[r[A('pid')]][0]; careerPoints.set(person, (careerPoints.get(person) || 0) + r[A('pts')]); }
const mostPoints = Math.max(...careerPoints.values());
assert.equal(parse('who has the most points scored in history').intent, 'careerTotals');
assert.match(text(answer('who has the most points scored in history')), new RegExp(`most career points in UAAP since Season ${firstGames}: ${mostPoints.toLocaleString('en-US')} in`));
assert.match(text(answer('most points in a game')), new RegExp(`: ${Math.max(...ap.filter((r) => uaapSeniors.has(r[A('season')])).map((r) => r[A('pts')]))} points vs`));
const tg = G.team_games.rows, T = (n) => field('team_games', n);
const teamHigh = Math.max(...tg.filter((r) => uaapSeniors.has(r[T('season')])).map((r) => r[T('pts')]));
assert.equal(parse('highest scoring team in a game').intent, 'teamStats');
assert.match(text(answer('highest scoring team in a game')), new RegExp(`most points in a game in UAAP since Season ${firstGames}: ${teamHigh} points`));
assert.match(text(answer('biggest win in history')), new RegExp(`had the biggest win in a game in UAAP since Season ${firstGames}: \\d+–\\d+ vs`));
assert.deepEqual(parse('50 40 90').split, [50, 40, 90]);
assert.equal(parse('uaap 50-40-90').explicit, false, 'a split is not a season number');

// Stat lines: every single game (regular season and playoffs) that meets the minimums, counted from the raw index.
const lineGames = (test, keys = uaapSeniors) => ap.filter((r) => keys.has(r[A('season')]) && test((k) => r[A(k)] ?? 0));
const twenty = lineGames((v) => v('pts') >= 20 && v('reb') >= 20);
for (const question of ['20 points 20 rebounds in a game', '20-20 games', '20/20 game', 'who had 20 and 20', '20pts 20rebs',
  '20 point 20 rebound games', 'triple double', 'most double-doubles', '30 point games', '5 threes in a game']) {
  assert.equal(parse(question).intent, 'statLine', question);
}
assert.match(text(answer('20 points 20 rebounds in a game')), new RegExp(`have had a game with 20\\+ points and 20\\+ rebounds in UAAP since Season ${firstGames}, in ${twenty.length} games`));
const tens = (v) => ['pts', 'reb', 'ast', 'stl', 'blk'].filter((k) => v(k) >= 10).length;
assert.match(text(answer('double double')), new RegExp(`in ${lineGames((v) => tens(v) >= 2).length} games`));
assert.match(text(answer('30 point games')), new RegExp(`in ${lineGames((v) => v('pts') >= 30).length} games`));
const s89 = context.raw.seasons.find((s) => s.league === 'UAAP' && s.division === "Men's" && s.number === 89).key;
assert.deepEqual(parse('season 89 20-20').seasons, [s89], 'the season next to a 20-20 is a season');
assert.ok(!parse('Season 79 20-20').split, 'Season 79 20-20 is not a 79/20/20 split');
// Season 79 is complete: its games count for leaders, rounds and streaks. Season 77 still has box scores for some games only.
assert.match(text(answer('Season 79 20-20')), new RegExp(`${twenty.filter((r) => r[A('season')] === '79').length} games?`));
assert.doesNotMatch(text(answer('Season 79 20-20')), /of 56 elimination games/);
assert.match(text(answer('Season 75 20-20')), /has no box scores on file/);
assert.match(text(answer('who led season 79 in scoring')), /Ben Mbala.*20\.6/);
assert.match(text(answer('who led season 77 in scoring')), /only \d+ of 56 regular-season games, so it has no leaders/);
assert.match(text(answer('most points in a game season 79')), /Alejandro.*31.*Oct 05, 2016.*1st Round/);
assert.match(text(answer('most points in a game season 79 2nd round')), /Ben Mbala.*29.*2nd Round/);
{
  const s79runs = vm.runInContext(`streakRuns(GAMES.appearances.filter((r) => r.season === '79'), { conds: [{ key: 'min', min: 0 }] }, null)`, context);
  assert.equal(Math.max(...s79runs.map((run) => run.len)), 18, 'Season 79 games are consecutive (Ateneo played 18)');
}
assert.deepEqual(parse('20-20 games this season').seasons, [parse('who led in scoring').seasons[0]]);
for (const question of ['3 point percentage season 89', 'top 10 scorers', 'most points in a game']) assert.notEqual(parse(question).intent, 'statLine', question);
// "NxK": N+ in at least K of points, rebounds, assists, steals and blocks ("4x4", "5x5"; a 10x3 is a triple-double).
const atLeast = (v, n) => ['pts', 'reb', 'ast', 'stl', 'blk'].filter((k) => v(k) >= n).length;
for (const [n, k] of [[4, 4], [3, 4], [3, 5], [5, 4], [2, 5]]) {
  const games = lineGames((v) => atLeast(v, n) >= k).length;
  assert.ok(games > 0, `${n}x${k} games exist`);
  assert.match(text(answer(`players who recorded a ${n}x${k}`)), new RegExp(`a ${n}x${k} \\(${n}\\+ in ${k === 5 ? 'all five of' : `${k} of`} points.* in ${games} games?`));
}
assert.equal(text(answer('10x3')), text(answer('triple double')), 'a 10x3 is a triple-double');
for (const question of ['4x5', '5x5']) {
  const [n, k] = question.split('x').map(Number);
  assert.equal(lineGames((v) => atLeast(v, n) >= k).length, 0, `nobody has a ${question}`);
  assert.match(text(answer(question)), new RegExp(`No player has had a ${question} .* Closest: .*${n}\\+ in ${k - 1}.*Closest games`));
}
assert.match(text(answer('4 x 4 games')), /a 4x4 \(4\+ in 4 of/);
assert.equal(parse('most consecutive 3x4').intent, 'streak');

// Season averages: every qualified regular-season row meeting the line ("15 5 5", "20 and 10", "4 stocks"), counted
// from the raw index; UAAP men's seasons with complete box scores by default, one season when named.
{
  const PF = (name) => context.raw.players.fields.indexOf(name);
  const uaapMen = new Set(context.raw.seasons.filter((s) => s.league === 'UAAP' && s.division === "Men's").map((s) => s.key));
  const seasonsRows = context.raw.players.rows.filter((r) => uaapMen.has(r[PF('season')]) && r[PF('qualified')] && r[PF('stage')] !== 'playoffs');
  const count = (line, season = null) => seasonsRows.filter((r) => (!season || r[PF('season')] === season)
    && Object.entries(line).every(([k, n]) => (k === 'stocks' ? r[PF('stl')] + r[PF('blk')] : r[PF(k)]) >= n)).length;
  const lines = (question) => { context.question = question; return JSON.parse(run('JSON.stringify(parseQuestion(question).avgLines)')); };
  const cases = [
    ['players who average 15 ppg + 5 rpg + 5 apg in a season', [{ pts: 15, reb: 5, ast: 5 }]],
    ['players who average 20 and 10', [{ pts: 20, reb: 10 }]],
    ['players who average 20 5 and 5', [{ pts: 20, reb: 5, ast: 5 }]],
    ['players who average atleast 4 stocks (steals + blocks)', [{ stocks: 4 }]],
    ['players who average 15 + 5 + 5 + 2 + 2', [{ pts: 15, reb: 5, ast: 5, stl: 2, blk: 2 }]],
    ['plyaer who averages 2 blocks and 2 steals', [{ blk: 2, stl: 2 }]],
    ['players who average 10 + 3 + 3, 15 + 5 + 5', [{ pts: 10, reb: 3, ast: 3 }, { pts: 15, reb: 5, ast: 5 }]],
    ['players who average 15 ppg, 5 rpg, 5 apg', [{ pts: 15, reb: 5, ast: 5 }]],
    ['players who averaged 20/10/10', [{ pts: 20, reb: 10, ast: 10 }]],
  ];
  for (const [question, expected] of cases) {
    assert.equal(parse(question).intent, 'seasonLine', question);
    assert.deepEqual(lines(question), expected, question);
  }
  for (const question of ['20-20', '20 points 20 rebounds in a game', '50 40 90', 'most points per game season 89', 'ppg leaders']) {
    assert.notEqual(parse(question).intent, 'seasonLine', question);
  }
  const n = count({ pts: 15, reb: 5, ast: 5 });
  assert.match(text(answer('players who average 15 5 5')), new RegExp(`^\\s*${n} player-seasons averaged 15\\+ points, 5\\+ rebounds and 5\\+ assists in UAAP Seasons`));
  assert.match(text(answer('players who average 2 steals')), new RegExp(`^\\s*${count({ stl: 2 })} player-seasons averaged 2\\+ steals`));
  const s86 = count({ pts: 15, reb: 5, ast: 5 }, '86');
  assert.match(text(answer('players who average 15 5 5 s86')), new RegExp(`${s86} player-seasons? averaged .* in UAAP Season 86`));
  const multi = text(answer('players who average 10 + 3 + 3, 15 + 5 + 5'));
  assert.ok(multi.includes(`${count({ pts: 10, reb: 3, ast: 3 })} player-seasons averaged 10+ points`) && multi.includes(`${n} player-seasons averaged 15+`), multi.slice(0, 200));
  assert.match(text(answer('players who average 15 + 5 + 5 + 2 + 2')), count({ pts: 15, reb: 5, ast: 5, stl: 2, blk: 2 }) ? /player-season/ : /No qualified player has averaged .* Closest/);
  // Season 81 is complete, so it is counted (Gomez de Liano, S81); only the partial Seasons 76, 77 and 78 are left out.
  assert.match(text(answer('players who average 15 5 5')), /Seasons 79–82 and 84–89.*Gomez de Liano UP S81/s);
  assert.match(text(answer('players who average 15 5 5')), /Seasons 78, 77, 76 left out \(box scores incomplete\) · seasons before 76 have no box scores/);
}

// A shared surname follows the season named: Alvin Pasaol (UE, Seasons 80-81), Janrey Pasaol (FEU, Season 89).
assert.match(text(answer('pasaol season 81')), /^\s*Alvin Pasaol averaged .* in UAAP Season 81/);
assert.match(text(answer('pasaol 2018')), /^\s*Alvin Pasaol/);
assert.match(text(answer('pasaol season 89')), /^\s*Janrey Pasaol/);

// Games played: box-score appearances per linked player, regular season and playoffs, no DNPs.
for (const question of ['most games played', 'most games played in history by a player', 'most career games', 'who has the most appearances',
  'alarcon games played', 'how many games did alarcon play', 'most Finals games played']) {
  assert.equal(parse(question).intent, 'gamesPlayed', question);
}
for (const question of ['how many games did UP win', 'most games with 20 points', 'most points in history']) assert.notEqual(parse(question).intent, 'gamesPlayed', question);
const gpBy = new Map();
for (const r of ap) if (uaapSeniors.has(r[A('season')])) { const p = G.ids.rows[r[A('pid')]][0]; gpBy.set(p, (gpBy.get(p) || 0) + 1); }
const mostGames = Math.max(...gpBy.values());
assert.match(text(answer('most games played')), new RegExp(`has played the most games in UAAP since Season ${firstGames}: ${mostGames} \\(`));
assert.match(text(answer('alarcon games played')), /Harold Alarcon has played 90 games: \d+ regular season and \d+ playoffs/);
const s81data = JSON.parse(fs.readFileSync(path.join(root, 'site/data/s81.json'), 'utf8'));
const dnps = Object.entries(s81data.box_scores).flatMap(([gid, sides]) => Object.entries(sides)
  .flatMap(([team, rows]) => rows.filter((r) => r.dnp).map((r) => `${gid}|${team}|${r.player}`)));
const s81played = new Set(ap.filter((r) => r[A('season')] === '81').map((r) => `${r[A('game_id')]}|${G.ids.rows[r[A('pid')]][2]}`));
assert.ok(dnps.length && dnps.every((d) => !s81played.has(d)), 'a DNP is not a game played');
assert.match(text(answer('most games played season 77')), /\d+ of 56 elimination games/);
assert.match(text(answer('most games played season 75')), /has no box scores on file/);

// Career minutes (summed from every appearance, shown as whole minutes) and one player's career total with its rank.
for (const question of ['most total minutes player by a player during their uaap tenure in history', 'most career minutes',
  'most minutes in history', 'most total minutes played', 'alarcon total minutes', 'cabanero career points']) {
  assert.equal(parse(question).intent, 'careerTotals', question);
}
assert.equal(parse('most total points season 89').intent, 'leaders', 'a season total stays a season leader board');
assert.equal(parse('most minutes per game').intent, 'leaders');

// Streaks: consecutive games played that meet a line, counted here from the raw index (chronological per linked player).
for (const question of ['most consecutive games with at least 10 pts, 15 pts, 20 pts, 25 pts', 'most consecutive games with no turnovers while playing 10+ min',
  'most consecutive games with at least a 1pt, 1reb, 1ast', 'most consecutive games with atleast 5,10,15, 20 rebs', 'most games with atleast 1 turnover consecutive',
  'most games with atleast an fgm, 3pt made and free throw made consecutive', 'most consecutive double doubles', 'most consecutive games played',
  'most consecutive games scoring in double figures', 'lagat consecutive games with 10 points']) {
  assert.equal(parse(question).intent, 'streak', question);
}
assert.ok(!parse('most consecutive games with atleast 5,10,15, 20 rebs').split, 'streak thresholds are not a shooting split');
assert.equal(parse('most field goals made during entire history').intent, 'careerTotals');
assert.equal(parse('most field goals made during entire history').stat, 'fgm');
assert.equal(parse('most free throws made in history').stat, 'ftm');
const gameDate = new Map(context.raw.games.rows.map((r) => [`${r[0]}|${r[1]}`, Date.parse(r[context.raw.games.fields.indexOf('date')]) || 0]));
const seasonNo = new Map(context.raw.seasons.map((s) => [s.key, s.number]));
// Every team's final scores in date order; a streak ends when a game without a box score falls between two appearances.
const GF = (n) => context.raw.games.fields.indexOf(n);
const boxed = new Set(ap.map((r) => `${r[A('season')]}|${r[A('game_id')]}`));
const schedule = new Map();
for (const r of context.raw.games.rows) if (uaapSeniors.has(r[0]) && r[GF('stage')] !== 'extra') for (const team of [r[GF('team_a')], r[GF('team_b')]]) {
  const key = `${r[0]}|${team}`;
  if (!schedule.has(key)) schedule.set(key, []);
  schedule.get(key).push({ id: r[1], when: gameDate.get(`${r[0]}|${r[1]}`), boxed: boxed.has(`${r[0]}|${r[1]}`) });
}
for (const list of schedule.values()) list.sort((a, b) => a.when - b.when || a.id - b.id);
const unboxedBetween = (a, b) => {  // a, b: [season, team, game id]
  const first = schedule.get(`${a[0]}|${a[1]}`), second = schedule.get(`${b[0]}|${b[1]}`);
  const i = first.findIndex((g) => g.id === a[2]), j = second.findIndex((g) => g.id === b[2]);
  const gap = first === second ? first.slice(i + 1, j) : [...first.slice(i + 1), ...second.slice(0, j)];
  return gap.some((g) => !g.boxed);
};
const longestRun = (test) => {
  const by = new Map();
  for (const r of ap) if (uaapSeniors.has(r[A('season')])) { const p = G.ids.rows[r[A('pid')]][0]; if (!by.has(p)) by.set(p, []); by.get(p).push(r); }
  let best = 0;
  for (const rs of by.values()) {
    rs.sort((a, b) => seasonNo.get(a[A('season')]) - seasonNo.get(b[A('season')]) || gameDate.get(`${a[A('season')]}|${a[A('game_id')]}`) - gameDate.get(`${b[A('season')]}|${b[A('game_id')]}`) || a[A('game_id')] - b[A('game_id')]);
    let run = 0, last = null;
    for (const r of rs) {
      const now = [r[A('season')], G.ids.rows[r[A('pid')]][2].split('|')[0], r[A('game_id')]];
      if (last && unboxedBetween(last, now)) run = 0;
      last = now;
      run = test((k) => r[A(k)] ?? 0) ? run + 1 : 0;
      best = Math.max(best, run);
    }
  }
  return best;
};
assert.match(text(answer('most consecutive games scoring in double figures')), new RegExp(`: ${longestRun((v) => v('pts') >= 10)} straight games`));
assert.match(text(answer('most games with atleast 1 turnover consecutive')), new RegExp(`: ${longestRun((v) => v('tov') >= 1)} straight games`));
assert.match(text(answer('most consecutive games with no turnovers while playing 10+ min')), new RegExp(`no turnovers and 10\\+ minutes .*: ${longestRun((v) => v('tov') === 0 && v('min') >= 10)} straight games`));
const multi = text(answer('most consecutive games with atleast 5,10,15, 20 rebs'));
for (const n of [5, 10, 15, 20]) assert.match(multi, new RegExp(`${n}\\+ rebounds, [^;]+ ${longestRun((v) => v('reb') >= n)}[;.]`), `${n}+ rebounds`);

// Stacked bars: career totals, games played and stat-line counts split by stage; the parts add up to each bar's total.
const unescape = (v) => v.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const barTips = (html) => [...html.matchAll(/data-tip="([^"]*)"/g)].map((m) => JSON.parse(unescape(m[1])));
for (const question of ['most career fouls', 'most games played', 'most points in history', 'double double']) {
  const html = answer(question);
  assert.ok(html.includes('bar-list is-stacked'), `${question}: stacked bars`);
  const tips = barTips(html);
  assert.ok(tips.length >= 3, question);
  for (const tip of tips) {
    const total = Number(tip.total.split(' ')[0].replace(/,/g, ''));
    assert.equal(tip.parts.reduce((sum, [, , v]) => sum + Number(v.replace(/,/g, '')), 0), total, `${question}: ${tip.name} parts add up`);
  }
}
for (const question of ['most fouls in the Finals', 'career assist turnover ratio', 'most fouls commited']) {
  assert.ok(!answer(question).includes('is-stacked'), `${question}: one stage or a rate, plain bars`);
}

// Assist-to-turnover ratio: season totals (qualified, 30+ assists) and careers (100+ assists), from the raw index.
for (const question of ['best assists to turnover ratio', 'assist to turnover ratio season 88', 'best ast/to', 'a/to leaders']) {
  assert.deepEqual([parse(question).intent, parse(question).stat], ['leaders', 'ast_to'], question);
}
const PF = (n) => context.raw.players.fields.indexOf(n);
const ratioRows = context.raw.players.rows.filter((r) => r[PF('season')] === s89 && r[PF('stage')] === 'season' && r[PF('qualified')]
  && r[PF('ast_total')] >= 30 && r[PF('tov_total')] > 0);
const ratioBest = ratioRows.reduce((m, r) => (r[PF('ast_total')] / r[PF('tov_total')] > m[PF('ast_total')] / m[PF('tov_total')] ? r : m));
assert.match(text(answer('best assists to turnover ratio season 89')), new RegExp(`${ratioBest[PF('name')]} led UAAP Season 89 in assist-to-turnover ratio, with ${(ratioBest[PF('ast_total')] / ratioBest[PF('tov_total')]).toFixed(2)} AST/TO`));
const careerAT = new Map();
for (const r of ap) if (uaapSeniors.has(r[A('season')])) {
  const p = G.ids.rows[r[A('pid')]][0], c = careerAT.get(p) || [0, 0];
  c[0] += r[A('ast')]; c[1] += r[A('tov')]; careerAT.set(p, c);
}
const bestCareerAT = Math.max(...[...careerAT.values()].filter(([a, t]) => a >= 100 && t > 0).map(([a, t]) => a / t));
assert.match(text(answer('career assist turnover ratio')), new RegExp(`best career assist-to-turnover ratio in UAAP since Season ${firstGames}: ${bestCareerAT.toFixed(2)} \\(`));
assert.match(text(answer('best assist to turnover ratio in a game')), /season or career stat/);

// Fouls: season leaders, single-game highs and career totals, from the raw index.
q = parse('most fouls commited');
assert.deepEqual([q.intent, q.stat, q.people.length], ['leaders', 'pf', 0], 'misspelled "commited" is not a player name');
assert.deepEqual([parse('most fouls in a game').intent, parse('most fouls in a game').stat], ['gameHighs', 'pf']);
const pfBy = new Map();
for (const r of ap) if (uaapSeniors.has(r[A('season')])) { const p = G.ids.rows[r[A('pid')]][0]; pfBy.set(p, (pfBy.get(p) || 0) + (r[A('pf')] || 0)); }
assert.match(text(answer('most career fouls')), new RegExp(`most career fouls in UAAP since Season ${firstGames}: ${Math.max(...pfBy.values())} in`));
assert.match(text(answer('most fouls in a game')), new RegExp(`: ${Math.max(...ap.filter((r) => uaapSeniors.has(r[A('season')])).map((r) => r[A('pf')] || 0))} fouls vs`));
const minBy = new Map();
for (const r of ap) if (uaapSeniors.has(r[A('season')])) { const p = G.ids.rows[r[A('pid')]][0]; minBy.set(p, (minBy.get(p) || 0) + (r[A('min')] || 0)); }
const minutes = [...minBy.values()].sort((a, b) => b - a);
assert.match(text(answer('most career minutes')), new RegExp(`most career minutes in UAAP since Season ${firstGames}: ${Math.round(minutes[0]).toLocaleString('en-US')} in \\d+ games`));
const alarconPerson = G.ids.rows.find((r) => r[3] === 'Harold Alarcon')[0];
const alarconRank = minutes.filter((m) => m > minBy.get(alarconPerson)).length + 1;
assert.match(text(answer('alarcon total minutes')), new RegExp(`Harold Alarcon has ${Math.round(minBy.get(alarconPerson)).toLocaleString('en-US')} career minutes in 90 games .*: ${alarconRank === 1 ? 'the' : '\\d+(st|nd|rd|th)'} most`));
assert.match(text(answer('50 40 90')), new RegExp(`(shot 50/40/90 or better|No player shot 50/40/90) for a season in UAAP since Season ${firstRows}`));
assert.match(text(answer('best shooting split')), new RegExp(`has the best shooting split for a season in UAAP since Season ${firstRows}: [\\d.]+ / [\\d.]+ / [\\d.]+`));
assert.equal(parse('50 40 90 career').mode, 'career');
assert.match(text(answer('kevin quiambao career high')), /Kevin Quiambao's career high in points is \d+ points, vs/);
assert.equal(parse('most points in the finals').stage, 'finals');
assert.equal(parse('most points in the final four').stage, 'playoffs');
assert.equal(parse('most points in a finals game').intent, 'gameHighs', 'a stage word between "a" and "game"');
assert.match(text(answer('thirdy ravena career high')), /career high in points is 38 points, vs UP Fighting Maroons on Dec 05, 2018 \(S81, Finals\)/);
assert.match(text(answer('most points per game in the finals season 88')), /averaged the most points in the Finals of UAAP Season 88: [\d.]+ PPG in \d games/);
assert.match(text(answer('most threes in a game ncaa')), /in a game in NCAA Men's since Season 100:/);

// Search leaders must match the site's own leader-board #1 in every season and category.
const leaderKeys = { pts: 'pts', reb: 'reb', ast: 'ast', stl: 'stl', blk: 'blk', pf: 'pf', fgm: 'fgm', fga: 'fga', fg3m: 'fg3m', fg3a: 'fg3a', ftm: 'ftm', fta: 'fta', fg_pct: 'fg_pct', fg3_pct: 'fg3_pct', ft_pct: 'ft_pct', rating: 'sp' };
let compared = 0;
for (const season of context.raw.seasons.filter((s) => s.has_players && s.stats_complete !== false)) { // partial seasons have no leader boards
  const data = JSON.parse(fs.readFileSync(path.join(root, 'site/data', context.list.find((x) => x.season === season.key).file), 'utf8'));
  for (const [key, siteKey] of Object.entries(leaderKeys)) {
    const firsts = data.stages.season.players.filter((p) => ((data.meta.limited && p.available_ranks) ? p.available_ranks : p.ranks)?.[siteKey] === 1).map((p) => p.id);
    if (!firsts.length) continue;
    context.seasonKey = season.key; context.statKey = key;
    const top = JSON.parse(run(`JSON.stringify((() => { const rows = seasonRows(seasonKey).filter((r) => qualifiedFor(r, statKey) && r[statKey] != null);
      const best = Math.max(...rows.map((r) => r[statKey])); return rows.filter((r) => r[statKey] === best).map((r) => r.id); })())`));
    assert.ok(firsts.some((id) => top.includes(id)), `${season.key} ${key}: site #1 ${firsts} vs search ${top}`);
    compared++;
  }
}

// accumulated SP (added up, not per game) and career span, recounted from the raw index
{
  const raw = context.raw; const f = raw.players.fields; const ix = (n) => f.indexOf(n);
  const complete = new Set(raw.seasons.filter((s) => s.league === 'UAAP' && s.division === "Men's" && s.has_players && s.stats_complete !== false).map((s) => s.key));
  const total = new Map();
  for (const row of raw.players.rows) {
    if (!complete.has(row[ix('season')])) continue;
    const unsplit = row[ix('sp_r1')] == null && row[ix('sp_r2')] == null ? row[ix('sp_reg')] || 0 : 0;
    total.set(row[ix('person')], (total.get(row[ix('person')]) || 0) + (row[ix('sp_r1')] || 0) + (row[ix('sp_r2')] || 0) + (row[ix('sp_po')] || 0) + unsplit);
  }
  const top = Math.round(Math.max(...total.values())).toLocaleString('en-US');
  assert.equal(parse('most sp accumulated').intent, 'spTotals');
  assert.equal(parse('mvp race season 87').intent, 'leaders');
  const html = answer('most sp accumulated');
  assert.match(text(html), new RegExp(`has the most career SP accumulated .*: ${top} \\(`));
  assert.match(html, /bar-seg is-r1/); assert.match(html, /bar-seg is-r2/); // the round colors
  assert.match(text(answer('most sp accumulated 1st round')), /most 1st round SP accumulated/);
  assert.match(text(answer('Quiambao accumulated sp')), /Kevin Quiambao has accumulated [\d,]+ SP \([\d,]+ in the 1st round, [\d,]+ in the 2nd round/);

  // seasons played: any box-score row, UAAP men's Seasons 76-89, across teams; a reserve year is a roster season with no games
  const num = (key) => raw.seasons.find((s) => s.key === key);
  const inRange = (m) => m.league === 'UAAP' && m.division === "Men's" && m.number >= 76 && m.number <= 89;
  const played = new Map(); const reserve = new Map(); const named = new Map();
  for (const row of raw.players.rows) {
    const m = num(row[ix('season')]); if (!inRange(m)) continue;
    const id = row[ix('person')];
    played.set(id, (played.get(id) || new Set()).add(m.number)); named.set(row[ix('name')], id);
  }
  for (const [id, key] of raw.reserve.rows.map((r) => [r[0], r[1]])) {
    const m = num(key); if (!played.has(id) || !inRange(m) || played.get(id).has(m.number)) continue;
    reserve.set(id, (reserve.get(id) || new Set()).add(m.number));
  }
  const counts = [...played].map(([id, set]) => [set.size, set.size + (reserve.get(id)?.size || 0), !!reserve.get(id)?.size]);
  const nPlayers = (re, n) => assert.match(text(answer(`players who played ${n}`)), re);
  assert.equal(parse('players who played 5+ years').intent, 'careerLength');
  nPlayers(new RegExp(`${counts.filter(([, total]) => total >= 5).length} players played 5\\+ seasons`), '5+ years');
  for (const n of [1, 2, 3, 6]) {
    const want = counts.filter(([p, total, hasReserve]) => p === n || (hasReserve && total === n)).length;
    nPlayers(new RegExp(`${want} players? played exactly ${n} season`), `${n} season${n === 1 ? '' : 's'}`);
  }
  const seasonsOf = (fullName) => [...played.get(named.get(fullName))].sort((x, y) => x - y);
  assert.deepEqual(seasonsOf('Tyrus Hill'), [80, 82]);            // Adamson, sat out a year, then La Salle: 2
  assert.deepEqual(seasonsOf('Kurt Alfors Lojera'), [80, 82, 84]); // Adamson, then La Salle twice: 3
  assert.equal(new Set([...named].filter(([n]) => /Tratt?er/.test(n)).map(([, id]) => id)).size, 1); // Trater = Tratter: one player
  const bautista = named.get('Jorick Kyle A. Bautista');
  assert.deepEqual([played.get(bautista).size, reserve.get(bautista).size], [5, 1]); // 5 played, 6 with the reserve year
  assert.match(text(answer('players who played 6 seasons')), /Bautista/);
}

console.log('Verified search: leaders, stat synonyms, seasons and years, juniors and NCAA scope, fuzzy names, linked careers, comparisons, head-to-head, standings, champions, misses and typeahead, game highs, Finals, career totals, team records, shooting splits, stat lines, games played, career minutes, fouls, assist-to-turnover ratio, stage-stacked bars, made shots, streaks and season-average lines; ' + compared + ' season leader boards match the site.');
