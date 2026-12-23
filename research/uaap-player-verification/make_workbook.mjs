import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { Workbook, SpreadsheetFile } from "@oai/artifact-tool";

const here = dirname(fileURLToPath(import.meta.url));
const out = resolve(here, "../../reports/uaap-player-verification");
const { rows, fields, openings, historical, review, reserve_review: reserveReview = [], status_order: statuses } =
  JSON.parse(await readFile(resolve(here, process.env.UAAP_AUDIT_INPUT || "audit.json"), "utf8"));
const workbook = Workbook.create();
const font = "Helvetica Neue";
const colors = {
  navy: "#13273D", teal: "#106E70", white: "#FFFFFF", paper: "#F2F6FB",
  ink: "#1E3141", muted: "#4B6175", blue: "#194A83", amber: "#A4530B",
  green: "#166447", red: "#A12835", lightRed: "#FBE6E8", lightGreen: "#E2F3EA",
  lightAmber: "#FFF0D5",
};
const sourceMap = new Map();
const sources = [];
const publishers = new Map([
  ["pinoybasketballmiscellany.blogspot.com", "Pinoy Basketball Miscellany"],
  ["ligangpinoy.blogspot.com", "Ligang Pinoy"],
  ["philsports.ph", "PhilSports"],
  ["uaap.livestats.ph", "UAAP LiveStats"],
  ["uaap.org", "UAAP"],
  ["www.ue.edu.ph", "University of the East"],
  ["www.ust.edu.ph", "University of Santo Tomas"],
  ["tiebreakertimes.com.ph", "Tiebreaker Times"],
  ["varsitarian.net", "The Varsitarian"],
  ["www.sportsmetric.ph", "Sportsmetric"],
  ["en.wikipedia.org", "Wikipedia"],
  ["www.fiba.basketball", "FIBA"],
  ["basketball.realgm.com", "RealGM"],
  ["www.youtube.com", "One Sports / YouTube"],
  ["www.philstar.com", "The Philippine Star"],
  ["sports.inquirer.net", "Inquirer"],
  ["www.abs-cbn.com", "ABS-CBN"],
  ["mb.com.ph", "Manila Bulletin"],
]);

function register(address) {
  if (!address) return "";
  if (sourceMap.has(address)) return sourceMap.get(address);
  const isWeb = address.startsWith("http");
  const host = isWeb ? new URL(address).hostname : "";
  const id = "S" + String(sources.length + 1).padStart(3, "0");
  sourceMap.set(address, id);
  sources.push([id, publishers.get(host) ?? (host || "UAAP project"), isWeb ? "Public source" : "Workspace data", address]);
  return id;
}

function refs(addresses) {
  return [...new Set(addresses)].map(register).filter(Boolean).join(", ");
}

function serial(day) {
  return day ? Math.round((Date.parse(day + "T00:00:00Z") - Date.UTC(1899, 11, 30)) / 86400000) : "";
}

function ordinal(value) {
  return value === "" || value == null ? "" : value;
}

function columnName(col) {
  let name = "";
  let n = col + 1;
  while (n > 0) {
    n--;
    name = String.fromCharCode(65 + n % 26) + name;
    n = Math.floor(n / 26);
  }
  return name;
}

function setup(name, title, caption, widths) {
  const sheet = workbook.worksheets.add(name);
  sheet.showGridLines = false;
  const stripe = sheet.getRange("A1:F1");
  stripe.merge();
  sheet.getRange("A1").values = [[title]];
  stripe.format.fill = colors.navy;
  stripe.format.font.color = colors.white;
  stripe.format.font.name = font;
  stripe.format.font.bold = true;
  stripe.format.font.size = 17;
  stripe.format.rowHeight = 32;
  const description = sheet.getRange("A2:F2");
  description.merge();
  sheet.getRange("A2").values = [[caption]];
  description.format.fill = colors.paper;
  description.format.font.color = colors.muted;
  description.format.font.name = font;
  description.format.font.size = 10;
  description.format.wrapText = true;
  description.format.rowHeight = 32;
  for (const [index, width] of widths.entries()) {
    const col = columnName(index);
    sheet.getRange(`${col}:${col}`).format.columnWidth = width;
  }
  return sheet;
}

