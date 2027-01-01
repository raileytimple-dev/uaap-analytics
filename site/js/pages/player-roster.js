// "Roster history" on the player page: the player's line on each season's published roster (number, position, height, year
// in school, school) from data/roster-history.json, plus the Season 72-76 rosters they were on before their first season with
// box scores. Source: the Pinoy Basketball Miscellany UAAP roster posts. An earlier-season line is shown only when its year in
// school adds up to the year on a later roster (scripts/build_roster_history.py marks the rest "check" and the page leaves them out).

let rosterHistoryRequest;
function loadRosterHistory() {
  rosterHistoryRequest ||= (typeof fetch === "function" ? fetch("data/roster-history.json", { cache: "no-cache" })
    .then((response) => (response.ok ? response.json() : null)).catch(() => null) : Promise.resolve(null));
  return rosterHistoryRequest;
}

function rosterYearText(yr) {
  const n = Number(/^([1-5])/.exec(yr || "")?.[1]);
  if (!n) return "—";
  const standing = ["Freshman", "Sophomore", "Junior", "Senior"][n - 1];
  return `${n}${["st", "nd", "rd", "th", "th"][n - 1]} year${standing ? ` · ${standing}` : ""}`;
}

function playerRosterEntries(rows, roster) {
  if (!roster) return [];
  const entries = [];
  const seen = new Set();
  for (const row of rows) {
    const line = roster.seasons?.[row.season]?.[row.id];
    if (!line || seen.has(row.season)) continue;
    seen.add(row.season);
    entries.push({ season: row.season, team: row.team, no: line[0], pos: line[1], ht: line[2], yr: line[3], school: line[4] });
  }
  const first = rows.filter((row) => row.id && row.competed).at(-1);
  for (const line of roster.earlier?.[`${first?.season}|${first?.id}`] || []) {
    if (line[8] !== "consistent" || seen.has(line[0])) continue;
    seen.add(line[0]);
    entries.push({ season: line[0], team: line[1], no: line[2], pos: line[3], ht: line[4], yr: line[5], school: line[6], earlier: true });
  }
  return entries.sort((a, b) => b.season - a.season);
}

function playerRosterMarkup(rows, seasons, roster) {
  const entries = playerRosterEntries(rows, roster);
  if (!entries.length || seasons[0].meta.league === "NCAA" || seasons[0].meta.division === "Juniors'") return "";
  const dash = (value) => (value && value !== "-" ? esc(value) : "—");
  const cols = [
    { key: "season", label: "Season", left: true, render: (r) => `${esc(seasonLabel(r.season, seasons[0].meta.league).replace(/ \(.*\)$/, ""))}${r.earlier ? ' <span class="muted small">before box scores</span>' : ""}` },
    { key: "team", label: "Team", left: true, render: (r) => teamLink(r.team) },
    { key: "no", label: "No.", render: (r) => dash(r.no) },
    { key: "pos", label: "Pos", render: (r) => dash(r.pos) },
    { key: "ht", label: "Height", render: (r) => dash(r.ht && r.ht.replace("-", "'")) },
    { key: "yr", label: "Year", left: true, render: (r) => esc(rosterYearText(r.yr)) },
    { key: "school", label: "School", left: true, render: (r) => dash(r.school) },
  ];
  return `<section class="player-record" aria-labelledby="player-roster-title">
      <h2 id="player-roster-title">Roster history</h2>
      <p class="muted small">The player's line on each season's published roster, including seasons before the box scores on this site begin.
        Year is the roster's year in school; earlier seasons are shown only when it adds up to a later roster.</p>
      ${table("player-roster", cols, entries, { sortable: false, scrollLabel: "Roster history" })}
    </section>`;
}
