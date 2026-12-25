// Small inline SVG charts, drawn to their container's width (no chart library).
// Colors come from CSS tokens (--chart-1, --faint, --line, --surface), so light and dark mode follow the theme.
// Rules for every chart: it sits above its table and never replaces it; one highlight color plus warm grays;
// direct labels on a few marks only (every value is on hover/focus and in the table); a one-line text summary.

// A round axis maximum at or above `value`: 1, 1.5, 2, 2.5, 3, 4, 5, 6, 8 times a power of ten.
function chartNiceMax(value) {
  if (!(value > 0)) return 1;
  const step = 10 ** Math.floor(Math.log10(value));
  return [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].map((m) => m * step).find((v) => v >= value);
}

const chartWidth = (box) => Math.max(260, Math.round(box.clientWidth || 600));
const chartTipMarkup = '<div class="chart-tip" hidden><strong></strong><span></span></div>';
const chartMinus = (text) => String(text).replace(/^-/, "−");

// Hover and keyboard focus for the elements carrying data-hit="i": fills the tooltip with textContent.
function bindChartHover(box, svg, { content, anchor, onShow = () => {}, onHide = () => {} }) {
  const tip = box.querySelector(".chart-tip");
  const width = Number(svg.getAttribute("width"));
  const show = (i) => {
    const { value, detail } = content(i);
    const at = anchor(i);
    onShow(i);
    tip.querySelector("strong").textContent = value;
    tip.querySelector("span").textContent = detail;
    tip.hidden = false;
    const tipWidth = tip.offsetWidth;
    tip.style.left = `${Math.min(width - tipWidth / 2, Math.max(tipWidth / 2, at.x))}px`;
    tip.style.top = `${at.y}px`;
  };
  const hide = () => { tip.hidden = true; onHide(); };
  svg.querySelectorAll("[data-hit]").forEach((hit) => {
    const i = Number(hit.dataset.hit);
    hit.addEventListener("pointerenter", () => show(i));
    hit.addEventListener("focus", () => show(i));
    hit.addEventListener("blur", hide);
  });
  svg.addEventListener("pointerleave", hide);
}

// A transparent hover target, or a link to `url` when the mark opens a page (a box score).
const chartHit = (i, label, url, rect) => url
  ? `<a data-hit="${i}" href="${esc(url)}" aria-label="${esc(label)}"><rect class="chart-hit" ${rect}/></a>`
  : `<rect class="chart-hit" data-hit="${i}" tabindex="0" role="img" aria-label="${esc(label)}" ${rect}/>`;

// ---------- line chart (player per-game averages by season) ----------

