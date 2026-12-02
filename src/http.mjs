// Page service on 127.0.0.1:<port>. magpie's page proxy forwards here with
// Host 127.0.0.1:<port>; anything else is refused.
import { queryMeta, queryView } from "./store.mjs";
import { esc, machineHealth, parseQuery, renderError, renderPage, settingsHref, sinceFor } from "./render.mjs";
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

  try {
    const s = engine.status();
    const db = engine.store();
    const q = parseQuery(url.searchParams);
    if (!db) return html(renderReporterOnly(engine, s, q));
    const view = queryView(db, { since: sinceFor(q.range, now), computer: q.computer, model: q.model });
    const meta = queryMeta(db);
    const health = machineHealth(meta, { staleHours: engine.options.staleHours, now, selfId: engine.identity.id });
    const notice = !meta.calls && !s.lastRunAt ? "First sync is running; reload in a minute." : "";
    return html(renderPage({ q, view, meta, health, status: s, options: engine.options, now, notice }));
  } catch (e) {
    return html(renderError(`Page failed: ${redact(e && e.message)}`), 500);
  }
}

function renderReporterOnly(engine, s, q) {
  const r = s.reporter || {};
  const cred = engine.credentials();
  const qs = new URLSearchParams();
  if (q.theme) qs.set("theme", q.theme);
  if (q.back) qs.set("back", q.back);
  qs.set("sync", "1");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Fleet Usage History</title>
<style>:root{color-scheme:light dark}body{font:14px/1.5 system-ui,sans-serif;padding:16px 20px;margin:0}td{padding:3px 12px 3px 0}.bad{color:#d70015}
.top{display:flex;align-items:center;gap:8px;margin:0 0 8px}.top h1{font-size:18px;margin:0;flex:1}
.btn{display:inline-flex;align-items:center;gap:6px;padding:3px 10px;border-radius:6px;background:color-mix(in srgb,CanvasText 6%,transparent);color:inherit;font-size:12.5px;text-decoration:none}
.btn:hover{background:color-mix(in srgb,CanvasText 12%,transparent)}</style></head><body>
<div class="top"><h1>Fleet Usage History · reporter</h1><a class="btn" href="?${esc(qs.toString())}" title="Sync now">↻ Sync</a>${q.back ? `<a class="btn" href="${esc(settingsHref(q))}" target="_self" title="Change this machine's role, repo and name">⚙ Settings</a>` : ""}</div>
<p>This machine sends its usage to the archive repo. The dashboard is on the machine running the aggregator role.</p>
<table>
<tr><td>Machine</td><td>${esc(engine.identity.name)} (${esc(engine.identity.id)})</td></tr>
<tr><td>Rows kept</td><td>${esc(r.rows ?? 0)} over ${esc(r.days ?? 0)} days, first ${esc(r.firstCall || "—")}</td></tr>
<tr><td>Days waiting to push</td><td>${esc(r.dirtyDays ?? 0)}</td></tr>
<tr><td>Last push</td><td>${esc(r.lastPushAt || "—")}</td></tr>
<tr><td>Role</td><td>${esc(engine.options.role)} since ${esc(engine.role?.since || "—")}</td></tr>
<tr><td>Repo</td><td>${engine.options.repo ? esc(engine.options.repo) : "not set (local only)"}</td></tr>
<tr><td>GitHub token</td><td>${cred.present ? "found" : `<span class="bad">missing</span>: write <code>{"githubToken": "…"}</code> to <code>${esc(cred.file)}</code>, then <a href="">check again</a>`}</td></tr>
</table>
${s.lastError ? `<p class="bad">Last problem: ${esc(s.lastError)}</p>` : ""}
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
