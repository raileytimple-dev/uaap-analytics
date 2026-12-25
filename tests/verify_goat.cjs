// GOAT ladder (#/goat): points per player for Seasons 80-89, rechecked from the season files, the search indexes and the
// site's own award and stat-title rules.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { appSource, sitePath } = require('./site-path.cjs');

const context = vm.createContext({
  document: { addEventListener() {}, getElementById: () => ({ innerHTML: '', addEventListener() {} }), querySelectorAll: () => [] },
  location: { hash: '#/goat?season=89&stage=season' }, URLSearchParams, Intl,
});
const source = appSource();
vm.runInContext(source.slice(0, source.indexOf('window.addEventListener("hashchange"')), context);
const run = (code) => vm.runInContext(code, context);
const load = (key) => JSON.parse(fs.readFileSync(sitePath(key), 'utf8'));
context.list = load('seasons');
context.fixture = load('s89');
context.goat = load('goat');
run('SEASONS = list; DATA = fixture; current = parseHash(); goatData = goat;');
const G = context.goat;
const P = G.points;
const rows = (block) => block.rows.map((r) => Object.fromEntries(block.fields.map((f, i) => [f, r[i]])));
const index = load('search-index');
const games = load('search-games');
const personOf = new Map(rows(index.players).map((r) => [`${r.season}|${r.id}`, r.person]));
const byPerson = new Map(G.players.map((r) => [r.person, r]));
const honorCount = (person, key, season) => (byPerson.get(person)?.seasons || [])
  .filter((s) => season == null || s.season === season).flatMap((s) => s.honors).filter((h) => h.key === key).length;

assert.deepEqual(G.seasons, [80, 81, 82, 84, 85, 86, 87, 88, 89]);

// Every official award winner is on the ladder with that award in that season.
for (const season of G.seasons) {
  const data = load(`s${season}`);
  const winners = [['mvp', data.awards.mvp], ['finals_mvp', data.awards.finals_mvp], ['roy', data.awards.roy],
    ...(data.awards.fsa ? [['fsa', data.awards.fsa]] : []), ...data.awards.mythical.map((a) => ['mythical', a])];
  for (const [key, a] of winners) {
    const person = personOf.get(`${season}|${a.id}`);
    assert.equal(honorCount(person, key, season), 1, `S${season} ${key} ${a.id}`);
  }
  // stat titles follow the Awards page (statTitleWinners)
  context.fixture = data;
  run('DATA = fixture; current = parseHash();');
  for (const title of ['scoring', 'rebounding', 'assists', 'steals', 'blocks']) {
    context.title = title;
    for (const w of JSON.parse(run('JSON.stringify(statTitleWinners(DATA, title))'))) {
      const person = personOf.get(`${season}|${w.id}`);
      assert.ok(byPerson.get(person).seasons.find((s) => s.season === season).honors.some((h) => h.key === 'stat_title'),
        `S${season} ${title} ${w.id}`);
    }
  }
  // each season's champion has at least one key-player title, the runner-up a key-player Finals loss
  const titles = G.players.flatMap((r) => r.seasons.filter((s) => s.season === season && s.honors.some((h) => h.key === 'title_key')));
  assert.ok(titles.length >= 3 && titles.every((s) => s.team === data.playoffs.champion), `S${season} titles`);
}

// Points add up: honors, qualified seasons and big games per season; seasons per player; parts per player.
for (const r of G.players) {
  let total = 0;
  for (const s of r.seasons) {
    const sum = s.honors.reduce((t, h) => t + h.points, 0) + (s.sp_rank ? P.season : 0) + s.big_points;
    assert.ok(Math.abs(sum - s.points) < 1e-6, `${r.name} S${s.season}`);
    total += s.points;
  }
  assert.ok(Math.abs(total - r.points) < 1e-6, r.name);
  assert.ok(Math.abs(Object.values(r.parts).reduce((a, b) => a + b, 0) - r.points) < 1e-6, `${r.name} parts`);
  assert.equal(r.parts.longevity, r.counts.season * P.season, `${r.name} longevity`);
}
for (let i = 1; i < G.players.length; i++) assert.ok(G.players[i - 1].points >= G.players[i].points, 'sorted by points');

// Big games recounted from the raw appearances for one player.
const ids = rows(games.ids);
const konateh = G.players.find((r) => r.name === 'Mohammed Konateh');
const rebounds20 = rows(games.appearances).filter((a) => ids[a.pid].person === konateh.person && a.reb >= 20
  && G.seasons.includes(Number(a.season))).length;
assert.equal(konateh.big_games['20-rebound game'], rebounds20);

// The same-season stack: Kevin Quiambao's Season 86 (MVP, Finals MVP, title, Mythical Five) is a grand slam.
const quiambao = G.players.find((r) => r.name === 'Kevin Quiambao');
const s86 = quiambao.seasons.find((s) => s.season === 86);
assert.ok(s86.honors.some((h) => h.key === 'stack' && h.points === G.stack[4] && /^Grand slam/.test(h.label)));
// A top-three Finals scorer is a key player: Janrey Pasaol (20, 31 and 13 points) in the Season 89 Finals loss.
const pasaol = G.players.find((r) => r.name === 'Janrey Pasaol');
assert.equal(honorCount(pasaol.person, 'finals_loss_key', 89), 1);
// Linked careers across teams: JD Cagulangan's La Salle and UP seasons are one player.
assert.deepEqual(G.players.find((r) => /Cagulangan/.test(r.name)).teams, ['DLSU', 'UP']);

const html = run('pageGoat()');
for (const text of ['GOAT ladder', 'The ladder', 'How the points are counted', 'Season by season', 'Grand slam', 'Only Seasons 80–89 count']) {
  assert.ok(html.includes(text), text);
}
// The No. 1 player's 3D trophy: a chart slot with a flat fallback icon; Three.js is vendored and loaded only by goat.js.
assert.ok(html.includes('class="goat-trophy"') && html.includes('goat-trophy-fallback') && html.includes('aria-hidden="true"'));
assert.ok(html.indexOf('goat-hero') < html.indexOf('bar-list'), 'trophy hero above the bars');
const { site, scriptFiles } = require('./site-path.cjs');
const three = fs.readFileSync(require('node:path').join(site, 'js/vendor/three.module.min.js'), 'utf8');
assert.match(three.slice(0, 200), /Copyright 2010-2024 Three\.js Authors[\s\S]*MIT/);
assert.ok(!/from\s*"[^"]+"/.test(three.slice(0, 5000)), 'single-file build with no imports');
assert.ok(!scriptFiles().some((src) => src.includes('three')), 'Three.js is not a page script');
assert.ok(html.includes('bar-list'), 'top-ten bars above the table');
assert.ok(html.indexOf('bar-list') < html.indexOf('The ladder'));

console.log(`Verified the GOAT ladder: ${G.players.length} players, every award and stat title for Seasons 80–89, point totals, big games and the grand slam.`);
