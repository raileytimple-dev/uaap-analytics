// Team history: each league's records, highest- and lowest-scoring games, streaks and oddities, from
// data/team-history*.json (scripts/build_team_history.py). UAAP men's: the Final Four era (Season 57 on); UAAP juniors:
// Seasons 87-88; NCAA men's and juniors: Seasons 100-102. Records are the final elimination standings.

let teamHistory;       // the league on screen; the router sets both
let rosterContinuity;  // data/continuity*.json (scripts/build_continuity.py); the page still renders without it
let historyWinsThreshold = 10;
let historyContinuityPair = null;  // "88-89"; null = the latest pair

// Season 69 (no La Salle) carries the asterisk the owner asked for; Season 67's awarded title a dagger.
const HISTORY_MARKS = { 69: "*", 67: "†" };
const historyYear = (s) => {
  const start = s.season + (teamHistory.first_year ?? 1937);
  return `${start}–${String(start + 1).slice(2)}`;
};
// [57, 58, 59, 66] -> "57–59 and 66"
function historyNumberRanges(numbers) {
  const runs = [];
  for (const n of numbers) (runs.length && runs.at(-1).at(-1) === n - 1 ? runs.at(-1) : (runs.push([]), runs.at(-1))).push(n);
  const text = runs.map((r) => (r.length > 1 ? `${r[0]}–${r.at(-1)}` : String(r[0])));
  return text.length > 1 ? `${text.slice(0, -1).join(", ")} and ${text.at(-1)}` : text[0] || "";
}
const historyIsUaapMen = () => !teamHistory.slug;

function historySeason(s, { mark = true } = {}) {
  return `<a href="${href("standings", "season", s.key)}" title="${esc(`Season ${s.season} (${historyYear(s)}) standings`)}">S${s.season}</a>`
    + (mark && HISTORY_MARKS[s.season] === "*" ? '<sup class="history-mark" title="Seven teams; La Salle was suspended">*</sup>' : "");
}

function historyTeam(code, s) {
  const name = teamHistory.teams[code] || code;
  const season = s?.key || teamHistory.seasons.at(-1).key;
  return `<a class="team-label" data-team="${esc(code)}" href="${href("team/" + code, "season", season)}"
    title="${esc(name)}" aria-label="${esc(code + " · " + name)}">${teamLogo(code)}<span>${esc(code)}</span></a>`;
}

const historyRecord = (row) => `${row.w}–${row.l}`;
const historyRow = (s, team) => s.standings.find((r) => r.team === team);
const historyTitleMark = (s) => (s.finals && s.finals.played_winner !== s.champion
  ? '<sup class="history-mark" title="Awarded: La Salle won the series on the court">†</sup>' : "");

// Everything the page shows, computed once per load.
function historyFacts(H) {
  const seasons = H.seasons;
  const teams = new Map();
  const team = (code) => {
    if (!teams.has(code)) {
      teams.set(code, { team: code, seasons: 0, w: 0, l: 0, ff: 0, finals: 0, titles: 0, ttb: 0, ttbLost: 0, faced: 0,
        facedWon: 0, bye: 0, g: [[0, 0], [0, 0], [0, 0]], afterG1Win: [0, 0], afterG1Loss: [0, 0], seeds: {} });
    }
    return teams.get(code);
  };
  for (const s of seasons) {
    for (const row of s.standings) {
      const t = team(row.team);
      t.seasons++; t.w += row.w; t.l += row.l;
      if (row.playoffs) t.ff++;
    }
    // twice-to-beat series of the semifinals and, in the NCAA, the play-in and quarterfinals
    for (const x of [...s.semis, ...(s.early || [])]) {
      if (x.rule !== "ttb" || !x.winner) continue;
      const [hi, lo] = x.teams;
      team(hi).ttb++; team(lo).faced++;
      if (x.winner !== hi) { team(hi).ttbLost++; team(lo).facedWon++; }
    }
    const f = s.finals;
    if (!f) continue;  // still being played
    for (const code of f.teams) {
      const t = team(code);
      t.finals++;
      if (code === s.champion) t.titles++;
      if (!s.semis.some((x) => x.teams.includes(code))) t.bye++;  // stepladder No. 1: straight to the Finals
    }
    f.games.forEach((g, i) => {
      for (const code of f.teams) team(code).g[i][g.winner === code ? 0 : 1]++;
    });
    const g1 = f.games[0]?.winner;
    if (g1) {
      for (const code of f.teams) {
        const bucket = code === g1 ? team(code).afterG1Win : team(code).afterG1Loss;
        bucket[f.played_winner === code ? 0 : 1]++;
      }
    }
    const champ = historyRow(s, s.champion);
    team(s.champion).seeds[champ.seed] = (team(s.champion).seeds[champ.seed] || 0) + 1;
  }
  return { seasons, decided: seasons.filter((s) => s.finals), teams: [...teams.values()] };
}

// Longest runs of consecutive seasons where test(season, row) holds. A season a team did not play ends a run,
// except a suspension (La Salle, Season 69), which is skipped like the missing Season 83 and named in the card.
function historySeasonRuns(seasons, test) {
  const runs = [];
  const codes = [...new Set(seasons.flatMap((s) => s.standings.map((r) => r.team)))];
  for (const code of codes) {
    let run = null;
    seasons.forEach((s, i) => {
      if (s.suspended?.includes(code)) {
        if (run) run.skipped = [...(run.skipped || []), s];
        return;
      }
      const row = historyRow(s, code);
      if (row && test(s, row)) {
        run ||= { team: code, from: s, count: 0 };
        run.count++; run.to = s; run.active = i === seasons.length - 1;
      } else if (run) {
        runs.push(run); run = null;
      }
    });
    if (run) runs.push(run);
  }
  return runs.sort((a, b) => b.count - a.count || b.to.season - a.to.season);
}

