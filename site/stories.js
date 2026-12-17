// Slides 1-9 and the stories player (tap, swipe, keys, hold to pause, progress bars).
import { weekdayMedians, delayClass, bestWorst, lineRank, slotStats } from "./stats.js";
import { drawCard, shareCard } from "./card.js";

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const nf1 = new Intl.NumberFormat("pl-PL", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const nf0 = new Intl.NumberFormat("pl-PL");
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

export const pct = (x) => `${Math.round(x * 100)}%`;
export const mins = (s) => (Math.abs(s) < 3 ? "0 min" : `${s > 0 ? "+" : "−"}${nf1.format(Math.abs(s) / 60)} min`);
export const longDate = (d) => new Intl.DateTimeFormat("pl-PL", { day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(d + "T00:00:00Z"));
export const fmtRange = (a, b) => { const f = (d) => `${d.slice(8, 10)}.${d.slice(5, 7)}`; return `${f(a)}–${f(b)}.${b.slice(0, 4)}`; };
export function plural(n, one, few, many) {
  const t = n % 10, h = n % 100;
  return n === 1 ? one : t >= 2 && t <= 4 && !(h >= 12 && h <= 14) ? few : many;
}
export const workdays = (n) => `${nf0.format(n)} ${plural(n, "dzień roboczy", "dni robocze", "dni roboczych")}`;
export const hours = (m) => (m >= 60 ? `${nf1.format(m / 60)} h` : `${Math.round(m)} min`);

// u = "dni" (one leg) or "przejazdów" (both directions pooled)
export const PERSONAS = {
  sprinter: ["Sprinter", "Twój kurs nie czeka. Ty też nie możesz.", (s, u) => `W ${pct(s.early)} ${u} kurs był ponad minutę przed czasem.`],
  wybraniec: ["Wybraniec", "Są tacy, którzy mają dobrze.", (s, u) => `O czasie w ${pct(s.ontime)} ${u}. To co najmniej 85%.`],
  stoik: ["Stoik", "Czekasz. Nie narzekasz. No, prawie.", (s, u) => `O czasie w ${pct(s.ontime)} ${u}, czyli rzadziej niż co drugi raz.`],
  hazardzista: ["Hazardzista", "Raz na styk, raz herbata na przystanku.", (s) => `Typowo ${mins(s.median_s)}, ale co dziesiąty raz ${mins(s.p90_s)} albo więcej.`],
  realista: ["Realista", "Parę minut w tę czy w tamtą.", (s, u) => `O czasie w ${pct(s.ontime)} ${u}. W 9 na 10 ${u} najwyżej ${mins(s.p90_s)}.`],
};

// One or two legs (both directions). Two legs are pooled as rides: every observed ride counts once,
// so a day with both rides weighs twice. The calendar shows the worse ride of each day.
export function prep(info) {
  const { legs } = info, two = legs.length > 1;
  const all = legs.flatMap((g, k) => g.obs.map((o) => ({ ...o, leg: k }))).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.leg - b.leg));
  const s = two ? slotStats(all.map((o) => o.v)) : legs[0].stats;
  const days = new Set(all.map((o) => o.date)).size;
  const range = fmtRange(all[0].date, all.at(-1).date);
  const rides = (n) => `${nf0.format(n)} ${plural(n, "przejazd", "przejazdy", "przejazdów")}`;
  const src = two ? `${rides(s.n)} w ${nf0.format(days)} ${plural(days, "dniu roboczym", "dniach roboczych", "dniach roboczych")} z danymi, ${range}.` : `${workdays(s.n)} z danymi, ${range}.`;
  return { ...info, line: legs[0].line, two, all, s, days, range, src, u: two ? "przejazdów" : "dni" };
}
export const legLabel = (g) => `→ ${g.headsign} · ${g.time}`;
const WD = ["pn", "wt", "śr", "cz", "pt"];
const WD_IN = ["w poniedziałki", "we wtorki", "w środy", "w czwartki", "w piątki"];

