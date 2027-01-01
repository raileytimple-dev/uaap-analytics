// League leaders, full category rankings and the Players list.

let leaderFilter = "all"; // all | local | fsa

function filterByOrigin(players) {
  if (!fsaEra()) return players;
  if (leaderFilter === "fsa") return players.filter((p) => p.fsa);
  if (leaderFilter === "local") return players.filter((p) => !p.fsa);
  return players;
}

function originToggle() {
  if (!fsaEra()) return "";
  return `<div class="seg" id="origin-seg">
    ${["all", "local", "fsa"].map((k) => `<button type="button" data-origin="${k}" aria-pressed="${leaderFilter === k}" class="${leaderFilter === k ? "active" : ""}">
      ${{ all: "All players", local: "Locals", fsa: "FSA" }[k]}</button>`).join("")}</div>`;
}

function bindOriginToggle() {
  document.querySelectorAll("[data-origin]").forEach((b) =>
    (b.onclick = () => { leaderFilter = b.dataset.origin; render(); }));
}

function rankedFor(cat) {
  return filterByOrigin(DATA.stages[current.stage].players)
    .filter((p) => playerStatRanks(p)[cat])
    .sort((a, b) => playerStatRanks(a)[cat] - playerStatRanks(b)[cat]);
}

function pageLeadersLimited() {
  const O = DATA.official || {};
  return `
    <h1>${seasonName()} League Leaders</h1>
    ${limitedNotice("These are the official season leaders.")}
    ${O.stat_leaders?.length ? `<h2>Season stat leaders</h2>
      <p class="muted small">${esc(O.stat_leaders_note || "Official averages")}.</p>
      ${officialLeaderTable("official-stats", O.stat_leaders, "Average")}` : ""}
    ${O.sp_leaders?.length ? `<h2>Statistical Points leaders</h2>
      <p class="muted small">${esc(O.sp_leaders_note || "Official Statistical Points")}.</p>
      ${officialLeaderTable("official-sp-leaders", O.sp_leaders, "SP", { rank: true, decimals: RT().decimals })}` : ""}`;
}

function pageLeaders() {
  if (!hasBoxScoreStats()) return pageLeadersLimited();
  const cats = DATA.meta.player_cats;
  const cards = LEADER_CATS.map((cat) => {
    const top = rankedFor(cat).slice(0, 5);
    const cols = [
      { key: "rank", label: "#", render: (p) => esc(playerStatRanks(p)[cat]) },
      { key: "player", label: "Player", left: true, render: playerLink },
      { key: "team", label: "Team", left: true, render: (p) => teamLink(p.team) },
      { key: cat, label: cat.endsWith("pct") ? "%" : "Avg", render: (p) => cat === "sp"
        ? `<strong>${rtNum(p.sp)}</strong>` : `<strong>${num(p[cat])}</strong>` },
    ];
    return `<section class="card leader-card">
      <h3>${esc(cats[cat])}${cat.endsWith("pct") ? "" : " per game"} <a class="icon-link" href="${href("rankings/" + cat)}">Full ranking${icon("chevron-right")}</a></h3>
      ${table("leader-" + cat, cols, top, { sortable: false, compact: true, empty: "No qualified players yet." })}
    </section>`;
  }).join("");

  const R = DATA.meta.rules;
  return `
    <h1>${stageLabel(current.stage)} League Leaders</h1>
    ${statsCoverageNotice()}
    <div class="filters">${originToggle()}</div>
    <div class="leader-grid">${cards}</div>
    <p class="note">Numbers on the left are ranks among qualified players${partialBoxScoreStats() ? " in the uploaded games" : ""}.
      To qualify, a player must play in at least ${R.min_games_share * 100}% of his team's ${partialBoxScoreStats() ? "uploaded " : ""}games in the stage.
      FG% and FGM also need ${R.min_fga_total}+ total FGA; 3P% and 3PM need ${R.min_3pa_total}+ total 3PA;
      FT% and FTM need ${R.min_fta_total}+ total FTA.</p>`;
}

