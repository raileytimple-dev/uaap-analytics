// Official awards, award histories across seasons and the Awards page.

// ---------- official awards (finished seasons) ----------

const AWARD_HISTORY = {
  mvp: "Most Valuable Player", roy: "Rookie of the Year", mythical: "Mythical Five",
  foy: "Freshman of the Year", dpoy: "Defensive Player of the Year", mip: "Most Improved Player",
  fsa: "Best Foreign Student-Athlete", champion: "Champion", finals_mvp: "Finals MVP",
  scoring: "Scoring Leader", rebounding: "Rebounding Leader", assists: "Assists Leader",
  steals: "Steals Leader", blocks: "Blocks Leader", minutes: "Minutes Leader",
};

// Statistical titles: the regular-season per-game leader in each category among qualified players,
// taken from the same league ranks as the Leaders page. Only exactly equal averages share a title.
const STAT_TITLES = {
  scoring: { stat: "pts", label: "Scoring leader", short: "PPG", nav: "Scoring" },
  rebounding: { stat: "reb", label: "Rebounding leader", short: "RPG", nav: "Rebounding" },
  assists: { stat: "ast", label: "Assists leader", short: "APG", nav: "Assists" },
  steals: { stat: "stl", label: "Steals leader", short: "SPG", nav: "Steals" },
  blocks: { stat: "blk", label: "Blocks leader", short: "BPG", nav: "Blocks" },
  minutes: { stat: "min", label: "Minutes leader", short: "MPG", nav: "Minutes" },
};
const statTitleCache = new WeakMap();

function statTitleWinners(data, key) {
  if (!data?.stages?.season?.players?.length) return [];
  if (data.stages.season.stats_coverage?.complete === false) return []; // e.g. Season 81: 5 of 56 games on file
  if (!statTitleCache.has(data)) statTitleCache.set(data, {});
  const cache = statTitleCache.get(data);
  if (!cache[key]) {
    const { stat } = STAT_TITLES[key];
    const ranksOf = (p) => (data.meta.limited && p.available_ranks ? p.available_ranks : p.ranks) || {};
    // Ranks use the rounded averages; the exact average (totals / games) decides a rounded tie.
    const exact = (p) => (p.totals?.[stat] != null && p.gp ? p.totals[stat] / p.gp : p[stat]);
    const leaders = data.stages.season.players.filter((p) => ranksOf(p)[stat] === 1);
    const best = Math.max(...leaders.map(exact));
    cache[key] = leaders.filter((p) => Math.abs(exact(p) - best) < 1e-9)
      .map((p) => ({ id: p.id, player: p.player, team: p.team, fsa: p.fsa, value: p[stat], gp: p.gp }));
  }
  return cache[key];
}

// The titles a player-season won, as profile honors ({ key, label, team }).
function statTitleHonors(data, id, team) {
  if (!data || !id) return [];
  return Object.entries(STAT_TITLES).flatMap(([key, title]) => {
    const winner = statTitleWinners(data, key).find((w) => w.id === id);
    return winner ? [{ key, label: `${title.label} · ${num(winner.value, data.meta.league === "NCAA" ? 2 : 1)} ${title.short}`, team: team || winner.team }] : [];
  });
}
const awardInLeague = (key) => isNcaa() ? key !== "fsa" : !["foy", "dpoy", "mip"].includes(key);
// Best FSA started with the Season 87 juniors and the Season 88 seniors.
const firstFsaAwardSeason = (meta) => meta.division === "Men's" ? AWARDS.fsa.since : 87;
const awardHistoryKey = (key) => ({ rookie: "roy", freshman: "foy" })[key] || key;
const awardTitleLink = (key, label) => AWARD_HISTORY[awardHistoryKey(key)]
  ? `<a class="award-title-link" href="${href("awards/" + awardHistoryKey(key), "season")}">${esc(label)}</a>` : esc(label);
let awardHistoryArchive;
let historicalAwardRequest;

async function loadAwardHistory(selected) {
  const history = await loadPlayerHistorySeasons(selected);
  if (selected.meta.league !== "UAAP" || selected.meta.division !== "Men's") return history;
  try {
    historicalAwardRequest ||= fetch(`data/uaap-award-history.json?v=${Date.now()}`, { cache: "no-store" }).then((response) => {
      if (!response.ok) throw new Error("Historical awards could not load");
      return response.json();
    }).catch((error) => { historicalAwardRequest = undefined; throw error; });
    const archive = await historicalAwardRequest;
    const available = new Set(history.seasons.map((data) => data.meta.season));
    for (const record of archive.seasons) {
      if (available.has(record.season)) continue;
      history.seasons.push({
        meta: { season: record.season, key: String(record.season), league: "UAAP", division: "Men's",
          complete: true, awards_only: true, sources: record.sources, note: record.note },
        teams: selected.teams, awards: record.awards, stages: { season: { players: [] } },
        playoffs: { champion: record.champion, runner_up: record.runner_up,
          finals: { teams: [record.champion, record.runner_up].filter(Boolean), wins: record.series_wins || {}, games: [] } },
      });
    }
  } catch {
    history.partial = true;
  }
  return history;
}

function awardHistoryNav(active = "", team = "") {
  return `<nav class="cat-pills award-history-nav" aria-label="Award winners by season">
    ${Object.entries(AWARD_HISTORY).filter(([key]) => awardInLeague(key)).map(([key, label]) => `<a class="cat-pill${active === key ? " active" : ""}"
      href="${href("awards/" + key, "season")}${team ? "&team=" + encodeURIComponent(team) : ""}"
      ${active === key ? 'aria-current="page"' : ""}>${esc(({ mvp: "MVP", roy: "ROY", dpoy: "DPOY", mip: "MIP", fsa: "Best FSA" })[key] || STAT_TITLES[key]?.nav || label)}</a>`).join("")}
  </nav>`;
}

function awardFinalSeries(data) {
  return data.playoffs?.finals || data.playoffs?.rounds?.find((round) => round.name === "Finals")?.series?.[0];
}

function awardFinalsStats(data, winner, series) {
  if (!winner) return null;
  const id = data.player_aliases?.[winner.id] || winner.id;
  const shortName = id?.split("|")[1];
  const games = series?.games || [];
  if (shortName && games.length && games.every((gameId) => data.box_scores?.[gameId]?.[winner.team]?.length)) {
    const appearances = games.flatMap((gameId) => {
      const player = data.box_scores[gameId][winner.team].find((p) => p.player === shortName);
      return player && !player.dnp ? [player] : [];
    });
    if (appearances.length) return aggregatePlayerGames(appearances).averages;
  }
  return winner.averages || null;
}

function awardHistoryRows(key, seasons, team = "") {
  return [...seasons].sort((a, b) => a.meta.season - b.meta.season).flatMap((data) => {
    const base = { data, season: data.meta.season, seasonKey: data.meta.key };
    if (["champion", "finals_mvp"].includes(key)) {
      const series = awardFinalSeries(data);
      const champion = data.playoffs?.champion || data.meta.champion || series?.winner;
      const runnerUp = data.playoffs?.runner_up || series?.teams?.find((code) => code !== champion);
      const finalists = (series?.teams || [champion, runnerUp]).filter((code) => Object.hasOwn(data.teams, code));
      const winner = data.awards?.finals_mvp;
      if (team && !(key === "finals_mvp" ? winner?.team === team : champion === team)) return [];
      return [{ ...base, series, champion, runnerUp, finalists, winner,
        finalsStats: awardFinalsStats(data, winner, series) }];
    }
    const winners = STAT_TITLES[key] ? statTitleWinners(data, key) : [data.awards?.[key]].flat().filter(Boolean);
    if (!winners.length) return team ? [] : [{ ...base, winner: null }];
    return winners.filter((winner) => !team || winner.team === team).map((winner) => {
      const published = data.official?.sp_leaders?.find((entry) => (winner.id && entry.id === winner.id)
        || (entry.team === winner.team && entry.full_name === winner.full_name));
      const stats = data.stages.season.players.find((p) => p.id === winner.id);
      return { ...base, winner, stats: stats || winner.averages || data.official?.archived_player_stats?.[winner.id], rating: published?.value ?? stats?.sp, published: Boolean(published || stats?.published_sp) };
    });
  });
}

