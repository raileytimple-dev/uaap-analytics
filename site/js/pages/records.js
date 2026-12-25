// Season records: single-game highs and team records.

// ---------- records ----------

function pageRecordsLimited() {
  const stage = current.stage;
  const games = DATA.games.filter((g) => gameInStage(g, stage));
  const teamGames = games.flatMap((g) => [
    { ...g, team: g.team_a, opp: g.team_b, pts: g.score_a, opp_pts: g.score_b },
    { ...g, team: g.team_b, opp: g.team_a, pts: g.score_b, opp_pts: g.score_a },
  ]);
  const top = (rows, key) => [...rows].sort((a, b) => b[key] - a[key] || a.game_id - b.game_id).slice(0, 10);
  const gameRow = (g, i, value) => `<tr><td>${i + 1}</td><td class="left">${g.date ? esc(g.date) : "—"}</td>
    <td class="left">${teamScore(g.team, g.opp, g.pts, g.pts > g.opp_pts, g.game_id)}</td>
    <td class="left">${teamScore(g.opp, g.team, g.opp_pts, g.opp_pts > g.pts, g.game_id)}</td>
    <td><strong>${value}</strong></td></tr>`;
  const section = (title, label, rows, valueOf) => `<h2>${title}</h2>
    <div class="table-wrap" tabindex="0" role="region" aria-label="${esc(title)}"><table>
      <thead><tr><th>#</th><th class="left">Date</th><th class="left">Team</th><th class="left">Opponent</th><th>${label}</th></tr></thead>
      <tbody>${rows.map((g, i) => gameRow(g, i, valueOf(g))).join("")}</tbody></table></div>`;
  const winners = teamGames.filter((g) => g.pts > g.opp_pts).map((g) => ({ ...g, margin: g.pts - g.opp_pts }));
  const totals = games.map((g) => ({ ...g, team: g.team_a, opp: g.team_b, pts: g.score_a, opp_pts: g.score_b, total: g.score_a + g.score_b }));
  const close = (DATA.stages[stage].closest_games || []).map((g) => ({ ...g, team: g.team_a, opp: g.team_b, pts: g.score_a, opp_pts: g.score_b }));
  const leaders = stage === "season" ? DATA.official?.stat_leaders : undefined;
  return `
    <h1>${stageLabel(stage)} Records</h1>
    ${limitedNotice(leaders?.length ? "Published player averages and team records are available." :
      "Team records are based on the final scores.")}
    ${leaders?.length ? `<h2>Published player leaders</h2>
      ${officialLeaderTable("archived-player-records", leaders, "Average")}` : ""}
    ${section("Most points by a team", "PTS", top(teamGames, "pts"), (g) => g.pts)}
    ${section("Biggest wins", "Margin", top(winners, "margin"), (g) => g.margin)}
    ${section("Highest-scoring games", "Total", top(totals, "total"), (g) => g.total)}
    ${section("Closest games", "Margin", close, (g) => g.margin)}`;
}

// ---------- records with box scores: a Players view and a Teams view ----------

let recordsView = "players";
const RECORD_SHOW = 5;
const RECORD_COUNTS = [["pts", "Points"], ["reb", "Rebounds"], ["oreb", "Offensive rebounds"], ["dreb", "Defensive rebounds"],
  ["ast", "Assists"], ["stl", "Steals"], ["blk", "Blocks"], ["tov", "Turnovers"], ["pf", "Fouls"],
  ["fgm", "Field goals made"], ["fga", "Field goals attempted"], ["fg2m", "2-pointers made"], ["fg2a", "2-pointers attempted"],
  ["fg3m", "3-pointers made"], ["fg3a", "3-pointers attempted"], ["ftm", "Free throws made"], ["fta", "Free throws attempted"]];
const RECORD_PLAYER_EXTRA = [["min", "Minutes"], ["plus_minus", "Plus/minus"]];
const RECORD_SHOTS = [["fg", "Field goal"], ["fg2", "2-point"], ["fg3", "3-point"], ["ft", "Free throw"]];
// a percentage record needs enough attempts in the game
const RECORD_SHOT_MIN = { player: { fg: 10, fg2: 8, fg3: 6, ft: 8 }, team: { fg: 1, fg2: 1, fg3: 10, ft: 10 } };
const RECORD_PERIODS = [["q1", "1st quarter", [0]], ["q2", "2nd quarter", [1]], ["h1", "1st half", [0, 1]],
  ["q3", "3rd quarter", [2]], ["q4", "4th quarter", [3]], ["h2", "2nd half", [2, 3]]];
