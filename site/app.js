// Data loading, picker (line -> direction(s) -> stop -> time, once per direction), deep links, last choice.
import { decodeSlot, workObs, slotStats, listTimes } from "./stats.js";
import { openStories, closeStories, fmtRange } from "./stories.js";

const DATA = "data/";
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const natural = (a, b) => a.localeCompare(b, "pl", { numeric: true });
const safe = (s) => s.replace(/[^A-Za-z0-9_-]/g, "_"); // same as build_data.safe
const LS = "krancowka-last-v2";

let ui, meta, city, verified, ranked;
// sel.legs[k] = {d, name, ids, s, t}; one leg = one direction
const sel = { l: null, legs: [], k: 0 };
const show = (id) => ["home", "pick", "stories"].forEach((s) => ($(s).hidden = s !== id));
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

// screen change: the new screen is revealed from the right edge over a still copy of the old one
// (from the left when going back), the same wipe as going back in the stories
function swap(fn, rev = false) {
  const ph = $("phone"), screens = () => ["home", "pick", "stories"].map($).find((x) => !x.hidden);
  ph.querySelectorAll(".ghost").forEach((g) => g.remove());
  const cur = screens();
  if (reduced || !cur) return fn();
  const ghost = cur.cloneNode(true), list = cur.querySelector(".choices");
  ghost.removeAttribute("id"); ghost.querySelectorAll("[id]").forEach((e) => e.removeAttribute("id"));
  ghost.classList.add("ghost"); ghost.inert = true;
  cur.before(ghost);
  if (list) ghost.querySelector(".choices").scrollTop = list.scrollTop;
  fn();
  const now = screens(); if (!now) return ghost.remove();
  now.classList.remove("wipe-fwd", "wipe-rev"); void now.offsetWidth; now.classList.add(rev ? "wipe-rev" : "wipe-fwd");
  const end = () => { ghost.remove(); now.classList.remove("wipe-fwd", "wipe-rev"); };
  now.addEventListener("animationend", (e) => e.target === now && end(), { once: true }); setTimeout(end, 900);
}

