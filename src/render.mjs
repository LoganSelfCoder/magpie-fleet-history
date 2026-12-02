// Server-rendered page. Behind an access proxy the page frame cannot fetch()
// and module scripts are unsafe, so everything is rendered here: inline CSS,
// inline SVG, and plain links / GET forms for every interaction. No script needed.
import { VERSION } from "./config.mjs";

export const RANGES = [
  ["7d", 7], ["30d", 30], ["90d", 90], ["180d", 180], ["1y", 365], ["all", null],
];

export function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

const nf = new Intl.NumberFormat("en-US");
const fmtInt = (n) => nf.format(Math.round(Number(n) || 0));
const fmtCost = (n) => `$${(Number(n) || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
function fmtTok(n) {
  n = Number(n) || 0;
  if (n >= 1e9) return `${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  return String(n);
}

export function parseQuery(params) {
  const range = RANGES.some(([k]) => k === params.get("range")) ? params.get("range") : "30d";
  const computer = /^[a-z0-9:._-]{1,80}$/i.test(params.get("m") || "") ? params.get("m") : "";
  const model = (params.get("model") || "").slice(0, 200);
  const theme = ["dark", "light"].includes(params.get("theme")) ? params.get("theme") : "";
  return { range, computer, model, theme, tk: serializeTokens(parseTokens(params.get("tk"))), back: parseBack(params.get("back")) };
}

/**
 * The plugin's launcher page (page/index.html under magpie), handed over by page/boot.js as
 * "?back=…" so the dashboard can link to the setup screen. Only an http(s) URL to an
 * index.html, without credentials, query or fragment, passes.
 */
export function parseBack(raw) {
  if (typeof raw !== "string" || !raw || raw.length > 1000) return "";
  try {
    const u = new URL(raw);
    if (/^(?:javascript|data|blob|file|about|vbscript):$/i.test(u.protocol) || u.username || u.password || !u.pathname.endsWith("/index.html")) return "";
    u.search = "";
    u.hash = "";
    return u.href;
  } catch {
    return "";
  }
}

export const settingsHref = (q) => (q.back ? `${q.back}?setup=1` : "");

// magpie window theme tokens, handed over by page/boot.js as "?tk=bg:1a1a1e,fg:ededf1,…".
// Only known keys and hex colours pass, so nothing but a colour reaches the CSS.
export const TOKEN_KEYS = ["bg", "fg", "fg-2", "line", "card", "muted", "accent", "accent-soft", "accent-fg", "green", "amber", "red"];
export function parseTokens(raw) {
  const out = {};
  for (const part of String(raw || "").slice(0, 600).split(",")) {
    const i = part.indexOf(":");
    const k = part.slice(0, i);
    const v = part.slice(i + 1).toLowerCase();
    if (i > 0 && TOKEN_KEYS.includes(k) && /^[0-9a-f]{3,8}$/.test(v)) out[k] = `#${v}`;
  }
  return out;
}
const serializeTokens = (t) => Object.entries(t).map(([k, v]) => `${k}:${v.slice(1)}`).join(",");

export function sinceFor(range, now = Date.now()) {
  const days = RANGES.find(([k]) => k === range)?.[1];
  return days == null ? null : now - days * 86400000;
}

function href(q, patch = {}) {
  const p = new URLSearchParams();
  const m = { ...q, ...patch };
  if (m.range && m.range !== "30d") p.set("range", m.range);
  if (m.computer) p.set("m", m.computer);
  if (m.model) p.set("model", m.model);
  if (m.theme) p.set("theme", m.theme);
  if (m.tk) p.set("tk", m.tk);
  if (m.back) p.set("back", m.back);
  if (m.sync) p.set("sync", "1");
  const s = p.toString();
  return s ? `?${s}` : "?";
}

function dayKeyFn(timeZone) {
  const f = new Intl.DateTimeFormat("en-CA", { timeZone: timeZone || undefined, year: "numeric", month: "2-digit", day: "2-digit" });
  return (ms) => f.format(new Date(ms));
}

export function foldDays(buckets, timeZone) {
  const key = dayKeyFn(timeZone);
  const days = new Map();
  for (const b of buckets) {
    const d = key(Number(b.b) * 900000);
    const cur = days.get(d) || { day: d, calls: 0, cost: 0 };
    cur.calls += Number(b.calls) || 0;
    cur.cost += Number(b.cost) || 0;
    days.set(d, cur);
  }
  return [...days.values()].sort((a, b) => (a.day < b.day ? -1 : 1));
}

