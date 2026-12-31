// ---------- "Winning record" on the player page: the team's results in games the player appeared in ----------
// Per season: 1st round, 2nd round, regular season (both rounds), and the Final Four (the playoffs stage; seeding
// games are "Extra Games" and never count). A career row closes the table. Only games with a box score that lists the
// player count, so partial seasons (Seasons 76 and 77) say how many games they cover.

const winNew = () => [0, 0]; // [wins, losses]
const winAdd = (record, won) => { record[won ? 0 : 1]++; };
const winGames = (record) => record[0] + record[1];
const winPct = (record) => (winGames(record) ? (record[0] / winGames(record)) * 100 : null);
const winText = (record) => `${record[0]}–${record[1]}`;
const winPctText = (record) => (winGames(record) ? `${winPct(record).toFixed(1)}%` : "");

function playerRecordEntries(rows, seasons) {
  const bySeason = new Map(seasons.map((data) => [data.meta.season, data]));
  const seen = new Set();
  const entries = [];
  for (const row of rows) {
    if (!row.id) continue;
    const data = bySeason.get(row.season);
    if (!data) continue;
    const splitRounds = Boolean(data.meta.stages?.some((s) => s.id === "r2"));
    const entry = { season: row.season, key: data.meta.key, id: row.id, team: row.team, splitRounds,
      r1: winNew(), r2: winNew(), reg: winNew(), po: winNew(), playedPlayoffs: 0, teamPlayoffs: 0,
      unavailable: 0, dnp: 0 };
    entry.teamPlayoffs = data.games.filter((game) => game.stage === "playoffs"
      && (game.team_a === row.team || game.team_b === row.team)
      && Number.isFinite(game.score_a) && game.score_a !== game.score_b).length;
    const logs = playerSeasonGameLog(row, data, (stage) => ["r1", "r2", "playoffs"].includes(stage));
    for (const log of logs) {
      const mark = `${data.meta.key}/${log.game_id}/${row.id}`;
      if (seen.has(mark)) continue;
      seen.add(mark);
      if (log.status === "DNP") { entry.dnp++; continue; }
      if (log.status !== "Played") { entry.unavailable++; continue; }
      const won = log.result[0] === "W";
      if (log.stage === "playoffs") { winAdd(entry.po, won); entry.playedPlayoffs++; continue; }
      winAdd(entry.reg, won);
      if (splitRounds) winAdd(log.stage === "r2" ? entry.r2 : entry.r1, won);
    }
    if (winGames(entry.reg) + winGames(entry.po) || entry.teamPlayoffs) entries.push(entry);
  }
  return entries.sort((a, b) => a.season - b.season);
}

function playerRecordTotals(entries) {
  const total = { r1: winNew(), r2: winNew(), reg: winNew(), po: winNew(), splitSeasons: 0,
    seasons: entries.length, playoffSeasons: entries.filter((e) => e.teamPlayoffs).length };
  for (const e of entries) {
    for (const key of ["reg", "po"]) { total[key][0] += e[key][0]; total[key][1] += e[key][1]; }
    if (e.splitRounds) {
      total.splitSeasons++;
      for (const key of ["r1", "r2"]) { total[key][0] += e[key][0]; total[key][1] += e[key][1]; }
    }
  }
  return total;
}

function winCell(record, { na = "", unknown = "" } = {}) {
  if (unknown) return `<span class="muted" title="${esc(unknown)}">—</span>`;
  if (!winGames(record)) return na ? `<span class="muted" title="${esc(na)}">N/A</span>` : `<span class="muted">0–0</span>`;
  return `<strong>${winText(record)}</strong> <span class="muted small">${winPctText(record)}</span>`;
}