function awardHistoryPlayerCard(data, winner, stage = "season") {
  if (!winner) return `<span class="muted">${stage === "playoffs" && data.meta.postseason_note ? "Not applicable: no Finals were played" : data.meta.complete ? "No winner recorded" : "Not yet announced"}</span>`;
  const id = data.player_aliases?.[winner.id] || winner.id;
  const name = playerFullName({ ...winner, id }, data);
  const label = winner.co_winners ? winner.co_winners.join(" & ")
    : id ? playerDisplayName(id, winner.player || winner.full_name, data) : abbreviatePlayerName(name);
  const content = `${teamLogo(winner.team, "award-history-watermark")}${teamLogo(winner.team)}
    <span><strong>${esc(label)}${id && data.stages?.season?.players?.length ? rookieBadge({ id }, data) : ""}</strong>${id ? '<small>View player card</small>' : ""}</span>`;
  return id ? `<a class="award-history-player" data-team="${esc(winner.team)}" title="${esc(name)}"
    href="${href("player/" + encodeURIComponent(id), stage, data.meta.key)}">${content}</a>`
    : `<div class="award-history-player" data-team="${esc(winner.team)}" title="${esc(name)}">${content}</div>`;
}

function awardHistoryTeam(data, code, watermark = false) {
  if (!code || !Object.hasOwn(data.teams, code)) return `<span class="muted">${data.meta.complete ? "Not recorded" : "Pending"}</span>`;
  if (data.meta.awards_only) return `<span class="team-label" data-team="${esc(code)}">${teamLogo(code)}${esc(data.teams[code])}</span>`;
  return `<a class="${watermark ? "award-history-player" : "team-label"}" data-team="${esc(code)}"
    href="${href("team/" + code, "season", data.meta.key)}">${watermark ? teamLogo(code, "award-history-watermark") : ""}
    ${teamLogo(code)}<span>${esc(data.teams[code])}</span></a>`;
}

function awardHistorySeries(row) {
  if (row.data.meta.postseason_note) return `<span class="history-note">${esc(row.data.meta.postseason_note)}</span>`;
  if (row.data.meta.championship_note) return `<span class="history-note">${esc(row.data.meta.championship_note)}</span>`;
  if (row.data.meta.awards_only) {
    if (row.data.meta.note) return `<span class="history-note">${esc(row.data.meta.note)}</span>`;
    const [first, second] = row.finalists;
    const wins = row.series?.wins || {};
    return Number.isFinite(wins[first]) && Number.isFinite(wins[second])
      ? `${esc(first)} ${wins[first]}–${wins[second]} ${esc(second)}` : '<span class="muted">Series score unavailable</span>';
  }
  if (!row.series || row.finalists.length < 2) return '<span class="muted">Finalists pending</span>';
  const [first, second] = row.champion ? [row.champion, row.runnerUp] : row.finalists;
  const wins = row.series.wins || {};
  const score = Number.isFinite(wins[first]) && Number.isFinite(wins[second]) ? `${wins[first]}–${wins[second]}` : "—";
  return `<a href="${href("predictor", "playoffs", row.seasonKey)}">${esc(first)} ${score} ${esc(second)}</a>
    ${row.champion ? "" : '<span class="history-note muted">Series in progress</span>'}`;
}

function pageAwardHistory(requestedKey) {
  const key = awardHistoryKey(requestedKey);
  if (!Object.hasOwn(AWARD_HISTORY, key) || !awardInLeague(key)) return '<h1>Award not found</h1>';
  const { seasons: loaded, partial } = awardHistoryArchive || { seasons: [DATA], partial: true };
  const statTitle = STAT_TITLES[key];
  const given = key === "fsa" ? loaded.filter(({ meta }) => meta.season >= firstFsaAwardSeason(meta))
    : statTitle ? loaded.filter((data) => data.stages?.season?.players?.length) : loaded; // titles need box scores
  const seasons = given.length ? given : loaded;
  const team = current.params.get("team") || "";
  const rows = awardHistoryRows(key, seasons, team);
  const finals = key === "champion" || key === "finals_mvp";
  const rating = isNcaa() ? "PAV" : "SP";
  const cols = [{ key: "season", label: "Season", left: true, sticky: true, render: (row) =>
    row.data.meta.awards_only
      ? `<span>${seasonLabel(row.season, row.data.meta.league)}</span><span class="history-note">${row.data.meta.sources.map((url, i) => `<a href="${esc(url)}" target="_blank" rel="noopener">Source${i ? " " + (i + 1) : ""}</a>`).join(" · ")}</span>`
      : `<a href="${href("awards", "season", row.seasonKey)}">${seasonLabel(row.season, row.data.meta.league)}</a>` }];
  if (finals) {
    cols.push(...(key === "finals_mvp" ? [{ key: "winner", label: "Finals MVP", left: true,
      render: (row) => awardHistoryPlayerCard(row.data, row.winner, "playoffs") }] : []),
      { key: "champion", label: "Champion", left: true, render: (row) => awardHistoryTeam(row.data, row.champion, true) },
      ...(key === "champion" ? [{ key: "finalists", label: "Finalists", left: true, render: (row) => row.finalists.length
        ? row.finalists.map((code) => awardHistoryTeam(row.data, code)).join('<span class="history-note muted">vs</span>')
        : '<span class="muted">Pending</span>' }] : []),
      { key: "series", label: "Final series", left: true, render: awardHistorySeries },
      ...(key === "champion" ? [{ key: "winner", label: "Finals MVP", left: true,
        render: (row) => awardHistoryPlayerCard(row.data, row.winner, "playoffs") }] : []),
      ...(key === "finals_mvp" ? matchupAverageColumns(DATA).map((col) => ({ ...col, title: "Finals MVP statistics during the Finals series",
        render: (row) => col.render({ averages: row.finalsStats || {} }) })) : []));
  } else {
    cols.push({ key: "winner", label: key === "mythical" ? "Selection" : "Winner", left: true,
      render: (row) => key === "fsa" && !row.winner && row.data.meta.complete
        ? '<span class="muted">Not awarded: no FSA led the SP race</span>' : awardHistoryPlayerCard(row.data, row.winner) },
    statTitle
      ? { key: "value", label: statTitle.short, render: (row) => Number.isFinite(row.winner?.value)
        ? `<strong>${num(row.winner.value, row.data.meta.league === "NCAA" ? 2 : 1)}</strong>` : "—" }
      : { key: "rating", label: rating, render: (row) => Number.isFinite(row.rating)
        ? `<strong title="${row.published ? "Published" : "Calculated"} ${rating}">${num(row.rating, row.data.meta.rating?.decimals ?? (isNcaa() ? 2 : 3))}</strong>` : "—" });
    cols.push(...matchupAverageColumns(DATA).filter((col) => ["gp", "pts", "reb", "ast", "stl", "blk", "fg_pct", "fg3_pct", "ft_pct"].includes(col.key)).map((col) => ({ ...col, render: (row) => col.render({ averages: row.stats || {} }) })));
  }
  const numbers = seasons.map((data) => data.meta.season);
  return `<h1>${esc(AWARD_HISTORY[key])} · ${isNcaa() ? `NCAA ${esc(DATA.meta.division)}` : "UAAP"}</h1>
    <p class="muted">Seasons ${Math.min(...numbers)}–${Math.max(...numbers)}${key === "champion" ? " · Finalists, series results and Finals MVPs."
      : finals ? " · Final series results and Finals MVP averages during the Finals."
      : statTitle ? ` · Highest ${esc(statTitle.short)} in the elimination / group stage among qualified players; rounded ties go to the higher exact average.`
      : ` · ${rating} figures use the elimination / group stage.`}</p>
    ${awardHistoryNav(key, team)}
    ${seasons.some((data) => data.meta.awards_only) ? '<p class="muted small">Earlier seasons include published award winners. Unavailable SP values and player averages are shown as —.</p>' : ""}
    <div class="filters"><label>Winning team <select id="award-history-team" aria-label="Filter award winners by team">
      <option value="">All teams</option>${Object.keys(DATA.teams).map((code) => `<option value="${esc(code)}"${team === code ? " selected" : ""}>${esc(teamName(code))}</option>`).join("")}
    </select></label></div>
    ${partial ? '<p class="muted small">Some seasons could not load. Reload to see the complete history.</p>' : ""}
    ${table("award-history", cols, rows, { sortable: false, scrollLabel: AWARD_HISTORY[key] + " winners by season",
      empty: "No recorded winners for this team in the available seasons." })}`;
}