// One-series line chart. points: [{ label, value, hollow, breakBefore, tipValue, tipTitle, tipDetail, ariaLabel }]
// in x order. Labels only the best and the latest point.
function drawLineChart(box, { points, format }) {
  const width = chartWidth(box);
  const height = 176;
  const pad = { top: 28, right: 20, bottom: 28, left: 34 };
  const inset = 18;
  const max = chartNiceMax(Math.max(...points.map((p) => p.value)) * 1.1);
  const left = pad.left + inset;
  const right = width - pad.right - inset;
  const x = (i) => points.length === 1 ? (left + right) / 2 : left + (i * (right - left)) / (points.length - 1);
  const y = (v) => pad.top + (1 - v / max) * (height - pad.top - pad.bottom);
  const ticks = [0, max / 2, max];

  const grid = ticks.map((t) => `<line class="chart-grid" x1="${pad.left}" x2="${width - pad.right}" y1="${y(t)}" y2="${y(t)}"/>
    <text class="chart-tick" x="${pad.left - 8}" y="${y(t) + 4}" text-anchor="end">${format(t, true)}</text>`).join("");
  const segments = [];
  points.forEach((p, i) => {
    if (i === 0 || p.breakBefore) segments.push([]);
    segments[segments.length - 1].push(`${x(i).toFixed(1)},${y(p.value).toFixed(1)}`);
  });
  const lines = segments.filter((s) => s.length > 1)
    .map((s) => `<polyline class="chart-line" points="${s.join(" ")}"/>`).join("");
  const dots = points.map((p, i) => `<circle class="chart-dot${p.hollow ? " is-hollow" : ""}" data-dot="${i}"
    cx="${x(i)}" cy="${y(p.value)}" r="4"/>`).join("");
  const axis = points.map((p, i) => `<text class="chart-tick" x="${x(i)}" y="${height - 8}" text-anchor="middle">${esc(p.label)}</text>`).join("");

  // Direct labels: the best value (latest if tied) and the latest value when it sits clear of the best.
  const best = points.reduce((b, p, i) => (p.value >= points[b].value ? i : b), 0);
  const last = points.length - 1;
  const labelled = [best];
  if (last !== best && (Math.abs(x(last) - x(best)) > 48 || Math.abs(y(points[last].value) - y(points[best].value)) > 18)) labelled.push(last);
  const clampX = (v) => Math.min(width - 16, Math.max(pad.left + 12, v));
  const values = labelled.map((i) => `<text class="chart-value" x="${clampX(x(i))}" y="${y(points[i].value) - 11}"
    text-anchor="middle">${format(points[i].value)}</text>`).join("");

  // Hover/focus targets: one column per point, wider than the mark.
  const edge = (i) => (i <= 0 ? pad.left : i > last ? width - pad.right : (x(i - 1) + x(i)) / 2);
  const hits = points.map((p, i) => chartHit(i, p.ariaLabel, "",
    `x="${edge(i)}" y="${pad.top - 12}" width="${edge(i + 1) - edge(i)}" height="${height - pad.top - pad.bottom + 12}"`)).join("");

  box.innerHTML = `<svg viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="group" aria-label="Chart">
      ${grid}<line class="chart-cross" data-cross x1="0" x2="0" y1="${pad.top - 8}" y2="${height - pad.bottom}" visibility="hidden"/>
      ${lines}${dots}${values}${axis}${hits}
    </svg>${chartTipMarkup}`;

  const svg = box.querySelector("svg");
  const cross = svg.querySelector("[data-cross]");
  const dotsAt = (i) => svg.querySelectorAll("[data-dot]").forEach((dot) => dot.setAttribute("r", Number(dot.dataset.dot) === i ? 5.5 : 4));
  bindChartHover(box, svg, {
    content: (i) => ({ value: points[i].tipValue || format(points[i].value),
      detail: [points[i].tipTitle, points[i].tipDetail].filter(Boolean).join(" · ") }),
    anchor: (i) => ({ x: x(i), y: y(points[i].value) }),
    onShow: (i) => { cross.setAttribute("x1", x(i)); cross.setAttribute("x2", x(i)); cross.setAttribute("visibility", "visible"); dotsAt(i); },
    onHide: () => { cross.setAttribute("visibility", "hidden"); dotsAt(-1); },
  });
}

// ---------- column chart (game by game: a player's points, a team's margins) ----------

// A column from the baseline to `end`, with 4px rounded corners on the data end only.
function chartColumnPath(x, w, base, end) {
  const r = Math.min(4, w / 2, Math.abs(end - base));
  const s = end < base ? 1 : -1; // positive columns grow up
  const f = (v) => v.toFixed(1);
  return `M${f(x)},${f(base)}V${f(end + s * r)}Q${f(x)},${f(end)} ${f(x + r)},${f(end)}H${f(x + w - r)}`
    + `Q${f(x + w)},${f(end)} ${f(x + w)},${f(end + s * r)}V${f(base)}Z`;
}

