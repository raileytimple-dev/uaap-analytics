const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(process.argv[2] || path.join(__dirname, '..'));
const reorganized = fs.existsSync(path.join(root, 'data/shared/uaap/uaap_careers.json'));
const careers = JSON.parse(fs.readFileSync(path.join(root, reorganized
  ? 'data/shared/uaap/uaap_careers.json' : 'data/uaap_careers.json')));
const seasonFile = (number) => path.join(root, reorganized
  ? `site/data/uaap-mens/season-${number}.json` : `site/data/s${number}.json`);
const seasons = Object.fromEntries([82, 84, 85, 86, 87].map((number) =>
  [number, JSON.parse(fs.readFileSync(seasonFile(number)))]));
const linked = careers.filter((career) => career.played.includes(82)
  && career.played.some((number) => number > 82));
assert.ok(linked.length >= 54, 'Expected the verified S82 career links');
for (const career of linked) {
  const ids = Object.fromEntries(career.played.map((number) =>
    [number, career.ids?.[number] || career.id]));
  for (const [season, id] of Object.entries(ids)) {
    if (!seasons[season]) continue;
    const profile = seasons[season].player_profiles[id];
    assert.ok(profile, `S${season} ${id} missing card`);
    assert.equal(profile.full_name, career.full_name, `S${season} ${id} name`);
    for (const [otherSeason, otherId] of Object.entries(ids)) {
      assert.equal(profile.history_ids?.[otherSeason], otherId,
        `S${season} ${id} missing S${otherSeason} connection`);
    }
  }
}
const context = vm.createContext({
  document: { addEventListener() {}, getElementById: () => ({ innerHTML: '', addEventListener() {} }) },
  location: { hash: '#/player/UST%7CC.%20Cansino?season=82' },
  URLSearchParams,
});
const source = require('./site-path.cjs').appSource();
vm.runInContext(source.slice(0, source.indexOf('window.addEventListener("hashchange"')), context);
for (const [s82, later] of [
  ['UST|C. Cansino', 'UP|C. Cansino'],
  ['NU|D. Ildefonso', 'ADMU|D. Ildefonso'],
  ['DLSU|J. Cagulangan', 'UP|J. Cagulangan'],
]) {
  for (const [season, id] of [[82, s82], [84, later]]) {
    const ordered = [seasons[season], ...Object.entries(seasons)
      .filter(([number]) => Number(number) !== season).map(([, data]) => data)];
    context.fixtureSeasons = ordered;
    context.fixtureId = id;
    const rows = vm.runInContext(
      'playerHistoryRows(fixtureId, fixtureSeasons[0].player_profiles[fixtureId], fixtureSeasons)', context);
    assert.ok(rows.some((row) => row.season === 82 && row.id === s82), `${id}: S82 row`);
    assert.ok(rows.some((row) => row.season === 84 && row.id === later), `${id}: S84 row`);
  }
}
console.log(`Verified ${linked.length} S82 identities and both directions of three transfer histories in ${root}`);
