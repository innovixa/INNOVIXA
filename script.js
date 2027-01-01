(() => {
"use strict";
const config = window.INNOVIXA || {};
const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const link = v => { try { const u = new URL(v, location.href); return ["https:", "http:", "file:"].includes(u.protocol) ? esc(u.href) : "#"; } catch { return "#"; } };
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch {} }
};
const still = matchMedia("(prefers-reduced-motion: reduce)");
let paused = !!store.get("ivx-paused");
let user = store.get("ivx-user");
const ready = !!(config.apiUrl && config.googleClientId);
const getJSON = async file => {
  const response = await fetch(file, { cache: "no-store" });
  if (!response.ok) throw new Error(file);
  return response.json();
};

/* ---------- navigation and footer ---------- */
const nav = $("#nav"), menu = $(".menu-toggle");
menu?.addEventListener("click", () => menu.setAttribute("aria-expanded", nav.classList.toggle("open")));
$("#year").textContent = new Date().getFullYear();

/* ---------- circuit board background ---------- */
function circuit() {
  const canvas = $("#circuit"), ctx = canvas.getContext("2d");
  const base = document.createElement("canvas"), bctx = base.getContext("2d");
  let w, h, traces = [], pointer = { x: -999, y: -999 }, frame;
  const G = 34, dirs = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];

  function build() {
    const ratio = Math.min(devicePixelRatio || 1, 2);
    w = innerWidth; h = innerHeight;
    for (const c of [canvas, base]) { c.width = w * ratio; c.height = h * ratio; c.getContext("2d").setTransform(ratio, 0, 0, ratio, 0, 0); }
    traces = Array.from({ length: Math.round(w * h / 42000) + 6 }, () => {
      let x = Math.round(Math.random() * w / G) * G, y = Math.round(Math.random() * h / G) * G, d = Math.floor(Math.random() * 4) * 2;
      const points = [[x, y]];
      for (let i = 0; i < 4; i++) {
        const length = (2 + Math.floor(Math.random() * 4)) * G;
        x += dirs[d][0] * length; y += dirs[d][1] * length;
        points.push([x, y]);
        d = (d + (Math.random() < .5 ? 1 : 7)) % 8;
      }
      const parts = points.slice(1).map((p, i) => Math.hypot(p[0] - points[i][0], p[1] - points[i][1]));
      return { points, parts, total: parts.reduce((a, b) => a + b, 0), at: Math.random() * 900, speed: 1 + Math.random() * 1.6 };
    });
    bctx.clearRect(0, 0, w, h);
    bctx.strokeStyle = bctx.fillStyle = "rgba(60,150,255,.13)";
    bctx.lineWidth = 1.5;
    for (const t of traces) {
      bctx.beginPath(); t.points.forEach((p, i) => i ? bctx.lineTo(...p) : bctx.moveTo(...p)); bctx.stroke();
      for (const p of [t.points[0], t.points.at(-1)]) { bctx.beginPath(); bctx.arc(...p, 3.5, 0, 7); bctx.fill(); }
    }
    draw(0);
  }
  function at(t, distance) {
    let i = 0;
    while (i < t.parts.length - 1 && distance > t.parts[i]) distance -= t.parts[i++];
    const a = t.points[i], b = t.points[i + 1], k = Math.max(0, Math.min(1, distance / t.parts[i]));
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  }
  function draw(step) {
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(base, 0, 0, w, h);
    if (still.matches) return;
    for (const t of traces) {
      const head = at(t, t.at % (t.total + 300));
      const near = Math.hypot(head[0] - pointer.x, head[1] - pointer.y) < 170;
      t.at += step * t.speed * (near ? 3 : 1);
      const position = t.at % (t.total + 300);
      for (let i = 0; i < 12; i++) {
        const d = position - i * 5;
        if (d < 0 || d > t.total) continue;
        ctx.fillStyle = near ? `rgba(255,181,71,${1 - i / 12})` : `rgba(0,217,255,${(1 - i / 12) * .75})`;
        ctx.beginPath(); ctx.arc(...at(t, d), 2.2 - i * .1, 0, 7); ctx.fill();
      }
    }
  }
  function loop() { if (!paused && !still.matches) draw(1); frame = requestAnimationFrame(loop); }
  addEventListener("resize", () => { if (innerWidth !== w) build(); else if (Math.abs(innerHeight - h) > 120) build(); });
  addEventListener("pointermove", e => pointer = { x: e.clientX, y: e.clientY }, { passive: true });
  document.addEventListener("visibilitychange", () => { cancelAnimationFrame(frame); if (!document.hidden) loop(); });
  build(); loop();
}
circuit();