// bars: [{ value, muted, missing, label, tipValue, tipDetail, ariaLabel, url }] in x order. Negative values hang
// below the zero line. `labelled` lists the bars that get a direct value label; `reference` draws a dashed
// line ({ value, label }) such as the average.
function drawColumnChart(box, { bars, format, labelled = [], reference = null }) {
  const width = chartWidth(box);
  const height = 172;
  const pad = { top: reference ? 30 : 22, right: 10, bottom: 24, left: 34 };
  const values = bars.filter((b) => !b.missing).map((b) => b.value);
  const hi = Math.max(0, ...values), lo = Math.min(0, ...values);
  const top = hi > 0 ? chartNiceMax(hi * 1.1) : lo < 0 ? 0 : 1;
  const bottom = lo < 0 ? -chartNiceMax(-lo * 1.1) : 0;
  // room under the plot for a value label hanging below a negative column
  const plotBottom = height - pad.bottom - (labelled.some((i) => bars[i]?.value < 0) ? 14 : 0);
  const y = (v) => pad.top + ((top - v) / (top - bottom)) * (plotBottom - pad.top);
  const slot = (width - pad.left - pad.right) / bars.length;
  const barWidth = Math.max(2, Math.min(26, slot - 2)); // at least a 2px gap between columns
  const cx = (i) => pad.left + slot * (i + 0.5);
  const ticks = top > 0 && bottom < 0 ? [bottom, 0, top] : bottom < 0 ? [bottom, bottom / 2, 0] : [0, top / 2, top];

  const grid = ticks.map((t) => `<line class="chart-grid${t === 0 ? " is-zero" : ""}" x1="${pad.left}" x2="${width - pad.right}" y1="${y(t)}" y2="${y(t)}"/>
    <text class="chart-tick" x="${pad.left - 8}" y="${y(t) + 4}" text-anchor="end">${chartMinus(format(t, true))}</text>`).join("");
  const columns = bars.map((b, i) => {
    const x = cx(i) - barWidth / 2;
    const muted = b.muted ? " is-muted" : "";
    if (b.missing) return `<circle class="chart-missing" cx="${cx(i)}" cy="${y(0) - 4}" r="2.5"/>`;
    if (!b.value) return `<rect class="chart-column${muted}" data-col="${i}" x="${x}" y="${y(0) - 2}" width="${barWidth}" height="2"/>`;
    return `<path class="chart-column${muted}" data-col="${i}" d="${chartColumnPath(x, barWidth, y(0), y(b.value))}"/>`;
  }).join("");
  const step = Math.max(1, Math.ceil(34 / slot));
  const axis = bars.map((b, i) => (i % step ? "" : `<text class="chart-tick" x="${cx(i)}" y="${height - 7}" text-anchor="middle">${esc(b.label)}</text>`)).join("");
  const clampX = (v) => Math.min(width - 14, Math.max(pad.left + 12, v));
  const valueLabels = [...new Set(labelled)].filter((i) => bars[i] && !bars[i].missing).map((i) => {
    const v = bars[i].value;
    return `<text class="chart-value" x="${clampX(cx(i))}" y="${v < 0 ? y(v) + 15 : y(v) - 6}" text-anchor="middle">${chartMinus(format(v))}</text>`;
  }).join("");
  // the reference line is named in a small key above the plot, where no column reaches
  const ref = reference && Number.isFinite(reference.value) ? `<line class="chart-ref" x1="${pad.left}" x2="${width - pad.right}" y1="${y(reference.value)}" y2="${y(reference.value)}"/>
    <line class="chart-ref" x1="${width - pad.right - 18}" x2="${width - pad.right}" y1="${pad.top - 14}" y2="${pad.top - 14}"/>
    <text class="chart-ref-label" x="${width - pad.right - 24}" y="${pad.top - 10}" text-anchor="end">${esc(reference.label)}</text>` : "";
  const hits = bars.map((b, i) => chartHit(i, b.ariaLabel, b.url,
    `x="${pad.left + slot * i}" y="${pad.top - 10}" width="${slot}" height="${plotBottom - pad.top + 10}"`)).join("");

  box.innerHTML = `<svg viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="group" aria-label="Chart">
      ${grid}${columns}${ref}${valueLabels}${axis}${hits}
    </svg>${chartTipMarkup}`;
  const svg = box.querySelector("svg");
  bindChartHover(box, svg, {
    content: (i) => ({ value: bars[i].tipValue, detail: bars[i].tipDetail }),
    anchor: (i) => ({ x: cx(i), y: bars[i].missing ? y(0) - 6 : Math.min(y(0), y(bars[i].value)) }),
    onShow: (i) => {
      svg.classList.add("is-hovering");
      svg.querySelectorAll("[data-col]").forEach((col) => col.classList.toggle("is-active", Number(col.dataset.col) === i));
    },
    onHide: () => svg.classList.remove("is-hovering"),
  });
}