/** Fill gaps so the chart has one bar per day between first and last. */
function fillDays(days) {
  if (days.length < 2) return days;
  const out = [];
  const byDay = new Map(days.map((d) => [d.day, d]));
  const start = Date.parse(`${days[0].day}T00:00:00Z`);
  const end = Date.parse(`${days[days.length - 1].day}T00:00:00Z`);
  for (let t = start; t <= end && out.length < 5000; t += 86400000) {
    const k = new Date(t).toISOString().slice(0, 10);
    out.push(byDay.get(k) || { day: k, calls: 0, cost: 0 });
  }
  return out;
}

function niceMax(v) {
  if (v <= 0) return 1;
  const e = 10 ** Math.floor(Math.log10(v));
  return [1, 2, 2.5, 5, 10].map((m) => m * e).find((m) => m >= v);
}

function chart(days) {
  days = fillDays(days);
  if (!days.length) return `<div class="empty">No calls in this range.</div>`;
  const W = 1000, H = 160;
  const max = niceMax(Math.max(...days.map((d) => d.cost)));
  const slot = W / days.length;
  const gap = slot > 6 ? Math.min(slot * 0.22, 6) : slot > 2 ? 1 : 0;
  const bw = Math.max(0.8, slot - gap);
  const r = Math.min(3, bw / 2);
  const bars = days.map((d, i) => {
    const h = d.cost > 0 ? Math.max(2, (d.cost / max) * H) : 0;
    const x = i * slot + gap / 2;
    const tip = `<title>${esc(d.day)} · ${fmtCost(d.cost)} · ${fmtInt(d.calls)} calls</title>`;
    if (!h) return `<rect class="z" x="${x.toFixed(1)}" y="${H - 1}" width="${bw.toFixed(1)}" height="1">${tip}</rect>`;
    return `<rect x="${x.toFixed(1)}" y="${(H - h).toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="${r.toFixed(1)}">${tip}</rect>`;
  }).join("");
  const grid = [0.5, 1].map((f) => `<line x1="0" x2="${W}" y1="${(H - f * H).toFixed(1)}" y2="${(H - f * H).toFixed(1)}"/>`).join("");
  return `<div class="chart-head"><span>Cost per day</span><span>${fmtCost(max)}</span></div>
<svg class="chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Cost per day"><g class="grid">${grid}</g>${bars}</svg>
<div class="axis"><span>${esc(days[0].day)}</span><span>${esc(days[Math.floor(days.length / 2)].day)}</span><span>${esc(days[days.length - 1].day)}</span></div>`;
}

