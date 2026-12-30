// Back button, season loading, league switcher, routing and app start-up.

// ---------- router ----------

// ---------- back button ----------
// In-app trail of visited pages: one entry per path, so switching stages
// on a page doesn't make "Back" just undo the stage change.
const trail = [];

function trackTrail() {
  const path = current.parts.join("/");
  const last = trail[trail.length - 1];
  const prev = trail[trail.length - 2];
  if (last?.path === path && last.season === current.season) {
    last.stage = current.stage;
    return;
  }
  if (prev?.path === path && prev.season === current.season) { trail.pop(); return; }
  trail.push({ path, season: current.season, stage: current.stage, label: routeLabel(current.parts) });
}

function routeLabel(parts) {
  const [page, arg] = parts;
  switch (page) {
    case undefined: case "": return "Home";
    case "standings": return "Standings";
    case "ask": return "Search";
    case "head-to-head": return "Head-to-Head";
    case "extra-games": return "Extra Games";
    case "predictor": return DATA.playoffs || DATA.meta.key !== PREDICTOR_SEASON ? playoffLabel() : "Predictor";
    case "leaders": return "Leaders";
    case "rankings": return `${DATA.meta.player_cats[arg] || "Category"} ranking`;
    case "players": return "Players";
    case "career-coverage": return "Career Stats Coverage";
    case "records": return "Records";
    case "history": return "Team history";
    case "goat": return "GOAT ladder";
    case "sources": case "archive": return "Sources";
    case "awards": return arg ? AWARD_HISTORY[awardHistoryKey(arg)] || "Award history" : "Awards";
    case "mvp": return "Awards";
    case "teams": return "Teams";
    case "team": return teamName(arg);
    case "coach": return coachAssignments(arg)[0]?.stint.name || "Coach";
    case "player": {
      const id = decodeURIComponent(arg || "");
      return DATA.player_profiles?.[id]?.full_name || playerDisplayName(id, id.split("|")[1]) || "player";
    }
    case "game": {
      const g = DATA.games.find((x) => String(x.game_id) === arg);
      return g ? `${g.team_a} vs. ${g.team_b}` : "game";
    }
    default: return "previous page";
  }
}

// Detail pages get a back button; without in-app history it goes to the parent page.
const BACK_FALLBACK = { game: ["standings"], rankings: ["leaders"], player: ["players"], team: ["teams"], coach: ["teams"],
  "career-coverage": ["players"] };

function backButton(page) {
  const fallback = page === "awards" && current.parts[1] ? ["awards"] : BACK_FALLBACK[page];
  if (!fallback) return "";
  const target = trail[trail.length - 2];
  const url = target ? href(target.path, target.stage, target.season) : href(fallback.join("/"));
  return `<a class="back-btn" href="${url}">${icon("back")}<span>Back to <strong>${esc(target?.label || routeLabel(fallback))}</strong></span></a>`;
}

// ---------- seasons ----------

function loadUaapRosterReview() {
  if (!uaapRosterReviewRequest) {
    uaapRosterReviewRequest = fetch("data/uaap-reserve-review.json")
      .then((response) => response.ok ? response.json() : {})
      .catch(() => ({}));
  }
  return uaapRosterReviewRequest;
}

function loadSeason(season) {
  if (!seasonCache[season]) {
    const info = SEASONS.find((x) => x.season === season);
    seasonCache[season] = fetch(`data/${info.file}?v=${Date.now()}`, { cache: "no-store" })
      .then((r) => { if (!r.ok) throw new Error(`${info.file}: HTTP ${r.status}`); return r.json(); })
      .then(async (data) => {
        if (!data.meta.league || data.meta.league === "UAAP") {
          const review = await loadUaapRosterReview();
          data.roster_review = review[season];
        }
        return data;
      })
      .catch((error) => {
        delete seasonCache[season];
        throw error;
      });
  }
  return seasonCache[season];
}

