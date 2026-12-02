// Server-rendered page. Behind an access proxy the page frame cannot fetch()
// and module scripts are unsafe, so everything is rendered here: inline CSS,
// inline SVG, and plain links / GET forms for every interaction. No script needed.
import { VERSION } from "./config.mjs";
import { pickLang, translator } from "./i18n.mjs";

// [key, days back]; "today" starts at local midnight, "custom" uses ?from=&to= (local dates).
export const RANGES = [
  ["today", null], ["24h", 1], ["7d", 7], ["30d", 30], ["90d", 90], ["1y", 365], ["all", null], ["custom", null],
];
const HOURLY = new Set(["today", "24h"]);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const validDate = (s) => DATE_RE.test(s || "") && Number.isFinite(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().startsWith(s);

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
  let range = RANGES.some(([k]) => k === params.get("range")) ? params.get("range") : "30d";
  let from = validDate(params.get("from")) ? params.get("from") : "";
  let to = validDate(params.get("to")) ? params.get("to") : "";
  if (range !== "custom") from = to = "";
  else if (!from && !to) range = "30d";
  else if (from && to && from > to) [from, to] = [to, from];
  const computer = /^[a-z0-9:._-]{1,80}$/i.test(params.get("m") || "") ? params.get("m") : "";
  const model = (params.get("model") || "").slice(0, 200);
  const theme = ["dark", "light"].includes(params.get("theme")) ? params.get("theme") : "";
  return { range, from, to, computer, model, theme, tk: serializeTokens(parseTokens(params.get("tk"))), back: parseBack(params.get("back")), lang: pickLang(params.get("lang")) };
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

/** Offset of timeZone from UTC at ms, in ms (host zone when timeZone is empty). */
function zoneOffset(ms, timeZone) {
  const f = new Intl.DateTimeFormat("en-US", { timeZone: timeZone || undefined, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const p = Object.fromEntries(f.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second) - Math.floor(ms / 1000) * 1000;
}

/** UTC ms of local midnight starting day "YYYY-MM-DD" in timeZone. */
export function zonedMidnight(day, timeZone) {
  const guess = Date.parse(`${day}T00:00:00Z`);
  let t = guess - zoneOffset(guess, timeZone);
  t = guess - zoneOffset(t, timeZone); // settle across a DST change
  return t;
}

const nextDay = (day) => new Date(Date.parse(`${day}T00:00:00Z`) + 86400000).toISOString().slice(0, 10);

/** { since, until } in ms for the query's range (null = open end). */
export function rangeBounds(q, timeZone, now = Date.now()) {
  if (q.range === "today") return { since: zonedMidnight(dayKeyFn(timeZone)(now), timeZone), until: null };
  if (q.range === "custom") {
    return { since: q.from ? zonedMidnight(q.from, timeZone) : null, until: q.to ? zonedMidnight(nextDay(q.to), timeZone) : null };
  }
  const days = RANGES.find(([k]) => k === q.range)?.[1];
  return { since: days == null ? null : now - days * 86400000, until: null };
}

/** Kept for callers that only know a range key. */
export function sinceFor(range, now = Date.now(), timeZone = "") {
  return rangeBounds({ range }, timeZone, now).since;
}

/** Page language: the "language" option if set, else magpie's (?lang=), else English. */
export const pageLang = (q, options = {}) => pickLang(options.language) || q.lang || "en";

function href(q, patch = {}) {
  const p = new URLSearchParams();
  const m = { ...q, ...patch };
  if (m.range && m.range !== "30d") p.set("range", m.range);
  if (m.range === "custom") {
    if (m.from) p.set("from", m.from);
    if (m.to) p.set("to", m.to);
  }
  if (m.computer) p.set("m", m.computer);
  if (m.model) p.set("model", m.model);
  if (m.theme) p.set("theme", m.theme);
  if (m.tk) p.set("tk", m.tk);
  if (m.back) p.set("back", m.back);
  if (m.lang) p.set("lang", m.lang);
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

/** One slot per hour from since to now, labelled in timeZone (for "today" and "24h"). */
export function foldHours(buckets, since, now, timeZone) {
  const H = 3600000;
  const start = Math.floor(since / H) * H;
  const n = Math.max(1, Math.min(48, Math.floor((now - start) / H) + 1));
  const lab = new Intl.DateTimeFormat("en-GB", { timeZone: timeZone || undefined, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const day = dayKeyFn(timeZone);
  const slots = Array.from({ length: n }, (_, i) => ({ t: start + i * H, calls: 0, cost: 0 }));
  for (const b of buckets) {
    const i = Math.floor((Number(b.b) * 900000 - start) / H);
    if (i >= 0 && i < n) { slots[i].calls += Number(b.calls) || 0; slots[i].cost += Number(b.cost) || 0; }
  }
  return slots.map((x) => ({ label: lab.format(new Date(x.t)), tip: `${day(x.t)} ${lab.format(new Date(x.t))}`, calls: x.calls, cost: x.cost }));
}

function chart(slots, t, title) {
  if (!slots.length) return `<div class="empty">${esc(t("noCalls"))}</div>`;
  const W = 1000, H = 160;
  const max = niceMax(Math.max(...slots.map((d) => d.cost)));
  const slot = W / slots.length;
  const gap = slot > 6 ? Math.min(slot * 0.22, 6) : slot > 2 ? 1 : 0;
  const bw = Math.max(0.8, slot - gap);
  const r = Math.min(3, bw / 2);
  const bars = slots.map((d, i) => {
    const h = d.cost > 0 ? Math.max(2, (d.cost / max) * H) : 0;
    const x = i * slot + gap / 2;
    const tip = `<title>${esc(d.tip)} · ${fmtCost(d.cost)} · ${esc(t("callsN", { n: fmtInt(d.calls) }))}</title>`;
    if (!h) return `<rect class="z" x="${x.toFixed(1)}" y="${H - 1}" width="${bw.toFixed(1)}" height="1">${tip}</rect>`;
    return `<rect x="${x.toFixed(1)}" y="${(H - h).toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="${r.toFixed(1)}">${tip}</rect>`;
  }).join("");
  const grid = [0.5, 1].map((f) => `<line x1="0" x2="${W}" y1="${(H - f * H).toFixed(1)}" y2="${(H - f * H).toFixed(1)}"/>`).join("");
  return `<div class="chart-head"><span>${esc(title)}</span><span>${fmtCost(max)}</span></div>
<svg class="chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${esc(title)}"><g class="grid">${grid}</g>${bars}</svg>
<div class="axis"><span>${esc(slots[0].label)}</span><span>${esc(slots[Math.floor(slots.length / 2)].label)}</span><span>${esc(slots[slots.length - 1].label)}</span></div>`;
}

function ago(ms, now, t) {
  if (!ms) return "—";
  const s = Math.max(0, (now - ms) / 1000);
  if (s < 90) return t("justNow");
  if (s < 5400) return t("minAgo", { n: Math.round(s / 60) });
  if (s < 172800) return t("hAgo", { n: Math.round(s / 3600) });
  return t("dAgo", { n: Math.round(s / 86400) });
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
.seg details.menu summary{padding:3px 10px;border-radius:6px;color:var(--muted);font-size:12.5px}
.seg details.menu summary:hover{color:var(--fg)}
.seg details.menu.on summary{background:color-mix(in srgb,var(--fg) 14%,transparent);color:var(--fg)}
details.menu form.pop{left:0;right:auto;display:grid;grid-template-columns:auto 1fr;gap:8px 10px;align-items:center;padding:10px 12px;min-width:240px;font-size:12.5px;color:var(--fg-2)}
form.pop input[type=date]{font:inherit;color:var(--fg);background:var(--bg);border:1px solid var(--line);border-radius:6px;padding:3px 6px}
form.pop button{grid-column:1/-1;justify-self:end;font:inherit;border:0;border-radius:6px;padding:4px 12px;background:var(--accent);color:var(--accent-fg);cursor:pointer}
`;

export function renderPage({ q, view, meta, health, status, options, now = Date.now(), notice = "" }) {
  const lang = pageLang(q, options);
  const t = translator(lang);
  const T = (k, v) => esc(t(k, v));
  q = { ...q, lang: q.lang || "" };
  const tz = options.timeZone;
  const bounds = rangeBounds(q, tz, now);
  const hourly = HOURLY.has(q.range);
  const slots = hourly
    ? foldHours(view.buckets, bounds.since, now, tz)
    : fillDays(foldDays(view.buckets, tz)).map((d) => ({ label: d.day, tip: d.day, calls: d.calls, cost: d.cost }));
  const tot = view.totals;
  const hmap = new Map(health.map((h) => [h.computer, h]));
  const label = (id) => {
    const h = hmap.get(id);
    return h && h.name ? h.name : id.startsWith("via:") ? id.slice(4) : id.slice(0, 12);
  };
  const tokens = parseTokens(q.tk);
  const tokenCss = Object.keys(tokens).length ? `:root{${Object.entries(tokens).map(([k, v]) => `--${k}:${v}`).join(";")}}` : "";

  // Custom range: a GET form in a <details> popover; the other params ride along as hidden fields.
  const keep = new URLSearchParams(href(q, { range: "custom", from: "", to: "" }).slice(1));
  keep.delete("range");
  const hidden = [...keep].map(([k, v]) => `<input type="hidden" name="${esc(k)}" value="${esc(v)}">`).join("");
  const today = dayKeyFn(tz)(now);
  const customLabel = q.range === "custom" ? `${q.from || "…"} → ${q.to || "…"}` : t("range.custom");
  const custom = `<details class="menu${q.range === "custom" ? " on" : ""}"><summary>▦ ${esc(customLabel)}</summary><form class="pop" method="get" action="">${hidden}<input type="hidden" name="range" value="custom">
<label for="r-from">${T("from")}</label><input id="r-from" type="date" name="from" value="${esc(q.from)}" max="${esc(today)}">
<label for="r-to">${T("to")}</label><input id="r-to" type="date" name="to" value="${esc(q.to || today)}" max="${esc(today)}">
<button type="submit">${T("apply")}</button></form></details>`;
  const rangeSeg = RANGES.filter(([k]) => k !== "custom").map(([k]) => `<a class="${k === q.range ? "on" : ""}" href="${esc(href(q, { range: k }))}">${T(`range.${k}`)}</a>`).join("") + custom;
  // Links in a <details> menu, not a form or script: works in a sandboxed frame.
  const machines = health.filter((h) => h.calls > 0 || h.reporting).sort((a, b) => b.calls - a.calls);
  const machineMenu = `<details class="menu"><summary class="btn">${q.computer ? esc(label(q.computer)) : T("allMachines")} ▾</summary><div class="pop">
<a class="${q.computer ? "" : "on"}" href="${esc(href(q, { computer: "" }))}"><span>${T("allMachines")}</span><span class="muted">${fmtInt(meta.calls)}</span></a>
${machines.map((h) => `<a class="${h.computer === q.computer ? "on" : ""}" href="${esc(href(q, { computer: h.computer }))}"><span>${esc(label(h.computer))}</span><span class="muted">${fmtInt(h.calls)}</span></a>`).join("")}
</div></details>`;

  const own = view.byComputer.filter((r) => !r.computer.startsWith("via:"));
  const colleagues = view.byComputer.filter((r) => r.computer.startsWith("via:"));
  const maxCost = Math.max(0, ...view.byComputer.map((r) => r.cost));
  const colleagueRows = colleagues.map((r) => `<tr><td><div class="name"><span class="dot via"></span><a href="${esc(href(q, { computer: r.computer }))}">${esc(r.computer.slice(4))}</a></div></td>
<td class="n">${fmtInt(r.calls)}</td><td class="n">${fmtTok(r.tokens)}</td><td class="n">${fmtCost(r.cost)}${shareBar(r.cost, maxCost)}</td>
<td class="n muted">${esc(fmtTime(r.first, tz).slice(0, 10))}</td><td class="n" title="${esc(fmtTime(r.last, tz))}">${esc(ago(r.last, now, t))}</td></tr>`).join("");
  const colCost = colleagues.reduce((a, r) => a + r.cost, 0);
  const machineRows = own.map((r) => {
    const h = hmap.get(r.computer) || {};
    const isVia = r.computer.startsWith("via:");
    let dot = "dot", tag = "";
    if (h.stale) { dot += " stale"; tag = `<span class="tag warn">${T("stale")}</span>`; }
    else if (h.reporting) dot += " ok";
    else if (isVia) { dot += " via"; tag = `<span class="tag" title="${T("viaGatewayTip")}">${T("viaGateway")}</span>`; }
    else if (!h.self) tag = `<span class="tag" title="${T("syncOnlyTip")}">${T("syncOnly")}</span>`;
    const idText = isVia ? "" : r.computer.slice(0, 8);
    return `<tr><td><div class="name"><span class="${dot}"></span><a href="${esc(href(q, { computer: r.computer }))}">${esc(label(r.computer))}</a>${tag}</div></td>
<td class="id">${esc(idText)}</td><td class="n">${fmtInt(r.calls)}</td><td class="n">${fmtTok(r.tokens)}</td><td class="n">${fmtCost(r.cost)}${shareBar(r.cost, maxCost)}</td>
<td class="n muted">${esc(fmtTime(h.firstCall, tz).slice(0, 10))}</td><td class="n" title="${esc(fmtTime(h.lastCall, tz))}">${esc(ago(h.lastCall, now, t))}</td><td class="n muted" title="${esc(fmtTime(h.lastPush, tz))}">${h.lastPush ? esc(ago(h.lastPush, now, t)) : "—"}</td></tr>`;
  }).join("");

  const breakdown = (rows, key) => {
    const max = Math.max(0, ...rows.map((r) => r.cost));
    return rows.map((r) => `<tr><td>${key === "model" ? `<a href="${esc(href(q, { model: r.name }))}">${esc(r.name || t("none"))}</a>` : esc(r.name || t("none"))}</td><td class="n">${fmtInt(r.calls)}</td><td class="n">${fmtCost(r.cost)}${shareBar(r.cost, max)}</td></tr>`).join("")
      || `<tr><td colspan="3" class="empty">—</td></tr>`;
  };

  const src = Object.fromEntries(meta.sources.map((s) => [s.kind, s]));
  const rawTotal = (src.archive?.n || 0) + (src.feed?.n || 0);
  const staleList = health.filter((h) => h.stale);
  const cacheBase = (tot.input || 0) + (tot.cacheRead || 0) + (tot.cacheWrite || 0);
  const hit = cacheBase ? t("hitRate", { p: ((tot.cacheRead / cacheBase) * 100).toFixed(1) }) : "—";
  const active = own.length;
  const span = tot.first ? `${fmtTime(tot.first, tz).slice(0, 10)} → ${fmtTime(tot.last, tz).slice(0, 10)}` : "";
  const machinesText = active === 1 ? t("machines1") : t("machinesN", { n: fmtInt(active) });
  const colText = colleagues.length ? ` · ${colleagues.length === 1 ? t("colleagues1") : t("colleaguesN", { n: fmtInt(colleagues.length) })}` : "";

  return `<!doctype html><html lang="${esc(lang)}"${q.theme ? ` data-theme="${q.theme}"` : ""}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${T("title")}</title><style>${STYLE}${tokenCss}</style></head><body>
<div class="top"><nav class="seg" aria-label="Range">${rangeSeg}</nav>${machineMenu}<span class="sp"></span>
<span class="muted" style="font-size:12px">${status.running ? T("syncing") : T("synced", { ago: ago(status.lastRunAt, now, t) })}</span><a class="btn" href="${esc(href(q, { sync: true }))}" title="${T("syncTitle")}">↻ ${T("sync")}</a>${q.back ? `<a class="btn" href="${esc(settingsHref(q))}" target="_self" title="${T("settingsTitle")}">⚙ ${T("settings")}</a>` : ""}</div>
${q.model ? `<div class="meta">${T("model")}<span class="chip">${esc(q.model)}<a href="${esc(href(q, { model: "" }))}" title="${T("clear")}">×</a></span></div>` : ""}
${notice ? `<div class="note">${esc(notice)}</div>` : ""}
${status.lastError ? `<div class="note bad">${T("lastProblem", { e: status.lastError })}</div>` : ""}
${staleList.length ? `<div class="note bad">${T("staleNote", { h: options.staleHours, list: staleList.map((h) => label(h.computer)).join(", ") })}</div>` : ""}
<div class="card stats">
<div><b>${fmtCost(tot.cost)}</b><div class="k">${T("cost")}</div><div class="s">${T("listPrice")}</div></div>
<div><b>${fmtTok((tot.input || 0) + (tot.output || 0))}</b><div class="k">${T("tokens")}</div><div class="s">${T("inOut", { i: fmtTok(tot.input), o: fmtTok(tot.output) })}</div></div>
<div><b>${fmtTok(tot.cacheRead)}</b><div class="k">${T("cacheRead")}</div><div class="s">${esc(hit)} · ${T("write", { w: fmtTok(tot.cacheWrite) })}</div></div>
<div><b>${fmtInt(tot.calls)}</b><div class="k">${T("calls")}</div><div class="s">${esc(machinesText + colText)}${span ? ` · ${esc(span)}` : ""}</div></div>
</div>
<div class="card pad">${chart(slots, t, t(hourly ? "perHour" : "perDay"))}</div>
<div class="sec"><h2>${T("machines")}</h2><span><span class="dot ok" style="display:inline-block"></span> ${T("reporting")}&nbsp;&nbsp;<span class="dot" style="display:inline-block"></span> ${T("syncOnly")}</span></div>
<div class="card"><table><thead><tr><th>${T("thMachine")}</th><th>${T("thId")}</th><th class="n">${T("thCalls")}</th><th class="n">${T("thTokens")}</th><th class="n">${T("thCost")}</th><th class="n">${T("thFirst")}</th><th class="n">${T("thLast")}</th><th class="n">${T("thReport")}</th></tr></thead><tbody>${machineRows || `<tr><td colspan="8" class="empty">${T("noData")}</td></tr>`}</tbody></table></div>
${colleagues.length ? `<div class="sec"><h2>${T("colleaguesH")}</h2><span>${T("colleaguesSub", { c: fmtCost(colCost) })}</span></div>
<div class="card"><table><thead><tr><th>${T("clientHost")}</th><th class="n">${T("thCalls")}</th><th class="n">${T("thTokens")}</th><th class="n">${T("thCost")}</th><th class="n">${T("thFirst")}</th><th class="n">${T("thLast")}</th></tr></thead><tbody>${colleagueRows}</tbody></table></div>` : ""}
<div class="grid2">
<div><div class="sec"><h2>${T("byModel")}</h2></div><div class="card"><table><thead><tr><th>${T("model")}</th><th class="n">${T("thCalls")}</th><th class="n">${T("thCost")}</th></tr></thead><tbody>${breakdown(view.byModel, "model")}</tbody></table></div></div>
<div><div class="sec"><h2>${T("byProvider")}</h2></div><div class="card"><table><thead><tr><th>${T("provider")}</th><th class="n">${T("thCalls")}</th><th class="n">${T("thCost")}</th></tr></thead><tbody>${breakdown(view.byProvider, "provider")}</tbody></table></div></div>
</div>
<div class="foot">${T("foot", { raw: fmtInt(rawTotal), a: fmtInt(src.archive?.n || 0), f: fmtInt(src.feed?.n || 0), v: fmtInt((src.archive?.via || 0) + (src.feed?.via || 0)), calls: fmtInt(meta.calls), tz: tz || t("hostTz"), ver: VERSION })}</div>
</body></html>`;
}

export function renderError(message, lang = "en") {
  const t = translator(lang);
  return `<!doctype html><html lang="${esc(lang)}"><head><meta charset="utf-8"><title>${esc(t("title"))}</title><style>body{font:13px/1.45 -apple-system,BlinkMacSystemFont,system-ui,sans-serif;padding:16px 18px;margin:0}</style></head><body><h1 style="font-size:18px">${esc(t("title"))}</h1><p>${esc(message)}</p></body></html>`;
}