const motion = $("#motion");
function showMotion() {
  document.documentElement.classList.toggle("paused", paused);
  motion.textContent = paused ? "Play animations" : "Pause animations";
}
motion.addEventListener("click", () => { paused = !paused; store.set("ivx-paused", paused); showMotion(); });
showMotion();

/* ---------- pointer effects and scroll reveal ---------- */
addEventListener("pointermove", e => {
  const card = e.target.closest?.(".card");
  if (card) {
    const r = card.getBoundingClientRect();
    card.style.setProperty("--mx", `${e.clientX - r.left}px`);
    card.style.setProperty("--my", `${e.clientY - r.top}px`);
  }
  const logo = $(".chip-logo");
  if (logo && !paused && !still.matches) {
    const r = logo.getBoundingClientRect();
    logo.style.setProperty("--ry", `${(e.clientX - r.left - r.width / 2) / innerWidth * 30}deg`);
    logo.style.setProperty("--rx", `${-(e.clientY - r.top - r.height / 2) / innerHeight * 30}deg`);
  }
}, { passive: true });
const seen = new IntersectionObserver(list => list.forEach(x => { if (x.isIntersecting) { x.target.classList.add("in"); seen.unobserve(x.target); } }));
const reveal = root => $$(".block", root).forEach(el => { el.classList.add("reveal"); seen.observe(el); });
reveal(document);

/* ---------- dialogs ---------- */
function openDialog(html, className = "", onClose) {
  const dialog = document.createElement("dialog");
  dialog.className = className;
  dialog.innerHTML = `<button class="close" type="button">Close</button>${html}`;
  dialog.addEventListener("click", e => { if (e.target === dialog || e.target.closest(".close")) dialog.close(); });
  dialog.addEventListener("close", () => { dialog.remove(); onClose?.(); });
  document.body.append(dialog);
  dialog.showModal();
  return dialog;
}

/* ---------- videos and Shorts ---------- */
async function videos() {
  const longGrid = $("#videos"), shortRail = $("#shorts");
  if (!longGrid && !shortRail) return;
  const card = v => {
    const id = /^[\w-]{11}$/.test(v.id) ? v.id : "";
    return `<article class="card"><button class="thumb" data-play="${id}" data-type="${esc(v.type)}" aria-label="Play ${esc(v.title)}">
      <img src="https://i.ytimg.com/vi/${id}/hqdefault.jpg" alt="" loading="lazy"></button>
      <div class="card-body"><h3>${esc(v.title)}</h3><p class="meta">${esc(v.published)}</p></div></article>`;
  };
  try {
    const all = await getJSON("videos.json");
    for (const [el, kind, empty] of [[longGrid, "video", "No videos yet. New uploads appear here automatically."], [shortRail, "short", "No Shorts yet. New Shorts appear here automatically."]]) {
      if (!el) continue;
      const list = all.filter(v => (v.type === "short" ? "short" : "video") === kind).slice(0, Number(el.dataset.limit) || 60);
      el.innerHTML = list.length ? list.map(card).join("") : `<div class="empty">${empty}</div>`;
    }
  } catch {
    for (const el of [longGrid, shortRail]) if (el) el.innerHTML = `<div class="empty">Videos could not load. <a href="https://www.youtube.com/@INNOVIXA">Watch on YouTube</a></div>`;
  }
}
document.addEventListener("click", e => {
  const b = e.target.closest("[data-play]");
  if (!b?.dataset.play) return;
  openDialog(`<iframe src="https://www.youtube-nocookie.com/embed/${b.dataset.play}?autoplay=1" title="YouTube video" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>`,
    `player ${b.dataset.type === "short" ? "short" : ""}`);
});
$$("[data-show]").forEach(b => b.addEventListener("click", () => {
  const show = () => {
    $$("[data-show]").forEach(x => x.setAttribute("aria-pressed", x === b));
    $$("[data-section]").forEach(s => { s.hidden = b.dataset.show !== "all" && s.dataset.section !== b.dataset.show; s.classList.add("in"); });
  };
  document.startViewTransition && !still.matches ? document.startViewTransition(show) : show();
}));