const foot = `<footer class="sfoot"><span>KRAŃCÓWKA WRAPPED</span><span>Otwarte Dane Łódź</span></footer>`;
const OUTER = "M-10 30H280a90 90 0 0 1 0 180H-10";
const loopSvg = (cls) => `<svg class="${cls}" viewBox="0 0 400 240" aria-hidden="true"><path pathLength="1" d="${OUTER}" stroke="#EFE8D8"/><path pathLength="1" d="M-10 62H280a58 58 0 0 1 0 116H-10" stroke="#EAB141"/><path pathLength="1" d="M-10 94H280a26 26 0 0 1 0 52H-10" stroke="#1E1D26"/>${reduced ? "" : `<rect class="veh" x="-16" y="-9" width="32" height="18" rx="5" visibility="hidden"><set attributeName="visibility" to="visible" begin="2s"/><animateMotion dur="9s" begin="2s" repeatCount="indefinite" rotate="auto" path="${OUTER}"/></rect>`}</svg>`;

function calendar(P) {
  const { all: obs, meta } = P;
  const byDay = new Map();
  const detail = new Map(); // two legs: "07:55 +3,0 min · 16:20 +1,2 min"
  for (const o of obs) {
    byDay.set(o.date, Math.max(byDay.get(o.date) ?? -Infinity, o.v));
    if (P.two) detail.set(o.date, [...(detail.get(o.date) || []), `${P.legs[o.leg].time} ${mins(o.v)}`]);
  }
  const first = new Date(obs[0].date + "T00:00:00Z");
  first.setUTCDate(first.getUTCDate() - ((first.getUTCDay() + 6) % 7)); // Monday
  const last = obs.at(-1).date, cls = new Map(meta.days.map((d, i) => [d, meta.classes[i]]));
  const worstDay = [...byDay].reduce((a, b) => (b[1] > a[1] ? b : a))[0];
  const mo = new Intl.DateTimeFormat("pl-PL", { month: "short", timeZone: "UTC" });
  let rows = 0, hol = false, html = `<span></span>${WD.map((w) => `<span class="wd">${w}</span>`).join("")}`, i = 0, prevM = -1;
  for (const d = first; d.toISOString().slice(0, 10) <= last; d.setUTCDate(d.getUTCDate() + 7)) {
    rows++; const m = d.getUTCMonth();
    html += `<span class="mo">${m !== prevM ? mo.format(d).replace(".", "") : ""}</span>`; prevM = m;
    for (let k = 0; k < 5; k++) {
      const x = new Date(d); x.setUTCDate(d.getUTCDate() + k);
      const ds = x.toISOString().slice(0, 10);
      if (ds < obs[0].date || ds > last) { html += `<button class="off" tabindex="-1" aria-hidden="true"></button>`; continue; }
      if (cls.has(ds) && cls.get(ds) !== "work") { hol = true; html += `<button class="hol" style="--i:${i++}" data-d="${ds}" data-h="1" aria-label="${ds}: święto"></button>`; continue; }
      const v = byDay.get(ds);
      html += v === undefined
        ? `<button class="na" style="--i:${i++}" data-d="${ds}" aria-label="${ds}: brak danych"></button>`
        : `<button class="k${delayClass(v)}${ds === worstDay ? " worst" : ""}" style="--i:${i++}" data-d="${ds}" data-v="${v}"${P.two ? ` data-x="${detail.get(ds).join(" · ")}"` : ""} aria-label="${ds}: ${P.two ? detail.get(ds).join(", ") : mins(v)}"></button>`;
    }
  }
  return { html, rows, hol };
}

