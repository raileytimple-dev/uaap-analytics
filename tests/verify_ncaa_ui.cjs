const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const context = vm.createContext({
  document: { addEventListener() {}, getElementById: () => ({ innerHTML: '', addEventListener() {} }) },
  location: { hash: '#/awards?season=ncaa102m&stage=playoffs' },
  URLSearchParams,
});
const source = require('./site-path.cjs').appSource();
vm.runInContext(source.slice(0, source.indexOf('window.addEventListener("hashchange"')), context);
context.fixture = JSON.parse(fs.readFileSync(path.join(root, 'site/data/ncaa102m.json'), 'utf8'));
context.baseline = JSON.parse(fs.readFileSync(path.join(root, 'site/data/ncaa101m.json'), 'utf8'));
vm.runInContext('DATA = fixture; ncaaAwardBaseline = baseline;', context);
const ongotan = context.fixture.stages.season.players.filter(p => /Ong[ao]tan/.test(p.player));
assert.equal(ongotan.length, 1);
assert.equal(ongotan[0].gp, 12);
assert.equal(ongotan[0].pts, 16.33);
assert.equal(ongotan[0].calculated_sp, 41.33);
assert.equal(context.fixture.player_aliases['AU|T. Ongatan'], 'AU|T. Ongotan');
assert.equal(vm.runInContext('num(17.08)', context), '17.08');
assert.equal(vm.runInContext('num(5)', context), '5.00');
for (const award of ['mvp', 'rookie', 'freshman', 'mythical', 'dpoy', 'mip']) {
  context.award = award;
  const html = vm.runInContext('awardView = award; pageAwards()', context);
  assert.ok(html.includes('17.08 PTS'), award);
  assert.ok(html.includes('45.91'), award);
  assert.ok(html.includes('id="award-race"'), award);
  if (award === 'rookie') {
    assert.ok(html.includes('Rookie only · college transfer'));
    assert.ok(html.includes('Rookie only · overseas college transfer'));
    assert.ok(html.includes('Freshman + rookie'));
    assert.ok(!html.includes('Bismarck Lina'));
  }
  if (award === 'freshman') {
    assert.ok(html.includes('Jamal Diaz'));
    assert.ok(html.includes('identified freshmen across all 10 schools'));
    assert.ok(html.includes('Other identified freshmen'));
    assert.ok(html.includes('Arle Podador'));
    assert.ok(html.includes('James Almario'));
    assert.ok(html.includes('Russel Liwanag'));
    assert.ok(html.includes('Louis Razon'));
    assert.ok(html.includes('>K. Efron</a>'), 'freshmen below games minimum remain visible');
    assert.ok(html.includes('Freshman + rookie · NCAA juniors'));
    assert.ok(!html.includes('Rookie only · college transfer'));
  }
  assert.ok(!html.includes('See the full race'), 'duplicate projection cards hidden');
  assert.ok(html.includes('2×AST + 2×STL + 2×BLK'), 'corrected formula shown');
  if (!['dpoy', 'mip'].includes(award)) {
    assert.ok(html.includes('−2TO'), 'turnover double deduction labeled');
    assert.ok(html.includes('−T/F'), 'technical/flagrant deduction column shown');
  }
}
vm.runInContext('awardView = "mythical"', context);
const top = JSON.parse(vm.runInContext('JSON.stringify(awardRanking(awardSet().mythical).slice(0, 5).map(p => p.sp))', context));
assert.deepEqual(top, [45.91, 44.84, 44.14, 42.84, 41.33]);
vm.runInContext('awardView = "mvp"', context);
assert.ok(vm.runInContext('pageAwards()', context).includes('MVP ineligible'));
const badges = id => {
  context.rosterId = id;
  return vm.runInContext('rosterEligibilityBadges({ id: rosterId })', context);
};
assert.ok(badges('SBU|A. Torculas').includes('badge-rookie'));
assert.ok(!badges('SBU|A. Torculas').includes('badge-freshman'));
assert.ok(badges('CSJL|J. Cargo').includes('badge-rookie'));
assert.ok(badges('CSJL|J. Cargo').includes('badge-freshman'));
assert.equal(badges('SBU|L. Hawkins'), '', 'unverified newcomers remain unmarked');
assert.equal(badges('JRU|L. Mangubat'), '', 'returning players remain unmarked');
vm.runInContext(`
  for (const stage of stageIds()) {
    current.stage = stage;
    for (const code of Object.keys(DATA.teams)) {
      const html = pageTeam(code);
      if (!html.includes('R = Rookie')) throw new Error('Missing roster legend: ' + code);
      for (const player of DATA.stages[stage].players.filter(p => p.team === code)) {
        if (!html.includes(playerLink(player) + rosterEligibilityBadges(player, { rookie: false }))) { // playerLink shows the R
          throw new Error('Missing roster eligibility: ' + stage + '/' + player.id);
        }
      }
    }
  }
`, context);
vm.runInContext('delete DATA.awards.roy; delete DATA.awards.foy; awardView = "freshman"', context);
assert.ok(vm.runInContext('awardWinners(awardSet().freshman, awardRanking(awardSet().freshman)).length > 0', context));
vm.runInContext('DATA = {meta: {league: "UAAP"}}', context);
assert.equal(vm.runInContext('num(17.08)', context), '17.1');
assert.equal(badges('CSJL|J. Cargo'), '', 'NCAA freshman labels do not affect UAAP');
console.log('Verified all six award ladders, two-decimal NCAA formatting, official PAV order, eligibility tags, all team roster badges in both stages and UAAP formatting.');