function table(sheet, name, headers, body, row = 3) {
  const matrix = [headers, ...body];
  for (let i = 0; i < matrix.length; i += 1000) {
    const batch = matrix.slice(i, i + 1000);
    sheet.getRangeByIndexes(row + i, 0, batch.length, headers.length).values = batch;
  }
  const range = sheet.getRangeByIndexes(row, 0, matrix.length, headers.length);
  const t = sheet.tables.add(range.address.split("!").at(-1), true, name);
  t.style = "TableStyleMedium2";
  t.showFilterButton = true;
  range.format.font.name = font;
  const head = sheet.getRangeByIndexes(row, 0, 1, headers.length);
  head.format.fill = colors.teal;
  head.format.font.color = colors.white;
  head.format.font.bold = true;
  head.format.rowHeight = 30;
  head.format.wrapText = true;
  return t;
}

function section(sheet, row, title, items) {
  const heading = sheet.getRange(`A${row}:F${row}`);
  heading.merge();
  sheet.getRange(`A${row}`).values = [[title]];
  heading.format.fill = colors.teal;
  heading.format.font.color = colors.white;
  heading.format.font.name = font;
  heading.format.font.bold = true;
  heading.format.rowHeight = 23;
  let next = row + 1;
  for (const [label, content, height = 28] of items) {
    sheet.getRange(`A${next}`).values = [[label]];
    sheet.getRange(`A${next}`).format.font.bold = true;
    const notes = sheet.getRange(`B${next}:F${next}`);
    notes.merge();
    sheet.getRange(`B${next}`).values = [[content]];
    const full = sheet.getRange(`A${next}:F${next}`);
    full.format.fill = next % 2 ? colors.white : colors.paper;
    full.format.font.color = colors.ink;
    full.format.font.name = font;
    full.format.wrapText = true;
    full.format.rowHeight = height;
    next++;
  }
}

const guide = setup("Read Me", "UAAP player verification", "Men’s basketball · Seasons 84–89 · Research cutoff 4 December 2026 (Manila)", [24, 21, 21, 21, 21, 27]);
const playerSheet = setup("Player Seasons", "Player-season records",
  "Filter by season, school or player. Field Evidence gives each value’s confidence and source IDs.", [20, 33, 11, 14, 33, 12, 14, 18, 15, 13, 16, 23, 24, 21, 22, 16, 15, 18, 36, 44, 26, 48, 18, 22, 15, 39, 13, 16, 16, 39, 45, 70, 32]);
const reserveSheet = reserveReview.length ? setup("Reserve Review", "Reserve and lineup review",
  "Filter by season, school, or finding. Reference IDs point to original evidence and the Wikipedia roster page checked.",
  [11, 14, 36, 21, 32, 18, 26, 16, 72]) : null;
const fieldSheet = setup("Field Evidence", "Verification by field",
  "Filter by player ID and field. A source may be listed to explain an unresolved gap or a conflicting observation.", [20, 31, 11, 13, 32, 57, 17, 43, 82]);
const coverage = setup("Coverage", "Verification coverage",
  "Counts reflect the workbook’s source thresholds. Values with one secondary source can still appear as Unverified.", [33, 16, 16, 16, 16, 19, 17, 16, 32]);
const history = setup("Pre-84 Evidence", "Pre-Season 84 records",
  "Historical men’s roster hits for players in the workbook. Use Field Evidence for any separately documented debut or game appearance.", [20, 33, 13, 13, 32, 13, 17, 14, 69]);
const identity = setup("Identity Review", "Identity review",
  "These source observations could not be matched with enough confidence for an automatic merge.", [12, 12, 36, 25, 16, 52, 48]);
const sourceSheet = setup("Sources", "Source directory",
  "S-numbers link the tables to these public URLs or to project data paths.", [14, 34, 20, 100, 19, 15]);

const statusSummary = item => {
  const points = Object.values(item.fields);
  if (points.some(x => x.status === "Conflicting")) return "Conflicting";
  if (points.some(x => x.status === "Unverified")) return "Unverified";
  if (points.some(x => x.status === "Inferred")) return "Inferred";
  return points.some(x => x.status === "Corroborated") ? "Corroborated" : "Confirmed";
};

