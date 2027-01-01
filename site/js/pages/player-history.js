// Player season history, career totals and stats against each opponent.

const playerYearHistory = new Map();

function playerSeasonStanding(player, data = DATA, documentedYear) {
  if (data.meta.division === "Juniors'") return { label: "", rank: null };
  const profile = data.player_profiles?.[player.id];
  const year = profile?.year || documentedYear || playerYearHistory.get(data.meta.key)?.get(player.id);
  if (profile?.one_and_done_source || year === "One-and-done") return { label: "One-and-done", rank: 6 };
  if (isTwoAndThrough(profile) || year === "Two-and-through") return { label: "Two-and-through", rank: 7 };
  const ordinal = Number(/^([1-9]\d*)(?:st|nd|rd|th) year$/i.exec(year || "")?.[1]) || null;
  const label = profile?.college_standing || (ordinal
    ? ["Freshman", "Sophomore", "Junior", "Senior"][Math.min(ordinal, 4) - 1] : "");
  const rank = ({ Freshman: 1, Sophomore: 2, Junior: 3, Senior: 4, "Graduate student": 5 })[label] ?? null;
  return { label, rank };
}

async function loadPlayerYearHistory(selected) {
  const key = selected.meta.key;
  if (playerYearHistory.has(key) || selected.meta.league === "NCAA") return;
  const missing = new Set(Object.values(selected.stages).flatMap(({ players }) => players || [])
    .map((player) => player.id).filter((id) => !selected.player_profiles?.[id]?.year));
  if (!missing.size) return;
  const { seasons, partial } = await loadPlayerHistorySeasons(selected);
  const years = new Map();
  for (const id of missing) {
    const row = playerHistoryRows(id, selected.player_profiles?.[id], seasons)
      .find((entry) => entry.season === selected.meta.season);
    if (row?.year && !row.yearIsMinimum) years.set(id, row.year);
  }
  if (!partial || !playerYearHistory.has(key)) playerYearHistory.set(key, years);
}

// The UAAP held no Season 83 (2020-21), and rosters do not count it: a Season 82 rookie is "2nd year" in Season 84.
const UAAP_SEASONS_NOT_HELD = [83];

function timelineYears(rows, verifiedDebut, excludedSeasons = []) {
  const excluded = new Set(excludedSeasons);
  const debutFrom = (season, year) => {  // the season whose count to `season` is `year`
    let debut = season;
    for (let counted = 1; counted < year; ) if (!excluded.has(--debut)) counted++;
    return debut;
  };
  const appearances = rows.filter((row) => row.competed);
  const firstRecorded = appearances.at(-1)?.season;
  const listedDebut = appearances.slice().reverse().map((row) => {
    if (row.honors.some(({ key }) => key === "roy")) return row.season;
    const year = row.year?.match(/^(\d+)(?:st|nd|rd|th) (?:year|UAAP season)$/);
    return year ? debutFrom(row.season, Number(year[1])) : undefined;
  }).find((debut) => debut && debut <= firstRecorded);
  // The first recorded UAAP appearance is the reliable baseline. Roster year
  // labels can be stale or refer to a different academic track; using them as
  // the debut made some careers display impossible 7th-year labels. Explicit
  // reviewed debut overrides remain authoritative.
  const debut = verifiedDebut ?? firstRecorded ?? listedDebut;
  // Count actual documented competition seasons, rather than calendar gaps.
  // Roster-only, redshirt, injury, illness, and residency seasons therefore
  // remain visible without inflating a player's year level.
  const countedSeasons = new Set(rows.filter((row) => row.competed)
    .map((row) => row.season).filter((season) => !excluded.has(season)));
  for (const row of rows) {
    const year = debut ? Math.min(6, [...countedSeasons]
      .filter((season) => season >= debut && season <= row.season).length) : 0;
    if (year < 1 || (!row.competed && !row.documentedSeason)) {
      row.year = undefined;
      continue;
    }
    row.year = `${year}${{ 1: "st", 2: "nd", 3: "rd" }[year] || "th"} year`;
    row.yearIsMinimum = !verifiedDebut && !listedDebut;
  }
  return rows;
}

function transferEligibilityFields(eligibility) {
  if (!eligibility) return "";
  const seasons = (n) => `${n} ${n === 1 ? "season" : "seasons"}`;
  const remaining = Number.isInteger(eligibility.remaining)
    ? `${seasons(eligibility.remaining)} after Season ${eligibility.after}${eligibility.cap_only ? " (under the cap)" : eligibility.estimated ? " (projected)" : ""}`
    : "Unconfirmed";
  return `
    <div><dt>Eligibility remaining</dt><dd>${esc(remaining)}</dd></div>
    <div><dt>Transfer deduction</dt><dd>${seasons(eligibility.deducted)}</dd></div>`;
}

function formatPlayerHeight(height) {
  const match = /^(\d+)'(\d|1[01])$/.exec(height || "");
  if (!match) return height || "Unlisted";
  const [, feet, inches] = match;
  const cm = Math.round((Number(feet) * 12 + Number(inches)) * 2.54);
  return `${feet}′${inches}″ (${cm} cm)`;
}

const FIRST_PLAYER_HISTORY_SEASON = 84;

const HISTORY_AWARD_LABELS = {
  mvp: "MVP", finals_mvp: "Finals MVP", roy: "Rookie of the Year",
  fsa: "Best Foreign Student-Athlete",
  foy: "Freshman of the Year",
  dpoy: "Defensive Player of the Year", mip: "Most Improved Player",
  mythical: "Mythical Five",
};

function finalFourResult(bracket, team) {
  const semis = bracket?.semis || bracket?.rounds?.find((round) => round.name === "Semifinals")?.series;
  const semi = semis?.find((series) => series.teams.includes(team));
  if (!semi) return "";

  const finals = bracket.finals || bracket.rounds?.find((round) => round.name === "Finals")?.series?.[0];
  const reachedFinals = finals?.teams.includes(team);
  const series = reachedFinals ? finals : semi;
  const winner = series.winner;
  if (!winner) return "Reached the Final Four. Result pending.";
  const loser = series.teams.find((entry) => entry !== winner);
  const seed = (entry) => bracket.seeds?.includes(entry) ? `No. ${bracket.seeds.indexOf(entry) + 1} ${entry}` : entry;
  const score = `${series.wins[winner]}–${series.wins[loser]}`;
  if (reachedFinals) {
    const finish = winner === team ? "Won the championship" : "Lost in the Finals";
    return `${finish}. ${winner} def. ${loser}, ${score}.`;
  }
  if (winner === team) return "Won the semifinal. Finals result pending.";
  return `Lost in the semifinals. ${seed(winner)} def. ${seed(loser)}, ${score}.${bracket.seeds || semi.rule === "ttb" ? ` ${seed(semi.teams[0])} had the twice-to-beat advantage.` : ""}`;
}

