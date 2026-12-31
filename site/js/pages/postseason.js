// Completed Final Four brackets, NCAA playoff rounds and Player of the Week.

// ---------- completed Final Four (past seasons) ----------

const gameById = (id) => DATA.games.find((g) => g.game_id === id);
const shortDate = (date) => date.replace(/, \d{4}$/, "");

function seriesGameList(ids) {
  return `<ol class="bk-games">${ids.map((id, i) => {
    const g = gameById(id);
    const aWon = g.score_a > g.score_b;
    const [w, hi, lo] = aWon ? [g.team_a, g.score_a, g.score_b] : [g.team_b, g.score_b, g.score_a];
    return `<li><a href="${href("game/" + id)}" title="View box score">
      <span>G${i + 1} · ${esc(shortDate(g.date))}</span><span><strong>${esc(w)}</strong> ${hi}–${lo}</span></a></li>`;
  }).join("")}</ol>`;
}

function resultMatch({ title, note, teams, winner, wins = null, games, seedOf = () => null, ttb = () => false }) {
  const rows = teams.map((team) => `
    <div class="bk-team ${team === winner ? "bk-won" : "bk-lost"}" data-team="${esc(team)}">
      ${seedOf(team) ? `<span class="bk-seed" title="Seed">${seedOf(team)}</span>` : ""}
      ${teamLogo(team)}<a class="bk-name" href="${href("team/" + team)}">${esc(teamName(team))}</a>
      ${ttb(team) ? '<span class="bk-ttb" title="Twice-to-beat advantage">2×</span>' : ""}
      ${wins ? `<span class="bk-wins" title="Games won">${wins[team]}</span>` : `<span class="bk-check">${icon("check")}</span>`}
    </div>`).join("");
  return `<div class="bk-match bk-decided">
    <div class="bk-head"><strong>${esc(title)}</strong>${note ? `<span>${esc(note)}</span>` : ""}</div>
    ${rows}${seriesGameList(games)}
  </div>`;
}

function awardStatLine(stats, fields) {
  return fields.filter(([key]) => Number.isFinite(stats?.[key]))
    .map(([key, label]) => `${num(stats[key])} ${label}`).join(" · ");
}

function finalsMvpCard(compact = false) {
  const fm = DATA.awards?.finals_mvp;
  if (!fm) return "";
  const a = fm.averages;
  const inner = `${icon("award")}${teamLogo(fm.team)}
    <div><span>Finals MVP</span><strong>${esc(fullName(fm))}${fsaBadge(fm)}</strong>
      ${a ? `<em>${awardStatLine(a, [["pts", "PTS"], ["reb", "REB"], ["ast", "AST"], ["blk", "BLK"]])} in ${a.gp} Finals game${a.gp === 1 ? "" : "s"}${a.source ? " · Published averages" : ""}</em>` : ""}</div>`;
  const cls = `bk-champion bk-fmvp${compact ? " bk-fmvp-compact" : ""}`;
  return fm.id
    ? `<a class="${cls}" data-team="${esc(fm.team)}" href="${href("player/" + encodeURIComponent(fm.id), "playoffs")}">${inner}</a>`
    : `<div class="${cls}" data-team="${esc(fm.team)}">${inner}</div>`;
}

