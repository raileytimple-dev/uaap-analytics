// Interactive Final Four bracket predictor for the live season.

// ---------- playoff bracket ----------
// Picks after Saturday live in the query string so a bracket can be shared:
//   #/predictor/<NU|UP winner>/<DLSU|FEU winner>?p2=..&p4=..&s1=..&s2=..&f=..
const BRACKET_KEYS = ["p2", "p4", "s1", "s2", "f"];

function bracketState(active, params) {
  const pick = (key, teams) => (teams.every(Boolean) && teams.includes(params.get(key)) ? params.get(key) : null);
  const other = (teams, team) => (team ? teams.find((t) => t !== team) : null);
  const g1 = ["NU", "UP"], g2 = ["FEU", "DLSU"];
  const a = [active.secondSeedOpponent, active.qualified]; // playoff for No. 2
  const b = [active.fourthSeedOpponent, "UST"];            // playoff for No. 4
  const p2 = pick("p2", a), p4 = pick("p4", b);
  const seeds = { 1: active.top, 2: p2, 3: other(a, p2), 4: p4 };
  const sf1 = [seeds[1], seeds[4]], sf2 = [seeds[2], seeds[3]];
  const s1 = pick("s1", sf1), s2 = pick("s2", sf2);
  const fin = [s1, s2];
  const f = pick("f", fin);
  return { g1, g2, a, b, p2, p4, seeds, sf1, sf2, s1, s2, fin, f, out: other(b, p4) };
}

function bracketHref(active, st, change = {}) {
  const top = change.top || active.top, qualified = change.qualified || active.qualified;
  const picks = { p2: st.p2, p4: st.p4, s1: st.s1, s2: st.s2, f: st.f, ...change };
  const qs = BRACKET_KEYS.filter((k) => picks[k]).map((k) => `${k}=${picks[k]}`).join("&");
  return `#/predictor/${top}/${qualified}?season=${current.season}${qs ? "&" + qs : ""}`;
}

let pendingPickFocus = null; // keep keyboard focus on the bracket after a pick re-renders the page

function bracketMatch({ title, note, slots, winner, pickFor, id, finalGame }) {
  const decided = Boolean(winner);
  const rows = slots.map(({ team, seed, ttb, from }) => {
    if (!team) {
      return `<div class="bk-team bk-tbd">${seed ? `<span class="bk-seed">${seed}</span>` : ""}
        <span class="bk-tbd-label">${esc(from)}</span></div>`;
    }
    const state = !decided ? "" : team === winner ? " bk-won" : " bk-lost";
    if (finalGame) {
      const score = team === finalGame.team_a ? finalGame.score_a : finalGame.score_b;
      return `<div class="bk-team${state}" data-team="${esc(team)}">
        ${teamLogo(team)}<span class="bk-name">${esc(teamName(team))}</span>
        <a href="${href("game/" + finalGame.game_id)}" aria-label="${esc(teamName(team))} ${score}, view box score">${score}</a>
      </div>`;
    }
    const pickId = `${id}:${team}`;
    const status = !decided ? "" : team === winner ? '<span class="sr-only">(picked to win)</span>' : "";
    return `<a class="bk-team${state}" data-team="${esc(team)}" data-pick="${pickId}" href="${pickFor(team)}"
        aria-label="Pick ${esc(teamName(team))} to win ${esc(title)}"${team === winner ? ' aria-current="true"' : ""}>
      ${seed ? `<span class="bk-seed" title="Seed">${seed}</span>` : ""}
      ${teamLogo(team)}<span class="bk-name">${esc(teamName(team))}</span>
      ${ttb ? '<span class="bk-ttb" title="Twice-to-beat advantage">2×</span>' : ""}
      <span class="bk-check">${icon("check")}</span>${status}
    </a>`;
  }).join("");
  return `<div class="bk-match${decided ? " bk-decided" : ""}">
    <div class="bk-head"><strong>${esc(title)}</strong>${note ? `<span>${esc(note)}</span>` : ""}</div>
    ${rows}
  </div>`;
}

