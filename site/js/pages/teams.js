// Teams, team pages and coaching records.

function teamCols() {
  const cats = DATA.meta.team_cats;
  const c = (k, label, opts = {}) => ({ ...statCol(k, label, opts), title: cats[k] ? cats[k].label : "" });
  if (isLimited() && !DATA.meta.box_score_archive) {  // score-only seasons; box-score seasons get every column
    return [
      { key: "team", label: "Team", left: true, sticky: true, render: (r) => teamLink(r.team, { full: true }), sortValue: (r) => teamName(r.team) },
      { key: "gp", label: "GP" }, c("pts", "PTS"), c("opp_pts", "OPP"), c("diff", "DIFF", { fmt: signed }),
    ];
  }
  return [
    { key: "team", label: "Team", left: true, sticky: true, render: (r) => teamLink(r.team, { full: true }), sortValue: (r) => teamName(r.team) },
    { key: "gp", label: "GP" },
    c("pts", "PTS"), c("opp_pts", "OPP"), c("diff", "DIFF", { fmt: signed }),
    c("reb", "REB"), c("ast", "AST"), c("stl", "STL"), c("blk", "BLK"), c("tov", "TO"),
    c("fgm", "FGM"), c("fga", "FGA"), c("fg_pct", "FG%"),
    c("fg3m", "3PM"), c("fg3a", "3PA"), c("fg3_pct", "3P%"),
    c("ftm", "FTM"), c("fta", "FTA"), c("ft_pct", "FT%"),
    c("off_rtg", "ORTG"), c("def_rtg", "DRTG"), c("net_rtg", "NET", { fmt: signed }),
  ];
}

const coachId = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
const coachStints = (coach) => [coach.previous, coach, coach.acting].filter(Boolean);

function coachAssignments(id) {
  const assignments = [];
  for (const [season, teams] of Object.entries(TEAM_COACHES)) {
    for (const [code, coach] of Object.entries(teams)) {
      const stint = coachStints(coach).find((s) => coachId(s.name) === id);
      if (stint) assignments.push({ season, code, coach, stint });
    }
  }
  return assignments.reverse();
}

function coachGames(data, code, coach, stint) {
  const assignedElsewhere = new Set(coachStints(coach).filter((s) => s !== stint).flatMap((s) => s.gameIds || []));
  return data.games.filter((game) => (game.team_a === code || game.team_b === code)
    && !["scheduled", "upcoming"].includes(game.stage)
    && Number.isFinite(game.score_a) && Number.isFinite(game.score_b) && game.score_a !== game.score_b
    && (stint.gameIds ? stint.gameIds.includes(game.game_id) : !assignedElsewhere.has(game.game_id)));
}

function coachRecord(games, code) {
  const wins = games.filter((g) => (g.score_a > g.score_b ? g.team_a : g.team_b) === code).length;
  return { wins, losses: games.length - wins };
}

const coachRecordText = ({ wins, losses }) => `${wins}–${losses}`;

function coachPostseasonAccolades(data, code, games, isLeadCoach) {
  const playoffs = data.playoffs;
  const finalsIds = playoffs?.finals?.games || [];
  const isFinals = (game) => game.stage === "playoffs" && (finalsIds.includes(game.game_id) || /^finals\b/i.test(game.round || ""));
  const coachedFinals = games.filter(isFinals);
  const semifinals = playoffs?.semis
    || playoffs?.rounds?.find((round) => /^semifinals\b/i.test(round.name))?.series || [];
  const series = semifinals.find((match) => match.teams.includes(code));
  const played = series?.games || [];
  const qualified = series && (played.length ? games.some((game) => played.includes(game.game_id)) : isLeadCoach);
  let honor = qualified ? "Final Four" : "";
  if (coachedFinals.length) {
    const titleGame = data.games.findLast((game) => isFinals(game) && (game.team_a === code || game.team_b === code)
      && (game.score_a > game.score_b ? game.team_a : game.score_b > game.score_a ? game.team_b : null) === code);
    honor = playoffs?.champion === code && coachedFinals.includes(titleGame) ? "Champion" : "Finalist";
  }
  const advantage = series?.rule === "ttb" ? series.teams[series.seeds?.findIndex((seed) => seed === 1 || seed === 2)]
    : playoffs?.semis && series?.teams.find((team) => playoffs.seeds?.slice(0, 2).includes(team));
  let ttb = "";
  if (advantage && series.winner && series.winner !== advantage && games.some((game) => game.game_id === played.at(-1))) {
    ttb = code === advantage ? "TTB" : code === series.winner ? "Comeback" : "";
  }
  return { honor, ttb };
}

