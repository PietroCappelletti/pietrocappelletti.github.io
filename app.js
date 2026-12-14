/* Pietro's Life - Forever World achievements page.
   Data: data/achievements.json (catalog, from tools/build.py) + data/progress.json (from SQL Server sync).
   Add ?demo to the URL to preview with data/progress.demo.json. */
"use strict";

// Set to true after adding your own 16x16 item PNGs as icons/<item_id>.png (e.g. icons/diamond_pickaxe.png).
const ITEM_ICONS = false;

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const state = { cat: "all", q: "", status: "all", kind: "all", diff: 0, sort: "default", view: "achievements" };
let CAT = null, PROG = null, byId = new Map(), catById = new Map(), epByNum = new Map();

function fmtTime(sec) {
  if (sec == null) return "";
  sec = Math.round(sec);
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(s).padStart(2, "0");
}
function fmtRecord(v, unit) {
  if (v == null) return "–";
  if (unit === "s") { const m = Math.floor(v / 60), s = v - m * 60; return (m ? m + ":" + s.toFixed(2).padStart(5, "0") : s.toFixed(2) + " s"); }
  return v + " " + (unit || "");
}
function fmtDate(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  return isNaN(d) ? iso : d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}
function ytLink(ep, t) {
  const e = epByNum.get(ep);
  if (!e || !e.youtube) return null;
  return `https://www.youtube.com/watch?v=${encodeURIComponent(e.youtube)}${t != null ? "&t=" + Math.max(0, Math.floor(t)) + "s" : ""}`;
}
function iconHtml(a) {
  const emoji = (catById.get(a.category) || {}).emoji || "⭐";
  if (!ITEM_ICONS) return `<div class="icon" aria-hidden="true">${emoji}</div>`;
  const name = a.icon.split(":").pop();
  return `<div class="icon" aria-hidden="true"><img src="icons/${esc(name)}.png" alt="" loading="lazy" onerror="this.replaceWith(document.createTextNode('${emoji}'))"></div>`;
}
const pips = (d) => `<span class="pips d${d}" title="Difficulty ${d}/5">${"★".repeat(d)}${"☆".repeat(5 - d)}</span>`;
const prog = (id) => PROG.progress[id];
const isDone = (id) => { const p = prog(id); return !!(p && (p.completed || p.episode != null)); };

function whenHtml(p) {
  if (!p) return "";
  const parts = [];
  if (p.episode != null) {
    const link = ytLink(p.episode, p.t);
    const label = `Episode ${p.episode}${p.t != null ? " · " + fmtTime(p.t) : ""}`;
    parts.push(link ? `<a href="${link}" target="_blank" rel="noopener">▶ ${label}</a>` : label);
  }
  if (p.completed) parts.push(fmtDate(p.completed));
  return parts.length ? `<div class="when">✔ ${parts.join(" · ")}</div>` : "";
}

function cardHtml(a) {
  const p = prog(a.id), done = isDone(a.id);
  const tags = [];
  if (a.kind === "timed") tags.push(`<span class="tag timed">⏱ target ${esc(a.target.label)}${p && p.record != null ? " · best " + fmtRecord(p.record, a.target.unit) : ""}</span>`);
  else if (a.kind === "manual") tags.push(`<span class="tag">manual</span>`);
  if (a.version) tags.push(`<span class="tag ver">${esc(a.version)}</span>`);
  return `<article class="card ${done ? "done" : "todo"} frame-${a.frame}">
    ${iconHtml(a)}
    <div><h4>${esc(a.title)}</h4><p>${esc(a.description)}</p>
      <div class="meta">${pips(a.difficulty)}<span class="tag">${a.points} pts</span>${tags.join("")}</div>
      ${done ? whenHtml(p) : ""}</div>
    ${done ? '<span class="check" aria-label="completed">✔</span>' : ""}
  </article>`;
}

function filtered() {
  const q = state.q.trim().toLowerCase();
  let list = CAT.achievements.filter((a) =>
    (state.cat === "all" || a.category === state.cat) &&
    (state.status === "all" || (state.status === "done") === isDone(a.id)) &&
    (state.kind === "all" || a.kind === state.kind) &&
    (!state.diff || a.difficulty === state.diff) &&
    (!q || (a.title + " " + a.description + " " + a.group).toLowerCase().includes(q)));
  if (state.sort === "hard") list = [...list].sort((a, b) => b.difficulty - a.difficulty);
  if (state.sort === "easy") list = [...list].sort((a, b) => a.difficulty - b.difficulty);
  if (state.sort === "recent") list = [...list].sort((a, b) => ((prog(b.id) || {}).completed || "").localeCompare((prog(a.id) || {}).completed || ""));
  return list;
}

