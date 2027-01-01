const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const dataPath = key => fs.existsSync('scripts/paths.py') ? require('./site-path.cjs').sitePath(key) : `site/data/${key}.json`;
const data = JSON.parse(fs.readFileSync(process.env.S82_DATA || dataPath('s82'), 'utf8'));
assert.equal(data.games.length, 61);
assert.equal(new Set(data.games.map(game => game.game_id)).size, 61);
assert.equal(Object.keys(data.box_scores).length, 61);
assert.equal((data.meta.missing_box_scores || []).length, 0);
assert.equal(data.meta.rules.sp_assist_steal_weight, 1);
// Complete, so built like Seasons 84-89 (not "limited"): full team stats and computed awards.
assert(!data.meta.limited && data.meta.box_score_archive);
assert.equal(data.stages.season.players.length, 128);
assert(data.stages.season.players.every(player => Object.keys(player.ranks).length > 0));
assert(data.stages.season.players.some(player => player.ranks.pts === 1));
assert(data.stages.season.teams.every(team => team.reb > 0 && team.off_rtg > 0));
assert.equal(data.stages.season.high_game_records.find(record => record.key === 'pts').leaders[0].value, 34);
assert.equal(data.stages.season.top_game_scores.length, 10);
assert(data.stages.season.player_records.find(record => record.key === 'pts').players.length > 0);
const expectedScores = [[95,82],[61,55],[70,52],[84,83],[69,85],[65,81],[69,81],[71,70],[83,82],[91,80],[89,88],[63,46],[74,87],[82,83],[80,79],[78,71],[66,55],[56,62],[68,61],[71,50],[82,74],[61,39],[68,85],[72,71],[92,77],[83,71],[72,78],[89,63],[80,74],[66,52],[61,85],[82,79],[85,79],[101,73],[80,74],[72,53],[78,75],[69,77],[58,72],[65,59],[65,55],[84,78],[88,76],[81,60],[84,50],[81,77],[77,80],[60,63],[80,79],[51,88],[80,74],[58,82],[71,68],[79,77],[89,63],[86,64],[81,71],[69,89],[68,65],[91,77],[79,86]];
let appearances = 0;
for (let id = 1; id <= 61; id++) {
  const game = data.games.find(game => game.game_id === id);
  assert.deepEqual([game.score_a, game.score_b], expectedScores[id-1]);
  const day = id <= 3 ? '04' : id <= 5 ? '07' : id <= 7 ? '08' : id <= 10 ? '11' : id <= 12 ? '14' : id <= 14 ? '15' : id <= 17 ? '18' : id <= 19 ? '21' : id <= 21 ? '22' : '25';
  const date = id <= 22 ? `Sep ${day}, 2019` : id <= 24 ? 'Sep 25, 2019' : id <= 26 ? 'Sep 28, 2019' : id <= 28 ? 'Sep 29, 2019' : id <= 30 ? 'Oct 05, 2019' : id <= 32 ? 'Oct 06, 2019' : id <= 35 ? 'Oct 09, 2019' : id <= 37 ? 'Oct 12, 2019' : id <= 39 ? 'Oct 13, 2019' : id <= 42 ? 'Oct 16, 2019' : id <= 44 ? 'Oct 19, 2019' : id <= 46 ? 'Oct 20, 2019' : id <= 49 ? 'Oct 23, 2019' : id <= 51 ? 'Oct 26, 2019' : id <= 53 ? 'Oct 27, 2019' : id <= 56 ? 'Oct 30, 2019' : ['Nov 06, 2019','Nov 10, 2019','Nov 13, 2019','Nov 16, 2019','Nov 20, 2019'][id-57];
  assert.equal(game.date, date);
  assert.equal(game.venue, id < 11 || [27,28,33,34,35,47,48,49,57,58,60].includes(id) ? 'Smart Araneta Coliseum' : (id >= 18 && id <= 21 || (id >= 43 && id <= 46 || id >= 50 && id <= 53)) ? 'Ynares Center, Antipolo' : 'Mall of Asia Arena');
  for (const [team, score] of [[game.team_a, game.score_a], [game.team_b, game.score_b]]) {
    const rows = data.box_scores[id][team];
    appearances += rows.length;
    assert(rows.every(player => !player.dnp && player.seconds > 0));
    assert.equal(rows.reduce((sum, player) => sum + player.pts, 0), score);
    assert.equal(rows.reduce((sum, player) => sum + player.seconds, 0), [4,13,14,32,33].includes(id) ? 13500 : id === 30 && team === 'ADMU' ? 11410 : id === 54 ? (team === 'UE' ? 9752 : 11588) : 12000);
    assert.equal(rows.reduce((sum, player) => sum + player.plus_minus, 0), id === 54 && team === 'NU' ? -6 : 5*(score - (team === game.team_a ? game.score_b : game.score_a)));
    for (const player of rows) {
      assert.equal(player.pts, 2*player.fg2m + 3*player.fg3m + player.ftm);
      if (id === 30 && team === 'ADMU' && player.player === 'P. Maagdenberg') {
        assert.equal(player.reb, 0); assert.equal(player.oreb, 1); assert.equal(player.dreb, null);
      } else assert.equal(player.reb, player.oreb + player.dreb);
      assert(Number.isInteger(player.blocks_received));
      assert.equal(player.source_ofd === null, id < 29);
      assert.equal(player.fouls_drawn, null);
    }
    assert.equal(data.box_score_details[id].quarters[team].reduce((sum, n) => sum + n, 0), score);
  }
}
assert.equal(appearances, 1519);
assert.equal(data.box_scores[13].UST.find(player => player.player === 'S. Chabi Yo').reb, 20);
assert.equal(data.box_scores[14].UP.find(player => player.player === 'K. Paras').pts, 20);
assert.equal(data.box_scores[15].UP.find(player => player.player === 'Ja. Gomez de Liano').fg3m, 5);
assert.equal(data.box_scores[20].ADMU.find(player => player.player === 'A. Kouame').blk, 7);
assert.equal(data.box_scores[22].NU.find(player => player.player === 'D. Ildefonso').pts, 20);
assert.equal(data.box_scores[21].FEU.find(player => player.player === 'B. Ebona').penalty_fouls, 1);
assert.equal(data.box_score_details[15].technical_fouls.NU, 2);
assert.equal(data.box_score_details[22].technical_fouls.NU, 3);
assert.equal(data.awards.mythical.find(player => player.team === 'UP').id, 'UP|K. Paras');
assert.equal(data.box_scores[11].UE.find(player => player.player === 'R. Suerte').pts, 31);
assert.equal(data.box_scores[4].ADU.find(player => player.player === 'L. Douanga').reb, 19);
assert.equal(data.box_scores[10].ADU.find(player => player.player === 'J. Ahanmisi').fg3m, 7);
assert.equal(data.logs['UE|H. Pagsanjan'].length, 13);
assert(data.logs['ADMU|Ma. Nieto'] && data.logs['ADMU|Mi. Nieto']);
assert(data.logs['UP|Ja. Gomez de Liano'] && data.logs['UP|Ju. Gomez de Liano']);
assert.deepEqual(data.stages.season.standings.map(row => [row.team,row.w,row.l]),
  [['ADMU',14,0],['UP',9,5],['FEU',8,6],['UST',8,6],['DLSU',7,7],['ADU',4,10],['UE',4,10],['NU',2,12]]);