function pagePlayoffs() {
  const P = DATA.playoffs;
  const seedOf = (t) => P.seeds.indexOf(t) + 1 || null;
  const col = (title, sub, body, cls = "") =>
    `<section class="bk-col${cls}"><header class="bk-col-head"><h3>${title}</h3><p>${sub}</p></header><div class="bk-col-body">${body}</div></section>`;

  const columns = [];
  columns.push(col("Final Four", "Top two seeds are twice-to-beat", P.semis.map((s) => {
    const [hi, lo] = s.teams;
    return resultMatch({
      title: `Semifinal · ${seedOf(hi)} vs. ${seedOf(lo)}`,
      note: `No. ${seedOf(hi)} needed one win, No. ${seedOf(lo)} needed two`,
      teams: s.teams, winner: s.winner, wins: s.wins, games: s.games, seedOf, ttb: (t) => t === hi && seedOf(t) <= 2,
    });
  }).join("")));
  const f = P.finals;
  columns.push(col("Finals", "Best-of-three", resultMatch({
    title: "Finals", note: `${teamName(P.champion)} won ${f.wins[P.champion]}–${f.wins[P.runner_up]}`,
    teams: f.teams, winner: f.winner, wins: f.wins, games: f.games, seedOf,
  })));
  columns.push(col("Champion", `${seasonName()}`, `
    <div class="bk-champion" data-team="${esc(P.champion)}">${icon("trophy")}${teamLogo(P.champion)}
      <div><span>${seasonName()} champion</span><strong>${esc(teamName(P.champion))}</strong></div></div>
    ${finalsMvpCard()}`, " bk-col-final"));

  const rows = DATA.games.filter((g) => g.stage === "playoffs").map((g) => {
    const aWin = g.score_a > g.score_b;
    return `<tr><td class="left">${g.date ? esc(g.date) : "?"}</td><td class="left">${esc(g.round || "")}</td>
      <td class="left">${teamScore(g.team_a, g.team_b, g.score_a, aWin, g.game_id)}</td>
      <td class="left">${teamScore(g.team_b, g.team_a, g.score_b, !aWin, g.game_id)}</td></tr>`;
  }).join("");

  return `
    <h1>${seasonName()} Final Four</h1>
    <p class="muted">${esc(teamName(P.champion))} beat ${esc(teamName(P.runner_up))} ${f.wins[P.champion]}–${f.wins[P.runner_up]} in the Finals.</p>
    <div class="bracket bracket-results" role="region" aria-label="Final Four bracket" tabindex="0"
      style="--bk-cols: ${columns.length}">${columns.join("")}</div>
    <p class="small muted bk-legend"><span class="bk-ttb">2×</span> Twice-to-beat: the higher seed advances with one win; the lower seed must win twice. Numbers on the right are games won.</p>
    <h2>Final Four games</h2>
    <div class="table-wrap" tabindex="0" role="region" aria-label="Final Four games"><table>
      <thead><tr><th class="left">Date</th><th class="left">Round</th><th class="left">Team A</th><th class="left">Team B</th></tr></thead>
      <tbody>${rows}</tbody></table></div>`;
}

// ---------- NCAA playoffs (play-in, quarterfinals, semifinals, Finals) ----------
// DATA.playoffs.rounds comes from season.json; unfinished series show live.

const RULE_NOTES = { single: "One game", ttb: "Twice-to-beat", bo3: "Best-of-three" };

function seriesTitle(s, byId) {
  const seeds = s.seeds || [];
  if (seeds.length === 2 && seeds.every(Boolean)) return `${seeds[0]} vs. ${seeds[1]}`;
  return s.teams.map((t) => t || "TBD").join(" vs. ");
}

function sourceLabel(src, byId) {
  if (!src) return "TBD";
  const [kind, id] = src.split(":");
  const from = byId[id];
  return `${kind === "W" ? "Winner" : "Loser"} · ${from ? seriesTitle(from, byId) : id}`;
}