function playerHistoryRows(id, profile, seasons) {
  if (seasons[0].meta.league === "NCAA" || seasons[0].meta.division === "Juniors'") return ncaaPlayerHistoryRows(id, profile, seasons);
  const statsBySeason = new Map(seasons.map((data) => [data.meta.season, data]));
  const activeSeason = seasons[0].meta.season;
  const archive = statsBySeason.get(FIRST_PLAYER_HISTORY_SEASON);
  const rosterProfiles = archive?.player_profiles || {};
  const knownIds = { ...profile?.history_ids, [activeSeason]: id };
  const archiveId = knownIds[FIRST_PLAYER_HISTORY_SEASON];
  const rosterId = activeSeason === FIRST_PLAYER_HISTORY_SEASON || Object.hasOwn(rosterProfiles, archiveId)
    ? archiveId
    : Object.keys(rosterProfiles).find((key) =>
      Object.entries(rosterProfiles[key].history_ids || {}).some(([n, value]) => knownIds[n] === value));
  const roster = rosterProfiles[rosterId];
  const initialIds = { ...roster?.history_ids, ...knownIds };
  const relatedProfiles = seasons.flatMap((data) => {
    const number = data.meta.season;
    const profiles = data.player_profiles || {};
    const knownId = initialIds[number];
    if (knownId) return profiles[knownId] ? [{ id: knownId, number, profile: profiles[knownId] }] : [];
    const match = Object.entries(profiles).find(([, candidate]) =>
      Object.entries(candidate.history_ids || {}).some(([n, value]) => initialIds[n] === value));
    return match ? [{ id: match[0], number, profile: match[1] }] : [];
  });
  const historyIds = Object.assign({}, ...relatedProfiles.map((match) =>
    ({ ...match.profile.history_ids, [match.number]: match.id })), initialIds);
  const careerProfile = profile?.competition_seasons ? profile :
    relatedProfiles.find((match) => match.profile.competition_seasons)?.profile;
  const notes = Object.assign({}, ...relatedProfiles.map((match) => match.profile.season_notes), profile?.season_notes);
  const played = careerProfile?.competition_seasons || [];
  const transfers = careerProfile?.transfer_deductions || {};
  const seasonNumbers = [...new Set([...statsBySeason.keys(), ...Object.keys(notes).map(Number)])];
  const rows = seasonNumbers.filter((season) => season >= FIRST_PLAYER_HISTORY_SEASON
    || statsBySeason.get(season)?.meta.box_score_archive
    || (statsBySeason.get(season)?.published_roster && historyIds[season]))
    .sort((a, b) => b - a).flatMap((season) => {
    const data = statsBySeason.get(season);
    const archived = season === FIRST_PLAYER_HISTORY_SEASON && roster;
    const note = notes[season] || (archived ? {
      team: rosterId.split("|")[0], text: roster.roster_status,
      source: (roster.roster_status === "Reserve" && archive.published_roster.reserve_sources?.[rosterId.split("|")[0]])
        || archive.published_roster.source,
    } : undefined);
    const [currentTeam, boxName] = (profile?.history_id || id).split("|");
    const seasonId = archived ? rosterId : historyIds[season] ||
      (!roster || season === activeSeason ? `${note?.team || currentTeam}|${boxName}` : undefined);
    const stats = data?.stages.season.players.find((p) => p.id === seasonId);
    const playoffStats = data?.stages.playoffs?.players.find((p) => p.id === seasonId);
    const seasonProfile = data?.player_profiles?.[seasonId];
    const officialStats = data?.official?.archived_player_stats?.[seasonId];
    const statKeys = { "Points per game": "pts", "Rebounds per game": "reb", "Assists per game": "ast",
      "Steals per game": "stl", "Blocks per game": "blk" };
    const archiveStats = archived ? {
      ...Object.fromEntries((data.official?.stat_leaders || [])
        .filter(({ id, cat }) => id === seasonId && statKeys[cat])
        .map(({ cat, value }) => [statKeys[cat], value])),
      ...officialStats,
    } : null;
    const team = stats?.team || playoffStats?.team || note?.team || (seasonProfile ? seasonId.split("|")[0] : undefined);
    const fullName = seasonProfile?.full_name || profile?.full_name;
    const honors = Object.entries(HISTORY_AWARD_LABELS).flatMap(([key, label]) => {
      const award = data?.awards?.[key];
      if (!award) return [];
      return [award].flat().filter((winner) => winner.id ? winner.id === seasonId
        : winner.full_name && (winner.full_name === fullName || (archived && rosterId ===
          `${winner.team}|${winner.full_name[0]}. ${winner.full_name.split(" ").at(-1)}`))
          && (team ? winner.team === team : data.meta.limited))
        .map((winner) => ({ key, label, team: winner.team }));
    });
    honors.push(...statTitleHonors(data, stats?.id, team));
    if (!stats && !playoffStats && !note && !honors.length && !seasonProfile) return [];

    const seasonTeam = team || honors[0]?.team;
    const playedYear = played.includes(season) ? played.filter((n) => n <= season).length : undefined;
    const transfer = transfers[season];
    const eligibilityUsed = (playedYear || transfer) && careerProfile?.eligibility_limit
      ? played.filter((n) => n <= season).length + Object.entries(transfers)
        .reduce((total, [n, entry]) => total + (Number(n) <= season ? entry.deducted : 0), 0)
      : undefined;
    const competed = stats || playoffStats || playedYear || honors.length || (archiveStats && Object.keys(archiveStats).length);
    const linkId = stats?.id || playoffStats?.id || (seasonProfile ? seasonId : undefined);
    return [{
      ...stats,
      ...(!stats ? archiveStats : {}),
      id: linkId,
      shortName: linkId?.split("|")[1],
      displayName: linkId && playerDisplayName(linkId, linkId.split("|")[1], data),
      season,
      seasonKey: data?.meta.key || String(season),
      team: seasonTeam,
      height: seasonProfile?.height,
      heightSource: seasonProfile?.height_source || (archived ? archive.published_roster.source : undefined),
      playedYear,
      transfer,
      eligibilityUsed,
      eligibilityLimit: careerProfile?.eligibility_limit,
      archiveIncomplete: Boolean(archived && (competed ||
        (roster.roster_status !== "Reserve" && !(careerProfile?.timeline_debut > season)))),
      competed: Boolean(competed),
      documentedSeason: Boolean(notes[season]),
      year: archived ? (competed ? note?.year || seasonProfile?.year : undefined) : seasonProfile?.year || note?.year,
      status: seasonProfile?.career_status,
      playoffGames: playoffStats?.gp,
      note: stats || playoffStats ? undefined : note,
      listedReserve: !stats && !playoffStats && !note && seasonProfile?.lineup_status === "Reserve",
      rosterOnly: Boolean(seasonProfile && !archived && !stats && !playoffStats && !note),
      statsSource: !stats && archiveStats && Object.keys(archiveStats).length ? officialStats?.source || data.official.stat_leaders_source : "",
      honors,
      champion: Boolean(competed && seasonTeam && data?.playoffs?.champion === seasonTeam),
      finalFour: competed && seasonTeam ? finalFourResult(data?.playoffs, seasonTeam) : "",
    }];
  });
  return timelineYears(rows, careerProfile?.timeline_debut,
    [...UAAP_SEASONS_NOT_HELD, ...(careerProfile?.timeline_excluded_seasons || [])]);
}

function ncaaPlayerHistoryRows(id, profile, seasons) {
  const selected = seasons[0];
  const ids = { ...profile?.history_ids, [selected.meta.season]: id };
  const rows = [...seasons].sort((a, b) => b.meta.season - a.meta.season).flatMap((data) => {
    const season = data.meta.season;
    const playerId = ids[season];
    if (!playerId) return [];
    const stats = data.stages.season.players.find((p) => p.id === playerId);
    const playoffs = data.stages.playoffs?.players.find((p) => p.id === playerId);
    const listed = data.player_profiles?.[playerId];
    if (!stats && !playoffs && !listed) return [];
    const team = (stats || playoffs)?.team || playerId.split("|")[0];
    const honors = Object.entries(HISTORY_AWARD_LABELS).flatMap(([key, label]) =>
      [data.awards?.[key]].flat().filter((winner) => winner?.id === playerId)
        .map(() => ({ key, label, team })));
    honors.push(...statTitleHonors(data, stats?.id, team));
    return [{ ...stats, id: playerId, season, seasonKey: data.meta.key, team,
      shortName: playerId.split("|")[1], displayName: playerDisplayName(playerId, null, data),
      year: listed?.year, honors, competed: Boolean(stats || playoffs),
      playoffGames: playoffs?.gp, rosterOnly: !stats && !playoffs,
      champion: Boolean((stats || playoffs) && data.playoffs?.champion === team),
      finalFour: stats || playoffs ? finalFourResult(data.playoffs, team) : "",
    }];
  });
  const documentedDebut = seasons.filter((data) => {
    const playerId = ids[data.meta.season];
    const candidate = data.rookie_candidates?.[playerId];
    return candidate && (candidate.confirmed || !candidate.evidence);
  }).map((data) => data.meta.season);
  return timelineYears(rows, documentedDebut.length ? Math.min(...documentedDebut) : undefined);
}

