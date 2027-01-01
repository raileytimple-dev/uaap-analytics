// Award races (MVP, ROY, FSA, NCAA awards) ranked by Statistical Points / PAV.

// ---------- awards race (UAAP Statistical Points) ----------
// MVP = top local, Rookie of the Year = top rookie, Best FSA = top FSA,
// Mythical Team = top 5 overall. Everyone must meet the games-played rule.

const isTwoAndThrough = (profile) => profile?.final_eligible_season?.label === "Two-and-through";
const eligibilityOverridesKey = (data = DATA) => `rainalytics-award-eligibility-${data.meta.league}-${data.meta.season}`;
function awardEligibilityRecords(data = DATA) {
  const base = data.award_eligibility || [];
  let overrides = {};
  try { overrides = JSON.parse(localStorage.getItem(eligibilityOverridesKey(data)) || "{}"); } catch {}
  return base.map((entry) => ({ ...entry, ...(overrides[`${entry.player_id}|${entry.award_type}`] || {}) }));
}
function awardEligibility(playerId, awardType = "roy", data = DATA) {
  return awardEligibilityRecords(data).find((entry) => entry.player_id === playerId && entry.award_type === awardType);
}
// A rookie by the site's eligibility rules, in the given season (the one on screen by default).
const isRookie = (p, data = DATA) => {
  const id = data.player_aliases?.[p.id] || p.id;
  if (data.meta.league === "NCAA") {
    const entry = data.rookie_candidates?.[id];
    return Boolean(entry && (entry.confirmed || !entry.evidence));
  }
  const profile = data.player_profiles?.[id];
  if (data.award_eligibility?.length) return awardEligibility(id, "roy", data)?.eligibility_status === "Eligible";
  if (data.rookie_eligibility?.mode === "verified_high_school") {
    return data.rookie_candidates?.[id]?.confirmed === true
      && !data.rookie_eligibility.exclude?.includes(id);
  }
  return profile?.year === "1st year" && !profile.one_and_done_source && !isTwoAndThrough(profile)
    && !data.rookie_eligibility?.exclude?.includes(id);
};
const ROOKIE_BADGE = ' <span class="badge badge-rookie" title="Rookie" aria-label="Rookie">R</span>';
// Season 82 keeps limited mode; its documented rookies are marked like every other season's.
const marksArchiveRookies = () => !isNcaa() && isLimited() && DATA.rookie_eligibility?.mode === "verified_high_school";
// Every player link carries an R for rookies, in every season and league.
const rookieBadge = (p, data = DATA) => (p?.id && data?.meta && isRookie(p, data) ? ROOKIE_BADGE : "");
const archiveRookieBadge = (p) => rookieBadge(p); // older name kept for existing callers
// NCAA roster tags. Pass { rookie: false } after a playerLink, which already shows the R.
function rosterEligibilityBadges(p, { rookie = true } = {}) {
  if (!isNcaa()) return "";
  const id = DATA.player_aliases?.[p.id] || p.id;
  const entry = DATA.freshman_candidates?.[id];
  const freshman = Boolean(entry && (entry.confirmed || !entry.evidence));
  return (rookie && (isRookie({ id }) || freshman) ? ROOKIE_BADGE : "")
    + (freshman
      ? ' <span class="badge badge-freshman" title="Freshman" aria-label="Freshman">F</span>' : "");
}
function rosterEligibilityLegend() {
  return isNcaa() ? '<p class="muted small">R = Rookie · F = Freshman. Freshmen are also rookies.</p>'
    : marksArchiveRookies() ? '<p class="muted small">R = Rookie, straight from high school.</p>'
    : '<p class="muted small">R = Rookie (first season in the league).</p>';
}
const fullName = (p) => playerFullName(p);

// ---------- seasons without a complete set of player box scores ----------
// Archived seasons keep their published awards and leader lists.

const isLimited = () => Boolean(DATA.meta.limited);
const hasBoxScoreStats = () => !isLimited() || Boolean(DATA.meta.box_score_archive);
const partialBoxScoreStats = (stage = current.stage) => Boolean(DATA.stages[stage]?.stats_coverage
  && !DATA.stages[stage].stats_coverage.complete);
