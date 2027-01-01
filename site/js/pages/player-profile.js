// Player profile page: bio, eligibility, age and game log.

function playerBirthDetails(id) {
  if (isJuniors()) return null;
  return PLAYER_BIRTH_DETAILS.find(({ ids }) => ids.includes(id)) || basketballZoneBirth(id);
}

function playerBirthField(birth) {
  if (!birth) return "";
  const label = birth.date
    ? `<time datetime="${esc(birth.date)}">${esc(birth.label)}</time>`
    : esc(birth.label);
  const sourceNote = birth.inferred ? " (inferred from reports)" : birth.reported ? " (reported)" : "";
  return `<div><dt>${birth.date ? "Birthday" : "Birth information"}:</dt><dd>
    <a href="${esc(birth.source)}">${label}</a>${sourceNote}
  </dd></div>`;
}

const birthDateFormat = new Intl.DateTimeFormat("en-US", {
  dateStyle: "long",
  timeZone: "UTC",
});

function basketballZoneBirth(id) {
  const entry = BASKETBALL_ZONE_BIRTHDAYS.find(([ids]) => ids.includes(id));
  if (!entry) return null;
  const [, date, postId] = entry;
  return {
    date,
    label: birthDateFormat.format(new Date(date)),
    reported: true,
    source: `https://www.facebook.com/gwapogibasketballzone/posts/${postId}/`,
  };
}

const UAAP_ELIGIBILITY_WINDOW_EXCEPTIONS = {
  84: { opening: "2022-03-26", end: "2022-06-05" },
  85: { opening: "2022-10-01", end: "2023-05-27" },
};

const SEASON_84_AGE_EXEMPTION = {
  cutoff: "2022-05-31",
  maxAge: 26,
  source: "https://feuadvocate.net/uaap-talk-2-highlights-new-guidelines-on-maximum-allowable-benefits-age-limit/",
};

function uaapEligibilityWindow(season) {
  const openingYear = 2023 + (season - 86);
  return UAAP_ELIGIBILITY_WINDOW_EXCEPTIONS[season] || {
    opening: `${openingYear}-09-01`,
    end: `${openingYear + 1}-05-31`,
  };
}

function uaapAgeOn(birthday, day) {
  return Number(day.slice(0, 4)) - Number(birthday.slice(0, 4))
    - Number(day.slice(5) < birthday.slice(5));
}

function uaapAgeWindow(season, birthday) {
  const { opening, end } = uaapEligibilityWindow(season);
  return { openingAge: uaapAgeOn(birthday, opening), endAge: uaapAgeOn(birthday, end) };
}

function remainingUaapSeasons(id, profile, rows, seasons, birthday) {
  const active = seasons[0].meta.season;
  const history = new Map(rows.map((row) => [row.season, row]));
  const played = new Set();
  const deductions = new Map();
  let cap = 5;
  let final = Infinity;
  for (const data of seasons) {
    const season = data.meta.season;
    const profiles = data.player_profiles || {};
    const matchingNames = profile?.full_name
      ? Object.keys(profiles).filter((key) => profiles[key].full_name === profile.full_name) : [];
    const row = history.get(season);
    const playerId = season === active ? id
      : profile?.history_ids?.[season] || (matchingNames.length === 1 ? matchingNames[0] : row?.id);
    const entry = profiles[playerId];
    if ((row?.competed && (!row.id || row.id === playerId)) || Object.values(data.stages).some(({ players }) =>
      players.some((player) => player.id === playerId && player.gp > 0))) played.add(season);
    if (!entry) continue;
    for (const playedSeason of entry.competition_seasons || []) played.add(playedSeason);
    for (const [year, transfer] of Object.entries(entry.transfer_deductions || {})) {
      deductions.set(Number(year), transfer.deducted);
    }
    cap = Math.min(cap, entry.eligibility_limit ?? 5);
    final = Math.min(final, entry.final_eligible_season?.season ?? Infinity);
    if (entry.one_and_done_source || entry.year === "One-and-done") final = Math.min(final, season);
  }
  // Season 83 (2020–21) was canceled and cannot consume a playing year.
  const playedCount = [...played].filter((season) => season !== 83 && season <= active).length;
  if (playedCount >= 5) return null;
  const deducted = [...deductions].reduce((sum, [season, count]) => sum + (season <= active ? count : 0), 0);
  let remaining = 0;
  for (let season = active + 1; remaining < cap - playedCount - deducted && season <= final; season++) {
    if (uaapAgeWindow(season, birthday).endAge > 25) break;
    remaining++;
  }
  return remaining;
}