// A reviewed Rookie of the Year record that says Ineligible, for one season row (null when none).
function royIneligibleRecord(row, seasonData) {
  const data = (seasonData || []).find((d) => d.meta.season === row.season);
  return (data?.award_eligibility || []).find((entry) => entry.award_type === "roy"
    && entry.player_id === row.id && entry.eligibility_status === "Ineligible") || null;
}

function playerProfileAwards(rows, seasonData) {
  const seasons = rows.filter((row) => row.champion || row.honors.length || royIneligibleRecord(row, seasonData));
  if (!seasons.length) return "";
  return `<h2 id="player-awards-title">Awards</h2>
    <ul class="player-award-seasons">${seasons.map((row) => `<li>
      <h3>${seasonLabel(row.season)} <span>· ${esc(row.team)}</span></h3>
      <ul class="player-award-list">
        ${row.champion ? `<li>${icon("trophy", "history-champion")} <a href="${href("awards/champion", "season", row.seasonKey || String(row.season))}">Champion</a></li>` : ""}
        ${row.honors.map(({ key, label }) =>
          `<li>${key === "mvp" ? icon("star", "player-award-star") : ""}<a href="${href("awards/" + key, "season", row.seasonKey || String(row.season))}">${esc(label)}</a></li>`).join("")}
        ${(() => {
          const entry = royIneligibleRecord(row, seasonData);
          return entry ? `<li><span class="status-tag status-blocked">ROY ineligible</span> <span class="small muted">${esc(entry.explanation || "")}${entry.transfer ? ` ${esc(entry.transfer)}` : ""}${entry.participation_note ? ` ${esc(entry.participation_note)}` : ""}</span></li>` : "";
        })()}
      </ul>
    </li>`).join("")}</ul>`;
}

function playerHistoryHeight(rows, activeSeason) {
  return rows.filter((row) => row.height && row.id)
    .sort((a, b) => Math.abs(a.season - activeSeason) - Math.abs(b.season - activeSeason) || a.season - b.season)[0];
}

const CAREER_COUNT_STATS = [
  ["pts", "PTS"], ["reb", "REB"],
  ["ast", "AST"], ["stl", "STL"], ["blk", "BLK"], ["tov", "TO"],
];
const CAREER_SHOOTING_STATS = [
  ["fg_pct", "FG%", "FGM–FGA", "fgm", "fga"],
  ["fg3_pct", "3P%", "3PM–3PA", "fg3m", "fg3a"],
  ["ft_pct", "FT%", "FTM–FTA", "ftm", "fta"],
];

function playerCareerStats(rows, seasons, partial = false, split = "all") {
  const dataBySeason = new Map(seasons.map((data) => [data.meta.season, data]));
  const includesStage = (stage) => stage !== "extra" && (split === "all" || gameInStage({ stage }, split));
  const gaps = [];
  const games = [];
  for (const row of rows) {
    const data = dataBySeason.get(row.season);
    if (row.season < FIRST_PLAYER_HISTORY_SEASON && !data?.meta.box_score_archive) continue;
    const teamGames = data?.games.filter((game) => includesStage(game.stage) &&
      (game.team_a === row.team || game.team_b === row.team)) || [];
    if (row.archiveIncomplete) {
      if (!data?.meta.box_score_archive) {
        if (split === "all" || teamGames.length) gaps.push(`Season ${row.season} player box scores are unavailable`);
        continue;
      }
      if (teamGames.some((game) => !data.box_scores[game.game_id]?.[row.team])) {
        gaps.push(`Season ${row.season} has incomplete box scores for ${row.team}`);
      }
    }
    if (!row.competed) continue;
    const expected = split === "all" ? (row.gp || 0) + (row.playoffGames || 0)
      : data?.stages[split]?.players.find((player) => player.id === row.id)?.gp || 0;
    const recorded = (data?.logs?.[row.id] || []).flatMap(({ game_id, stage }) => {
      if (!includesStage(stage)) return [];
      const player = data.box_scores?.[game_id]?.[row.team]?.find((entry) => entry.player === row.shortName);
      return player && !player.dnp ? [player] : [];
    });
    if ((split === "all" && !expected) || expected !== recorded.length ||
      teamGames.some((game) => !data.box_scores?.[game.game_id]?.[row.team])) {
      gaps.push(`Season ${row.season} has missing box scores for ${row.team}`);
    }
    games.push(...recorded);
  }

  if (partial) gaps.push("Some seasons could not load");
  if (gaps.length && !games.length) return { averages: {}, totals: {}, gaps };
  if (!games.length && (split === "all" || !rows.some((row) => row.competed))) {
    return { averages: {}, totals: {}, gaps: ["No recorded game appearances"] };
  }

  const aggregate = aggregatePlayerGames(games);
  return { ...aggregate, gaps: [...gaps, ...aggregate.gaps] };
}

function aggregatePlayerGames(games) {
  const countKeys = ["seconds", ...CAREER_COUNT_STATS.map(([key]) => key),
    ...CAREER_SHOOTING_STATS.flatMap(([, , , made, attempted]) => [made, attempted])];
  const totals = {
    gp: games.length,
    gs: games.every((game) => typeof game.starter === "boolean")
      ? games.filter((game) => game.starter).length : undefined,
    ...Object.fromEntries(countKeys.map((key) => [key, games.every((game) => Number.isFinite(game[key]))
      ? games.reduce((sum, game) => sum + game[key], 0) : undefined])),
  };
  const pct = (made, attempted) => totals[attempted] > 0 && Number.isFinite(totals[made])
    ? 100 * totals[made] / totals[attempted] : undefined;
  const average = (key) => games.length && Number.isFinite(totals[key]) ? totals[key] / games.length : undefined;
  const minutes = average("seconds");
  const averages = {
    gp: totals.gp, gs: totals.gs, min: minutes == null ? undefined : minutes / 60,
    ...Object.fromEntries(CAREER_COUNT_STATS.map(([key]) => [key, average(key)])),
    ...Object.fromEntries(CAREER_SHOOTING_STATS.map(([key, , , made, attempted]) => [key, pct(made, attempted)])),
  };
  const unavailable = [["gs", "GS"], ["seconds", "MIN"], ...CAREER_COUNT_STATS]
    .filter(([key]) => totals[key] == null)
    .map(([, label]) => label);
  for (const [, label, , made, attempted] of CAREER_SHOOTING_STATS) {
    if (totals[made] == null || totals[attempted] == null) unavailable.push(label);
  }
  return { averages, totals, gaps: unavailable.length ? [`Missing statistics: ${unavailable.join(", ")}`] : [] };
}

