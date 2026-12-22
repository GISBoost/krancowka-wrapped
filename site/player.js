// Shared stories player (passenger app and city edition): number formats, tap/swipe/keys, hold to pause,
// progress bars, circle reveal. Expects the #stories markup (#bars, #close, #deck, #tap-l, #tap-r) on the page.
const $ = (id) => document.getElementById(id);
export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
export const nf1 = new Intl.NumberFormat("pl-PL", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
export const nf0 = new Intl.NumberFormat("pl-PL");
export const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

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
const FMT = { pct, mln: (x) => nf1.format(x) };

export const foot = `<footer class="sfoot"><span>KRAŃCÓWKA WRAPPED</span><span>Otwarte Dane Łódź</span></footer>`;
const OUTER = "M-10 30H280a90 90 0 0 1 0 180H-10";
export const loopSvg = (cls) => `<svg class="${cls}" viewBox="0 0 400 240" preserveAspectRatio="xMinYMid meet" aria-hidden="true"><path pathLength="1" d="${OUTER}" stroke="#EFE8D8"/><path pathLength="1" d="M-10 62H280a58 58 0 0 1 0 116H-10" stroke="#EAB141"/><path pathLength="1" d="M-10 94H280a26 26 0 0 1 0 52H-10" stroke="#1E1D26"/>${reduced ? "" : `<rect class="veh" x="-16" y="-9" width="32" height="18" rx="5"><animateMotion dur="9s" begin="0s" repeatCount="indefinite" rotate="auto" path="${OUTER}"/></rect>`}</svg>`;

// Polish typography: one-letter words (i, o, w, z, a, u) never end a line, numbers stay with their unit
const TIE = [[/(^|[\s(„])([aiouwzAIOUWZ]) /g, "$1$2\u00a0"], [/(\d) (min|h|km\/h|m|mln|dni|%)(?=[\s.,:;)]|$)/g, "$1\u00a0$2"], [/(^|\s)(na|do|od|po|we|ze) (?=\d)/g, "$1$2\u00a0"]];
export function tie(root) {
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    let t = n.textContent;
    for (const [re, to] of TIE) t = t.replace(re, to).replace(re, to); // twice: "a i o" chains
    if (t !== n.textContent) n.textContent = t;
  }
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

let state = null;
const DUR = 8000;

// counts up in the unit of the final value (no "58 min" -> "1,7 h" jump)
function countUp(el, delay) {
  const to = +el.dataset.count;
  const fmt = FMT[el.dataset.fmt] || (to >= 60 ? (m) => `${nf1.format(m / 60)} h` : hours);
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
  st.onShow?.(el, i);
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

// list = [{theme, cls?, hold?, html}]; onShow(el, i) runs each time a slide comes up. Returns the deck element.
export function openPlayer(list, { onClose, onShow } = {}) {
  closePlayer();
  const deck = $("deck"); deck.innerHTML = "";
  $("bars").innerHTML = list.map(() => "<i><b></b></i>").join("");
  const els = list.map((s) => {
    const el = document.createElement("article");
    el.className = `slide ${s.theme} ${s.cls || ""}`; el.innerHTML = s.html; deck.append(el); return el;
  });
  els.forEach((el) => { tie(el); el.querySelectorAll(".h").forEach(splitWords); });
  state = { list, els, bars: [...$("bars").querySelectorAll("b")], i: 0, t: 0, paused: false, held: false, kpause: false, onClose, onShow };
  go(0);
  state.raf = requestAnimationFrame(loop);
  return deck;
}

export function closePlayer() {
  if (state) cancelAnimationFrame(state.raf);
  state = null;
}

export const hold = () => { if (state) state.held = true; }; // stay on this slide while the user reads

// gestures on the whole story screen: short tap on a side = prev/next, hold = pause, horizontal swipe anywhere
// (also over the calendar) = prev/next. #stories has touch-action:none, so a swipe arrives as pointerup, not pointercancel.
let down = null, moved = false;
export const swiped = () => moved; // a click that ends a swipe must not also select a calendar day
const own = (t) => t.closest("#close, .actions, a, .sheet");
if ($("stories")) { // pages without a player (rankings) may import the formats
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
  $("close").addEventListener("click", () => { const cb = state?.onClose; closePlayer(); cb?.(); });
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
}