// The season's statistical titles as award cards, on the Awards page.
function statTitlesSection() {
  const cards = Object.entries(STAT_TITLES).map(([key, title]) => {
    const winners = statTitleWinners(DATA, key);
    if (!winners.length) return "";
    return `<article class="card award-card stat-title-card" data-team="${esc(winners[0].team)}">
      ${teamLogo(winners[0].team, "award-watermark")}
      <div class="award-head">${icon("star")}<div><h3>${awardTitleLink(key, title.label)}</h3>
        <span>${esc(title.short)} · ${esc(stageLabel("season"))}</span></div></div>
      <div class="award-winner">
        ${winners.map((w) => `<strong>${playerLink(w)}</strong><span class="award-team">${esc(teamName(w.team))}${winners.length > 1 ? " · tied" : ""}</span>`).join("")}
        <div class="award-sp-big"><strong>${num(winners[0].value)}</strong> ${esc(title.short)}</div>
      </div>
    </article>`;
  }).join("");
  if (!cards) return "";
  return `<h2>Statistical leaders${DATA.meta.complete ? "" : " so far"}</h2>
    <p class="muted small">Per-game leaders in the ${esc(stageLabel("season").toLowerCase())} among qualified players, from the same ranks as the Leaders page. Averages that round the same are decided by the exact average. Select a title to see every season's leader.</p>
    <div class="award-grid official-grid">${cards}</div>`;
}

function bindAwardHistoryFilter() {
  const select = document.getElementById("award-history-team");
  if (select) select.onchange = () => {
    location.hash = href("awards/" + awardHistoryKey(current.parts[1]), "season")
      + (select.value ? "&team=" + encodeURIComponent(select.value) : "");
  };
}

function officialAwards() {
  const A = DATA.awards || {};
  const P = DATA.playoffs;
  if (!P?.champion && !Object.keys(A).length) return "";
  const seasonRow = (id) => DATA.stages.season.players.find((p) => p.id === id);
  const card = (key, title, info, body) => `
    <section class="card award-card official-card" data-team="${esc(info.team)}">
      <header class="award-head">${icon(key === "champion" ? "trophy" : "award")}
        <div><h3>${awardTitleLink(key, title)}</h3><span class="official-tag">Official</span></div></header>
      ${teamLogo(info.team, "award-watermark")}
      <div class="award-winner">${body}</div>
    </section>`;
  const playerBody = (info, line, stage = "season") => `
    <strong>${officialPlayerName(info, stage)}</strong>
    <span class="award-team">${esc(teamName(info.team))}</span>
    ${line ? `<span class="award-line">${line}</span>` : ""}`;
  const officialSp = DATA.official?.sp_leaders || [];
  const scoringPoints = (info, row) => {
    const published = officialSp.find((entry) => (info.id && entry.id === info.id) ||
      (entry.full_name === info.full_name && entry.team === info.team));
    if (published) return `${rtNum(published.value)} official ${rtPlural()}`;
    if (!row || (isLimited() && !hasCompleteBoxScoreArchive())) return "";
    if (RT().check && !isNcaa()) return `${rtNum(row.sp)} calculated ${rtPlural()}`;
    return RT().estimated ? "" : `${rtNum(row.sp)} ${rtPlural()}`;
  };
  const seasonStats = (info) => {
    const row = seasonRow(info.id);
    const line = awardStatLine(row, [["pts", "PTS"], ["reb", "REB"], ["ast", "AST"], ["stl", "STL"], ["blk", "BLK"]]);
    return [scoringPoints(info, row), line].filter(Boolean).join(" · ");
  };

  const cards = [];
  if (!P?.champion && DATA.meta.champion) cards.push(card("champion", "Champion", {team:DATA.meta.champion}, `
    <strong>${esc(teamName(DATA.meta.champion))}</strong><span class="award-line">Published championship record</span>`));
  if (P?.champion) {
    const f = awardFinalSeries(DATA);
    cards.push(card("champion", "Champion", { team: P.champion }, `
      <strong>${esc(teamName(P.champion))}</strong>
      ${DATA.meta.championship_note ? `<span class="award-line">${esc(DATA.meta.championship_note)}</span>` : `<span class="award-team">def. ${esc(teamName(P.runner_up))} ${f?.wins?.[P.champion] ?? "—"}–${f?.wins?.[P.runner_up] ?? "—"}</span>`}
      <a class="icon-link small" href="${href("predictor")}">${esc(playoffLabel())} bracket${icon("chevron-right")}</a>`));
  }
  if (A.finals_mvp) {
    const a = A.finals_mvp.averages;
    cards.push(card("finals_mvp", "Finals MVP", A.finals_mvp, playerBody(A.finals_mvp, a
      ? `Finals (${a.gp} games) · ${awardStatLine(a, [["pts", "PTS"], ["reb", "REB"], ["ast", "AST"],
        ["stl", "STL"], ["blk", "BLK"], ["fg_pct", "FG%"]])}${a.source ? ` · <a href="${esc(a.source)}">Published averages</a>` : ""}`
      : "", "playoffs")));
  }
  for (const [key, label] of [["mvp", "Most Valuable Player"], ["roy", "Rookie of the Year"],
    ["fsa", "Best Foreign Student-Athlete"], ["foy", "Freshman of the Year"],
    ["dpoy", "Defensive Player of the Year"], ["mip", "Most Improved Player"]]) {
    if (A[key] && (isNcaa() || !["foy", "dpoy", "mip"].includes(key))) cards.push(card(key, label, A[key], playerBody(A[key], seasonStats(A[key]))));
  }

  // official team selections (Mythical Five, All-Defensive Team)
  const teamList = (title, list) => !list ? "" : `
    <section class="card award-card award-mythical official-card">
      <header class="award-head">${icon("star")}
        <div><h3>${awardTitleLink(title === "Mythical Five" ? "mythical" : "", title)}</h3><span class="official-tag">Official</span></div></header>
      <ol class="award-list">${list.map((p) => {
        const stats = seasonStats(p);
        const inner = `${teamLogo(p.team)}
          <span class="award-player-text"><strong>${plainName(p)}</strong><span>${esc(teamName(p.team))}</span>
          ${stats ? `<small class="muted">${stats}</small>` : ""}</span>`;
        return `<li>${p.id
          ? `<a class="award-player" data-team="${esc(p.team)}" href="${href("player/" + encodeURIComponent(p.id), "season")}">${inner}</a>`
          : `<div class="award-player" data-team="${esc(p.team)}">${inner}</div>`}</li>`;
      }).join("")}</ol>
      ${list.length > 5 && title === "Mythical Five" ? `<p class="small muted">${list.length} players were named (a tie for the last spot).</p>` : ""}
    </section>`;
  const lists = teamList("Mythical Five", A.mythical) + (isNcaa() ? teamList("All-Defensive Team", A.all_defensive) : "");

  return `<h2>Official awards · ${seasonName()}</h2>
    ${DATA.stages.season.players.length ? `<p class="muted small">${partialBoxScoreStats("season") ? "Player averages cover uploaded regular-season games only; award winners are the official season selections." : `Player averages use the ${esc(stageLabel("season").toLowerCase())} unless labeled Finals.`}</p>` : ""}
    <div class="award-grid official-grid">${cards.join("")}</div>
    ${lists ? `<div class="official-lists">${lists}</div>` : ""}`;
}