function careerStatsTables(history, seasons, partial) {
  const ncaa = seasons[0].meta.league === "NCAA";
  const coverage = ncaa ? `NCAA ${seasons[0].meta.division} Seasons 100–102`
    : seasons[0].meta.division === "Juniors'" ? "UAAP Juniors Seasons 87–88" : "the available UAAP men's box scores";
  const splits = ncaa ? [["all", "Career total"], ["season", "Elimination / Group Stage"], ["playoffs", "Playoffs"]] : [
    ["all", "Career total"], ["r1", "1st Round"], ["r2", "2nd Round"],
    ["season", "Regular Season"], ["playoffs", "Final Four"],
  ];
  const rows = splits.map(([split, label]) => ({ label, ...playerCareerStats(history, seasons, partial, split) }));
  const round = { key: "label", label: "Round", left: true, sticky: true };
  const games = [["gp", "GP"], ["gs", "GS"]];
  const averageCols = [round,
    ...[...games, ["min", "MIN"], ...CAREER_COUNT_STATS, ...CAREER_SHOOTING_STATS].map(([key, label]) => ({
      key, label, render: ({ averages }) => Number.isFinite(averages[key])
        ? num(averages[key], key === "gp" || key === "gs" ? 0 : ncaa ? 2 : 1) : "",
    })),
  ];
  const totalCols = [round,
    ...games.map(([key, label]) => ({ key, label, render: ({ totals }) => totals[key] ?? "" })),
    { key: "seconds", label: "MIN", render: ({ totals }) => totals.seconds == null ? "" : formatTime(totals.seconds) },
    ...CAREER_COUNT_STATS.map(([key, label]) => ({ key, label, render: ({ totals }) => totals[key] ?? "" })),
    ...CAREER_SHOOTING_STATS.map(([key, , label, made, attempted]) => ({ key, label,
      render: ({ totals }) => totals[made] == null || totals[attempted] == null ? "" : `${totals[made]}–${totals[attempted]}`,
    })),
  ];
  const gaps = [...new Set(rows.flatMap((row) => row.gaps))];
  return `<h2>Career averages</h2>
    ${gaps.length ? '<p class="muted small">These averages and totals cover recorded games only. Career coverage is incomplete.</p>' : ""}
    <p class="muted small">Per game across ${esc(coverage)}. The full career row includes regular-season and playoff games.</p>
    ${table("career-averages", averageCols, rows, { sortable: false, compact: true, scrollLabel: "Career averages by round" })}
    <h2>Career totals</h2>
    <p class="muted small">Totals across ${esc(coverage)}. Shooting columns show makes and attempts.</p>
    ${table("career-totals", totalCols, rows, { sortable: false, compact: true, scrollLabel: "Career totals by round" })}
    ${gaps.length ? `<p class="muted small">${esc(gaps.join(". "))}.${!ncaa ? ` <a href="${href("career-coverage", "season")}">See affected players</a>` : ""}</p>` : ""}`;
}

function careerCoverageRows(seasons) {
  const seen = new Set();
  const result = [];
  const dataBySeason = new Map(seasons.map((data) => [data.meta.season, data]));
  for (const data of [...seasons].sort((a, b) => b.meta.season - a.meta.season)) {
    const profiles = data.player_profiles || {};
    const ids = new Set([...Object.keys(profiles),
      ...Object.values(data.stages).flatMap((stage) => stage.players.map((player) => player.id))]);
    for (const id of ids) {
      if (seen.has(`${data.meta.season}|${id}`)) continue;
      const history = playerHistoryRows(id, profiles[id], [data, ...seasons.filter((entry) => entry !== data)]);
      for (const row of history) if (row.id) seen.add(`${row.season}|${row.id}`);
      const { gaps } = playerCareerStats(history, seasons);
      if (!gaps.length) continue;
      const name = history.map((row) => dataBySeason.get(row.season)?.player_profiles?.[row.id]?.full_name)
        .find(Boolean) || playerDisplayName(id, id.split("|")[1], data);
      result.push({ id, season: data.meta.season, name, team: id.split("|")[0], gaps });
    }
  }
  return result.sort((a, b) => a.name.localeCompare(b.name) || a.team.localeCompare(b.team));
}

function pageCareerCoverage() {
  return `<h1>Career stats coverage</h1>
    <div id="career-coverage" aria-busy="true"><p class="muted small">Checking game records…</p></div>`;
}

function missingBirthdaysLink() {
  return isNcaa() || isJuniors() ? "" : `<a class="chip-link" href="${href("players/birthdays", "season")}">Missing birthdays by season</a>`;
}

function missingBirthdayRows(data) {
  const profiles = data.player_profiles || {};
  const ids = new Set([...Object.keys(profiles),
    ...Object.values(data.stages).flatMap(({ players }) => players.map(({ id }) => id))]);
  return [...ids].flatMap((id) => {
    const birth = playerBirthDetails(id);
    if (birth?.date) return [];
    const [team, shortName] = id.split("|");
    return [{ id, team, name: profiles[id]?.full_name || shortName, birth: birth?.label }];
  }).sort((a, b) => a.team.localeCompare(b.team) || a.name.localeCompare(b.name));
}

function pageMissingBirthdays() {
  return `<h1>Missing birthdays by season</h1>
    <p class="muted">UAAP men's basketball player cards with no full date of birth. Players can appear in multiple seasons.</p>
    <div id="missing-birthdays" aria-busy="true"><p class="muted small">Checking player cards…</p></div>`;
}

async function bindMissingBirthdays() {
  const panel = document.getElementById("missing-birthdays");
  const { seasons, partial } = await loadPlayerHistorySeasons(DATA);
  if (!panel?.isConnected) return;
  const sections = [...seasons].sort((a, b) => a.meta.season - b.meta.season).map((data) => {
    const season = data.meta.season;
    const rows = missingBirthdayRows(data);
    const cols = [
      { key: "name", label: "Player", left: true, render: (row) =>
        `<a href="${href("player/" + encodeURIComponent(row.id), "season", data.meta.key)}" title="${esc(row.name)}">${esc(playerDisplayName(row.id, row.name, data))}</a>` },
      { key: "team", label: "Team", left: true },
      { key: "birth", label: "Birth information on card", left: true, render: (row) => esc(row.birth || "Missing") },
    ];
    return `<details class="card"${season === DATA.meta.season ? " open" : ""}>
      <summary>Season ${season} · ${rows.length} missing full birthdays</summary>
      ${table(`missing-birthdays-${season}`, cols, rows, { sortable: false, empty: "Every card has a full birthday." })}
    </details>`;
  });
  panel.innerHTML = (partial ? '<p class="muted">Some seasons could not load. Reload to check the full list.</p>' : "")
    + sections.join("");
  panel.removeAttribute("aria-busy");
}
async function bindCareerCoverage() {
  const panel = document.getElementById("career-coverage");
  const { seasons, partial } = await loadPlayerHistorySeasons(DATA);
  if (!panel?.isConnected) return;
  const rows = careerCoverageRows(seasons);
  const cols = [
    { key: "name", label: "Player", left: true, render: (row) =>
      `<a href="${href("player/" + encodeURIComponent(row.id), "season", String(row.season))}" title="${esc(row.name)}">${esc(playerDisplayName(row.id, row.name, seasons.find((data) => data.meta.season === row.season)))}</a>` },
    { key: "team", label: "Team", left: true },
    { key: "gaps", label: "Missing career stats", left: true, render: (row) => esc(row.gaps.join(". ")) },
  ];
  panel.innerHTML = `<p class="muted small">${rows.length} players have missing career statistics.${partial ? " Some seasons could not load." : ""}</p>`
    + table("career-coverage-table", cols, rows, { sortable: false, scrollLabel: "Players with missing career statistics",
      empty: "No missing career statistics in the loaded seasons." });
  panel.removeAttribute("aria-busy");
}

