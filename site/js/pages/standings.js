// Standings, head-to-head grid, seeding (extra) games and the single-game box score page.

// ---------- pages ----------

function cleanStandingsText(value, fallback = "—") {
  const text = value == null ? "" : String(value);
  // A few imported historical snapshots contain a UTF-8 dash decoded as
  // Latin-1 more than once (Ãƒ..., Â..., etc.). Never expose that artifact.
  return /[ÃÂâ]/.test(text) ? fallback : text;
}

function standingsHeader(latest) {
  const league = DATA.meta.league || "UAAP";
  const title = `${stageLabel(current.stage)} Standings`;
  const matchup = latest ? `${teamName(latest.team_a)} ${latest.score_a}, ${teamName(latest.team_b)} ${latest.score_b}. View box score.` : "";
  return `<section class="standings-header" aria-labelledby="standings-title">
    <div class="standings-heading">
      <p>${esc(league)} · ${esc(seasonLabel(DATA.meta.season))}${isJuniors() ? " · Juniors" : ""}</p>
      <h1 id="standings-title">${esc(title)}</h1>
    </div>
    ${latest ? `<a class="latest-score" href="${href("game/" + latest.game_id)}" aria-label="${esc(matchup)}">
      <span class="latest-score-label">Latest result ${icon("chevron-right")}</span>
      <span class="latest-score-teams">
        <span>${teamLogo(latest.team_a)}${esc(latest.team_a)}</span>
        <strong>${esc(latest.score_a)}<small>–</small>${esc(latest.score_b)}</strong>
        <span>${teamLogo(latest.team_b)}${esc(latest.team_b)}</span>
      </span>
    </a>` : ""}
  </section>`;
}