// ---------- race chart (standings: games over .500 after each game) ----------

// series: [{ key, label, values }] where values[i] is the position after game i (values[0] = start).
// Every line is warm gray except `selected`; each line is named at its end. tip(i) describes game i for the
// selected series; onSelect(key) runs when a line or its name is clicked.
function drawRaceChart(box, { series, selected, format, tip, onSelect }) {
  const width = chartWidth(box);
  const height = 232;
  const pad = { top: 14, right: 50, bottom: 24, left: 34 };
  const n = Math.max(...series.map((s) => s.values.length)) - 1;
  const all = series.flatMap((s) => s.values);
  const top = chartNiceMax(Math.max(1, ...all));
  const bottom = -chartNiceMax(Math.max(1, ...all.map((v) => -v)));
  const plotBottom = height - pad.bottom;
  const x = (i) => pad.left + (i * (width - pad.left - pad.right)) / Math.max(1, n);
  const y = (v) => pad.top + ((top - v) / (top - bottom)) * (plotBottom - pad.top);
  const points = (s) => s.values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const ordered = [...series.filter((s) => s.key !== selected), ...series.filter((s) => s.key === selected)];
  const chosen = series.find((s) => s.key === selected);

  const grid = [bottom, 0, top].map((t) => `<line class="chart-grid${t === 0 ? " is-zero" : ""}" x1="${pad.left}" x2="${width - pad.right}" y1="${y(t)}" y2="${y(t)}"/>
    <text class="chart-tick" x="${pad.left - 8}" y="${y(t) + 4}" text-anchor="end">${chartMinus(format(t))}</text>`).join("");
  const step = Math.max(1, Math.ceil(26 / (x(1) - x(0))));
  const axis = Array.from({ length: n }, (_, k) => k + 1).filter((i) => i % step === 0 || i === 1)
    .map((i) => `<text class="chart-tick" x="${x(i)}" y="${height - 7}" text-anchor="middle">${i}</text>`).join("");
  const lines = ordered.map((s) => `<polyline class="chart-line${s.key === selected ? "" : " is-context"}" points="${points(s)}"/>
    <polyline class="chart-line-hit" data-series="${esc(s.key)}" points="${points(s)}"><title>${esc(s.label)}</title></polyline>`).join("");
  const dots = chosen ? chosen.values.map((v, i) => (i ? `<circle class="chart-dot" data-dot="${i}" cx="${x(i)}" cy="${y(v)}" r="3.5"/>` : "")).join("") : "";

  // End labels, nudged apart so tied teams stay readable.
  const ends = series.map((s) => ({ s, at: y(s.values.at(-1)), x: x(s.values.length - 1) })).sort((a, b) => a.at - b.at);
  ends.forEach((e, k) => { e.y = k ? Math.max(e.at, ends[k - 1].y + 12) : e.at; });
  const overflow = ends.length ? ends.at(-1).y - (plotBottom + 4) : 0;
  if (overflow > 0) ends.forEach((e) => { e.y -= overflow; });
  ends.forEach((e, k) => { if (k && e.y < ends[k - 1].y + 12) e.y = ends[k - 1].y + 12; });
  const labels = ends.map((e) => `<text class="chart-end${e.s.key === selected ? " is-selected" : ""}" data-series="${esc(e.s.key)}"
    x="${e.x + 7}" y="${e.y + 4}">${esc(e.s.label)}</text>`).join("");

  const hits = Array.from({ length: n }, (_, k) => k + 1).map((i) => chartHit(i, tip(i).aria, "",
    `x="${x(i) - (x(1) - x(0)) / 2}" y="${pad.top}" width="${x(1) - x(0)}" height="${plotBottom - pad.top}"`)).join("");

  box.innerHTML = `<svg viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="group" aria-label="Chart">
      ${grid}<line class="chart-cross" data-cross x1="0" x2="0" y1="${pad.top}" y2="${plotBottom}" visibility="hidden"/>
      ${axis}${hits}${lines}${dots}${labels}
    </svg>${chartTipMarkup}`;
  const svg = box.querySelector("svg");
  const cross = svg.querySelector("[data-cross]");
  const dotsAt = (i) => svg.querySelectorAll("[data-dot]").forEach((dot) => dot.setAttribute("r", Number(dot.dataset.dot) === i ? 5 : 3.5));
  bindChartHover(box, svg, {
    content: (i) => tip(i),
    anchor: (i) => ({ x: x(i), y: y(chosen?.values[i] ?? 0) }),
    onShow: (i) => { cross.setAttribute("x1", x(i)); cross.setAttribute("x2", x(i)); cross.setAttribute("visibility", "visible"); dotsAt(i); },
    onHide: () => { cross.setAttribute("visibility", "hidden"); dotsAt(-1); },
  });
  svg.querySelectorAll("[data-series]").forEach((el) => el.addEventListener("click", () => onSelect(el.dataset.series)));
}