function slides(P) {
  const { s, all: obs, city, meta, line, legs, two, range, src, u } = P;
  const nWork = meta.classes.filter((c) => c === "work").length;
  const cityRange = fmtRange(city.first, city.last);
  const out = [];

  out.push({ theme: "t-red", cls: "cover", html: `
    <div class="kicker anim">Łódź · 2026</div>${loopSvg("cover-loop anim d1")}
    <h1 class="cover-brand anim d2">Krańcówka<br>Wrapped <span>2026</span></h1>
    <div class="pill anim d3"><span class="bullet">${esc(line)}</span><div>${legs.map((g) => `${esc(g.stopName)} · ${g.time}<br><span style="font-weight:400">→ ${esc(g.headsign)}</span>`).join('<br>')}</div></div>
    <p class="fine anim d4">Dni robocze, ${range}.</p>${foot}` });

  const lr = city.lines.find((l) => l.line === line);
  let cmp = "";
  if (lr) {
    const d = s.ontime - lr.ontime_workdays;
    const w = two ? "Twoje kursy wypadają" : "Twoja godzina wypada";
    cmp = `<p class="txt anim d3">Cała linia ${esc(line)} w dni robocze: <b>${pct(lr.ontime_workdays)}</b>. ${d > 0.05 ? `${w} lepiej niż średnia linii.` : d < -0.05 ? `${w} gorzej niż średnia linii.` : `${w} blisko średniej linii.`}</p>`;
  }
  out.push({ theme: "t-night", html: `
    <div class="kicker anim">Twój kurs</div>
    <h2 class="h anim d1">${two ? `Twoje kursy linii ${esc(line)} były o czasie` : `Linia ${esc(line)} o ${legs[0].time} była o czasie`}</h2>
    <div class="big anim d2" data-count="${s.ontime}" data-fmt="pct">${pct(s.ontime)}</div>
    <p class="lead anim d2">${two ? "przejazdów w dni robocze" : "dni roboczych"}</p>
    ${legs.some((g) => g.stats.suspect) ? `<p class="txt anim d3"><b>${two ? "Jeden z tych kursów" : "Ten kurs"} w 9 na 10 dni ma ponad 10 min spóźnienia.</b> Sprawdziliśmy w danych: opóźnienie narasta w trakcie jazdy, pojazdy jadą wolniej, niż zakłada rozkład.</p>` : ""}${two ? `<p class="txt anim d3">${legs.map((g) => `${esc(legLabel(g))}: <b>${pct(g.stats.ontime)}</b> (${workdays(g.stats.n)})`).join("<br>")}</p>` : ""}${cmp}
    <p class="fine anim d4">${src}${lr ? ` Cała linia: wszystkie przystanki i kursy, ${workdays(nWork)}, ${cityRange}.` : ""}<br>„O czasie” = od 1 min przed do 3 min po rozkładzie.</p>${foot}` });

  const worst = obs.reduce((a, b) => (b.v > a.v ? b : a)), cal = calendar(P);
  out.push({ theme: "t-paper", cls: "slide-cal", hold: 10000, html: `
    <div class="kicker anim">Każde pole to jeden dzień roboczy</div>
    <h2 class="h anim d1">Najgorzej było ${longDate(worst.date)}${two ? ` (${esc(legs[worst.leg].time)})` : ""}: <span class="acc">${mins(worst.v)}</span></h2>
    <div class="cal-wrap"><div class="cal" id="cal" style="grid-template-rows:auto repeat(${cal.rows},minmax(0,1fr));max-height:calc(${cal.rows} * 30px + 24px)">${cal.html}</div>
    <div class="legend anim d3">${[[5, "przed czasem"], [0, "±1 min"], [1, "1–3"], [2, "3–6"], [3, "6–10"], [4, ">10"]].map(([k, t]) => `<span><i style="background:var(--c${k})"></i>${t}</span>`).join("")}${cal.hol ? `<span><i style="background:var(--paper-2);box-shadow:inset 0 0 0 1px rgba(30,29,38,.3)"></i>święto</span>` : ""}<span><i class="na-i" style="background:repeating-linear-gradient(135deg,transparent 0 3px,rgba(30,29,38,.35) 3px 4px);box-shadow:inset 0 0 0 1px rgba(30,29,38,.3)"></i>brak danych</span></div>
    <div class="cal-info anim d3" id="cal-info">Dotknij pola albo przesuń dalej.</div></div>
    <p class="fine anim d4">${src}${two ? " Kolor: gorszy z dwóch kursów danego dnia." : ""} Brak danych nie oznacza, że kursu nie było.</p>${foot}` });

  if (s.waited_min >= 10) out.push({ theme: "t-mustard", html: `
    <div class="kicker anim">Czekanie</div>
    <div class="mid anim d1" data-count="${s.waited_min}" data-fmt="hours">${hours(s.waited_min)}</div>
    <p class="lead anim d2">${two ? `ponad rozkład łącznie w ${nf0.format(s.n)} przejazdach tymi dwoma kursami.` : `ponad rozkład, gdyby każdy z tych ${nf0.format(s.n)} dni roboczych zaczynał się od tego kursu.`}</p>
    <div class="mid anim d3" style="margin-top:4cqh">${mins(s.median_s)}</div><p class="lead anim d3">typowe opóźnienie (mediana)</p>
    <p class="txt anim d4">Co dziesiąty ${two ? "przejazd" : "dzień"}: <b>${mins(s.p90_s)}</b> albo więcej.</p>
    <p class="fine anim d4">${src} Suma opóźnień; przyjazdy przed czasem liczone jako 0.</p>${foot}` });

  const wk = weekdayMedians(obs);
  if (wk) {
    const ms = wk.map((w) => w.median_s), bw = bestWorst(ms), best = bw?.best ?? [], worstD = bw?.worst ?? [];
    const lo = Math.min(0, ...ms), hi = Math.max(60, ...ms);
    const days = (ks) => ks.map((k) => WD_IN[k]).join(" i ");
    out.push({ theme: "t-ink", html: `
      <div class="kicker anim" style="color:var(--mustard)">Dzień tygodnia</div>
      <h2 class="h anim d1">${bw ? `Najlepiej ${days(best)}, najgorzej ${days(worstD)}` : "Dni tygodnia są do siebie podobne"}</h2>
      <div class="wk anim d2">${wk.map((w, k) => `<div class="${best.includes(k) ? "best" : worstD.includes(k) ? "worst" : ""}"><span>${WD[k]}</span><span class="bar"><b style="--w:${Math.max(4, ((w.median_s - lo) / (hi - lo)) * 100)}%"></b></span><em>${mins(w.median_s)}</em></div>`).join("")}</div>
      <p class="fine anim d3" style="margin-top:3cqh">Mediana opóźnienia${bw ? ". Najlepiej = najbliżej rozkładu, także gdy przed czasem" : ", różnice poniżej 30 s"}. Liczba ${two ? "przejazdów" : "dni"}: ${wk.map((w, k) => `${WD[k]} ${w.n}`).join(", ")}. ${range}.</p>${foot}` });
  }

  const r = lineRank(city.lines, line);
  if (r) {
    let n = 0;
    const L = city.lines, row = (i) => `<div class="${L[i].line === line ? "me" : ""}" style="--r:${n++}"><span>${L.length - i}. linia ${esc(L[i].line)}</span><span>${pct(L[i].ontime)}</span></div>`;
    const ids = [...new Set([L.length - 1, r.of - r.rank - 1, r.of - r.rank, r.of - r.rank + 1, 0])].filter((i) => i >= 0 && i < L.length).sort((a, b) => b - a);
    let rows = "", prev = null;
    for (const i of ids) { if (prev !== null && prev - i > 1) rows += `<div class="gap">⋯</div>`; rows += row(i); prev = i; }
    out.push({ theme: "t-paper", html: `
      <div class="kicker anim">Twoja linia</div>
      <h2 class="h anim d1">Linia ${esc(line)}: <span class="acc">${r.rank}. miejsce</span> na ${r.of}</h2>
      <p class="lead anim d2" style="font-weight:400">pod względem punktualności w całej Łodzi.</p>
      <div class="rank anim d3">${rows}</div>
      <p class="fine anim d4" style="margin-top:auto">Udział przyjazdów o czasie, wszystkie przystanki i dni (${city.n_days}, ${cityRange}). Linie z co najmniej 50 000 obserwacji.</p>${foot}` });
  }

  const hw = new Map(city.hours_workdays);
  const vs = hw.has(16) && hw.has(21) ? `<div class="vs anim d3"><div><b>${pct(hw.get(16))}</b><span>o czasie o 16:00</span></div><div><b>${pct(hw.get(21))}</b><span>o czasie o 21:00</span></div></div><p class="fine anim d3">Dni robocze, wszystkie linie, godzina odjazdu z rozkładu.</p>` : "";
  out.push({ theme: "t-night", html: `
    <div class="kicker anim">Twoja Łódź</div>
    <h2 class="h anim d1">Najgorszy dzień miasta: <span class="acc">${longDate(city.worst_day[0])}</span></h2>
    <p class="txt anim d2">O czasie tylko <b>${pct(city.worst_day[1])}</b> przyjazdów. Najlepszy był ${longDate(city.best_day[0])}: <b>${pct(city.best_day[1])}</b>.</p>
    ${vs}
    <p class="txt anim d4">Cała Łódź: <b>${pct(city.ontime)}</b> przyjazdów o czasie, średnia prędkość między przystankami <b>${nf1.format(city.speed_kmh)} km/h</b>.</p>
    <p class="fine anim d4" style="margin-top:auto">${city.n_days} dni z danymi, ${cityRange}, ${nf0.format(city.n_obs)} przyjazdów na przystanki.</p>${foot}` });

  const [pname, pline, pwhy] = PERSONAS[s.persona];
  out.push({ theme: "t-petrol", html: `
    <div class="kicker anim">Twój typ pasażera</div>
    <div class="mid stamp" style="font-size:min(${Math.min(20, 128 / pname.length).toFixed(1)}cqw,12cqh)">${pname}</div>
    <p class="lead anim d2">${pline}</p>
    <p class="txt anim d3">${pwhy(s, u)}</p>
    <p class="fine anim d4" style="margin-top:3cqh">Typy: Sprinter, Wybraniec, Stoik, Hazardzista, Realista. Reguły sprawdzane po kolei, opisane w „Jak to liczymy”.</p>
    <p class="fine anim d4">${src}</p>${foot}` });

  out.push({ theme: "t-red", hold: Infinity, html: `
    <div class="kicker">Twoja karta</div>
    <div class="card-prev" id="card-prev"></div>
    <div class="actions"><button class="btn btn-light" id="share">Udostępnij kartę</button><button class="btn btn-ghost" id="again">Sprawdź inny kurs</button></div>
    <p class="fine links" style="font-size:14px">Źródło danych: Urząd Miasta Łodzi, otwarte.miasto.lodz.pl. Przetworzone przez GISBoost. Projekt nieoficjalny, niezwiązany z MPK ani ZDiT. <a href="metodyka.html">Jak to liczymy</a></p>` });
  return out;
}