function pageStandings() {
  const st = DATA.stages[current.stage];
  const seasonNumber = Number(DATA.meta.season);
  // Seasons 72–76 use the published historical table format, including the
  // published qualification field.
  const legacyUaapStandings = !isNcaa() && [72, 73, 74, 75, 76].includes(seasonNumber);
  const cols = [
    { key: "rank", label: "#", sort: false },
    { key: "team", label: "Team", left: true, sort: false,
      render: (r) => teamLink(r.team, { full: true }) },
    { key: "w", label: "W", sort: false, render: (r) => num(r.w, 0) },
    { key: "l", label: "L", sort: false, render: (r) => num(r.l, 0) },
    { key: "pct", label: "PCT", sort: false, render: (r) => Number.isFinite(r.pct) ? r.pct.toFixed(3).replace(/^0/, "") : "?" },
    { key: "gb", label: "GB", sort: false, render: (r) => esc(cleanStandingsText(r.gb)) },
  ];
  if (current.stage === "season" && stageIds().includes("r1")) {
    const rec = (sid, team) => {
      const r = DATA.stages[sid].standings.find((x) => x.team === team);
      return r ? `${r.w}-${r.l}` : "—";
    };
    cols.push({ key: "r1rec", label: "1st Rd", sort: false, render: (r) => rec("r1", r.team) });
    cols.push({ key: "r2rec", label: "2nd Rd", sort: false, render: (r) => rec("r2", r.team) });
  }
  if (DATA.meta.standings_snapshot && current.stage === "season") {
    cols.splice(2, 0, { key: "gp", label: "GP", sort: false });
    if (st.standings.some((row) => Number.isFinite(row.table_points))) {
      cols.push({ key: "table_points", label: "Table Pts", sort: false, title: "Standings points: two per win, one per loss" });
    }
    if (st.standings.some((row) => row.qualification)) {
      cols.push({ key: "qualification", label: "Qualification", left: true, sort: false,
        render: (row) => esc(cleanStandingsText(row.qualification)) });
    }
  }
  if (legacyUaapStandings || !DATA.meta.standings_snapshot || st.standings.every((row) => Number.isFinite(row.pf) && Number.isFinite(row.pa))) cols.push(
    { key: "pf", label: "PPG", sort: false, render: (r) => num(r.pf) },
    { key: "pa", label: "OPP PPG", sort: false, render: (r) => num(r.pa) },
    { key: "diff", label: "DIFF", sort: false, render: (r) => signed(r.diff) },
  );
  if (!DATA.meta.standings_snapshot || st.standings.every((row) => row.streak)) cols.push(
    { key: "streak", label: "Streak", sort: false,
      render: (r) => r.streak ? `<span class="${r.streak[0] === "W" ? "win" : "loss"}">${r.streak}</span>` : "—" },
  );

  const games = DATA.games.filter((g) => gameInStage(g, current.stage))
    .slice().reverse();
  const gameRows = games.map((g) => {
    const aWin = g.score_a > g.score_b;
    return `<tr><td class="left">${g.date ? esc(g.date) : '<span class="muted" title="Date not available">—</span>'}</td>
      <td class="left">${teamScore(g.team_a, g.team_b, g.score_a, aWin, g.game_id)}${g.ot ? ' <span class="small muted" title="Overtime">OT</span>' : ""}</td>
      <td class="left">${teamScore(g.team_b, g.team_a, g.score_b, !aWin, g.game_id)}</td>
      <td class="left muted">${esc(g.venue)}</td>
      <td class="left muted">${esc(g.round || stageLabel(g.stage))}</td></tr>`;
  }).join("");

  if (current.stage === "playoffs") {
    return `
      <h1>${esc(playoffLabel())} Results</h1>
      ${statsCoverageNotice()}
      <div class="action-row">
        <a class="chip-link" href="${href("predictor")}">${icon("target")}${DATA.playoffs || isNcaa() ? `${esc(playoffLabel())} bracket` : "Final Four scenarios"}${icon("chevron-right", "chip-chevron")}</a>
        ${extraGamesLink()}
      </div>
      <div class="table-wrap" tabindex="0" role="region" aria-label="Final Four results"><table>
        <thead><tr><th class="left">Date</th><th class="left">Team A</th><th class="left">Team B</th><th class="left">Venue</th><th class="left">Round</th></tr></thead>
        <tbody>${gameRows}</tbody></table></div>`;
  }

  // NCAA group stage: one table per group (each team's full record, ranked within its group)
  const groups = current.stage === "season" && st.groups ? Object.entries(st.groups) : [];
  const groupNote = groups.length
    ? `<p class="muted small">Each team plays its own group twice and the other group once (${DATA.meta.elim_games} games).
        Records include every group-stage game. The top two in each group are twice-to-beat in the quarterfinals;
        No. 3 goes straight to the quarterfinals; Nos. 4 and 5 meet in the play-in.</p>` : "";
  const standingsTables = groups.length
    ? groups.map(([name, rows]) => `<h2>Group ${esc(name)}</h2>
        ${table("standings-" + name, cols, rows, { sortable: false, scrollLabel: `Group ${name} standings` })}`).join("")
    : table("standings", cols, st.standings, { sortable: false, scrollLabel: "Standings" });
  return `
    ${standingsHeader(games[0]?.date ? games[0] : null)}
    ${limitedNotice()}${boxScoreSeasonNotice()}
    ${partialBoxScoreStats() ? "" : statsCoverageNotice()}
    ${DATA.meta.reference_url ? `<p class="muted small"><a class="icon-link" href="${esc(DATA.meta.reference_url)}" target="_blank" rel="noopener">Season reference: Wikipedia ${icon("external")}</a></p>` : ""}
    <p class="muted small">${current.stage === "season" && DATA.meta.key === PREDICTOR_SEASON && DATA.playoffs
      ? "The No. 2 and No. 4 seeds were settled by separate playoff games. The standings show elimination-round records."
      : DATA.meta.standings_snapshot ? "Published elimination-round order from the linked source. See the coverage note for historical adjustments."
      : DATA.meta.standings_source ? `Published seed order, including head-to-head tiebreakers and seeding playoffs. Win–loss totals cover the elimination round. <a href="${esc(DATA.meta.standings_source)}" target="_blank" rel="noopener">Source</a>`
      : "Ranked by win %, then head-to-head among tied teams, then point differential."}</p>
    ${groupNote}
    <div class="action-row">
      <a class="chip-link" href="${href("head-to-head")}">${icon("h2h")}Head-to-head records${icon("chevron-right", "chip-chevron")}</a>
      <a class="chip-link" href="${href("predictor")}">${icon("target")}${DATA.playoffs || isNcaa() ? `${esc(playoffLabel())} ${DATA.meta.complete ? "results" : "bracket"}` : "Final Four scenarios"}${icon("chevron-right", "chip-chevron")}</a>
      ${extraGamesLink()}
    </div>
    ${standingsTables}
    ${standingsRaceMarkup()}
    <h2>Results</h2>
    <div class="table-wrap" tabindex="0" role="region" aria-label="Game results"><table>
      <thead><tr><th class="left">Date</th><th class="left">Team A</th><th class="left">Team B</th><th class="left">Venue</th><th class="left">Round</th></tr></thead>
      <tbody>${gameRows}</tbody></table></div>`;
}

