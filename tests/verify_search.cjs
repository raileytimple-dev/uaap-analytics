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
const leaderKeys = { pts: 'pts', reb: 'reb', ast: 'ast', stl: 'stl', blk: 'blk', fg_pct: 'fg_pct', fg3_pct: 'fg3_pct', ft_pct: 'ft_pct', rating: 'sp' };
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

console.log('Verified search: leaders, stat synonyms, seasons and years, juniors and NCAA scope, fuzzy names, linked careers, comparisons, head-to-head, standings, champions, misses and typeahead, game highs, Finals, career totals, team records and shooting splits; ' + compared + ' season leader boards match the site.');