// Longest winning and losing streaks over the seasons whose every elimination game is dated.
function historyGameRuns(H) {
  const order = Object.keys(H.streak_games).map(Number).sort((a, b) => a - b);
  const bySeason = new Map(H.seasons.map((s) => [s.season, s]));
  const runs = { won: [], lost: [] };
  const open = new Map();  // team -> {won, run}
  const close = (code) => {
    const o = open.get(code);
    if (o) runs[o.won ? "won" : "lost"].push(o.run);
    open.delete(code);
  };
  let previous = null;
  for (const season of order) {
    // A season in between with undated games (Season 78) ends every run; Season 83 was not held and does not.
    if (H.seasons.some((s) => s.season > previous && s.season < season) && previous) [...open.keys()].forEach(close);
    previous = season;
    for (const [a, b, winner, date] of H.streak_games[season]) {
      for (const code of [a, b]) {
        const won = winner === code;
        const o = open.get(code);
        if (!o || o.won !== won) {
          close(code);
          open.set(code, { won, run: { team: code, count: 0, from: { s: bySeason.get(season), date } } });
        }
        const run = open.get(code).run;
        run.count++; run.to = { s: bySeason.get(season), date };
      }
    }
  }
  const lastSeason = order.at(-1);
  for (const code of [...open.keys()]) {
    open.get(code).run.active = open.get(code).run.to.s.season === lastSeason;
    close(code);
  }
  const sort = (list) => list.sort((x, y) => y.count - x.count || y.to.date.localeCompare(x.to.date));
  return { seasons: order, won: sort(runs.won), lost: sort(runs.lost) };
}

function historyTopRuns(runs, limit = 5) {
  if (runs.length <= limit) return runs;
  const cut = runs[limit - 1].count;
  return runs.filter((r, i) => i < limit || r.count === cut).slice(0, limit + 3);
}

function historyRunCard(title, allRuns, unit, { dates = false } = {}) {
  const runs = allRuns.filter((r) => r.count > 1);  // one season is not a streak
  if (!runs.length) return "";
  const span = (r) => {
    if (dates) {
      const day = (d) => new Date(d + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" });
      return `${historySeason(r.from.s)} ${esc(day(r.from.date))} – ${historySeason(r.to.s)} ${esc(day(r.to.date))}`;
    }
    const skipped = (r.skipped || []).filter((s) => s.season < r.to.season);
    return (r.count === 1 ? historySeason(r.from) : `${historySeason(r.from)}–${historySeason(r.to)}`)
      + (skipped.length ? ` <span class="muted">(${skipped.map((s) => `not S${s.season}, suspended`).join("; ")})</span>` : "");
  };
  const rows = historyTopRuns(runs).map((r, i) => `<tr><td>${i + 1}</td><td class="left">${historyTeam(r.team, dates ? r.to.s : r.to)}</td>
    <td><strong>${r.count}</strong></td><td class="left">${span(r)}${r.active ? ' <span class="status-tag">Active</span>' : ""}</td></tr>`).join("");
  return `<section class="card leader-card"><h3>${esc(title)}</h3>
    <div class="table-wrap table-compact"><table><thead><tr><th>#</th><th class="left">Team</th><th>${esc(unit)}</th>
    <th class="left">${dates ? "From – to" : "Seasons"}</th></tr></thead><tbody>${rows}</tbody></table></div></section>`;
}

const historyPct = (w, l) => (w + l ? (w / (w + l)).toFixed(3).replace(/^0/, "") : "—");
const historyWL = ([w, l]) => `${w}–${l}`;

function historyAllTime(facts) {
  const cols = [
    { key: "team", label: "Team", left: true, sticky: true, render: (t) => historyTeam(t.team), sortValue: (t) => t.team },
    { key: "seasons", label: "Seasons" },
    { key: "w", label: "W" },
    { key: "l", label: "L" },
    { key: "pct", label: "Pct", value: (t) => t.w / (t.w + t.l), render: (t) => historyPct(t.w, t.l) },
    { key: "ff", label: "Final Four", title: historyIsUaapMen() ? "Final Four (or stepladder) appearances" : "Semifinal appearances" },
    { key: "finals", label: "Finals" },
    { key: "titles", label: "Titles", render: (t) => `<strong>${t.titles}</strong>` },
    { key: "conv", label: "FF → Finals", title: "Final Four appearances that reached the Finals",
      value: (t) => (t.ff ? t.finals / t.ff : -1), render: (t) => `${t.finals} of ${t.ff}` },
    { key: "fin", label: "Finals W–L", title: "Finals series won and lost (official results)",
      value: (t) => t.titles - (t.finals - t.titles), render: (t) => `${t.titles}–${t.finals - t.titles}` },
    { key: "ttb", label: "Twice-to-beat", title: "Playoff series with the twice-to-beat advantage" },
    { key: "ttbLost", label: "Lost it", title: "Twice-to-beat series lost (two straight losses)" },
    { key: "faced", label: "Faced it", title: "Series against a twice-to-beat team" },
    { key: "facedWon", label: "Beat it", title: "Series won against a twice-to-beat team (two straight wins)" },
  ];
  return table("history-all-time", cols, facts.teams, { defaultKey: "titles", scrollLabel: "All-time team records" });
}

// Lowest and highest combined scores without overtime, side by side: total, winner, score, loser, date.
function historyScoringDate(g) {
  if (!g.date) return `<span title="The exact date is not on file">${historyYear(g)}</span>`;
  return esc(new Date(g.date + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }));
}