// ---------- ranked bars (Ask answers; plain HTML, no script) ----------

// rows: [{ name (HTML), detail (text), value (number), display (text) }], best first. Empty when there are fewer
// than three rows or any value is negative (bars start at zero).
// Stacked bars split a total by stage, in season order. Colors are --chart-r1/-r2/-po (validated as a set
// for color-blind separation in both themes; the 2px gaps, the legend and the tooltip carry identity too).
const BAR_PARTS = [["r1", "1st round"], ["r2", "2nd round"], ["playoffs", "Playoffs"]];

// rows: [{ name (HTML), detail, value, display, tipName?, tipUnit?, parts?: [{ key, value, display }] }]. With parts, each
// bar is stacked and hovering or focusing a row shows its total and breakdown.
function barListMarkup(rows, label) {
  if (rows.length < 3 || rows.some((r) => !(r.value >= 0))) return "";
  const max = Math.max(...rows.map((r) => r.value)) || 1;
  const stacked = rows.some((r) => r.parts?.some((p) => p.value > 0));
  const legend = stacked ? `<figcaption class="bar-legend">${BAR_PARTS.map(([key, name]) =>
    `<span><i class="bar-key is-${key}" aria-hidden="true"></i>${esc(name)}</span>`).join("")}</figcaption>` : "";
  const fill = (r) => {
    const width = `${((r.value / max) * 100).toFixed(1)}%`;
    const parts = (r.parts || []).filter((p) => p.value > 0);
    if (!stacked || !parts.length) return `<span class="bar-fill" style="width:${width}"></span>`;
    return `<span class="bar-fill is-stacked" style="width:${width}">${parts.map((p) =>
      `<span class="bar-seg is-${p.key}" style="flex-grow:${p.value}"></span>`).join("")}</span>`;
  };
  const tipOf = (r) => {
    const parts = BAR_PARTS.map(([key, name]) => [key, name, r.parts?.find((p) => p.key === key)]).filter(([, , p]) => p?.value > 0);
    const text = parts.map(([, name, p]) => `${name} ${p.display}`).join(", ");
    return ` tabindex="0" data-tip="${esc(JSON.stringify({ name: r.tipName || "", total: `${r.display}${r.tipUnit ? ` ${r.tipUnit}` : ""}`, parts: parts.map(([key, name, p]) => [key, name, p.display]) }))}"`
      + ` aria-label="${esc(`${r.tipName || ""} ${r.display}${text ? `: ${text}` : ""}`.trim())}"`;
  };
  return `<figure class="bar-list${stacked ? " is-stacked" : ""}" aria-label="${esc(label)}">${legend}<ol>${rows.map((r, i) => `<li${i ? "" : ' class="is-first"'}${stacked ? tipOf(r) : ""}>
      <span class="bar-name">${r.name}${r.detail ? ` <span class="bar-detail">${esc(r.detail)}</span>` : ""}</span>
      <span class="bar-track" aria-hidden="true">${fill(r)}</span>
      <span class="bar-value">${esc(r.display)}</span>
    </li>`).join("")}</ol>${stacked ? '<div class="chart-tip bar-tip" hidden></div>' : ""}</figure>`;
}