function playoffBracket(active, st, topResult, berthResult) {
  const hrefFor = (key) => (team) => bracketHref(active, st, { [key]: team });
  const col = (title, sub, body, cls = "") =>
    `<section class="bk-col${cls}"><header class="bk-col-head"><h3>${title}</h3><p>${sub}</p></header><div class="bk-col-body">${body}</div></section>`;
  const loserLabel = (game) => `Loser · ${game.join(" vs. ")}`;
  const winnerLabel = (game) => `Winner · ${game.join(" vs. ")}`;

  const saturday =
    bracketMatch({ id: "g1", title: "NU vs. UP", note: topResult ? `Final · ${active.top} clinches No. 1` : "Winner clinches No. 1 + twice-to-beat",
      winner: active.top, pickFor: (t) => bracketHref(active, st, { top: t }),
      slots: st.g1.map((team) => ({ team })), finalGame: topResult }) +
    bracketMatch({ id: "g2", title: "FEU vs. DLSU", note: berthResult ? `Final · ${active.qualified} clinches a berth` : "Winner goes to the No. 2 playoff",
      winner: active.qualified, pickFor: (t) => bracketHref(active, st, { qualified: t }),
      slots: st.g2.map((team) => ({ team })), finalGame: berthResult });

  const seeding =
    bracketMatch({ id: "p2", title: "Playoff for No. 2", note: "Winner gets twice-to-beat · loser is No. 3",
      winner: st.p2, pickFor: hrefFor("p2"),
      slots: [{ team: st.a[0], from: loserLabel(st.g1) }, { team: st.a[1], from: winnerLabel(st.g2) }] }) +
    bracketMatch({ id: "p4", title: "Playoff for No. 4", note: "Winner takes the last berth · loser is out",
      winner: st.p4, pickFor: hrefFor("p4"),
      slots: [{ team: st.b[0], from: loserLabel(st.g2) }, { team: "UST" }] });

  const semis =
    bracketMatch({ id: "s1", title: "Semifinal · 1 vs. 4", note: "No. 1 needs one win, No. 4 needs two",
      winner: st.s1, pickFor: hrefFor("s1"),
      slots: [{ team: st.seeds[1], seed: 1, ttb: true }, { team: st.seeds[4], seed: 4, from: "Winner · No. 4 playoff" }] }) +
    bracketMatch({ id: "s2", title: "Semifinal · 2 vs. 3", note: "No. 2 needs one win, No. 3 needs two",
      winner: st.s2, pickFor: hrefFor("s2"),
      slots: [{ team: st.seeds[2], seed: 2, ttb: true, from: "Winner · No. 2 playoff" },
        { team: st.seeds[3], seed: 3, from: "Loser · No. 2 playoff" }] });

  const finals = bracketMatch({ id: "f", title: "Finals", note: "Best-of-three",
    winner: st.f, pickFor: hrefFor("f"),
    slots: [{ team: st.s1, from: "Winner · 1 vs. 4" }, { team: st.s2, from: "Winner · 2 vs. 3" }] });

  const champ = st.f
    ? `<div class="bk-champion" data-team="${esc(st.f)}">${icon("trophy")}${teamLogo(st.f)}
        <div><span>${seasonLabel(89, "UAAP")} champion</span><strong>${esc(teamName(st.f))}</strong></div></div>`
    : `<div class="bk-champion bk-champion-tbd">${icon("trophy")}<div><span>${seasonLabel(89, "UAAP")} champion</span><strong>Pick the Finals winner</strong></div></div>`;

  return `<div class="bracket" role="region" aria-label="Playoff bracket" tabindex="0">
    ${col("Nov 28", "Last elimination games", saturday)}
    ${col("Seeding playoffs", "One game each", seeding)}
    ${col("Final Four", "Top two seeds are twice-to-beat", semis)}
    ${col("Finals", "Winner takes the title", finals + champ, " bk-col-final")}
  </div>`;
}

function projectedRows(active, st) {
  const rows = active.rows.map((r) => {
    if (st.p2 && st.a.includes(r.team)) {
      return r.team === st.p2
        ? { ...r, place: "2", status: "Final Four · No. 2, twice-to-beat" }
        : { ...r, place: "3", status: "Final Four · No. 3" };
    }
    if (st.p4 && st.b.includes(r.team)) {
      return r.team === st.p4
        ? { ...r, place: "4", status: "Final Four · No. 4" }
        : { ...r, place: "5", status: "Eliminated" };
    }
    return r;
  });
  return rows.sort((x, y) => parseInt(x.place.replace("T-", "")) - parseInt(y.place.replace("T-", "")));
}

