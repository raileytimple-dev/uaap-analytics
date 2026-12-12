const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const context = vm.createContext({
  document: { addEventListener() {}, getElementById: () => ({ innerHTML: '', addEventListener() {} }) },
  location: { hash: '#/players?season=ncaa102m&stage=season' },
  URLSearchParams,
});
const source = fs.readFileSync(path.join(root, 'site/app.js'), 'utf8');
vm.runInContext(source.slice(0, source.indexOf('window.addEventListener("hashchange"')), context);
let records = 0;
for (const file of fs.readdirSync(path.join(root, 'site/data')).filter(f => /^(?:ncaa\d+[mj]|s\d+)\.json$/.test(f))) {
  context.fixture = JSON.parse(fs.readFileSync(path.join(root, 'site/data', file), 'utf8'));
  vm.runInContext('DATA = fixture; current.stage = "season"; current.season = DATA.meta.key;', context);
  const ids = new Set([...Object.keys(context.fixture.player_profiles || {}),
    ...Object.values(context.fixture.stages).flatMap(stage => stage.players.map(p => p.id))]);
  for (const id of ids) {
    const profile = context.fixture.player_profiles[id];
    assert.ok(profile?.full_name && !/^[A-Z]\. /.test(profile.full_name), `${file}/${id}: full name missing`);
    context.playerId = id;
    const name = vm.runInContext('esc(DATA.player_profiles[playerId].full_name)', context);
    const short = vm.runInContext('playerLabel({ id: playerId })', context);
    assert.match(short, /^[\p{L}]\./u, `${file}/${id}: not abbreviated: ${short}`);
    const html = vm.runInContext('pagePlayer(playerId)', context);
    assert.ok(html.includes(`<h1 id="player-name">${name}`), `${file}/${id}: profile heading`);
    assert.ok(html.includes('id="player-season-history"'), `${file}/${id}: season history section missing`);
    assert.ok(html.includes('Stat Against Team'), `${file}/${id}: opponent statistics section missing`);
    const link = vm.runInContext('playerLink({ id: playerId })', context);
    assert.ok(link.includes(encodeURIComponent(id)), `${file}/${id}: wrong destination`);
    assert.ok(link.includes(`>${vm.runInContext('esc(playerLabel({ id: playerId }))', context)}</a>`));
    records++;
  }
}
context.fixture = JSON.parse(fs.readFileSync(path.join(root, 'site/data/ncaa102m.json'), 'utf8'));
vm.runInContext('DATA = fixture;', context);
assert.equal(vm.runInContext('playerLabel({ id: "SBU|A. Torculas" })', context), 'A. Torculas');
assert.equal(vm.runInContext('fullName({ id: "SBU|A. Torculas" })', context), 'Aldous Torculas');
assert.equal(vm.runInContext('playerLabel({ id: "SBU|S. Torculas" })', context), 'A. Torculas');
assert.notEqual(vm.runInContext('playerLabel({ id: "SBU|RC Calimag" })', context),
  vm.runInContext('playerLabel({ id: "SBU|Richi Calimag" })', context), 'Calimag brothers remain distinct');
assert.equal(vm.runInContext('abbreviatePlayerName("Juan dela Cruz")', context), 'J. dela Cruz');
assert.equal(vm.runInContext('abbreviatePlayerName("Edward Ryan III")', context), 'E. Ryan III');
console.log(`Verified abbreviated links and full profile headings for ${records} player-season records across all 12 tournaments.`);