async function getJSON(path) {
  const r = await fetch(DATA + path);
  if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`);
  let b = new Uint8Array(await r.arrayBuffer());
  if (b[0] === 0x1f && b[1] === 0x8b) // server may already have decoded it
    b = new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
  return JSON.parse(new TextDecoder().decode(b));
}
const fileCache = new Map();
const own = (o, k) => o != null && Object.hasOwn(o, k); // never resolve "constructor" & co. from a link
const ver = (l, d, s) => (own(verified, `${l}/${d}_${s}`) ? verified[`${l}/${d}_${s}`] : []);
const stopFile = (l, d, s) => {
  const p = `s/${safe(l)}/${d}_${safe(s)}.json.gz`;
  if (!fileCache.has(p)) fileCache.set(p, getJSON(p).catch((e) => { fileCache.delete(p); throw e; })); // a failed fetch is retried next time
  return fileCache.get(p);
};
const dirOf = (l, d) => (own(ui, l) && own(ui[l].dirs, d) ? ui[l].dirs[d] : undefined);
// search without Polish letters: "pilsudskiego" finds "Piłsudskiego", "-" matches a space
const norm = (s) => s.toLowerCase().replace(/ł/g, "l").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[-–/]/g, " ").replace(/\s+/g, " ").trim();
let flash = ""; // one-off message shown above the next list
const msg = (html) => `<div class="msg">${html}</div>`;
const stopByName = (l, d, name) => dirOf(l, d)?.stops.find((x) => x[0] === name);
const stopById = (l, d, id) => dirOf(l, d)?.stops.find((x) => x[1].includes(id));

// times of one stop name: union over its platforms, each time from the platform with most days
async function stopTimes(l, d, ids) {
  const best = new Map();
  for (const id of ids) {
    for (const x of listTimes(await stopFile(l, d, id), meta, ver(l, d, id))) {
      const b = best.get(x.t);
      if (!b || x.n > b.n) best.set(x.t, { ...x, s: id, current: x.current || !!b?.current });
    }
  }
  return [...best.values()].sort((a, b) => (a.t < b.t ? -1 : 1));
}

// ---- picker ----
let step = "line";
const lineOld = (l) => Object.values(ui[l].dirs).every((e) => e.stops.every((s) => !s[2]));
const leg = () => sel.legs[sel.k];
function head(stepTitle) {
  const parts = [];
  if (sel.l && step !== "line") parts.push(`${ui[sel.l].type === "tram" ? "Tramwaj" : "Autobus"} ${sel.l}`);
  if (leg() && (step === "stop" || step === "time")) parts.push(`→ ${dirOf(sel.l, leg().d).headsign}`);
  if (sel.legs.length > 1 && (step === "stop" || step === "time")) parts.push(`kurs ${sel.k + 1} z 2`);
  $("pick-step").textContent = parts.join(" · ") || "Twój kurs";
  $("pick-title").textContent = stepTitle;
}

function render() {
  const ch = $("choices"), f = $("filter"), note = $("pick-note");
  const fl = flash ? msg(flash) : ""; flash = "";
  ch.className = "choices"; ch.innerHTML = fl; note.innerHTML = "";
  f.hidden = !(step === "line" || step === "stop");
  if (step === "line") {
    head("Którą linią jeździsz najczęściej?");
    f.placeholder = "Szukaj linii, np. 12 albo 86";
    const q = f.value.trim().toUpperCase(), lines = Object.keys(ui).sort(natural).filter((l) => l.toUpperCase().includes(q));
    const btn = (l) => `<button class="choice line ${ui[l].type}${lineOld(l) ? " dim" : ""}" data-v="${esc(l)}">${esc(l)}</button>`;
    for (const [type, label] of [["tram", "Tramwaje"], ["bus", "Autobusy"]]) {
      const ls = lines.filter((l) => ui[l].type === type && !lineOld(l));
      if (ls.length) ch.insertAdjacentHTML("beforeend", `<div class="sect">${label}</div>` + ls.map(btn).join(""));
    }
    const old = lines.filter(lineOld);
    if (old.length) ch.insertAdjacentHTML("beforeend", `<div class="sect">Nie ma ich w ostatnich danych</div>` + old.map(btn).join(""));
    if (!lines.length) ch.insertAdjacentHTML("beforeend", msg("Nie ma takiej linii."));
    ch.classList.add("grid");
  } else if (step === "dir") {
    head("W którą stronę jeździsz?");
    const ds = Object.entries(ui[sel.l].dirs);
    for (const [d, e] of ds)
      ch.insertAdjacentHTML("beforeend", `<button class="choice" data-v="${d}">→ ${esc(e.headsign)}<small>z: ${esc(e.first)}<br>do: ${esc(e.last)}</small></button>`);
    if (ds.length > 1)
      ch.insertAdjacentHTML("beforeend", `<button class="choice both" data-v="both">⇄ W obie strony<small>Np. do pracy i z powrotem. Wybierzesz dwa kursy, a policzymy je razem.</small></button>`);
  } else if (step === "stop") {
    head(sel.k === 0 ? "Gdzie wsiadasz?" : "Gdzie wsiadasz w drodze powrotnej?");
    f.placeholder = "Szukaj przystanku";
    const q = norm(f.value), stops = dirOf(sel.l, leg().d).stops.filter((s) => norm(s[0]).includes(q));
    const btn = (s) => `<button class="choice" data-v="${esc(s[0])}">${esc(s[0])}</button>`;
    const cur = stops.filter((s) => s[2]), old = stops.filter((s) => !s[2]);
    if (cur.length) ch.insertAdjacentHTML("beforeend", cur.map(btn).join(""));
    if (old.length) ch.insertAdjacentHTML("beforeend", `<div class="sect">Rzadziej w ostatnich danych</div>` + old.map(btn).join(""));
    if (!stops.length) ch.insertAdjacentHTML("beforeend", msg("Nie ma takiego przystanku na tej linii."));
    note.innerHTML = `Kolejność jak na trasie. Nie ma pierwszego przystanku: tam opóźnienie nic nie mówi. <a href="metodyka.html#brak">Czemu czegoś nie widzę?</a>`;
  } else if (step === "time") {
    head("O której odjeżdża Twój kurs?");
    ch.classList.add("times"); ch.innerHTML = fl + `<p class="fine">Wczytuję godziny…</p>`;
    const want = leg();
    stopTimes(sel.l, want.d, want.ids).then((times) => {
      if (step !== "time" || leg() !== want) return;
      want.times = times; ch.innerHTML = fl;
      const cur = times.filter((x) => x.current), old = times.filter((x) => !x.current);
      const btn = (x) => `<button class="choice${x.current ? "" : " dim"}" data-v="${x.t}">${x.t}</button>`;
      if (!times.length) ch.innerHTML = `<p class="fine">Na tym przystanku żadna godzina nie ma jeszcze 20 dni roboczych z danymi. Spróbuj sąsiedniego przystanku.</p>`;
      if (cur.length) ch.insertAdjacentHTML("beforeend", `<div class="sect">Aktualny rozkład, dni robocze</div>` + cur.map(btn).join(""));
      if (old.length) ch.insertAdjacentHTML("beforeend", `<div class="sect">Rzadziej w ostatnich danych</div>` + old.map(btn).join(""));
      note.innerHTML = `Tylko godziny z co najmniej 20 dniami roboczymi z danymi (${fmtRange(meta.days[0], meta.days.at(-1))}). <a href="metodyka.html#brak">Nie ma Twojej godziny?</a>`;
    }).catch((e) => { if (step === "time" && leg() === want) offline(e, render); });
  }
}

// history: one entry per picker step and one for the stories, so the system Back walks back through the steps.
// state.n counts our own entries above the first one (0 = the next Back leaves the site).
let lastN = 0; // n of the entry on screen: popstate to a lower n is Back
function nav(st, url, how) {
  if (how === "none") return;
  const n = history.state?.n ?? 0;
  how === "push" ? history.pushState({ ...st, n: n + 1 }, "", url) : history.replaceState({ ...st, n }, "", url);
  lastN = history.state.n;
}
function go(s, how = "push", rev = false) {
  swap(() => { step = s; $("filter").value = ""; show("pick"); render(); $("choices").scrollTop = 0; }, rev);
  nav({ step: s, k: sel.k }, location.pathname, how);
}
const goHome = (how) => { swap(() => show("home"), true); nav({}, location.pathname, how); };

// no network: message and retry on the screen the user is on
function offline(e, retry) {
  console.error(e);
  show("pick"); $("filter").hidden = true; $("pick-note").innerHTML = "";
  $("choices").className = "choices";
  $("choices").innerHTML = msg(`Brak połączenia. Sprawdź internet i spróbuj jeszcze raz.<button class="btn btn-dark" id="retry">Spróbuj ponownie</button>`);
  $("retry").addEventListener("click", retry, { once: true });
}

$("choices").addEventListener("click", (ev) => {
  const b = ev.target.closest("button[data-v]"); if (!b) return;
  const v = b.dataset.v;
  choose(v);
});
function choose(v) {
  if (!v) return;
  if (step === "line") {
    sel.l = v; sel.k = 0;
    // the only analytics: which line was tapped on the first picker screen (GoatCounter event, no cookies)
    window.goatcounter?.count?.({ path: `krancowka-wrapped/linia-${v}`, title: `Krańcówka: linia ${v}`, event: true });
    const ds = Object.keys(ui[v].dirs);
    if (ds.length === 1) { sel.legs = [{ d: ds[0] }]; go("stop"); } else go("dir");
  } else if (step === "dir") {
    sel.k = 0; sel.legs = (v === "both" ? Object.keys(ui[sel.l].dirs) : [v]).map((d) => ({ d }));
    go("stop");
  } else if (step === "stop") {
    const st = stopByName(sel.l, leg().d, v);
    Object.assign(leg(), { name: st[0], ids: st[1], s: null, t: null }); go("time");
  } else if (step === "time") {
    const x = leg().times.find((y) => y.t === v);
    Object.assign(leg(), { t: v, s: x.s });
    if (sel.k + 1 < sel.legs.length) { sel.k++; go("stop"); } else return start("push");
  }
}
$("filter").addEventListener("input", render);
$("back").addEventListener("click", () => {
  if ((history.state?.n ?? 0) > 0) return history.back(); // popstate renders the previous step
  // first entry (opened from a link): step back without leaving the site
  if (step === "time") return go("stop", "replace", true);
  if (step === "stop" && sel.k > 0) { sel.k--; return go("time", "replace", true); }
  if (step === "stop") return Object.keys(ui[sel.l].dirs).length > 1 ? go("dir", "replace", true) : go("line", "replace", true);
  if (step === "dir") return go("line", "replace", true);
  goHome("replace");
});

// ---- stories ----
async function legInfo(l, g) {
  const file = await stopFile(l, g.d, g.s);
  if (!file[g.t] || !listTimes(file, meta, ver(l, g.d, g.s)).some((x) => x.t === g.t)) return null;
  const obs = workObs(decodeSlot(file[g.t]), meta);
  const e = dirOf(l, g.d);
  return { line: l, dir: g.d, stopId: g.s, stopName: g.name, headsign: e.headsign, time: g.t, obs, stats: slotStats(obs.map((o) => o.v)) };
}

// how: "push" from the picker, "replace" when opened from a link, "none" when the browser history brought us here
async function start(how) {
  let legs;
  try { legs = await Promise.all(sel.legs.map((g) => legInfo(sel.l, g))); }
  catch (e) { return offline(e, () => start(how)); }
  const bad = legs.findIndex((x) => !x);
  if (bad >= 0) { sel.k = bad; flash = "Nie znaleźliśmy tego kursu. Nie ma tej godziny w danych, wybierz ją jeszcze raz."; return go("time", how === "push" ? "push" : "replace"); }
  const q = "?l=" + encodeURIComponent(sel.l) + sel.legs.map((g, i) => {
    const n = i ? i + 1 : "";
    return `&d${n}=${g.d}&s${n}=${encodeURIComponent(g.s)}&t${n}=${g.t}`;
  }).join("");
  try { localStorage.setItem(LS, JSON.stringify({ q, label: `${sel.l} · ${sel.legs.map((g) => `${g.name} ${g.t}`).join(" ⇄ ")}` })); } catch {}
  nav({ stories: 1, from: how === "push" ? "pick" : history.state?.from }, q, how);
  const onClose = () => { // ✕: back to the time step; from the picker that is simply the previous history entry
    if (history.state?.from === "pick") return history.back();
    sel.k = sel.legs.length - 1; go("time", "replace");
  };
  // from the picker the slides wipe in like the picker's own steps; from a link they simply appear
  const open = () => { show("stories"); openStories({ legs, meta, city, ranked }, { onClose, onAgain: () => { sel.k = 0; go("line"); } }); };
  how === "push" ? swap(open) : open();
}
addEventListener("popstate", (e) => {
  const st = e.state, p = new URLSearchParams(location.search), rev = (st?.n ?? 0) < lastN;
  lastN = st?.n ?? 0;
  if (p.has("l")) { if ($("stories").hidden) fromQuery(p, "none"); return; } // Forward into the stories
  closeStories();
  const g = sel.legs[st?.k ?? 0], ok = st?.step === "line" || (sel.l && (st?.step === "dir" || (st?.step === "stop" && g) || (st?.step === "time" && g?.ids)));
  if (ok) { sel.k = st.k ?? 0; go(st.step, "none", rev); } else swap(() => show("home"), rev);
});

// a shared link; anything it does not name exactly is said, not silently replaced by another screen
function fromQuery(p, how = "replace") {
  const raw = p.get("l"); if (raw == null) return false;
  const l = Object.keys(ui).find((k) => k.toUpperCase() === raw.trim().toUpperCase()); // "55a" = "55A"
  const lost = "Nie znaleźliśmy tego kursu.";
  if (!l) { flash = `${lost} Nie ma linii „${esc(raw)}” w danych.`; go("line", how === "none" ? "replace" : how); return true; }
  sel.l = l; sel.legs = []; sel.k = 0;
  const step = (s, why) => { flash = `${lost} ${why}`; go(s, how === "none" ? "replace" : how); return true; };
  for (const n of ["", "2"]) {
    const d = p.get("d" + n), s = p.get("s" + n), t = p.get("t" + n);
    if (d == null) break;
    if (!dirOf(l, d)) return step(Object.keys(ui[l].dirs).length > 1 ? "dir" : "line", "Wybierz kierunek.");
    const st = stopById(l, d, s);
    sel.legs.push({ d }); sel.k = sel.legs.length - 1;
    if (!st) return step("stop", "Wybierz przystanek.");
    Object.assign(sel.legs[sel.k], { s, t, name: st[0], ids: st[1] });
    if (!t) return step("time", "Wybierz godzinę.");
  }
  if (!sel.legs.length) { if (Object.keys(ui[l].dirs).length > 1) return step("dir", "Wybierz kierunek."); sel.legs = [{ d: Object.keys(ui[l].dirs)[0] }]; return step("stop", "Wybierz przystanek."); }
  start(how); return true;
}

function fail(e) {
  console.error(e);
  $("go").disabled = false; $("go").textContent = "Brak połączenia. Spróbuj ponownie";
  $("go").onclick = () => location.reload();
}

async function init() {
  [ui, meta, city, verified, ranked] = await Promise.all(["ui.json", "meta.json", "city.json", "verified.json", "city_stories.json"].map(getJSON));
  ranked = ranked.lines; // the 94-line ranking of the city edition, so "your line" has the same place in both
  $("go").disabled = false; $("go").textContent = "Sprawdź swój kurs →";
  $("go").addEventListener("click", () => go("line"));
  history.replaceState({ n: history.state?.n ?? 0 }, "", location.href); lastN = history.state.n; // a reload keeps the old state; this page starts at home
  $("home-range").textContent = `Dane z ${city.n_days} dni, ${fmtRange(city.first, city.last)}.`;
  let last = null;
  try { last = JSON.parse(localStorage.getItem(LS)); } catch {}
  if (last?.q) {
    $("last").hidden = false; $("last").textContent = `Twój ostatni kurs: ${last.label}`;
    $("last").addEventListener("click", () => fromQuery(new URLSearchParams(last.q), "push"));
  }
  fromQuery(new URLSearchParams(location.search));
}
init().catch(fail);