function adjacentSeason(direction, season = current.season) {
  const selected = SEASONS.find((entry) => entry.season === season);
  if (!selected) return undefined;
  const seasons = SEASONS.filter((entry) => entry.league === selected.league && entry.division === selected.division)
    .sort((a, b) => a.number - b.number);
  return seasons[seasons.findIndex((entry) => entry.season === season) + direction];
}

function updateSeasonNavigation(season) {
  for (const [id, direction, label] of [["season-previous", -1, "Older"], ["season-next", 1, "Newer"]]) {
    const button = document.getElementById(id);
    const destination = adjacentSeason(direction, season);
    button.disabled = !destination;
    const title = destination ? `${label} season: Season ${destination.number}` : `No ${label.toLowerCase()} season available`;
    button.title = title;
    button.setAttribute("aria-label", title);
  }
}

function navigateSeason(direction) {
  const destination = adjacentSeason(direction, parseHash().season);
  if (destination) return switchSeason(destination.season);
}

function showSeason(d) {
  DATA = d;
  const m = d.meta;
  document.title = `${m.title || `UAAP Season ${m.season} Men's Basketball`} · RAInalytics`;
  document.getElementById("footer-meta").innerHTML =
    `${esc(m.title)} · ${m.games_played == null ? "Published standings" : m.games_played + " games"} · Data: ${esc(m.source)} · Updated ${esc(m.updated)}
      ${m.reference_url ? ` · <a href="${esc(m.reference_url)}" target="_blank" rel="noopener">Wikipedia season reference</a>` : ""}`;
  // the season picker lists only this league and division's seasons
  const group = LEAGUE_GROUPS.find((g) => g.items.some((x) => x.season === m.key));
  const select = document.getElementById("season-select");
  select.innerHTML = (group?.items || []).map((x) =>
    `<option value="${esc(x.season)}">Season ${esc(x.number)}${x.complete ? "" : " · live"}</option>`).join("");
  select.value = m.key;
  updateSeasonNavigation(m.key);
  const league = m.league || "UAAP";
  document.getElementById("league-label").innerHTML = `${esc(league)} <span>${m.division === "Juniors'" ? "Juniors" : "Men's"}</span>`;
  document.getElementById("league-button").setAttribute("aria-label", `${group?.name || league}: switch league`);
  renderLeagueMenu(group);
}

// ---------- league switcher (the logo): UAAP, NCAA Men's, NCAA Juniors' ----------
let LEAGUE_GROUPS = [];

function leagueGroups(list) {
  const groups = [];
  for (const x of list) {
    const league = x.league || "UAAP", division = x.division || "Men's";
    const name = `${league} ${division}`;
    let g = groups.find((y) => y.name === name);
    if (!g) groups.push(g = { name, league, division, items: [] });
    g.items.push(x);
  }
  return groups;
}

function renderLeagueMenu(active) {
  const menu = document.getElementById("league-menu");
  menu.innerHTML = LEAGUE_GROUPS.map((g) => {
    const nums = g.items.map((x) => x.number ?? Number(x.season)).filter(Number.isFinite);
    const range = nums.length ? `Seasons ${Math.min(...nums)}–${Math.max(...nums)}` : "";
    const on = g === active;
    return `<a role="menuitem" class="league-item${on ? " active" : ""}" href="#" data-league="${esc(g.name)}"${on ? ' aria-current="true"' : ""}>
      <span class="league-item-name">${esc(g.name)}</span><span class="league-item-sub">${esc(range)}</span>
      ${on ? icon("check") : ""}</a>`;
  }).join("");
  menu.querySelectorAll("[data-league]").forEach((a) => (a.onclick = (e) => {
    e.preventDefault();
    closeLeagueMenu();
    const g = LEAGUE_GROUPS.find((y) => y.name === a.dataset.league);
    if (g && g !== active) switchSeason(g.items[0].season); // newest season of that league
  }));
}

function closeLeagueMenu() {
  document.getElementById("league-menu").hidden = true;
  document.getElementById("league-button").setAttribute("aria-expanded", "false");
}