function playerHistoryTable(rows, activeSeason) {
  const cols = [
    { key: "season", label: "Season", left: true, sticky: true, render: (r) => {
      const label = seasonLabel(r.season);
      return r.id && r.season !== activeSeason
        ? `<a href="${href("player/" + encodeURIComponent(r.id), "season", r.seasonKey || String(r.season))}">${label}</a>`
        : `<strong>${label}</strong>`;
    } },
    ...(rows.some((r) => r.displayName) ? [{ key: "displayName", label: "Player", left: true, render: (r) =>
      r.id && r.season !== activeSeason
        ? `<a href="${href("player/" + encodeURIComponent(r.id), "season", r.seasonKey || String(r.season))}">${esc(r.displayName)}</a>`
        : esc(r.displayName),
    }] : []),
    { key: "team", label: "Team", left: true, render: (r) => `
      <span class="history-team">${esc(r.team)}${r.champion
        ? `<span class="history-champion" role="img" aria-label="Champion" title="Champion">${icon("trophy")}</span>`
        : ""}${r.finalFour ? `<a class="history-final-four" href="${href("predictor", "season", r.seasonKey || String(r.season))}"
        title="${esc(r.finalFour)}" aria-label="Final Four bracket. ${esc(r.finalFour)}"><span aria-hidden="true">🍀</span></a>` : ""}</span>
      ${r.note ? `<a class="history-note" href="${esc(r.note.source)}">${esc(r.transfer ? "Redshirted during transfer residency" : r.note.text)}</a>` : ""}
      ${r.listedReserve ? '<span class="history-note muted">Listed as a reserve</span>' : ""}
      ${r.rosterOnly ? '<span class="history-note muted">No recorded appearances</span>' : ""}
      ${r.statsSource ? `<a class="history-note" href="${esc(r.statsSource)}">Published averages</a>` : ""}` },
    { key: "year", label: "Timeline year", left: true,
      render: (r) => `${esc(r.year || "—")}${r.yearIsMinimum ? '<sup aria-label="or later">*</sup>' : ""}`,
    },
    ...(rows.some((r) => r.playedYear) ? [{ key: "playedYear", label: "Season played" }] : []),
    ...(rows.some((r) => r.eligibilityLimit) ? [{ key: "eligibilityUsed", label: "Eligibility used",
      render: (r) => r.eligibilityUsed == null ? "—" : `${r.eligibilityUsed} / ${r.eligibilityLimit}${r.transfer
        ? `<a class="history-note" href="${esc(r.transfer.source)}">+${r.transfer.deducted} transfer</a>` : ""}`,
    }] : []),
    { key: "gp", label: "GP" }, { key: "gs", label: "GS" },
    ...[
      ["min", "MIN"], ["pts", "PTS"], ["reb", "REB"], ["ast", "AST"], ["stl", "STL"],
      ["blk", "BLK"], ["tov", "TO"], ["fg_pct", "FG%"], ["fg3_pct", "3P%"], ["ft_pct", "FT%"],
    ].map(([key, label]) => statCol(key, label, { rank: false, d: isNcaa() ? 2 : 1 })),
    ...(rows.some((r) => r.playoffGames) ? [{ key: "playoffGames", label: "Playoff GP",
      render: (r) => r.playoffGames ? `<a href="${href("player/" + encodeURIComponent(r.id), "playoffs", r.seasonKey || String(r.season))}"
        aria-label="Season ${r.season} playoff game log">${r.playoffGames}</a>` : "—",
    }] : []),
    ...(rows.some((r) => r.status) ? [{ key: "status", label: "Status", left: true,
      render: (r) => r.status ? `<a href="${esc(r.status.source)}">${esc(r.status.label)}</a>` : "",
    }] : []),
  ];
  return table("player-history", cols, rows, { sortable: false, compact: true,
    scrollLabel: "Player season history", empty: "No regular-season appearances in the available box scores." })
    + (rows.some((row) => row.yearIsMinimum) ? '<p class="muted small">* Earliest available game record used. The player may have started earlier.</p>' : "")
    + (rows.some((row) => row.eligibilityLimit) ? '<p class="muted small">Eligibility used counts seasons played and transfer deductions. The remaining balance is subject to UAAP age and high-school graduation cutoffs.</p>' : "");
}

async function loadPlayerHistorySeasons(selected) {
  const ncaa = selected.meta.league === "NCAA";
  const otherSeasons = SEASONS.filter((s) => s.league === selected.meta.league &&
    s.division === selected.meta.division && s.number >= (ncaa ? 100 : 57) &&
    s.number <= (ncaa ? 102 : 89) && s.season !== selected.meta.key);
  const loaded = await Promise.allSettled(otherSeasons.map((s) => loadSeason(s.season)));
  return {
    seasons: [selected, ...loaded.flatMap((result) => result.status === "fulfilled" && result.value ? [result.value] : [])],
    partial: loaded.some((result) => result.status === "rejected"),
  };
}

// ---------- season and career highs (best single game per stat) ----------

const HIGH_STATS = [["min", "MIN"], ["pts", "PTS"], ["reb", "REB"], ["ast", "AST"], ["stl", "STL"], ["blk", "BLK"],
  ["tov", "TOV"], ["fgm", "FGM"], ["fga", "FGA"], ["fg3m", "3PM"], ["fg3a", "3PA"], ["ftm", "FTM"], ["fta", "FTA"], ["pm", "+/-"]];
const HIGH_TABS = [["season", "Regular Season", (log) => log.stage !== "playoffs"],
  ["playoffs", "Playoffs", (log) => log.stage === "playoffs"], ["all", "Combined", () => true]];

// Each history row's box-score games, tagged with the season they belong to.
function playerHighGames(rows, seasons) {
  return rows.flatMap((row) => {
    const data = seasons.find((d) => d.meta.key === row.seasonKey);
    const logs = row.id && data?.logs?.[row.id];
    if (!logs?.length) return [];
    const rounds = new Map((data.games || []).map((g) => [g.game_id, g.round]));
    return [{ row, data, games: logs.map((log) => ({ ...log, seasonKey: row.seasonKey, round: rounds.get(log.game_id) })) }];
  });
}

// The best game for each stat in a list of games (the earliest one when tied).
function bestGames(games) {
  return Object.fromEntries(HIGH_STATS.map(([key]) => [key, games.reduce((best, g) =>
    (g[key] != null && (best == null || g[key] > best[key]) ? g : best), null)]));
}

function highCell(game, key, best) {
  if (!game) return "—";
  const value = key === "min" ? Math.round(game.min) : key === "pm" ? `${game.pm > 0 ? "+" : ""}${game.pm}` : game[key];
  const title = `vs ${game.opp} · ${game.date}${game.round && !/Regular|Group/.test(game.round) ? " · " + game.round : ""}`;
  const isBest = best?.[key] != null && game[key] === best[key][key]; // best maps each stat to its best game
  return `<a class="high-link${isBest ? " is-best" : ""}" href="${href("game/" + game.game_id, "season", game.seasonKey)}" title="${esc(title)}">${esc(value)}</a>`;
}