function historyScoringPanel(kind, side) {
  const team = (g, code, won) => `<td class="scoring-team${won ? " is-winner" : ""}">${historyTeam(code, g)}</td>`;
  const rows = side.games.map((g) => `<tr>
    <td class="scoring-total">${g.total}</td>${team(g, g.winner, true)}
    <td class="scoring-score"><a href="${href("game/" + g.game_id, g.round ? "playoffs" : "season", g.key)}"
      aria-label="${esc(`${g.winner} ${g.score[0]}, ${g.loser} ${g.score[1]}. View game`)}">${g.score[0]}–${g.score[1]}</a></td>
    ${team(g, g.loser, false)}
    <td class="scoring-date">${historyScoringDate(g)}<span class="scoring-meta">${historySeason(g, { mark: false })}${
      g.round ? ` <span class="scoring-tag" title="Playoffs">${esc(g.round)}</span>` : ""}</span></td></tr>`).join("");
  return `<section class="card scoring-card is-${kind}">
    <table><caption class="sr-only">${kind === "lowest" ? "Lowest" : "Highest"}-scoring games by combined points</caption>
      <thead><tr><th scope="col">${kind === "lowest" ? "Lowest" : "Highest"}</th><th scope="col">Winner</th><th scope="col">Score</th>
        <th scope="col">Loser</th><th scope="col">Date</th></tr></thead>
      <tbody>${rows}</tbody></table>
    ${side.more ? `<p class="record-more muted small">+${side.more} more with ${side.games.at(-1).total}</p>` : ""}</section>`;
}

function historyScoring(facts, H) {
  const S = H.scoring;
  if (!S) return '<p class="muted">The scoring list could not be loaded.</p>';
  const { first, last } = S;
  const partial = facts.seasons.filter((s) => s.season >= first && s.win_loop.games_on_file < s.win_loop.games_total).map((s) => s.season);
  const top = S.overtime_high;
  return `<p class="scoring-scope">Combined points · No overtime · Eliminations and playoffs · Seasons ${first}–${last}</p>
    <div class="scoring-grid">${historyScoringPanel("lowest", S.lowest)}${historyScoringPanel("highest", S.highest)}</div>
    <p class="note">${S.counted.toLocaleString("en-US")} games decided in regulation; ${S.overtime} overtime games are left out, as are seeding games.
      ${top ? `The highest total with overtime is ${top.total}: ${esc(top.winner)}
      <a href="${href("game/" + top.game_id, top.round ? "playoffs" : "season", top.key)}">${top.score[0]}–${top.score[1]}</a> ${esc(top.loser)}
      (${historySeason(top, { mark: false })}${top.ot > 1 ? `, ${top.ot} overtimes` : ""}).` : ""}
      ${partial.length ? `Seasons ${historyNumberRanges(partial)} have only some of their scores on file, and games without a known date show the school year.` : ""}</p>`;
}

function historyChampionsBySeed(facts) {
  const cards = [1, 2, 3, 4].map((seed) => {
    const list = facts.decided.filter((s) => historyRow(s, s.champion).seed === seed);
    const items = list.map((s) => `<li>${historySeason(s)} ${historyTeam(s.champion, s)}${historyTitleMark(s)}
      <span class="muted">${historyRecord(historyRow(s, s.champion))}</span></li>`).join("");
    return `<section class="card history-seed-card"><h3>No. ${seed} seed <span class="muted">${list.length}</span></h3>
      ${items ? `<ul class="history-list">${items}</ul>` : '<p class="muted small">None yet.</p>'}</section>`;
  }).join("");
  return `<div class="history-seed-grid">${cards}</div>`;
}

function historyFinals(facts) {
  const { decided: seasons, teams } = facts;
  if (!seasons.length) return '<p class="muted">No Finals on file yet.</p>';
  const g1Won = seasons.filter((s) => s.finals.games[0].winner === s.finals.played_winner).length;
  const threes = seasons.filter((s) => s.finals.games.length === 3);
  const comebacks = seasons.filter((s) => s.finals.games[0].winner !== s.finals.played_winner);
  const series = seasons.slice().reverse().map((s) => {
    const f = s.finals;
    const loser = f.teams.find((t) => t !== s.champion);
    const games = f.games.map((g, i) => {
      const other = f.teams.find((t) => t !== g.winner);
      return `<a class="history-game" href="${href("game/" + g.game_id, "playoffs", s.key)}" title="View box score">G${i + 1}
        <strong>${esc(g.winner)}</strong> ${g.score[g.winner]}–${g.score[other]}</a>`;
    }).join(" ");
    const note = f.games[0].winner !== f.played_winner
      ? `<span class="status-tag">Won G1, lost G2 and G3: ${esc(f.games[0].winner)}</span>`
      : f.games.length === 2 ? '<span class="muted small">Sweep</span>' : '<span class="muted small">Game 3</span>';
    return { s, loser, games, note };
  });
  const rows = series.map(({ s, loser, games, note }) => `<tr><td class="left">${historySeason(s)}</td>
    <td class="left">${historyTeam(s.champion, s)}${historyTitleMark(s)} <span class="muted small">No. ${historyRow(s, s.champion).seed}</span></td>
    <td class="left">${historyTeam(loser, s)} <span class="muted small">No. ${historyRow(s, loser).seed}</span></td>
    <td class="left history-games">${games}</td><td class="left">${note}</td></tr>`).join("");
  const teamCols = [
    { key: "team", label: "Team", left: true, sticky: true, render: (t) => historyTeam(t.team), sortValue: (t) => t.team },
    { key: "finals", label: "Finals" },
    { key: "titles", label: "Won" },
    { key: "lost", label: "Lost", value: (t) => t.finals - t.titles, render: (t) => t.finals - t.titles },
    ...[0, 1, 2].map((i) => ({ key: "g" + (i + 1), label: `G${i + 1} W–L`, value: (t) => t.g[i][0] - t.g[i][1], render: (t) => historyWL(t.g[i]) })),
    { key: "afterWin", label: "Won G1 → series", title: "Series won–lost after winning Game 1 (as played)",
      value: (t) => t.afterG1Win[0], render: (t) => historyWL(t.afterG1Win) },
    { key: "afterLoss", label: "Lost G1 → series", title: "Series won–lost after losing Game 1 (as played)",
      value: (t) => t.afterG1Loss[0], render: (t) => historyWL(t.afterG1Loss) },
  ];
  const finalists = teams.filter((t) => t.finals);
  return `<p>The Game 1 winner won the Finals <strong>${g1Won} of ${seasons.length}</strong> times. ${threes.length === 1 ? "One series" : `${threes.length} Finals`} went to a
    Game 3; teams that won Game 1 and then lost Games 2 and 3: ${comebacks.map((s) => `${esc(s.finals.games[0].winner)} (${historySeason(s)})`).join(", ") || "none"}.</p>
    ${table("history-finals-teams", teamCols, finalists, { defaultKey: "finals", scrollLabel: "Finals records by team" })}
    <h3 class="ask-subhead">Every Finals</h3>
    <div class="table-wrap" tabindex="0" role="region" aria-label="Every Finals series"><table>
      <thead><tr><th class="left">Season</th><th class="left">Champion</th><th class="left">Runner-up</th><th class="left">Games</th><th class="left">Note</th></tr></thead>
      <tbody>${rows}</tbody></table></div>`;
}

