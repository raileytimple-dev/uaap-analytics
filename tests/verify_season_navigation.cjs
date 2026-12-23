const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const elements = new Map();
const element = (id) => {
  if (!elements.has(id)) elements.set(id, {innerHTML:'', value:'', disabled:false,
    addEventListener(){}, setAttribute(key,value){this[key]=value;}});
  return elements.get(id);
};
const context = vm.createContext({
  document: {addEventListener(){}, getElementById:element},
  location: {hash:'#/standings?season=57&stage=season'}, URL, URLSearchParams,
  list:JSON.parse(fs.readFileSync('site/data/seasons.json','utf8')),
});
const source = require('./site-path.cjs').appSource();
vm.runInContext(source.slice(0,source.indexOf('window.addEventListener("hashchange"')),context);
const run = (code) => vm.runInContext(code,context);
run('SEASONS=list; current=parseHash()');
for (const removed of ['54','55','56']) {
  assert(!context.list.some(row=>row.season===removed));
  assert(!fs.existsSync(`site/data/s${removed}.json`));
}
assert.equal(run('adjacentSeason(-1,"57")'),undefined);
assert.equal(run('adjacentSeason(1,"57").season'),'58');
assert.equal(run('adjacentSeason(1,"82").season'),'84'); // No tournament in Season 83.
assert.equal(run('adjacentSeason(-1,"84").season'),'82');
assert.equal(run('adjacentSeason(1,"89")'),undefined);
assert.equal(run('adjacentSeason(-1,"ncaa100m")'),undefined);
assert.equal(run('adjacentSeason(1,"ncaa102m")'),undefined);
assert.equal(run('adjacentSeason(-1,"ncaa102m").season'),'ncaa101m');
assert.equal(run('adjacentSeason(-1,"uaap87j")'),undefined);
run('updateSeasonNavigation("57")');
assert(element('season-previous').disabled);
assert(!element('season-next').disabled);
assert(element('season-next')['aria-label'].includes('Season 58'));
run('updateSeasonNavigation("89")');
assert(!element('season-previous').disabled);
assert(element('season-next').disabled);
// Use the same transition as the buttons, retaining the current page and stage.
context.location.hash='#/awards/mythical?season=82&stage=season';
run('current=parseHash(); DATA={meta:{key:"82",stages:[{id:"season"}],league:"UAAP",division:"Men\'s"}}');
(async()=>{
  await run('navigateSeason(1)');
  assert.equal(context.location.hash,'#/awards/mythical?season=84&stage=season');
  assert.equal(element('season-select').value,'84');
  // A second click can occur before the first requested season finishes loading.
  await run('navigateSeason(1)');
  assert.equal(context.location.hash,'#/awards/mythical?season=85&stage=season');
  context.location.hash='#/predictor?season=ncaa102m&stage=playoffs';
  run('current=parseHash(); DATA={meta:{key:"ncaa102m",stages:[{id:"season"},{id:"playoffs"}],league:"NCAA",division:"Men\'s"}}');
  await run('navigateSeason(-1)');
  assert.equal(context.location.hash,'#/predictor?season=ncaa101m&stage=playoffs');
  console.log('Verified season arrows, earliest/latest limits, canceled-season skipping, rapid clicks, page preservation and league isolation.');
})().catch(error=>{console.error(error);process.exitCode=1;});
