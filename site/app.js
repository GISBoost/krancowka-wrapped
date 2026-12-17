// Data loading, picker (line -> direction(s) -> stop -> time, once per direction), deep links, last choice.
import { decodeSlot, workObs, slotStats, listTimes } from "./stats.js";
import { openStories, fmtRange } from "./stories.js";

const DATA = "data/";
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const natural = (a, b) => a.localeCompare(b, "pl", { numeric: true });
const safe = (s) => s.replace(/[^A-Za-z0-9_-]/g, "_"); // same as build_data.safe
const LS = "krancowka-last-v2";

let ui, meta, city, verified;
// sel.legs[k] = {d, name, ids, s, t}; one leg = one direction
const sel = { l: null, legs: [], k: 0 };
const show = (id) => ["home", "pick", "stories"].forEach((s) => ($(s).hidden = s !== id));
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

// a circle in `color` grows from the tapped point over the screen, `fn` swaps the content, the circle fades
let busy = false;
function burst(ev, color, fn) {
  if (reduced || !ev?.clientX || busy) return busy ? undefined : fn();
  busy = true;
  const ph = $("phone"), r = ph.getBoundingClientRect(), o = document.createElement("div");
  o.className = "burst"; o.style.background = color;
  o.style.setProperty("--ox", `${ev.clientX - r.left}px`); o.style.setProperty("--oy", `${ev.clientY - r.top}px`);
  ph.append(o);
  o.addEventListener("animationend", async () => {
    try { await fn(); } finally { busy = false; o.classList.add("out"); setTimeout(() => o.remove(), 500); }
  }, { once: true });
}

// staggered entrance of the picker list and title (not on filter typing)
function enter() {
  const ch = $("choices");
  [...ch.children].forEach((c, i) => c.style.setProperty("--i", Math.min(i, 24)));
  for (const el of [ch, $("pick-title"), $("pick-step")]) { el.classList.remove("enter"); void el.offsetWidth; el.classList.add("enter"); }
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
const ver = (l, d, s) => verified[`${l}/${d}_${s}`] || [];
const stopFile = (l, d, s) => {
  const p = `s/${safe(l)}/${d}_${safe(s)}.json.gz`;
  if (!fileCache.has(p)) fileCache.set(p, getJSON(p));
  return fileCache.get(p);
};
const dirOf = (l, d) => ui[l]?.dirs[d];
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
  ch.className = "choices"; ch.innerHTML = ""; note.innerHTML = "";
  f.hidden = !(step === "line" || step === "stop");
  if (step === "line") {
    head("Którą linią jeździsz najczęściej?");
    f.placeholder = "Szukaj linii, np. 12 albo 86";
    const q = f.value.trim().toUpperCase(), lines = Object.keys(ui).sort(natural).filter((l) => l.toUpperCase().includes(q));
    for (const [type, label] of [["tram", "Tramwaje"], ["bus", "Autobusy"]]) {
      const ls = lines.filter((l) => ui[l].type === type);
      if (ls.length) ch.insertAdjacentHTML("beforeend", `<div class="sect">${label}</div>` + ls.map((l) => `<button class="choice line ${type}" data-v="${esc(l)}">${esc(l)}</button>`).join(""));
    }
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
    const q = f.value.trim().toLowerCase(), stops = dirOf(sel.l, leg().d).stops.filter((s) => s[0].toLowerCase().includes(q));
    const btn = (s) => `<button class="choice" data-v="${esc(s[0])}">${esc(s[0])}</button>`;
    const cur = stops.filter((s) => s[2]), old = stops.filter((s) => !s[2]);
    if (cur.length) ch.insertAdjacentHTML("beforeend", cur.map(btn).join(""));
    if (old.length) ch.insertAdjacentHTML("beforeend", `<div class="sect">Tylko w starym rozkładzie (do 4.10)</div>` + old.map(btn).join(""));
    note.innerHTML = `Kolejność jak na trasie. Nie ma pierwszego przystanku: tam opóźnienie nic nie mówi. <a href="metodyka.html#brak">Czemu czegoś nie widzę?</a>`;
  } else if (step === "time") {
    head("O której odjeżdża Twój kurs?");
    ch.classList.add("times"); ch.innerHTML = `<p class="fine">Wczytuję godziny…</p>`;
    const want = leg();
    stopTimes(sel.l, want.d, want.ids).then((times) => {
      if (step !== "time" || leg() !== want) return;
      want.times = times; ch.innerHTML = "";
      const cur = times.filter((x) => x.current), old = times.filter((x) => !x.current);
      const btn = (x) => `<button class="choice${x.current ? "" : " dim"}" data-v="${x.t}">${x.t}</button>`;
      if (!times.length) ch.innerHTML = `<p class="fine">Na tym przystanku żadna godzina nie ma jeszcze 20 dni roboczych z danymi. Spróbuj sąsiedniego przystanku.</p>`;
      if (cur.length) ch.insertAdjacentHTML("beforeend", `<div class="sect">Aktualny rozkład, dni robocze</div>` + cur.map(btn).join(""));
      if (old.length) ch.insertAdjacentHTML("beforeend", `<div class="sect">Wcześniejsze godziny (sprzed zmian rozkładu)</div>` + old.map(btn).join(""));
      enter();
      note.innerHTML = `Tylko godziny z co najmniej 20 dniami roboczymi z danymi (${fmtRange(meta.days[0], meta.days.at(-1))}). <a href="metodyka.html#brak">Nie ma Twojej godziny?</a>`;
    }).catch(fail);
  }
}