function highsTable(entries, keep) {
  const seasonRows = entries.map(({ row, data, games }) => ({ row, data, games: games.filter(keep) })).filter((e) => e.games.length);
  if (!seasonRows.length) return '<p class="muted small">No games in this split.</p>';
  const all = seasonRows.flatMap((e) => e.games);
  const career = bestGames(all);
  const line = (label, games, extra = "") => {
    const best = bestGames(games);
    return `<tr${extra}>${label}<td>${games.length}</td>${HIGH_STATS.map(([key]) => `<td>${highCell(best[key], key, career)}</td>`).join("")}</tr>`;
  };
  const body = seasonRows.map(({ row, data, games }) => line(
    `<th scope="row" class="left table-sticky"><a href="${href("player/" + encodeURIComponent(row.id), "season", row.seasonKey)}">${esc(seasonLabel(data.meta.season, data.meta.league).replace(/ \(.*\)$/, ""))}</a></th><td class="left">${teamLink(row.team)}</td>`,
    games)).join("");
  const teams = [...new Set(seasonRows.map((e) => e.row.team))];
  const seasonCount = (n) => `${n} season${n === 1 ? "" : "s"}`;
  const footer = [
    line(`<th scope="row" class="left table-sticky">Career</th><td class="left">${seasonCount(seasonRows.length)}</td>`, all, ' class="row-total"'),
    ...(teams.length > 1 ? teams.map((team) => {
      const games = seasonRows.filter((e) => e.row.team === team).flatMap((e) => e.games);
      return line(`<th scope="row" class="left table-sticky">${teamLink(team)}</th><td class="left">${seasonCount(seasonRows.filter((e) => e.row.team === team).length)}</td>`, games, ' class="row-subtotal"');
    }) : []),
  ].join("");
  return `<div class="table-wrap highs-table" tabindex="0" role="region" aria-label="Season and career highs"><table>
    <thead><tr><th scope="col" class="left table-sticky">Season</th><th scope="col" class="left">Team</th><th scope="col" title="Games">G</th>
      ${HIGH_STATS.map(([, label]) => `<th scope="col">${label}</th>`).join("")}</tr></thead>
    <tbody>${body}${footer}</tbody></table></div>`;
}

function playerHighsMarkup(rows, seasons) {
  const entries = playerHighGames(rows, seasons);
  if (!entries.length) return "";
  const all = entries.flatMap((e) => e.games);
  const career = bestGames(all);
  const chips = [["pts", "Points"], ["reb", "Rebounds"], ["ast", "Assists"], ["fg3m", "Threes"], ["stl", "Steals"], ["blk", "Blocks"]]
    .filter(([key]) => career[key]).map(([key, label]) => {
      const game = career[key];
      return `<li><span>${label}</span><a href="${href("game/" + game.game_id, "season", game.seasonKey)}"><strong>${game[key]}</strong>
        <small>vs ${esc(game.opp)} · ${esc(seasonLabel(seasons.find((d) => d.meta.key === game.seasonKey)?.meta.season ?? "", seasons[0].meta.league).replace(/ \(.*\)$/, ""))}</small></a></li>`;
    }).join("");
  const tabs = HIGH_TABS.filter(([, , keep]) => all.some(keep));
  return `<section class="player-highs" aria-labelledby="player-highs-title">
      <h2 id="player-highs-title">Career highs</h2>
      <ul class="career-highs">${chips}</ul>
      <div class="highs-head">
        <p class="muted small">Best single game in each stat, season by season. The highlighted number in each column is the career high; select any number for its box score.</p>
        <div class="seg" role="tablist" aria-label="Highs split">${tabs.map(([id, label], i) =>
          `<button type="button" role="tab" data-highs-tab="${id}" aria-selected="${i === 0}" class="${i === 0 ? "active" : ""}">${label}</button>`).join("")}</div>
      </div>
      ${tabs.map(([id, , keep], i) => `<div data-highs-panel="${id}" role="tabpanel"${i ? " hidden" : ""}>${highsTable(entries, keep)}</div>`).join("")}
    </section>`;
}

function bindPlayerHighs(root) {
  if (!root?.querySelectorAll) return; // nothing to bind (for example a test stub)
  root.querySelectorAll("[data-highs-tab]").forEach((button) => (button.onclick = () => {
    root.querySelectorAll("[data-highs-tab]").forEach((b) => {
      const on = b === button;
      b.classList.toggle("active", on);
      b.setAttribute("aria-selected", String(on));
    });
    root.querySelectorAll("[data-highs-panel]").forEach((panel) => (panel.hidden = panel.dataset.highsPanel !== button.dataset.highsTab));
  }));
}

// ---------- per-game trend chart (above Season history) ----------

const TREND_STATS = [["pts", "PTS", "PPG", "points"], ["reb", "REB", "RPG", "rebounds"], ["ast", "AST", "APG", "assists"],
  ["stl", "STL", "SPG", "steals"], ["blk", "BLK", "BPG", "blocks"]];
let playerTrendStat = "pts";

// Regular-season rows with games, oldest first. A season missing between two rows breaks the line
// (Season 83 was not held, so it never counts as a gap).
function playerTrendRows(rows, seasons) {
  const played = rows.filter((row) => row.gp > 0 && Number.isFinite(row.pts)).sort((a, b) => a.season - b.season);
  return played.map((row, i) => {
    const data = seasons.find((d) => d.meta.key === row.seasonKey);
    const previous = played[i - 1];
    const skipped = previous ? row.season - previous.season - 1
      - UAAP_SEASONS_NOT_HELD.filter((n) => data?.meta.league === "UAAP" && n > previous.season && n < row.season).length : 0;
    return { row, partial: data?.stages?.season?.stats_coverage?.complete === false, gap: skipped > 0 };
  });
}

function playerTrendMarkup(trend) {
  if (trend.length < 2) return "";
  const buttons = TREND_STATS.map(([key, label, , noun]) => `<button type="button" data-trend-stat="${key}"
    class="${key === playerTrendStat ? "active" : ""}" aria-pressed="${key === playerTrendStat}" title="${noun} per game">${label}</button>`).join("");
  return `<section class="card trend-card" aria-labelledby="player-trend-title">
      <div class="trend-head">
        <h3 id="player-trend-title">Per game, by season</h3>
        <div class="seg" role="group" aria-label="Statistic">${buttons}</div>
      </div>
      <div class="line-chart" data-trend-chart></div>
      <p class="muted small trend-summary" data-trend-summary></p>
    </section>`;
}

function bindPlayerTrend(panel, trend) {
  const card = panel.querySelector?.(".trend-card"); // undefined for a test stub
  if (!card) return;
  const box = card.querySelector("[data-trend-chart]");
  const digits = isNcaa() ? 2 : 1;
  const draw = () => {
    const [key, , abbr, noun] = TREND_STATS.find(([k]) => k === playerTrendStat);
    const points = trend.map(({ row, partial, gap }) => ({
      label: `S${row.season}`,
      value: row[key],
      hollow: partial,
      breakBefore: gap,
      tipValue: `${num(row[key], digits)} ${abbr}`,
      tipTitle: `Season ${row.season} · ${row.team}`,
      tipDetail: `${row.gp} GP${partial ? " on file" : ""}`,
      ariaLabel: `Season ${row.season}, ${row.team}: ${num(row[key], digits)} ${noun} per game in ${row.gp} games`,
    }));
    drawLineChart(box, { points, format: (v, tick) => tick ? String(Number(v.toFixed(1))) : num(v, digits) });
    const best = trend.reduce((b, t) => (t.row[key] >= b.row[key] ? t : b));
    const latest = trend[trend.length - 1];
    card.querySelector("[data-trend-summary]").textContent = [
      `Best: ${num(best.row[key], digits)} ${abbr} in Season ${best.row.season}.`,
      latest !== best ? `Latest: ${num(latest.row[key], digits)} ${abbr} in Season ${latest.row.season}.` : "",
      trend.some((t) => t.partial) ? "Hollow points: only some of that season's games have box scores." : "",
      trend.some((t) => t.gap) ? "A break in the line is a season without games." : "",
    ].filter(Boolean).join(" ");
  };
  bindChartButtons(card, "data-trend-stat", (key) => { playerTrendStat = key; draw(); });
  keepChartSized(box, draw);
}