/* ---------- projects ---------- */
const CODE = /\.(ino|c|cpp|h|hpp|py|js|ts|java|kt|txt|json|md|csv|html|css|xml|yml|yaml)$/i;
const IMAGE = /\.(png|jpe?g|webp|gif|svg)$/i;
const size = n => n > 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB";

async function projects() {
  const grid = $("#projects");
  if (!grid) return;
  let list = [];
  try { list = await getJSON("projects.json"); } catch {}
  if (!list.length) { grid.innerHTML = `<div class="empty">The first project folder is on its way.</div>`; return; }
  grid.innerHTML = list.map((p, i) => `
    <button class="folder" data-index="${i}">
      <span class="folder-art" style="display:block"><span class="folder-back"></span>
        <span class="sheet">${esc(p.files?.[0]?.name)}</span><span class="sheet">${esc(p.files?.[1]?.name)}</span>
        <span class="folder-front">${p.icon ? `<img src="${link(p.icon)}" alt="">` : `<span>${esc(p.title[0])}</span>`}</span></span>
      <span class="folder-label"><strong>${esc(p.title)}</strong><span class="meta">${p.files.length} file${p.files.length === 1 ? "" : "s"}${p.tags ? ", " + esc(p.tags) : ""}</span></span>
    </button>`).join("");

  function open(p) {
    history.replaceState(null, "", "#" + p.slug);
    const files = p.files.map(f => `
      <div class="file"><div class="file-head"><span>${esc(f.name)} <span class="meta">${size(f.size)}</span></span>
        <span>${CODE.test(f.name) ? `<button class="button small" data-code="${link(f.url)}">View code</button> ` : ""}<a class="button small" href="${link(f.url)}" download>Download</a></span></div>
        ${IMAGE.test(f.name) ? `<img src="${link(f.url)}" alt="${esc(f.name)}" loading="lazy">` : ""}</div>`).join("");
    const dialog = openDialog(`<div class="dialog-body"><h2>${esc(p.title)}</h2><p class="description">${esc(p.description)}</p>
      <div class="actions" style="margin:0 0 18px">${p.zip ? `<a class="button primary" href="${link(p.zip)}" download>Download all files</a>` : ""}
      ${p.drive ? `<a class="button" href="${link(p.drive)}" target="_blank" rel="noopener">Open Drive folder</a>` : ""}</div>${files}</div>`,
      "", () => history.replaceState(null, "", location.pathname));
    dialog.addEventListener("click", async e => {
      const view = e.target.closest("[data-code]"), copy = e.target.closest("[data-copy]");
      if (copy) { await navigator.clipboard.writeText(copy.nextElementSibling.textContent); copy.textContent = "Copied"; }
      if (!view) return;
      view.disabled = true;
      try {
        const response = await fetch(view.dataset.code);
        if (!response.ok) throw new Error();
        const box = document.createElement("div");
        box.innerHTML = `<button class="button small" data-copy style="margin-top:10px">Copy code</button><pre></pre>`;
        $("pre", box).textContent = await response.text();
        view.closest(".file").append(box);
        view.remove();
      } catch { view.disabled = false; view.textContent = "Try again"; }
    });
  }
  grid.addEventListener("click", e => { const b = e.target.closest("[data-index]"); if (b) open(list[b.dataset.index]); });
  const wanted = list.find(p => "#" + p.slug === location.hash);
  if (wanted) open(wanted);
}