function seriesCard(s, byId) {
  const decided = Boolean(s.winner);
  const seedOf = (i) => (s.seeds || [])[i];
  const ttbTeam = s.rule === "ttb" ? s.teams[0] : null;
  const wins = s.wins || {};
  let status;
  if (decided) {
    status = s.rule === "single" ? `${teamName(s.winner)} won` : `${teamName(s.winner)} won ${wins[s.winner]}–${wins[s.loser]}`;
  } else if (s.games.length) {
    const [a, b] = s.teams;
    status = wins[a] === wins[b] ? `Series tied ${wins[a]}–${wins[b]}${s.rule === "bo3" && wins[a] === 1 ? " · Game 3 next" : ""}`
      : `${teamName(wins[a] > wins[b] ? a : b)} leads ${Math.max(wins[a], wins[b])}–${Math.min(wins[a], wins[b])}`;
  } else {
    status = s.note || (s.teams.every(Boolean) ? "Not played yet" : "Waiting on earlier rounds");
  }
  const rows = s.teams.map((team, i) => {
    if (!team) {
      return `<div class="bk-team bk-tbd">${seedOf(i) ? `<span class="bk-seed">${esc(seedOf(i))}</span>` : ""}
        <span class="bk-tbd-label">${esc(sourceLabel(s.from?.[i], byId))}</span></div>`;
    }
    const state = !decided ? "" : team === s.winner ? " bk-won" : " bk-lost";
    return `<div class="bk-team${state}" data-team="${esc(team)}">
      ${seedOf(i) ? `<span class="bk-seed" title="Seed">${esc(seedOf(i))}</span>` : ""}
      ${teamLogo(team)}<a class="bk-name" href="${href("team/" + team)}">${esc(teamName(team))}</a>
      ${team === ttbTeam ? '<span class="bk-ttb" title="Twice-to-beat advantage">2×</span>' : ""}
      ${s.games.length ? `<span class="bk-wins" title="Games won">${wins[team] ?? 0}</span>` : ""}
    </div>`;
  }).join("");
  return `<div class="bk-match${decided ? " bk-decided" : ""}">
    <div class="bk-head"><strong>${esc(seriesTitle(s, byId))}</strong>
      <span>${esc(RULE_NOTES[s.rule] || "")} · ${esc(status)}${!decided && s.games.length ? '<span class="bk-live">Live</span>' : ""}</span></div>
    ${rows}${s.games.length ? seriesGameList(s.games) : ""}
  </div>`;
}

function pagePostseasonSummary() {
  return `<h1>${seasonName()} ${esc(playoffLabel())}</h1>
    ${DATA.meta.postseason_note ? `<p class="muted">${esc(DATA.meta.postseason_note)}</p>${officialAwards()}`
      : `<p class="muted">${DATA.meta.complete ? "Postseason records are unavailable in the current sources." : "The bracket appears once this season's playoffs are complete."}</p>`}`;
}

function pagePlayoffRounds() {
  const P = DATA.playoffs;
  const byId = Object.fromEntries(P.rounds.flatMap((r) => r.series.map((s) => [s.id, s])));
  const col = (title, sub, body, cls = "") =>
    `<section class="bk-col${cls}"><header class="bk-col-head"><h3>${esc(title)}</h3><p>${esc(sub)}</p></header><div class="bk-col-body">${body}</div></section>`;
  const third = P.rounds.find((r) => r.name === "Third place");
  const champ = P.champion
    ? `<div class="bk-champion" data-team="${esc(P.champion)}">${icon("trophy")}${teamLogo(P.champion)}
        <div><span>${seasonName()} champion</span><strong>${esc(teamName(P.champion))}</strong></div></div>${finalsMvpCard()}`
    : `<div class="bk-champion bk-champion-tbd">${icon("trophy")}<div><span>${seasonName()} champion</span><strong>To be decided</strong></div></div>`;
  // the champion and the third-place game sit in the Finals column, so the bracket stays narrow
  const columns = P.rounds.filter((r) => r !== third && r.name !== "Seeding playoffs").map((r) => {
    const finals = r.name === "Finals";
    return col(r.name === "Seeding playoffs" ? "Extra Games" : r.name, r.note, r.series.map((s) => seriesCard(s, byId)).join("") + (finals ? champ : "")
      + (finals && third ? `<h4 class="bk-subhead">Third place</h4>${third.series.map((s) => seriesCard(s, byId)).join("")}` : ""),
      finals ? " bk-col-final" : "");
  });

  const rows = DATA.games.filter((g) => g.stage === "playoffs").map((g) => {
    const aWin = g.score_a > g.score_b;
    return `<tr><td class="left">${g.date ? esc(g.date) : "?"}</td><td class="left">${esc(g.round || "")}</td>
      <td class="left">${teamScore(g.team_a, g.team_b, g.score_a, aWin, g.game_id)}</td>
      <td class="left">${teamScore(g.team_b, g.team_a, g.score_b, !aWin, g.game_id)}</td></tr>`;
  }).join("");
  const f = P.finals;
  const ttb = P.rounds.some((r) => r.series.some((s) => s.rule === "ttb"));
  return `
    <h1>${seasonName()} ${esc(playoffLabel())}</h1>
    <p class="muted">${DATA.meta.championship_note ? esc(DATA.meta.championship_note) : P.champion && f
      ? `${esc(teamName(P.champion))} beat ${esc(teamName(P.runner_up))} ${f.wins[P.champion]}–${f.wins[P.runner_up]} in the Finals.`
      : "The playoffs are still going. Series update as LiveStats posts each game."}</p>
    <div class="bracket bracket-results bracket-rounds" role="region" aria-label="${esc(playoffLabel())} bracket" tabindex="0"
      style="--bk-cols: ${columns.length}">${columns.join("")}</div>
    <p class="small muted bk-legend">${ttb ? '<span class="bk-ttb">2×</span> Twice-to-beat: that team advances with one win; its opponent must win twice. ' : ""}${P.rounds.some((r) => r.series.some((s) => /^[AB]\d/.test((s.seeds || [])[0] || ""))) ? "Seeds like A1 mean Group A, No. 1. " : ""}Numbers on the right are games won.</p>
    <h2>${esc(playoffLabel())} games</h2>
    <div class="table-wrap" tabindex="0" role="region" aria-label="${esc(playoffLabel())} games"><table>
      <thead><tr><th class="left">Date</th><th class="left">Round</th><th class="left">Team A</th><th class="left">Team B</th></tr></thead>
      <tbody>${rows || '<tr><td class="left muted" colspan="4">No playoff games yet.</td></tr>'}</tbody></table></div>`;
}