// wrap each word of a headline (keeping inline markup) so it can rise into place
function splitWords(h) {
  let k = 0;
  const walk = (n) => [...n.childNodes].forEach((c) => {
    if (c.nodeType === 1) return walk(c);
    if (c.nodeType !== 3 || !c.textContent.trim()) return;
    const f = document.createDocumentFragment();
    for (const part of c.textContent.split(/([ \t\n]+)/)) {
      if (!part) continue;
      if (/^[ \t\n]+$/.test(part)) { f.append(part); continue; }
      const w = document.createElement("span"); w.className = "w"; w.style.setProperty("--w", k++);
      const i = document.createElement("span"); i.textContent = part; w.append(i); f.append(w);
    }
    c.replaceWith(f);
  });
  walk(h);
}

// ---- player ----
let state = null;
const DUR = 8000;

// counts up in the unit of the final value (no "58 min" -> "1,7 h" jump)
function countUp(el, delay) {
  const to = +el.dataset.count;
  const fmt = el.dataset.fmt === "pct" ? pct : to >= 60 ? (m) => `${nf1.format(m / 60)} h` : hours;
  if (reduced) return;
  const t0 = performance.now() + delay, T = 1600; // starts once the number has risen in
  const tick = (t) => {
    const k = Math.min(1, Math.max(0, (t - t0) / T)), e = 1 - (1 - k) ** 4;
    el.textContent = fmt(to * e);
    if (k < 1 && el.isConnected) requestAnimationFrame(tick);
    else el.classList.add("pop");
  };
  requestAnimationFrame(tick);
}