function pageRanking(cat) {
  if (!hasBoxScoreStats()) return pageLeadersLimited();
  const label = DATA.meta.player_cats[cat];
  if (!label) return `<p>Unknown category.</p>`;
  const rows = rankedFor(cat);
  const cols = [
    { key: "rank", label: "Rank", render: (p) => `<strong>${playerStatRanks(p)[cat]}</strong>` },
    { key: "player", label: "Player", left: true, render: playerLink },
    { key: "team", label: "Team", left: true, render: (p) => teamLink(p.team) },
    { key: "gp", label: "GP" },
    { key: cat, label: esc(label), render: (p) => cat === "sp"
      ? `<strong>${rtNum(p.sp)}</strong>` : `<strong>${num(p[cat])}</strong>` },
  ];
  if (PCT_SUPPORT[cat]) {
    const [m, a] = PCT_SUPPORT[cat];
    cols.push({ key: m, label: m.toUpperCase().replace("FG3", "3P") + "/G", render: (p) => num(p[m]) });
    cols.push({ key: a, label: a.toUpperCase().replace("FG3", "3P") + "/G", render: (p) => num(p[a]) });
    cols.push({ key: "tot", label: "Total", render: (p) => `${p.totals[m]}-${p.totals[a]}` });
  } else {
    cols.push({ key: "tot", label: "Total", render: (p) => num(p.totals[cat], cat === "min" ? 1 : 0) });
  }
  const others = LEADER_CATS.map((c) =>
    `<a href="${href("rankings/" + c)}" class="cat-pill${c === cat ? " active" : ""}"${c === cat ? ' aria-current="page"' : ""}>${esc(DATA.meta.player_cats[c])}</a>`).join("");
  return `
    <h1>${stageLabel(current.stage)} Ranking: ${esc(label)}</h1>
    ${statsCoverageNotice()}
    <div class="filters">${originToggle()}</div>
    <nav class="cat-pills" aria-label="Ranking categories">${others}</nav>
    ${table("ranking", cols, rows, { sortable: false, scrollLabel: label + " rankings", empty: "No qualified players yet." })}`;
}

// filters for the players page
const pf = { team: "", q: "", qualified: false };

function qualifiedForPlayerColumn(player, key) {
  if (!playerStatsQualified(player)) return false;
  const rules = DATA.meta.rules;
  if (key === "fg_pct" || key === "fgm") return player.totals.fga >= rules.min_fga_total;
  if (key === "fg3_pct" || key === "fg3m") return player.totals.fg3a >= rules.min_3pa_total;
  if (key === "ft_pct" || key === "ftm") return player.totals.fta >= rules.min_fta_total;
  return true;
}

function playerRosterCols(showTeam = true, showEligibility = false) {
  const cols = [
    { key: "player", label: "Player", left: true, sticky: true,
      render: (p) => playerLink(p) + (showEligibility ? rosterEligibilityBadges(p, { rookie: false }) : ""), sortValue: playerLabel },
  ];
  if (showTeam) cols.push({ key: "team", label: "Team", left: true, render: (p) => teamLink(p.team), sortValue: (p) => p.team });
  cols.push(
    { key: "jersey", label: "#", title: "Jersey number", render: (p) => esc(p.jersey), sortValue: (p) => Number(p.jersey) },
    ...(!isNcaa() ? [{ key: "position", label: "POS", title: "Position", value: (p) => p.position || DATA.player_profiles?.[p.id]?.position,
      render: (p) => esc(p.position || DATA.player_profiles?.[p.id]?.position || "—") }] : []),
  );
  return cols;
}

function playerCols({ showTeam = true, showYear = false, showEligibility = false } = {}) {
  return [
    ...playerRosterCols(showTeam, showEligibility),
    ...(showYear ? [{ key: "year", label: "Year", left: true,
      sortValue: (p) => playerSeasonStanding(p).rank,
      render: (p) => esc(playerSeasonStanding(p).label || "—"),
    }] : []),
    { key: "gp", label: "GP" }, { key: "gs", label: "GS" },
    ...(hasBoxScoreStats() ? [playerSpColumn()] : []),
    statCol("pts", "PTS"), statCol("min", "MIN"), statCol("reb", "REB"), statCol("ast", "AST"),
    statCol("stl", "STL"), statCol("blk", "BLK"), statCol("tov", "TO", { rank: false }),
    statCol("pf", "PF", { rank: false }), statCol("plus_minus", "+/-", { rank: false, fmt: signed }),
    statCol("fgm", "FGM"), statCol("fga", "FGA"), statCol("fg_pct", "FG%"),
    statCol("fg3m", "3PM"), statCol("fg3a", "3PA"), statCol("fg3_pct", "3P%"),
    statCol("ftm", "FTM"), statCol("fta", "FTA"), statCol("ft_pct", "FT%"),
  ];
}

