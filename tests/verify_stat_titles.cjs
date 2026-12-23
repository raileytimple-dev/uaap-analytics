// Statistical titles (scoring, rebounding, assists, steals, blocks, minutes leaders): winners, profiles and histories.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { appSource, sitePath } = require('./site-path.cjs');

const context = vm.createContext({
  document: { addEventListener() {}, getElementById: () => ({ innerHTML: '', addEventListener() {} }), querySelectorAll: () => [] },
  location: { hash: '#/awards?season=84&stage=season' }, URLSearchParams, Intl,
});
const source = appSource();
vm.runInContext(source.slice(0, source.indexOf('window.addEventListener("hashchange"')), context);
const run = (code) => vm.runInContext(code, context);
const load = (key) => JSON.parse(fs.readFileSync(sitePath(key), 'utf8'));
context.list = JSON.parse(fs.readFileSync(sitePath('seasons'), 'utf8'));
run('SEASONS = list;');

const stats = { scoring: 'pts', rebounding: 'reb', assists: 'ast', steals: 'stl', blocks: 'blk', minutes: 'min' };
let checked = 0;
for (const key of ['s82', 's84', 's85', 's86', 's87', 's88', 's89', 'uaap88j', 'ncaa101m', 'ncaa102j']) {
  context.fixture = load(key);
  run('DATA = fixture; current = parseHash();');
  for (const [title, stat] of Object.entries(stats)) {
    context.title = title;
    const winners = JSON.parse(run('JSON.stringify(statTitleWinners(DATA, title))'));
    assert.ok(winners.length >= 1, `${key} ${title}: no winner`);
    // the winner has the highest per-game value among qualified players
    const qualified = context.fixture.stages.season.players.filter((p) => (key === 's82' ? p.available_qualified ?? p.qualified : p.qualified));
    const best = Math.max(...qualified.map((p) => p[stat]));
    assert.ok(winners.every((w) => w.value === best), `${key} ${title}: ${JSON.stringify(winners)} vs best ${best}`);
    checked++;
  }
  assert.ok(run('pageAwards()').includes('Statistical leaders'), `${key}: awards page section`);
}

// Season 84's scoring title matches the official leader list and shows on the player's profile.
context.fixture = load('s84');
run('DATA = fixture; current = parseHash();');
assert.equal(JSON.parse(run('JSON.stringify(statTitleWinners(DATA, "scoring"))'))[0].id, context.fixture.official.stat_leaders.find((x) => x.cat === 'Points per game').id);
context.seasons = ['s84', 's85', 's86', 's87', 's88', 's89'].map(load);
run('DATA = seasons[0]; current = parseHash();');
const rows = run('playerHistoryRows("ADU|J. Lastimosa", DATA.player_profiles["ADU|J. Lastimosa"], seasons)');
const s84 = rows.find((row) => row.season === 84);
assert.ok(s84.honors.some((honor) => honor.key === 'scoring' && /^Scoring leader · [\d.]+ PPG$/.test(honor.label)), 'profile honor');
assert.ok(run('playerProfileAwards(playerHistoryRows("ADU|J. Lastimosa", DATA.player_profiles["ADU|J. Lastimosa"], seasons))').includes('awards/scoring'));

// The history page lists only seasons with box scores, with the stat value.
run('awardHistoryArchive = { seasons, partial: false }; current.params = new URLSearchParams();');
const history = run('pageAwardHistory("scoring")');
assert.ok(history.includes('Scoring Leader · UAAP') && history.includes('PPG') && !history.includes('No winner recorded'));
assert.ok(run('awardHistoryNav("scoring")').includes('>Rebounding</a>'));

console.log(`Verified ${checked} statistical titles across UAAP, juniors and NCAA, the Season 84 scoring title on profiles, award pages and title histories.`);
