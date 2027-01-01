const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { appSource, sitePath } = require('./site-path.cjs');

const context = vm.createContext({
  document: { addEventListener() {}, getElementById: () => ({ innerHTML: '', addEventListener() {} }), querySelectorAll: () => [] },
  location: { hash: '#/awards?season=86&stage=season' }, URLSearchParams, Intl,
});
const source = appSource();
vm.runInContext(source.slice(0, source.indexOf('window.addEventListener("hashchange"')), context);
const run = (code) => vm.runInContext(code, context);
for (const season of [77, 78, 79, 80, 81, 82, 84, 85, 86, 87, 88, 89]) {
  context.fixture = JSON.parse(fs.readFileSync(sitePath(`s${season}`), 'utf8'));
  context.location.hash = `#/awards?season=${season}&stage=season`;
  run('DATA = fixture; current = parseHash(); awardView = "rookie";');
  assert.ok(context.fixture.award_eligibility.length, `Season ${season} has review records`);
  assert.ok(run('awardSet().rookie'), `Season ${season} has a ROY race`);
  const html = run('pageAwards()');
  assert.doesNotMatch(html, /roy-eligibility-title|eligibility-record|data-eligibility-form/);
  assert.match(html, /Eligible #/);
  assert.match(html, /<dialog class="eligibility-dialog"/);
  assert.match(html, /class="status-tag eligibility-trigger/);
  if (season !== 77) assert.match(html, /ROY ineligible/);
  assert.doesNotMatch(html, /eligibility-inline/);
  // Unverified candidates may all sit outside the listed ranks once reviewed; Eligible ones are green.
  assert.match(html, /Unverified/.test(html) ? /Unverified/ : /status-eligible/);
  // Unresolved candidates hold the calculated pick; only the UAAP's official winner may be shown.
  const shown = JSON.parse(run('JSON.stringify(awardWinners({ ...awardSet().rookie, key: "rookie" }, awardRanking({ ...awardSet().rookie, key: "rookie" })).map((p) => p.id))'));
  const unresolved = context.fixture.award_eligibility.some((entry) => entry.eligibility_status === 'Unverified');
  assert.ok(context.fixture.award_eligibility.every((entry) => ['Eligible', 'Ineligible', 'Unverified'].includes(entry.eligibility_status)));
  if (unresolved) {
    assert.deepEqual(shown, [context.fixture.awards.roy.id],
      `Season ${season} shows only the official ROY while candidates are unresolved`);
    assert.match(html, /Official winner · calculated race still under eligibility review/);
  } else {
    // Fully reviewed season: the calculated pick comes from Eligible players only; the official winner is shown apart.
    const eligibleIds = new Set(context.fixture.award_eligibility.filter((entry) => entry.eligibility_status === 'Eligible').map((entry) => entry.player_id));
    assert.ok(shown.every((id) => eligibleIds.has(id)), `Season ${season} ROY pick is an Eligible player`);
    assert.doesNotMatch(html, /under eligibility review/);
  }
}
const decisions = [
  [77, 'ADMU|A. Tolentino', 'Eligible'],
  [78, 'ADU|P. Sarr', 'Ineligible'],
  [79, 'ADU|J. Ahanmisi', 'Ineligible'],
  [79, 'DLSU|B. Mbala', 'Ineligible'],
  [80, 'NU|I. Gaye', 'Ineligible'],
  [80, 'UST|S. Akomo', 'Ineligible'],
  [81, 'ADMU|A. Kouame', 'Eligible'],
  [81, 'UP|B. Akhuetie', 'Ineligible'],
  [82, 'UST|S. Chabi Yo', 'Ineligible'],
  [84, 'ADMU|C. Koon', 'Ineligible'],
  [85, 'NU|K. Baclaan', 'Eligible'],
  [87, 'UST|M. Tounkara', 'Ineligible'],
  [87, 'FEU|M. Konateh', 'Ineligible'],
  [88, 'FEU|K. Mongcopa', 'Eligible'],
  [88, 'UP|F. Nnoruka', 'Ineligible'],
  [89, 'UST|P. Osang', 'Ineligible'],
  [89, 'DLSU|J. Tovera', 'Eligible'],
];
for (const [season, id, status] of decisions) {
  const data = JSON.parse(fs.readFileSync(sitePath(`s${season}`), 'utf8'));
  const record = data.award_eligibility.find((item) => item.player_id === id && item.award_type === 'roy');
  assert.equal(record?.eligibility_status, status, `${season} ${id}`);
  assert.ok(record.source_url, `${season} ${id} has a source`);
}

context.fixture = JSON.parse(fs.readFileSync(sitePath('s86'), 'utf8'));
context.location.hash = '#/awards?season=86&stage=season';
run('DATA = fixture; current = parseHash(); awardView = "rookie";');
const html = run('pageAwards()');
assert.match(html, /J\. Brown/); // remains visible in the SP race
assert.match(html, /Ineligible/);

const brown = run('pagePlayer("ADMU|J. Brown")');
assert.doesNotMatch(brown, /Rookie of the Year eligibility:|View eligibility review|player-roy-status/);
const lopez = run('pagePlayer("UP|F. Lopez")');
assert.doesNotMatch(lopez, /Rookie of the Year eligibility:|View eligibility review|player-roy-status/);
const amos = run('pagePlayer("ADMU|M. Amos")');
assert.doesNotMatch(amos, /Rookie of the Year eligibility:|View eligibility review|player-roy-status/);

context.fixture = JSON.parse(fs.readFileSync(sitePath('s89'), 'utf8'));
context.location.hash = '#/awards?season=89&stage=season';
run('DATA = fixture; current = parseHash(); awardView = "rookie";');
const carillo = run('pagePlayer("UE|G. Carillo")');
assert.doesNotMatch(carillo, /Rookie of the Year eligibility:|View eligibility review|player-roy-status/);
assert.equal(context.fixture.award_eligibility.find((entry) => entry.player_id === 'FEU|M. Shelton')?.eligibility_status,
  'Ineligible'); // roster-only review evidence stays in the data without a large page list

const close = {};
const dialog = { innerHTML: '', open: false, querySelector: () => close,
  showModal() { this.open = true; }, close() { this.open = false; } };
const button = { dataset: { eligibilityId: 'UE|G. Carillo', eligibilityAward: 'roy' } };
context.document = {
  getElementById: (id) => id === 'eligibility-dialog' ? dialog : null,
  querySelectorAll: (selector) => selector === '[data-eligibility-id]' ? [button] : [],
};
run('bindAwardToggle()');
button.onclick();
assert.equal(dialog.open, true);
assert.match(dialog.innerHTML, /Gene Carillo|G\. Carillo/);
assert.match(dialog.innerHTML, /College of Saint Benilde/);
assert.match(dialog.innerHTML, /all-starmagazine\.com/);
close.onclick();
assert.equal(dialog.open, false);

console.log('Verified Seasons 77–89 ROY races (except canceled Season 83), dialog interaction, and no eligibility block on player cards.');