const playerStatRanks = (player, stage = current.stage) => partialBoxScoreStats(stage) && player.available_ranks ? player.available_ranks : player.ranks || {};
const playerStatsQualified = (player, stage = current.stage) => partialBoxScoreStats(stage) ? Boolean(player.available_qualified) : player.qualified;
// UAAP men's seasons from 84 on show the same coverage details as the Season 82 archive.
const showsBoxScoreCoverage = () => Boolean(DATA.meta.box_score_archive)
  || (!isNcaa() && !isJuniors() && DATA.meta.season >= 84);
function statsCoverageNotice(stage = current.stage) {
  if (!showsBoxScoreCoverage()) return "";
  return `<p class="card limited-note" role="note">${esc(boxScoreCoverage(DATA, "", stage))}.
    ${partialBoxScoreStats(stage) ? "Player averages, rankings and records on this page cover uploaded games only. Qualification uses 50% of each team's uploaded games. Calculated SP is provisional; missing foul records can affect it." : `Player statistics use the available box scores.${DATA.meta.box_score_archive ? " SP is calculated from them; missing foul records can affect it." : ""}`}</p>`;
}
const formatTime = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

function boxScoreCoverage(data, team, stage = "season") {
  const games = data.games.filter((game) =>
    gameInStage(game, stage) &&
    (!team || game.team_a === team || game.team_b === team));
  const available = games.filter((game) => data.box_scores?.[game.game_id]).length;
  return `${available} of ${games.length} ${team ? team + " " : ""}${stage === "season" ? "regular-season " : ""}games have box scores`;
}
const fsaBadge = (p) => (p?.fsa ? ' <span class="badge" title="Foreign Student-Athlete">FSA</span>' : "");
// an official name with no player page behind it
const plainName = (p) => `<span title="${esc(fullName(p))}">${esc(playerLabel(p))}</span>${fsaBadge(p)}`;
const officialPlayerName = (p, stage = current.stage) => p.id
  ? `<a href="${href("player/" + encodeURIComponent(p.id), stage)}" title="${esc(fullName(p))}">${esc(playerLabel(p))}</a>${fsaBadge(p)}`
  : plainName(p);

// Standings card for seasons with every box score: what the game pages include and where it came from.
function boxScoreSeasonNotice() {
  const details = Object.values(DATA.box_score_details || {});
  if (isLimited() || !showsBoxScoreCoverage() || !details.length) return "";
  const available = DATA.games.filter((game) => DATA.box_scores?.[game.game_id]).length;
  const quarters = details.filter((sheet) => sheet.quarters).length;
  const all = (count) => count === DATA.games.length;
  const appearances = Object.values(DATA.box_scores).flatMap((teams) => Object.values(teams)).flat()
    .filter((row) => !row.dnp).length;
  const sources = [...new Set([DATA.meta.standings_source || DATA.meta.reference_url, ...(DATA.meta.sources || [])].filter(Boolean))]
    .map((url) => `<a class="icon-link" href="${esc(url)}" target="_blank" rel="noopener">${esc(new URL(url).hostname.replace(/^www\.|^en\./, ""))}${icon("external")}</a>`);
  return `<div class="card limited-note" role="note">${icon("info")}
    <div><strong>Box scores are available for ${all(available) ? `all ${available}` : `${available} of ${DATA.games.length}`} ${seasonName()} games${DATA.meta.complete ? "" : " played so far"}.</strong>
      <span class="muted">${appearances.toLocaleString("en-US")} player appearances.
        Game pages include team totals${details.some((sheet) => sheet.analysis) ? " and game analysis" : ""}${all(quarters) ? ", plus quarter scores"
          : quarters ? `; quarter scores are published for ${quarters} of ${DATA.games.length} games` : ""}.
        ${esc(DATA.meta.note || "")}</span>
      <span class="limited-sources small">Sources: ${[esc(DATA.meta.source), ...sources].join(" · ")}</span></div>
  </div>`;
}