function playerRecordMarkup(rows, seasons) {
  const entries = playerRecordEntries(rows, seasons);
  const league = seasons[0].meta.league;
  const f4 = league === "UAAP" ? "Final Four" : "Playoffs";
  if (!entries.some((e) => winGames(e.reg))) return "";
  const total = playerRecordTotals(entries);
  const name = (season) => seasonLabel(season, league).replace(/ \(.*\)$/, "");
  const cols = [
    { key: "season", label: "Season", left: true, render: (r) => (r.career ? "<strong>Career</strong>"
      : `<a href="${href("player/" + encodeURIComponent(r.id), "season", String(r.season))}">${esc(name(r.season))}</a>`) },
    { key: "team", label: "Team", left: true, render: (r) => (r.career ? "" : teamLink(r.team)) },
    { key: "r1", label: "1st round", render: (r) => winCell(r.r1, { unknown: !r.career && !r.splitRounds ? "This season's games are not split by round" : "" }) },
    { key: "r2", label: "2nd round", render: (r) => winCell(r.r2, { unknown: !r.career && !r.splitRounds ? "This season's games are not split by round" : "" }) },
    { key: "reg", label: "Regular season", render: (r) => winCell(r.reg) },
    { key: "po", label: f4, render: (r) => (r.career
      ? winCell(r.po, { na: `N/A: the player did not make the ${f4} in their entire career` })
      : winCell(r.po, { na: r.teamPlayoffs ? "" : `${teamName(r.team)} did not make the ${f4} this season` })) },
  ];
  const shown = [...entries.map((e) => ({ ...e })), { career: true, r1: total.r1, r2: total.r2, reg: total.reg, po: total.po,
    splitRounds: total.splitSeasons > 0 }];
  const all = [total.reg[0] + total.po[0], total.reg[1] + total.po[1]];
  const neverF4 = !total.playoffSeasons;
  const partial = entries.some((e) => e.unavailable);
  const splitMissing = entries.some((e) => !e.splitRounds);
  const summary = [
    `Regular season ${winText(total.reg)} (${winPctText(total.reg)})`,
    neverF4 ? `${f4}: N/A. This player did not make the ${f4} in their entire career.`
      : winGames(total.po) ? `${f4} ${winText(total.po)} (${winPctText(total.po)})`
        : `${f4}: the team made it but this player did not play in it.`,
    winGames(total.po) ? `All games ${winText(all)} (${winPctText(all)})` : "",
  ].filter(Boolean).join(" · ");
  return `<section class="player-record" aria-labelledby="player-record-title">
      <h2 id="player-record-title">Winning record</h2>
      <p class="muted small">The team's record in the games this player appeared in, season by season, with the rounds combined into the regular season. ${esc(summary)}.</p>
      <section class="card trend-card" aria-labelledby="player-record-chart-title">
        <div class="trend-head"><h3 id="player-record-chart-title">Regular-season win % by season</h3></div>
        <div class="line-chart" data-record-chart></div>
        <p class="muted small trend-summary" data-record-summary></p>
      </section>
      ${table("player-record", cols, shown, { sortable: false, scrollLabel: "Winning record by season" })}
      ${splitMissing ? '<p class="muted small">— means that season’s games are not split into a 1st and 2nd round (Seasons 76 and 77 have no round order).</p>' : ""}
      ${partial ? '<p class="muted small">Some games have no box score, so they are not counted.</p>' : ""}
    </section>`;
}

function bindPlayerRecord(panel, rows, seasons) {
  const box = panel?.querySelector?.("[data-record-chart]");
  if (!box) return;
  const entries = playerRecordEntries(rows, seasons).filter((e) => winGames(e.reg));
  const league = seasons[0].meta.league;
  const total = playerRecordTotals(entries);
  const f4 = league === "UAAP" ? "Final Four" : "Playoffs";
  const bars = entries.map((e) => ({
    value: winPct(e.reg), label: `S${e.season}`,
    tipValue: `${winText(e.reg)} · ${winPctText(e.reg)}`,
    tipDetail: [e.splitRounds ? `1st round ${winText(e.r1)}, 2nd round ${winText(e.r2)}` : "",
      winGames(e.po) ? `${f4} ${winText(e.po)}` : e.teamPlayoffs ? `${f4}: did not play` : `${f4}: N/A`].filter(Boolean).join(" · "),
    ariaLabel: `Season ${e.season}: ${winText(e.reg)} in the regular season, ${winPctText(e.reg)}. Open the player page for that season`,
    url: href("player/" + encodeURIComponent(e.id), "season", String(e.season)),
  }));
  const summary = box.parentElement.querySelector("[data-record-summary]");
  const draw = () => {
    drawColumnChart(box, { bars, format: (v) => `${Math.round(v)}%`, labelled: bars.map((b, i) => i),
      reference: { value: winPct(total.reg), label: `Career ${winPctText(total.reg)}` } });
  };
  if (summary) summary.textContent = `Career regular season: ${winText(total.reg)} (${winPctText(total.reg)}). The dashed line is the career win %.`;
  keepChartSized(box, draw);
}

// ---------- "Points by quarter": a player's scoring average in each quarter, from the games whose box score lists it ----------
// Seasons 87-89 come from the LiveStats play-by-play, Seasons 79-81 from the official sheets' quarter
// pages. Regular season only (1st and 2nd round), the same games as the season PPG.
const QUARTER_KEYS = [0, 1, 2, 3];

function playerQuarterEntries(rows, seasons) {
  const bySeason = new Map(seasons.map((data) => [data.meta.season, data]));
  const seen = new Set();
  const entries = [];
  for (const row of rows) {
    if (!row.id) continue;
    const data = bySeason.get(row.season);
    if (!data) continue;
    const entry = { season: row.season, id: row.id, team: row.team, played: 0, gp: 0, sums: [0, 0, 0, 0, 0], pts: 0 };
    for (const log of playerSeasonGameLog(row, data, (stage) => stage === "r1" || stage === "r2")) {
      const mark = `${data.meta.key}/${log.game_id}/${row.id}`;
      if (seen.has(mark) || log.status !== "Played") continue;
      seen.add(mark);
      entry.played++;
      if (!Array.isArray(log.q)) continue;
      entry.gp++;
      log.q.forEach((value, i) => { entry.sums[i] += value; });
      entry.pts += log.q.reduce((a, b) => a + b, 0);
    }
    if (entry.gp) entries.push(entry);
  }
  return entries.sort((a, b) => a.season - b.season);
}