assert.equal(data.playoffs.champion, 'ADMU');
assert.equal(data.awards.mythical.length, 5);

const context = vm.createContext({
  document: {addEventListener(){}, getElementById: () => ({innerHTML:'', addEventListener(){}})},
  location: {hash:'#/standings?season=82&stage=season'}, URL, URLSearchParams, fixture:data,
  seasons:JSON.parse(fs.readFileSync(process.env.S82_INDEX || 'site/data/seasons.json','utf8')),
});
const source = (process.env.S82_APP ? fs.readFileSync(process.env.S82_APP, 'utf8') : require('./site-path.cjs').appSource());
vm.runInContext(source.slice(0, source.indexOf('window.addEventListener("hashchange"')), context);
const run = code => vm.runInContext(code, context);
run('SEASONS=seasons; DATA=fixture; current=parseHash()');
for (let id = 1; id <= 61; id++) {
  const html = run(`pageGame('${id}')`);
  for (const label of ['Box Score','Quarter scoring','Printed team totals','Game analysis','Referees:']) assert(html.includes(label), `${id}: ${label}`);
  assert(!html.includes('undefined') && !html.includes('NaN'));
}
for (const id of [4,13,14,32,33]) assert(run(`pageGame('${id}')`).includes('OT1'));


for (const code of ['pageStandings()', 'pagePlayers()', 'pagePlayer("UE|R. Suerte")', 'pageTeam("UST")', 'pageAwards()', 'pagePlayoffRounds()']) {
  assert(run(code).length > 100, code);
}
const playerCard = run('pagePlayer("UE|R. Suerte")');
assert(playerCard.includes('id="player-name">Rey Suerte'));
for (const label of ['player-stat-summary', '17.6', 'Calculated SP', 'Averages by round', 'Game log', 'player-season-history', 'Stat Against Team']) assert(playerCard.includes(label), label);
const playerHistory = JSON.parse(run('JSON.stringify(playerHistoryRows("UE|R. Suerte", DATA.player_profiles["UE|R. Suerte"], [DATA]))'));
assert.equal(playerHistory.find(row => row.season === 82).pts, 17.6);
context.playerHistoryFixture = playerHistory;
const matchup = JSON.parse(run('JSON.stringify(playerMatchupModel(playerHistoryFixture, [DATA], {opponent:"DLSU",team:"",split:"all",seasonKey:"82"}))'));
assert.equal(matchup.games.length, 2);
assert.equal(matchup.career[0].averages.pts, 24);
const career = JSON.parse(run('JSON.stringify(playerCareerStats(playerHistoryFixture, [DATA], false))'));
assert.equal(career.totals.gp, 14);
assert.equal(career.totals.pts, 246);
assert(!playerCard.includes('Player stats need box scores'));
for (const code of ['pageLeaders()', 'pageRanking("pts")', 'pageRecords()']) {
  const html = run(code);
  assert(html.includes('R. Suerte') && !html.includes('uploaded games only'), code);
  assert(!html.includes('undefined') && !html.includes('NaN'), code);
}
assert(run('pageRecords()').includes('Single-game highs'));
assert(run('pageRecords()').includes('Top 10 Game Scores'));
assert(run('pageTeam("UST")').includes('Roster stats'));
assert(run('pageTeam("UST")').includes('R. Abando'));
const awards = run('pageAwards()');
assert(awards.includes('MVP race over time') && awards.includes('Statistical Points race'));
assert(awards.includes('badge-rookie') && awards.includes('Official winner'));
assert.deepEqual(JSON.parse(run('JSON.stringify(awardWinners(awardSet().mythical, awardRanking(awardSet().mythical)).map(p => p.id).sort())')),
  data.awards.mythical.map(p => p.id).sort());