// awards page for seasons without box scores: the official results only
function pageAwardsLimited() {
  const O = DATA.official || {};
  const sp = O.sp_leaders || [];
  const fsaList = O.fsa || [];
  const calculated = DATA.meta.box_score_archive ? DATA.stages.season.players
    .filter((player) => (player.available_qualified ?? player.qualified) && Number.isFinite(player.sp))
    .sort((a, b) => b.sp - a.sp) : [];
  const calculatedCols = [
    { key: "rank", label: "#", render: (player) => calculated.findIndex((row) => row.sp === player.sp) + 1 },
    { key: "player", label: "Player", left: true, render: playerLink },
    { key: "team", label: "Team", left: true, render: (player) => teamLink(player.team) },
    { key: "gp", label: "GP" },
    { key: "sp", label: "Calculated SP", render: (player) => rtNum(player.sp) },
    ...["pts", "reb", "ast", "stl", "blk", "tov"].map((key) => ({ key, label: key.toUpperCase(), render: (player) => num(player[key]) })),
  ];
  return `
    <h1>${seasonName()} Awards</h1>
    ${limitedNotice("The awards on this page are the official winners.")}
    ${officialAwards()}
    ${DATA.meta.box_score_archive ? `${statsCoverageNotice("season")}
      <h2>Calculated SP · uploaded games</h2>
      <p class="muted small">Calculated from the uploaded box scores. These standings do not replace the official season awards or official SP ladder.</p>
      ${table("uploaded-sp", calculatedCols, calculated, { sortable: false, scrollLabel: "Calculated SP from uploaded games", empty: "No player box scores are available." })}` : ""}
    ${playersOfTheWeek()}
    <h2>Statistical Points leaders</h2>
    ${sp.length ? `<p class="muted small">${esc(O.sp_leaders_note || "Official Statistical Points")}.</p>
      ${officialLeaderTable("official-sp", sp, "SP", { rank: true, decimals: RT().decimals })}`
      : '<p class="muted">The official SP ladder for this season isn’t published on the sources used here.</p>'}
    ${DATA.meta.season < 73 ? "" : `    <section class="card rules-card">
      <h3>${icon("info")}Award rules before Season 88</h3>
      <ul>
        <li><strong>FSAs could win MVP</strong>${DATA.awards?.mvp?.fsa ? ` (${esc(DATA.awards.mvp.full_name)} did this season)` : ""}. The MVP went to the top of the SP race, local or foreign.</li>
        <li><strong>At most one FSA can make the Mythical Five.</strong> The remaining places go to local players. If no FSA qualifies, all five are locals.</li>
        <li><strong>No Best FSA award.</strong> It was first given in Season 88.</li>
      </ul>
    </section>`}
    ${fsaList.length ? `<h2>Foreign student-athletes · ${seasonName()}</h2>
      <ul class="fsa-list">${fsaList.map((p) => `<li data-team="${esc(p.team)}">${teamLogo(p.team)}<span>${officialPlayerName(p)}</span><span class="muted small">${esc(p.team)}</span></li>`).join("")}</ul>
      ${O.fsa_note ? `<p class="small muted">${esc(O.fsa_note)}</p>` : ""}` : ""}`;
}

function ncaaMipRows(players, previousPlayers) {
  const key = (p) => `${p.id}|${p.jersey}`;
  const previous = new Map(previousPlayers.filter((p) =>
    p.qualified && Number.isFinite(p.sp) && /^\d+$/.test(p.jersey)).map((p) => [key(p), p]));
  return players.filter((p) => p.qualified && Number.isFinite(p.sp) && previous.has(key(p)))
    .map((p) => {
      const prior = previous.get(key(p));
      const priorPav = prior.calculated_sp ?? prior.estimated_sp ?? prior.sp;
      const estimate = p.calculated_sp ?? p.estimated_sp ?? p.sp;
      return { ...p, sp: estimate, priorGp: prior.gp, priorPav, gain: Math.round((estimate - priorPav) * 100) / 100 };
    }).filter((p) => p.gain > 0)
    .sort((a, b) => b.gain - a.gain || b.sp - a.sp);
}

const defensiveScore = (p) => p.reb + p.stl + p.blk;

function ncaaDefenseRows(players) {
  return players.filter((p) => p.qualified).map((p) => {
    const trend = ncaaDefenseTrend(p);
    return { ...p, trend, defense: trend.at(-1)?.average };
  }).filter((p) => Number.isFinite(p.defense))
    .sort((a, b) => b.defense - a.defense || b.blk - a.blk || b.stl - a.stl);
}

function ncaaDefenseTrend(p) {
  let total = 0;
  let appearances = 0;
  return DATA.games.filter((g) => gameInStage(g, "season") && (g.team_a === p.team || g.team_b === p.team))
    .map((g) => {
      const box = DATA.box_scores?.[g.game_id]?.[p.team]?.find((row) => row.player === p.player && !row.dnp);
      const score = box ? defensiveScore(box) : null;
      if (box) {
        total += score;
        appearances++;
      }
      return appearances ? { average: total / appearances, game_sp: score } : null;
    });
}

function awardRanking(award) {
  if (!award.metric) return spRanking((p) => award.pick(p)
    || Boolean(award.key && awardDisqualification(p.id, award.key))
    || Boolean(award.key === "rookie" && DATA.award_eligibility?.length && awardEligibility(p.id, "roy")), "season");
  const players = DATA.stages.season.players;
  const rows = award.metric === "defense" ? ncaaDefenseRows(players)
    : ncaaMipRows(players, ncaaAwardBaseline?.stages.season.players || []);
  return rows.map((p, i) => ({ ...p, awardRank: i + 1 }));
}

function awardMetricValue(award, value) {
  if (!award.metric) return rtNum(value);
  return (award.metric === "gain" && value > 0 ? "+" : "") + num(value, award.decimals);
}

function awardRaceEmpty(award) {
  if (award.metric === "gain") {
    if (ncaaAwardBaseline) return "No qualifying year-over-year gains found.";
    const season = DATA.meta.season - 1;
    return previousNcaaSeason(DATA) ? `Season ${season} data could not load. Reload the page to try again.`
      : `Season ${season} box scores are unavailable for this division, so PAV gains can’t be calculated.`;
  }
  return "No qualified players yet.";
}

const AWARD_TREND_DASHES = [
  [], [7, 4], [2, 4], [9, 3, 2, 3], [5, 3, 2, 3, 2, 3],
  [10, 5], [4, 5], [8, 3, 5, 3], [12, 3, 2, 3], [4, 3, 4, 6],
];

