// GOAT ladder: UAAP men's players ranked by points for awards, titles, dominance, big games and seasons played,
// Seasons 80-89, from data/goat.json (scripts/build_goat.py, which holds the criteria).

let goatData;
let goatRequest;

function loadGoat() {
  if (!goatRequest) {
    goatRequest = fetch("data/goat.json")
      .then((response) => {
        if (!response.ok) throw new Error(`goat.json: HTTP ${response.status}`);
        return response.json();
      })
      .then((data) => { goatData = data; })
      .catch((error) => { goatRequest = undefined; throw error; });
  }
  return goatRequest;
}

const GOAT_PARTS = [
  ["awards", "Awards"], ["winning", "Winning"], ["dominance", "Dominance"], ["big_games", "Big games"], ["longevity", "Seasons"],
];
const goatPoints = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
const goatTimes = (n, one, many = `${one}s`) => (n === 1 ? one : `${n} ${many}`);

function goatPlayer(r, { full = false } = {}) {
  return `<a href="${href("player/" + encodeURIComponent(r.id), "season", String(r.season))}" title="${esc(r.name)}">${esc(full ? r.name : r.short)}</a>`;
}

function goatTeams(r) {
  return r.teams.map((code) => `<a class="team-label" data-team="${esc(code)}" href="${href("team/" + code, "season", String(r.season))}"
    aria-label="${esc(code)}">${teamLogo(code)}<span>${esc(code)}</span></a>`).join(" ");
}

const goatSpan = (r) => (r.first === r.last ? `S${r.first}` : `S${r.first}–S${r.last}`);

// "2× MVP · Finals MVP · 3 titles · 2× Mythical Five": the headline honors, most important first.
function goatHighlights(r) {
  const c = r.counts;
  const times = (n, label) => (n > 1 ? `${n}× ${label}` : label);
  return [
    c.mvp && times(c.mvp, "MVP"),
    c.finals_mvp && times(c.finals_mvp, "Finals MVP"),
    c.title_key + c.title_role && goatTimes(c.title_key + c.title_role, "title"),
    c.mythical && times(c.mythical, "Mythical Five"),
    c.fsa && "Best FSA",
    c.roy && "ROY",
    c.stat_title && goatTimes(c.stat_title, "stat title"),
  ].filter(Boolean).join(" · ") || "—";
}

function goatCriteria(G) {
  const P = G.points;
  const rows = [
    ["Awards", `MVP ${P.mvp} · Finals MVP ${P.finals_mvp} · Mythical Five ${P.mythical} · Best FSA ${P.fsa} · Rookie of the Year ${P.roy} ·
      each stat title (scoring, rebounding, assists, steals, blocks leader) ${P.stat_title}`],
    ["Winning", `Title as a key player ${P.title_key} · as a role player (played in the Finals) ${P.title_role} · Finals loss as a key player
      ${P.finals_loss_key}. A key player is the Finals MVP, a Mythical Five member, a top-${G.key_sp_rank} player in SP, or one of his
      team's top three in Finals minutes or points.`],
    ["Same season", `MVP, Finals MVP, a title as a key player and the Mythical Five in one season: two of them +${G.stack[2]},
      three +${G.stack[3]}, all four (a grand slam) +${G.stack[4]}`],
    ["Dominance", `Season rank in SP (qualified players): 1st ${P.sp_1} · 2nd–5th ${P.sp_top5} · 6th–10th ${P.sp_top10}`],
    ["Big games", `Each 30-point, 20-rebound, 10-assist, 20-20 or triple-double game ${P.big_game} (${P.big_game_playoffs} in the playoffs)`],
    ["Seasons", `${P.season} for each qualified season (the Leaders games rule)`],
  ];
  return `<div class="table-wrap table-compact"><table><thead><tr><th class="left">Part</th><th class="left">Points</th></tr></thead>
    <tbody>${rows.map(([part, text]) => `<tr><td class="left"><strong>${esc(part)}</strong></td><td class="left goat-rule">${text}</td></tr>`).join("")}</tbody></table></div>`;
}