document.getElementById("league-button").addEventListener("click", () => {
  const menu = document.getElementById("league-menu");
  const open = menu.hidden;
  menu.hidden = !open;
  document.getElementById("league-button").setAttribute("aria-expanded", String(open));
  if (open) menu.querySelector(".league-item")?.focus();
});
document.addEventListener("click", (e) => { if (!e.target.closest("#league-switch")) closeLeagueMenu(); });
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !document.getElementById("league-menu").hidden) {
    closeLeagueMenu();
    document.getElementById("league-button").focus();
  }
});

// Re-render, loading another season's data first when the URL asks for one.
async function route() {
  current = parseHash();
  const requestedHash = location.hash;
  const { season, parts: [page, arg] } = current;
  const switchData = DATA?.meta.key !== season;
  if (switchData) app.innerHTML = loadingMarkup;
  try {
    const coachData = page === "coach" ? Promise.all(coachAssignments(arg)
      .map(({ season: year }) => loadSeason(year).then((data) => [year, data]))) : undefined;
    const [seasonData, coachSeasons] = await Promise.all([
      switchData ? loadSeason(season) : DATA, coachData,
    ]);
    if (page === "sources" || page === "archive") await loadSourceSheets();
    // History and GOAT have one file per league; the continuity section is optional, the rest of the page stands without it
    const league = SEASONS.find((entry) => entry.season === season);
    const history = page === "history" ? await Promise.all([loadLeagueFile("team-history", league),
      loadLeagueFile("continuity", league).catch(() => undefined)]) : undefined;
    const goat = page === "goat" ? await loadLeagueFile("goat", league) : undefined;
    if (page === "records" && recordsScope === "all") await loadGameIndex();
    if (!page) await loadSearchIndex().catch(() => null);
    if (page === "ask") await prepareAnswer(current.params.get("q")).catch(() => null);
    if (page === "players" && !arg && requestedHash === location.hash) {
      await loadPlayerYearHistory(seasonData);
    }
    const previous = ["awards", "mvp"].includes(page) && !arg && seasonData.meta.league === "NCAA"
      ? previousNcaaSeason(seasonData) : undefined;
    const baseline = previous ? await loadSeason(previous.season).catch(() => undefined) : undefined;
    const awardArchive = page === "awards" && arg ? await loadAwardHistory(seasonData) : undefined;
    if (requestedHash !== location.hash) return;
    ncaaAwardBaseline = baseline;
    if (history) [teamHistory, rosterContinuity] = history;
    if (goat) goatData = goat;
    if (awardArchive) awardHistoryArchive = awardArchive;
    if (switchData) showSeason(seasonData);
    if (coachSeasons) coachSeasonData = Object.fromEntries(coachSeasons);
    render();
  } catch (error) {
    if (requestedHash === location.hash) showLoadError(error);
  }
}

// Switching seasons keeps the page when it exists in every season.
async function switchSeason(season) {
  document.getElementById("season-select").value = season;
  updateSeasonNavigation(season);
  const [page, arg] = current.parts;
  const keep = { player: "players", game: "", predictor: "predictor" };
  let path = page in keep ? keep[page] : current.parts.join("/");
  const destination = SEASONS.find((entry) => entry.season === season);
  if (page === "player" && SEASONS.some((entry) => entry.season === season && entry.league === DATA.meta.league
    && entry.division === DATA.meta.division)) {
    const currentUrl = location.hash;
    const selected = DATA;
    const requestedId = decodeURIComponent(arg);
    const id = selected.player_aliases?.[requestedId] || requestedId;
    const { seasons } = await loadPlayerHistorySeasons(selected);
    if (location.hash !== currentUrl || document.getElementById("season-select").value !== season) return;
    const row = playerHistoryRows(id, selected.player_profiles?.[id], seasons)
      .find((row) => (row.seasonKey || String(row.season)) === season);
    if (row?.id) path = "player/" + encodeURIComponent(row.id);
  }
  const question = page === "ask" ? current.params.get("q") : null;
  location.hash = href(path, current.stage, season) + (question ? `&q=${encodeURIComponent(question)}` : "");
}