const RECORD_TEAM_KEYS = RECORD_COUNTS.map(([key]) => key);

const recordGames = (stage) => DATA.games.filter((g) => gameInStage(g, stage) && DATA.box_scores?.[g.game_id]);

// every player appearance in the stage's games (DNPs left out)
function recordPlayerRows(games) {
  return games.flatMap((game) => [[game.team_a, game.team_b], [game.team_b, game.team_a]].flatMap(([team, opp]) =>
    (DATA.box_scores[game.game_id][team] || []).filter((p) => !p.dnp)
      .map((p) => ({ ...p, id: `${team}|${p.player}`, team, opp, game, min: (p.seconds || 0) / 60 }))));
}

// one row per team game: the printed or official team totals where the game has them (they include team
// rebounds and turnovers), otherwise the player rows added up; quarter scores where published
function recordTeamRows(games) {
  return games.flatMap((game) => [[game.team_a, game.team_b], [game.team_b, game.team_a]].map(([team, opp]) => {
    const sheet = DATA.box_score_details?.[game.game_id];
    const printed = sheet?.totals?.[team];
    const players = (DATA.box_scores[game.game_id][team] || []).filter((p) => !p.dnp);
    const sum = Object.fromEntries(RECORD_TEAM_KEYS.map((key) => [key, players.reduce((s, p) => s + (p[key] || 0), 0)]));
    const totals = printed ? { ...sum, ...Object.fromEntries(RECORD_TEAM_KEYS.filter((k) => printed[k] != null).map((k) => [k, printed[k]])) } : sum;
    const pts = team === game.team_a ? game.score_a : game.score_b;
    return { ...totals, pts, opp_pts: team === game.team_a ? game.score_b : game.score_a, team, opp, game,
      printed: Boolean(printed), quarters: sheet?.quarters?.[team]?.length >= 4 ? sheet.quarters[team] : null };
  }));
}

// The top RECORD_SHOW rows by value (ties broken by game order), with competition ranks and how many more share the last value.
function recordTop(rows, valueOf, { low = false } = {}) {
  const scored = rows.map((row) => ({ row, value: valueOf(row) })).filter((x) => x.value != null && Number.isFinite(x.value));
  scored.sort((a, b) => (low ? a.value - b.value : b.value - a.value) || a.row.game.game_id - b.row.game.game_id);
  const shown = scored.slice(0, RECORD_SHOW).map((x) => ({ ...x,
    rank: 1 + scored.filter((y) => (low ? y.value < x.value : y.value > x.value)).length }));
  const last = shown.at(-1);
  const more = last ? scored.slice(RECORD_SHOW).filter((x) => x.value === last.value).length : 0;
  return { shown, more };
}

const recordPct = (row, shot) => {
  const attempts = row[shot + "a"];
  return attempts ? (100 * row[shot + "m"]) / attempts : null;
};

function recordCard(id, title, top, { who, value, note = "" }) {
  if (!top.shown.length) return "";
  // "T3": another game shares the rank, shown or not
  const tied = (x) => top.shown.some((y) => y !== x && y.rank === x.rank) || (top.more && x.value === top.shown.at(-1).value);
  const cols = [
    { key: "rank", label: "#", render: (x) => (tied(x) ? `T${x.rank}` : x.rank) },
    { key: "who", label: "", left: true, render: (x) => who(x.row) },
    { key: "date", label: "Date", render: (x) => esc(x.row.game.date || `Game ${x.row.game.game_id}`) },
    { key: "value", label: "", render: (x) => `<a class="record-value" href="${href("game/" + x.row.game.game_id)}">${value(x)}</a>` },
  ];
  return `<section class="card leader-card"><h3>${esc(title)}${note ? ` <span class="muted small">${esc(note)}</span>` : ""}</h3>
    ${table("records-" + id, cols, top.shown, { sortable: false, compact: true })}
    ${top.more ? `<p class="record-more muted small">+${top.more} more with ${esc(String(top.shown.at(-1).display ?? top.shown.at(-1).value))}</p>` : ""}</section>`;
}

