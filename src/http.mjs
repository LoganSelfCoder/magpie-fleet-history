// Page service on 127.0.0.1:<port>. magpie's page proxy forwards here with
// Host 127.0.0.1:<port>; anything else is refused.
import { queryHourly, queryMeta, queryRequests, querySessions, queryView } from "./store.mjs";
import { esc, HEAT_DAYS, machineHealth, PAGE_SIZE, pageLang, parseQuery, rangeBounds, renderError, renderPage, settingsHref } from "./render.mjs";
import { translator } from "./i18n.mjs";
import { redact, VERSION } from "./config.mjs";

const CSP = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'";

function html(body, status = 200) {
  return new Response(body, {
    status,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "content-security-policy": CSP,
      "x-content-type-options": "nosniff",
      "referrer-policy": "no-referrer",
    },
  });
}

export function allowedHost(host, port) {
  return host === `127.0.0.1:${port}` || host === `localhost:${port}` || host === `[::1]:${port}`;
}

export function handle(engine, req, port, now = Date.now()) {
  const url = new URL(req.url);
  if (!allowedHost(req.headers.get("host") || "", port)) return new Response("forbidden", { status: 403 });
  if (req.method !== "GET" && req.method !== "HEAD") return new Response("method not allowed", { status: 405 });
  const p = url.pathname.replace(/\/+$/, "");

  if (p.endsWith("/healthz")) {
    const s = engine.status();
    const body = JSON.stringify({ ok: !s.lastError, version: VERSION, role: engine.options.role, computer: engine.identity.id, ...s }, null, 1);
    return new Response(redact(body), { headers: { "content-type": "application/json", "cache-control": "no-store" } });
  }

  if (url.searchParams.get("sync") === "1") {
    engine.trigger("page");
    // Drop ?sync so a reload does not trigger again.
    url.searchParams.delete("sync");
    const qs = url.searchParams.toString();
    // Query-only relative Location: stays on whatever path the proxy put the page at.
    return new Response(null, { status: 303, headers: { location: `?${qs}`, "cache-control": "no-store" } });
  }

  let lang = "en";
  try {
    const s = engine.status();
    const q = parseQuery(url.searchParams);
    lang = pageLang(q, engine.options);
    const t = translator(lang);
    const db = engine.store();
    if (!db) return html(renderReporterOnly(engine, s, q, lang));
    const { since, until } = rangeBounds(q, engine.options.timeZone, now);
    const base = { since, until, computer: q.computer, model: q.model, agent: q.agent };
    const view = queryView(db, base);
    const meta = queryMeta(db);
    let extra = null;
    if (q.view === "requests") extra = queryRequests(db, { ...base, search: q.search }, { limit: PAGE_SIZE.requests, offset: q.page * PAGE_SIZE.requests });
    else if (q.view === "sessions") extra = querySessions(db, base, { sort: q.sort, limit: PAGE_SIZE.sessions, offset: q.page * PAGE_SIZE.sessions });
    const health = machineHealth(meta, { staleHours: engine.options.staleHours, now, selfId: engine.identity.id });
    const notice = !meta.calls && !s.lastRunAt ? t("firstSync") : "";
    // The daily heatmap always covers the last 53 weeks, whatever the range.
    const hours = q.view === "sessions" ? null : queryHourly(db, { since: now - (HEAT_DAYS + 9) * 86400000, computer: q.computer, model: q.model, agent: q.agent });
    return html(renderPage({ q, view, meta, health, status: s, options: engine.options, now, notice, extra, hours }));
  } catch (e) {
    return html(renderError(translator(lang)("pageFailed", { e: redact(e && e.message) }), lang), 500);
  }
}

function renderReporterOnly(engine, s, q, lang) {
  const t = translator(lang);
  const T = (k, v) => esc(t(k, v));
  const r = s.reporter || {};
  const cred = engine.credentials();
  const qs = new URLSearchParams();
  if (q.theme) qs.set("theme", q.theme);
  if (q.back) qs.set("back", q.back);
  if (q.lang) qs.set("lang", q.lang);
  const again = qs.toString();
  qs.set("sync", "1");
  const tokenRow = cred.present
    ? T("found")
    : `<span class="bad">${T("missing")}</span>: ${t("tokenHow", { json: `<code>{"githubToken": "…"}</code>`, file: `<code>${esc(cred.file)}</code>`, again: `<a href="?${esc(again)}">${T("checkAgain")}</a>` })}`;
  return `<!doctype html><html lang="${esc(lang)}"><head><meta charset="utf-8"><title>${T("title")}</title>
<style>:root{color-scheme:light dark}body{font:14px/1.5 system-ui,sans-serif;padding:16px 20px;margin:0}td{padding:3px 12px 3px 0}.bad{color:#d70015}
.top{display:flex;align-items:center;gap:8px;margin:0 0 8px}.top h1{font-size:18px;margin:0;flex:1}
.btn{display:inline-flex;align-items:center;gap:6px;padding:3px 10px;border-radius:6px;background:color-mix(in srgb,CanvasText 6%,transparent);color:inherit;font-size:12.5px;text-decoration:none}
.btn:hover{background:color-mix(in srgb,CanvasText 12%,transparent)}</style></head><body>
<div class="top"><h1>${T("repTitle")}</h1><a class="btn" href="?${esc(qs.toString())}" title="${T("syncTitle")}">↻ ${T("sync")}</a>${q.back ? `<a class="btn" href="${esc(settingsHref(q))}" target="_self" title="${T("settingsTitle")}">⚙ ${T("settings")}</a>` : ""}</div>
<p>${T("repIntro")}</p>
<table>
<tr><td>${T("repMachine")}</td><td>${esc(engine.identity.name)} (${esc(engine.identity.id)})</td></tr>
<tr><td>${T("repRows")}</td><td>${T("repRowsVal", { rows: r.rows ?? 0, days: r.days ?? 0, first: r.firstCall || "—" })}</td></tr>
<tr><td>${T("repDirty")}</td><td>${esc(r.dirtyDays ?? 0)}</td></tr>
<tr><td>${T("repLastPush")}</td><td>${esc(r.lastPushAt || "—")}</td></tr>
<tr><td>${T("repRole")}</td><td>${T("repRoleVal", { role: engine.options.role, since: engine.role?.since || "—" })}</td></tr>
<tr><td>${T("repRepo")}</td><td>${engine.options.repo ? esc(engine.options.repo) : T("repRepoNone")}</td></tr>
<tr><td>${T("repToken")}</td><td>${tokenRow}</td></tr>
</table>
${s.lastError ? `<p class="bad">${T("lastProblemRep", { e: s.lastError })}</p>` : ""}
</body></html>`;
}

export function startHttp(engine, port) {
  return Bun.serve({
    hostname: "127.0.0.1",
    port,
    fetch: (req) => handle(engine, req, port),
    error: () => html(renderError("Internal error"), 500),
  });
}