/* ---------- apps and games ---------- */
const getApps = async () => { try { return await getJSON("apps.json"); } catch { return []; } };
async function apps() {
  const grids = $$("[data-apps]");
  if (!grids.length) return;
  const list = await getApps();
  for (const grid of grids) {
    const kind = grid.dataset.apps;
    const items = list.filter(a => (String(a.type).toLowerCase() === "game" ? "game" : "app") === kind);
    grid.innerHTML = items.length ? items.map(a => {
      const testing = String(a.status).toLowerCase() === "testing";
      const shots = a.files.filter(f => IMAGE.test(f.name));
      const apk = a.playstore ? `<a class="button primary small" href="${link(a.playstore)}" target="_blank" rel="noopener">Get it on Play Store</a>` : "";
      return `<article class="card app"><div class="app-top">${a.icon ? `<img class="app-icon" src="${link(a.icon)}" alt="">` : `<span class="app-icon">${esc(a.title[0])}</span>`}
        <div><h3>${esc(a.title)}</h3><span class="status ${testing ? "testing" : ""}">${testing ? "Looking for testers" : "Available"}</span></div></div>
        <p class="description">${esc(a.description)}</p>
        ${shots.length ? `<div class="shots">${shots.map(f => `<img src="${link(f.url)}" alt="Screenshot of ${esc(a.title)}" loading="lazy">`).join("")}</div>` : ""}
        <div class="actions">${apk}${testing ? `<a class="button small" href="tester.html?app=${encodeURIComponent(a.title)}">Be a tester</a>` : ""}</div></article>`;
    }).join("") : `<div class="empty">No ${kind}s published yet. Check back soon.</div>`;
  }
}

/* ---------- sign-in ---------- */
let google_;
function loadGoogle() {
  google_ ||= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client";
    s.onload = () => {
      google.accounts.id.initialize({ client_id: config.googleClientId, callback: async ({ credential }) => {
        const result = await api("login", { credential }).catch(() => ({ error: "Could not reach the server. Try again." }));
        if (result.ok) setUser({ session: result.session, name: result.name, email: result.email });
        else alert(result.error);
      } });
      resolve();
    };
    s.onerror = () => { google_ = null; reject(); };
    document.head.append(s);
  });
  return google_;
}
async function signInButton(el) {
  if (!ready) { el.innerHTML = `<p class="note">Sign-in is not switched on yet. Please check back soon.</p>`; return; }
  el.innerHTML = `<p class="note">Sign in with Google to continue. Your name and email are saved so we can reply. <a href="privacy.html">Privacy</a></p><div></div>`;
  try { await loadGoogle(); google.accounts.id.renderButton(el.lastElementChild, { theme: "filled_blue", size: "large", shape: "pill" }); }
  catch { el.innerHTML = `<p class="error">Google sign-in could not load. Check your connection or ad blocker.</p>`; }
}
async function api(action, data = {}) {
  const response = await fetch(config.apiUrl, { method: "POST", body: JSON.stringify({ action, session: user?.session, ...data }) });
  const result = await response.json();
  if (result.error === "signin") { setUser(null); result.error = "Please sign in again."; }
  return result;
}
function setUser(next) {
  user = next;
  store.set("ivx-user", next);
  refreshUser();
}
function refreshUser() {
  const account = $("#account");
  account.textContent = user ? "Sign out" : "Sign in";
  account.title = user ? user.email : "";
  gate(); testerForm(); chatView();
}
$("#account").addEventListener("click", e => {
  e.preventDefault();
  if (user) { window.google?.accounts.id.disableAutoSelect(); setUser(null); return; }
  const dialog = openDialog(`<div class="dialog-body"><h2>Sign in</h2><div class="signin"></div></div>`);
  signInButton($(".signin", dialog));
  const timer = setInterval(() => { if (user) dialog.close(); if (!dialog.open) clearInterval(timer); }, 300);
});

function gate() {
  if (!config.requireLoginForSite || !ready || document.body.dataset.open) return;
  $("#gate")?.remove();
  document.body.classList.toggle("gate", !user);
  if (user) return;
  const box = document.createElement("div");
  box.id = "gate"; box.className = "card gate-box";
  box.innerHTML = `<h2>Sign in to enter INNOVIXA</h2><div></div>`;
  $("main").before(box);
  signInButton(box.lastElementChild);
}