const recordMatchup = (row) => `<div class="record-matchup">${teamLink(row.team)} <span>vs</span> ${teamLink(row.opp)}</div>`;

function recordsPlayersPanel(stage, games, playersById) {
  const rows = recordPlayerRows(games);
  const who = (r) => `${playerLink(playersById.get(r.id) || { id: r.id, player: r.player, team: r.team })}${recordMatchup(r)}`;
  const counts = [...RECORD_COUNTS.slice(0, 1), ...RECORD_PLAYER_EXTRA.slice(0, 1), ...RECORD_COUNTS.slice(1), ...RECORD_PLAYER_EXTRA.slice(1)]
    .map(([key, label]) => {
      const top = recordTop(rows, (r) => (key === "min" ? Math.round(r.min * 10) / 10 : r[key]));
      top.shown.forEach((x) => (x.display = key === "min" ? num(x.value, 1) : key === "plus_minus" ? `${x.value > 0 ? "+" : ""}${x.value}` : x.value));
      return recordCard("p-" + key, label, top, { who, value: (x) => `<strong>${x.display}</strong>` });
    }).join("");
  const shots = RECORD_SHOTS.flatMap(([shot, label]) => [false, true].map((low) => {
    const min = RECORD_SHOT_MIN.player[shot];
    const pool = rows.filter((r) => r[shot + "a"] >= min);
    // best: more makes first among equal percentages; worst: more attempts first
    const top = recordTop(pool, (r) => recordPct(r, shot) + (low ? -r[shot + "a"] : r[shot + "m"]) / 1e4, { low });
    top.shown.forEach((x) => (x.display = `${recordPct(x.row, shot).toFixed(1)}%`));
    top.more = 0;
    return recordCard(`p-${shot}-${low ? "low" : "high"}`, `${low ? "Worst" : "Best"} ${label} %`, top, { who,
      note: `${min}+ attempts`, value: (x) => `<strong>${x.display}</strong> <span class="muted small">${x.row[shot + "m"]}–${x.row[shot + "a"]}</span>` });
  })).join("");
  return `<h2>Single-game highs</h2>
    <p class="muted small">The best five games in each stat; select a number for its box score. Seeding games are left out.</p>
    <div class="leader-grid">${counts}</div>
    <h2>Shooting in a game</h2>
    <p class="muted small">Best and worst percentages, with a minimum number of attempts in the game: ${RECORD_SHOTS.map(([shot, label]) => `${label.toLowerCase()} ${RECORD_SHOT_MIN.player[shot]}`).join(", ")}.</p>
    <div class="leader-grid">${shots}</div>`;
}