function ago(ms, now) {
  if (!ms) return "—";
  const s = Math.max(0, (now - ms) / 1000);
  if (s < 90) return "just now";
  if (s < 5400) return `${Math.round(s / 60)} min ago`;
  if (s < 172800) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} d ago`;
}

function fmtTime(ms, timeZone) {
  if (!ms) return "—";
  return new Intl.DateTimeFormat("en-CA", { timeZone: timeZone || undefined, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(ms));
}

/** Per-machine health from the store's metadata. */
export function machineHealth(meta, { staleHours, now, selfId }) {
  const names = new Map(meta.devices.map((d) => [d.computer, d]));
  const seen = new Map(meta.lastSeen.map((s) => [s.computer, s]));
  const ids = new Set([...names.keys(), ...seen.keys()]);
  const out = [];
  for (const id of ids) {
    const d = names.get(id) || {};
    const s = seen.get(id) || {};
    const pushAt = d.meta && Date.parse(d.meta.lastPushAt);
    const reporting = Number.isFinite(pushAt);
    const stale = reporting && now - pushAt > staleHours * 3600000;
    out.push({ computer: id, name: d.name || (id.startsWith("via:") ? id.slice(4) : ""), self: id === selfId, lastCall: s.last || null, firstCall: s.first || null, calls: s.calls || 0, lastPush: reporting ? pushAt : null, reporting, stale });
  }
  return out;
}

function shareBar(v, max) {
  const w = max > 0 ? Math.max(1, Math.round((v / max) * 100)) : 0;
  return `<span class="share"><i style="width:${w}%"></i></span>`;
}

const STYLE = `
:root{color-scheme:light dark;
--bg:#ffffff;--fg:#1d1d22;--fg-2:#45454d;--line:#e6e6ea;--line-2:#efeff2;--card:#f7f7f9;--muted:#6b6b76;--accent:#5b5fd6;--accent-soft:#ececfb;--accent-fg:#ffffff;--green:#1f9d55;--amber:#b7791f;--red:#d1453b;
--font:-apple-system,BlinkMacSystemFont,"SF Pro Text","Segoe UI",system-ui,sans-serif;--code:ui-monospace,"SF Mono",Menlo,Consolas,monospace}
@media (prefers-color-scheme:dark){:root:not([data-theme=light]){
--bg:#1a1a1e;--fg:#ededf1;--fg-2:#b9b9c1;--line:#333339;--line-2:#2c2c32;--card:#232327;--muted:#9c9ca6;--accent:#a5b4fc;--accent-soft:#2b2c47;--accent-fg:#14142a;--green:#6fd99b;--amber:#f2b544;--red:#f28b82}}
:root[data-theme=dark]{color-scheme:dark;
--bg:#1a1a1e;--fg:#ededf1;--fg-2:#b9b9c1;--line:#333339;--line-2:#2c2c32;--card:#232327;--muted:#9c9ca6;--accent:#a5b4fc;--accent-soft:#2b2c47;--accent-fg:#14142a;--green:#6fd99b;--amber:#f2b544;--red:#f28b82}
:root[data-theme=light]{color-scheme:light}
*{box-sizing:border-box}
html{background:var(--bg)}
body{margin:0;padding:14px 18px 28px;font:13px/1.45 var(--font);color:var(--fg);background:var(--bg);-webkit-font-smoothing:antialiased}
a{color:inherit;text-decoration:none}
.muted{color:var(--muted)}
.top{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px}
.top .sp{flex:1}
.seg{display:inline-flex;padding:2px;border-radius:8px;background:color-mix(in srgb,var(--fg) 4%,transparent);box-shadow:inset 0 0 0 .5px var(--line)}
.seg a{padding:3px 10px;border-radius:6px;color:var(--muted);font-size:12.5px}
.seg a:hover{color:var(--fg)}
.seg a.on{background:color-mix(in srgb,var(--fg) 14%,transparent);color:var(--fg);box-shadow:inset 0 .5px 0 rgba(255,255,255,.08),0 1px 2px rgba(0,0,0,.25)}
.btn{display:inline-flex;align-items:center;gap:6px;padding:3px 10px;border-radius:6px;background:color-mix(in srgb,var(--fg) 6%,transparent);color:var(--fg-2);font-size:12.5px}
.btn:hover{background:color-mix(in srgb,var(--fg) 10%,transparent);color:var(--fg)}
details.menu{position:relative}
details.menu summary{list-style:none;cursor:pointer}
details.menu summary::-webkit-details-marker{display:none}
details.menu .pop{position:absolute;z-index:5;right:0;top:calc(100% + 4px);min-width:220px;max-height:360px;overflow:auto;padding:4px;border-radius:10px;background:var(--card);box-shadow:0 12px 32px rgba(0,0,0,.35),0 0 0 .5px var(--line)}
details.menu .pop a{display:flex;justify-content:space-between;gap:12px;padding:5px 8px;border-radius:6px;color:var(--fg-2)}
details.menu .pop a:hover{background:color-mix(in srgb,var(--fg) 7%,transparent);color:var(--fg)}
details.menu .pop a.on{background:var(--accent-soft);color:var(--accent)}
.meta{font-size:12px;color:var(--muted);margin:-4px 0 12px}
.meta b{color:var(--fg-2);font-weight:500}
.chip{display:inline-flex;align-items:center;gap:6px;padding:2px 4px 2px 9px;border-radius:6px;background:var(--accent-soft);color:var(--accent);font-size:12px;margin-left:6px}
.chip a{padding:0 5px;border-radius:4px}
.chip a:hover{background:color-mix(in srgb,var(--accent) 20%,transparent)}
.card{background:var(--card);border-radius:10px;box-shadow:0 0 0 .5px var(--line);margin-bottom:12px}
.pad{padding:12px 14px}
.stats{display:grid;grid-template-columns:repeat(4,1fr)}
.stats>div{padding:12px 14px;border-left:1px solid var(--line)}
.stats>div:first-child{border-left:0}
.stats b{display:block;font-size:22px;font-weight:600;letter-spacing:-.01em;font-variant-numeric:tabular-nums}
.stats .k{font-size:11px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;color:var(--fg-2);margin-top:2px}
.stats .s{font-size:11.5px;color:var(--muted);margin-top:2px}
@media (max-width:640px){.stats{grid-template-columns:repeat(2,1fr)}.stats>div:nth-child(3){border-left:0}.stats>div:nth-child(n+3){border-top:1px solid var(--line)}}
.chart-head{display:flex;justify-content:space-between;font-size:11.5px;color:var(--muted);margin-bottom:6px}
.chart{display:block;width:100%;height:160px}
.chart rect{fill:var(--accent)}
.chart rect.z{fill:var(--line)}
.chart rect:hover{fill:color-mix(in srgb,var(--accent) 75%,var(--fg))}
.chart .grid line{stroke:var(--line-2);stroke-width:1;vector-effect:non-scaling-stroke;stroke-dasharray:3 3}
.axis{display:flex;justify-content:space-between;font-size:11px;color:var(--muted);margin-top:6px}
.sec{display:flex;align-items:baseline;justify-content:space-between;margin:18px 2px 8px;font-size:12px;color:var(--muted)}
.sec h2{margin:0;font-size:12.5px;font-weight:600;color:var(--fg-2)}
table{width:100%;border-collapse:collapse}
th{font-size:11.5px;font-weight:500;color:var(--muted);text-align:left;padding:8px 12px;border-bottom:1px solid var(--line)}
td{padding:7px 12px;border-bottom:1px solid var(--line-2);vertical-align:middle}
tr:last-child td{border-bottom:0}
tbody tr:hover td{background:color-mix(in srgb,var(--fg) 3%,transparent)}
.n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
.name{display:flex;align-items:center;gap:8px}
.name a:hover{color:var(--accent)}
.id{font:11px var(--code);color:var(--muted)}
.dot{width:7px;height:7px;border-radius:50%;flex:none;background:var(--muted);opacity:.5}
.dot.ok{background:var(--green);opacity:1}.dot.stale{background:var(--amber);opacity:1}.dot.via{background:transparent;box-shadow:inset 0 0 0 1.5px var(--muted)}
.tag{font-size:10.5px;padding:0 6px;border-radius:4px;background:color-mix(in srgb,var(--fg) 7%,transparent);color:var(--muted)}
.tag.warn{background:color-mix(in srgb,var(--amber) 18%,transparent);color:var(--amber)}
.share{display:inline-block;width:64px;height:4px;border-radius:2px;background:var(--line-2);vertical-align:middle;margin-left:10px;overflow:hidden}
.share i{display:block;height:100%;background:var(--accent);border-radius:2px}
.grid2{display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:12px}
.grid2 .card{margin:0}
.note{padding:8px 12px;border-radius:8px;margin-bottom:10px;font-size:12.5px;background:var(--accent-soft);color:var(--accent)}
.note.bad{background:color-mix(in srgb,var(--red) 14%,transparent);color:var(--red)}
.empty{padding:28px 0;text-align:center;color:var(--muted)}
.foot{margin-top:16px;font-size:11.5px;color:var(--muted)}
`;

export function renderPage({ q, view, meta, health, status, options, now = Date.now(), notice = "" }) {
  const tz = options.timeZone;
  const days = foldDays(view.buckets, tz);
  const t = view.totals;
  const hmap = new Map(health.map((h) => [h.computer, h]));
  const label = (id) => {
    const h = hmap.get(id);
    return h && h.name ? h.name : id.startsWith("via:") ? id.slice(4) : id.slice(0, 12);
  };
  const tokens = parseTokens(q.tk);
  const tokenCss = Object.keys(tokens).length ? `:root{${Object.entries(tokens).map(([k, v]) => `--${k}:${v}`).join(";")}}` : "";

  const rangeSeg = RANGES.map(([k]) => `<a class="${k === q.range ? "on" : ""}" href="${esc(href(q, { range: k }))}">${k === "all" ? "All" : k}</a>`).join("");
  // Links in a <details> menu, not a form or script: works in a sandboxed frame.
  const machines = health.filter((h) => h.calls > 0 || h.reporting).sort((a, b) => b.calls - a.calls);
  const machineMenu = `<details class="menu"><summary class="btn">${q.computer ? esc(label(q.computer)) : "All machines"} ▾</summary><div class="pop">
<a class="${q.computer ? "" : "on"}" href="${esc(href(q, { computer: "" }))}"><span>All machines</span><span class="muted">${fmtInt(meta.calls)}</span></a>
${machines.map((h) => `<a class="${h.computer === q.computer ? "on" : ""}" href="${esc(href(q, { computer: h.computer }))}"><span>${esc(label(h.computer))}</span><span class="muted">${fmtInt(h.calls)}</span></a>`).join("")}
</div></details>`;

  const own = view.byComputer.filter((r) => !r.computer.startsWith("via:"));
  const colleagues = view.byComputer.filter((r) => r.computer.startsWith("via:"));
  const maxCost = Math.max(0, ...view.byComputer.map((r) => r.cost));
  const colleagueRows = colleagues.map((r) => `<tr><td><div class="name"><span class="dot via"></span><a href="${esc(href(q, { computer: r.computer }))}">${esc(r.computer.slice(4))}</a></div></td>
<td class="n">${fmtInt(r.calls)}</td><td class="n">${fmtTok(r.tokens)}</td><td class="n">${fmtCost(r.cost)}${shareBar(r.cost, maxCost)}</td>
<td class="n muted">${esc(fmtTime(r.first, tz).slice(0, 10))}</td><td class="n" title="${esc(fmtTime(r.last, tz))}">${ago(r.last, now)}</td></tr>`).join("");
  const colCost = colleagues.reduce((a, r) => a + r.cost, 0);
  const machineRows = own.map((r) => {
    const h = hmap.get(r.computer) || {};
    const isVia = r.computer.startsWith("via:");
    let dot = "dot", tag = "";
    if (h.stale) { dot += " stale"; tag = `<span class="tag warn">stale</span>`; }
    else if (h.reporting) dot += " ok";
    else if (isVia) { dot += " via"; tag = `<span class="tag" title="Seen only as a forwarded call through a gateway">via gateway</span>`; }
    else if (!h.self) tag = `<span class="tag" title="Only the last ~90 days arrive through magpie sync until this machine runs the reporter">sync only</span>`;
    const idText = isVia ? "" : r.computer.slice(0, 8);
    return `<tr><td><div class="name"><span class="${dot}"></span><a href="${esc(href(q, { computer: r.computer }))}">${esc(label(r.computer))}</a>${tag}</div></td>
<td class="id">${esc(idText)}</td><td class="n">${fmtInt(r.calls)}</td><td class="n">${fmtTok(r.tokens)}</td><td class="n">${fmtCost(r.cost)}${shareBar(r.cost, maxCost)}</td>
<td class="n muted">${esc(fmtTime(h.firstCall, tz).slice(0, 10))}</td><td class="n" title="${esc(fmtTime(h.lastCall, tz))}">${ago(h.lastCall, now)}</td><td class="n muted" title="${esc(fmtTime(h.lastPush, tz))}">${h.lastPush ? ago(h.lastPush, now) : "—"}</td></tr>`;
  }).join("");

  const breakdown = (rows, key) => {
    const max = Math.max(0, ...rows.map((r) => r.cost));
    return rows.map((r) => `<tr><td>${key === "model" ? `<a href="${esc(href(q, { model: r.name }))}">${esc(r.name || "(none)")}</a>` : esc(r.name || "(none)")}</td><td class="n">${fmtInt(r.calls)}</td><td class="n">${fmtCost(r.cost)}${shareBar(r.cost, max)}</td></tr>`).join("")
      || `<tr><td colspan="3" class="empty">—</td></tr>`;
  };

  const src = Object.fromEntries(meta.sources.map((s) => [s.kind, s]));
  const rawTotal = (src.archive?.n || 0) + (src.feed?.n || 0);
  const staleList = health.filter((h) => h.stale);
  const cacheBase = (t.input || 0) + (t.cacheRead || 0) + (t.cacheWrite || 0);
  const hit = cacheBase ? `${((t.cacheRead / cacheBase) * 100).toFixed(1)}% hit rate` : "—";
  const active = own.length;
  const span = t.first ? `${fmtTime(t.first, tz).slice(0, 10)} → ${fmtTime(t.last, tz).slice(0, 10)}` : "";

  return `<!doctype html><html lang="en"${q.theme ? ` data-theme="${q.theme}"` : ""}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Fleet Usage History</title><style>${STYLE}${tokenCss}</style></head><body>
<div class="top"><nav class="seg" aria-label="Range">${rangeSeg}</nav>${machineMenu}<span class="sp"></span>
<span class="muted" style="font-size:12px">${status.running ? "Syncing…" : `Synced ${esc(ago(status.lastRunAt, now))}`}</span><a class="btn" href="${esc(href(q, { sync: true }))}" title="Sync now">↻ Sync</a>${q.back ? `<a class="btn" href="${esc(settingsHref(q))}" target="_self" title="Change this machine's role, repo and name">⚙ Settings</a>` : ""}</div>
${q.model ? `<div class="meta">Model<span class="chip">${esc(q.model)}<a href="${esc(href(q, { model: "" }))}" title="Clear">×</a></span></div>` : ""}
${notice ? `<div class="note">${esc(notice)}</div>` : ""}
${status.lastError ? `<div class="note bad">Last sync problem: ${esc(status.lastError)}</div>` : ""}
${staleList.length ? `<div class="note bad">No report for over ${esc(options.staleHours)} h: ${staleList.map((h) => esc(label(h.computer))).join(", ")}</div>` : ""}
<div class="card stats">
<div><b>${fmtCost(t.cost)}</b><div class="k">Cost</div><div class="s">list price</div></div>
<div><b>${fmtTok((t.input || 0) + (t.output || 0))}</b><div class="k">Tokens</div><div class="s">in ${fmtTok(t.input)} · out ${fmtTok(t.output)}</div></div>
<div><b>${fmtTok(t.cacheRead)}</b><div class="k">Cache read</div><div class="s">${esc(hit)} · write ${fmtTok(t.cacheWrite)}</div></div>
<div><b>${fmtInt(t.calls)}</b><div class="k">Calls</div><div class="s">${fmtInt(active)} machine${active === 1 ? "" : "s"}${colleagues.length ? ` · ${fmtInt(colleagues.length)} colleague${colleagues.length === 1 ? "" : "s"}` : ""}${span ? ` · ${esc(span)}` : ""}</div></div>
</div>
<div class="card pad">${chart(days)}</div>
<div class="sec"><h2>Machines</h2><span><span class="dot ok" style="display:inline-block"></span> reporting&nbsp;&nbsp;<span class="dot" style="display:inline-block"></span> sync only</span></div>
<div class="card"><table><thead><tr><th>Machine</th><th>ID</th><th class="n">Calls</th><th class="n">Tokens</th><th class="n">Cost</th><th class="n">First call</th><th class="n">Last call</th><th class="n">Last report</th></tr></thead><tbody>${machineRows || `<tr><td colspan="8" class="empty">No data yet.</td></tr>`}</tbody></table></div>
${colleagues.length ? `<div class="sec"><h2>Colleagues</h2><span>Calls other people sent through this gateway · ${fmtCost(colCost)}</span></div>
<div class="card"><table><thead><tr><th>Client host</th><th class="n">Calls</th><th class="n">Tokens</th><th class="n">Cost</th><th class="n">First call</th><th class="n">Last call</th></tr></thead><tbody>${colleagueRows}</tbody></table></div>` : ""}
<div class="grid2">
<div><div class="sec"><h2>By model</h2></div><div class="card"><table><thead><tr><th>Model</th><th class="n">Calls</th><th class="n">Cost</th></tr></thead><tbody>${breakdown(view.byModel, "model")}</tbody></table></div></div>
<div><div class="sec"><h2>By provider</h2></div><div class="card"><table><thead><tr><th>Provider</th><th class="n">Calls</th><th class="n">Cost</th></tr></thead><tbody>${breakdown(view.byProvider, "provider")}</tbody></table></div></div>
</div>
<div class="foot">${fmtInt(rawTotal)} raw rows (archive ${fmtInt(src.archive?.n || 0)} · local feed ${fmtInt(src.feed?.n || 0)} · forwarded copies ${fmtInt((src.archive?.via || 0) + (src.feed?.via || 0))}) → ${fmtInt(meta.calls)} distinct calls · days in ${esc(tz || "host time zone")} · magpie-fleet-history ${esc(VERSION)}</div>
</body></html>`;
}

export function renderError(message) {
  return `<!doctype html><html><head><meta charset="utf-8"><title>Fleet Usage History</title><style>body{font:13px/1.45 -apple-system,BlinkMacSystemFont,system-ui,sans-serif;padding:16px 18px;margin:0}</style></head><body><h1 style="font-size:18px">Fleet Usage History</h1><p>${esc(message)}</p></body></html>`;
}
