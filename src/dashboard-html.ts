/**
 * Static HTML for the daemon diagnostics dashboard, served at GET /.
 *
 * Dependency-free single page: inline CSS/JS, polls /api/state and
 * /api/events with the auth token taken from its own URL query.
 */

export function renderDashboardHtml(): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>AgentBridge — Dashboard</title>
<style>
  :root {
    --bg: #0f1115; --panel: #181b22; --border: #2a2f3a;
    --text: #e6e9ef; --muted: #8b93a3; --accent: #6ea8fe;
    --ok: #3fb87f; --warn: #e0a93e; --bad: #e06c5e;
  }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--text);
         font: 14px/1.45 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
  header { display: flex; align-items: center; gap: 12px; padding: 14px 20px;
           border-bottom: 1px solid var(--border); position: sticky; top: 0; background: var(--bg); }
  header h1 { font-size: 16px; margin: 0; font-weight: 600; }
  .pill { padding: 2px 10px; border-radius: 999px; font-size: 12px; border: 1px solid var(--border); }
  .pill.ok   { color: var(--ok);   border-color: var(--ok); }
  .pill.warn { color: var(--warn); border-color: var(--warn); }
  .pill.bad  { color: var(--bad);  border-color: var(--bad); }
  main { padding: 16px 20px; max-width: 1100px; margin: 0 auto; }
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 12px; }
  .card { background: var(--panel); border: 1px solid var(--border); border-radius: 10px; padding: 12px 14px; }
  .card h2 { margin: 0 0 8px; font-size: 12px; text-transform: uppercase; letter-spacing: .06em; color: var(--muted); }
  .kv { display: flex; justify-content: space-between; gap: 8px; padding: 2px 0; }
  .kv .k { color: var(--muted); }
  .kv .v { font-variant-numeric: tabular-nums; text-align: right; word-break: break-all; }
  section.events { margin-top: 18px; }
  section.events h2 { font-size: 13px; color: var(--muted); text-transform: uppercase; letter-spacing: .06em; }
  table { width: 100%; border-collapse: collapse; }
  td { padding: 6px 8px; border-top: 1px solid var(--border); vertical-align: top; }
  td.ts { white-space: nowrap; color: var(--muted); font-variant-numeric: tabular-nums; width: 90px; }
  td.kind { white-space: nowrap; width: 130px; }
  .badge { font-size: 11px; padding: 1px 8px; border-radius: 6px; border: 1px solid var(--border); color: var(--muted); }
  .badge.claude_to_codex { color: #b18cf0; border-color: #b18cf0; }
  .badge.codex_to_claude { color: var(--accent); border-color: var(--accent); }
  .badge.reject { color: var(--bad); border-color: var(--bad); }
  .badge.connect { color: var(--ok); border-color: var(--ok); }
  .badge.disconnect { color: var(--warn); border-color: var(--warn); }
  .preview { color: var(--muted); white-space: pre-wrap; word-break: break-word; margin-top: 2px; font-size: 12px; }
  #error { display: none; margin: 12px 0; padding: 10px 14px; border: 1px solid var(--bad);
           border-radius: 8px; color: var(--bad); }
  footer { color: var(--muted); font-size: 12px; padding: 14px 20px; text-align: center; }
</style>
</head>
<body>
<header>
  <h1>AgentBridge</h1>
  <span id="pill-claude" class="pill bad">Claude: …</span>
  <span id="pill-codex" class="pill bad">Codex TUI: …</span>
  <span id="pill-bridge" class="pill bad">Bridge: …</span>
</header>
<main>
  <div id="error"></div>
  <div class="grid">
    <div class="card"><h2>Daemon</h2><div id="card-daemon"></div></div>
    <div class="card"><h2>Claude frontend</h2><div id="card-claude"></div></div>
    <div class="card"><h2>Codex</h2><div id="card-codex"></div></div>
    <div class="card"><h2>Traffic totals</h2><div id="card-totals"></div></div>
  </div>
  <section class="events">
    <h2>Events (newest first)</h2>
    <table><tbody id="events"></tbody></table>
  </section>