function historyUpsets(facts) {
  const rounds = !historyIsUaapMen();
  const place = (s, x, i) => `No. ${x.seeds[i]}${x.labels ? ` (${x.labels[i]})` : ""} · ${historyRecord(historyRow(s, x.teams[i]))}`;
  const rows = facts.seasons.slice().reverse().flatMap((s) => [...s.semis.map((x) => ({ round: "Semifinals", ...x })), ...(s.early || [])]
    .filter((x) => x.rule === "ttb" && x.winner && x.winner !== x.teams[0]).map((x) => {
      const [hi, lo] = x.teams;
      const exit = historyRow(s, lo).exit;
      const then = lo === s.champion ? "Won the title" : s.finals?.teams.includes(lo) ? "Lost the Finals"
        : exit ? `Lost in the ${esc(exit.toLowerCase())}` : x.round !== "Semifinals" && s.finals ? "Lost in the semifinals" : "—";
      return `<tr><td class="left">${historySeason(s)}</td>${rounds ? `<td class="left">${esc(x.round)}</td>` : ""}
        <td class="left">${historyTeam(hi, s)} <span class="muted small">${place(s, x, 0)}</span></td>
        <td class="left">${historyTeam(lo, s)} <span class="muted small">${place(s, x, 1)}</span></td>
        <td class="left">${then}</td></tr>`;
    })).join("");
  const unbeaten = facts.decided.flatMap((s) => s.standings.filter((r) => r.l === 0).map((r) => {
    const f = s.finals;
    const finalsRecord = f.teams.includes(r.team)
      ? `${f.games.filter((g) => g.winner === r.team).length}–${f.games.filter((g) => g.winner !== r.team).length}` : "";
    const result = r.team === s.champion ? `Won the title, ${finalsRecord} in the Finals`
      : f.teams.includes(r.team) ? `Lost the Finals ${finalsRecord} to ${esc(s.champion)}` : "Did not reach the Finals";
    return `<tr><td class="left">${historySeason(s)}</td><td class="left">${historyTeam(r.team, s)}</td><td>${historyRecord(r)}</td>
      <td class="left">${result}</td></tr>`;
  })).join("");
  return `<h3 class="ask-subhead">Twice-to-beat teams that lost both games</h3>
    <div class="table-wrap" tabindex="0" role="region" aria-label="Twice-to-beat upsets"><table>
      <thead><tr><th class="left">Season</th>${rounds ? '<th class="left">Round</th>' : ""}<th class="left">Had the advantage</th><th class="left">Won the series</th><th class="left">Then</th></tr></thead>
      <tbody>${rows || `<tr><td class="left muted" colspan="${rounds ? 5 : 4}">None yet.</td></tr>`}</tbody></table></div>
    <h3 class="ask-subhead">Unbeaten in the eliminations</h3>
    ${!unbeaten ? '<p class="muted">No team has gone unbeaten in the seasons on file.</p>' : `<div class="table-wrap" tabindex="0" role="region" aria-label="Unbeaten elimination rounds"><table>
      <thead><tr><th class="left">Season</th><th class="left">Team</th><th>Record</th><th class="left">Postseason</th></tr></thead>
      <tbody>${unbeaten}</tbody></table></div>`}`;
}

// Seasons grouped by a count, largest first: "4 teams: S68 (FEU, DLSU, ADMU, UE)".
function historyGroups(groups, label) {
  return `<div class="table-wrap" tabindex="0" role="region" aria-label="${esc(label)}"><table>
    <thead><tr><th>${esc(label)}</th><th>Seasons</th><th class="left">Which</th></tr></thead><tbody>
    ${groups.map(([count, items]) => `<tr><td><strong>${esc(count)}</strong></td><td>${items.length}</td>
      <td class="left history-chips">${items.join(" ")}</td></tr>`).join("")}</tbody></table></div>`;
}