function headToHeadRecords(stage) {
  const published = stage === "season" ? DATA.official?.head_to_head || {} : {};
  const records = new Map(Object.entries(published).map(([key, row]) => [key, {...row, scores:[]} ]));
  const addResult = (team, opponent, points, opponentPoints, gameId) => {
    const key = `${team}/${opponent}`;
    if (Object.hasOwn(published, key)) return;
    if (!records.has(key)) records.set(key, { w: 0, l: 0, scores: [] });
    const record = records.get(key);
    const won = points > opponentPoints;
    record[won ? "w" : "l"]++;
    if (stage !== "season") record.scores.push({ gameId, won, score: `${won ? "W" : "L"} ${points}–${opponentPoints}` });
  };
  for (const game of DATA.games) {
    if (stage === "season" ? !["r1", "r2"].includes(game.stage) : game.stage !== stage) continue;
    addResult(game.team_a, game.team_b, game.score_a, game.score_b, game.game_id);
    addResult(game.team_b, game.team_a, game.score_b, game.score_a, game.game_id);
  }
  return records;
}

function pageHeadToHead() {
  const stage = current.stage;
  const records = headToHeadRecords(stage);
  const teams = Object.keys(DATA.teams).filter((code) => !DATA.meta.standings_snapshot
    || DATA.stages.season.standings.some((row) => row.team === code)).sort();
  const partial = stage === "season" && DATA.meta.standings_snapshot
    && (records.size < teams.length * (teams.length - 1) || [...records.values()].some((row) => row.w + row.l < 2));
  const heading = stageLabel(stage);
  const columns = teams.map((team) =>
    `<th scope="col" title="${esc(teamName(team))}">${esc(team)}</th>`).join("");
  const rows = teams.map((team) => {
    let wins = 0, losses = 0;
    const cells = teams.map((opponent) => {
      if (team === opponent) return '<td class="muted" aria-label="Same team">·</td>';
      const record = records.get(`${team}/${opponent}`);
      if (!record) return `<td class="muted" aria-label="${DATA.meta.complete ? "Result unavailable" : "No completed game"}">—</td>`;
      wins += record.w;
      losses += record.l;
      const result = record.w > record.l ? "win" : record.w < record.l ? "loss" : "";
      const value = stage === "season" ? `${record.w}–${record.l}` : record.scores.map(({ gameId, score, won }) =>
        boxScoreLink(gameId, score, won, `${team} vs. ${opponent}`)).join(", ");
      return `<td class="${stage === "season" ? result : ""}">${value}</td>`;
    }).join("");
    return `<tr><th scope="row" class="left table-sticky">${teamLink(team, { full: true })}</th>
      ${cells}<td><strong>${wins + losses ? `${wins}–${losses}` : "—"}</strong></td></tr>`;
  }).join("");
  return `
    <h1>Head-to-Head · ${heading}</h1>
    <p class="muted">${stage === "season"
      ? `Read across a team’s row for its win–loss record against each opponent ${stageIds().includes("r1") ? "across both elimination rounds" : `in the ${esc(stageLabel("season").toLowerCase())}`}.`
      : "Click a final score to open the box score. The row team’s score is listed first."}
      ${DATA.meta.complete ? "A dash means the result is unavailable in the imported records." : "A dash means there’s no completed game in this view."}</p>
    ${DATA.meta.standings_snapshot && stage === "season" ? `<p class="muted small">${records.size / 2} of ${teams.length * (teams.length - 1) / 2} matchups have published results in this view.
      ${DATA.meta.regular_score_coverage ? `${DATA.meta.regular_score_coverage.available} of ${DATA.meta.regular_score_coverage.total} individual game scores are available.` : ""}
      ${DATA.meta.reference_url ? `<a href="${esc(DATA.meta.reference_url)}" target="_blank" rel="noopener">Wikipedia season reference</a>` : ""}</p>` : ""}
    <div class="table-wrap head-to-head" tabindex="0" role="region" aria-label="${heading} head-to-head records">
      <table><thead><tr><th scope="col" class="left table-sticky">Team</th>${columns}<th scope="col">${partial ? "Shown W–L" : "Total W–L"}</th></tr></thead>
      <tbody>${rows}</tbody></table>
    </div>`;
}