function coachAccoladeBadge(label, season = "") {
  const badges = {
    Champion: ["gold", icon("trophy"), "Won the championship"],
    Finalist: ["silver", icon("trophy"), "Reached the Finals"],
    "Final Four": ["clover", '<span aria-hidden="true">🍀</span>', "Reached the Final Four"],
    TTB: ["ttb", "", "Lost a series while holding the twice-to-beat advantage"],
    Comeback: ["comeback", "", "Won a series against a team with the twice-to-beat advantage"],
  };
  if (!label) return "";
  const [style, symbol, meaning] = badges[label];
  return `<span class="badge coach-badge coach-badge-${style}" title="${meaning}">${symbol}${season ? `Season ${esc(season)} · ` : ""}${label}</span>`;
}

function coachAccoladeLegend() {
  return `<div class="coach-legend small muted" aria-label="Coach accolade legend">
    <strong>Accolade legend</strong>
    ${["Champion", "Finalist", "Final Four", "TTB", "Comeback"].map((label) => coachAccoladeBadge(label)).join("")}
    <span>TTB means lost with twice-to-beat. Comeback means won against twice-to-beat.</span>
  </div>`;
}

let coachSeasonData = {};

function pageCoach(id) {
  const assignments = coachAssignments(id);
  if (!assignments.length) return "<h1>Coach not found</h1>";
  const rows = assignments.map(({ season, code, coach, stint }) => {
    const data = coachSeasonData[season];
    const games = coachGames(data, code, coach, stint);
    return {
      season, code, name: stint.name, team: data.teams[code], gp: games.length,
      ...coachPostseasonAccolades(data, code, games, coach === stint),
      ...coachRecord(games, code),
      regular: coachRecord(games.filter((g) => gameInStage(g, "season")), code),
      extra: coachRecord(games.filter((g) => g.stage === "extra"), code),
      playoffs: coachRecord(games.filter((g) => g.stage === "playoffs"), code),
    };
  });
  const [latest] = rows;
  const finalFour = rows.filter((row) => row.honor);
  const finals = finalFour.filter((row) => row.honor !== "Final Four");
  const championships = finals.filter((row) => row.honor === "Champion").length;
  const sum = (key, split) => rows.reduce((total, row) => total + (split ? row[split][key] : row[key]), 0);
  const career = { gp: sum("gp"), wins: sum("wins"), losses: sum("losses") };
  for (const split of ["regular", "extra", "playoffs"]) {
    career[split] = { wins: sum("wins", split), losses: sum("losses", split) };
  }
  const pct = (row) => row.gp ? `${(100 * row.wins / row.gp).toFixed(1)}%` : "—";
  const stats = [
    { key: "gp", label: "GP" }, { key: "wins", label: "W" }, { key: "losses", label: "L" },
    { key: "pct", label: "Win %", render: pct },
    { key: "regular", label: "Regular season", render: (row) => coachRecordText(row.regular) },
    { key: "extra", label: "Extra Games", render: (row) => coachRecordText(row.extra) },
    { key: "playoffs", label: "Playoffs", render: (row) => coachRecordText(row.playoffs) },
  ];
  const seasons = [
    { key: "season", label: "Season", left: true, render: (row) => seasonLabel(row.season) },
    { key: "team", label: "Team", left: true, render: (row) =>
      `<a href="${href("team/" + row.code, "season", row.season)}">${esc(row.team)}</a>` },
    { key: "honor", label: "Accolades", left: true, render: (row) =>
      coachAccoladeBadge(row.honor) + coachAccoladeBadge(row.ttb) || "—" },
    ...stats,
  ];
  return `<section class="card player-profile" data-team="${esc(latest.code)}" aria-labelledby="coach-name">
      ${teamLogo(latest.code, "player-watermark")}
      <div class="player-head"><div class="player-identity">
        <h1 id="coach-name">${esc(latest.name)}</h1>
        <a class="player-team" href="${href("team/" + latest.code, "season", latest.season)}">${esc(latest.team)} · ${seasonLabel(latest.season)}</a>
      </div></div>
      <dl class="player-details">
        <div><dt>Career W–L</dt><dd>${coachRecordText(career)}</dd></div>
        <div><dt>Games coached</dt><dd>${career.gp}</dd></div>
        <div><dt>Win percentage</dt><dd>${pct(career)}</dd></div>
        ${finalFour.length ? `<div><dt>Championships</dt><dd>${championships}</dd></div>
        <div><dt>Finals appearances</dt><dd>${finals.length}</dd></div>
        <div><dt>Final Four appearances</dt><dd>${finalFour.length}</dd></div>` : ""}
      </dl>
      ${finalFour.length ? `<p aria-label="Season accolades">${finalFour.map((row) =>
        coachAccoladeBadge(row.honor, row.season) + coachAccoladeBadge(row.ttb, row.season)).join(" ")}</p>` : ""}
    </section>
    <h2>Career totals</h2>
    <p class="muted small">Records cover completed UAAP men's games from Seasons ${Object.keys(TEAM_COACHES).at(0)}–${Object.keys(TEAM_COACHES).at(-1)}. The total includes regular-season games, Extra Games and playoffs.</p>
    ${table("coach-career", stats, [career], { sortable: false, scrollLabel: "Coach career totals" })}
    <h2>Season history</h2>
    ${coachAccoladeLegend()}
    ${table("coach-seasons", seasons, rows, { sortable: false, scrollLabel: "Coach season history" })}`;
}