function pagePredictor(top, qualified) {
  const topResult = gameById(57), berthResult = gameById(56);
  const winner = (game) => game && (game.score_a > game.score_b ? game.team_a : game.team_b);
  const topWinner = winner(topResult), berthWinner = winner(berthResult);
  const resultsFinal = Boolean(topWinner && berthWinner);
  const scenarios = FINAL_FOUR_PICKS.filter(([a, b]) => (!topWinner || a === topWinner) && (!berthWinner || b === berthWinner))
    .map(([a, b]) => finalFourScenario(a, b));
  const active = scenarios.find((s) => s.top === top && s.qualified === qualified) || scenarios[0];
  const st = bracketState(active, current.params);
  const hasPicks = BRACKET_KEYS.some((k) => st[k]);
  const summary = scenarios.map((s) => {
    const selected = s === active;
    return `<tr${selected ? ' class="scenario-selected"' : ""}>
      <th scope="row" class="left"><a href="${bracketHref(active, st, { top: s.top, qualified: s.qualified })}"${selected ? ' aria-current="true"' : ""}>${s.top} and ${s.qualified}</a></th>
      <td class="left">${s.top}</td>
      <td class="left">${s.secondSeedOpponent} vs. ${s.qualified}</td>
      <td class="left">UST vs. ${s.fourthSeedOpponent}</td>
    </tr>`;
  }).join("");
  const cols = [
    { key: "place", label: "Place" },
    { key: "team", label: "Team", left: true, render: (r) => teamLink(r.team, { full: true }) },
    { key: "record", label: "W–L", render: (r) => `${r.w}–${r.l}` },
    { key: "status", label: "Final Four outcome", left: true, render: (r) => r.status === "Eliminated"
      ? `<span class="status-tag status-out">${icon("x")}Eliminated</span>` : esc(r.status) },
  ];
  return `
    <h1>Final Four Predictor</h1>
    <p class="muted">November 28, 2026 · NU vs. UP and FEU vs. DLSU</p>
    <p>${resultsFinal
      ? `${active.top} clinched No. 1 and twice-to-beat. ${active.secondSeedOpponent} plays ${active.qualified} for No. 2 and the other twice-to-beat advantage. ${active.fourthSeedOpponent} plays UST for the last Final Four berth.`
      : "The NU–UP winner takes No. 1 and twice-to-beat. The loser plays the FEU–DLSU winner for No. 2. The FEU–DLSU loser plays UST for the last Final Four berth."}</p>
    <div class="bracket-bar">
      <h2>Playoff bracket</h2>
      <p class="muted small">Click a team to advance it.${hasPicks ? ` <a class="icon-link" href="${bracketHref(active, {})}">Reset playoff picks</a>` : ""}</p>
    </div>
    ${playoffBracket(active, st, topResult, berthResult)}
    <p class="small muted bk-legend"><span class="bk-ttb">2×</span> Twice-to-beat: the higher seed advances with one win; the lower seed must win twice.</p>
    <h2>${resultsFinal ? (st.p2 || st.p4 ? "Elimination records and projected seeds" : "Final elimination standings") : `Projected standings if ${active.top} and ${active.qualified} win`}</h2>
    ${table("predictor", cols, projectedRows(active, st), { sortable: false, scrollLabel: "Elimination standings and playoff seeding",
      rowClass: (r) => (r.status === "Eliminated" ? "row-eliminated" : "") })}
    <p class="small muted">T-2 and T-4 mark ties before the one-game playoffs. Pick the playoff winners in the bracket to settle the final places. Playoff games don’t change the W–L records.</p>
    ${resultsFinal ? "" : `<h2>Saturday scenarios</h2>
    <div class="table-wrap" tabindex="0" role="region" aria-label="Saturday scenarios"><table>
      <thead><tr><th scope="col" class="left">Saturday winners</th><th scope="col" class="left">No. 1 · twice-to-beat</th>
      <th scope="col" class="left">No. 2 playoff</th><th scope="col" class="left">No. 4 playoff</th></tr></thead>
      <tbody>${summary}</tbody></table></div>`}
    <p class="small"><a class="icon-link" href="https://www.philstar.com/sports/2026/11/25/2572610/tigers-survive-claw-falcons-stay-hunt-uaap-semis-berth" target="_blank" rel="noopener">UST result and playoff scenarios${icon("external")}</a></p>`;
}