function rosterPlayer(id, profile) {
  const [team] = id.split("|");
  return { id, team, player: profile.full_name, jersey: profile.jersey, fsa: profile.fsa };
}

function hasCompleteBoxScoreArchive() {
  return DATA.meta.box_score_archive && !DATA.meta.missing_box_scores?.length;
}

function seasonAppearanceIds() {
  return new Set([...DATA.stages.season.players, ...(DATA.stages.playoffs?.players || [])].map((p) => p.id));
}

function uaapRosterStatus(id, activeIds, listedStatus) {
  if (activeIds?.has(id)) return { label: "Lineup" };
  const reviewed = DATA.roster_review?.[id];
  if (reviewed) return reviewed;
  const profile = DATA.player_profiles?.[id];
  const label = listedStatus || profile?.lineup_status || profile?.roster_status;
  return { label: ["Lineup", "Reserve"].includes(label) ? label : "Unverified" };
}

function rosterStatusMarkup(status) {
  return status.source
    ? `<a href="${esc(status.source)}">${esc(status.label)}</a>`
    : esc(status.label);
}

function playersWithoutAppearances() {
  const profiles = Object.entries(DATA.player_profiles || {}).map(([id, profile]) => rosterPlayer(id, profile));
  if (isNcaa()) {
    const activeIds = seasonAppearanceIds();
    return profiles.filter((p) => !activeIds.has(p.id));
  }
  const stage = DATA.stages[current.stage];
  const teams = new Set(stage.standings.filter((team) => team.gp > 0).map((team) => team.team));
  const activeIds = new Set(stage.players.map((p) => p.id));
  const roster = new Map([...profiles, ...DATA.stages.season.players, ...(DATA.stages.playoffs?.players || [])]
    .map((p) => [p.id, p]));
  return [...roster.values()].filter((p) => teams.has(p.team) && !activeIds.has(p.id));
}

function dnpRoster(tableId, rows, showTeam = true) {
  if (!rows.length) return "";
  if (!isNcaa()) {
    const activeIds = seasonAppearanceIds();
    const cols = [...playerRosterCols(showTeam), {
      key: "status", label: "Roster status", left: true,
      render: (p) => rosterStatusMarkup(uaapRosterStatus(p.id, activeIds)),
    }];
    return `<h2>Reserves and other roster entries · ${stageLabel(current.stage)}</h2>
      ${table(tableId, cols, rows, { sortable: false, scrollLabel: "Reserves and other roster entries" })}`;
  }
  const cols = [{ key: "player", label: "Player", left: true,
    render: (p) => playerLink(p) + (!showTeam ? rosterEligibilityBadges(p, { rookie: false }) : "") }];
  if (showTeam) cols.push({ key: "team", label: "Team", left: true, render: (p) => teamLink(p.team) });
  const showReserves = hasCompleteBoxScoreArchive();
  cols.push({ key: "status", label: "Status", render: () => `<span class="status-tag">${showReserves ? "Reserve" : "DNP"}</span>` });
  return `<h2>${showReserves ? "Reserves" : "No appearances recorded"} · ${seasonName()}</h2>
    ${table(tableId, cols, rows, { sortable: false })}`;
}

function pagePlayersLimited() {
  const roster = DATA.published_roster;
  // Published historical seasons (72–75) have roster/ROY metadata but no
  // box-score archive. Keep the "no stats" notice while still exposing those
  // player cards instead of treating the season as an empty player list.
  const rosterOnly = (DATA.stages?.season?.players || []).filter((p) => p.roster_only || p.gp === 0);
  const rosterOnlyTable = !roster && rosterOnly.length ? `<h2>Published roster entries</h2>
    <p class="muted small">These cards contain roster and award metadata only; no statistical values are available for this season.</p>
    ${table("historical-roster", [
      { key: "player", label: "Player", left: true, render: (p) => playerLink(p) },
      { key: "team", label: "Team", left: true, render: (p) => teamLink(p.team) },
      { key: "position", label: "Position", render: (p) => esc(p.position || DATA.player_profiles?.[p.id]?.position || "—") },
    ], rosterOnly, { sortable: false, scrollLabel: "Published roster entries" })}` : "";
  return `
    <h1>${seasonName()} ${roster ? "Rosters" : "Players"}</h1>
    ${missingBirthdaysLink()}
    ${roster ? publishedRosterTable(roster) : limitedNotice("Player stats need box scores, which aren't available for this season.")}
    ${rosterOnlyTable}
    ${DATA.meta.box_score_archive ? `<div class="action-row">
      <a class="chip-link" href="${href("players", "season")}">Player stats${icon("chevron-right", "chip-chevron")}</a>
    </div>
    <h2>Available box scores</h2>
      <ul>${DATA.games.filter((game) => DATA.box_scores[game.game_id]).map((game) =>
        `<li><a href="${href("game/" + game.game_id)}">${esc(game.date)} · ${game.team_a} ${game.score_a}–${game.score_b} ${game.team_b}</a></li>`).join("")}</ul>` : ""}
    <div class="action-row">
      <a class="chip-link" href="${href("leaders")}">${icon("star")}Official stat leaders${icon("chevron-right", "chip-chevron")}</a>
      <a class="chip-link" href="${href("awards")}">${icon("award")}Awards and Mythical Five${icon("chevron-right", "chip-chevron")}</a>
      ${!isNcaa() ? `<a class="chip-link" href="${href("career-coverage", "season")}">Career stats coverage${icon("chevron-right", "chip-chevron")}</a>` : ""}
    </div>`;
}