</main>
<footer>Read-only diagnostics. Auto-refreshes every 2s.</footer>
<script>
(function () {
  var token = new URLSearchParams(location.search).get("token") || "";
  var lastSeq = 0;
  var rows = [];
  var MAX_ROWS = 200;

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }
  function kv(k, v) {
    return '<div class="kv"><span class="k">' + esc(k) + '</span><span class="v">' + esc(v) + "</span></div>";
  }
  function pill(id, ok, text) {
    var el = document.getElementById(id);
    el.className = "pill " + (ok ? "ok" : "bad");
    el.textContent = text;
  }
  function fmtUptime(ms) {
    var s = Math.floor(ms / 1000);
    var h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
    return h + "h " + m + "m " + (s % 60) + "s";
  }
  function fmtTime(ts) {
    return new Date(ts).toLocaleTimeString("en-GB");
  }
  function showError(msg) {
    var el = document.getElementById("error");
    el.style.display = msg ? "block" : "none";
    el.textContent = msg || "";
  }

  function renderState(s) {
    pill("pill-claude", s.claude.attached, "Claude: " + (s.claude.attached ? "attached" : "offline"));
    pill("pill-codex", s.status.tuiConnected, "Codex TUI: " + (s.status.tuiConnected ? "connected" : "offline"));
    pill("pill-bridge", s.status.bridgeReady, "Bridge: " + (s.status.bridgeReady ? "ready" : "not ready"));

    document.getElementById("card-daemon").innerHTML =
      kv("pid", s.status.pid) +
      kv("uptime", fmtUptime(s.uptimeMs)) +
      kv("control port", s.controlPort) +
      kv("proxy", s.status.proxyUrl) +
      kv("app-server", s.status.appServerUrl) +
      kv("filter mode", s.filterMode);

    document.getElementById("card-claude").innerHTML = s.claude.attached
      ? kv("client", "#" + s.claude.clientId) +
        kv("attached at", fmtTime(s.claude.attachedAt)) +
        kv("last pong", fmtTime(s.claude.lastPongAt)) +
        kv("buffered for Claude", s.status.queuedMessageCount)
      : kv("state", "no frontend attached") + kv("buffered for Claude", s.status.queuedMessageCount);

    document.getElementById("card-codex").innerHTML =
      kv("thread", s.status.threadId || "—") +
      kv("turn in progress", s.codex.turnInProgress ? "yes" : "no") +
      kv("TUI connected", s.status.tuiConnected ? "yes" : "no") +
      kv("app-server up", s.codex.appServerUp ? "yes" : "no");

    var t = s.totals;
    document.getElementById("card-totals").innerHTML =
      kv("Claude → Codex", t.claude_to_codex) +
      kv("Codex → Claude", t.codex_to_claude) +
      kv("system notices", t.system) +
      kv("rejections", t.reject) +
      kv("connects / disconnects", t.connect + " / " + t.disconnect);
  }

  function renderEvents(events) {
    if (!events.length) return;
    for (var i = 0; i < events.length; i++) {
      var e = events[i];
      lastSeq = Math.max(lastSeq, e.seq);
      var html =
        '<tr><td class="ts">' + fmtTime(e.ts) + "</td>" +
        '<td class="kind"><span class="badge ' + esc(e.kind) + '">' + esc(e.kind) + "</span></td>" +
        "<td>" + esc(e.detail) +
        (e.preview ? '<div class="preview">' + esc(e.preview) + "</div>" : "") +
        (e.size != null ? ' <span class="badge">' + e.size + " chars</span>" : "") +
        "</td></tr>";
      rows.unshift(html);
    }
    rows = rows.slice(0, MAX_ROWS);
    document.getElementById("events").innerHTML = rows.join("");
  }

  function tick() {
    Promise.all([
      fetch("/api/state?token=" + encodeURIComponent(token)).then(function (r) {
        if (!r.ok) throw new Error("state: HTTP " + r.status);
        return r.json();
      }),
      fetch("/api/events?since=" + lastSeq + "&token=" + encodeURIComponent(token)).then(function (r) {
        if (!r.ok) throw new Error("events: HTTP " + r.status);
        return r.json();
      }),
    ])
      .then(function (res) {
        showError("");
        renderState(res[0]);
        renderEvents(res[1].events);
      })
      .catch(function (err) {
        showError("Dashboard polling failed (" + err.message + "). Is the daemon running? Open via: agentbridge dashboard");
      });
  }

  tick();
  setInterval(tick, 2000);
})();
</script>
</body>
</html>`;
}