function teamCoachLines(code) {
  const coach = TEAM_COACHES[DATA.meta.key]?.[code];
  if (!coach) return "";
  const role = coach.interim ? "Interim head coach" : "Head coach";
  const line = (stint) => {
    const games = coachGames(DATA, code, coach, stint);
    const { honor, ttb } = coachPostseasonAccolades(DATA, code, games, coach === stint);
    return `
    <p class="team-coach small muted">
      ${icon("clipboard")}
      <span>${stint.label || role}: <strong><a href="${href("coach/" + coachId(stint.name))}">${esc(stint.name)}</a></strong>
        <span class="coach-record" title="Season win–loss record">(${coachRecordText(coachRecord(games, code))})</span>${coachAccoladeBadge(honor)}${coachAccoladeBadge(ttb)}</span>
    </p>`;
  };
  // consultants and notes are shown without a record: the listed head coach carries the season
  const consultant = coach.consultant ? `
    <p class="team-coach small muted">${icon("user")}<span>Active consultant: <strong>${esc(coach.consultant)}</strong></span></p>` : "";
  const note = coach.note ? `<p class="team-coach small muted">${icon("info")}<span>${esc(coach.note)}</span></p>` : "";
  return coachStints(coach).map(line).join("") + consultant + note;
}

// Box-score seasons still missing games (Season 81): team stats cover only the games on file.
function teamCoverageNotice(stage = current.stage) {
  const coverage = DATA.stages[stage]?.stats_coverage;
  if (!coverage || coverage.complete) return "";
  return `<p class="card limited-note" role="note">Team statistics on this page use the ${coverage.available} of
    ${coverage.total} games with box scores, so GP counts each team's games on file. Records and standings use every
    final score.</p>`;
}

function pageTeams() {
  if (DATA.meta.standings_snapshot && current.stage === "season" && DATA.stages.season.teams.length !== DATA.stages.season.standings.length) return `<h1>${seasonName()} Teams</h1>${limitedNotice("Team records on this page are the published win-loss records.")}${table("historical-teams", [
    {key:"team",label:"Team",left:true,render:(row)=>teamLink(row.team,{full:true})},
    {key:"w",label:"W"},{key:"l",label:"L"},{key:"pct",label:"PCT",render:(row)=>num(row.pct,3)}
  ], DATA.stages.season.standings, {sortable:false})}`;

  const rows = DATA.stages[current.stage].teams;
  const coachList = TEAM_COACHES[DATA.meta.key];
  const coaches = Object.keys(coachList || {}).map((code) => `
    <li class="card team-coach-card">
      ${teamLink(code, { full: true })}
      ${teamCoachLines(code)}
    </li>`).join("");
  return `
    <h1>${stageLabel(current.stage)} Team Stats</h1>
    ${DATA.meta.box_score_archive ? teamCoverageNotice() : limitedNotice("Team scoring averages come from the final scores.")}
    ${coachList ? `<section aria-labelledby="team-coaches-heading">
      <h2 id="team-coaches-heading">${seasonName()} Coaches</h2>
      ${coachAccoladeLegend()}
      <ul class="team-coaches-grid">${coaches}</ul>
    </section>` : ""}
    <p class="muted small">Per-game averages. #n = rank among the ${Object.keys(DATA.teams).length} teams (for OPP, TO and DRTG, lower is better).
      ORTG/DRTG = points scored/allowed per 100 possessions.</p>
    ${table("teams", teamCols(), rows, { defaultKey: "pts", scrollLabel: "Team stats" })}`;
}