function playerUaapAgeFields(birthday, season) {
  if (!birthday) return "";
  const { openingAge, endAge } = uaapAgeWindow(season, birthday);
  const { opening, end } = uaapEligibilityWindow(season);
  const from = birthDateFormat.format(new Date(opening));
  const through = birthDateFormat.format(new Date(end));
  let ageNote = endAge > 25 ? `Above the age limit by ${esc(through)}` : "";
  if (season === 84 && endAge > 25) {
    const { cutoff, maxAge, source } = SEASON_84_AGE_EXEMPTION;
    const cutoffLabel = birthDateFormat.format(new Date(cutoff));
    ageNote = uaapAgeOn(birthday, cutoff) <= maxAge
      ? `May qualify for the <a href="${esc(source)}">Season 84 pandemic age exemption</a> (2019–20 enrollment and a playing year remaining required)`
      : `Above the <a href="${esc(source)}">Season 84 pandemic age limit</a> by ${esc(cutoffLabel)}`;
  }
  return `<div><dt>Tournament age</dt><dd title="Season window from ${esc(from)} through ${esc(through)}">${openingAge === endAge ? openingAge : `${openingAge}–${endAge}`}
    ${ageNote ? ` · ${ageNote}` : ""}</dd></div>
    <div class="detail-wide"><dt>Projected eligibility</dt><dd id="player-age-eligibility"
      title="Based on documented appearances and eligibility limits. Players must be 25 or younger through the last day of each season’s eligibility window.">Checking season history…</dd></div>`;
}

function playerGameLogMarkup(id, team) {
  const logs = playerSeasonGameLog({ id, team, shortName: id.split("|")[1] }, DATA,
    (stage) => gameInStage({ stage }, current.stage));
  const shooting = (game, made, attempted) => game[made] == null || game[attempted] == null
    ? "—" : `${game[made]}-${game[attempted]}`;
  const cols = [
    { key: "date", label: "Date", left: true },
    { key: "round", label: "Round", left: true },
    { key: "opp", label: "Opp", left: true, render: (g) => teamLink(g.opp) },
    { key: "result", label: "Result / Box score", left: true, render: (g) =>
      boxScoreLink(g.game_id, g.result, g.result[0] === "W", `Game vs. ${g.opp}`) },
    { key: "status", label: "Status", left: true, render: playerGameStatus },
    { key: "min", label: "MIN", render: (g) => g.seconds == null ? num(g.min) : formatTime(g.seconds) },
    ...CAREER_COUNT_STATS.map(([key, label]) => ({ key, label })),
    { key: "fg", label: "FG", render: (g) => shooting(g, "fgm", "fga") },
    { key: "3p", label: "3P", render: (g) => shooting(g, "fg3m", "fg3a") },
    { key: "ft", label: "FT", render: (g) => shooting(g, "ftm", "fta") },
    { key: "pm", label: "+/-", render: (g) => signed(g.pm).replace(".0", "") },
  ];
  return `<h2>Game log · ${stageLabel(current.stage)}</h2>
    ${playerGameChartMarkup(logs)}
    ${table("log", cols, logs, { sortable: false, empty: "No completed team games in this stage." })}`;
}

// ---------- game-by-game chart (above the game log) ----------

let playerGameStat = "pts";

// One column per team game in the stage. DNPs and games without a box score are dots on the baseline.
function playerGameBars(logs, key, label, noun) {
  return logs.map((g) => {
    const played = g.status === "Played" && Number.isFinite(g[key]);
    const when = [g.date, g.round].filter(Boolean).join(" · ");
    const status = g.status === "DNP" ? "Did not play" : "No box score";
    return {
      value: played ? g[key] : 0, missing: !played, label: g.opp,
      tipValue: played ? `${g[key]} ${label}` : status,
      tipDetail: `${g.result} vs ${g.opp}${when ? ` · ${when}` : ""}`,
      ariaLabel: `${played ? `${g[key]} ${noun}` : status} vs ${g.opp}, ${g.result}${when ? `, ${when}` : ""}. Open the box score`,
      url: href("game/" + encodeURIComponent(g.game_id)),
    };
  });
}

