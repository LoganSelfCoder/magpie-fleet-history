// In-process guard plus a lock file, so two syncs never run at once
// (the page service and the hooks may load the module in one process or two).
// A run that finds the lock held is skipped, not queued: the next timer tick retries.
import fs from "node:fs";
import path from "node:path";

const held = new Set();

export async function withLock(dataDir, name, fn, { staleMs = 30 * 60 * 1000 } = {}) {
  const file = path.join(dataDir, `${name}.lock`);
  if (held.has(file)) return { skipped: true, reason: "busy" };
  held.add(file);
  try {
    const fd = acquireFile(file, staleMs);
    if (fd === null) return { skipped: true, reason: "locked" };
    try {
      return await fn();
    } finally {
      try { fs.closeSync(fd); } catch {}
      try { fs.unlinkSync(file); } catch {}
    }
  } finally {
    held.delete(file);
  }
}

function acquireFile(file, staleMs) {
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  for (let i = 0; i < 3; i++) {
    try {
      const fd = fs.openSync(file, "wx", 0o600);
      fs.writeSync(fd, JSON.stringify({ pid: process.pid, at: new Date().toISOString() }));
      return fd;
    } catch (e) {
      if (e.code !== "EEXIST") throw e;
      let age;
      try { age = Date.now() - fs.statSync(file).mtimeMs; } catch { continue; }
      // A lock left by a process that is gone (host restarted mid-run) is taken over at once.
      // Our own pid with no in-process hold means a previous host that reused the pid (containers).
      if (age <= staleMs && ownerAlive(file)) return null;
      try { fs.unlinkSync(file); } catch {}
    }
  }
  return null;
}

function ownerAlive(file) {
  let pid;
  try { pid = Number(JSON.parse(fs.readFileSync(file, "utf8")).pid); } catch { return true; }
  if (!Number.isInteger(pid) || pid <= 0) return true;
  if (pid === process.pid) return false;
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === "EPERM"; }
}
