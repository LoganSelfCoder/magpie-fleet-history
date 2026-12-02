// Launcher: the sandboxed page frame cannot fetch, so it navigates to the
// plugin's own service (magpie.service, proxied by magpie) and the service
// renders the whole page. Classic script, no network requests of its own.
(async function () {
  var DEFAULT_PORT = 18795;
  var theme = "";
  var port = DEFAULT_PORT;
  try {
    var ready = await (window.magpie && window.magpie.ready);
    if (ready && typeof ready.dark === "boolean") theme = ready.dark ? "dark" : "light";
  } catch (e) {}
  try {
    var opts = await (window.magpie && window.magpie.options && window.magpie.options.get && window.magpie.options.get());
    var p = Number(opts && opts.port);
    if (p >= 1024 && p <= 65535 && Math.floor(p) === p) port = p;
  } catch (e) {}
  var svc = "";
  try {
    var s = window.magpie && window.magpie.service;
    if (typeof s === "string" && /^https?:\/\//i.test(s)) svc = s;
  } catch (e) {}
  var target = svc || ("http://127.0.0.1:" + port + "/");
  if (theme) target += (target.indexOf("?") >= 0 ? "&" : "?") + "theme=" + theme;
  // Hand the window's colour tokens over so the page matches magpie exactly.
  try {
    var tk = [], toks = (ready && ready.tokens) || {};
    for (var k in toks) {
      var v = String(toks[k]).trim().toLowerCase();
      if (/^[a-z-]{1,20}$/.test(k) && /^#[0-9a-f]{3,8}$/.test(v)) tk.push(k + ":" + v.slice(1));
    }
    if (tk.length) target += (target.indexOf("?") >= 0 ? "&" : "?") + "tk=" + encodeURIComponent(tk.join(","));
  } catch (e) {}
  setTimeout(function () {
    var el = document.getElementById("status");
    if (el) el.textContent = "The Fleet Usage History service is not answering on 127.0.0.1:" + port + ". Check that the plugin is on, then reload.";
  }, 6000);
  location.replace(target);
})();