/* ---------- tester form ---------- */
async function testerForm() {
  const host = $("#tester");
  if (!host) return;
  if (!user) return void signInButton(host);
  const list = await getApps();
  const testing = list.filter(a => String(a.status).toLowerCase() === "testing");
  const names = testing.length ? testing.map(a => a.title) : ["Any INNOVIXA app"];
  const chosen = new URLSearchParams(location.search).get("app");
  host.innerHTML = `<form><label for="app">App</label><select id="app">${names.map(n => `<option ${n === chosen ? "selected" : ""}>${esc(n)}</option>`).join("")}</select>
    <label for="play">Email used in your Play Store</label><input id="play" type="email" required maxlength="120" value="${esc(user.email)}">
    <button class="button primary">Request to test</button><p class="note" role="status" style="margin:14px 0 0"></p></form>`;
  $("form", host).addEventListener("submit", async e => {
    e.preventDefault();
    const button = $("button", e.target), out = $("[role=status]", e.target), app = $("#app", host).value;
    button.disabled = true; out.className = "note"; out.textContent = "Sending your request";
    const result = await api("tester", { app, playEmail: $("#play", host).value }).catch(() => ({ error: "Could not reach the server. Try again." }));
    button.disabled = false;
    out.className = result.ok ? "success" : "error";
    out.textContent = result.ok ? (result.already ? "You already asked to test this app." : "Request sent. We will add your email to the test list.") : result.error;
    const invite = testing.find(a => a.title === app)?.tester_link;
    if (result.ok && invite) out.innerHTML += ` <br>After we add you, <a href="${link(invite)}" target="_blank" rel="noopener">open the testing link</a>.`;
  });
}

/* ---------- chat ---------- */
const chat = document.createElement("section");
chat.className = "chat"; chat.hidden = true; chat.setAttribute("aria-label", "Chat with INNOVIXA");
chat.innerHTML = `<header>Chat with INNOVIXA <button type="button" aria-label="Close chat">×</button></header><div class="chat-log" aria-live="polite"></div>
  <form hidden><textarea aria-label="Your message" maxlength="1000" placeholder="Write your message" required></textarea><button class="button primary small">Send</button></form>`;
const toggle = document.createElement("button");
toggle.className = "chat-button"; toggle.type = "button"; toggle.setAttribute("aria-label", "Open chat");
toggle.innerHTML = `<svg viewBox="0 0 24 24" width="28" height="28" fill="#021024" aria-hidden="true"><path d="M4 3h16a2 2 0 012 2v11a2 2 0 01-2 2H9l-5 4v-4a2 2 0 01-2-2V5a2 2 0 012-2z"/></svg>`;
document.body.append(chat, toggle);
const log = $(".chat-log", chat), form = $("form", chat), box = $("textarea", chat);
let poll, shown;
function draw(messages) {
  const key = JSON.stringify(messages);
  if (key === shown) return;
  shown = key;
  log.innerHTML = `<div class="bubble">Hi! Send us a message. Our reply will show here and arrive in your email.</div>` +
    messages.map(m => `<div class="bubble ${m.from === "user" ? "me" : ""}">${esc(m.text)}</div>`).join("");
  log.scrollTop = log.scrollHeight;
}
async function fetchMessages() {
  if (chat.hidden || !user || document.hidden) return;
  const result = await api("messages").catch(() => null);
  if (result?.ok && user) draw(result.messages);
}
function chatView() {
  clearInterval(poll); shown = null;
  form.hidden = !user;
  if (chat.hidden) return;
  if (!user) { log.innerHTML = ""; signInButton(log); return; }
  draw([]); fetchMessages();
  poll = setInterval(fetchMessages, 20000);
}
toggle.addEventListener("click", () => { chat.hidden = !chat.hidden; chatView(); });
$("header button", chat).addEventListener("click", () => { chat.hidden = true; clearInterval(poll); toggle.focus(); });
box.addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); } });
form.addEventListener("submit", async e => {
  e.preventDefault();
  const button = $("button", form), text = box.value.trim();
  if (!text || button.disabled) return;
  button.disabled = true;
  const result = await api("send", { text }).catch(() => ({ error: "Message not sent. Check your connection and try again." }));
  button.disabled = false;
  if (result.ok) { box.value = ""; draw(result.messages); }
  else if (user) { log.insertAdjacentHTML("beforeend", `<p class="error">${esc(result.error)}</p>`); log.scrollTop = log.scrollHeight; shown = null; }
});

refreshUser(); videos(); projects(); apps();
})();