function historyOddities(facts) {
  const { seasons } = facts;
  const threshold = historyWinsThreshold;
  const byCount = new Map();
  for (const s of seasons) {
    const list = s.standings.filter((r) => r.w >= threshold);
    if (!byCount.has(list.length)) byCount.set(list.length, []);
    byCount.get(list.length).push(`<span class="history-chip">${historySeason(s)}${list.length
      ? ` <span class="muted">${list.map((r) => `${esc(r.team)} ${historyRecord(r)}`).join(", ")}</span>` : ""}</span>`);
  }
  const winGroups = [...byCount.entries()].sort((a, b) => b[0] - a[0])
    .map(([n, items]) => [`${n} team${n === 1 ? "" : "s"}`, items.reverse()]);
  const pills = [8, 9, 10, 11, 12].map((n) => `<button type="button" class="cat-pill${n === threshold ? " active" : ""}"
    data-history-wins="${n}" aria-pressed="${n === threshold}">${n}+ wins</button>`).join("");

  const missed = seasons.slice().reverse().flatMap((s) => s.standings.filter((r) => r.w >= r.l && !r.playoffs).map((r) => {
    const lost = s.seeding.find((x) => x.teams.includes(r.team) && x.winner !== r.team);
    return `<tr><td class="left">${historySeason(s)}</td><td class="left">${historyTeam(r.team, s)}</td><td>${historyRecord(r)}</td>
      <td>No. ${r.seed}</td><td class="left">${lost ? `Lost the playoff for No. 4 to ${esc(lost.winner)}`
        : r.exit ? `Lost in the ${esc(r.exit.toLowerCase())}` : "Finished outside the top four"}</td></tr>`;
  })).join("");
  const losing = seasons.slice().reverse().flatMap((s) => s.standings.filter((r) => r.w < r.l && r.playoffs).map((r) => {
    const result = r.team === s.champion ? "Won the title" : s.finals?.teams.includes(r.team) ? "Lost the Finals"
      : s.finals ? "Lost in the semifinals" : "Not decided on file";
    return `<tr><td class="left">${historySeason(s)}</td><td class="left">${historyTeam(r.team, s)}</td><td>${historyRecord(r)}</td>
      <td>No. ${r.seed}</td><td class="left">${result}</td></tr>`;
  })).join("");
  const winless = seasons.slice().reverse().flatMap((s) => s.standings.filter((r) => r.w === 0)
    .map((r) => `<span class="history-chip">${historySeason(s)} ${historyTeam(r.team, s)} <span class="muted">${historyRecord(r)}</span></span>`));

  const byMin = new Map();
  for (const s of seasons) {
    const fewest = Math.min(...s.standings.map((r) => r.w));
    const last = s.standings.filter((r) => r.w === fewest).map((r) => `${esc(r.team)} ${historyRecord(r)}`).join(", ");
    if (!byMin.has(fewest)) byMin.set(fewest, []);
    byMin.get(fewest).push(`<span class="history-chip">${historySeason(s)} <span class="muted">${last}</span></span>`);
  }
  const minGroups = [...byMin.entries()].sort((a, b) => b[0] - a[0])
    .map(([n, items]) => [n ? `${n}+` : "0 (a winless team)", items.reverse()]);

  return `<h3 class="ask-subhead">Seasons by number of teams with ${threshold}+ wins</h3>
    <div class="cat-pills" role="group" aria-label="Win threshold">${pills}</div>
    ${historyGroups(winGroups, `Teams with ${threshold}+ wins`)}
    <h3 class="ask-subhead">.500 or better, no Final Four</h3>
    <div class="table-wrap" tabindex="0" role="region" aria-label=".500 or better teams that missed the Final Four"><table>
      <thead><tr><th class="left">Season</th><th class="left">Team</th><th>Record</th><th>Finish</th><th class="left">How</th></tr></thead>
      <tbody>${missed || '<tr><td class="left muted" colspan="5">None.</td></tr>'}</tbody></table></div>
    <h3 class="ask-subhead">Losing record, in the Final Four</h3>
    <div class="table-wrap" tabindex="0" role="region" aria-label="Final Four teams with a losing record"><table>
      <thead><tr><th class="left">Season</th><th class="left">Team</th><th>Record</th><th>Seed</th><th class="left">Result</th></tr></thead>
      <tbody>${losing || '<tr><td class="left muted" colspan="5">None.</td></tr>'}</tbody></table></div>
    <h3 class="ask-subhead">Every team won at least…</h3>
    <p class="note">The fewest wins by any team that season, and who had them.</p>
    ${historyGroups(minGroups, "Every team won")}
    <h3 class="ask-subhead">Winless seasons</h3>
    ${winless.length ? `<p class="history-chips">${winless.join(" ")}</p>` : '<p class="muted">None in the seasons on file.</p>'}`;
}

function historyStreaks(facts, H) {
  const { seasons } = facts;
  const inFinals = (s, r) => Boolean(s.finals?.teams.includes(r.team));
  const top2 = (s, r) => [...s.semis, ...(s.early || [])].some((x) => x.rule === "ttb" && x.teams[0] === r.team)
    || (inFinals(s, r) && !s.semis.some((x) => x.teams.includes(r.team)));
  const cards = [
    ["Final Four in a row", (s, r) => r.playoffs],
    ["Missed the Final Four in a row", (s, r) => !r.playoffs],
    ["Finals in a row", inFinals],
    ["Titles in a row", (s, r) => s.champion === r.team],
    ["Final Four but no Finals, in a row", (s, r) => Boolean(s.finals) && r.playoffs && !inFinals(s, r)],
    [historyIsUaapMen() ? "Twice-to-beat (or a Finals bye) in a row" : "Twice-to-beat in a row", top2],
    ["Winning record in a row", (s, r) => r.w > r.l],
    ["Losing record in a row", (s, r) => r.w < r.l],
    [".500 or better in a row", (s, r) => r.w >= r.l],
    [".500 or worse in a row", (s, r) => r.w <= r.l],
    ["8+ wins in a row", (s, r) => r.w >= 8],
    ["10+ wins in a row", (s, r) => r.w >= 10],
  ].map(([title, test]) => historyRunCard(title, historySeasonRuns(seasons, test), "Seasons")).join("");
  const games = historyGameRuns(H);
  return `${cards ? `<div class="leader-grid">${cards}</div>` : '<p class="muted">No season streaks yet.</p>'}
    <h3 class="ask-subhead">Winning and losing streaks, game by game</h3>
    <p class="note">Elimination games in date order across Seasons ${games.seasons[0]}–${games.seasons.at(-1)}, ${historyIsUaapMen() ? `the seasons whose
      every game is dated (Season 83 was not held; Season 78 has undated games and ends every streak)` : "every season on file"}. Playoff and seeding games are left out.</p>
    <div class="leader-grid">${historyRunCard("Longest winning streaks", games.won, "Wins", { dates: true })}
      ${historyRunCard("Longest losing streaks", games.lost, "Losses", { dates: true })}</div>`;
}