function limitedNotice(what = "") {
  if (!isLimited()) return "";
  const sources = (DATA.meta.sources || []).map((url) => {
    const host = new URL(url).hostname.replace(/^www\.|^en\./, "");
    return `<a class="icon-link" href="${esc(url)}" target="_blank" rel="noopener">${esc(host)}${icon("external")}</a>`;
  }).join(" · ");
  return `<div class="card limited-note" role="note">${icon("info")}
    <div><strong>${DATA.meta.box_score_archive
      ? (DATA.meta.missing_box_scores?.length
        ? `${seasonName()} box scores are incomplete. ${boxScoreCoverage(DATA)}.`
        : `Box scores are available for all ${DATA.games.length} ${seasonName()} games.`)
      : `${seasonName()} has no player box scores.`}</strong>
      ${what || "Scores, standings, the bracket and the official awards and leaders are shown."}
      ${DATA.meta.note ? `<span class="muted"> ${esc(DATA.meta.note)}</span>` : ""}
      ${sources ? `<span class="limited-sources small">Sources: ${sources}</span>` : ""}</div>
  </div>`;
}

function officialLeaderTable(id, rows, valueLabel, { rank = false, decimals = null } = {}) {
  const fmt = (v) => (decimals === null ? String(v) : Number(v).toFixed(decimals));
  const cols = [
    ...(rank ? [{ key: "rank", label: "#", render: (_, i) => `<strong>${i + 1}</strong>` }] : [{ key: "cat", label: "Category", left: true }]),
    { key: "player", label: "Player", left: true, render: officialPlayerName },
    { key: "team", label: "Team", left: true, render: (r) => teamLink(r.team) },
    { key: "value", label: valueLabel, render: (r) => `<strong>${esc(fmt(r.value))}${/%$/.test(r.cat) ? "%" : ""}</strong>` },
  ];
  return table(id, cols, rows, { sortable: false, scrollLabel: valueLabel });
}

const AWARDS = {
  mvp: { label: "MVP", title: "Most Valuable Player", race: "MVP race", pick: (p) => !p.fsa, size: 1,
    who: "Local players" },
  rookie: { label: "Rookie", title: "Rookie of the Year", race: "Rookie of the Year race", pick: isRookie, size: 1,
    who: "Eligible first-year players" },
  fsa: { label: "Best FSA", title: "Best Foreign Student-Athlete", race: "Best FSA race", pick: (p) => p.fsa, size: 1,
    mustLeadOverall: true, since: 88, who: "Only if an FSA tops the overall SP race · first given in Season 88" },
  mythical: { label: "Mythical Team", title: "Mythical Team", race: "Mythical Team race", pick: () => true, size: 5,
    fsaSlot: true, who: "Top five eligible players, with at most one FSA" },
};

// NCAA PAV race; the other awards have their own qualification and ranking methods.
const NCAA_AWARDS = {
  mvp: { label: "MVP", title: "Most Valuable Player", race: "MVP race", pick: () => true, size: 1, who: "All players" },
  rookie: { label: "Rookie", title: "Rookie of the Year", race: "Rookie of the Year race",
    pick: (p) => Object.hasOwn(DATA.rookie_candidates || {}, p.id), size: 1,
    candidateKey: "rookie_candidates", officialKey: "roy",
    who: "First NCAA seniors season, including college transfers from other leagues or abroad. Eligible freshmen can also win Rookie of the Year. Unverified newcomers are flagged." },
  freshman: { label: "Freshman", title: "Freshman of the Year", race: "Freshman of the Year race",
    pick: (p) => Object.hasOwn(DATA.freshman_candidates || {}, p.id), size: 1,
    candidateKey: "freshman_candidates", officialKey: "foy",
    who: "First college season after high school: NCAA juniors, UAAP, provincial or overseas schools. Season 101 juniors entering Season 102 seniors qualify. All eligible freshmen also enter Rookie of the Year." },
  mythical: { label: "Mythical Five", title: "Mythical Five", race: "Mythical Five race", pick: () => true, size: 5,
    who: "All players · top 5" },
};
const isNcaa102 = () => isNcaa() && DATA.meta.season === 102;
const NCAA_EXTRA_RACES = {
  dpoy: { label: "DPOY", title: "Defensive Player of the Year", race: "Defensive Player of the Year race",
    metric: "defense", unit: "Estimated DSP", decimals: 2, size: 5,
    who: "Estimated Defensive Statistical Points per regular-season game: total rebounds + steals + blocks." },
  mip: { label: "Most Improved", title: "Most Improved Player", race: "Most Improved Player race",
    metric: "gain", unit: "PAV gain", decimals: 2, size: 1,
    who: "Change in calculated PAV per game from the previous season. Players must qualify in both seasons and match by team, box-score name and jersey number." },
};
let ncaaAwardBaseline;