const setLight = (i) => {
  const light = ["t-paper", "t-mustard"].includes(state.list[i].theme);
  $("bars").classList.toggle("on-light", light); $("close").classList.toggle("on-light", light);
};

// next slide opens as a circle from the tap point; going back wipes in from the left (as in Claude Wrapped).
// The reverse class is "rev": "back" is the picker's round back button and would restyle the slide.
function go(i, origin) {
  const st = state;
  if (i < 0) i = 0;
  if (i >= st.list.length || i === st.i && st.started) return;
  const prev = st.started ? st.els[st.i] : null, rev = i < st.i;
  st.i = i; st.t = 0; st.held = false; st.started = true;
  st.els.forEach((x, k) => { if (k !== i && x !== prev) x.classList.remove("on", "leaving", "entering", "rev", "now"); });
  prev?.classList.remove("entering", "rev", "now");
  const el = st.els[i];
  el.classList.remove("entering", "rev", "leaving", "now");
  el.querySelectorAll(".wk b").forEach((b) => { b.style.transition = "none"; b.style.width = "0"; });
  void el.offsetWidth;
  el.querySelectorAll(".wk b").forEach((b) => (b.style.transition = ""));
  el.classList.add("on");
  if (!prev) el.classList.add("now"); // first slide: nothing to reveal over, start the rises at once
  if (prev && !reduced) {
    prev.classList.add("on", "leaving");
    el.style.setProperty("--ox", `${origin?.x ?? 72}%`); el.style.setProperty("--oy", `${origin?.y ?? 62}%`);
    el.classList.add("entering"); if (rev) el.classList.add("rev");
    const tok = (st.tok = (st.tok || 0) + 1); // a later go() owns the classes; stale timers must not touch them
    const done = () => { if (st.tok !== tok || state !== st) return; prev.classList.remove("on", "leaving"); el.classList.remove("entering", "rev"); setLight(st.i); };
    el.addEventListener("animationend", (e) => e.target === el && done(), { once: true });
    setTimeout(done, 1200);
    setTimeout(() => st.tok === tok && state === st && setLight(i), rev ? 350 : 500); // bars follow the new slide once it covers them
  } else { prev?.classList.remove("on", "leaving"); setLight(i); }
  st.bars.forEach((b, k) => (b.style.width = k < i ? "100%" : "0"));
  el.querySelectorAll(".pop").forEach((x) => x.classList.remove("pop"));
  el.querySelectorAll("[data-count]").forEach((x) => countUp(x, prev ? 450 : 100));
  el.querySelectorAll(".wk b").forEach((b) => requestAnimationFrame(() => (b.style.width = b.style.getPropertyValue("--w"))));
  if (el.querySelector("#card-prev") && !el.querySelector("canvas")) {
    drawCard(st.info).then((c) => { st.canvas = c; el.querySelector("#card-prev").append(c); });
  }
}