function renderList() {
  const list = filtered();
  $("#resultCount").textContent = `${list.length} achievement${list.length === 1 ? "" : "s"} · ${list.filter((a) => isDone(a.id)).length} completed`;
  if (!list.length) { $("#list").innerHTML = `<div class="empty">Nothing matches these filters.</div>`; return; }
  if (state.sort !== "default") { $("#list").innerHTML = `<div class="grid">${list.map(cardHtml).join("")}</div>`; return; }
  // group by category -> group
  let html = "", curCat = null, curGroup = null, buf = [];
  const flush = () => { if (buf.length) { html += `<div class="grid">${buf.join("")}</div></div>`; buf = []; } };
  for (const a of list) {
    if (a.category !== curCat) {
      flush(); curCat = a.category; curGroup = null;
      if (state.cat === "all") { const c = catById.get(a.category); html += `<h2 class="cat-title">${c.emoji} ${esc(c.name)}</h2><p class="cat-desc">${esc(c.description)}</p>`; }
    }
    if (a.group !== curGroup) {
      flush(); curGroup = a.group;
      const all = CAT.achievements.filter((x) => x.category === a.category && x.group === a.group);
      html += `<div class="group"><h3><span>${esc(a.group)}</span><span>${all.filter((x) => isDone(x.id)).length}/${all.length}</span></h3>`;
    }
    buf.push(cardHtml(a));
  }
  flush();
  $("#list").innerHTML = html;
}

function renderCategories() {
  const tile = (id, name, emoji, items) => {
    const done = items.filter((a) => isDone(a.id)).length, pct = items.length ? (100 * done) / items.length : 0;
    return `<button class="cat ${state.cat === id ? "active" : ""}" data-cat="${id}">
      <div class="cat-top"><span class="cat-name">${emoji} ${esc(name)}</span><span class="cat-count">${done}/${items.length}</span></div>
      <div class="bar"><i style="width:${pct.toFixed(1)}%"></i></div></button>`;
  };
  $("#categories").innerHTML = tile("all", "Everything", "🌍", CAT.achievements) +
    CAT.categories.map((c) => tile(c.id, c.name, c.emoji, CAT.achievements.filter((a) => a.category === c.id))).join("");
}

function renderStats() {
  const all = CAT.achievements, done = all.filter((a) => isDone(a.id));
  const pts = done.reduce((s, a) => s + a.points, 0), totalPts = all.reduce((s, a) => s + a.points, 0);
  const pct = (100 * done.length) / all.length;
  $("#statDone").textContent = done.length;
  $("#statTotal").textContent = all.length;
  $("#statPoints").textContent = `${pts.toLocaleString()}`;
  $("#statEpisodes").textContent = (PROG.episodes || []).filter((e) => e.youtube).length;
  $("#overallBar").style.width = pct.toFixed(2) + "%";
  $("#statPct").textContent = `${pct.toFixed(1)}% complete · ${pts.toLocaleString()} of ${totalPts.toLocaleString()} points`;
  $("#updated").textContent = PROG.updated ? fmtDate(PROG.updated) : "–";

  const latest = done.filter((a) => prog(a.id).completed)
    .sort((a, b) => prog(b.id).completed.localeCompare(prog(a.id).completed)).slice(0, 10);
  $("#latestWrap").hidden = !latest.length;
  $("#latest").innerHTML = latest.map((a) => {
    const p = prog(a.id), link = p.episode != null ? ytLink(p.episode, p.t) : null;
    const sub = p.episode != null ? `Ep. ${p.episode}${p.t != null ? " · " + fmtTime(p.t) : ""}` : fmtDate(p.completed);
    return `<div class="mini">${iconHtml(a)}<div><b>${esc(a.title)}</b><small>${link ? `<a href="${link}" target="_blank" rel="noopener">▶ ${sub}</a>` : sub}</small></div></div>`;
  }).join("");
}

function renderEpisodes() {
  const eps = [...(PROG.episodes || [])].sort((a, b) => b.number - a.number);
  if (!eps.length) { $("#episodes").innerHTML = `<div class="empty">No episodes yet.</div>`; return; }
  $("#episodes").innerHTML = eps.map((e) => {
    const items = CAT.achievements.filter((a) => (prog(a.id) || {}).episode === e.number)
      .sort((a, b) => ((prog(a.id).t ?? 1e9) - (prog(b.id).t ?? 1e9)));
    const title = e.youtube ? `<a href="https://www.youtube.com/watch?v=${encodeURIComponent(e.youtube)}" target="_blank" rel="noopener">${esc(e.title)}</a>` : esc(e.title);
    return `<article class="episode"><header><h3>#${e.number} · ${title}</h3>
      <span class="muted">${items.length} unlock${items.length === 1 ? "" : "s"}${e.published ? " · " + fmtDate(e.published) : ""}</span></header>
      ${items.length ? `<ol>${items.map((a) => {
        const p = prog(a.id), link = ytLink(e.number, p.t);
        const ts = p.t != null ? (link ? `<a href="${link}" target="_blank" rel="noopener">${fmtTime(p.t)}</a>` : `<span>${fmtTime(p.t)}</span>`) : `<span class="muted">–:––</span>`;
        return `<li>${ts}${esc(a.title)} <span class="pips d${a.difficulty}">${"★".repeat(a.difficulty)}</span></li>`;
      }).join("")}</ol>` : ""}</article>`;
  }).join("");
}