// ---- Win loops: every team beat the next and the last beat the first ----
function historyLoopChain(s, links) {
  const sentence = links.map((l, i) => (i ? `who beat ${l.loser}` : `${l.winner} beat ${l.loser}`)).join(", ");
  const parts = links.map((l) => `${historyTeam(l.winner, s)}<span class="loop-link" title="${esc(`${l.winner} beat ${l.loser} ${l.score} (${l.stage})`)}">
      <span class="loop-arrow" aria-hidden="true">→</span><span class="loop-score">${esc(l.score)}</span></span>`).join("");
  return `<div class="loop-chain" role="img" aria-label="${esc(sentence + ".")}">${parts}${historyTeam(links[0].winner, s)}</div>
    <p class="loop-sentence">${esc(sentence)}.</p>`;
}

function historyWinLoops(facts) {
  const cards = [...facts.seasons].reverse().map((s) => {
    const w = s.win_loop;
    if (!w) return "";
    const head = `<h3>${historySeason(s)} <span class="muted">${historyYear(s)}</span></h3>`;
    if (w.loop) {
      return `<section class="card loop-card">${head}${historyLoopChain(s, w.loop)}
        <p class="note">One of ${w.count} possible loop${w.count === 1 ? "" : "s"} this season, starting with ${s.champion ? "the champion" : "the No. 1 team"}${
          w.games_on_file < w.games_total ? ` (from ${w.games_on_file} of ${w.games_total} elimination games on file)` : ""}.</p></section>`;
    }
    const closest = w.closest?.loop?.length
      ? `<p class="note">Closest: a ${w.closest.loop.length}-team loop without ${w.closest.missing.join(", ")}.</p>${historyLoopChain(s, w.closest.loop)}` : "";
    return `<section class="card loop-card is-broken">${head}
      <p class="loop-reason"><strong>No loop.</strong> ${w.reasons.map(esc).join(" ")}</p>${closest}</section>`;
  }).join("");
  const made = facts.seasons.filter((s) => s.win_loop?.loop).length;
  return `<p class="note">A win loop runs through every team: each beat the next, and the last beat the first (eliminations, Final Four
      and Finals; seeding games left out). ${made} of ${facts.seasons.length} seasons ${made === 1 ? "has" : "have"} one. Under each arrow is the score of that win.</p>
    <div class="loop-grid">${cards}</div>`;
}

// ---- Roster continuity ----
const continuityPct = (n) => (n == null ? "—" : `${n.toFixed(1)}%`);
const continuityRecord = (r) => (r ? `${r.w}–${r.l}` : "—");
const continuitySeason = (n) => rosterContinuity.keys?.[n] || String(n);
const continuityFinalFour = (r) => r.record_to.final_four ?? r.record_to.rank <= 4;
const continuityLeague = () => (teamHistory.slug?.startsWith("-ncaa") ? "NCAA" : "UAAP");
const continuityKey = (t) => `${t.from}-${t.to}`;

function continuityPlayer(p, extra = "") {
  return `<a href="${href("player/" + encodeURIComponent(p.id), "season", continuitySeason(p.season))}" title="${esc(p.name)}">${esc(p.short)}</a>${extra}`;
}

// How a newcomer arrived, and where a departed player went, as short tags.
function continuityHow(p) {
  if (p.how === "rookie") return ' <span class="status-tag" title="Rookie">R</span>';
  if (p.how === "transfer") return ` <span class="muted">from ${esc(p.from)}</span>`;
  if (p.how === "returning") return ` <span class="muted">back (last S${p.last_season})</span>`;
  return "";
}
const continuityTo = (p) => (p.to ? ` <span class="muted">→ ${esc(p.to)} (S${p.to_season})</span>` : "");

// Every team-season pair, with the second season's result: the basis of the summary tables.
function continuityRows(C) {
  return C.transitions.flatMap((t) => t.teams.filter((x) => x.record_from && x.record_to).map((x) => ({ ...x, from: t.from, to: t.to })));
}

function continuityBuckets(rows) {
  const buckets = [["70% or more", (v) => v >= 70], ["50% to 70%", (v) => v >= 50 && v < 70], ["Under 50%", (v) => v < 50]];
  const body = buckets.map(([label, test]) => {
    const list = rows.filter((r) => test(r.returning_min_pct));
    const mean = (f) => (list.length ? (list.reduce((t, r) => t + f(r), 0) / list.length) : 0);
    if (!list.length) return "";
    const change = mean((r) => r.record_to.w - r.record_from.w);
    return `<tr><td class="left"><strong>${label}</strong></td><td>${list.length}</td><td>${mean((r) => r.record_to.w).toFixed(1)}</td>
      <td>${change > 0 ? "+" : ""}${change.toFixed(1)}</td><td>${list.filter(continuityFinalFour).length}</td>
      <td>${list.filter((r) => r.record_to.champion).length}</td></tr>`;
  }).join("");
  return `<div class="table-wrap table-compact"><table><thead><tr><th class="left">Minutes back</th><th title="Team-seasons">Teams</th>
    <th title="Average elimination wins in the new season">Wins</th><th title="Average change in wins from the season before">Change</th>
    <th title="${historyIsUaapMen() ? "Top four in the eliminations" : "Reached the semifinals"}">Final Four</th><th>Titles</th></tr></thead><tbody>${body}</tbody></table></div>`;
}