function loop(now) {
  const st = state; if (!st) return;
  const dt = document.hidden ? 0 : Math.min(100, now - (st.last || now)); st.last = now; // time away in another app does not count
  const dur = st.list[st.i].hold || DUR;
  const stopped = st.held || st.kpause;
  if (!st.paused && !stopped && dur !== Infinity) {
    st.t += dt;
    st.bars[st.i].style.width = `${Math.min(100, (st.t / dur) * 100)}%`;
    if (st.t >= dur) go(st.i + 1);
  } else if (dur === Infinity) st.bars[st.i].style.width = "100%";
  st.raf = requestAnimationFrame(loop);
}

export function openStories(raw, { onClose, onAgain }) {
  closeStories();
  const info = prep(raw), list = slides(info);
  const deck = $("deck"); deck.innerHTML = "";
  $("bars").innerHTML = list.map(() => "<i><b></b></i>").join("");
  const els = list.map((s) => {
    const el = document.createElement("article");
    el.className = `slide ${s.theme} ${s.cls || ""}`; el.innerHTML = s.html; deck.append(el); return el;
  });
  els.forEach((el) => el.querySelectorAll(".h").forEach(splitWords));
  state = { info, list, els, bars: [...$("bars").querySelectorAll("b")], i: 0, t: 0, paused: false, held: false, kpause: false, onClose };

  // calendar: tap a day to read its value (colour is never the only cue)
  const cal = deck.querySelector("#cal");
  cal?.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-d]"); if (!b || moved) return;
    cal.querySelectorAll(".sel").forEach((x) => x.classList.remove("sel")); b.classList.add("sel");
    const d = new Intl.DateTimeFormat("pl-PL", { weekday: "short", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(b.dataset.d + "T00:00:00Z"));
    deck.querySelector("#cal-info").textContent = b.dataset.h ? `${d}: święto, inny rozkład` : b.dataset.v === undefined ? `${d}: brak danych` : `${d}: ${b.dataset.x || mins(+b.dataset.v)}`;
    deck.querySelector("#cal-info").textContent += " · pauza";
    state.held = true; // stay on this slide while reading
  });
  deck.querySelector("#share").addEventListener("click", async () => { if (state.canvas) await shareCard(state.canvas, info); });
  deck.querySelector("#again").addEventListener("click", () => { closeStories(); onAgain(); });

  go(0);
  state.raf = requestAnimationFrame(loop);
}

