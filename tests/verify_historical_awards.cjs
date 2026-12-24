const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const read = (name) => JSON.parse(fs.readFileSync(`site/data/${name}.json`, 'utf8'));
const archive = read('uaap-award-history');
assert.deepEqual(archive.seasons.map(row => row.season), Array.from({length: 26}, (_, i) => i + 57));
for (const row of archive.seasons) {
  if (row.season >= 64) assert.equal(row.awards.mythical.length, 5);
  for (const key of row.season >= 64 ? ['mvp', 'roy', 'finals_mvp'] : ['mvp']) assert(row.awards[key].full_name);
  assert(row.sources.length);
}
assert.equal(read('s76').awards.mvp.full_name, 'Terrence Romeo');
assert.equal(read('s76').awards.finals_mvp.full_name, 'Jeron Teng');
assert.equal(read('s79').awards.mvp.full_name, 'Ben Mbala');
assert.equal(read('s80').awards.mvp.full_name, 'Ben Mbala'); // linked to his player page, so the page's name
assert.equal(read('s80').awards.mvp.id, 'DLSU|B. Mbala');
assert.equal(read('s81').awards.roy.id, 'ADMU|A. Kouame');
assert.equal(read('s81').awards.mvp.full_name, 'Bright Akhuetie');
assert.equal(archive.seasons.find(row => row.season === 65).awards.finals_mvp.co_winners.length, 2);
assert.equal(archive.seasons.find(row => row.season === 70).awards.finals_mvp.co_winners.length, 2);
assert.equal(archive.seasons.find(row => row.season === 67).champion, 'FEU');

const context = vm.createContext({
  document: {addEventListener() {}, getElementById: () => ({innerHTML:'', addEventListener(){}})},
  location: {hash:'#/awards/mvp?season=89'}, URL, URLSearchParams,
  fetch: async (url) => { assert(url.startsWith('data/uaap-award-history.json?v=')); return {ok:true,json:async()=>archive}; },
  fixture: read('s89'), existing: [76,79,80,81,82,84,85,86,87,88,89].map(n=>read(`s${n}`)),
});
const source = require('./site-path.cjs').appSource();
vm.runInContext(source.slice(0, source.indexOf('window.addEventListener("hashchange"')), context);
const evaluate = code => vm.runInContext(code,context);
evaluate('DATA=fixture; current=parseHash(); loadPlayerHistorySeasons=async()=>({seasons:[...existing],partial:false});');
(async()=>{
  const result = await evaluate('loadAwardHistory(DATA)');
  assert.equal(result.partial,false);
  assert.equal(result.seasons.length,32);
  assert.equal(new Set(result.seasons.map(row=>row.meta.season)).size,32);
  context.result=result;
  evaluate('awardHistoryArchive=result');
  for (const key of ['mvp','roy','mythical','finals_mvp','champion']) {
    const html=evaluate(`pageAwardHistory('${key}')`);
    assert(html.includes('Season 64'));
    assert(html.includes('Season 89'));
    assert(!html.includes('season=64'), 'Award-only seasons must not link to missing dashboards');
    assert(html.includes('Source'));
  }
  const finals=evaluate('pageAwardHistory("finals_mvp")');
  assert(finals.includes('Larry Fonacier &amp; Wesley Gonzales'));
  assert(finals.includes('JV Casio &amp; Pocholo Villanueva'));
  context.fixture=read('ncaa102m');
  evaluate('DATA=fixture; loadPlayerHistorySeasons=async()=>({seasons:[fixture],partial:false});');
  assert.equal((await evaluate('loadAwardHistory(DATA)')).seasons.length,1);
  console.log('Verified 26 historical award seasons, corrected MVPs, co-winners, source links and tournament isolation.');
})().catch(error=>{console.error(error);process.exitCode=1;});