// One tooltip per stacked bar list, built with textContent: the total, then each stage with a line key.
function showBarTip(li) {
  const figure = li.closest(".bar-list");
  const tip = figure?.querySelector(".bar-tip");
  if (!tip) return;
  let data;
  try { data = JSON.parse(li.dataset.tip); } catch { return; }
  tip.replaceChildren();
  const head = document.createElement("strong");
  head.textContent = data.total;
  const who = document.createElement("span");
  who.textContent = data.name;
  tip.append(head, who);
  for (const [key, name, display] of data.parts) {
    const row = document.createElement("span");
    row.className = "tip-row";
    const mark = document.createElement("i");
    mark.className = `tip-key is-${key}`;
    const value = document.createElement("b");
    value.textContent = display;
    row.append(mark, value, document.createTextNode(` ${name}`));
    tip.append(row);
  }
  figure.querySelectorAll("li.is-active").forEach((x) => x.classList.remove("is-active"));
  li.classList.add("is-active");
  figure.classList.add("is-hovering");
  tip.hidden = false;
  const box = figure.getBoundingClientRect();
  const bar = li.querySelector(".bar-fill").getBoundingClientRect();
  const half = tip.offsetWidth / 2;
  tip.style.left = `${Math.min(box.width - half - 4, Math.max(half + 4, bar.right - box.left))}px`;
  tip.style.top = `${bar.top - box.top}px`;
}
function hideBarTip(figure) {
  figure.querySelector(".bar-tip")?.setAttribute("hidden", "");
  figure.classList.remove("is-hovering");
  figure.querySelectorAll("li.is-active").forEach((x) => x.classList.remove("is-active"));
}
if (typeof document !== "undefined" && typeof document.addEventListener === "function") {
  const rowOf = (target) => target?.closest?.(".bar-list.is-stacked li");
  for (const type of ["pointerover", "focusin"]) document.addEventListener(type, (e) => { const li = rowOf(e.target); if (li) showBarTip(li); });
  document.addEventListener("pointerout", (e) => {
    const figure = e.target?.closest?.(".bar-list.is-stacked");
    if (figure && !figure.contains(e.relatedTarget)) hideBarTip(figure);
  });
  document.addEventListener("focusout", (e) => {
    const figure = e.target?.closest?.(".bar-list.is-stacked");
    if (figure && !figure.contains(e.relatedTarget)) hideBarTip(figure);
  });
}

// ---------- page charts ----------

// A page's HTML holds the chart's card; drawPageCharts() (called by render() once the HTML is on screen) runs
// its draw function with the card element.
const PAGE_CHARTS = new Map();
let pageChartCount = 0;
function chartSlot(html, draw) {
  const id = `chart-${++pageChartCount}`;
  PAGE_CHARTS.set(id, draw);
  return `<div data-page-chart="${id}">${html}</div>`;
}
function drawPageCharts(root) {
  root.querySelectorAll("[data-page-chart]").forEach((slot) => PAGE_CHARTS.get(slot.dataset.pageChart)?.(slot));
  PAGE_CHARTS.clear();
}

// Redraw a chart when its container changes width (rotation, window resize).
function keepChartSized(box, draw) {
  draw();
  if (typeof ResizeObserver !== "function") return;
  let lastWidth = box.clientWidth;
  new ResizeObserver(() => {
    if (!box.isConnected || box.clientWidth === lastWidth) return;
    lastWidth = box.clientWidth;
    draw();
  }).observe(box);
}

// The stat buttons (.seg) above a chart: marks the chosen one and calls choose(key).
function bindChartButtons(card, attr, choose) {
  card.querySelectorAll(`[${attr}]`).forEach((button) => button.addEventListener("click", () => {
    card.querySelectorAll(`[${attr}]`).forEach((b) => {
      const on = b === button;
      b.classList.toggle("active", on);
      b.setAttribute("aria-pressed", String(on));
    });
    choose(button.getAttribute(attr));
  }));
}