function extraGamesLink() {
  return !isNcaa() && DATA.meta.season >= 84
    ? `<a class="chip-link" href="${href("extra-games", "season")}">Extra Games${icon("chevron-right", "chip-chevron")}</a>` : "";
}

function extraGameClassification(game) {
  const series = DATA.playoffs?.rounds?.flatMap((round) => round.series)
    .find((series) => series.games.includes(game.game_id));
  const seeds = series?.seeds?.map(Number).filter(Number.isFinite)
    || [game.team_a, game.team_b].map((team) => (DATA.playoffs?.seeds || []).indexOf(team) + 1).filter((seed) => seed > 0);
  const standings = DATA.stages.season.standings || [];
  const team = standings.find((row) => row.team === game.team_a);
  if (!team) return "Seeding playoff";
  const seed = seeds.length ? Math.min(...seeds) : 1 + standings.filter((row) => row.w > team.w).length;
  const ordinal = (n) => `${n}${n === 1 ? "st" : n === 2 ? "nd" : n === 3 ? "rd" : "th"}`;
  return `Battle for ${ordinal(seed)} seed`;
}

function pageExtraGames() {
  const rows = DATA.games.filter((game) => game.stage === "extra");
  const cols = [
    { key: "date", label: "Date", left: true },
    { key: "team_a", label: "Team A", left: true, render: (g) => teamScore(g.team_a, g.team_b, g.score_a, g.score_a > g.score_b, g.game_id) },
    { key: "team_b", label: "Team B", left: true, render: (g) => teamScore(g.team_b, g.team_a, g.score_b, g.score_b > g.score_a, g.game_id) },
    { key: "classification", label: "Classification", left: true, render: extraGameClassification },
    { key: "venue", label: "Venue", left: true },
  ];
  return `<h1>${seasonName()} Extra Games</h1>
    <p class="muted">Seeding playoffs settle tied positions after the elimination round. Use the scores to open each box score. These games count only toward seeding.</p>
    ${table("extra-games", cols, rows, { sortable: false, scrollLabel: "Extra Games results", empty: "No seeding tiebreakers this season." })}`;
}