// The highest game (the first, if tied), the average and the counts the summary sentence needs.
function playerGameSummary(logs, key) {
  const played = logs.filter((g) => g.status === "Played" && Number.isFinite(g[key]));
  const high = played.reduce((b, g) => (g[key] > b[key] ? g : b), played[0]);
  return { high, highIndex: logs.indexOf(high), played: played.length,
    average: played.reduce((sum, g) => sum + g[key], 0) / played.length,
    dnp: logs.filter((g) => g.status === "DNP").length, unavailable: logs.filter((g) => g.status === "Unavailable").length };
}

function playerGameChartMarkup(logs) {
  if (logs.filter((g) => g.status === "Played").length < 2) return "";
  const buttons = TREND_STATS.map(([key, label, , noun]) => `<button type="button" data-game-stat="${key}"
    class="${key === playerGameStat ? "active" : ""}" aria-pressed="${key === playerGameStat}" title="${noun}">${label}</button>`).join("");
  return chartSlot(`<section class="card trend-card" aria-labelledby="player-games-chart-title">
      <div class="trend-head">
        <h3 id="player-games-chart-title">Game by game</h3>
        <div class="seg" role="group" aria-label="Statistic">${buttons}</div>
      </div>
      <div class="line-chart" data-game-chart></div>
      <p class="muted small trend-summary" data-game-summary></p>
    </section>`, (slot) => bindPlayerGameChart(slot, logs));
}

function bindPlayerGameChart(slot, logs) {
  const box = slot.querySelector("[data-game-chart]");
  const draw = () => {
    const [key, label, abbr, noun] = TREND_STATS.find(([k]) => k === playerGameStat);
    const s = playerGameSummary(logs, key);
    drawColumnChart(box, {
      bars: playerGameBars(logs, key, label, noun),
      format: (v, tick) => (tick ? String(Number(v.toFixed(1))) : String(v)),
      labelled: [s.highIndex],
      reference: { value: s.average, label: `Avg ${num(s.average)}` },
    });
    slot.querySelector("[data-game-summary]").textContent = [
      `High: ${s.high[key]} ${label} vs ${s.high.opp}${s.high.date ? ` on ${s.high.date}` : ""}.`,
      `Average: ${num(s.average)} ${abbr} in ${s.played} ${s.played === 1 ? "game" : "games"}.`,
      s.dnp || s.unavailable ? `Dots on the baseline: ${[s.dnp ? `${s.dnp} DNP` : "", s.unavailable
        ? `${s.unavailable} ${s.unavailable === 1 ? "game" : "games"} without a box score` : ""].filter(Boolean).join(", ")}.` : "",
    ].filter(Boolean).join(" ");
  };
  bindChartButtons(slot, "data-game-stat", (key) => { playerGameStat = key; draw(); });
  keepChartSized(box, draw);
}

// ---------- profile facts and summary (the same fields for every league) ----------

const POSITION_NAMES = { G: "Guard", F: "Forward", C: "Center", PG: "Point guard", SG: "Shooting guard",
  SF: "Small forward", PF: "Power forward", "G/F": "Guard/forward", "F/C": "Forward/center", "F/G": "Forward/guard", "C/F": "Center/forward" };
const formatPosition = (position) => POSITION_NAMES[String(position || "").toUpperCase()] || position || "";

// "2nd year · Sophomore": the timeline year shown in Season history, plus the class standing.
function playerYearText(timelineYear, standing) {
  const parts = [/^\d+(?:st|nd|rd|th) year$/i.test(timelineYear || "") ? timelineYear : null, standing]
    .filter((part, i, all) => part && all.indexOf(part) === i);
  return parts.join(" · ");
}

