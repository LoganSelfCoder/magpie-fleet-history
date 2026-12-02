// Launcher. The sandboxed page frame cannot fetch, so it either shows the setup
// screen (first open, or "?setup=1" from the dashboard's Settings link) and saves the
// choice with magpie.options.set, or navigates to the plugin's own service
// (magpie.service, proxied by magpie), which renders the whole page.
(async function () {
  var DEFAULT_PORT = 18795;
  var REPO_RE = /^[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+$/;
  var mg = window.magpie;
  var ready = null, opts = {};
  try { ready = await (mg && mg.ready); } catch (e) {}
  try { opts = (await (mg && mg.options && mg.options.get && mg.options.get())) || {}; } catch (e) {}
  var $ = function (id) { return document.getElementById(id); };

  function launch() {
    var theme = ready && typeof ready.dark === "boolean" ? (ready.dark ? "dark" : "light") : "";
    var port = Number(opts && opts.port);
    if (!(port >= 1024 && port <= 65535 && Math.floor(port) === port)) port = DEFAULT_PORT;
    var svc = "";
    try {
      var s = mg && mg.service;
      if (typeof s === "string" && /^https?:\/\//i.test(s)) svc = s;
    } catch (e) {}
    var target = svc || ("http://127.0.0.1:" + port + "/");
    var add = function (k, v) { target += (target.indexOf("?") >= 0 ? "&" : "?") + k + "=" + encodeURIComponent(v); };
    if (theme) add("theme", theme);
    // Hand the window's colour tokens over so the page matches magpie exactly.
    try {
      var tk = [], toks = (ready && ready.tokens) || {};
      for (var k in toks) {
        var v = String(toks[k]).trim().toLowerCase();
        if (/^[a-z-]{1,20}$/.test(k) && /^#[0-9a-f]{3,8}$/.test(v)) tk.push(k + ":" + v.slice(1));
      }
      if (tk.length) add("tk", tk.join(","));
    } catch (e) {}
    // Where this launcher is, for the dashboard's Settings link back to the setup screen.
    try {
      var here = new URL(location.href);
      here.search = ""; here.hash = "";
      // The desktop app serves pages from its own scheme (wails://), so only unsafe schemes are refused.
      if (!/^(?:javascript|data|blob|file|about|vbscript):$/i.test(here.protocol)) add("back", here.href);
    } catch (e) {}
    $("setup").hidden = true;
    $("status").hidden = false;
    setTimeout(function () {
      $("status").textContent = "The Fleet Usage History service is not answering on 127.0.0.1:" + port + ". Check that the plugin is on, then reload.";
    }, 6000);
    location.replace(target);
  }

  function roleOf(up, view) { return up && view ? "both" : up ? "reporter" : view ? "aggregator" : ""; }
  var ROLE_TEXT = {
    reporter: "Role: reporter. This machine uploads; the dashboard is on another machine.",
    aggregator: "Role: aggregator. This machine shows the dashboard and uploads nothing.",
    both: "Role: both. This machine uploads and shows the dashboard.",
    "": "Pick at least one.",
  };

  function showSetup() {
    var f = $("setup");
    var role = opts.role || "reporter";
    $("upload").checked = role === "reporter" || role === "both";
    $("view").checked = role === "aggregator" || role === "both";
    $("repo").value = opts.repo || "";
    $("deviceName").value = opts.deviceName || "";
    var tz = opts.timeZone || "";
    if (!tz) { try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch (e) {} }
    $("timeZone").value = tz;
    $("cancel").hidden = !opts.setupDone;
    var sync = function () { $("role").textContent = ROLE_TEXT[roleOf($("upload").checked, $("view").checked)]; };
    $("upload").onchange = sync; $("view").onchange = sync; sync();
    $("cancel").onclick = launch;
    f.onsubmit = async function (ev) {
      ev.preventDefault();
      var err = $("err");
      err.textContent = "";
      var newRole = roleOf($("upload").checked, $("view").checked);
      var repo = $("repo").value.trim();
      var name = $("deviceName").value.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 64);
      var tzv = $("timeZone").value.trim();
      if (!newRole) { err.textContent = "Pick at least one of the two."; return; }
      if (repo && !REPO_RE.test(repo)) { err.textContent = "The repo is owner/name, e.g. my-org/usage-archive."; return; }
      if (!repo && $("upload").checked) { err.textContent = "Uploading needs the archive repo."; return; }
      if (tzv) { try { new Intl.DateTimeFormat("en-US", { timeZone: tzv }); } catch (e) { err.textContent = "Unknown time zone: " + tzv; return; } }
      var next = {};
      for (var k in opts) next[k] = opts[k];
      next.role = newRole; next.repo = repo; next.deviceName = name; next.timeZone = tzv; next.setupDone = true;
      $("save").disabled = true;
      try {
        var saved = await mg.options.set(next);
        if (saved && typeof saved === "object") opts = saved; else opts = next;
      } catch (e) {
        $("save").disabled = false;
        err.textContent = "Could not save: " + ((e && e.message) || e);
        return;
      }
      // magpie restarts the plugin with the new options; give its service a moment.
      $("status").textContent = "Saved. Starting the plugin with the new settings…";
      f.hidden = true;
      $("status").hidden = false;
      setTimeout(launch, 3000);
    };
    $("status").hidden = true;
    f.hidden = false;
  }

  var asked = /(?:^|[?&])setup=1(?:&|$)/.test(location.search);
  var canSet = !!(mg && mg.options && mg.options.set);
  if (canSet && (asked || (!opts.setupDone && !opts.repo))) showSetup();
  else launch();
})();