function recordsTeamsPanel(stage, games) {
  const rows = recordTeamRows(games);
  const who = (r) => `${teamLink(r.team)}<div class="record-matchup"><span>vs</span> ${teamLink(r.opp)} <span>${r.pts}–${r.opp_pts}</span></div>`;
  const counts = RECORD_COUNTS.map(([key, label]) => {
    const top = recordTop(rows, (r) => r[key]);
    top.shown.forEach((x) => (x.display = x.value));
    return recordCard("t-" + key, label, top, { who, value: (x) => `<strong>${x.display}</strong>` });
  }).join("");
  const shots = RECORD_SHOTS.flatMap(([shot, label]) => [false, true].map((low) => {
    const min = RECORD_SHOT_MIN.team[shot];
    const top = recordTop(rows.filter((r) => r[shot + "a"] >= min), (r) => recordPct(r, shot) + (low ? -r[shot + "a"] : r[shot + "m"]) / 1e4, { low });
    top.shown.forEach((x) => (x.display = `${recordPct(x.row, shot).toFixed(1)}%`));
    top.more = 0;
    return recordCard(`t-${shot}-${low ? "low" : "high"}`, `${low ? "Worst" : "Best"} ${label} %`, top, { who,
      note: min > 1 ? `${min}+ attempts` : "", value: (x) => `<strong>${x.display}</strong> <span class="muted small">${x.row[shot + "m"]}–${x.row[shot + "a"]}</span>` });
  })).join("");
  const withQuarters = rows.filter((r) => r.quarters);
  const quarterGames = new Set(withQuarters.map((r) => r.game.game_id)).size;
  const periods = RECORD_PERIODS.map(([key, label, idx]) => {
    const top = recordTop(withQuarters, (r) => idx.reduce((s, i) => s + r.quarters[i], 0));
    top.shown.forEach((x) => (x.display = x.value));
    return recordCard("t-" + key, label, top, { who, value: (x) => `<strong>${x.display}</strong>` });
  }).join("");
  const unprinted = new Set(rows.filter((r) => !r.printed).map((r) => r.game.game_id)).size;
  const margin = recordTop(rows.filter((r) => r.pts > r.opp_pts), (r) => r.pts - r.opp_pts);
  margin.shown.forEach((x) => (x.display = x.value));
  const combined = recordTop(rows.filter((r) => r.pts > r.opp_pts), (r) => r.pts + r.opp_pts);
  combined.shown.forEach((x) => (x.display = x.value));
  const closeRows = (DATA.stages[stage].closest_games || []).map((g, i) =>
    `<tr><td>${i + 1}</td><td class="left">${esc(g.date)}</td>
      <td class="left">${teamScore(g.team_a, g.team_b, g.score_a, g.score_a > g.score_b, g.game_id)}</td>
      <td class="left">${teamScore(g.team_b, g.team_a, g.score_b, g.score_b > g.score_a, g.game_id)}</td>
      <td><strong>${g.margin}</strong></td></tr>`).join("");
  return `<h2>Single-game team highs</h2>
    <p class="muted small">The best five team games in each stat. ${unprinted === games.length
      ? "Team totals add up the player rows, so they leave out team rebounds and team turnovers."
      : unprinted ? `Team totals are the printed or official figures, which include team rebounds and turnovers; ${unprinted} of ${games.length} games have none, so their totals add up the player rows.`
      : "Team totals are the printed or official figures, which include team rebounds and turnovers."}</p>
    <div class="leader-grid">${counts}</div>
    <h2>Team shooting in a game</h2>
    <p class="muted small">Best and worst percentages; 3-point and free-throw records need 10 attempts in the game.</p>
    <div class="leader-grid">${shots}</div>
    <h2>Quarters and halves</h2>
    ${quarterGames ? `<p class="muted small">Most points in a quarter or half${quarterGames < games.length ? `, from the ${quarterGames} of ${games.length} games with published quarter scores` : ""}. Halves leave out overtime.</p>
    <div class="leader-grid">${periods}</div>` : `<p class="muted small">Quarter scores are not on file for this ${stageLabel(stage).toLowerCase()}.</p>`}
    <h2>Wins and totals</h2>
    <div class="leader-grid">
      ${recordCard("t-margin", "Biggest wins", margin, { who, value: (x) => `<strong>+${x.display}</strong>` })}
      ${recordCard("t-combined", "Highest-scoring games", combined, { who, value: (x) => `<strong>${x.display}</strong>` })}
    </div>
    ${closeRows ? `<h2>Top 10 Closest Games</h2>
    <div class="table-wrap" tabindex="0" role="region" aria-label="Closest games"><table>
      <thead><tr><th>#</th><th class="left">Date</th><th class="left">Team A</th><th class="left">Team B</th><th>Margin</th></tr></thead>
      <tbody>${closeRows}</tbody></table></div>` : ""}`;
}