function playerFacts(id, p, profile, birth, standing, data) {
  const unknown = '<span class="muted" title="Not yet sourced">—</span>';
  const fact = (label, value, { id: fieldId = "", wide = false } = {}) =>
    `<div${wide ? ' class="detail-wide"' : ""}><dt>${label}</dt><dd${fieldId ? ` id="${fieldId}"` : ""}${value ? "" : ' class="is-unknown"'}>${value || unknown}</dd></div>`;
  const height = profile?.height_source && profile.height
    ? `<a href="${esc(profile.height_source)}">${esc(formatPlayerHeight(profile.height))}</a>`
    : profile?.height ? esc(formatPlayerHeight(profile.height)) : "";
  const birthday = birth ? `<a href="${esc(birth.source)}">${birth.date ? `<time datetime="${esc(birth.date)}">${esc(birth.label)}</time>` : esc(birth.label)}</a>${birth.inferred ? ' <span class="muted">(inferred)</span>' : birth.reported ? ' <span class="muted">(reported)</span>' : ""}` : "";
  const juniorsOrNcaa = data.meta.league === "NCAA" || data.meta.division === "Juniors'";
  const year = juniorsOrNcaa ? esc(profile?.year || "") : esc(playerYearText(profile?.year, standing));
  const finalEligibleSeason = profile?.final_eligible_season;
  const playedSeasons = profile?.competition_seasons?.filter((season) => season <= data.meta.season).length;
  return [
    fact("Position", esc(formatPosition(profile?.position))),
    fact("Height", height, { id: "player-height" }),
    fact("Year", year, { id: "player-class-year" }),
    fact("Birthday", birthday),
    ...(juniorsOrNcaa ? [] : [
      playerUaapAgeFields(birth?.date, data.meta.season),
      profile?.career_status ? fact("Status", `<a href="${esc(profile.career_status.source)}">${esc(profile.career_status.label)}</a>`) : "",
      playedSeasons ? fact("UAAP seasons played", String(playedSeasons)) : "",
      profile?.one_and_done_source ? fact("UAAP eligibility", `<a href="${esc(profile.one_and_done_source)}">One-and-done</a>`) : "",
      finalEligibleSeason ? fact("UAAP eligibility", `<a href="${esc(finalEligibleSeason.source)}">${esc(finalEligibleSeason.label)} · Season ${esc(finalEligibleSeason.season)} is his ${finalEligibleSeason.season > data.meta.season ? "expected " : ""}final playing year</a>`, { wide: true }) : "",
      transferEligibilityFields(profile?.transfer_eligibility),
    ]),
  ].join("");
}

// One plain sentence, like a StatMuse answer, for the stage on screen.
function playerSummaryLine(player, p) {
  if (!player?.gp) return "";
  // with only some of the season's box scores (e.g. Season 81), ranks would not be league ranks
  const ranks = partialBoxScoreStats() ? {} : playerStatRanks(player);
  const best = ["pts", "reb", "ast", "stl", "blk"].filter((key) => ranks[key] && ranks[key] <= 10)
    .sort((a, b) => ranks[a] - ranks[b])[0];
  const words = { pts: "scoring", reb: "rebounding", ast: "assists", stl: "steals", blk: "blocks" };
  const displayName = fullName(p) || p?.player || p?.short_name || "This player";
  return `<p class="player-summary">${esc(displayName)} ${current.stage === "playoffs" ? "is averaging" : "averaged"}
    <strong>${num(player.pts)}</strong> points, <strong>${num(player.reb)}</strong> rebounds and <strong>${num(player.ast)}</strong> assists
    in ${player.gp} ${player.gp === 1 ? "game" : "games"} for ${esc(teamName(player.team))} during the ${esc(isNcaa() ? `NCAA Season ${DATA.meta.season}` : `Season ${DATA.meta.season}`)} ${esc(/^[A-Z][a-z]/.test(stageLabel(current.stage)) && !/Final|Group/.test(stageLabel(current.stage)) ? stageLabel(current.stage).toLowerCase() : stageLabel(current.stage))}${best
    ? `, ${ordinal(ranks[best])} in the league in ${words[best]}` : ""}.</p>`;
}

