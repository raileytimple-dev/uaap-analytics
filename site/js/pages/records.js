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

function pageRecords() {
  if (!hasBoxScoreStats()) return pageRecordsLimited();
  const stage = DATA.stages[current.stage];
  const playersById = new Map(stage.players.map((p) => [p.id, p]));
  const highRecordCards = (stage.high_game_records || []).map((record) => {
    const cols = [
      { key: "player", label: "Player", left: true, render: (r) => {
        const player = playersById.get(r.id);
        return `${player ? playerLink(player) : esc(playerDisplayName(r.id, r.player))}
          <div class="record-matchup">${teamLink(r.team)} <span>vs</span> ${teamLink(r.opp)}</div>`;
      } },
      { key: "date", label: "Date" },
      { key: "value", label: "Best", render: (r) => `<strong>${num(r.value, record.key === "min" ? 1 : 0)}</strong>` },
    ];
    return `<section class="card leader-card"><h3>${esc(record.label)}</h3>
      ${table("high-" + record.key, cols, record.leaders, { sortable: false, compact: true })}</section>`;
  }).join("");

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

  const closeRows = (stage.closest_games || []).map((g, i) =>
    `<tr><td>${i + 1}</td><td class="left">${esc(g.date)}</td>
      <td class="left">${teamScore(g.team_a, g.team_b, g.score_a, g.score_a > g.score_b, g.game_id)}</td>
      <td class="left">${teamScore(g.team_b, g.team_a, g.score_b, g.score_b > g.score_a, g.game_id)}</td>
      <td><strong>${g.margin}</strong></td></tr>`).join("");

  return `
    <h1>${stageLabel(current.stage)} Records</h1>
    ${statsCoverageNotice()}
    <h2>Single-game highs</h2>
    <div class="leader-grid">${highRecordCards}</div>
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
    <h2>Top 10 Closest Games</h2>
    <div class="table-wrap" tabindex="0" role="region" aria-label="Closest games"><table>
      <thead><tr><th>#</th><th class="left">Date</th><th class="left">Team A</th><th class="left">Team B</th><th>Margin</th></tr></thead>
      <tbody>${closeRows}</tbody></table></div>`;
}