function publishedRosterTable(roster, code) {
  const showRosterDetails = isLimited() || DATA.meta.box_score_archive;
  const activeIds = seasonAppearanceIds();
  const normalize = (value) => value.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "");
  const query = normalize(pf.q.trim());
  const teamFilter = code || pf.team;
  const teams = Object.entries(roster.teams).filter(([team]) => !teamFilter || team === teamFilter);
  const aliases = new Set(Object.entries(DATA.player_aliases || {})
    .filter(([alias]) => normalize(alias.split("|")[1]).includes(query))
    .map(([, id]) => id));
  const rows = teams.flatMap(([team, players]) => players
      .filter((player) => code || aliases.has(`${team}|${player.short_name}`) ||
        [player.name, player.short_name, playerDisplayName(`${team}|${player.short_name}`, player.short_name)]
          .some((name) => normalize(name).includes(query)))
      .map((player) => {
        const id = `${team}|${player.short_name}`;
        return { ...player, team, status: uaapRosterStatus(id, activeIds, player.status) };
      }));
  const cols = [
    ...(showRosterDetails ? [{ key: "jersey", label: "#" }] : []),
    { key: "name", label: "Player", left: true, render: (p) =>
      `<a href="${href("player/" + encodeURIComponent(`${p.team}|${p.short_name}`), "season")}" title="${esc(playerFullName({ id: `${p.team}|${p.short_name}`, full_name: p.name }))}">${esc(playerDisplayName(`${p.team}|${p.short_name}`, p.short_name))}</a>`
      + (code ? rosterEligibilityBadges({ id: `${p.team}|${p.short_name}` }) : "") },
    ...(!code ? [{ key: "team", label: "Team", left: true, render: (p) => teamLink(p.team) }] : []),
    { key: "status", label: "Roster status", left: true,
      sortValue: (p) => p.status.label, render: (p) => rosterStatusMarkup(p.status) },
    ...(showRosterDetails ? [
      { key: "position", label: "Position", left: true },
      { key: "height", label: "Height", left: true, render: (p) => p.height ? esc(formatPlayerHeight(p.height)) : "—" },
      { key: "year", label: "Listed year" },
    ] : []),
  ];
  const filters = code ? "" : `<div class="filters">
    <label class="search-field">${icon("search")}<span class="sr-only">Search players</span>
      <input type="search" id="pf-q" placeholder="Search player…" value="${esc(pf.q)}" /></label>
    <select id="pf-team" aria-label="Team"><option value="">All teams</option>
      ${Object.keys(roster.teams).map((team) =>
        `<option value="${esc(team)}"${pf.team === team ? " selected" : ""}>${esc(teamName(team))}</option>`).join("")}
    </select>
    <span class="muted small">${rows.length} listed ${rows.length === 1 ? "player" : "players"}</span>
  </div>`;
  const lineupTeams = roster.lineup_teams || [];
  const lineupNote = code
    ? (lineupTeams.includes(code) ? "Player names cross-checked against the Smart GigaPlay lineup graphic." : "")
    : (lineupTeams.length ? `Smart GigaPlay lineup coverage · ${lineupTeams.join(", ")}.` : "");
  return `${code && isLimited() ? "<h2>Roster</h2>" : ""}
    ${code && isLimited() ? rosterEligibilityLegend() : ""}
    <p class="muted small">${showRosterDetails ? `Playing years come from the published roster. ${DATA.meta.box_score_archive
        ? `${boxScoreCoverage(DATA, code)}.` : "Season 84 player box scores are incomplete."}
      <a href="${esc(roster.source)}">Roster source</a>
      ${esc(lineupNote)} ${esc(roster.lineup_notes?.[teamFilter] || "")}` : esc(roster.source_label)}</p>
    ${filters}
    ${table("published-roster", cols, rows, { sortable: false, scrollLabel: "Published roster",
      empty: "No roster entries match these filters." })}`;
}