// The rookie SP table keeps ineligible reviewed players visible with status tags, so the
// race leader is the top *eligible* rookie, not necessarily the top raw SP row.
assert.equal(run('awardRanking(awardSet().rookie).filter(p => awardEligibility(p.id, "roy")?.eligibility_status === "Eligible")[0].id'), data.awards.roy.id);
assert.equal(run('isRookie({ id: "UST|R. Abando" }) || isRookie({ id: "UP|K. Paras" })'), false);
assert(awards.includes('S. Chabi Yo') && awards.includes('M. Nonoy'));
assert(awards.includes('Official awards'));
assert.equal(run('playerDisplayName("ADMU|Ma. Nieto", "Ma. Nieto")'), 'Ma. Nieto');
assert.equal(run('playerDisplayName("ADMU|Mi. Nieto", "Mi. Nieto")'), 'Mi. Nieto');
assert.notEqual(run('playerDisplayName("UP|Ja. Gomez de Liano", "Ja. Gomez de Liano")'), run('playerDisplayName("UP|Ju. Gomez de Liano", "Ju. Gomez de Liano")'));
if (fs.existsSync('scripts/paths.py')) {
  const season = context.seasons.find(row => row.season === '82');
  assert.equal(season.summary.leaders.pts.name, 'Alex Diakhite');
  assert.equal(season.summary.stats_partial, false);
  const tile = run('hubSeasonTile(SEASONS.find(row => row.season === "82"))');
  assert(tile.includes('Box scores') && !tile.includes('Partial box scores'));
  const glance = run('seasonGlance()');
  assert(glance.includes('Alex Diakhite') && !glance.includes('uploaded'));
}
run('pf.qualified=true');
assert(run('pagePlayers()').includes('R. Suerte'));
run('pf.qualified=false; pf.q="Suerte"');
assert(run('pagePlayers()').includes('R. Suerte'));
assert(!run('pagePlayers()').includes('R. Abando'));
run('pf.q=""');

