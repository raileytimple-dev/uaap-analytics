const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const context=vm.createContext({document:{addEventListener(){},getElementById:()=>({innerHTML:'',addEventListener(){}})},location:{hash:'#/standings?season=64&stage=r1'},URL,URLSearchParams});
const source=require('./site-path.cjs').appSource();
vm.runInContext(source.slice(0,source.indexOf('window.addEventListener("hashchange"')),context);
const run=code=>vm.runInContext(code,context);
context.list=JSON.parse(fs.readFileSync('site/data/seasons.json','utf8'));
run('SEASONS=list');
for(let season=57;season<=82;season++){
 assert(context.list.some(row=>row.season===String(season)),`Missing selector entry ${season}`);
 context.fixture=JSON.parse(fs.readFileSync(`site/data/s${season}.json`,'utf8'));
 context.location.hash=`#/standings?season=${season}&stage=r1`;
 run('DATA=fixture; current=parseHash()');
 const hasRounds=context.fixture.meta.stages.some(s=>s.id==='r1');
 assert.equal(run('current.stage'),hasRounds?'r1':'season');
 for(const fn of ['pageStandings()','pageTeams()','pageAwards()','pagePlayers()','pageLeaders()','pageRecords()','pageExtraGames()','pageHeadToHead()']){
  try {assert(run(fn).length>100)} catch(e){throw new Error(`Season ${season}: ${fn}: ${e.message}`)}
 }
 const html=run('pageStandings()');
 assert(html.includes('Standings'));
 assert(!html.includes('null'));
 if(season<=63){
  assert(html.includes('GP'));
  assert(html.includes('Qualification'));
  assert(!html.includes('OPP PPG'),'Partial historical score coverage must not produce empty scoring columns');
  assert(!html.includes('Streak'));
  assert(context.fixture.stages.season.standings.every(row=>row.gb!==null && row.gb!==undefined));
 }
 if(season===57){
  assert.deepEqual(context.fixture.stages.season.standings.map(row=>row.gb),['—','1','2','3','6','6','10']);
  assert.deepEqual(context.fixture.stages.season.standings.map(row=>row.table_points),[22,21,20,19,16,16,12]);
  assert(html.includes('Table Pts'));
  assert(html.includes('Twice-to-beat'));
  assert(html.includes('Twice-to-win'));
 }
 if(context.fixture.playoffs) {
  const bracket=run('DATA.playoffs.format === "rounds" ? pagePlayoffRounds() : pagePlayoffs()');
  assert(bracket.length>100);
  assert(!bracket.includes('undefined'),`Season ${season}: unresolved bracket result`);
  assert(!bracket.includes('No playoff games yet.'),`Season ${season}: missing historical games`);
  if(season<56) assert(!bracket.includes('<h3>Semifinals</h3>'));
  if(season>=57 && season<=78){
   assert(bracket.includes('Semifinals'));
   assert(bracket.includes('Finals'));
   const p=context.fixture.playoffs; // multi-round brackets, or the standard seeds/semis/finals shape
   const series=p.rounds?p.rounds.flatMap(round=>round.series)
     :[...p.seeding.map(g=>({winner:g.winner,games:[g.game_id]})),...p.semis,p.finals];
   assert(series.every(row=>row.winner && row.games.length));
   const ids=series.flatMap(row=>row.games);
   assert.equal(new Set(ids).size,context.fixture.games.filter(game=>game.stage==='extra'||game.stage==='playoffs').length);
  }
 }
 for(const game of context.fixture.games) assert(run(`pageGame('${game.game_id}')`).length>100);
 if([76,77,78].includes(season)) {
  assert.equal(context.fixture.games.filter(game=>game.stage==='playoffs').length,season===76?6:season===77?7:5);
  assert.equal(context.fixture.games.filter(game=>game.stage==='extra').length,season===76?1:season===77?2:0);
 }
 if(season===77){
  const extra=run('pageExtraGames()');
  assert(extra.includes('Battle for 2nd seed'));
  assert(extra.includes('Battle for 4th seed'));
 }
 if(context.fixture.stages.playoffs){
  run('current.stage="playoffs"');
  for(const fn of ['pageStandings()','pageTeams()','pageRecords()']) assert(run(fn).length>100);
  run('current.stage="season"');
 }
 run('awardHistoryArchive={seasons:[DATA],partial:false}');
 for(const key of ['mvp','roy','mythical','finals_mvp','champion']) assert(run(`pageAwardHistory('${key}')`).length>100);
}
console.log('Verified all 26 season selector entries, standings, teams, awards, navigation fallback and available Finals views.');