function previousNcaaSeason(data) {
  return SEASONS.find((s) => s.league === "NCAA" && s.division === data.meta.division
    && s.number === data.meta.season - 1);
}

function awardSet() {
  if (!isNcaa() && isJuniors()) return {
    mvp: AWARDS.mvp,
    mythical: AWARDS.mythical,
    fsa: { ...AWARDS.fsa, since: 87, who: "Highest-ranked foreign student-athlete · introduced in juniors in Season 87" },
  };
  if (!isNcaa() && DATA.award_eligibility?.length) return {
    ...AWARDS,
    ...(DATA.meta.season <= 86 ? { mvp: { ...AWARDS.mvp, pick: () => true, who: "All players" } } : {}),
    rookie: { ...AWARDS.rookie, pick: (p) => Boolean(awardEligibility(p.id, "roy")) || isRookie(p),
      who: "First-season candidates; unresolved eligibility remains under review" },
  };
  if (!isNcaa() && DATA.meta.season <= 86) return {
    ...AWARDS,
    mvp: { ...AWARDS.mvp, pick: () => true, who: "All players" },
    ...(DATA.rookie_eligibility?.mode === "verified_high_school"
      ? { rookie: { ...AWARDS.rookie, candidateKey: "rookie_candidates", officialKey: "roy", who: "Documented rookies straight from high school" } }
      : DATA.rookie_eligibility ? { rookie: { ...AWARDS.rookie, who: DATA.rookie_eligibility.who || "True freshmen from both eligible cohorts" } } : {}),
  };
  if (!isNcaa()) return { ...AWARDS,
    ...(DATA.rookie_eligibility?.mode === "verified_high_school" ? {
      rookie: { ...AWARDS.rookie, candidateKey: "rookie_candidates", who: "Verified high-school entrants without prior college or senior-league play" },
    } : {}),
  };
  const awards = { ...NCAA_AWARDS, ...NCAA_EXTRA_RACES };
  if (!Object.keys(DATA.rookie_candidates || {}).length) delete awards.rookie;
  if (!Object.keys(DATA.freshman_candidates || {}).length) delete awards.freshman;
  if (isNcaa102()) {
    const round = DATA.playoffs?.rounds?.find((r) => r.name === "Semifinals");
    const semifinalists = new Set((round?.series || []).flatMap((series) => series.teams || []).filter(Boolean));
    awards.mvp = { ...awards.mvp,
      who: "Semifinalists eligible to win",
      canWin: (p) => semifinalists.has(p.team),
      waiting: semifinalists.size < 4,
    };
  }
  return awards;
}

let awardView = "mvp";

function usesPublishedAwardSp() {
  return RT().published_regular_season;
}

function spRanking(pick, stage = current.stage) {
  const ranked = DATA.stages[stage].players
    .filter((p) => playerStatsQualified(p, stage) && p.sp !== null && pick(p))
    .map((p) => ({ ...p }))
    .sort((a, b) => b.sp - a.sp);
  ranked.forEach((p, i) => { p.awardRank = i && p.sp === ranked[i - 1].sp ? ranked[i - 1].awardRank : i + 1; });
  return ranked;
}