function playerStatTiles(player, boxScoreArchive) {
  if (!player?.gp) return "";
  const ranks = partialBoxScoreStats() ? {} : playerStatRanks(player);
  const tiles = [["pts", "Points"], ["reb", "Rebounds"], ["ast", "Assists"],
    ["sp", boxScoreArchive ? `Calculated ${RT().label}` : RT().label], ["fg_pct", "FG%"], ["gp", "Games"]];
  return `<div class="team-stage-grid player-stat-summary">${tiles.map(([key, label]) => `<div class="card team-stage-record">
      <div class="muted small">${esc(label)}${["pts", "reb", "ast", "sp"].includes(key) ? " per game" : ""}</div>
      <div class="team-stage-value">${key === "sp" ? rtNum(player[key]) : key === "gp" ? player.gp : num(player[key])}</div>
      ${ranks[key] ? `<span class="stat-rank">${ranks[key] <= 3 ? "<strong>" : ""}#${ranks[key]} in league${ranks[key] <= 3 ? "</strong>" : ""}</span>` : ""}
    </div>`).join("")}</div>`;
}

function historicalRosterTimeline(id, p, profile) {
  const rosterRow = DATA.stages?.season?.players?.find((row) => row.id === id);
  if (!rosterRow?.roster_only) return "";
  const seasonLabel = seasonName();
  const year = profile?.year || "—";
  const cols = [
    ["SEASON", seasonLabel], ["PLAYER", playerLabel(p)], ["TEAM", teamName(p.team)],
    ["TIMELINE YEAR", year], ["GP", "—"], ["GS", "—"], ["MIN", "—"],
    ["PTS", "—"], ["REB", "—"], ["AST", "—"], ["STL", "—"], ["BLK", "—"], ["TO", "—"],
  ];
  return `<section class="historical-player-timeline" aria-labelledby="historical-timeline-heading">
    <h2 id="historical-timeline-heading">Season timeline</h2>
    <p class="muted small">Roster metadata is available for this season; player box-score statistics were not published in the archive.</p>
    <div class="table-wrap"><table><thead><tr>${cols.map(([label]) => `<th>${esc(label)}</th>`).join("")}</tr></thead>
      <tbody><tr>${cols.map(([label, value]) => `<td${label === "PLAYER" ? ' class="left"' : ""}>${esc(value)}</td>`).join("")}</tr></tbody></table></div>
  </section>`;
}