assert.equal(data.box_scores[25].DLSU.find(p => p.player === 'E. Serrano').pts, 29);
assert.equal(data.box_scores[26].FEU.find(p => p.player === 'P. Tchuente').reb, 19);
assert.equal(data.box_scores[31].DLSU.find(p => p.player === 'J. Baltazar').reb, 25);
assert.equal(data.stages.season.high_game_records.find(r => r.key === 'reb').leaders[0].value, 25);
assert.equal(data.box_scores[32].UP.find(p => p.player === 'K. Paras').stl, 6);
assert.equal(data.box_scores[33].NU.find(p => p.player === 'D. Ildefonso').pts, 27);
assert.equal(data.box_scores[32].FEU.find(p => p.player === 'K. Bayquin').player, 'K. Bayquin');
assert.equal(data.box_scores[30].UST.find(p => p.player === 'B. Bordeos').pts, 0);
assert.equal(data.box_score_details[32].totals.FEU.fta, 11);
assert.equal(data.box_scores[32].FEU.reduce((sum,p) => sum+p.fta,0), 9);
assert.equal(data.box_score_details[30].source_exceptions.length, 2);
assert.equal(data.box_score_details[32].source_exceptions.length, 1);
assert(run('pageGame("30")').includes('190:10'));
assert(run('pageGame("32")').includes('OFD'));
assert(run('pageGame("32")').includes('BLK REC'));
assert(!run('pageGame("28")').includes('<th scope="col" data-key="source_ofd"'));
for (const id of ['UE|L. Lorenzana','UST|B. Bordeos','DLSU|F. Escandor','DLSU|D. Lim','UST|J. Asuncion']) {
  const html = run(`pagePlayer('${id}')`);
  assert(html.includes('id="player-name">') && !html.includes('undefined') && !html.includes('NaN'));
}

assert.equal(data.box_scores[34].UST.length, 16);
assert.equal(data.box_scores[34].UE.length, 14);
assert.equal(data.box_scores[34].UST.find(p => p.player === 'Z. Huang').pts, 22);
assert.equal(data.box_scores[34].UST.find(p => p.player === 'Z. Huang').fg3m, 6);
assert.equal(data.box_scores[34].UE.find(p => p.player === 'J. Natividad').seconds, 82);
assert.equal(data.box_scores[35].ADMU.find(p => p.player === 'T. Ravena').pts, 23);
assert.equal(data.box_scores[36].ADU.find(p => p.player === 'J. Lastimosa').ast, 9);
assert.equal(data.stages.season.high_game_records.find(r => r.key === 'ast').leaders[0].value, 9);
assert.equal(data.box_scores[37].UE.find(p => p.player === 'A. Diakhite').reb, 20);
assert.equal(data.box_scores[37].UE.find(p => p.player === 'A. Diakhite').tov, 10);
assert.equal(data.box_scores[38].ADMU.find(p => p.player === 'A. Wong').fg3m, 4);
assert.equal(data.box_scores[39].FEU.find(p => p.player === 'R. Alforque').pts, 16);
assert.equal(data.box_scores[40].DLSU.find(p => p.player === 'J. Baltazar').pts, 23);
assert.equal(data.box_scores[41].ADMU.find(p => p.player === 'A. Kouame').oreb, 12);
assert.equal(data.box_score_details[41].totals.FEU.fta, 0);
assert.equal(data.box_scores[41].FEU.reduce((sum,p) => sum+p.fta,0), 3);
assert.equal(data.box_score_details[41].source_exceptions[0].field, 'fta');
assert(run('pageGame("41")').includes('3/0'));
assert.equal(data.box_scores[42].UP.find(p => p.player === 'D. Murrell').fg3m, 1);
assert(!data.logs['UP|D. Murrel']);
assert.equal(data.box_scores[43].NU.find(p => p.player === 'D. Ildefonso').pts, 27);
assert.equal(data.box_score_details[43].quarters.UST.reduce((sum,n) => sum+n,0), 88);
for (const p of data.stages.season.players) {
  const html = run(`pagePlayer('${p.id}')`);
  assert(html.includes('id="player-name">') && !html.includes('undefined') && !html.includes('NaN'), p.id);
}