function pageTeam(code) {
  if (!Object.hasOwn(DATA.teams, code)) return `<p>Team not found.</p>`;
  const records = stageIds().map((sid) => {
    const s = DATA.stages[sid].standings.find((r) => r.team === code);
    return s ? `<div class="card team-stage-record"><div class="muted small">${stageLabel(sid)}</div>
      <div class="team-stage-value">${s.w ?? "?"}-${s.l ?? "?"}</div>
      <div class="small muted">#${s.rank} in standings</div></div>` : "";
  }).join("");

  const ts = DATA.stages[current.stage].teams.find((t) => t.team === code);
  const roster = DATA.stages[current.stage].players.filter((p) => p.team === code);
  const dnp = playersWithoutAppearances().filter((p) => p.team === code);
  const games = DATA.games.filter((g) => (g.team_a === code || g.team_b === code) &&
    gameInStage(g, current.stage));
  const gameRows = games.map((g) => {
    const home = g.team_a === code;
    const us = home ? g.score_a : g.score_b, them = home ? g.score_b : g.score_a;
    const opp = home ? g.team_b : g.team_a;
    return `<tr><td class="left">${g.date ? esc(g.date) : "?"}</td><td class="left">${esc(g.round || stageLabel(g.stage))}</td>
      <td class="left">${teamLink(opp)}</td>
      <td class="left">${boxScoreLink(g.game_id, `${us > them ? "W" : "L"} ${us}–${them}`, us > them, `${code} vs. ${opp}`)}</td></tr>`;
  }).join("");

  return `
    <div class="team-overview" data-team="${esc(code)}">
      <div class="team-heading">
        ${teamLogo(code)}
        <div>
          <h1>${esc(teamName(code))}</h1>
          ${teamCoachLines(code)}
        </div>
      </div>
      <div class="team-stage-grid">${records}</div>
    </div>
    <h2>${stageLabel(current.stage)} team averages</h2>
    ${teamCoverageNotice()}
    ${ts ? table("team-one", teamCols().slice(1), [ts], { sortable: false, scrollLabel: "Team averages" }) : "<p class='muted'>Statistics unavailable.</p>"}
    ${!hasBoxScoreStats() ? (DATA.published_roster?.teams[code] ? publishedRosterTable(DATA.published_roster, code) : "")
      + teamOfficialPlayers(code) : `<h2>Roster · ${stageLabel(current.stage)}</h2>
    ${statsCoverageNotice()}
    ${rosterEligibilityLegend()}
    ${table("roster", playerCols({ showTeam: false, showEligibility: true }), roster, { defaultKey: "pts", scrollLabel: "Roster stats" })}
    ${dnpRoster("roster-dnp", dnp, false)}
    ${DATA.published_roster?.teams[code] ? `<details class="card">
      <summary>Official lineup and reserves</summary>
      ${publishedRosterTable(DATA.published_roster, code)}
    </details>` : ""}`}
    <h2>Games</h2>
    ${teamMarginChartMarkup(code, games)}
    <div class="table-wrap" tabindex="0" role="region" aria-label="Team game results"><table><thead><tr><th class="left">Date</th><th class="left">Round</th><th class="left">Opponent</th><th class="left">Result</th></tr></thead>
    <tbody>${gameRows}</tbody></table></div>`;
}

