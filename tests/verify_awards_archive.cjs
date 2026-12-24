const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const context = vm.createContext({document:{addEventListener(){},getElementById:()=>({innerHTML:'',addEventListener(){}})},location:{hash:'#/awards?season=89'},URLSearchParams,URL});
const source=require('./site-path.cjs').appSource();
vm.runInContext(source.slice(0,source.indexOf('window.addEventListener("hashchange"')),context);
function evaluate(code){return vm.runInContext(code,context)}
function load(key){context.fixture=JSON.parse(fs.readFileSync(require('./site-path.cjs').sitePath(key),'utf8')); evaluate('DATA=fixture; current=parseHash();');}
load('s89');
// Every finished UAAP Final Four season uses the same seeds/semis/finals bracket, so they all render alike.
for (const key of ['s84','s85','s86','s87','s88','s89']) { load(key); assert.deepEqual(Object.keys(context.fixture.playoffs).sort(), ['champion','finals','runner_up','seeding','seeds','semis'], key); }
load('s89');
assert(!evaluate('pageAwards()').includes('Award history'));
assert(!evaluate('awardHistoryNav()').includes('Freshman'));
assert(!evaluate('awardHistoryNav()').includes('DPOY'));
assert(!evaluate('awardHistoryNav()').includes('MIP'));
assert(evaluate('pageAwards()').includes('awards/mvp'));
assert(!evaluate('pagePlayoffs()').includes('Season awards'));
assert(!evaluate('pagePlayoffs()').includes('Extra Games'));
assert(evaluate('pageExtraGames()').includes('Battle for 2nd seed'));
assert(evaluate('pageExtraGames()').includes('Battle for 4th seed'));
load('s87');
const history=evaluate('pageAwardHistory("mvp")');
assert(!history.includes('>Team</th>'));
for(const label of ['Winner','SP','PTS','REB','AST']) assert(history.includes(label));
load('ncaa102m');
for(const label of ['Freshman','DPOY','MIP']) assert(evaluate('awardHistoryNav()').includes(label));
for(const key of ['s76','s79','s80','s81','s82']){
 load(key);
 assert.equal(context.fixture.games.length>=61,true);
 assert(context.fixture.meta.complete);
 assert.equal(context.fixture.stages.season.standings.reduce((n,t)=>n+t.w,0),56);
 assert.equal(context.fixture.awards.mythical.length,5);
 // streaks need the real game order: only seasons with every elimination game dated (Seasons 81 and 82) show them
 const dated = context.fixture.games.filter(g => g.stage === 'r1' || g.stage === 'r2' || g.round === 'Regular Season').every(g => g.date);
 if(dated) assert(context.fixture.stages.season.standings.every(row => row.streak), `${key}: dated season has streaks`);
 else assert(context.fixture.stages.season.standings.every(row => row.streak === null), `${key}: undated season has no streaks`);
 if(['s80','s81','s82'].includes(key)) assert(context.fixture.meta.box_score_archive && Object.keys(context.fixture.box_scores).length >= 10, `${key}: box-score archive`);
 if(!dated) assert(context.fixture.meta.note.includes('Elimination dates'));
 else assert(!context.fixture.meta.note.includes('Elimination dates'), `${key}: note should not say dates are missing`);
 for(const fn of ['pageStandings()','pageAwards()','pageExtraGames()','pageTeams()','pagePlayers()']) assert(evaluate(fn).length>100,`${key}: ${fn}`);
 assert(evaluate('DATA.playoffs.rounds ? pagePlayoffRounds() : pagePlayoffs()').includes('champion'));
}
load('s76'); assert(evaluate('pageExtraGames()').includes('Battle for 2nd seed'));
load('s81'); assert(evaluate('pageExtraGames()').includes('Battle for 4th seed'));
evaluate('archiveData={images:[],seasons:{}}');
for (const season of [76,79,80,81,82]) assert(evaluate(`pageArchive(${season})`).includes(`season=${season}`));
// A cached UAAP archive must never appear in another tournament.
for (const key of ['ncaa102m', 'ncaa102j', 'uaap88j']) {
 load(key);
 assert.equal(evaluate('hasSourceArchive(DATA)'), false);
 const archive = evaluate('pageArchive(81)');
 assert(archive.includes('No archive content is available for this tournament yet.'));
 assert(!archive.includes('Open season'));
 assert(!archive.includes('Season 81'));
 // No fetch stub: this fails if unsupported tournaments attempt an archive request.
 evaluate('loadArchive(DATA)');
}
load('s81');
assert(evaluate('pageArchive(81)').includes('season=81'));
console.log('Verified league award menus, award history statistics, playoff layout, seed classifications and all five historical season pages.');