function pageGame(id) {
  const game = DATA.games.find((g) => String(g.game_id) === id);
  if (!game) return `<h1>Game not found</h1>`;

  const { team_a: a, team_b: b, score_a: scoreA, score_b: scoreB } = game;
  const summary = [[a, scoreA], [b, scoreB]].map(([team, score]) =>
    `<div class="card box-score-team" data-team="${esc(team)}">
      ${teamLink(team, { full: true })}
      <strong class="${score === Math.max(scoreA, scoreB) ? "win" : "loss"}">${score}</strong>
    </div>`).join("");
  const shooting = (key, label) => ({
    key, label, render: (p) => p.dnp ? "—" : `${p[key + "m"]}–${p[key + "a"]}`,
  });
  const count = (key, label) => ({ key, label, render: (p) => p.dnp ? "—" : p[key] ?? "—" });
  const gameRows = Object.values(DATA.box_scores?.[id] || {}).flat();
  const hasBlocksReceived = gameRows.some(p => p.blocks_received != null);
  const hasOFD = gameRows.some(p => p.source_ofd != null);
  const hasQuarterPoints = gameRows.some(p => p.q);
  const cols = [
    { key: "player", label: "Player", left: true, sticky: true, render: (p) =>
      playerLink(p) + (p.starter ? ' <span class="small muted" title="Starter">★</span>' : "") },
    { key: "jersey", label: "#" },
    { key: "seconds", label: "MIN", render: (p) => p.dnp ? "DNP" : formatTime(p.seconds) },
    count("pts", "PTS"),
    ...(hasQuarterPoints ? [...[0, 1, 2, 3].map((i) => ({ key: "q" + (i + 1), label: "Q" + (i + 1), title: "Points in quarter " + (i + 1),
      render: (p) => p.dnp || !p.q ? "—" : p.q[i] })), ...(gameRows.some((p) => p.q?.[4]) ? [{ key: "qot", label: "OT", title: "Points in overtime",
      render: (p) => p.dnp || !p.q ? "—" : p.q[4] }] : [])] : []),
    shooting("fg", "FG"), shooting("fg2", "2PT"), shooting("fg3", "3PT"), shooting("ft", "FT"),
    count("oreb", "OREB"), count("dreb", "DREB"), count("reb", "REB"), count("ast", "AST"),
    count("stl", "STL"), count("blk", "BLK"),
    ...(hasBlocksReceived ? [count("blocks_received", "BLK REC")] : []),
    ...(hasOFD ? [count("source_ofd", "OFD")] : []),
    count("tov", "TO"), count("pf", "PF"), count("fouls_drawn", "FD"),
    { key: "plus_minus", label: "+/−", render: (p) => p.dnp ? "—" : signed(p.plus_minus).replace(".0", "") },
  ];
  const sheet = DATA.box_score_details?.[id];
  const quarters = sheet?.quarters ? table("quarter-scores", [
    { key: "team", label: "Team", left: true, render: (p) => teamLink(p.team) },
    ...sheet.quarters[a].map((_, i) => ({ key: "q" + i, label: i < 4 ? `Q${i + 1}` : `OT${i - 3}` })),
    { key: "total", label: "Final" },
  ], [a, b].map((team) => ({ team, total: team === a ? scoreA : scoreB,
    ...Object.fromEntries(sheet.quarters[team].map((score, i) => ["q" + i, score])) })),
  { sortable: false, scrollLabel: "Quarter scoring" }) : "";
  const meta = `<ul class="meta-list">
      ${[["calendar", game.date], ["pin", game.venue], ["flag", (game.round || stageLabel(game.stage)) + (game.ot ? " · Overtime" : "")]].filter(([, v]) => v)
        .map(([i, v]) => `<li>${icon(i)}${esc(v)}</li>`).join("")}
    </ul>${game.source_note || game.source ? `<p class="muted small">${esc(game.source_note || "Published game result.")}
      ${game.source ? `<a href="${esc(game.source)}" target="_blank" rel="noopener">Source</a>` : ""}</p>` : ""}
    ${sourceSheetLinks(game)}`;
  if (!DATA.box_scores?.[id]) {
    const L = game.leaders;
    const leaderRows = L ? [["pts", "Points"], ["reb", "Rebounds"], ["ast", "Assists"]].map(([k, label]) =>
      `<tr><th scope="row" class="left">${label}</th><td class="left">${esc(L.a[k] || "—")}</td><td class="left">${esc(L.b[k] || "—")}</td></tr>`).join("") : "";
    return `
      <h1>${esc(a)} vs. ${esc(b)}</h1>
      ${meta}
      <div class="box-score-summary" aria-label="Final score">${summary}</div>
      ${L ? `<h2>Game leaders</h2>
        <div class="table-wrap" tabindex="0" role="region" aria-label="Game leaders"><table>
          <thead><tr><th class="left">Stat</th><th class="left">${teamLink(a, { full: true })}</th><th class="left">${teamLink(b, { full: true })}</th></tr></thead>
          <tbody>${leaderRows}</tbody></table></div>` : ""}
      ${isLimited() ? limitedNotice(L ? "Only the final score and each team's game leaders are available." : "Only the final score is available for this game.")
        : '<p class="muted small">The archived box score was captured before the game ended. The final score and published game leaders are shown above.</p>'}`;
  }
  const boxes = [a, b].map((team) => {
    const rows = (DATA.box_scores?.[id]?.[team] || []).map((p) => ({ ...p, id: `${team}|${p.player}` }));
    const totals = sheet?.totals?.[team];
    const totalsLabel = sheet?.totals_source ? "Team totals" : "Printed team totals";
    const totalCols = cols.filter((col) => col.key !== "jersey" && !/^q(\d|ot)$/.test(col.key) && (col.key !== "fouls_drawn" || totals?.fouls_drawn != null)
      && (col.key !== "plus_minus" || totals?.plus_minus != null)).map((col) =>
      col.key === "player" ? { ...col, render: () => totalsLabel } : col);
    return `<h2>${esc(teamName(team))}</h2>
      ${table("box-" + team, cols, rows, { sortable: false, scrollLabel: teamName(team) + " box score",
        empty: "Player box score unavailable for this team." })}
      ${totals ? table("box-totals-" + team, totalCols, [totals], { sortable: false,
        scrollLabel: `${teamName(team)} ${totalsLabel.toLowerCase()}` }) : ""}`;
  }).join("");

  const analysisLabels = {
    fast_break_attempts: "Fast break attempts", fast_break_points: "Fast break points",
    offensive_rebounds: "Offensive rebounds", second_chance_points: "Second chance points",
    turnovers: "Turnovers", points_off_turnovers: "Points off turnovers", starter_points: "Starter points",
    bench_points: "Bench points", inside_points: "Inside points", perimeter_points: "Perimeter points",
    points_in_paint: "Points in the paint", biggest_lead: "Biggest lead",
    contested_fg: "Contested FG", uncontested_fg: "Uncontested FG", jump_shots: "Jump shots",
    layups_tip_ins: "Layups / tip-ins", dunks: "Dunks",
  };
  const analysisRows = Object.entries(analysisLabels).filter(([key]) => sheet?.analysis?.[a]?.[key] != null || sheet?.analysis?.[b]?.[key] != null);
  const analysis = analysisRows.length ? `<details class="card"><summary>Game analysis</summary>
    ${table("game-analysis", [{ key: "label", label: "Stat", left: true },
      { key: "a", label: a }, { key: "b", label: b }],
      analysisRows.map(([key, label]) => ({ label, a: sheet.analysis[a][key], b: sheet.analysis[b][key] })),
      { sortable: false, scrollLabel: "Official game analysis" })}
    ${sheet.referees?.length ? `<p class="muted small">Referees: ${sheet.referees.map(esc).join(", ")}.</p>` : ""}
    </details>` : "";
  const sheetNote = !sheet?.totals_source ? "" : [
    !sheet.quarters ? "Quarter scores aren’t available for this game."
      : sheet.quarters_source === "Wikipedia" ? "Quarter scores: Wikipedia." : "",
    sheet.totals_source === "player rows"
      ? "Team totals are added up from the player rows, so they leave out team rebounds and team turnovers."
      : "Team totals are the official figures. Rebounds, turnovers and fouls can include team or bench entries not charged to a player.",
    sheet.source_discrepancies?.length ? "Some official totals differ from the player rows; both are shown as published." : "",
    sheet.totals_source === "Official sheet" ? (sheet.quarters ? "Quarter scores, team totals and game analysis: official stat sheet."
      : "Team totals: official stat sheet.") : "",
  ].filter(Boolean).join(" ");

  return `
    <h1>${esc(a)} vs. ${esc(b)} Box Score</h1>
    ${meta}
    <div class="box-score-summary" aria-label="Final score">${summary}</div>
    ${quarters}
    <p class="muted small">★ Starter. Shooting lines show makes–attempts. FD = fouls drawn.
      ${hasBlocksReceived ? "BLK REC = shots blocked by opponents." : ""}
      ${hasOFD ? "OFD is reproduced as labeled on the sheet." : ""}
      ${esc(DATA.meta.box_score_source || (sheet ? `Source: ${DATA.meta.source}.` : ""))}</p>
    ${sheetNote ? `<p class="muted small">${esc(sheetNote)}</p>` : ""}
    ${game.box_score_note ? `<p class="muted small">${esc(game.box_score_note.text)}
      ${game.box_score_note.source ? `<a href="${esc(game.box_score_note.source)}">Game recap</a>` : ""}</p>` : ""}
    ${boxes}
    ${analysis}`;
}

