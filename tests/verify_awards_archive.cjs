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
 // streaks need the real game order: only seasons with every elimination game dated (Seasons 80-82) show them
 const dated = context.fixture.games.filter(g => g.stage === 'r1' || g.stage === 'r2' || g.round === 'Regular Season').every(g => g.date);
 if(dated) assert(context.fixture.stages.season.standings.every(row => row.streak), `${key}: dated season has streaks`);
 else assert(context.fixture.stages.season.standings.every(row => row.streak === null), `${key}: undated season has no streaks`);
 if(['s80','s81','s82'].includes(key)) assert(context.fixture.meta.box_score_archive && Object.keys(context.fixture.box_scores).length >= 10, `${key}: box-score archive`);
 if(!dated) assert(/Elimination dates|Dates for the other/.test(context.fixture.meta.note));
 else assert(!/Elimination dates|Dates for the other/.test(context.fixture.meta.note), `${key}: note should not say dates are missing`);
 for(const fn of ['pageStandings()','pageAwards()','pageExtraGames()','pageTeams()','pagePlayers()']) assert(evaluate(fn).length>100,`${key}: ${fn}`);
 assert(evaluate('DATA.playoffs.rounds ? pagePlayoffRounds() : pagePlayoffs()').includes('champion'));
}
load('s76'); assert(evaluate('pageExtraGames()').includes('Battle for 2nd seed'));
load('s81'); assert(evaluate('pageExtraGames()').includes('Battle for 4th seed'));
// Sources page: every official sheet image exists, and each sheet's game links back to it.
const sheets = JSON.parse(fs.readFileSync(require('./site-path.cjs').sitePath('source-sheets'), 'utf8'));
context.sheets = sheets;
evaluate('sourceSheets = sheets');
const sourcesPage = evaluate('pageSources()');
assert.equal(sheets.length, 16);
for (const sheet of sheets) {
 for (const image of sheet.images) {
  assert(fs.existsSync(require('node:path').join(require('./site-path.cjs').site, image.file)), `missing image ${image.file}`);
  assert(sourcesPage.includes(image.file));
 }
 load('s' + sheet.season);
 const game = context.fixture.games.find((g) => g.game_id === sheet.game_id);
 assert.equal(game.source_sheets.length, sheet.images.length, `${sheet.season} game ${sheet.game_id}`);
 assert(evaluate(`pageGame("${sheet.game_id}")`).includes(sheet.images[0].file), `${sheet.season} game ${sheet.game_id}: box score links its sheet`);
}
console.log('Verified league award menus, award history statistics, playoff layout, seed classifications, all five historical season pages and the Sources page.');