function renderRecords() {
  const timed = CAT.achievements.filter((a) => a.kind === "timed");
  const groups = new Map();
  for (const a of timed) {
    const key = a.id.replace(/_(bronze|silver|gold|diamond)$/, "");
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(a);
  }
  const attempts = PROG.attempts || [];
  const rows = [...groups.entries()].map(([key, tiers]) => {
    const name = tiers[0].title.replace(/:\s*\w+$/, "");
    const tried = attempts.filter((x) => x.key === key);
    const fromProg = tiers.map((t) => (prog(t.id) || {}).record).filter((v) => v != null);
    const best = Math.min(...tried.map((x) => x.value), ...fromProg);
    const unit = tiers[0].target.unit;
    const tierCells = tiers.map((t) => `<span class="${isDone(t.id) ? "ok" : "miss"}" title="${esc(t.target.label)}">${isDone(t.id) ? "✔" : "○"} ${esc(t.title.split(":").pop().trim())} ${esc(t.target.label)}</span>`).join("<br>");
    return `<tr><td><b>${esc(name)}</b><br><span class="muted">${esc(tiers[0].description.replace(/ in under .*$/, "."))}</span></td>
      <td>${isFinite(best) ? fmtRecord(best, unit) : "–"}</td><td>${tried.length}</td><td>${tierCells}</td></tr>`;
  });
  $("#records").innerHTML = `<table class="records"><thead><tr><th>Challenge</th><th>Best</th><th>Attempts</th><th>Tiers</th></tr></thead><tbody>${rows.join("")}</tbody></table>`;
}

function readHash() {
  const h = new URLSearchParams(location.hash.slice(1));
  if (h.get("cat")) state.cat = h.get("cat");
  if (h.get("view")) state.view = h.get("view");
  if (h.get("q")) state.q = h.get("q");
}
function writeHash() {
  const h = new URLSearchParams();
  if (state.view !== "achievements") h.set("view", state.view);
  if (state.cat !== "all") h.set("cat", state.cat);
  if (state.q) h.set("q", state.q);
  history.replaceState(null, "", h.toString() ? "#" + h : location.pathname + location.search);
}
function setView(v) {
  state.view = v;
  document.querySelectorAll(".view-btn").forEach((b) => b.classList.toggle("active", b.dataset.view === v));
  document.querySelectorAll(".view").forEach((s) => (s.hidden = s.id !== "view-" + v));
  if (v === "episodes") renderEpisodes();
  if (v === "records") renderRecords();
  writeHash();
}
function rerender() { renderCategories(); renderList(); writeHash(); }

async function load() {
  const demo = new URLSearchParams(location.search).has("demo");
  const bust = "?v=" + Math.floor(Date.now() / 60000); // GitHub Pages caches for 10 min; bust per minute
  const [cat, prog] = await Promise.all([
    fetch("data/achievements.json" + bust).then((r) => r.json()),
    fetch((demo ? "data/progress.demo.json" : "data/progress.json") + bust).then((r) => (r.ok ? r.json() : {})).catch(() => ({})),
  ]);
  CAT = cat;
  PROG = Object.assign({ episodes: [], progress: {}, attempts: [] }, prog);
  CAT.categories.forEach((c) => catById.set(c.id, c));
  CAT.achievements.forEach((a) => byId.set(a.id, a));
  PROG.episodes.forEach((e) => epByNum.set(e.number, e));
  readHash();
  $("#search").value = state.q;
  renderStats();
  rerender();
  setView(state.view);
}

document.addEventListener("click", (e) => {
  const c = e.target.closest(".cat");
  if (c) { state.cat = c.dataset.cat; rerender(); }
  const v = e.target.closest(".view-btn");
  if (v) setView(v.dataset.view);
});
$("#search").addEventListener("input", (e) => { state.q = e.target.value; renderList(); writeHash(); });
$("#fStatus").addEventListener("change", (e) => { state.status = e.target.value; renderList(); });
$("#fKind").addEventListener("change", (e) => { state.kind = e.target.value; renderList(); });
$("#fDiff").addEventListener("change", (e) => { state.diff = +e.target.value; renderList(); });
$("#fSort").addEventListener("change", (e) => { state.sort = e.target.value; renderList(); });
load().catch((err) => { $("#list").innerHTML = `<div class="empty">Could not load data: ${esc(err.message)}</div>`; });
