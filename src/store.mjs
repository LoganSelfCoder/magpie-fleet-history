// Aggregator store (bun:sqlite): raw rows per source, and `calls`, one row per real call.
//
// Sources: "archive:<computerId>" (rows a reporter pushed to the archive repo) and
// "feed:<computerId>" (this magpie's own ledger plus the rows magpie's sync brought in).
// The same call shows up under different row ids in each source, and a gateway
// that forwarded a call for another machine logs its own copy with `via` set.
// Dedup key: response_id, else rid, else a signature of the origin row. A via
// copy without either is not counted (it is a forwarded duplicate).
import path from "node:path";
import { Database } from "bun:sqlite";
import { ensureDir } from "./config.mjs";

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const str = (v) => (v == null ? "" : String(v));

export function openStore(dataDir) {
  ensureDir(dataDir);
  const db = new Database(path.join(dataDir, "archive.db"), { create: true });
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS raw(
      source TEXT NOT NULL, row_id TEXT NOT NULL, file TEXT, computer TEXT NOT NULL,
      via TEXT NOT NULL DEFAULT '', response_id TEXT NOT NULL DEFAULT '', rid TEXT NOT NULL DEFAULT '',
      ts INTEGER, provider TEXT, model TEXT, agent TEXT, status TEXT,
      in_tok INTEGER, out_tok INTEGER, cache_read INTEGER, cache_write INTEGER, cost REAL,
      json TEXT NOT NULL, PRIMARY KEY(source, row_id));
    CREATE INDEX IF NOT EXISTS raw_file ON raw(source, file);
    CREATE TABLE IF NOT EXISTS files(path TEXT PRIMARY KEY, sha TEXT, rows INTEGER, imported_at TEXT);
    CREATE TABLE IF NOT EXISTS devices(computer TEXT PRIMARY KEY, name TEXT, meta TEXT);
    CREATE TABLE IF NOT EXISTS kv(k TEXT PRIMARY KEY, v TEXT);
    CREATE TABLE IF NOT EXISTS calls(
      key TEXT PRIMARY KEY, computer TEXT, ts INTEGER, provider TEXT, model TEXT, agent TEXT, status TEXT,
      in_tok INTEGER, out_tok INTEGER, cache_read INTEGER, cache_write INTEGER, cost REAL,
      copies INTEGER, source TEXT);
    CREATE INDEX IF NOT EXISTS calls_ts ON calls(ts);`);
  return db;
}

export const kvGet = (db, k) => db.query("SELECT v FROM kv WHERE k=?").get(k)?.v ?? null;
export const kvSet = (db, k, v) => db.query("INSERT INTO kv(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").run(k, v == null ? null : String(v));

function rowValues(source, file, computer, r) {
  return [
    source, r.id, file, computer, str(r.via), str(r.response_id), str(r.rid),
    Number.isFinite(Date.parse(r.t)) ? Date.parse(r.t) : null,
    str(r.provider), str(r.model), str(r.agent), str(r.status),
    num(r.in), num(r.out), num(r.cache_read), num(r.cache_write), num(r.cost),
    JSON.stringify(r),
  ];
}

const UPSERT = `INSERT INTO raw(source,row_id,file,computer,via,response_id,rid,ts,provider,model,agent,status,in_tok,out_tok,cache_read,cache_write,cost,json)
  VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
  ON CONFLICT(source,row_id) DO UPDATE SET file=excluded.file, computer=excluded.computer, via=excluded.via,
  response_id=excluded.response_id, rid=excluded.rid, ts=excluded.ts, provider=excluded.provider, model=excluded.model,
  agent=excluded.agent, status=excluded.status, in_tok=excluded.in_tok, out_tok=excluded.out_tok,
  cache_read=excluded.cache_read, cache_write=excluded.cache_write, cost=excluded.cost, json=excluded.json`;

/** Replace every row of one archive file with its new content. */
export function importArchiveFile(db, { computer, path: file, sha, rows }) {
  const source = `archive:${computer}`;
  db.transaction(() => {
    db.query("DELETE FROM raw WHERE source=? AND file=?").run(source, file);
    const up = db.query(UPSERT);
    for (const r of rows) if (r && typeof r.id === "string") up.run(...rowValues(source, file, computer, r));
    db.query("INSERT INTO files(path,sha,rows,imported_at) VALUES(?,?,?,?) ON CONFLICT(path) DO UPDATE SET sha=excluded.sha, rows=excluded.rows, imported_at=excluded.imported_at")
      .run(file, sha, rows.length, new Date().toISOString());
  })();
}

/** One page of the local feed: own rows (no `computer`) belong to selfId. Deleted ids are dropped. */
export function importFeedPage(db, { selfId, rows, deleted, cursorKey, nextCursor }) {
  db.transaction(() => {
    const up = db.query(UPSERT);
    const dev = db.query("INSERT INTO devices(computer,name) VALUES(?,?) ON CONFLICT(computer) DO UPDATE SET name=COALESCE(devices.name, excluded.name)");
    const seen = new Set();
    for (const r of rows) {
      const computer = str(r.computer).toLowerCase() || selfId;
      up.run(...rowValues(`feed:${computer}`, null, computer, r));
      if (r.computerName && !seen.has(computer)) { dev.run(computer, String(r.computerName)); seen.add(computer); }
    }
    const del = db.query("DELETE FROM raw WHERE source LIKE 'feed:%' AND row_id=?");
    for (const id of deleted) del.run(id);
    kvSet(db, cursorKey, nextCursor);
  })();
}

export function upsertDevice(db, computer, name, meta) {
  db.query("INSERT INTO devices(computer,name,meta) VALUES(?,?,?) ON CONFLICT(computer) DO UPDATE SET name=COALESCE(excluded.name, devices.name), meta=COALESCE(excluded.meta, devices.meta)")
    .run(computer, name || null, meta ? JSON.stringify(meta) : null);
}

/** Rebuild `calls` from `raw`: one row per dedup key, preferring the origin row, then the archive copy. */
/** Lower-case a host name and drop a local-network suffix, so "Box.local" and "box" match. */
export function normHost(h) {
  return String(h || "").trim().toLowerCase().replace(/\.(local|lan|home|localdomain)$/, "");
}

/**
 * Which device a forwarded call's client host belongs to. Later sources win:
 * the device name, then the host name each reporter publishes in its meta.json
 * (and `selfHosts` for this machine), then the `hostAliases` option.
 */
export function hostMap(db, hostAliases = {}, selfHosts = {}) {
  const map = new Map();
  const devices = db.query("SELECT computer, name, meta FROM devices").all();
  const byName = new Map();
  for (const d of devices) {
    if (d.name) { byName.set(d.name.toLowerCase(), d.computer); map.set(normHost(d.name), d.computer); }
  }
  for (const d of devices) {
    const h = d.meta ? safeJson(d.meta)?.hostName : null;
    if (typeof h === "string" && normHost(h)) map.set(normHost(h), d.computer);
  }
  for (const [h, computer] of Object.entries(selfHosts)) if (normHost(h)) map.set(normHost(h), computer);
  for (const [h, name] of Object.entries(hostAliases)) {
    const c = byName.get(String(name).toLowerCase());
    if (c && normHost(h)) map.set(normHost(h), c);
  }
  return map;
}

export function rebuildCalls(db, hostAliases = {}, selfHosts = {}) {
  db.transaction(() => {
    db.exec("CREATE TEMP TABLE IF NOT EXISTS host_map(host TEXT PRIMARY KEY, computer TEXT NOT NULL)");
    db.exec("DELETE FROM host_map");
    const ins = db.query("INSERT OR REPLACE INTO host_map(host,computer) VALUES(?,?)");
    for (const [h, c] of hostMap(db, hostAliases, selfHosts)) for (const s of ["", ".local", ".lan", ".home", ".localdomain"]) ins.run(h + s, c);
    db.exec("DELETE FROM calls");
    db.exec(`INSERT INTO calls(key,computer,ts,provider,model,agent,status,in_tok,out_tok,cache_read,cache_write,cost,copies,source)
      SELECT key,
        CASE WHEN via='' THEN computer
             ELSE COALESCE((SELECT m.computer FROM host_map m WHERE m.host=lower(trim(x.via))), 'via:' || via) END,
        ts, provider, model, agent, status, in_tok, out_tok, cache_read, cache_write, cost, n, source
      FROM (
        SELECT *, ROW_NUMBER() OVER (PARTITION BY key ORDER BY (via='') DESC, (source LIKE 'archive:%') DESC, ts) rn,
               COUNT(*) OVER (PARTITION BY key) n
        FROM (SELECT *, CASE
                WHEN response_id<>'' THEN 'r:' || response_id
                WHEN rid<>'' THEN 'q:' || rid
                WHEN via<>'' THEN NULL
                ELSE 's:' || computer || ':' || COALESCE(ts,'') || ':' || model || ':' || status || ':' || in_tok || ':' || out_tok
              END AS key FROM raw)
        WHERE key IS NOT NULL
      ) x WHERE rn=1`);
  })();
}

// ---------- queries for the page ----------

function where({ since, until, computer, model }) {
  const c = [];
  const p = [];
  if (since != null) { c.push("ts >= ?"); p.push(since); }
  if (until != null) { c.push("ts < ?"); p.push(until); }
  if (computer) { c.push("computer = ?"); p.push(computer); }
  if (model) { c.push("model = ?"); p.push(model); }
  return { sql: c.length ? `WHERE ${c.join(" AND ")}` : "", params: p };
}

export function queryView(db, filter) {
  const w = where(filter);
  const totals = db.query(`SELECT count(*) calls, COALESCE(sum(in_tok),0) input, COALESCE(sum(out_tok),0) output,
    COALESCE(sum(cache_read),0) cacheRead, COALESCE(sum(cache_write),0) cacheWrite, COALESCE(sum(cost),0) cost,
    min(ts) first, max(ts) last FROM calls ${w.sql}`).get(...w.params);
  // 15-minute buckets, folded into local days by the renderer (works for any zone and DST).
  const buckets = db.query(`SELECT ts/900000 b, count(*) calls, COALESCE(sum(cost),0) cost FROM calls ${w.sql} GROUP BY b`).all(...w.params);
  const byComputer = db.query(`SELECT computer, count(*) calls, COALESCE(sum(cost),0) cost, COALESCE(sum(in_tok+out_tok+cache_read+cache_write),0) tokens,
    min(ts) first, max(ts) last FROM calls ${w.sql} GROUP BY computer ORDER BY cost DESC, calls DESC`).all(...w.params);
  const byModel = db.query(`SELECT model name, count(*) calls, COALESCE(sum(cost),0) cost FROM calls ${w.sql} GROUP BY model ORDER BY cost DESC, calls DESC LIMIT 40`).all(...w.params);
  const byProvider = db.query(`SELECT provider name, count(*) calls, COALESCE(sum(cost),0) cost FROM calls ${w.sql} GROUP BY provider ORDER BY cost DESC, calls DESC LIMIT 40`).all(...w.params);
  return { totals, buckets, byComputer, byModel, byProvider };
}

export function queryMeta(db) {
  const devices = db.query("SELECT computer, name, meta FROM devices").all().map((d) => ({ ...d, meta: d.meta ? safeJson(d.meta) : null }));
  const lastSeen = db.query("SELECT computer, max(ts) last, min(ts) first, count(*) calls FROM calls GROUP BY computer").all();
  const sources = db.query(`SELECT CASE WHEN source LIKE 'archive:%' THEN 'archive' ELSE 'feed' END kind,
    sum(via<>'') via, count(*) n FROM raw GROUP BY kind`).all();
  const calls = db.query("SELECT count(*) n FROM calls").get().n;
  const models = db.query("SELECT DISTINCT model FROM calls WHERE model<>'' ORDER BY model").all().map((r) => r.model);
  return { devices, lastSeen, sources, calls, models };
}

function safeJson(s) {
  try { return JSON.parse(s); } catch { return null; }
}