function continuityByTeam(rows) {
  const teams = [...new Set(rows.map((r) => r.team))].map((team) => {
    const list = rows.filter((r) => r.team === team);
    const mean = (f) => list.reduce((t, r) => t + f(r), 0) / list.length;
    return { team, n: list.length, stayed: mean((r) => r.stayed_pct), minutes: mean((r) => r.returning_min_pct),
      wins: mean((r) => r.record_to.w), ff: list.filter(continuityFinalFour).length,
      titles: list.filter((r) => r.record_to.champion).length };
  });
  const cols = [
    { key: "team", label: "Team", left: true, render: (t) => historyTeam(t.team), sortValue: (t) => t.team },
    { key: "stayed", label: "Players back", title: "Average share of last season's players who stayed", render: (t) => continuityPct(t.stayed) },
    { key: "minutes", label: "Minutes back", title: "Average share of last season's regular-season minutes that came back", render: (t) => continuityPct(t.minutes) },
    { key: "wins", label: "Wins", title: "Average elimination wins in the new season", render: (t) => t.wins.toFixed(1) },
    { key: "ff", label: "Final Four", title: "Final Four appearances in the new seasons" },
    { key: "titles", label: "Titles" },
  ];
  return table("history-continuity-teams", cols, teams, { defaultKey: "minutes", compact: true, scrollLabel: "Continuity by team" });
}

function continuityPairTable(t) {
  const cols = [
    { key: "team", label: "Team", left: true, render: (x) => historyTeam(x.team), sortValue: (x) => x.team },
    { key: "minutes", label: "Minutes back", title: `Share of S${t.from} elimination minutes played by players who stayed`,
      value: (x) => x.returning_min_pct, render: (x) => `<strong>${continuityPct(x.returning_min_pct)}</strong>` },
    { key: "stayed", label: "Stayed", value: (x) => x.stayed.length,
      render: (x) => `${x.stayed.length} <span class="muted">of ${x.roster_from} · ${continuityPct(x.stayed_pct)}</span>` },
    { key: "departed", label: "Departed", value: (x) => x.departed.length,
      render: (x) => { const moved = x.departed.filter((p) => p.to).length;
        return `${x.departed.length}${moved ? ` <span class="muted">(${moved} to ${continuityLeague()} teams)</span>` : ""}`; } },
    { key: "added", label: "Added", value: (x) => x.added.length,
      render: (x) => { const r = x.added.filter((p) => p.how === "rookie").length, tr = x.added.filter((p) => p.how === "transfer").length;
        const bits = [r && `${r} R`, tr && `${tr} transfer${tr > 1 ? "s" : ""}`].filter(Boolean);
        return `${x.added.length} <span class="muted">· ${continuityPct(x.added_pct)}${bits.length ? ` · ${bits.join(", ")}` : ""}</span>`; } },
    { key: "record", label: `S${t.from} → S${t.to}`, value: (x) => x.record_to?.w ?? -1,
      render: (x) => `${continuityRecord(x.record_from)} → <strong>${continuityRecord(x.record_to)}</strong>${x.record_to?.champion ? ' <span class="status-tag">Champion</span>' : ""}` },
  ];
  return table(`history-continuity-${continuityKey(t)}`, cols, t.teams, { defaultKey: "minutes", compact: true,
    scrollLabel: `Roster continuity, Season ${t.from} to Season ${t.to}` });
}

function continuityPeople(t) {
  return `<div class="continuity-teams">${[...t.teams].sort((a, b) => b.returning_min_pct - a.returning_min_pct).map((x) => {
    const list = (title, people, extra) => `<div><h4>${title} <span class="muted">${people.length}</span></h4>
      <p>${people.map((p) => continuityPlayer(p, extra(p))).join(", ") || '<span class="muted">None</span>'}</p></div>`;
    return `<details class="card continuity-team">
      <summary>${historyTeam(x.team)} <span class="muted">${continuityPct(x.returning_min_pct)} of minutes back</span></summary>
      ${list("Stayed", x.stayed, (p) => ` <span class="muted">${Math.round(p.min_before)} min</span>`)}
      ${list("Departed", x.departed, continuityTo)}
      ${list("Added", x.added, continuityHow)}
    </details>`;
  }).join("")}</div>`;
}