function go(s) { step = s; $("filter").value = ""; show("pick"); render(); $("choices").scrollTop = 0; enter(); }

$("choices").addEventListener("click", (ev) => {
  const b = ev.target.closest("button[data-v]"); if (!b) return;
  const v = b.dataset.v;
  const col = step === "time" ? "var(--red)" : ui[sel.l && step !== "line" ? sel.l : v]?.type === "tram" ? "var(--red)" : "var(--petrol)";
  burst(ev, col, () => choose(v));
});
function choose(v) {
  if (step === "line") {
    sel.l = v; sel.k = 0;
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
    if (sel.k + 1 < sel.legs.length) { sel.k++; go("stop"); } else return start(true);
  }
}
$("filter").addEventListener("input", render);
$("back").addEventListener("click", () => {
  if (step === "time") return go("stop");
  if (step === "stop" && sel.k > 0) { sel.k--; return go("time"); }
  if (step === "stop") return Object.keys(ui[sel.l].dirs).length > 1 ? go("dir") : go("line");
  if (step === "dir") return go("line");
  show("home");
});

// ---- stories ----
async function legInfo(l, g) {
  const file = await stopFile(l, g.d, g.s);
  if (!file[g.t] || !listTimes(file, meta, ver(l, g.d, g.s)).some((x) => x.t === g.t)) return null;
  const obs = workObs(decodeSlot(file[g.t]), meta);
  const e = dirOf(l, g.d);
  return { line: l, dir: g.d, stopId: g.s, stopName: g.name, headsign: e.headsign, time: g.t, obs, stats: slotStats(obs.map((o) => o.v)) };
}

async function start(push) {
  const legs = await Promise.all(sel.legs.map((g) => legInfo(sel.l, g)));
  if (legs.some((x) => !x)) { sel.k = 0; return go("stop"); }
  const q = "?l=" + encodeURIComponent(sel.l) + sel.legs.map((g, i) => {
    const n = i ? i + 1 : "";
    return `&d${n}=${g.d}&s${n}=${encodeURIComponent(g.s)}&t${n}=${g.t}`;
  }).join("");
  try { localStorage.setItem(LS, JSON.stringify({ q, label: `${sel.l} · ${sel.legs.map((g) => `${g.name} ${g.t}`).join(" ⇄ ")}` })); } catch {}
  push ? history.pushState({ stories: 1 }, "", q) : history.replaceState({ stories: 1 }, "", q);
  show("stories");
  const back = (s) => () => { history.replaceState(null, "", location.pathname); s === "line" ? go("line") : (sel.k = sel.legs.length - 1, go("time")); };
  openStories({ legs, meta, city }, { onClose: back("time"), onAgain: back("line") });
}
addEventListener("popstate", () => { if (!$("stories").hidden) { sel.k = sel.legs.length - 1; go("time"); } });

function fromQuery(p) {
  const l = p.get("l"); if (!l || !ui[l]) return false;
  sel.l = l; sel.legs = []; sel.k = 0;
  for (const n of ["", "2"]) {
    const d = p.get("d" + n), s = p.get("s" + n), t = p.get("t" + n);
    if (d == null) break;
    const st = stopById(l, d, s);
    if (!dirOf(l, d)) { go("dir"); return true; }
    if (!st || !t) { sel.legs.push({ d }); sel.k = sel.legs.length - 1; go("stop"); return true; }
    sel.legs.push({ d, s, t, name: st[0], ids: st[1] });
  }
  if (!sel.legs.length) { go("dir"); return true; }
  start(false); return true;
}

function fail(e) {
  console.error(e);
  $("go").disabled = true; $("go").textContent = "Nie udało się wczytać danych";
}

async function init() {
  [ui, meta, city, verified] = await Promise.all(["ui.json", "meta.json", "city.json", "verified.json"].map(getJSON));
  $("go").disabled = false; $("go").textContent = "Sprawdź swój kurs →";
  $("go").addEventListener("click", (e) => burst(e, "var(--paper)", () => go("line")));
  $("home-range").textContent = `Dane z nagrań GTFS-RT: ${city.n_days} dni, ${fmtRange(city.first, city.last)}.`;
  let last = null;
  try { last = JSON.parse(localStorage.getItem(LS)); } catch {}
  if (last?.q) {
    $("last").hidden = false; $("last").textContent = `Twój ostatni: ${last.label}`;
    $("last").addEventListener("click", () => fromQuery(new URLSearchParams(last.q)));
  }
  fromQuery(new URLSearchParams(location.search));
}
init().catch(fail);