export function closeStories() {
  if (state) cancelAnimationFrame(state.raf);
  state = null;
}

// gestures on the whole story screen: short tap on a side = prev/next, hold = pause, horizontal swipe anywhere
// (also over the calendar) = prev/next. #stories has touch-action:none, so a swipe arrives as pointerup, not pointercancel.
let down = null, moved = false;
const own = (t) => t.closest("#close, .actions, a, .sheet");
$("stories").addEventListener("pointerdown", (e) => {
  if (!state || own(e.target) || !e.isPrimary) return;
  moved = false;
  down = { x: e.clientX, y: e.clientY, t: performance.now(), side: e.target.closest(".tap")?.id };
  state.paused = true;
});
$("stories").addEventListener("pointerup", (e) => {
  if (!state || !down) return;
  const dx = e.clientX - down.x, dy = e.clientY - down.y, dt = performance.now() - down.t;
  state.paused = false;
  if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) { moved = true; state.kpause = false; go(state.i + (dx < 0 ? 1 : -1)); }
  else if (dt < 300 && down.side) {
    const r = $("deck").getBoundingClientRect();
    state.kpause = false;
    go(state.i + (down.side === "tap-l" ? -1 : 1), { x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 });
  }
  down = null;
});
$("stories").addEventListener("pointercancel", () => { if (state) state.paused = false; down = null; });
$("close").addEventListener("click", () => { const cb = state?.onClose; closeStories(); cb?.(); });
addEventListener("keydown", (e) => {
  if (!state || $("stories").hidden) return;
  const sheet = $("sheet");
  if (e.key === "Escape" && !sheet.hidden) return $("sheet-close").click(); // close the image sheet, not the stories under it
  if (!sheet.hidden) return;
  if (e.key === "ArrowRight") go(state.i + 1);
  else if (e.key === "ArrowLeft") go(state.i - 1);
  else if (e.key === " " && !e.target.closest("button, a, input")) { e.preventDefault(); state.kpause = !state.kpause; state.held = false; }
  else if (e.key === "Escape") $("close").click();
});