const players = rows.map(r => {
  const f = r.fields;
  const get = k => ordinal(f[k].value);
  return [
    r.id, get("name"), r.season, r.team, r.team_name, get("number"), get("position"),
    get("height"), ["Confirmed", "Corroborated"].includes(f.dob.status) ? serial(get("dob")) : "",
    "", serial(r.opening), get("academic"), get("listed_year"), get("timeline"),
    get("experience"), get("debut"), r.first_observed, r.first_historical,
    get("previous"), get("transfer"), get("played"), get("missed"), get("remaining"),
    get("pathway"), get("type"), r.presence, r.games, r.regular_games, statusSummary(r),
    r.historical_name || r.matched_names.slice(0, 3).join(" / "), refs(r.sources), r.remarks,
    ...(reserveSheet ? [get("roster_review")] : []),
  ];
});
table(playerSheet, "PlayerSeasonRecords", [
  "Player ID", "Player name", "Season", "Team", "University", "Jersey no.", "Position",
  "Listed height", "Verified birth date", "Opening age", "Opening date", "Academic standing",
  "Published roster year", "Enrollment timeline", "College playing season", "UAAP men’s debut",
  "First game in data", "Earliest pre-84 roster", "Previous college", "Transfer history",
  "Seasons played", "Seasons missed", "Eligibility left after season", "Eligibility pathway",
  "Player type", "Participation", "Games on file", "Regular games on file", "Row status",
  "Season name or published variants", "Source IDs", "Remarks",
  ...(reserveSheet ? ["Reserve or lineup finding"] : []),
], players);
const finalRow = players.length + 4;
playerSheet.getRange(`I5:I${finalRow}`).setNumberFormat("yyyy-mm-dd");
playerSheet.getRange(`K5:K${finalRow}`).setNumberFormat("yyyy-mm-dd");
rows.forEach((r, i) => {
  if (r.fields.age.value === "") return;
  const n = i + 5;
  playerSheet.getRange(`J${n}`).formulas = [[
    `=YEAR(K${n})-YEAR(I${n})-IF(OR(MONTH(K${n})<MONTH(I${n}),AND(MONTH(K${n})=MONTH(I${n}),DAY(K${n})<DAY(I${n}))),1,0)`,
  ]];
});
playerSheet.freezePanes.freezeRows(4);
playerSheet.freezePanes.freezeColumns(2);
for (const [i, shade] of [[0, colors.navy], [5, colors.blue], [11, colors.teal], [15, colors.blue], [22, colors.teal]]) {
  playerSheet.getRangeByIndexes(3, i, 1, 1).format.fill = shade;
}

const fieldRows = rows.flatMap(r => Object.entries(fields).map(([field, title]) => {
  const f = r.fields[field];
  return [r.id, r.fields.name.value, r.season, r.team, title, ordinal(f.value), f.status,
    refs(f.sources), f.note];
}));
table(fieldSheet, "EvidenceChecks", [
  "Player ID", "Player name", "Season", "Team", "Field", "Value or published candidates", "Status",
  "Source IDs", "Verification notes",
], fieldRows);
fieldSheet.freezePanes.freezeRows(4);
fieldSheet.freezePanes.freezeColumns(2);
const statusFills = {
  Confirmed: [colors.lightGreen, colors.green],
  Conflicting: [colors.lightRed, colors.red],
  Unverified: [colors.lightAmber, colors.amber],
};
for (const [status, [fill, color]] of Object.entries(statusFills)) {
  for (const [sheet, col, count] of [
    [playerSheet, "AC", finalRow], [fieldSheet, "G", fieldRows.length + 4],
  ]) {
    sheet.getRange(`${col}5:${col}${count}`).conditionalFormats.addCustom(
      `=${col}5="${status}"`, { fill, font: { color } },
    );
  }
}

