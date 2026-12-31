const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const read=n=>JSON.parse(fs.readFileSync(`site/data/s${n}.json`,'utf8'));
const context=vm.createContext({document:{addEventListener(){},getElementById:()=>({innerHTML:'',addEventListener(){}})},location:{hash:'#/head-to-head?season=75&stage=season'},URL,URLSearchParams});
const source=require('./site-path.cjs').appSource();
vm.runInContext(source.slice(0,source.indexOf('window.addEventListener("hashchange"')),context);
const run=code=>vm.runInContext(code,context);
// Season 77 now has box scores (like 76 and 79), so it no longer uses the published-scores caption
for(const season of [65,67,68,69,70,71,72,73,74,75,78]){
 const data=read(season);context.fixture=data;
 run('DATA=fixture; current=parseHash(); current.stage="season"');
 const games=data.games.filter(game=>game.stage==='r1'||game.stage==='r2');
 const participants=data.stages.season.standings.map(row=>row.team);
 const expected=participants.length*(participants.length-1);
 assert.equal(games.length,expected,`Season ${season}: elimination score count`);
 assert.equal(new Set(data.games.map(game=>game.game_id)).size,data.games.length);
 const records=run('headToHeadRecords("season")');
 assert.equal(records.size,expected);
 for(const row of data.stages.season.standings){
  let wins=0,losses=0;
  for(const opponent of participants.filter(code=>code!==row.team)){
   const result=records.get(`${row.team}/${opponent}`);
   assert.equal(result.w+result.l,2);
   const scores=games.filter(game=>[game.team_a,game.team_b].includes(row.team)&&[game.team_a,game.team_b].includes(opponent));
   assert.equal(scores.length,2);
   const scoreWins=scores.filter(game=>game.team_a===row.team?game.score_a>game.score_b:game.score_b>game.score_a).length;
   assert.equal(result.w,scoreWins,`Season ${season}: ${row.team}/${opponent}`);
   wins+=result.w;losses+=result.l;
  }
  assert.equal(wins,row.w,`Season ${season}: ${row.team} wins`);
  assert.equal(losses,row.l,`Season ${season}: ${row.team} losses`);
 }
 assert(run('pageHeadToHead()').includes(`${expected/2} of ${expected/2}`));
 assert(run('pageHeadToHead()').includes(`${expected} of ${expected}`));
 assert.equal(data.stages.season.teams.length,participants.length);
 for(const fn of ['pageStandings()','pageTeams()','pageTeam("FEU")','pageRecords()'])assert(run(fn).length>100);
}
for(const [season,scoreCount] of [[66,54]]){
 context.fixture=read(season);run('DATA=fixture;current.stage="season"');
 assert.equal(run('headToHeadRecords("season").size'),56);
 assert.equal(context.fixture.games.filter(game=>game.stage==='r1').length,scoreCount);
 assert(run('pageHeadToHead()').includes('28 of 28'));
}
for(const [season,scoreCount,pairCount] of [[57,16,13],[58,18,10],[59,18,10],[60,18,10],[61,18,9],[62,18,10],[63,20,16],[64,20,16]]){
 const data=read(season);context.fixture=data;run('DATA=fixture;current.stage="season"');
 const regular=data.games.filter(game=>game.stage==='r1');
 const standings=data.stages.season.standings;
 const ust=standings.find(row=>row.team==='UST');
 const logs=regular.filter(game=>game.team_a==='UST'||game.team_b==='UST');
 assert.equal(regular.length,scoreCount);
 assert.equal(logs.length,ust.gp,`Season ${season}: full UST elimination log`);
 assert.equal(logs.filter(game=>game.winner==='UST').length,ust.w);
 assert.equal(new Set(data.games.map(game=>game.game_id)).size,data.games.length);
 assert(regular.every(game=>game.score_a>1 && game.score_b>1 && game.date));
 const records=run('headToHeadRecords("season")');
 assert.equal(records.size,pairCount*2);
 for(const row of standings){
  let w=0,l=0;
  for(const other of standings.filter(other=>other.team!==row.team)){
   const record=records.get(`${row.team}/${other.team}`);
   if(!record)continue;
   assert.equal(record.w+record.l,2);
   const reverse=records.get(`${other.team}/${row.team}`);
   assert.equal(record.w,reverse.l);assert.equal(record.l,reverse.w);
   const scores=regular.filter(game=>[game.team_a,game.team_b].includes(row.team)&&[game.team_a,game.team_b].includes(other.team));
   if(scores.length===2)assert.equal(record.w,scores.filter(game=>game.winner===row.team).length);
   w+=record.w;l+=record.l;
  }
  assert(w<=row.w && l<=row.l,`Season ${season}: known records exceed ${row.team} standings`);
 }
 const html=run('pageHeadToHead()');
 assert(html.includes(`${pairCount} of ${standings.length*(standings.length-1)/2}`));
 assert(html.includes('Shown W–L'));
 assert(html.includes('Result unavailable'));
 assert(data.meta.sources.some(url=>url.includes('UST_Growling_Tigers')));
}
assert.equal(read(62).games.filter(game=>game.stage==='r1' && game.date==='09/04/99').length,0,'Exclude postponed game; import the completed replay');
assert.equal(read(62).games.filter(game=>game.stage==='r1' && game.date==='09/14/99').length,1);
assert.equal(read(59).official.head_to_head['FEU/UE'].l,2,'Binary rivalry entries establish records without fake 0–1 scores');
const correction=read(73).games.find(game=>game.source_note&&game.team_a==='UST'&&game.team_b==='FEU');
assert.equal(correction.score_a,67);assert.equal(correction.score_b,76);
console.log('Verified complete matrices including Season 69, Seasons 57–64 team logs and sourced rivalry records, coverage, postponed-game exclusion and the Season 73 correction.');