function render() {
  current = parseHash();
  trackTrail();
  const [page, arg, secondArg] = current.parts;
  const showStages = Boolean(page) && !["ask", "predictor", "game", "coach", "career-coverage", "extra-games", "sources", "archive", "awards", "mvp", "history", "goat"].includes(page) &&
    !(page === "player" && isLimited() && !DATA.meta.box_score_archive && DATA.published_roster) &&
    !(page === "players" && (arg === "roster" || arg === "birthdays"));
  document.getElementById("stage-bar").hidden = !showStages;
  if (showStages) renderStageBar();
  const back = backButton(page);
  document.getElementById("page-nav").innerHTML = back;
  document.getElementById("toolbar").classList.toggle("toolbar-empty", !showStages && !back);

  const navKey = { leaders: "leaders", rankings: "leaders", players: "players", player: "players", "career-coverage": "players",
    "extra-games": "extra-games", records: "records", history: "history", goat: "goat", sources: "sources", archive: "sources", awards: "awards", mvp: "awards", teams: "teams", team: "teams", coach: "teams", predictor: "predictor", "head-to-head": "head-to-head", standings: "standings", game: "standings" }[page] || (page ? "" : "home");
  document.querySelectorAll("[data-nav]").forEach((a) => {
    const active = a.dataset.nav === navKey;
    a.classList.toggle("active", active);
    if (active) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    const base = a.getAttribute("href").split("?")[0].replace(/^#\//, "");
    a.setAttribute("href", href(base));
  });
  const playoffNav = document.querySelector('[data-nav="predictor"] span');
  if (playoffNav) playoffNav.textContent = DATA.playoffs || DATA.meta.key !== PREDICTOR_SEASON ? playoffLabel() : "Predictor";

  let html;
  const requestedPlayer = page === "player" ? decodeURIComponent(arg || "") : "";
  const playerId = DATA.player_aliases?.[requestedPlayer] || requestedPlayer;
  switch (page) {
    case "leaders": html = pageLeaders(); break;
    case "rankings": html = pageRanking(arg); break;
    case "records": html = pageRecords(); break;
    case "history": html = pageHistory(); break;
    case "goat": html = pageGoat(); break;
    case "sources": case "archive": html = pageSources(); break;  // "archive" was the old name
    case "awards": html = arg ? pageAwardHistory(arg) : pageAwards(); break;
    case "mvp": html = pageAwards(); break;
    case "players": html = arg === "birthdays" && !isNcaa() ? pageMissingBirthdays()
      : arg === "roster" && DATA.published_roster ? pagePlayersLimited() : pagePlayers(); break;
    case "career-coverage": html = isNcaa() ? pagePlayers() : pageCareerCoverage(); break;
    case "player": html = pagePlayer(playerId); break;
    case "teams": html = pageTeams(); break;
    case "team": html = pageTeam(arg); break;
    case "coach": html = pageCoach(arg); break;
    case "game": html = pageGame(arg); break;
    case "extra-games": html = pageExtraGames(); break;
    case "head-to-head": html = pageHeadToHead(); break;
    case "predictor": html = DATA.playoffs?.format === "rounds" ? pagePlayoffRounds()
      : DATA.playoffs ? pagePlayoffs()
      : DATA.meta.key === PREDICTOR_SEASON ? pagePredictor(arg, secondArg)
       : pagePostseasonSummary(); break;
    case "standings": html = pageStandings(); break;
    case "ask": html = pageAsk(); break;
    default: html = pageHome();
  }
  const missingPlayoffs = DATA.games.filter((game) => game.stage === "playoffs"
    && DATA.meta.missing_box_scores?.includes(game.game_id)).length;
  const playoffCoverage = current.stage === "playoffs" && !["game", "coach", "sources", "archive"].includes(page) && missingPlayoffs
    ? `<p class="card limited-note" role="note">Player stats exclude ${missingPlayoffs} playoff games without a complete box score. The bracket and game results cover every game.</p>` : "";
  app.innerHTML = playoffCoverage + html;
  movePageNotes(app);
  drawPageCharts(app);
  bindAskForms(app);
  if (page === "player") bindPlayerHistory(playerId);
  if (page === "awards" && arg) bindAwardHistoryFilter();
  if (page === "career-coverage" && !isNcaa()) bindCareerCoverage();
  if (page === "players" && arg === "birthdays" && !isNcaa()) bindMissingBirthdays();
  bindOriginToggle();
  bindAwardToggle();
  bindPlayerFilters();
  centerActiveNav();
  if (pendingPickFocus) {
    const target = app.querySelector(`[data-pick="${pendingPickFocus}"]`);
    if (target) target.focus({ preventScroll: true });
    pendingPickFocus = null;
  }
}

// Data-coverage notices read as small footnotes at the end of the page instead of boxes at the top.
function movePageNotes(root) {
  const notes = [...root.querySelectorAll(".limited-note")];
  if (!notes.length) return;
  const aside = document.createElement("aside");
  aside.className = "page-notes";
  aside.setAttribute("aria-label", "Notes about this page's data");
  aside.innerHTML = "<h2>Notes</h2>";
  for (const note of notes) {
    note.classList.remove("card", "limited-note");
    note.classList.add("page-note");
    note.querySelector(":scope > .icon")?.remove();
    aside.append(note);
  }
  root.append(aside);
}

// keep the active tab visible when the nav scrolls sideways on phones
function centerActiveNav() {
  const nav = document.querySelector(".main-nav");
  const active = nav.querySelector(".active");
  if (active && nav.scrollWidth > nav.clientWidth) {
    nav.scrollLeft = active.offsetLeft - (nav.clientWidth - active.offsetWidth) / 2;
  }
}

window.addEventListener("hashchange", () => {
  const before = current.parts[0], beforeSeason = current.season;
  route().then(() => {
    // bracket picks stay in place; every other navigation starts at the top
    if (before === "predictor" && current.parts[0] === "predictor" && beforeSeason === current.season) return;
    window.scrollTo(0, 0);
  });
});

const toTop = document.getElementById("to-top");
window.addEventListener("scroll", () => { toTop.hidden = window.scrollY < 600; }, { passive: true });
toTop.addEventListener("click", () => {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
  document.getElementById("league-button").focus({ preventScroll: true });
});

function showLoadError(err) {
  app.innerHTML = `<p class="card error">Couldn't load the stats. Run <code>python scripts/build_site_data.py</code>, and open the site
    through a local server (VS Code Live Server, or <code>python -m http.server</code> in the site folder), not by double-clicking index.html.</p>
    <pre class="muted small">${esc(err)}</pre>`;
}

fetch(`data/seasons.json?v=${Date.now()}`, { cache: "no-store" })
  .then((r) => { if (!r.ok) throw new Error(`seasons.json: HTTP ${r.status}`); return r.json(); })
  .then((list) => {
    SEASONS = list;
    LEAGUE_GROUPS = leagueGroups(list);
    const select = document.getElementById("season-select");
    select.onchange = () => switchSeason(select.value);
    document.getElementById("season-previous").onclick = () => navigateSeason(-1);
    document.getElementById("season-next").onclick = () => navigateSeason(1);
    return route();
  })
  .catch(showLoadError);

// ---------- header search and theme ----------

bindAskForms(document.querySelector(".site-header"));

const themeToggle = document.getElementById("theme-toggle");
function currentTheme() {
  return document.documentElement.dataset.theme
    || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
}
function syncThemeToggle() {
  const next = currentTheme() === "dark" ? "light" : "dark";
  themeToggle.setAttribute("aria-label", `Switch to ${next} theme`);
  themeToggle.title = `Switch to ${next} theme`;
}
themeToggle.addEventListener("click", () => {
  const theme = currentTheme() === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = theme;
  try { localStorage.setItem("rainalytics-theme", theme); } catch { /* private mode: the choice lasts for this visit */ }
  syncThemeToggle();
  window.dispatchEvent(new Event("resize")); // canvas charts redraw with the new colors
});
syncThemeToggle();