const quarterAvg = (sums, gp, i) => (gp ? sums[i] / gp : 0);
const quarterTotals = (entries) => entries.reduce((t, e) => ({ played: t.played + e.played, gp: t.gp + e.gp, pts: t.pts + e.pts,
  sums: t.sums.map((v, i) => v + e.sums[i]) }), { played: 0, gp: 0, pts: 0, sums: [0, 0, 0, 0, 0] });

function playerQuarterMarkup(rows, seasons) {
  const entries = playerQuarterEntries(rows, seasons);
  if (!entries.length) return "";
  const total = quarterTotals(entries);
  const avg = (s, gp, i) => quarterAvg(s, gp, i).toFixed(1);
  const hasOt = total.sums[4] > 0;
  const cols = [
    { key: "season", label: "Season", left: true, render: (r) => (r.career ? "<strong>Career</strong>"
      : `<a href="${href("player/" + encodeURIComponent(r.id), "season", String(r.season))}">${esc(seasonLabel(r.season, seasons[0].meta.league).replace(/ \(.*\)$/, ""))}</a>`) },
    { key: "team", label: "Team", left: true, render: (r) => (r.career ? "" : teamLink(r.team)) },
    { key: "gp", label: "GP", title: "Games with a points-by-quarter breakdown (of games played)",
      render: (r) => `${r.gp}${r.gp < r.played ? ` <span class="muted small">of ${r.played}</span>` : ""}` },
    { key: "ppg", label: "<strong>PPG</strong>", render: (r) => `<strong>${avg([r.pts], r.gp, 0)}</strong>` },
    ...QUARTER_KEYS.map((i) => ({ key: "q" + i, label: `Q${i + 1}`, title: `Points per game in quarter ${i + 1}`, render: (r) => avg(r.sums, r.gp, i) })),
    ...(hasOt ? [{ key: "ot", label: "OT", title: "Overtime points per game", render: (r) => avg(r.sums, r.gp, 4) }] : []),
  ];
  const shown = [...entries, { career: true, gp: total.gp, played: total.played, pts: total.pts, sums: total.sums }];
  const best = QUARTER_KEYS.reduce((a, b) => (total.sums[b] > total.sums[a] ? b : a), 0);
  const partial = total.gp < total.played;
  return `<section class="player-record" aria-labelledby="player-quarters-title">
      <h2 id="player-quarters-title">Points by quarter</h2>
      <p class="muted small">Regular-season points per game in each quarter, over the ${total.gp} game${total.gp === 1 ? "" : "s"} with a breakdown.
        Most of this player's scoring comes in the ${["1st", "2nd", "3rd", "4th"][best]} quarter (${avg(total.sums, total.gp, best)} per game).</p>
      <section class="card trend-card" aria-labelledby="player-quarters-chart-title">
        <div class="trend-head"><h3 id="player-quarters-chart-title">Career points per game, by quarter</h3></div>
        <div class="line-chart" data-quarter-chart></div>
        <p class="muted small trend-summary">${QUARTER_KEYS.map((i) => `Q${i + 1} ${avg(total.sums, total.gp, i)}`).join(" · ")}${hasOt ? ` · OT ${avg(total.sums, total.gp, 4)}` : ""}</p>
      </section>
      ${table("player-quarters", cols, shown, { sortable: false, scrollLabel: "Points by quarter" })}
      ${partial ? `<p class="muted small">PPG here covers only the games with a breakdown (${total.gp} of ${total.played} played), so it can differ from the season average.</p>` : ""}
    </section>`;
}

function bindPlayerQuarters(panel, rows, seasons) {
  const box = panel?.querySelector?.("[data-quarter-chart]");
  if (!box) return;
  const total = quarterTotals(playerQuarterEntries(rows, seasons));
  const bars = [...QUARTER_KEYS, ...(total.sums[4] > 0 ? [4] : [])].map((i) => ({
    value: quarterAvg(total.sums, total.gp, i), label: i === 4 ? "OT" : `Q${i + 1}`,
    tipValue: `${quarterAvg(total.sums, total.gp, i).toFixed(1)} per game`, tipDetail: `${total.sums[i]} points in ${total.gp} games`,
    ariaLabel: `${i === 4 ? "Overtime" : "Quarter " + (i + 1)}: ${quarterAvg(total.sums, total.gp, i).toFixed(1)} points per game`,
  }));
  keepChartSized(box, () => drawColumnChart(box, { bars, format: (v) => v.toFixed(1), labelled: bars.map((b, i) => i) }));
}