const FINAL_FOUR_PICKS = [
  ["NU", "DLSU"],
  ["UP", "DLSU"],
  ["UP", "FEU"],
  ["NU", "FEU"],
];

function finalFourScenario(top, qualified) {
  const secondSeedOpponent = top === "NU" ? "UP" : "NU";
  const fourthSeedOpponent = qualified === "DLSU" ? "FEU" : "DLSU";
  const records = Object.fromEntries(Object.keys(DATA.teams).map((team) => [team, { w: 0, l: 0 }]));
  // Game 55 was the last completed game before the Nov 28 doubleheader.
  for (const game of DATA.games.filter((g) => g.game_id <= 55)) {
    const aWon = game.score_a > game.score_b;
    records[game.team_a][aWon ? "w" : "l"]++;
    records[game.team_b][aWon ? "l" : "w"]++;
  }
  for (const [winner, loser] of [[top, secondSeedOpponent], [qualified, fourthSeedOpponent]]) {
    records[winner].w++;
    records[loser].l++;
  }
  const rows = [
    [top, "1", "Final Four · twice-to-beat"],
    [secondSeedOpponent, "T-2", "Final Four · playoff for No. 2"],
    [qualified, "T-2", "Final Four · playoff for No. 2"],
    [fourthSeedOpponent, "T-4", "Playoff for the last Final Four berth"],
    ["UST", "T-4", "Playoff for the last Final Four berth"],
    ["ADMU", "6", "Eliminated"],
    ["ADU", "7", "Eliminated"],
    ["UE", "8", "Eliminated"],
  ].map(([team, place, status]) => ({ team, place, status, ...records[team] }));
  return { top, qualified, secondSeedOpponent, fourthSeedOpponent, rows };
}