function goatBreakdown(r) {
  const rows = r.seasons.map((s) => {
    const plus = (n) => ` <span class="muted">+${goatPoints(n)}</span>`;
    const honors = s.honors.map((h) => `${esc(h.label)}${plus(h.points)}`);
    if (s.sp_rank) honors.push(`Qualified season${plus(goatData.points.season)}`);
    const big = Object.entries(s.big_games).map(([tag, n]) => `${n > 1 ? `${n}× ` : ""}${esc(tag)}`);
    if (big.length) big[big.length - 1] += plus(s.big_points);
    return `<tr><td class="left"><a href="${href("player/" + encodeURIComponent(s.id), "season", String(s.season))}">S${s.season}</a></td>
      <td class="left">${goatTeams({ teams: [s.team], season: s.season })}</td>
      <td>${s.sp_rank ? `#${s.sp_rank}` : '<span class="muted" title="Not qualified for the leader boards">—</span>'}</td>
      <td class="left goat-rule">${honors.join(" · ") || '<span class="muted">—</span>'}${big.length ? `<div class="muted">${big.join(" · ")}</div>` : ""}</td>
      <td><strong>${goatPoints(s.points)}</strong></td></tr>`;
  }).join("");
  return `<details class="card goat-player">
    <summary><span class="goat-rank">${r.rank}</span> <strong>${esc(r.name)}</strong> <span class="muted">${esc(r.teams.join("/"))} · ${goatSpan(r)}</span>
      <span class="goat-total">${goatPoints(r.points)}</span></summary>
    <div class="table-wrap table-compact"><table><thead><tr><th class="left">Season</th><th class="left">Team</th><th title="Season rank in SP">SP</th>
      <th class="left">Points from</th><th>Pts</th></tr></thead><tbody>${rows}</tbody></table></div>
    <p class="note">${GOAT_PARTS.map(([key, label]) => `${label} ${goatPoints(r.parts[key])}`).join(" · ")}. ${goatPlayer(r, { full: true })}'s player page.</p>
  </details>`;
}

function pageGoat() {
  if (!goatData) return '<h1>GOAT ladder</h1><p class="muted">The GOAT ladder could not be loaded.</p>';
  const G = goatData;
  const players = G.players.map((r, i) => ({ ...r, rank: i + 1 }));
  const first = G.seasons[0], last = G.seasons.at(-1);
  const top = players[0], second = players[1];
  const bars = barListMarkup(players.slice(0, 10).map((r) => ({
    name: goatPlayer(r), detail: r.teams.join("/"), value: r.points, display: goatPoints(r.points),
  })), "Top ten on the GOAT ladder, by points");
  const cols = [
    { key: "rank", label: "#", sort: false, render: (r) => r.rank },
    { key: "name", label: "Player", left: true, sticky: true, sortValue: (r) => r.name,
      render: (r) => `${goatPlayer(r)}<span class="goat-honors">${esc(goatHighlights(r))}</span>` },
    { key: "points", label: "Pts", title: "GOAT points", render: (r) => `<strong>${goatPoints(r.points)}</strong>` },
    { key: "teams", label: "Team", left: true, sort: false, render: (r) => goatTeams(r) },
    { key: "span", label: "Seasons", left: true, sortValue: (r) => r.first, render: (r) => `${goatSpan(r)} <span class="muted">(${r.seasons_played})</span>` },
    ...GOAT_PARTS.map(([key, label]) => ({ key, label, value: (r) => r.parts[key], render: (r) => goatPoints(r.parts[key]) })),
  ];
  const partial = players.filter((r) => r.first === first).length;
  return `<h1>GOAT ladder</h1>
    <p class="muted">The best UAAP men's players of Seasons ${first}–${last} (2017–18 to 2026–27), ranked by points for awards, titles,
      dominant seasons, big games and seasons played. Winning the MVP, Finals MVP and title and making the Mythical Five in the same
      season counts extra.</p>
    <p class="goat-lead"><strong>${goatPlayer(top, { full: true })}</strong> leads with ${goatPoints(top.points)} points
      (${esc(goatHighlights(top))}), ahead of ${goatPlayer(second, { full: true })} with ${goatPoints(second.points)}.</p>
    ${bars}
    <h2>The ladder</h2>
    ${table("goat", cols, players, { defaultKey: "points", scrollLabel: "GOAT ladder", compact: true })}
    <h2>How the points are counted</h2>
    ${goatCriteria(G)}
    <h2>Season by season</h2>
    <p class="note">Open a player to see where each point came from.</p>
    <div class="goat-players">${players.slice(0, 25).map(goatBreakdown).join("")}</div>
    <p class="limited-note">Only Seasons ${first}–${last} count (Season 83 was not held): earlier seasons have no box scores on file, so a
      career that began before Season ${first} is counted from Season ${first} on (${partial} players on this page start in Season ${first}).
      Players are listed if they won an award, had a top-10 SP season or won a title as a key player; ${players.length} do.</p>`;
}