for (const [gid, printed] of [[47,48],[48,49],[49,50],[50,50]]) {
  assert.equal(data.box_score_details[gid].printed_game_number, printed);
}
for (const gid of [47,48,49]) assert(run(`pageGame('${gid}')`).includes('printed as Game'));
assert.equal(data.box_scores[44].FEU.find(p => p.player === 'J. Tempra').pts, 2);
assert(!data.logs['FEU|J. Tempral']);
assert.equal(data.box_scores[44].DLSU.find(p => p.player === 'A. Melecio').penalty_fouls, 1);
assert.equal(data.box_scores[45].UE.find(p => p.player === 'N. Abanto').penalty_fouls, 2);
assert.equal(data.box_scores[46].UP.find(p => p.player === 'K. Paras').pts, 21);
assert.equal(data.box_scores[47].NU.find(p => p.player === 'J. Gallego').pts, 20);
assert.equal(data.box_scores[48].ADU.find(p => p.player === 'L. Douanga').reb, 22);
assert.equal(data.box_scores[49].DLSU.find(p => p.player === 'B. Bates').reb, 15);
assert.equal(data.box_scores[50].ADMU.find(p => p.player === 'T. Mallillin').pts, 4);
assert(!data.logs['ADMU|T. Mallilin']);
assert.equal(data.box_scores[51].ADU.find(p => p.player === 'J. Sabandal').pts, 18);
assert.equal(data.box_scores[52].UE.find(p => p.player === 'R. Suerte').stl, 5);
assert.equal(data.box_scores[53].UP.find(p => p.player === 'J. Manzo').ast, 8);
assert.equal(data.box_score_details[54].source_exceptions.length, 3);
assert(run('pageGame("54")').includes('162:32'));
assert(run('pageGame("54")').includes('193:08'));
assert.equal(data.box_scores[55].DLSU.find(p => p.player === 'J. Malonzo').pts, 34);
assert.equal(data.stages.season.high_game_records.find(r => r.key === 'pts').leaders[0].game_id, 55);
assert(run('pagePlayer("ADU|J. Capulong")').includes('JL Capulong'));


assert(['season', 'r1', 'r2', 'playoffs'].every(stage => !data.stages[stage].stats_coverage));  // no partial-coverage notice
assert(data.stages.r1.standings.every(row => row.gp === 7));
assert(data.stages.r2.standings.every(row => row.gp === 7));
assert(data.stages.season.standings.every(row => row.streak));
assert(data.stages.season.teams.every(row => Number.isFinite(row.reb)));
assert.equal(data.stages.playoffs.players.length, 49);
assert.equal(data.box_scores[56].ADMU.find(p => p.player === 'A. Kouame').pts, 20);
assert.equal(data.box_scores[57].UST.find(p => p.player === 'S. Chabi Yo').pts, 25);
assert.equal(data.box_scores[58].UST.find(p => p.player === 'R. Subido').ast, 12);
assert.equal(data.stages.playoffs.high_game_records.find(r => r.key === 'ast').leaders[0].value, 12);
assert.equal(data.box_scores[59].UST.find(p => p.player === 'S. Chabi Yo').reb, 16);
assert.equal(data.box_scores[60].ADMU.find(p => p.player === 'T. Ravena').pts, 32);
assert.equal(data.box_scores[61].ADMU.find(p => p.player === 'T. Ravena').pts, 17);
assert.equal(data.awards.finals_mvp.id, 'ADMU|T. Ravena');
assert.equal(data.awards.finals_mvp.averages.pts, 24.5);
assert.equal(data.box_score_details[60].printed_venue, 'MOA');
assert(run('pageGame("60")').includes('printed venue is MOA'));
assert(run('pageStandings()').includes('56 of 56 regular-season games have box scores'));
assert(!run('pageStandings()').includes('55 of 56'));
run('current.stage="playoffs"');
assert(run('pagePlayers()').includes('T. Ravena'));
assert(run('pagePlayer("ADMU|T. Ravena")').includes('Finals'));
assert(run('pageStandings()').includes('5 of 5 games have box scores'));
run('current.stage="season"');

context.fixture = JSON.parse(fs.readFileSync(dataPath('s84'),'utf8'));
run('DATA=fixture');
const s84 = run(`pagePlayer('${context.fixture.stages.season.players[0].id}')`);
assert(s84.includes('player-stat-summary'));
assert(s84.includes('56 of 56 regular-season games have box scores'));
assert(s84.includes('Game log'));

// Optional sheet details must not affect existing LiveStats game pages.
context.fixture = JSON.parse(fs.readFileSync(dataPath('s89'), 'utf8'));
run('DATA=fixture');
assert(run(`pageGame('${context.fixture.games[0].game_id}')`).includes('Box Score'));
console.log('Verified Season 82: 61 games, 122 team boxes, 1519 appearances, dates, OT, preserved standings/awards and rendered pages.');