function playerSpColumn() {
  const rating = RT();
  const title = isNcaa() ? "Player Average Value per game; published official values where available, calculated otherwise"
    : rating.published_regular_season ? "Published or calculated Statistical Points per game"
    : `${rating.estimated ? "Estimated " : ""}${rating.name} per game`;
  return { key: "sp", label: rating.label, title, render: (p) =>
    rtNum(p.sp) + rankTag(playerStatRanks(p).sp) };
}

function awardDisqualification(id, awardKey = null) {
  const entry = DATA.award_disqualifications?.[id];
  return entry && (!entry.award || entry.award === awardKey || (Array.isArray(entry.award) && entry.award.includes(awardKey))) ? entry : null;
}

// Award winners in SP order.
function awardWinners(award, ranked) {
  if (award.waiting) return [];
  const eligible = ranked.filter((p) => !awardDisqualification(p.id, award.key)
    && !(award.key === "rookie" && awardEligibility(p.id, "roy")?.eligibility_status === "Ineligible"));
  if (award.key === "rookie" && DATA.award_eligibility?.length) {
    if (awardEligibilityRecords().some((entry) => entry.eligibility_status === "Unverified")) {
      // The calculated pick waits for the review, but the UAAP's official winner is a fact: keep showing it.
      const official = DATA.awards?.roy?.id;
      return official ? ranked.filter((p) => p.id === official).slice(0, 1) : [];
    }
    return eligible.filter((p) => awardEligibility(p.id, "roy")?.eligibility_status === "Eligible").slice(0, award.size);
  }
  if (award.candidateKey) {
    const winner = DATA.awards?.[award.officialKey]?.id;
    if (winner) return ranked.filter((p) => p.id === winner);
    return eligible.filter((p) => {
      const entry = DATA[award.candidateKey][p.id];
      return entry?.confirmed || !entry?.evidence;
    }).slice(0, award.size);
  }
  if (award.fsaSlot) {
    const picks = [];
    let fsaSelected = false;
    for (const player of eligible) {
      if (player.fsa && fsaSelected) continue;
      picks.push(player);
      if (player.fsa) fsaSelected = true;
      if (picks.length === award.size) break;
    }
    return picks;
  }
  // Best FSA is only given when an FSA leads the whole SP race.
  if (award.mustLeadOverall) {
    const leader = spRanking(() => true, "season")[0];
    if (!leader || !award.pick(leader)) return [];
  }
  return eligible.filter((p) => !award.canWin || award.canWin(p)).slice(0, award.size);
}

function awardDisqualificationBadge(p) {
  const reviewed = awardView === "rookie" ? awardEligibility(p.id, "roy") : null;
  if (reviewed?.eligibility_status === "Ineligible") return ` <button type="button" class="status-tag status-blocked eligibility-trigger" data-eligibility-id="${esc(p.id)}" data-eligibility-award="roy">ROY ineligible</button>`;
  const entry = awardDisqualification(p.id, awardView);
  return entry ? ` <button type="button" class="status-tag status-blocked eligibility-trigger" data-eligibility-id="${esc(p.id)}" data-eligibility-award="${esc(awardView)}">Award ineligible</button>` : "";
}

function awardPlayerLine(p) {
  return `<a class="award-player" data-team="${esc(p.team)}" href="${href("player/" + encodeURIComponent(p.id), "season")}">
    ${teamLogo(p.team)}
    <span class="award-player-text"><strong title="${esc(fullName(p))}">${esc(playerLabel(p))}</strong><span>${esc(teamName(p.team))}${p.fsa ? " · FSA" : ""}</span></span>
    <span class="award-sp"><strong>${rtNum(p.sp)}</strong> ${rtPlural()}</span>
  </a>`;
}

