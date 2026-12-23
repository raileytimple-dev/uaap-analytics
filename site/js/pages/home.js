// Home: the Ask box, plus a snapshot of the selected season (latest results, standings, leaders).

function homeCoverage() {
  if (!SEARCH) return "";
  const range = (league, division) => {
    const numbers = SEARCH.seasons.filter((s) => s.league === league && s.division === division).map((s) => s.number);
    return numbers.length ? `${Math.min(...numbers)}–${Math.max(...numbers)}` : "";
  };
  const people = SEARCH.people.length.toLocaleString("en-US");
  const games = SEARCH.games.length.toLocaleString("en-US");
  return `<ul class="coverage" aria-label="What RAInalytics covers">
      <li><strong>UAAP</strong> Seasons ${range("UAAP", "Men's")}</li>
      <li><strong>NCAA</strong> Seasons ${range("NCAA", "Men's")}</li>
      <li><strong>Juniors</strong> UAAP &amp; NCAA</li>
      <li><strong>${people}</strong> players</li>
      <li><strong>${games}</strong> games</li>
    </ul>`;
}

function homeLatestGames() {
  const games = [...DATA.games].filter((g) => g.score_a != null && g.score_b != null)
    .sort((a, b) => (Date.parse(b.date) || 0) - (Date.parse(a.date) || 0) || b.game_id - a.game_id).slice(0, 9);
  if (!games.length) return "";
  const side = (code, score, won) => `<span class="score-team${won ? " score-won" : ""}" data-team="${esc(code)}">
      ${teamLogo(code)}<span class="score-code">${esc(code)}</span><strong>${esc(score)}</strong></span>`;
  return `<section class="home-panel" aria-labelledby="home-results">
      <div class="panel-head"><h2 id="home-results">Latest results</h2><a href="${href("standings", "season")}">All results</a></div>
      <ul class="score-list">${games.map((g) => {
        const aWon = g.score_a > g.score_b;
        return `<li><a class="score-card" href="${href("game/" + encodeURIComponent(g.game_id))}" aria-label="${esc(`${g.team_a} ${g.score_a}, ${g.team_b} ${g.score_b}`)}">
          <span class="score-meta">${esc(g.date ? shortDate(g.date) : stageLabel(g.stage))}${g.stage === "playoffs" ? ` · ${esc(playoffLabel())}` : ""}</span>
          ${side(g.team_a, g.score_a, aWon)}${side(g.team_b, g.score_b, !aWon)}</a></li>`;
      }).join("")}</ul>
    </section>`;
}

function homeStandings() {
  const rows = DATA.stages.season?.standings || [];
  if (!rows.length) return "";
  return `<section class="home-panel" aria-labelledby="home-standings">
      <div class="panel-head"><h2 id="home-standings">Standings</h2><a href="${href("standings", "season")}">Full table</a></div>
      <ol class="mini-standings">${rows.map((r) => `<li data-team="${esc(r.team)}"${DATA.playoffs?.champion === r.team ? ' class="is-champion"' : ""}>
        <span class="mini-rank">${esc(r.rank ?? "")}</span>${teamLink(r.team, { full: true })}
        <span class="mini-record">${esc(r.w)}–${esc(r.l)}</span>
        ${DATA.playoffs?.champion === r.team ? `<span class="champion-tag" title="Champion">${icon("trophy")}</span>` : ""}</li>`).join("")}</ol>
    </section>`;
}

function homeLeaders() {
  const players = DATA.stages.season?.players || [];
  if (!players.length || !hasBoxScoreStats()) return "";
  const cats = [["sp", RT().label], ["pts", "Points"], ["reb", "Rebounds"], ["ast", "Assists"]];
  const leaders = (key) => players.filter((p) => playerStatsQualified(p) && p[key] != null).sort((a, b) => b[key] - a[key]).slice(0, 5);
  return `<section class="home-leaders" aria-labelledby="home-leaders-title">
      <div class="panel-head"><h2 id="home-leaders-title">Season leaders</h2><a href="${href("leaders", "season")}">All categories</a></div>
      <div class="leader-strip">${cats.map(([key, label]) => {
        const top = leaders(key);
        if (!top.length) return "";
        const [first, ...rest] = top;
        return `<article class="leader-tile" data-team="${esc(first.team)}">
          <h3>${esc(label)}</h3>
          <a class="leader-top" href="${href("player/" + encodeURIComponent(first.id), "season")}">
            ${teamLogo(first.team)}
            <span><strong>${esc(playerFullName(first))}</strong><small>${esc(teamName(first.team))}</small></span>
            <span class="leader-value">${key === "sp" ? rtNum(first[key]) : num(first[key])}</span>
          </a>
          <ol start="2">${rest.map((p) => `<li><a href="${href("player/" + encodeURIComponent(p.id), "season")}">${esc(playerLabel(p))}</a>
            <span class="muted">${esc(p.team)}</span><span class="leader-value-sm">${key === "sp" ? rtNum(p[key]) : num(p[key])}</span></li>`).join("")}</ol>
        </article>`;
      }).join("")}</div>
    </section>`;
}

function pageHome() {
  document.title = "RAInalytics · UAAP & NCAA basketball stats";
  const champion = DATA.playoffs?.champion;
  return `<section class="hero">
      <p class="hero-eyebrow">UAAP &amp; NCAA basketball, answered</p>
      <h1 class="hero-title">Ask anything about Philippine college hoops.</h1>
      ${askForm("ask-home-input", "", { large: true })}
      ${SEARCH ? suggestionChips() : ""}
      ${homeCoverage()}
    </section>
    <div class="season-banner">
      <div>
        <p class="eyebrow">${esc(isNcaa() ? `NCAA ${DATA.meta.division}` : isJuniors() ? "UAAP Juniors" : "UAAP Men's")}</p>
        <h2>${esc(seasonName())}</h2>
      </div>
      ${champion ? `<a class="season-champion" data-team="${esc(champion)}" href="${href("awards/champion", "season")}">${teamLogo(champion)}<span><small>Champion</small><strong>${esc(teamName(champion))}</strong></span></a>` : ""}
    </div>
    <div class="home-grid">
      ${homeLatestGames()}
      ${homeStandings()}
    </div>
    ${homeLeaders()}`;
}