const totals = Object.entries(fields).map(([key, title]) => {
  const applicable = rows.map(r => r.fields[key]);
  return [title, ...statuses.map(status => applicable.filter(f => f.status === status).length),
    applicable.filter(f => f.value !== "").length, applicable.filter(f => f.value === "").length, rows.length];
});
table(coverage, "CoverageByField", [
  "Field", ...statuses, "With value", "Blank", "Player-seasons",
], totals);
const calendar = Object.entries(openings).map(([season, [date, source]]) => {
  const group = rows.filter(r => r.season === Number(season));
  return [Number(season), serial(date), group.length,
    group.filter(r => r.games > 0).length,
    group.filter(r => r.presence.startsWith("Documented")).length,
    group.filter(r => r.presence.startsWith("Roster")).length,
    group.filter(r => r.fields.age.value !== "").length, refs([source])];
});
if (reserveSheet) {
  const reserveValues = reserveReview.map(([season, team, name, id, label, status, sources, wiki, note]) =>
    [season, team, name, id, label, status, refs(sources), register(wiki), note]);
  table(reserveSheet, "ReserveVerification", [
    "Season", "Team", "Name reviewed", "Player ID", "Finding", "Confidence",
    "Evidence IDs", "Wikipedia ID", "Basis",
  ], reserveValues);
  reserveSheet.freezePanes.freezeRows(4);
  const reserveLast = reserveValues.length + 4;
  reserveSheet.getRange(`I5:I${reserveLast}`).format.wrapText = true;
  for (const [i, row] of reserveValues.entries()) {
    reserveSheet.getRange(`I${i + 5}`).format.rowHeight = row[8].length > 132 ? 42 : 30;
  }
  for (const [status, [fill, color]] of Object.entries(statusFills)) {
    reserveSheet.getRange(`F5:F${reserveLast}`).conditionalFormats.addCustom(
      `=F5="${status}"`, { fill, font: { color } },
    );
  }
}
table(coverage, "CoverageBySeason", [
  "Season", "Opening date", "Player-seasons", "Game appearance", "Inactive / residency",
  "Roster or pool only", "Age verified", "Opening source",
], calendar, 26);
coverage.getRange("B28:B33").setNumberFormat("yyyy-mm-dd");
coverage.freezePanes.freezeRows(4);

table(history, "HistoricalRosterEvidence", [
  "Player ID", "Player name", "Season", "Team", "Published name", "Jersey", "Roster YR",
  "Source ID", "Notes",
], historical.map(h => [...h.slice(0, 7), register(h[7]), h[8]]));
history.freezePanes.freezeRows(4);
table(identity, "UnresolvedIdentity", [
  "Season", "Team", "Published name", "Publisher", "Source ID", "Review reason", "Possible project IDs",
], review.map(e => [...e.slice(0, 4), register(e[4]), ...e.slice(5)]));
identity.freezePanes.freezeRows(4);

const rules = {
  "Season 84 pandemic adjustment": "https://www.philstar.com/sports/2022/02/25/2163332/uaap-season-84-what-we-know-so-far",
  "Season 84 COVID replacements": "https://tiebreakertimes.com.ph/tbt/la-salle-to-have-cortez-estacio-as-reserves/234906",
  "Season 87 transfer policy": "https://www.abs-cbn.com/sports/2024/9/4/uaap-to-implement-stricter-rules-on-player-transfers-starting-season-87-1242",
  "Season 89 FSA policy": "https://mb.com.ph/2025/09/16/uaap-to-allow-2-fsas-per-team-starting-season-89",
  "Season 90 one-and-done residency": "https://varsitarian.net/sports/sports/20260912/one-and-done-players-face-1-year-residency-requirement-starting-uaap-season-90",
};
const ruleRefs = Object.fromEntries(Object.entries(rules).map(([label, url]) => [label, register(url)]));
const active = rows.filter(r => r.games > 0).length;
const identities = new Set(rows.map(r => r.id)).size;
const verifiedAges = rows.filter(r => r.fields.age.value !== "").length;
const observedGames = rows.filter(r => r.games > 0 && !r.project_keys.some(k => k.startsWith(r.team + "|")));
if (observedGames.length) throw new Error("Missing team association");