// ---------- standings race (games over .500 after each game, above Results) ----------

let standingsRaceTeam = { season: null, team: null };

// Each team's games over .500 after each of its games. Only for a stage whose decided games are all dated
// (otherwise their order is unknown) and match every team's W-L; null when the race cannot be drawn.
function standingsRace(data, stage) {
  const standings = data.stages[stage]?.standings || [];
  const played = data.games.filter((g) => gameInStage(g, stage)
    && Number.isFinite(g.score_a) && Number.isFinite(g.score_b) && g.score_a !== g.score_b);
  if (played.length < 2 || !standings.length || played.some((g) => !g.date || Number.isNaN(Date.parse(g.date)))) return null;
  const ordered = played.map((g, i) => ({ g, i }))
    .sort((a, b) => Date.parse(a.g.date) - Date.parse(b.g.date) || a.i - b.i).map(({ g }) => g);
  const lines = new Map(standings.map((r) => [r.team, { key: r.team, label: r.team, values: [0], games: [] }]));
  for (const g of ordered) {
    for (const [team, opp, us, them] of [[g.team_a, g.team_b, g.score_a, g.score_b], [g.team_b, g.team_a, g.score_b, g.score_a]]) {
      const line = lines.get(team);
      if (!line) return null;
      line.values.push(line.values.at(-1) + (us > them ? 1 : -1));
      line.games.push({ game: g, opp, us, them });
    }
  }
  const matches = standings.every((r) => {
    const line = lines.get(r.team);
    return line.games.filter((x) => x.us > x.them).length === r.w && line.games.length === r.w + r.l;
  });
  return matches ? [...lines.values()] : null;
}