async function bindPlayerHistory(id) {
  const panel = document.getElementById("player-season-history");
  if (!panel) return;
  const opponentPanel = document.getElementById("player-opponent-stats");
  const awards = document.getElementById("player-profile-awards");
  const selected = DATA;
  const { seasons, partial } = await loadPlayerHistorySeasons(selected);
  if (!panel.isConnected) return;
  const profile = selected.player_profiles?.[id];
  const rows = playerHistoryRows(id, profile, seasons);
  const selectedRow = rows.find((row) => row.season === selected.meta.season);
  const ageField = document.getElementById("player-age-eligibility");
  if (ageField) {
    const remaining = remainingUaapSeasons(id, profile, rows, seasons, playerBirthDetails(id).date);
    ageField.textContent = remaining === null ? "Five-season maximum reached"
      : partial ? "Unavailable while season history is incomplete"
        : remaining === 0 ? `No seasons remaining after Season ${selected.meta.season}`
          : `Up to ${remaining} ${remaining === 1 ? "season" : "seasons"} after Season ${selected.meta.season}`;
  }
  const heightField = document.getElementById("player-height");
  if (heightField && !selectedRow?.height) {
    const listed = playerHistoryHeight(rows, selected.meta.season);
    if (listed) {
      const source = listed.heightSource || href("player/" + encodeURIComponent(listed.id), "season", String(listed.season));
      heightField.innerHTML = `<a href="${esc(source)}" title="Height listed in Season ${listed.season}">${esc(formatPlayerHeight(listed.height))}</a>`;
    }
  }
  const yearField = document.getElementById("player-class-year");
  if (yearField) {
    const documentedYear = selectedRow?.yearIsMinimum ? undefined : selectedRow?.year;
    const standing = playerSeasonStanding({ id }, selected, documentedYear).label;
    const text = playerYearText(selectedRow?.yearIsMinimum ? undefined : selectedRow?.year, standing);
    if (text) { yearField.textContent = text; yearField.classList.remove("is-unknown"); }
  }
  if (awards) {
    const markup = playerProfileAwards(rows, seasons);
    awards.innerHTML = markup;
    awards.hidden = !markup;
  }
  const trend = playerTrendRows(rows, seasons);
  const roster = await loadRosterHistory();
  if (!panel.isConnected) return;
  panel.innerHTML = playerTrendMarkup(trend)
    + playerHistoryTable(rows, selected.meta.season)
    + (partial
      ? '<p class="small muted">Some seasons could not load. Reload the page to try again.</p>' : "")
    + playerRosterMarkup(rows, seasons, roster)
    + playerRecordMarkup(rows, seasons)
    + playerQuarterMarkup(rows, seasons)
    + playerHighsMarkup(rows, seasons)
    + careerStatsTables(rows, seasons, partial);
  bindPlayerRecord(panel, rows, seasons);
  bindPlayerQuarters(panel, rows, seasons);
  bindPlayerHighs(panel);
  bindPlayerTrend(panel, trend);
  panel.removeAttribute("aria-busy");
  if (opponentPanel?.isConnected) bindPlayerOpponentStats(opponentPanel, rows, seasons, selected, partial);
}

function playerSeasonGameLog(row, data, includeStage) {
  const logs = new Map((data.logs?.[row.id] || []).map((log) => [log.game_id, log]));
  const statKeys = ["starter", "seconds", "min", "pts", "reb", "ast", "stl", "blk", "tov", "fgm", "fga", "fg3m", "fg3a", "ftm", "fta", "pm"];
  return data.games.filter((game) => includeStage(game.stage)
    && (game.team_a === row.team || game.team_b === row.team)
    && Number.isFinite(game.score_a) && Number.isFinite(game.score_b) && game.score_a !== game.score_b)
    .map((game) => {
      const log = logs.get(game.game_id);
      const boxTeam = data.box_scores?.[game.game_id]?.[row.team];
      const box = boxTeam?.find((p) => p.player === row.shortName);
      const available = Boolean(boxTeam?.length);
      const status = !available ? "Unavailable" : !box || box.dnp ? "DNP" : "Played";
      const home = game.team_a === row.team;
      const us = home ? game.score_a : game.score_b, them = home ? game.score_b : game.score_a;
      const stats = status === "Played" ? { ...log, ...box, pm: box.plus_minus }
        : Object.fromEntries(statKeys.map((key) => [key, null]));
      return { ...stats, game_id: game.game_id, date: log?.date || game.date, stage: game.stage,
        result: `${us > them ? "W" : "L"} ${us}-${them}`, opp: home ? game.team_b : game.team_a,
        season: data.meta.season, seasonKey: data.meta.key, team: row.team, status,
        dnp: status === "DNP", round: game.round || data.meta.stages?.find((s) => s.id === game.stage)?.label
          || ({ r1: "1st Round", r2: "2nd Round", playoffs: "Playoffs" })[game.stage] || game.stage,
        timelineYear: row.year, yearIsMinimum: row.yearIsMinimum };
    });
}

function playerGameStatus(game) {
  return `<span class="status-tag">${game.status === "Unavailable" ? "Box score unavailable" : esc(game.status)}</span>`;
}