function pagePlayers() {
  const archiveStats = DATA.meta.box_score_archive;
  if (isLimited() && !archiveStats) return pagePlayersLimited();
  const stagePlayers = DATA.stages[current.stage].players;
  const showRanks = !archiveStats || stagePlayers.some((player) => Object.keys(playerStatRanks(player)).length);
  const query = pf.q.trim().toLowerCase();
  const aliasMatches = new Set(Object.entries(DATA.player_aliases || {})
    .filter(([alias]) => alias.split("|")[1].toLowerCase().includes(query))
    .map(([, playerId]) => playerId));
  const matchesFilters = (p) => (!pf.team || p.team === pf.team) &&
    (!query || p.player.toLowerCase().includes(query) || playerLabel(p).toLowerCase().includes(query) ||
      aliasMatches.has(p.id) ||
      DATA.player_profiles?.[p.id]?.full_name?.toLowerCase().includes(query));
  let rows = filterByOrigin(stagePlayers).filter(matchesFilters);
  const dnp = pf.qualified ? [] : filterByOrigin(playersWithoutAppearances()).filter(matchesFilters);
  const selectedStat = (sortState.players || { key: "pts" }).key;
  if (pf.qualified) rows = rows.filter((p) => qualifiedForPlayerColumn(p, selectedStat));

  const shootingRule = {
    fg_pct: " + 30 FGA", fgm: " + 30 FGA",
    fg3_pct: " + 30 3PA", fg3m: " + 30 3PA",
    ft_pct: " + 30 FTA", ftm: " + 30 FTA",
  }[selectedStat] || "";

  const teamOpts = Object.keys(DATA.teams).sort().map((t) =>
    `<option value="${t}" ${pf.team === t ? "selected" : ""}>${t}</option>`).join("");
  return `
    <h1>${stageLabel(current.stage)} Player Stats</h1>
    ${statsCoverageNotice()}
    ${!isNcaa() ? `<div class="action-row">${missingBirthdaysLink()}</div>` : ""}
    <div class="filters">
      <label class="search-field">${icon("search")}<span class="sr-only">Search players</span>
        <input type="search" id="pf-q" placeholder="Search player…" value="${esc(pf.q)}" /></label>
      <select id="pf-team" aria-label="Team"><option value="">All teams</option>${teamOpts}</select>
      ${originToggle()}
      <label class="check" title="Applies the qualification rules for the selected stat"><input type="checkbox" id="pf-qual" ${pf.qualified ? "checked" : ""}/> Qualified only (50% of ${partialBoxScoreStats() ? "uploaded " : ""}team games${shootingRule})</label>
      <span class="muted small">${rows.length} ${rows.length === 1 ? "player" : "players"} · per-game averages · ${showRanks
        ? (partialBoxScoreStats() ? "#n = uploaded-game rank" : "#n = league rank") : esc(boxScoreCoverage(DATA, pf.team, current.stage))} · click a column to sort</span>
    </div>
    <p class="muted small">Year shows class standing or a documented One-and-done or Two-and-through designation. A dash means the year is unconfirmed.</p>
    ${table("players", playerCols({ showYear: true }), rows, {
      defaultKey: "pts", scrollLabel: "Player stats", empty: "No player stats match these filters.",
    })}
    ${dnpRoster("players-dnp", dnp)}`;
}

function bindPlayerFilters() {
  const q = document.getElementById("pf-q");
  if (!q) return;
  q.oninput = () => { pf.q = q.value; render(); const el = document.getElementById("pf-q"); el.focus(); el.setSelectionRange(el.value.length, el.value.length); };
  document.getElementById("pf-team").onchange = (e) => { pf.team = e.target.value; render(); };
  const qualified = document.getElementById("pf-qual");
  if (qualified) qualified.onchange = (e) => { pf.qualified = e.target.checked; render(); };
}
