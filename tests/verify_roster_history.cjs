// "Roster history" on the player page and the roster years/positions behind it (data/uaap_rosters, site/data/roster-history.json).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const context = vm.createContext({
  document: { addEventListener() {}, getElementById: () => ({ innerHTML: '', addEventListener() {} }) },
  location: { hash: '#/player/UP%7CC.%20Tamayo?season=89&stage=season' }, URLSearchParams,
});
vm.runInContext(require('./site-path.cjs').appSource().replace(/window\.addEventListener\("hashchange"[\s\S]*$/, ''), context);
const read = (key) => JSON.parse(fs.readFileSync(path.join(root, `site/data/s${key}.json`), 'utf8'));
const keys = fs.readdirSync(path.join(root, 'site/data')).filter((f) => /^s\d+\.json$/.test(f))
  .map((f) => Number(f.slice(1, -5))).filter((n) => n >= 57 && n <= 89).sort((a, b) => b - a);
context.uaap = keys.map(read);
const run = (code) => vm.runInContext(code, context);
const roster = JSON.parse(fs.readFileSync(path.join(root, 'site/data/roster-history.json'), 'utf8'));
context.roster = roster;
run('DATA = uaap[0]; current.season = "89"; current.stage = "season";');

// every roster-history line is for a player that exists in that season's profiles
for (const [season, lines] of Object.entries(roster.seasons)) {
  const profiles = read(season).player_profiles;
  for (const id of Object.keys(lines)) assert.ok(profiles[id], `Season ${season}: roster line for unknown player ${id}`);
}
// a player who was on Season 72-75 rosters before his first box-score season
const entry = Object.entries(roster.earlier).find(([, lines]) => lines.some((l) => l[8] === 'consistent' && l[0] <= 75));
assert.ok(entry, 'some player has a consistent roster line before Season 76');
const [firstKey] = entry;
const [firstSeason, ...idParts] = firstKey.split('|');
const id = idParts.join('|');
context.id = id;
context.firstData = read(firstSeason);
run('DATA = firstData; current.season = String(firstData.meta.season);');
const html = run('(() => { const rows = playerHistoryRows(id, DATA.player_profiles[id], uaap); return playerRosterMarkup(rows, uaap, roster); })()');
assert.match(html, /Roster history/);
assert.match(html, /before box scores/, 'earlier roster seasons are marked');
assert.ok(!/>undefined</.test(html) && !/NaN/.test(html));
// Season 84 rookie: year, position and school reach the table
context.tid = 'UP|C. Tamayo';
run('DATA = uaap.find((d) => d.meta.season === 84);');
const tamayo = run('(() => { const rows = playerHistoryRows(tid, DATA.player_profiles[tid], uaap); return playerRosterMarkup(rows, uaap, roster); })()');
assert.match(tamayo, /1st year · Freshman/);
assert.match(tamayo, /NU HS/);
// positions: most players of Seasons 76-82 and 84 have one
for (const s of [76, 77, 78, 79, 80, 81, 82, 84]) {
  const p = Object.values(read(s).player_profiles);
  const share = p.filter((x) => x.position).length / p.length;
  assert.ok(share > (s === 76 ? 0.9 : 0.85), `Season ${s}: ${(share * 100).toFixed(0)}% of profiles have a position`);
}
console.log('roster history OK');