function pagePlayer(id) {
  if (!hasBoxScoreStats() && !DATA.published_roster) return pagePlayersLimited();
  const splits = stageIds().map((sid) => {
    const p = DATA.stages[sid].players.find((x) => x.id === id);
    return p ? { ...p, stageId: sid } : null;
  }).filter((p) => p && !p.roster_only);
  const profiles = DATA.player_profiles || {};
  const profile = Object.hasOwn(profiles, id) ? profiles[id] : null;
  if (!splits.length && !profile) return `<p>Player not found.</p>`;
  const p = splits[splits.length - 1] || rosterPlayer(id, profile);
  const summaryPlayer = DATA.stages[current.stage].players.find((row) => row.id === id) || p;
  const boxScoreArchive = DATA.meta.box_score_archive;
  const year = playerSeasonStanding({ id }).label;
  const eligibility = profile?.transfer_eligibility;
  const birth = playerBirthDetails(id);
  const hasLinkedRosterHistory = Object.keys(profile?.history_ids || {}).length > 1;
  const history = DATA.meta.season >= (isNcaa() ? 100 : FIRST_PLAYER_HISTORY_SEASON) || boxScoreArchive || hasLinkedRosterHistory ? `
    <h2>Season history</h2>
    <p class="muted small">Regular-season averages and shooting percentages. Timeline year includes documented sit-out years. Season played counts years with game appearances when the full history is known.</p>
    <div id="player-season-history" aria-busy="true"><p class="muted small">Loading season history…</p></div>
    <section aria-labelledby="player-opponent-heading">
      <h2 id="player-opponent-heading">Stat Against Team</h2>
      <div id="player-opponent-stats" aria-busy="true"><p class="muted small">Loading opponent statistics…</p></div>
    </section>` : "";
  const facts = playerFacts(id, p, profile, birth, year, DATA);
  const header = `
    <section class="card player-profile" data-team="${esc(p.team)}" aria-labelledby="player-name">
      ${teamLogo(p.team, "player-watermark")}
      <div class="player-head">
        <span class="player-number${p.jersey ? "" : " player-number-empty"}" title="${p.jersey ? "Jersey number" : "Jersey number not recorded"}">${p.jersey ? `#${esc(p.jersey)}` : "#"}</span>
        <div class="player-identity">
          <h1 id="player-name">${esc(fullName(p))}${p.fsa ? ' <span class="badge" title="Foreign Student-Athlete">FSA</span>' : ""}</h1>
          <div class="player-subline">
            <a class="player-team" href="${href("team/" + p.team)}">${esc(teamName(p.team))}</a>
            <span>${esc(seasonName())}</span>
          </div>
        </div>
      </div>
      <dl class="player-details">${facts}</dl>
      ${!isNcaa() && !isJuniors() && eligibility ? `<p class="note">${eligibility.detail ? esc(eligibility.detail) + " " : ""}<a href="${esc(eligibility.source)}">Eligibility source</a>${eligibility.limit_source ? ` · <a href="${esc(eligibility.limit_source)}">Original eligibility limit</a>` : ""}</p>` : ""}
      ${history ? '<section id="player-profile-awards" aria-labelledby="player-awards-title" hidden></section>' : ""}
    </section>`;

  if (!isNcaa() && !splits.length) {
    const status = uaapRosterStatus(p.id);
    const displayName = fullName(p) || p?.player || p?.short_name || "This player";
    return `${header}
      ${historicalRosterTimeline(id, p, profile)}
      <p class="muted">${esc(displayName)} is listed on ${esc(teamName(p.team))}'s published roster for the ${esc(seasonName())} regular season. ${status.label !== "Unverified" ? rosterStatusMarkup(status) + ". " : ""}No appearances recorded in the ${seasonName()} box scores.${boxScoreArchive
        ? ` ${esc(boxScoreCoverage(DATA, p.team))}.` : ""}</p>
      ${profile?.note ? `<p class="muted">${esc(profile.note)}</p>` : ""}
      ${history}
      ${playerGameLogMarkup(id, p.team)}`;
  }
  if (!splits.length) {
    return `${header}
      <p><strong>DNP</strong> · No appearances recorded in the ${seasonName()} box scores on this site.</p>
      ${profile.note ? `<p class="muted">${esc(profile.note)}</p>` : ""}
      ${history}
      ${playerGameLogMarkup(id, p.team)}`;
  }

  const splitCols = [
    { key: "stage", label: "Stage", left: true, render: (r) => `<strong>${stageLabel(r.stageId)}</strong>` },
    { key: "gp", label: "GP" }, { key: "gs", label: "GS" },
    ...(hasBoxScoreStats() ? [playerSpColumn()] : []),
    statCol("min", "MIN"), statCol("pts", "PTS"), statCol("reb", "REB"), statCol("ast", "AST"),
    statCol("stl", "STL"), statCol("blk", "BLK"), statCol("tov", "TO", { rank: false }),
    statCol("pf", "PF", { rank: false }), statCol("plus_minus", "+/-", { rank: false, fmt: signed }),
    statCol("fgm", "FGM"), statCol("fga", "FGA"), statCol("fg_pct", "FG%"),
    statCol("fg3m", "3PM"), statCol("fg3a", "3PA"), statCol("fg3_pct", "3P%"),
    statCol("ftm", "FTM"), statCol("fta", "FTA"), statCol("ft_pct", "FT%"),
    statCol("ts_pct", "TS%", { rank: false, title: "True shooting %" }),
  ];

  return `${header}
    ${statsCoverageNotice()}
    ${summaryPlayer.published_stats && summaryPlayer.source ? `<p class="muted small">Published season statistics sourced from <a href="${esc(summaryPlayer.source)}">Wikipedia’s UST team page</a>.</p>` : ""}
    ${playerSummaryLine(summaryPlayer, p)}
    ${playerStatTiles(summaryPlayer, boxScoreArchive)}
    ${history}
    <h2>Averages by round</h2>
    ${showsBoxScoreCoverage() ? `<p class="muted small">${esc(boxScoreCoverage(DATA, p.team))}. Averages use the available box scores.</p>` : ""}
    ${table("splits", splitCols, splits, { sortable: false })}
    ${!boxScoreArchive || splits.some((row) => Object.keys(playerStatRanks(row)).length)
      ? `<p class="note">#n under each number is his ${partialBoxScoreStats() ? "uploaded-game" : "league"} rank for that round. Ranks use the qualifying minimums.</p>` : ""}
    ${playerGameLogMarkup(id, p.team)}`;
}