// "6–1" after game i of a race line.
function raceRecord(line, i) {
  const wins = line.games.slice(0, i).filter((x) => x.us > x.them).length;
  return `${wins}–${i - wins}`;
}

function standingsRaceMarkup() {
  if (current.stage !== "season") return "";
  const race = standingsRace(DATA, "season");
  if (!race) return "";
  if (standingsRaceTeam.season !== DATA.meta.key || !race.some((l) => l.key === standingsRaceTeam.team)) {
    standingsRaceTeam = { season: DATA.meta.key, team: race[0].key };
  }
  const buttons = race.map((l) => `<button type="button" data-race-team="${esc(l.key)}" class="${l.key === standingsRaceTeam.team ? "active" : ""}"
    aria-pressed="${l.key === standingsRaceTeam.team}" title="${esc(teamName(l.key))}">${esc(l.label)}</button>`).join("");
  return chartSlot(`<section class="card trend-card" aria-labelledby="standings-race-title">
      <div class="trend-head">
        <h3 id="standings-race-title">Games over .500, game by game</h3>
        <div class="seg race-teams" role="group" aria-label="Team to follow">${buttons}</div>
      </div>
      <div class="line-chart race-chart" data-race-chart></div>
      <p class="muted small trend-summary" data-race-summary></p>
    </section>`, (slot) => bindStandingsRace(slot, race));
}

function bindStandingsRace(slot, race) {
  const box = slot.querySelector("[data-race-chart]");
  const draw = () => {
    const line = race.find((l) => l.key === standingsRaceTeam.team);
    const n = line.games.length;
    drawRaceChart(box, {
      series: race, selected: line.key, format: (v) => (v > 0 ? `+${v}` : String(v)),
      tip: (i) => {
        const x = line.games[i - 1];
        if (!x) return { value: "", detail: "", aria: `Game ${i}` };
        const result = `${x.us > x.them ? "W" : "L"} ${x.us}–${x.them}`;
        return { value: `${raceRecord(line, i)} (${marginText(line.values[i])})`,
          detail: `${line.key} game ${i}: ${result} vs ${x.opp}${x.game.date ? ` · ${x.game.date}` : ""}`,
          aria: `${teamName(line.key)} after game ${i}: ${raceRecord(line, i)}, ${result} vs ${x.opp}` };
      },
      onSelect: (key) => {
        standingsRaceTeam.team = key;
        slot.querySelectorAll("[data-race-team]").forEach((b) => {
          const on = b.dataset.raceTeam === key;
          b.classList.toggle("active", on);
          b.setAttribute("aria-pressed", String(on));
        });
        draw();
      },
    });
    slot.querySelector("[data-race-summary]").textContent = `Wins minus losses after each game. ${teamName(line.key)} finished `
      + `${raceRecord(line, n)} (${marginText(line.values[n])}). Pick a team or click a line to follow it.`;
  };
  bindChartButtons(slot, "data-race-team", (key) => { standingsRaceTeam.team = key; draw(); });
  keepChartSized(box, draw);
}