// ---------- Player of the Week (Collegiate Press Corps) ----------

function playersOfTheWeek() {
  const picks = DATA.player_of_the_week || [];
  if (!picks.length) return "";
  const wins = {};
  const keyOf = (w) => w.id || `${w.team}|${w.full_name}`;
  picks.forEach((w) => { if (w.full_name) wins[keyOf(w)] = (wins[keyOf(w)] || 0) + 1; });
  const cards = picks.map((w) => {
    const s = w.stats;
    if (!w.full_name) {
      return `<li class="pow-card pow-none">
        <div class="pow-week"><strong>${esc(w.week)}</strong>${w.dates ? `<span>${esc(w.dates)}</span>` : ""}</div>
        <div class="pow-player"><div><span class="muted">Not awarded this week</span></div></div></li>`;
    }
    const name = esc(playerLabel(w));
    const count = wins[keyOf(w)];
    return `<li class="pow-card" data-team="${esc(w.team)}">
      <div class="pow-week"><strong>${esc(w.week)}</strong>${w.dates ? `<span>${esc(w.dates)}</span>` : ""}</div>
      <div class="pow-player">
        ${teamLogo(w.team)}
        <div>
          ${w.id ? `<a href="${href("player/" + encodeURIComponent(w.id))}" title="${esc(fullName(w))}">${name}</a>` : name}${fsaBadge(w)}
          ${count > 1 ? `<span class="pow-count" title="Player of the Week ${count} times this season">×${count}</span>` : ""}
          <span class="pow-team">${esc(teamName(w.team))}</span>
        </div>
      </div>
      ${s ? `<div class="pow-stats">${s.gp} game${s.gp === 1 ? "" : "s"} (${s.wins}–${s.gp - s.wins}) · ${num(s.pts)} PTS · ${num(s.reb)} REB · ${num(s.ast)} AST · <strong>${rtNum(s.sp)} ${rtPlural()}</strong></div>` : ""}
    </li>`;
  }).join("");
  const source = DATA.player_of_the_week_source;
  return `<h2>Player of the Week · ${seasonName()}</h2>
    <p class="muted small">${DATA.meta.season >= 85 ? "Picked each week by the Collegiate Press Corps." : "The weekly award of the elimination rounds."}${DATA.meta.complete ? "" : " Updated as new weeks are announced."}
      ${picks.some((w) => w.stats) ? "Stats cover the games in each published week." : ""}
      ${source ? `<a class="icon-link" href="${esc(source)}" target="_blank" rel="noopener">Source${icon("external")}</a>` : ""}</p>
    <ol class="pow-grid">${cards}</ol>`;
}
