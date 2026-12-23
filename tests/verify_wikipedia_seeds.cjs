const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const context=vm.createContext({document:{addEventListener(){},getElementById:()=>({innerHTML:'',addEventListener(){}})},location:{hash:'#/standings?season=82&stage=season'},URL,URLSearchParams});
const source=require('./site-path.cjs').appSource();
vm.runInContext(source.slice(0,source.indexOf('window.addEventListener("hashchange"')),context);
const run=code=>vm.runInContext(code,context);
for(const [season,expected] of [
 [82,['ADMU','UP','FEU','UST','DLSU','ADU','UE','NU']],
 [84,['ADMU','UP','DLSU','FEU','ADU','NU','UST','UE']],
 [85,['ADMU','UP','NU','ADU','DLSU','UE','FEU','UST']],
 [87,['DLSU','UP','UST','ADU','UE','FEU','NU','ADMU']]
]){
 const data=JSON.parse(fs.readFileSync(`site/data/s${season}.json`,'utf8'));
 const rows=data.stages.season.standings;
 assert.deepEqual(rows.map(row=>row.team),expected,`Season ${season}: official seed order`);
 assert.deepEqual(rows.map(row=>row.rank),[1,2,3,4,5,6,7,8]);
 for(const row of rows){
  const games=data.games.filter(game=>['r1','r2'].includes(game.stage)&&[game.team_a,game.team_b].includes(row.team));
  assert.equal(games.length,row.gp);assert.equal(games.filter(game=>game.team_a===row.team?game.score_a>game.score_b:game.score_b>game.score_a).length,row.w);
 }
 if(data.playoffs.seeds)assert.deepEqual(data.playoffs.seeds,expected.slice(0,4));
 context.fixture=data;run('DATA=fixture;current=parseHash();current.stage="season"');
 assert(run('pageStandings()').includes(data.meta.standings_source));
 assert(run('pageHeadToHead()').length>100);
}
console.log('Verified published seeds, elimination-only W-L totals, bracket seeds and rendered source links for Seasons 82, 84, 85 and 87.');