function historyContinuity() {
  const C = rosterContinuity;
  if (!C?.transitions.length) return '<p class="muted">The roster continuity data could not be loaded.</p>';
  const pairs = C.transitions;
  const selected = pairs.find((t) => continuityKey(t) === historyContinuityPair) || pairs.at(-1);
  const rows = continuityRows(C);
  const low = rows.filter((r) => r.record_to.champion).sort((a, b) => a.returning_min_pct - b.returning_min_pct)[0];
  const pills = pairs.map((t) => `<button type="button" class="cat-pill${t === selected ? " active" : ""}" data-continuity-pair="${continuityKey(t)}"
    aria-pressed="${t === selected}">S${t.from} → S${t.to}</button>`).join("");
  return `<p class="note">How much of each roster carried over, Seasons ${C.seasons[0]}–${C.seasons.at(-1)} (the seasons with every box score).
      A roster is every player with minutes that season. <strong>Minutes back</strong> is the share of last season's regular-season
      minutes played by players who stayed. Departed players who later played for another ${continuityLeague()} team are marked with that team; newcomers
      are rookies (R), transfers from another ${continuityLeague()} team, players coming back to the team, or others new to the box scores (transfers from
      outside this league and players back from before Season ${C.seasons[0]}).</p>
    <h3 class="ask-subhead">Does continuity win?</h3>
    ${continuityBuckets(rows)}
    <p class="note">${rows.length} team-seasons. ${low && low.returning_min_pct < 50 ? `The exception: ${historyTeam(low.team)} won Season ${low.to} with only
      ${continuityPct(low.returning_min_pct)} of its minutes back${low.to - low.from > 1 ? " (two years apart; Season 83 was not held)" : ""}.` : ""}</p>
    <h3 class="ask-subhead">By team</h3>
    ${continuityByTeam(rows)}
    <h3 class="ask-subhead">Season to season</h3>
    <div class="cat-pills" role="group" aria-label="Season pair">${pills}</div>
    ${selected.gap ? `<p class="note">${esc(selected.gap)}: these rosters are two years apart.</p>` : ""}
    ${continuityPairTable(selected)}
    <h3 class="ask-subhead">Who stayed, left and joined</h3>
    ${continuityPeople(selected)}`;
}

function historyIntro(facts) {
  const first = facts.seasons[0], last = facts.seasons.at(-1);
  if (historyIsUaapMen()) {
    return `UAAP men's basketball in the Final Four era: Season ${first.season} (${historyYear(first)}) to Season ${last.season}
      (${historyYear(last)}), ${facts.seasons.length} seasons. Records are the final elimination standings; the Final Four counts the four
      playoff teams of the stepladder seasons (Seasons 70 and 82) too.`;
  }
  const grouped = facts.seasons.filter((s) => s.groups).map((s) => s.season);
  return `${esc(teamHistory.league)} basketball, Season ${first.season} (${historyYear(first)}) to Season ${last.season} (${historyYear(last)}):
    the ${facts.seasons.length} seasons on file. Records are the elimination standings, and the Final Four is the semifinals.${grouped.length
      ? ` Seasons ${grouped.join(" and ")} had two groups, a play-in and quarterfinals; a team's number is its place among all ten teams,
        with its group seed (A1, B2) beside it.` : ""}`;
}

function pageHistory() {
  if (!teamHistory) return '<h1>Team history</h1><p class="muted">The team history could not be loaded.</p>';
  const facts = historyFacts(teamHistory);
  const notes = facts.seasons.filter((s) => s.note)
    .map((s) => `<p class="limited-note">${HISTORY_MARKS[s.season] ? `<strong>${HISTORY_MARKS[s.season]}</strong> ` : ""}${historySeason(s, { mark: false })}: ${esc(s.note)}</p>`).join("")
    + facts.seasons.filter((s) => !s.finals).map((s) => `<p class="limited-note">${historySeason(s)} has no champion on file yet: its eliminations count
      here, its Finals and title do not.</p>`).join("");
  return `<h1>Team history <span class="league-tag">${esc(teamHistory.league || "UAAP Men's")}</span></h1>
    <p class="muted">${historyIntro(facts)}</p>
    <nav class="cat-pills" aria-label="On this page">
      <a class="cat-pill" href="#history-all-time">All-time</a><a class="cat-pill" href="#history-scoring">Lowest and highest scoring</a>
      <a class="cat-pill" href="#history-seeds">Champions by seed</a>
      <a class="cat-pill" href="#history-finals">Finals</a><a class="cat-pill" href="#history-upsets">Twice-to-beat</a>
      <a class="cat-pill" href="#history-oddities">Lucky and unlucky</a><a class="cat-pill" href="#history-streaks">Streaks</a>
      <a class="cat-pill" href="#history-loops">Win loops</a><a class="cat-pill" href="#history-continuity">Roster continuity</a></nav>
    <h2 id="history-all-time">All-time records</h2>
    ${historyAllTime(facts)}
    <h2 id="history-scoring">Lowest and highest scoring games</h2>
    ${historyScoring(facts, teamHistory)}
    <h2 id="history-seeds">Champions by seed</h2>
    ${historyChampionsBySeed(facts)}
    <h2 id="history-finals">Finals</h2>
    ${historyFinals(facts)}
    <h2 id="history-upsets">Twice-to-beat upsets and unbeaten teams</h2>
    ${historyUpsets(facts)}
    <h2 id="history-oddities">Lucky and unlucky seasons</h2>
    ${historyOddities(facts)}
    <h2 id="history-streaks">Streaks</h2>
    ${historyStreaks(facts, teamHistory)}
    <h2 id="history-loops">Win loops</h2>
    ${historyWinLoops(facts)}
    <h2 id="history-continuity">Roster continuity</h2>
    ${historyContinuity()}
    ${notes}`;
}

app.addEventListener("click", (e) => {
  const pill = e.target.closest("[data-history-wins]");
  if (pill) {
    historyWinsThreshold = Number(pill.dataset.historyWins);
    render();
    app.querySelector(`[data-history-wins="${historyWinsThreshold}"]`)?.focus({ preventScroll: true });
    return;
  }
  const pair = e.target.closest("[data-continuity-pair]");
  if (pair) {
    historyContinuityPair = pair.dataset.continuityPair;
    render();
    app.querySelector(`[data-continuity-pair="${historyContinuityPair}"]`)?.focus({ preventScroll: true });
    return;
  }
  const jump = e.target.closest('a[href^="#history-"]');
  if (jump) {  // in-page links: the router owns the hash, so scroll instead of navigating
    e.preventDefault();
    document.getElementById(jump.getAttribute("href").slice(1))?.scrollIntoView({ behavior: "smooth", block: "start" });
  }
});
