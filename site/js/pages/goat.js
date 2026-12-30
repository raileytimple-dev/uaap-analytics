// GOAT ladder: each league's players ranked by points for awards, titles, dominance, big games and seasons played, from
// data/goat*.json (scripts/build_goat.py, which holds the criteria): UAAP men's Seasons 80-89, UAAP juniors 87-88, NCAA
// men's and juniors 100-102.

let goatData;  // the league on screen; the router sets it

const goatKey = (season) => goatData.keys?.[season] || String(season);
const goatYear = (season) => `${season + goatData.first_year}–${String(season + goatData.first_year + 1).slice(2)}`;
const goatRating = () => goatData.rating || "SP";
const GOAT_PARTS = [
  ["awards", "Awards"], ["winning", "Winning"], ["dominance", "Dominance"], ["big_games", "Big games"], ["longevity", "Seasons"],
];
const goatPoints = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
const goatTimes = (n, one, many = `${one}s`) => (n === 1 ? one : `${n} ${many}`);

function goatPlayer(r, { full = false } = {}) {
  return `<a href="${href("player/" + encodeURIComponent(r.id), "season", goatKey(r.season))}" title="${esc(r.name)}">${esc(full ? r.name : r.short)}</a>`;
}

function goatTeams(r) {
  return r.teams.map((code) => `<a class="team-label" data-team="${esc(code)}" href="${href("team/" + code, "season", goatKey(r.season))}"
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
    c.fsa && times(c.fsa, "Best FSA"),
    c.dpoy && times(c.dpoy, "Defensive POY"),
    c.roy && "ROY",
    c.stat_title && goatTimes(c.stat_title, "stat title"),
  ].filter(Boolean).join(" · ") || "—";
}

function goatCriteria(G) {
  const P = G.points;
  const rows = [
    ["Awards", `MVP ${P.mvp} · Finals MVP ${P.finals_mvp} · Mythical Five ${P.mythical} · ${P.dpoy ? `Defensive Player of the Year ${P.dpoy}` : `Best FSA ${P.fsa}`} · Rookie of the Year ${P.roy} ·
      each stat title (scoring, rebounding, assists, steals, blocks leader) ${P.stat_title}`],
    ["Winning", `Title as a key player ${P.title_key} · as a role player (played in the Finals) ${P.title_role} · Finals loss as a key player
      ${P.finals_loss_key}. A key player is the Finals MVP, a Mythical Five member, a top-${G.key_sp_rank} player in ${goatRating()}, or one of his
      team's top three in Finals minutes or points.`],
    ["Same season", `MVP, Finals MVP, a title as a key player and the Mythical Five in one season: two of them +${G.stack[2]},
      three +${G.stack[3]}, all four (a grand slam) +${G.stack[4]}`],
    ["Dominance", `Season rank in ${goatRating()} (qualified players): 1st ${P.sp_1} · 2nd–5th ${P.sp_top5} · 6th–10th ${P.sp_top10}`],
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
    return `<tr><td class="left"><a href="${href("player/" + encodeURIComponent(s.id), "season", goatKey(s.season))}">S${s.season}</a></td>
      <td class="left">${goatTeams({ teams: [s.team], season: s.season })}</td>
      <td>${s.sp_rank ? `#${s.sp_rank}` : '<span class="muted" title="Not qualified for the leader boards">—</span>'}</td>
      <td class="left goat-rule">${honors.join(" · ") || '<span class="muted">—</span>'}${big.length ? `<div class="muted">${big.join(" · ")}</div>` : ""}</td>
      <td><strong>${goatPoints(s.points)}</strong></td></tr>`;
  }).join("");
  return `<details class="card goat-player">
    <summary><span class="goat-rank">${r.rank}</span> <strong>${esc(r.name)}</strong> <span class="muted">${esc(r.teams.join("/"))} · ${goatSpan(r)}</span>
      <span class="goat-total">${goatPoints(r.points)}</span></summary>
    <div class="table-wrap table-compact"><table><thead><tr><th class="left">Season</th><th class="left">Team</th><th title="Season rank in ${goatRating()}">${goatRating()}</th>
      <th class="left">Points from</th><th>Pts</th></tr></thead><tbody>${rows}</tbody></table></div>
    <p class="note">${GOAT_PARTS.map(([key, label]) => `${label} ${goatPoints(r.parts[key])}`).join(" · ")}. ${goatPlayer(r, { full: true })}'s player page.</p>
  </details>`;
}

// The No. 1 player's trophy, in 3D (Three.js, loaded only here). Decoration only: the hero text beside it carries
// every fact, the canvas is aria-hidden, and without WebGL (or if the library fails to load) a flat trophy icon stays.
// It turns slowly, can be spun by dragging, stays still under prefers-reduced-motion and stops when off screen.
const GOAT_THREE_URL = "js/vendor/three.module.min.js";
let goatThree;

function goatTrophySlot(top) {
  const team = top.teams.at(-1);
  return chartSlot(`<div class="goat-trophy" data-team="${esc(team)}" aria-hidden="true">
      <svg class="icon goat-trophy-fallback"><use href="#i-trophy"/></svg></div>`,
    (slot) => drawGoatTrophy(slot.querySelector(".goat-trophy"), top));
}

function goatWebGL() {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(window.WebGLRenderingContext && (canvas.getContext("webgl2") || canvas.getContext("webgl")));
  } catch { return false; }
}

async function drawGoatTrophy(box, top) {
  if (!box || !goatWebGL()) return;
  let THREE;
  try {
    goatThree ||= import(new URL(GOAT_THREE_URL, document.baseURI).href);
    THREE = await goatThree;
  } catch { goatThree = undefined; return; }
  if (!box.isConnected) return;

  const css = () => {
    const style = getComputedStyle(box);
    const read = (name) => style.getPropertyValue(name).trim();
    return { gold: read("--trophy-gold"), base: read("--trophy-base"), team: read("--team-highlight") || read("--brand"),
      ink: read("--surface"), ball: read("--brand") };
  };
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  box.appendChild(renderer.domElement);
  box.classList.add("is-3d");

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 50);
  camera.position.set(0, 2.2, 8.4);
  camera.lookAt(0, 1.75, 0);
  scene.add(new THREE.HemisphereLight(0xfff4e6, 0x3a2a1f, 1.6));
  const key = new THREE.DirectionalLight(0xffffff, 2.6);
  key.position.set(3, 6, 5);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xffe2c2, 1.4);
  rim.position.set(-4, 3, -3);
  scene.add(rim);

  const colors = css();
  const gold = new THREE.MeshStandardMaterial({ color: colors.gold, metalness: 0.2, roughness: 0.32,
    emissive: colors.gold, emissiveIntensity: 0.12, side: THREE.DoubleSide });
  const base = new THREE.MeshStandardMaterial({ color: colors.base, metalness: 0.05, roughness: 0.7 });
  const ball = new THREE.MeshStandardMaterial({ color: colors.ball, metalness: 0, roughness: 0.6 });
  const trophy = new THREE.Group();

  // the cup: a lathe profile from the stem up to the rim
  const profile = [[0.16, 1.0], [0.11, 1.12], [0.1, 1.42], [0.2, 1.56], [0.48, 1.74], [0.68, 2.05], [0.78, 2.45], [0.82, 2.78], [0.86, 2.86]]
    .map(([x, y]) => new THREE.Vector2(x, y));
  trophy.add(new THREE.Mesh(new THREE.LatheGeometry(profile, 64), gold));
  const knot = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.05, 12, 32), gold);
  knot.rotation.x = Math.PI / 2;
  knot.position.y = 1.3;
  trophy.add(knot);
  for (const side of [-1, 1]) {  // handles
    // a half ring on the outside of the cup wall: the right half for the right handle, the left half for the left
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.06, 12, 32, Math.PI), gold);
    handle.position.set(side * 0.74, 2.36, 0);
    handle.rotation.z = -side * Math.PI / 2;
    trophy.add(handle);
  }
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.42, 0.14, 48), gold);
  collar.position.y = 0.93;
  trophy.add(collar);
  // a basketball in the cup
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.46, 40, 24), ball);
  sphere.position.y = 2.98;
  trophy.add(sphere);
  const seamMaterial = new THREE.MeshBasicMaterial({ color: colors.base });
  for (const [rx, ry] of [[0, 0], [Math.PI / 2, 0], [0, Math.PI / 2]]) {
    const seam = new THREE.Mesh(new THREE.TorusGeometry(0.462, 0.012, 6, 64), seamMaterial);
    seam.rotation.set(rx, ry, 0);
    seam.position.y = 2.98;
    trophy.add(seam);
  }
  // two-tier wooden base with the team-colored plaque
  const lower = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.5, 1.5), base);
  lower.position.y = 0.25;
  const upper = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.36, 1.1), base);
  upper.position.y = 0.68;
  trophy.add(lower, upper);

  const plaqueCanvas = document.createElement("canvas");
  plaqueCanvas.width = 512; plaqueCanvas.height = 128;
  const plaqueTexture = new THREE.CanvasTexture(plaqueCanvas);
  plaqueTexture.colorSpace = THREE.SRGBColorSpace;
  const paintPlaque = (c) => {
    const g = plaqueCanvas.getContext("2d");
    g.fillStyle = c.team; g.fillRect(0, 0, 512, 128);
    g.strokeStyle = c.gold; g.lineWidth = 8; g.strokeRect(4, 4, 504, 120);
    g.fillStyle = c.ink; g.textAlign = "center"; g.textBaseline = "middle";
    const family = getComputedStyle(document.body).fontFamily || "sans-serif";
    g.font = `800 26px ${family}`;
    g.fillText(`GOAT · SEASONS ${goatData.seasons[0]}–${goatData.seasons.at(-1)}`, 256, 40);
    let size = 44;
    g.font = `800 ${size}px ${family}`;
    const name = top.name.replace(/\s*["“][^"”]*["”]\s*/g, " ").toUpperCase();
    while (g.measureText(name).width > 470 && size > 20) g.font = `800 ${--size}px ${family}`;
    g.fillText(name, 256, 88);
    plaqueTexture.needsUpdate = true;
  };
  paintPlaque(colors);
  const plaqueMaterial = new THREE.MeshStandardMaterial({ map: plaqueTexture, roughness: 0.5 });
  for (const side of [1, -1]) {  // front and back, so a plaque faces the viewer half the turn
    const plaque = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.425), plaqueMaterial);
    plaque.position.set(0, 0.25, side * 0.752);
    if (side < 0) plaque.rotation.y = Math.PI;
    trophy.add(plaque);
  }
  scene.add(trophy);

  const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  let angle = -0.45, speed = still ? 0 : 0.35, visible = true, frame = 0, last = 0, drag = null;
  const size = () => {
    const w = box.clientWidth || 1, h = box.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    draw();
  };
  const draw = () => { trophy.rotation.y = angle; renderer.render(scene, camera); };
  const stop = () => {
    cancelAnimationFrame(frame);
    renderer.dispose();
    scene.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); });
    plaqueTexture.dispose();
  };
  const tick = (t) => {
    if (!box.isConnected) return stop();
    const dt = last ? Math.min((t - last) / 1000, 0.1) : 0;
    last = t;
    if (!drag) angle += speed * dt;
    draw();
    if (visible && (speed || drag)) frame = requestAnimationFrame(tick);
    else last = 0;
  };
  const resume = () => { cancelAnimationFrame(frame); last = 0; frame = requestAnimationFrame(tick); };

  const canvas = renderer.domElement;
  canvas.addEventListener("pointerdown", (e) => { drag = { x: e.clientX, angle }; canvas.setPointerCapture(e.pointerId); resume(); });
  canvas.addEventListener("pointermove", (e) => { if (drag) angle = drag.angle + (e.clientX - drag.x) * 0.012; });
  const release = () => { drag = null; if (!speed) draw(); };
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);

  if (typeof IntersectionObserver === "function") {
    new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; if (visible) resume(); }).observe(box);
  }
  // follow the theme toggle and the device setting
  const recolor = () => {
    if (!box.isConnected) return;
    const c = css();
    gold.color.set(c.gold); gold.emissive.set(c.gold); base.color.set(c.base); ball.color.set(c.ball); seamMaterial.color.set(c.base);
    paintPlaque(c);
    draw();
  };
  new MutationObserver(recolor).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  window.matchMedia?.("(prefers-color-scheme: dark)").addEventListener?.("change", recolor);
  keepChartSized(box, size);
  resume();
}

function goatHero(top, second) {
  return `<section class="card goat-hero" aria-labelledby="goat-top-title">
    ${goatTrophySlot(top)}
    <div>
      <p class="goat-hero-eyebrow">No. 1 · Seasons ${goatData.seasons[0]}–${goatData.seasons.at(-1)}</p>
      <h2 class="goat-hero-name" id="goat-top-title">${goatPlayer(top, { full: true })}</h2>
      <p class="goat-hero-points"><strong>${goatPoints(top.points)}</strong> points · ${esc(top.teams.join("/"))} · ${goatSpan(top)}</p>
      <p>${esc(goatHighlights(top))}</p>
      <p class="note">Ahead of ${goatPlayer(second, { full: true })} (${goatPoints(second.points)}). Drag the trophy to turn it.</p>
    </div>
  </section>`;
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
  const span = `Seasons ${first}–${last}`;
  const unfinished = (G.unfinished || []).map((n) => `Season ${n} has no champion on file yet: its MVP, Finals MVP, Mythical Five and title points
      are not counted.`).join(" ");
  return `<h1>GOAT ladder <span class="league-tag">${esc(G.league)}</span></h1>
    <p class="muted">The best ${esc(G.league)} players of ${span} (${goatYear(first)} to ${goatYear(last)}), ranked by points for awards, titles,
      dominant seasons, big games and seasons played. Winning the MVP, Finals MVP and title and making the Mythical Five in the same
      season counts extra.</p>
    ${goatHero(top, second)}
    ${bars}
    <h2>The ladder</h2>
    ${table("goat", cols, players, { defaultKey: "points", scrollLabel: "GOAT ladder", compact: true })}
    <h2>How the points are counted</h2>
    ${goatCriteria(G)}
    <h2>Season by season</h2>
    <p class="note">Open a player to see where each point came from.</p>
    <div class="goat-players">${players.slice(0, 25).map(goatBreakdown).join("")}</div>
    <p class="limited-note">Only ${span} count${G.slug ? "" : " (Season 83 was not held)"}: earlier seasons have no box scores on file, so a
      career that began before Season ${first} is counted from Season ${first} on (${partial} players on this page start in Season ${first}).
      ${unfinished} Each league has its own ladder; points from another league or division do not carry over.
      Players are listed if they won an award in the table above, had a top-10 ${goatRating()} season or won a title as a key player; ${players.length} do.</p>`;
}