function awardCard(key) {
  const award = awardSet()[key];
  award.key = key;
  if (award.metric) {
    const lead = awardRanking(award)[0];
    return `<section class="card award-card"${lead ? ` data-team="${esc(lead.team)}"` : ""}>
      <header class="award-head">${icon("award")}<div><h3>${awardTitleLink(key, award.title)}</h3><span>Estimated race leader</span></div></header>
      ${lead ? `${teamLogo(lead.team, "award-watermark")}<div class="award-winner">
        <strong><a href="${href("player/" + encodeURIComponent(lead.id), "season")}" title="${esc(fullName(lead))}">${esc(playerLabel(lead))}</a></strong><span class="award-team">${esc(teamName(lead.team))}</span>
        <span class="award-sp-big"><strong>${awardMetricValue(award, lead[award.metric])}</strong> ${award.unit}</span>
      </div>` : `<p class="muted small award-empty">${awardRaceEmpty(award)}</p>`}
      <button type="button" class="award-race-link" data-award="${key}">See the full race${icon("down")}</button>
    </section>`;
  }
  const pool = awardRanking(award);
  const winners = awardWinners(award, pool);
  const lead = winners[0];
  const notAwarded = () => {
    const top = pool[0];
    const overall = spRanking(() => true);
    const place = overall.findIndex((p) => p.id === top.id) + 1;
    return `<div class="award-winner"><strong class="muted">Not awarded</strong>
      <span class="award-line">No FSA tops the overall SP race. Top FSA: ${esc(playerLabel(top))} (${esc(top.team)}),
        ${rtNum(top.sp)} SPs, No. ${place} overall.</span></div>`;
  };
  const officialRoyOnly = award.key === "rookie" && Boolean(DATA.award_eligibility?.length)
    && awardEligibilityRecords().some((entry) => entry.eligibility_status === "Unverified");
  const notYet = award.since && DATA.meta.season < award.since;
  const body = notYet
    ? `<div class="award-winner"><strong class="muted">Not yet an award</strong>
        <span class="award-line">The UAAP first gave the Best FSA award in Season ${award.since}.
          ${pool[0] ? `Top FSA by SPs: ${esc(playerLabel(pool[0]))} (${esc(pool[0].team)}), ${rtNum(pool[0].sp)} SPs.` : ""}</span></div>`
    : award.waiting ? '<p class="muted small award-empty">Projected MVP appears once the semifinal field is set.</p>'
    : !winners.length ? (award.key === "rookie" && DATA.award_eligibility?.length && pool.length
      ? '<p class="muted small award-empty">Eligibility review is pending.</p>'
    : award.candidateKey && pool.length ? '<p class="muted small award-empty">Eligibility needs confirmation. See the candidate list.</p>'
    : award.mustLeadOverall && pool.length ? notAwarded()
    : '<p class="muted small award-empty">No qualified players yet.</p>')
    : award.size === 1
      ? `${teamLogo(lead.team, "award-watermark")}
        <div class="award-winner">
          ${award.canWin ? '<span class="award-line">Projected MVP</span>' : ""}
          <strong title="${esc(fullName(lead))}">${esc(playerLabel(lead))}</strong>
          <span class="award-team">${esc(teamName(lead.team))}</span>
          <span class="award-sp-big"><strong>${rtNum(lead.sp)}</strong> ${rtPlural()}</span>
          <span class="award-line">${num(lead.pts)} PTS · ${num(lead.reb)} REB · ${num(lead.ast)} AST</span>
          ${officialRoyOnly ? '<span class="award-line muted">Official winner · calculated race still under eligibility review</span>' : ""}
          <a class="icon-link small" href="${href("player/" + encodeURIComponent(lead.id), "season")}">Player page${icon("chevron-right")}</a>
        </div>`
      : `<ol class="award-list">${winners.map((p) => `<li>${awardPlayerLine(p)}</li>`).join("")}</ol>`;
  return `<section class="card award-card award-${key}"${award.size === 1 && lead ? ` data-team="${esc(lead.team)}"` : ""}>
    <header class="award-head">${icon(key === "mythical" ? "star" : "award")}
      <div><h3>${awardTitleLink(key, award.title)}</h3><span>${esc(award.who)}</span></div></header>
    ${body}
    <button type="button" class="award-race-link" data-award="${key}">See the full race${icon("down")}</button>
  </section>`;
}