function awardTrendPlayers(award, ranked) {
  return ranked.map((p) => {
    const pavTrend = DATA.sp_trends?.[p.id];
    const points = award.metric === "defense" ? p.trend : award.metric === "gain"
      ? pavTrend?.map((point) => point && { ...point,
        average: Math.round(((point.calculated_average ?? point.estimated_average ?? point.average) - p.priorPav) * 100) / 100,
      }) : pavTrend;
    return { ...p, points };
  }).filter((p) => p.points?.length).slice(0, 10);
}

function awardTrendDashes(players) {
  const teamCounts = new Map();
  return players.map(({ team }) => {
    const index = teamCounts.get(team) ?? 0;
    teamCounts.set(team, index + 1);
    return AWARD_TREND_DASHES[index];
  });
}

function awardTrendChart(award, ranked) {
  if (!award.metric && !award.candidateKey && !["mvp", "rookie", "freshman", "fsa"].includes(awardView)) return "";
  const players = awardTrendPlayers(award, ranked);
  if (!players.length) return "";
  const dashes = awardTrendDashes(players);
  const latest = Math.max(...players.map((p) => p.points.length));
  const group = players.length === 10 ? "the current top 10" : "the qualified contenders";
  return `<section class="card mvp-trend" id="mvp-trend" aria-labelledby="mvp-trend-title">
    <div class="mvp-trend-header">
      <div>
        <h3 id="mvp-trend-title">${esc(award.race)} over time</h3>
        <p class="muted">${award.metric === "gain" ? `Running PAV per game minus each player’s Season ${DATA.meta.season - 1} average for ${group}.`
          : `Running ${esc(award.unit || RT().label)} averages for ${group} after each team game.`}
          ${!award.metric && usesPublishedAwardSp() ? "The final point uses the published season average where available." : ""}</p>
      </div>
      ${players.length > 2 ? '<button type="button" data-trend-compare>Compare top two</button>' : ""}
    </div>
    <div class="mvp-trend-plot">
      <canvas aria-hidden="true"></canvas>
      <p class="mvp-trend-empty" hidden>Select a player to show their trend.</p>
    </div>
    <div class="mvp-trend-controls">
      <label for="mvp-trend-game">Team game <output id="mvp-trend-game-number" for="mvp-trend-game">${latest}</output></label>
      <input id="mvp-trend-game" type="range" min="1" max="${latest}" value="${latest}"${latest === 1 ? " disabled" : ""}>
      <button type="button" data-trend-reset>Show all</button>
    </div>
    <div class="mvp-trend-legend" role="group" aria-label="Show or hide a player line">
      ${players.map((p, i) => `<button type="button" data-trend-player="${i}" data-team="${esc(p.team)}" aria-pressed="true">
        <svg class="mvp-trend-swatch" viewBox="0 0 24 6" aria-hidden="true">
          <line x1="0" y1="3" x2="24" y2="3" stroke-dasharray="${dashes[i].join(" ") || "none"}"/>
        </svg>
        <span><strong title="${esc(fullName(p))}">${esc(playerLabel(p))}</strong><small>${esc(p.team)}</small></span>
        <span class="mvp-trend-value"></span>
      </button>`).join("")}
    </div>
    <p class="small muted" data-trend-summary aria-live="polite"></p>
  </section>`;
}

let awardTrendResize;