// a team's players in the official awards and leader lists (seasons without box scores)
function teamOfficialPlayers(code) {
  const A = DATA.awards || {}, O = DATA.official || {};
  const notes = new Map();
  const add = (p, text) => {
    if (!p || p.team !== code) return;
    const key = p.id || p.full_name;
    if (!notes.has(key)) notes.set(key, { p, items: [] });
    notes.get(key).items.push(text);
  };
  add(A.mvp, "MVP"); add(A.roy, "Rookie of the Year"); add(A.finals_mvp, "Finals MVP"); add(A.fsa, "Best FSA");
  add(A.dpoy, "Defensive Player of the Year"); add(A.mip, "Most Improved Player");
  (A.mythical || []).forEach((p) => add(p, "Mythical Five"));
  (O.sp_leaders || []).forEach((p, i) => add(p, `No. ${i + 1} in SPs (${rtNum(p.value)})`));
  (O.stat_leaders || []).forEach((p) => add(p, `${p.cat} leader (${p.value})`));
  (DATA.player_of_the_week || []).forEach((w) => w.full_name && add(w, `Player of the Week (${w.week})`));
  (O.fsa || []).forEach((p) => add(p, "Foreign student-athlete"));
  const rows = [...notes.values()].map(({ p, items }) =>
    `<li><strong>${officialPlayerName(p)}</strong><span class="muted small">${esc(items.join(" · "))}</span></li>`).join("");
  return `<h2>Notable players · ${seasonName()}</h2>
    ${rows ? `<ul class="notable-list">${rows}</ul>` : '<p class="muted">No players from this team appear in the official award or leader lists.</p>'}
    <p class="small muted">Full rosters and player stats aren't available for this season.</p>`;
}

// ---------- point margin chart (above the Games table) ----------

// The team's decided games in the stage, in game order, with the margin from its side.
function teamMarginRows(code, games) {
  return games.filter((g) => Number.isFinite(g.score_a) && Number.isFinite(g.score_b) && g.score_a !== g.score_b)
    .map((g) => {
      const home = g.team_a === code;
      const us = home ? g.score_a : g.score_b, them = home ? g.score_b : g.score_a;
      return { game: g, opp: home ? g.team_b : g.team_a, us, them, margin: us - them };
    });
}

const marginText = (v) => chartMinus(v > 0 ? `+${v}` : String(v));

function teamMarginChartMarkup(code, games) {
  const rows = teamMarginRows(code, games);
  if (rows.length < 2) return "";
  return chartSlot(`<section class="card trend-card" aria-labelledby="team-margin-title">
      <div class="trend-head"><h3 id="team-margin-title">Point margin, game by game</h3></div>
      <div class="line-chart" data-margin-chart></div>
      <p class="muted small trend-summary" data-margin-summary></p>
    </section>`, (slot) => bindTeamMarginChart(slot, rows));
}

function bindTeamMarginChart(slot, rows) {
  const box = slot.querySelector("[data-margin-chart]");
  const best = rows.reduce((b, r, i) => (r.margin > rows[b].margin ? i : b), 0);
  const worst = rows.reduce((b, r, i) => (r.margin < rows[b].margin ? i : b), 0);
  const bars = rows.map((r) => {
    const result = `${r.margin > 0 ? "W" : "L"} ${r.us}–${r.them}`;
    const when = [r.game.date, r.game.round || stageLabel(r.game.stage)].filter(Boolean).join(" · ");
    return { value: r.margin, muted: r.margin < 0, label: r.opp,
      tipValue: `${result} (${marginText(r.margin)})`, tipDetail: `vs ${r.opp}${when ? ` · ${when}` : ""}`,
      ariaLabel: `${result} vs ${r.opp}, margin ${marginText(r.margin)}${when ? `, ${when}` : ""}. Open the box score`,
      url: href("game/" + encodeURIComponent(r.game.game_id)) };
  });
  const wins = rows.filter((r) => r.margin > 0).length;
  const average = rows.reduce((sum, r) => sum + r.margin, 0) / rows.length;
  slot.querySelector("[data-margin-summary]").textContent = [
    `${wins}–${rows.length - wins}, average margin ${chartMinus(signed(average))}.`,
    wins ? `Biggest win: ${marginText(rows[best].margin)} vs ${rows[best].opp}.` : "",
    wins < rows.length ? `Worst loss: ${marginText(rows[worst].margin)} vs ${rows[worst].opp}.` : "",
    "Wins rise above the line, losses fall below it.",
  ].filter(Boolean).join(" ");
  keepChartSized(box, () => drawColumnChart(box, { bars, format: (v, tick) => (tick ? String(v) : marginText(v)),
    labelled: [wins ? best : -1, wins < rows.length ? worst : -1].filter((i) => i >= 0) }));
}