function pageRecords() {
  if (!hasBoxScoreStats()) return pageRecordsLimited();
  const stage = DATA.stages[current.stage];
  const games = recordGames(current.stage);
  const playersById = new Map(stage.players.map((p) => [p.id, p]));

  const recordCards = (stage.player_records || []).map((record) => {
    const cols = [
      { key: "rank", label: "#", render: (_, i) => i + 1 },
      { key: "player", label: "Player", left: true, render: playerLink },
      { key: "team", label: "Team", left: true, render: (p) => teamLink(p.team) },
      { key: "gp", label: "GP" },
      { key: "value", label: record.per_game === false ? "Value" : "Avg",
        render: (p) => `<strong>${num(p.value, record.decimals ?? 1)}</strong>` },
    ];
    const suffix = record.per_game === false ? "" : " per game";
    return `<section class="card leader-card"><h3>${esc(record.label)}${suffix}</h3>
      ${table("record-" + record.key, cols, record.players, { sortable: false, compact: true })}</section>`;
  }).join("");

  const madeAttempts = (made, attempts) => Number.isInteger(made) && Number.isInteger(attempts)
    ? `${made}–${attempts}` : "—";
  const scoreRows = (stage.top_game_scores || []).map((r, i) => {
    const id = `${r.team}|${r.player}`;
    const player = playersById.get(id);
    return `<tr><td>${i + 1}</td><td class="left">${player ? playerLink(player) : esc(playerDisplayName(id, r.player))}</td>
      <td class="left">${teamLink(r.team)}</td><td class="left">${teamLink(r.opp)}</td>
      <td>${esc(r.date)}</td><td>${esc(r.game_minutes ?? "—")}</td><td><strong>${num(r.game_score)}</strong></td>
      <td>${r.pts}</td><td>${madeAttempts(r.fgm, r.fga)}</td><td>${esc(r.fg3m ?? "—")}</td><td>${madeAttempts(r.ftm, r.fta)}</td>
      <td>${esc(r.oreb ?? "—")}</td><td>${esc(r.dreb ?? "—")}</td><td>${r.reb}</td>
      <td>${r.ast}</td><td>${r.stl}</td><td>${r.blk}</td><td>${r.tov}</td><td>${esc(r.pf ?? "—")}</td></tr>`;
  }).join("");

  const views = [["players", "Players"], ["teams", "Teams"]];
  const view = views.some(([id]) => id === recordsView) ? recordsView : "players";
  return `
    <h1>${stageLabel(current.stage)} Records</h1>
    ${statsCoverageNotice()}
    <div class="seg records-tabs" role="tablist" aria-label="Records for">${views.map(([id, label]) =>
      `<button type="button" role="tab" data-records-view="${id}" aria-selected="${id === view}" class="${id === view ? "active" : ""}">${label}</button>`).join("")}</div>
    <div data-records-panel="players" role="tabpanel"${view === "players" ? "" : " hidden"}>
      ${games.length ? recordsPlayersPanel(current.stage, games, playersById) : ""}
      <h2>Per-game leaders</h2>
      <div class="leader-grid">${recordCards}</div>
      <h2>Top 10 Game Scores</h2>
      <p class="note">Game Score adjusts overtime performances to 40 minutes and deducts 0.48 points per personal foul. Made threes already count toward points and field goals.</p>
      <div class="table-wrap" tabindex="0" role="region" aria-label="Top game scores"><table>
        <thead><tr><th>#</th><th class="left">Player</th><th class="left">Team</th><th class="left">Opp</th><th>Date</th><th>Game min</th><th>GmSc</th><th>PTS</th>
          <th title="Field goals made–attempted">FG</th><th title="Three-pointers made">3PM</th><th title="Free throws made–attempted">FT</th>
          <th title="Offensive rebounds">OR</th><th title="Defensive rebounds">DR</th><th>REB</th>
          <th>AST</th><th>STL</th><th>BLK</th><th>TOV</th><th>PF</th></tr></thead>
        <tbody>${scoreRows}</tbody></table></div>
    </div>
    <div data-records-panel="teams" role="tabpanel"${view === "teams" ? "" : " hidden"}>
      ${games.length ? recordsTeamsPanel(current.stage, games) : ""}
    </div>`;
}

app.addEventListener("click", (e) => {
  const tab = e.target.closest("[data-records-view]");
  if (!tab) return;
  recordsView = tab.dataset.recordsView;
  app.querySelectorAll("[data-records-view]").forEach((b) => {
    const on = b === tab;
    b.classList.toggle("active", on);
    b.setAttribute("aria-selected", String(on));
  });
  app.querySelectorAll("[data-records-panel]").forEach((panel) => (panel.hidden = panel.dataset.recordsPanel !== recordsView));
});