function bindAwardTrend() {
  awardTrendResize?.disconnect();
  awardTrendResize = undefined;
  const panel = document.getElementById("mvp-trend");
  if (!panel) return;

  const award = awardSet()[awardView];
  const players = awardTrendPlayers(award, awardRanking(award));
  const ratingLabel = award.unit || RT().label;
  const series = players.map((p) => p.points);
  const visible = new Set(players.map((_, i) => i));
  const plot = panel.querySelector(".mvp-trend-plot");
  const canvas = plot.querySelector("canvas");
  const ctx = canvas.getContext("2d");
  const slider = panel.querySelector("input");
  const output = panel.querySelector("output");
  const summary = panel.querySelector("[data-trend-summary]");
  const empty = panel.querySelector(".mvp-trend-empty");
  const buttons = [...panel.querySelectorAll("[data-trend-player]")];
  const colors = buttons.map((button) => getComputedStyle(button).getPropertyValue("--team-highlight").trim());
  const dashes = awardTrendDashes(players);
  const latest = Number(slider.max);
  const inset = { left: 46, right: 14, top: 14, bottom: 44 };
  const values = series.flat().filter(Boolean).map((point) => point.average);
  const step = Math.max(5, Math.ceil((Math.max(...values) - Math.min(...values)) / 30) * 5);
  const low = Math.floor(Math.min(...values) / step) * step;
  const high = Math.max(low + step, Math.ceil(Math.max(...values) / step) * step);
  let selected = latest;

  function draw() {
    if (!ctx) return;
    const { width, height } = canvas.getBoundingClientRect();
    if (width <= inset.left + inset.right || height <= inset.top + inset.bottom) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const w = width - inset.left - inset.right;
    const h = height - inset.top - inset.bottom;
    const x = (game) => inset.left + w * (latest === 1 ? 0.5 : (game - 1) / (latest - 1));
    const y = (average) => inset.top + h * (high - average) / (high - low);
    const theme = getComputedStyle(panel);
    const grid = theme.getPropertyValue("--line").trim();
    const muted = theme.getPropertyValue("--muted").trim();

    ctx.font = "12px system-ui";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    for (let tick = low; tick <= high; tick += step) {
      const yy = y(tick);
      ctx.fillStyle = muted;
      ctx.fillText(tick, inset.left - 8, yy);
      ctx.strokeStyle = grid;
      ctx.beginPath();
      ctx.moveTo(inset.left, yy);
      ctx.lineTo(width - inset.right, yy);
      ctx.stroke();
    }
    ctx.textAlign = "center";
    ctx.fillStyle = muted;
    const tickEvery = Math.max(1, Math.ceil((latest - 1) / Math.max(1, Math.floor(w / 30))));
    for (let game = 1; game <= latest; game++) {
      if (game === latest || ((game - 1) % tickEvery === 0 && latest - game >= tickEvery)) {
        ctx.fillText(game, x(game), height - 30);
      }
    }
    ctx.fillText("Team game", inset.left + w / 2, height - 10);
    ctx.save();
    ctx.translate(10, inset.top + h / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(`${ratingLabel} per game`, 0, 0);
    ctx.restore();

    ctx.strokeStyle = muted;
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.moveTo(x(selected), inset.top);
    ctx.lineTo(x(selected), inset.top + h);
    ctx.stroke();
    ctx.setLineDash([]);

    for (const [i, points] of series.entries()) {
      if (!visible.has(i)) continue;
      ctx.strokeStyle = ctx.fillStyle = colors[i];
      ctx.lineWidth = i < 2 ? 2.6 : 1.8;
      ctx.lineJoin = "round";
      ctx.setLineDash(dashes[i]);
      ctx.beginPath();
      points.forEach((point, j) => {
        if (!point) return;
        ctx.lineTo(x(j + 1), y(point.average));
      });
      ctx.stroke();
      ctx.setLineDash([]);
      const point = points[selected - 1];
      if (point) {
        ctx.beginPath();
        ctx.arc(x(selected), y(point.average), 4, 0, 2 * Math.PI);
        ctx.fill();
      }
    }
  }

  function selectGame(game) {
    selected = game;
    slider.value = output.value = String(game);
    const points = series.map((track) => track[game - 1]);
    buttons.forEach((button, i) => {
      const point = points[i];
      button.setAttribute("aria-pressed", String(visible.has(i)));
      const label = button.querySelector(".mvp-trend-value");
      label.textContent = point ? awardMetricValue(award, point.average) : "—";
      const detail = point?.published_sp ? "Published final average" : point
        ? (point.game_sp === null ? "Sat out" : `${point.game_sp} ${award.metric === "gain" ? "PAV" : ratingLabel} that game`) : "No average yet";
      button.title = detail;
      button.setAttribute("aria-label", `${fullName(players[i])}, ${point ? `${label.textContent} ${ratingLabel} per game, ` : ""}${detail}`);
    });
    const leader = [...visible].filter((i) => points[i])
      .sort((a, b) => points[b].average - points[a].average)[0];
    summary.textContent = leader === undefined ? "" :
      `After team game ${game}, ${fullName(players[leader])} leads the players shown at ${awardMetricValue(award, points[leader].average)} ${ratingLabel} per game.`;
    empty.hidden = visible.size > 0;
    draw();
  }

  slider.addEventListener("input", () => selectGame(Number(slider.value)));
  canvas.addEventListener("pointerdown", (event) => {
    const { left, width } = canvas.getBoundingClientRect();
    const fraction = (event.clientX - left - inset.left) / (width - inset.left - inset.right);
    selectGame(Math.max(1, Math.min(latest, 1 + Math.round(fraction * (latest - 1)))));
  });
  buttons.forEach((button, i) => button.addEventListener("click", () => {
    if (visible.has(i)) visible.delete(i);
    else visible.add(i);
    selectGame(selected);
  }));
  panel.querySelector("[data-trend-reset]").addEventListener("click", () => {
    players.forEach((_, i) => visible.add(i));
    selectGame(selected);
  });
  panel.querySelector("[data-trend-compare]")?.addEventListener("click", () => {
    visible.clear();
    visible.add(0).add(1);
    selectGame(selected);
  });
  awardTrendResize = new ResizeObserver(draw);
  awardTrendResize.observe(plot);
  selectGame(latest);
}

function pageAwards() {
  if (isLimited() && !hasCompleteBoxScoreArchive()) return pageAwardsLimited();
  const R = DATA.meta.rules;
  const bonus = R.sp_win_bonus;
  const spStats = R.sp_assist_steal_weight === 1 ? "PTS + REB + AST + STL + BLK" : "PTS + REB + 2×AST + 2×STL + BLK";
  const AW = awardSet();
  if (!AW[awardView]) awardView = "mvp";
  const award = AW[awardView];
  award.key = awardView;
  const ranked = awardRanking(award);
  if (awardView === "rookie" && DATA.award_eligibility?.length) {
    let eligibleRank = 0;
    ranked.forEach((p) => {
      p.eligibleRank = awardEligibility(p.id, "roy")?.eligibility_status === "Eligible"
        && !awardDisqualification(p.id, "rookie") ? ++eligibleRank : null;
    });
  }
  const rt = RT();
  const publishedAwardSp = usesPublishedAwardSp();
  const official = officialAwards();
  const officialAwardsPublished = Boolean(DATA.awards?.mvp || DATA.awards?.mythical?.length);
  const rookieEligibility = DATA.rookie_eligibility;
  const stageComplete = DATA.stages.season.standings.every((team) => team.gp >= DATA.meta.elim_games);
  const defenseTeamLabel = DATA.awards?.all_defensive?.length ? "Estimated DSP top five" : "Projected All-Defensive";
  const metricLeaderLabel = awardView === "dpoy"
    ? (DATA.awards?.dpoy ? "Estimated DSP leader" : "Projected DPOY")
    : (DATA.awards?.mip ? "Calculated PAV gain leader" : "Projected MIP");
  const candidateStatus = (p) => {
    const entry = DATA[award.candidateKey]?.[p.id];
    const freshman = DATA.freshman_candidates?.[p.id];
    const confirmed = entry?.confirmed || (entry && !entry.evidence);
    const label = !confirmed ? "Unverified newcomer"
      : !isNcaa() ? (entry.basis === "uaap_juniors" ? "Rookie · UAAP juniors"
        : entry.basis === "overseas_high_school" ? "Rookie · overseas high school" : "Verified rookie")
      : freshman ? (entry?.basis === "ncaa_juniors" ? "Freshman + rookie · NCAA juniors"
        : entry?.basis === "overseas_high_school" ? "Freshman + rookie · overseas high school" : "Freshman + rookie")
      : entry?.basis === "overseas_college_transfer" ? "Rookie only · overseas college transfer"
      : entry?.basis === "college_transfer" ? "Rookie only · college transfer" : "Documented NCAA rookie";
    const detail = [entry?.previous_school, entry?.reason].filter(Boolean).join(". ");
    return entry?.source ? `<a href="${esc(entry.source)}" title="${esc(detail)}">${esc(label)}</a>`
      : `<span title="${esc(detail || "First NCAA seniors season still needs confirmation.")}">${esc(label)}</span>`;
  };

  const toggle = `<div class="seg" role="group" aria-label="Award race">
    ${Object.entries(AW).map(([k, a]) =>
      `<button type="button" data-award="${k}" aria-pressed="${awardView === k}" class="${awardView === k ? "active" : ""}">${a.label}</button>`).join("")}
  </div>`;

  const cols = [
    { key: "rank", label: awardView === "rookie" && DATA.award_eligibility?.length ? "SP #" : "#", render: (p) => `<strong>${p.awardRank}</strong>` },
    ...(awardView === "rookie" && DATA.award_eligibility?.length
      ? [{ key: "eligibleRank", label: "Eligible #", render: (p) => p.eligibleRank || '<span class="muted">—</span>' }] : []),
    { key: "player", label: "Player", left: true, sticky: true, sortValue: playerLabel,
      render: (p) => `<a href="${href("player/" + encodeURIComponent(p.id), "season")}" title="${esc(fullName(p))}">${esc(playerLabel(p))}</a>`
        + (isRookie(p) && awardView !== "rookie" ? ' <span class="badge badge-rookie" title="Rookie">R</span>' : "")
        + awardDisqualificationBadge(p)
        + (award.metric && p.awardRank === 1 ? ` <span class="status-tag">${metricLeaderLabel}</span>` : "")
        + (awardView === "dpoy" && inLine(p) && p.awardRank > 1 ? ` <span class="status-tag">${defenseTeamLabel}</span>` : "")
        + (officialWinnerIds.has(p.id) ? ` <span class="status-tag">${awardView === "mythical" ? "Official selection" : "Official winner"}</span>` : "")
        + (inLine(p) && award.canWin && !officialWinnerIds.size ? ' <span class="status-tag">Projected MVP</span>' : "")
        + (award.canWin && !award.waiting && !(isJuniors() && officialWinnerIds.size) && !award.canWin(p) ? ' <span class="status-tag status-blocked" title="Team did not reach the NCAA semifinals">MVP ineligible</span>' : "")
        + (blocked(p) ? ' <span class="status-tag status-blocked" title="Only one FSA can make the Mythical Team">FSA limit</span>' : "") },
    { key: "team", label: "Team", left: true, render: (p) => teamLink(p.team) },
    ...(awardView === "rookie" && DATA.award_eligibility?.length ? [{ key: "eligibility", label: "Eligibility status", left: true,
        render: (p) => {
          const entry = awardEligibility(p.id, "roy");
          if (!entry) return '<span class="muted">Unverified</span>';
          return `<button type="button" class="status-tag eligibility-trigger${entry.eligibility_status === "Unverified" ? " status-pending" : entry.eligibility_status === "Ineligible" ? " status-blocked" : entry.eligibility_status === "Eligible" ? " status-eligible" : ""}" data-eligibility-id="${esc(p.id)}" data-eligibility-award="roy">${esc(entry.eligibility_status)}</button>`;
        } }] : award.candidateKey ? [{ key: "eligibility", label: "Eligibility evidence", left: true, render: candidateStatus }] : []),
    { key: "gp", label: "GP" },
    { key: "wins", label: "W", title: "Team wins in games he played", render: (p) => p.totals.wins },
    { key: "sp", label: rt.label, title: `${rt.name} per game`, render: (p) =>
      `<strong class="sp-value">${rtNum(p.sp)}</strong>` },
    { key: "stats", label: rt.stats_label || "Stats ×2", title: rt.stats_title || `2 × (${spStats}), per game`,
      render: (p) => num(p.sp_parts.stats) },
    { key: "tov", label: isNcaa() ? "−2TO" : "−TO", title: isNcaa() ? "Two points deducted per turnover, per game" : "Turnovers per game", render: (p) => `<span class="sp-minus">−${num(p.sp_parts.tov)}</span>` },
    ...(!isNcaa() || R.sp_penalty_points ? [{ key: "pen", label: isNcaa() ? "−T/F" : "−T/U/DQ", title: R.sp_penalty_points
      ? `${R.sp_penalty_points} points per recorded ${isNcaa() ? "player technical or flagrant" : "technical, unsportsmanlike, or disqualifying"} foul, per game`
      : "Technical and unsportsmanlike foul deductions unavailable",
      render: (p) => !R.sp_penalty_points ? '<span class="muted">—</span>' : p.totals.penalty_fouls
        ? `<span class="sp-minus" title="${p.totals.penalty_fouls} total">−${num(p.sp_parts.penalty)}</span>` : '<span class="muted">0</span>' }] : []),
    ...(bonus ? [{ key: "bonus", label: "+Wins", title: `${bonus} points per win, per game`,
      render: (p) => `<span class="sp-plus">+${num(p.sp_parts.bonus)}</span>` }] : []),
    { key: "pts", label: "PTS", render: (p) => num(p.pts) },
    { key: "reb", label: "REB", render: (p) => num(p.reb) },
    { key: "ast", label: "AST", render: (p) => num(p.ast) },
    { key: "stl", label: "STL", render: (p) => num(p.stl) },
    { key: "blk", label: "BLK", render: (p) => num(p.blk) },
  ];

  const metricColumn = { key: award.metric, label: award.unit, render: (p) =>
    `<strong class="sp-value">${awardMetricValue(award, p[award.metric])}</strong>` };
  const raceCols = award.metric === "defense" ? [...cols.slice(0, 4), metricColumn,
    { key: "reb", label: "REB", render: (p) => num(p.reb) }, ...cols.slice(-2)]
    : award.metric === "gain" ? [...cols.slice(0, 4),
      { key: "priorGp", label: `S${DATA.meta.season - 1} GP` },
      { key: "priorPav", label: `S${DATA.meta.season - 1} PAV`, render: (p) => num(p.priorPav, 2) },
      { key: "sp", label: `S${DATA.meta.season} PAV`, render: (p) => num(p.sp, 2) },
      metricColumn] : cols;

  const officialWinners = awardView === "mythical" ? DATA.awards?.mythical
    : awardView === "rookie" ? [DATA.awards?.roy]
    : awardView === "freshman" ? [DATA.awards?.foy]
    : [DATA.awards?.[awardView]];
  const officialWinnerIds = new Set((officialWinners || []).filter(Boolean).map((p) => p.id));
  const winners = officialWinnerIds.size && !(awardView === "rookie" && DATA.award_eligibility?.length)
    ? ranked.filter((p) => officialWinnerIds.has(p.id))
    : awardWinners(award, ranked);
  const winnerIds = new Set(winners.map((p) => p.id));
  const inLine = (p) => winnerIds.has(p.id);
  const cutoff = winners.length ? winners[winners.length - 1].sp : Infinity;
  // an FSA who scored enough to make the team but is shut out by the one-FSA cap
  const blocked = (p) => award.fsaSlot && p.fsa && !awardDisqualification(p.id, awardView) && !inLine(p) && p.sp >= cutoff;
  const disqualifications = ranked.flatMap((p) => {
    const entry = awardDisqualification(p.id, awardView);
    return entry ? [`<p class="small muted">${esc(entry.reason)} <a href="${esc(entry.source)}">${esc(entry.source_label || "Commissioner’s explanation")}</a></p>`] : [];
  });
  const pendingRookies = awardView === "rookie" && !DATA.award_eligibility?.length && DATA.rookie_eligibility?.mode === "verified_high_school"
    ? Object.entries(DATA.rookie_candidates || {}).filter(([, entry]) => !entry.confirmed) : [];
  const pendingRookieList = pendingRookies.length ? `<details class="card"><summary>Newcomers awaiting eligibility evidence · ${pendingRookies.length}</summary>
    <p class="muted small">These players are excluded from the rookie race until their high-school pathway and prior league experience are verified.</p>
    <ul>${pendingRookies.map(([id]) => `<li>${playerLink({ id })} · ${esc(id.split("|")[0])}</li>`).join("")}</ul></details>` : "";
  const freshmanEntries = awardView === "freshman" && isNcaa()
    ? Object.entries(DATA.freshman_candidates || {}) : [];
  const freshmanAppearances = new Map([
    ...(DATA.stages.playoffs?.players || []), ...DATA.stages.season.players,
  ].map((p) => [p.id, p]));
  const unrankedFreshmen = freshmanEntries.filter(([id]) => !ranked.some((p) => p.id === id));
  const freshmanCountNote = freshmanEntries.length ? `
    <p class="muted small">${freshmanEntries.length} identified freshmen across all 10 schools; ${ranked.length} meet the group-stage games-played minimum and appear in this award ladder. ${unrankedFreshmen.length} are listed separately below.</p>` : "";
  const unrankedFreshmanList = unrankedFreshmen.length ? `
    <details class="card"><summary>Other identified freshmen · ${unrankedFreshmen.length} below the award games-played minimum</summary>
      <p class="muted small">These players are still freshmen. They are outside the award ladder because they did not play enough group-stage games.</p>
      <ul>${unrankedFreshmen.map(([id, entry]) => {
        const p = freshmanAppearances.get(id);
        const regular = DATA.stages.season.players.find((row) => row.id === id);
        const gp = regular?.gp || 0;
        return `<li>${officialPlayerName(p || { id, full_name: entry.name }, "season")} · ${esc(id.split("|")[0])} · ${gp} group-stage games${entry.source ? ` · <a href="${esc(entry.source)}">Eligibility source</a>` : ""}</li>`;
      }).join("")}</ul>
    </details>` : "";
  const rookieCoverage = DATA.stages.season?.stats_coverage;
  return `
    <h1>${seasonName()} Awards</h1>
    <dialog class="eligibility-dialog" id="eligibility-dialog" aria-labelledby="eligibility-dialog-title"></dialog>
    ${partialBoxScoreStats("season") ? statsCoverageNotice("season") : ""}
    ${isNcaa() ? official : ""}
    ${!isNcaa() ? playersOfTheWeek() : ""}
    ${isNcaa() && officialAwardsPublished ? "" : `<h2>${esc(rt.name)} race${rt.estimated && !publishedAwardSp ? " (estimated)" : ""}</h2>
    <p class="muted">${isNcaa()
      ? `The NCAA picks its MVP and Mythical Five by ${esc(rt.name)} (${rt.label}) per game. PAVs use box-score totals, wins and recorded technical/flagrant fouls (see “How PAVs are counted”).`
      : esc(rt.check || "Every award is decided by UAAP Statistical Points (SPs) per game.")} ${partialBoxScoreStats("season") && rookieCoverage
      ? `Provisional numbers from ${rookieCoverage.available} of ${rookieCoverage.total} box-scored ${esc(stageLabel("season").toLowerCase())} games; qualification uses 50% of each team's uploaded games.`
      : DATA.meta.complete || stageComplete
      ? `Final ${esc(stageLabel("season").toLowerCase())} numbers (${DATA.meta.elim_games || 14} games).`
      : `Projected from the ${esc(stageLabel("season").toLowerCase())} so far.`}</p>
    <div class="award-grid">
      ${Object.keys(AW).map(awardCard).join("")}
    </div>`}

    <h2 id="award-race">${esc(award.race)}</h2>
    ${awardView === "rookie" && DATA.award_eligibility?.length ? `<p class="card limited-note" role="status">Season ${DATA.meta.season} ROY race is ${awardEligibilityRecords().some((entry) => entry.eligibility_status === "Unverified") ? "provisional while eligibility remains unverified" : "based on verified eligibility"}. Official historical winners are listed separately.</p>` : ""}
    ${freshmanCountNote}
    <div class="filters">${toggle}
      <span class="muted small">${award.metric || award.candidateKey ? esc(award.who) : award.canWin ? "All qualified players are ranked by PAV. Only semifinalists can win MVP." : esc(award.who) + (publishedAwardSp ? " · Official scores use the published totals. Game-by-game breakdowns use documented fouls." : award.mustLeadOverall || award.fsaSlot ? "" : ` · ${award.size === 1 ? "the leader wins" : `top ${award.size} make the team`}`)}</span></div>
    ${awardTrendChart(award, ranked)}
    ${table("award-race", raceCols, ranked, { sortable: false, scrollLabel: award.race, empty: awardRaceEmpty(award),
      rowClass: (p) => (inLine(p) ? "row-award" : blocked(p) || awardDisqualification(p.id, awardView) ? "row-blocked" : "") })}
    ${disqualifications.join("")}
    ${unrankedFreshmanList}

    <details class="sp-formula card">
      <summary class="sp-formula-head">${icon("info")}<strong>How ${rtPlural()} are counted</strong></summary>
      ${rt.steps ? `<ol>${rt.steps.map((x) => `<li>${x}</li>`).join("")}</ol>
      ${rt.check ? `<p class="small muted">${esc(rt.check)}</p>` : ""}` : `<ol>
        <li><code>${spStats}</code></li>
        <li>Multiply the result by <strong>2</strong></li>
        <li>Subtract <strong>turnovers</strong>${R.sp_penalty_points ? ` and <strong>${R.sp_penalty_points} points</strong> per recorded technical, unsportsmanlike, or disqualifying foul` : ""}</li>
        <li>Add <strong>${bonus} bonus points</strong> for each team win he played in</li>
        <li>Divide by <strong>games played</strong></li>
      </ol>
      <p class="small muted">${esc(rt.check || "Checked against the official Season 88 SP ladder: this formula reproduces every published value exactly.")}</p>`}
    </details>
    ${isNcaa() ? '<p class="note">PAV is calculated from totals before division. Adding the displayed two-decimal breakdowns can differ slightly because each column is rounded separately.</p>' : ""}
    ${isNcaa() && (DATA.meta.pav_foul_coverage?.missing_games?.length || DATA.meta.pav_foul_coverage?.missing_play_by_play?.length) ? '<p class="note">Some games lack play-by-play foul records. Calculated PAVs for affected players may omit technical/flagrant foul deductions.</p>' : ""}
    <p class="note">Players must appear in at least ${R.min_games_share * 100}% of their team’s group-stage games to qualify.
      ${isNcaa() ? (isNcaa102() ? "For NCAA Season 102 MVP, the player’s team must also have reached the semifinals." : "")
        : isJuniors() ? "Juniors statistics are kept separate from seniors and U16."
        : DATA.award_eligibility?.length ? "ROY eligibility is shown beside each player in the rookie race."
        : rookieEligibility ? `${esc(rookieEligibility.description)} <a href="${esc(rookieEligibility.source)}">Eligibility evidence</a>`
          : `Rookies are players listed as 1st year.${R.sp_penalty_points ? " Player foul deductions use available LiveStats play-by-play and documented rulings." : ""}`}
      ${isNcaa() || isJuniors() ? "" : "One-and-done and two-and-through players are ineligible for Rookie of the Year."}</p>
    ${pendingRookieList}
    ${statTitlesSection()}
    ${isNcaa() ? playersOfTheWeek() : ""}
    ${isNcaa() ? "" : official}
    ${!isNcaa() && DATA.official?.sp_leaders?.length ? `<h2>Official Statistical Points</h2>
      <p class="muted small">${esc(DATA.official.sp_leaders_note)}.</p>
      ${officialLeaderTable("official-sp", DATA.official.sp_leaders, "SP", { rank: true, decimals: rt.decimals })}` : ""}`;
}

function bindAwardToggle() {
  bindAwardTrend();
  document.querySelectorAll("[data-award]").forEach((b) => (b.onclick = () => {
    awardView = b.dataset.award;
    const fromCard = b.classList.contains("award-race-link");
    render();
    if (fromCard) document.getElementById("award-race")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }));
  const dialog = document.getElementById("eligibility-dialog");
  document.querySelectorAll("[data-eligibility-id]").forEach((button) => (button.onclick = () => {
    const id = button.dataset.eligibilityId;
    const isRoy = button.dataset.eligibilityAward === "roy";
    const entry = isRoy ? awardEligibility(id, "roy") : awardDisqualification(id, button.dataset.eligibilityAward);
    if (!entry || !dialog) return;
    const person = DATA.stages.season.players.find((player) => player.id === id);
    const name = person ? playerFullName(person, DATA) : DATA.player_profiles?.[id]?.full_name || id;
    const title = isRoy ? "Rookie of the Year eligibility" : "Award eligibility";
    const explanation = isRoy ? entry.explanation : entry.reason;
    const source = isRoy ? entry.source_url : entry.source;
    dialog.innerHTML = `<div class="eligibility-dialog-head"><h2 id="eligibility-dialog-title">${esc(name)}</h2><button type="button" class="eligibility-dialog-close" aria-label="Close eligibility explanation">×</button></div>
      <p class="small muted">${title}</p>
      ${isRoy ? `<p><span class="status-tag${entry.eligibility_status === "Ineligible" ? " status-blocked" : entry.eligibility_status === "Unverified" ? " status-pending" : entry.eligibility_status === "Eligible" ? " status-eligible" : ""}">${esc(entry.eligibility_status)}</span></p>` : ""}
      <p>${esc(explanation || "No explanation recorded.")}</p>
      ${isRoy && entry.transfer ? `<p><strong>Transfer:</strong> ${esc(entry.transfer)}</p>` : ""}
      ${isRoy && entry.participation_note ? `<p><strong>Participation:</strong> ${esc(entry.participation_note)}</p>` : ""}
      ${source ? `<p class="small"><a href="${esc(source)}" target="_blank" rel="noopener">${esc(entry.source_publication || entry.source_label || "Supporting source")}</a>${entry.rule_source_url ? ` · <a href="${esc(entry.rule_source_url)}" target="_blank" rel="noopener">Award rule</a>` : ""}</p>` : '<p class="small muted">No supporting source recorded.</p>'}`;
    dialog.querySelector(".eligibility-dialog-close").onclick = () => dialog.close();
    dialog.showModal();
  }));
  if (dialog) dialog.onclick = (event) => { if (event.target === dialog) dialog.close(); };
}