function playerMatchupGames(history, seasons, { opponent = "", team = "", split = "all" } = {}) {
  const bySeason = new Map(seasons.map((data) => [data.meta.season, data]));
  const games = [], gameLog = [], gaps = [], seen = new Set();
  const includeStage = (stage) => ["r1", "r2", "playoffs"].includes(stage)
    && (split === "all" || gameInStage({ stage }, split));
  for (const row of history) {
    if (!row.id || (team && row.team !== team)) continue;
    const data = bySeason.get(row.season);
    if (!data) continue;
    for (const log of playerSeasonGameLog(row, data, includeStage)) {
      if (opponent && log.opp !== opponent) continue;
      const key = `${data.meta.key}/${log.game_id}/${row.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      gameLog.push(log);
      if (log.status === "Played") games.push(log);
    }
    const missing = gameLog.filter((game) => game.seasonKey === data.meta.key && game.team === row.team && game.status === "Unavailable");
    if (missing.length) gaps.push(`Season ${row.season}: ${missing.length} team ${missing.length === 1 ? "game has" : "games have"} no box score`);
  }
  return { games, gameLog, gaps: [...new Set(gaps)] };
}

function playerMatchupModel(history, seasons, state) {
  const { games, gameLog, gaps } = playerMatchupGames(history, seasons, state);
  const rows = history.filter((row) => row.id && (!state.team || state.team === row.team)).map((row) => ({
    ...row, ...aggregatePlayerGames(games.filter((game) => game.seasonKey === row.seasonKey && game.team === row.team)),
  }));
  const teams = [...new Set(history.map((row) => row.team).filter(Boolean))];
  const career = [{ team: state.team || (teams.length === 1 ? teams[0] : "All player teams"), ...aggregatePlayerGames(games) },
    ...(!state.team && teams.length > 1 ? teams.map((team) => ({ team,
      ...aggregatePlayerGames(games.filter((game) => game.team === team)),
    })) : [])];
  const selectedSeason = rows.find((row) => row.seasonKey === state.seasonKey)
    || rows.find((row) => row.averages.gp > 0) || rows[0];
  return { rows, career, games, gameLog, gaps, selectedSeason,
    selectedGames: gameLog.filter((game) => game.seasonKey === selectedSeason?.seasonKey) };
}

function matchupAverageColumns(data) {
  return [["gp", "GP"], ["gs", "GS"], ["min", "MIN"], ...CAREER_COUNT_STATS, ...CAREER_SHOOTING_STATS]
    .map(([key, label]) => ({ key, label, render: ({ averages }) =>
      Number.isFinite(averages[key]) ? num(averages[key], ["gp", "gs"].includes(key) ? 0 : data.meta.league === "NCAA" ? 2 : 1) : "—",
    }));
}

function playerOpponentMarkup(history, seasons, selected, state, partial = false) {
  const model = playerMatchupModel(history, seasons, state);
  const { rows, career, selectedSeason, selectedGames } = model;
  const averageCols = matchupAverageColumns(selected);
  const ownTeams = [...new Set(history.map((row) => row.team).filter(Boolean))];
  const opponents = Object.keys(selected.teams).filter((code) => ownTeams.length > 1 || !ownTeams.includes(code));
  const opponentName = selected.teams[state.opponent] || state.opponent;
  const teamLabel = (code) => selected.meta.league === "UAAP" && code === "ADMU" ? "Ateneo" : code;
  const seasonCols = [
    { key: "season", label: "Season", left: true, sticky: true, render: (row) =>
      `<button type="button" class="opponent-season-button" data-matchup-season="${esc(row.seasonKey)}"
        aria-controls="opponent-game-log" aria-pressed="${row.seasonKey === selectedSeason?.seasonKey}"
        aria-label="Show ${seasonLabel(row.season)} box scores against ${esc(state.opponent)}">${seasonLabel(row.season)}</button>` },
    { key: "team", label: "Player team", left: true, render: (row) => esc(row.team) },
    { key: "year", label: "Timeline year", left: true, render: (row) => `${esc(row.year || "—")}${row.yearIsMinimum ? '<sup aria-label="or later">*</sup>' : ""}` },
    ...averageCols,
  ];
  const logCols = [
    { key: "date", label: "Date", left: true }, { key: "round", label: "Round", left: true },
    { key: "team", label: "Player team", left: true },
    { key: "status", label: "Status", left: true, render: playerGameStatus },
    { key: "result", label: "Result / Box score", left: true, render: (game) =>
      `<a href="${href("game/" + encodeURIComponent(game.game_id), game.stage === "playoffs" ? "playoffs" : "season", game.seasonKey)}"
        aria-label="Season ${game.season} ${esc(game.team)} vs ${esc(game.opp)} box score">${esc(game.result)}</a>` },
    { key: "starter", label: "GS", render: (game) => game.starter == null ? "—" : game.starter ? 1 : 0 },
    { key: "seconds", label: "MIN", render: (game) => game.seconds == null ? "—" : formatTime(game.seconds) },
    ...CAREER_COUNT_STATS.map(([key, label]) => ({ key, label, render: (game) => game[key] ?? "—" })),
    ...CAREER_SHOOTING_STATS.map(([, , label, made, attempted]) => ({ key: made, label,
      render: (game) => game[made] == null || game[attempted] == null ? "—" : `${game[made]}–${game[attempted]}` })),
  ];
  const gaps = [...new Set([...model.gaps, ...rows.flatMap((row) => row.gaps),
    ...(partial ? ["Some seasons could not load"] : [])])];
  return `<p class="muted small">Choose an opponent to see season and career averages. Click a season to view its games and box scores, including DNPs. Averages and GP count played games only; seeding tiebreakers are excluded.</p>
    <div class="opponent-tabs" role="group" aria-label="Opponent team">
      ${opponents.map((code) => `<button type="button" data-matchup-opponent="${esc(code)}" aria-pressed="${code === state.opponent}"
        class="chip-link${code === state.opponent ? " active" : ""}">${teamLogo(code)}${esc(teamLabel(code))}</button>`).join("")}
    </div>
    <div class="filters opponent-filters">
      <label>Games <select data-matchup-stage aria-label="Opponent statistics games">
        ${[["all", "All games"], ["season", selected.meta.league === "NCAA" ? "Elimination / Group Stage" : "Regular Season"], ["playoffs", "Playoffs"]]
          .map(([value, label]) => `<option value="${value}"${state.split === value ? " selected" : ""}>${label}</option>`).join("")}
      </select></label>
      ${ownTeams.length > 1 ? `<label>Player team <select data-matchup-team aria-label="Filter by player team">
        <option value="">All player teams</option>${ownTeams.map((code) => `<option value="${esc(code)}"${state.team === code ? " selected" : ""}>${esc(code)}</option>`).join("")}
      </select></label>` : ""}
    </div>
    <h3>Season averages vs ${esc(opponentName)}</h3>
    ${table("opponent-seasons", seasonCols, rows, { sortable: false, compact: true, scrollLabel: "Season averages against opponent",
      rowClass: (row) => row.seasonKey === selectedSeason?.seasonKey ? "row-opponent-selected" : "",
      empty: "No recorded seasons for this player." })}
    ${rows.some((row) => row.yearIsMinimum) ? '<p class="muted small">* Earliest available game record used. The player may have started earlier.</p>' : ""}
    <h3>Career averages vs ${esc(opponentName)}</h3>
    ${table("opponent-career", [{ key: "team", label: "Player team", left: true, sticky: true }, ...averageCols], career,
      { sortable: false, compact: true, scrollLabel: "Career averages against opponent" })}
    ${gaps.length ? `<p class="muted small">${esc(gaps.join(". "))}. Averages cover available box scores.</p>` : ""}
    <div id="opponent-game-log" role="region" aria-label="Selected season opponent game log" aria-live="polite">
      <h3>${selectedSeason ? seasonLabel(selectedSeason.season) : "Season"} games vs ${esc(opponentName)}</h3>
      ${table("opponent-log", logCols, selectedGames, { sortable: false, compact: true, scrollLabel: "Games against opponent",
        empty: "No completed team games against this opponent for the selected season and filters." })}
    </div>`;
}

function bindPlayerOpponentStats(panel, history, seasons, selected, partial) {
  const ownTeams = new Set(history.map((row) => row.team));
  const state = { opponent: Object.keys(selected.teams).find((code) => !ownTeams.has(code)) || Object.keys(selected.teams)[0],
    team: "", split: "all", seasonKey: selected.meta.key };
  const draw = () => { panel.innerHTML = playerOpponentMarkup(history, seasons, selected, state, partial); };
  panel.onclick = (event) => {
    const opponent = event.target.closest("[data-matchup-opponent]");
    const season = event.target.closest("[data-matchup-season]");
    if (!opponent && !season) return;
    if (opponent) { state.opponent = opponent.dataset.matchupOpponent; state.seasonKey = null; }
    if (season) state.seasonKey = season.dataset.matchupSeason;
    draw();
    panel.querySelector(opponent ? `[data-matchup-opponent="${state.opponent}"]`
      : `[data-matchup-season="${state.seasonKey}"]`)?.focus({ preventScroll: true });
  };
  panel.onchange = (event) => {
    const control = event.target;
    if (control.matches("[data-matchup-stage]")) state.split = control.value;
    else if (control.matches("[data-matchup-team]")) state.team = control.value;
    else return;
    state.seasonKey = null;
    const selector = control.matches("[data-matchup-stage]") ? "[data-matchup-stage]" : "[data-matchup-team]";
    draw(); panel.querySelector(selector)?.focus({ preventScroll: true });
  };
  draw();
  panel.removeAttribute("aria-busy");
}