section(guide, 4, "Scope and navigation", [
  ["Player Seasons", `${rows.length} player-season records and ${identities} player IDs across all eight schools. ${active} rows have a game appearance. This includes recorded postseason and seeding matches.`],
  ["Field Evidence", "One status and a source trail per field. Filter by Player ID to trace a record. Row status flags a conflict first, then any unverified field."],
  ["Coverage", `Counts by field and season. ${verifiedAges} rows have an age backed by a verified full date of birth. Counts include inactive and roster-only records.`],
  ["Pre-84 Evidence", "Men’s roster archival matches for Seasons 79–82. A roster hit can establish an earlier listing. A documented game or reliable career account is needed for an earlier debut."],
  ["Identity Review", "Published names held aside where identification was ambiguous. Player IDs group linked identities across seasons. Season-specific names and common variants remain visible."],
  ["Sources", "Use the source ID to find the original URL or workspace file. Supporting articles and roster publications may reuse the same underlying team release."],
  ...(reserveSheet ? [["Reserve Review", `${reserveReview.length} opening-reserve and uncertain roster entries checked. The findings identify documented opening reserves, lineup players, aliases, and other roster moves.`]] : []),
]);
section(guide, 12, "Classification and eligibility", [
  ["Academic standing", "Used when an academic class or graduate-school enrollment is explicitly documented. Published roster year preserves the label from the source, whose meaning can vary by roster."],
  ["Enrollment timeline", "Where supported or supplied by the project owner, includes documented years spent in residency. Collegiate playing season separately tracks prior collegiate play where the record supports it."],
  ["Age at opening", "Completed years between verified date of birth and the league’s opening date. Opening dates are in Coverage. A year-only date or current-age report cannot supply age."],
  ["Eligibility remaining", "Balance after the corresponding season, derived only from a documented allowance or individual ruling. One-and-done and two-and-through are pathways with their own column."],
  ["Season 84 exceptions", `The league introduced a pandemic adjustment and COVID replacement provisions. A reserve could appear under those rules. Sources ${ruleRefs["Season 84 pandemic adjustment"]} and ${ruleRefs["Season 84 COVID replacements"]}.`],
  ["Transfer and FSA rules", `Transfer rules changed for S87. S89 expanded FSA roster registration. The announced new one-and-done residency starts in S90. Sources ${ruleRefs["Season 87 transfer policy"]}, ${ruleRefs["Season 89 FSA policy"]} and ${ruleRefs["Season 90 one-and-done residency"]}.`],
]);
section(guide, 20, "Verification status", [
  ["Confirmed", "Supported by an authoritative or official source for that specific field."],
  ["Corroborated", "Consistent across multiple credible publications or original records."],
  ["Inferred", "Derived from identified sources, an explicitly supplied timeline, or directly traceable game and roster records. See the field note."],
  ["Conflicting", "Different values were published. The alternatives and their source names appear in Field Evidence."],
  ["Unverified", "Evidence is insufficient to confirm the value. A single-source candidate can be shown for follow-up. Blank means a usable value was unavailable."],
]);
section(guide, 27, "Research limits", [
  ["Roster coverage", "Game appearances originate in the project’s transcribed sheets and were cross-checked against available public records. Sources sometimes mix final lineups, injury replacements, reserves and broader team pools."],
  ["Fields with gaps", "Names, jerseys, positions and heights have more public records than full birth dates, academic standing and individual eligibility rulings. Candidate birth dates appear only in Field Evidence."],
  ["Heights and positions", "Season-listed heights stay season-specific. Conflicting values are retained. The generic SG shown repeatedly in Season 89 Sportsmetric roster pages was excluded as position evidence."],
]);

table(sourceSheet, "VerificationSources", ["Source ID", "Publisher", "Source type", "URL or workspace path", "Open public source"], sources.map(row => [...row, ""]));
for (const [i, source] of sources.entries()) {
  if (source[2] === "Public source") {
    const row = i + 5;
    sourceSheet.getRange(`E${row}`).formulas = [[`=HYPERLINK(D${row},"Open source")`]];
  }
}
sourceSheet.freezePanes.freezeRows(4);
identity.getRange("D5:E100").format.font.color = colors.blue;
playerSheet.getRange(`AE5:AE${finalRow}`).format.font.color = colors.blue;
fieldSheet.getRange(`H5:H${fieldRows.length + 4}`).format.font.color = colors.blue;

await mkdir(out, { recursive: true });
workbook.recalculate();
const file = await SpreadsheetFile.exportXlsx(workbook);
await file.save(resolve(out, process.env.UAAP_AUDIT_FILENAME || "UAAP-player-verification-84-89.xlsx"));
for (const [name, range, label] of [
  ["Read Me", "A1:F19", "guide"], ["Player Seasons", "A1:K12", "records"],
  ["Field Evidence", "A1:I14", "evidence"],
  ...(reserveSheet ? [["Reserve Review", "A1:I12", "reserves"]] : []),
]) {
  const preview = await workbook.render({ sheetName: name, range, scale: 1, format: "png" });
  await writeFile(resolve(here, `preview-${label}.png`), new Uint8Array(await preview.arrayBuffer()));
}
console.log(`Exported ${players.length} player-seasons, ${fieldRows.length} field checks and ${sources.length} source entries.`);
