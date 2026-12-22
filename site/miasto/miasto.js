// City edition: 13 slides from data/city_stories.json (reference/build_city.py), shared player and card.
import { esc, nf0, nf1, pct, mins, longDate, fmtRange, plural, workdays, foot, loopSvg, openPlayer } from "../player.js";
import { drawCityCard, shareCard } from "../card.js";

const $ = (id) => document.getElementById(id);

// lines whose ranking place needs context (docs/RAPORT_MIASTO_M1.md, gate 3; decision 2026-12-17)
export const NOTES = { "43": { keys: ["spread_s", "gain_s"], text: "głównie od października, po południu: część kursów rusza już spóźniona" } };
export const modeName = (x) => `${x.mode === "tram" ? "tramwaj" : "autobus"}${/^Z/.test(x.line) ? ", zastępcza" : ""}`;
export const bullet = (x) => `<span class="lb ${x.mode}">${esc(x.line)}</span>`;
export const minutes = (s) => `${nf1.format(s / 60)} min`;
export const dayName = (d) => new Intl.DateTimeFormat("pl-PL", { weekday: "long", timeZone: "UTC" }).format(new Date(d + "T00:00:00Z"));

export async function load() {
  const r = await fetch("../data/city_stories.json");
  if (!r.ok) throw new Error(`city_stories.json: HTTP ${r.status}`);
  return r.json();
}

// three places, the first with one big number; note for lines in NOTES
// rows read like miasto/rankingi.html: place, line, then the vehicle; under a "Tramwaje"/"Autobusy" heading
// (one=true) the vehicle is not repeated, only a replacement line says so
function podium(rows, fmt, key, one = false) {
  return `<ol class="podium">${rows.slice(0, 3).map((x, k) => {
    const what = one ? (/^Z/.test(x.line) ? "zastępcza" : "") : modeName(x);
    return `<li style="--r:${k}"><span class="pk">${k + 1}.</span>${bullet(x)}<span class="pn">${what}${NOTES[x.line]?.keys.includes(key) ? `<small>${NOTES[x.line].text}</small>` : ""}</span><b class="${k ? "" : "pv"}">${fmt(x.value)}</b></li>`;
  }).join("")}</ol>`;
}

function slides(c) {
  const range = fmtRange(c.first, c.last), R = c.rankings;
  const wsrc = `${workdays(c.n_workdays)}, ${range}. W rankingu ${c.n_ranked_lines} ${plural(c.n_ranked_lines, "linia", "linie", "linii")}: od 20 000 przyjazdów, kursujące jeszcze w grudniu.`;
  const rankSlide = (theme, kicker, h, rows, fmt, key, def) => ({ theme, html: `
    <div class="kicker anim">${kicker}</div>
    <h2 class="h anim d1">${h}</h2>
    ${podium(rows, fmt, key)}
    <p class="fine" style="margin-top:auto">${def} ${wsrc}</p>${foot}` });
  const kmh = (v) => `${nf1.format(v)} km/h`;
  const out = [];

  out.push({ theme: "t-red", cls: "cover", html: `
    <div class="kicker anim">Krańcówka Wrapped · Miasto</div>${loopSvg("cover-loop anim d1")}
    <h1 class="cover-brand anim d2">Łódź <span>2026</span></h1>
    <p class="lead anim d3">Rok całej komunikacji miejskiej: tramwaje i autobusy, ${nf0.format(c.n_ranked_lines)} ${plural(c.n_ranked_lines, "linia", "linie", "linii")} w rankingach.</p>
    <p class="fine anim d4">${c.n_days} dni z danymi, ${range}.</p>${foot}` });

  const T = c.total_all_days, mln = T.n / 1e6;
  out.push({ theme: "t-night", html: `
    <div class="kicker anim">Skala</div>
    <div class="big anim d1" data-count="${mln}" data-fmt="mln">${nf1.format(mln)}</div>
    <p class="lead anim d2">mln przyjazdów na przystanki</p>
    <p class="txt anim d3">O czasie było <b>${pct(T.ontime)}</b> z nich.</p>
    <p class="fine" style="margin-top:auto">Wszystkie dni (${c.n_days}), ${range}. „O czasie” = od 1 min przed do 3 min po rozkładzie. Pierwszy przystanek kursu pominięty.</p>${foot}` });

  const H = c.hours_workdays, lo = H.reduce((a, b) => (b.ontime < a.ontime ? b : a)), hi = H.reduce((a, b) => (b.ontime > a.ontime ? b : a));
  out.push({ theme: "t-paper", html: `
    <div class="kicker anim">Zegar miasta</div>
    <h2 class="h anim d1">O ${lo.hour}:00 o czasie tylko <span class="acc">${pct(lo.ontime)}</span>. O ${hi.hour}:00: ${pct(hi.ontime)}.</h2>
    <div class="clock anim d2">${H.map((x) => `<div class="${x === lo ? "lo" : x === hi ? "hi" : ""}"><i style="--h:${Math.round(x.ontime * 100)}%"></i><span>${x.hour % 3 === 0 || x === lo || x === hi ? x.hour : ""}</span></div>`).join("")}</div>
    <p class="fine anim d3">Słupek: udział przyjazdów o czasie według godziny odjazdu z rozkładu.</p>
    <p class="fine" style="margin-top:auto">Dni robocze (${c.n_workdays}), ${range}, wszystkie linie.</p>${foot}` });

  const sp = (m) => c.mode_speed.filter((x) => x.mode === m), bus = sp("bus"), tram = sp("tram");
  const pair = bus.map((b) => ({ hour: b.hour, bus: b.kmh, tram: tram.find((t) => t.hour === b.hour)?.kmh })).filter((x) => x.tram);
  const eq = pair.reduce((a, b) => (Math.abs(b.bus - b.tram) < Math.abs(a.bus - a.tram) ? b : a));
  const far = pair.reduce((a, b) => (b.bus - b.tram > a.bus - a.tram ? b : a));
  const xs = (h) => ((h - pair[0].hour) / (pair.at(-1).hour - pair[0].hour)) * 300, ymin = 14, ymax = 22, ys = (v) => 120 - ((v - ymin) / (ymax - ymin)) * 110;
  const path = (k) => pair.map((x, i) => `${i ? "L" : "M"}${xs(x.hour).toFixed(1)} ${ys(x[k]).toFixed(1)}`).join("");
  out.push({ theme: "t-ink", html: `
    <div class="kicker anim" style="color:var(--mustard)">Tramwaj kontra autobus</div>
    <h2 class="h anim d1">O ${eq.hour}:00 jadą tak samo. O ${far.hour}:00 autobus ucieka.</h2>
    <div class="vs anim d2"><div><b>${nf1.format(eq.tram)}</b><span>km/h o ${eq.hour}:00, tramwaj i autobus</span></div><div><b>${nf1.format(far.bus)}</b><span>km/h autobus o ${far.hour}:00 (tramwaj ${nf1.format(far.tram)})</span></div></div>
    <svg class="speed anim d3" viewBox="-34 -8 340 148" aria-label="Prędkość według godziny: autobus i tramwaj">${[14, 16, 18, 20, 22].map((v) => `<line class="grid" x1="0" x2="300" y1="${ys(v)}" y2="${ys(v)}"/><text class="ax" x="-8" y="${ys(v) + 3.5}" text-anchor="end">${v}</text>`).join("")}<text class="ax" x="0" y="${ys(22) - 7}">km/h</text><path d="${path("bus")}" class="bus"/><path d="${path("tram")}" class="tram"/>
      ${pair.filter((x) => x.hour % 3 === 0).map((x) => `<text x="${xs(x.hour)}" y="140" text-anchor="${x === pair[0] ? "start" : x === pair.at(-1) ? "end" : "middle"}">${x.hour}:00</text>`).join("")}</svg>
    <p class="fine anim d3"><span class="key bus"></span>autobus <span class="key tram"></span>tramwaj</p>
    <p class="fine" style="margin-top:auto">Średnia prędkość między przystankami, z postojami, według godziny odjazdu z rozkładu. Dni robocze (${c.n_workdays}), ${range}.</p>${foot}` });

  const speedDef = "Średnia prędkość: suma odległości przez sumę czasu między przystankami, z postojami.";
  const twoPods = (theme, kicker, h, kt, kb) => ({ theme, html: `
    <div class="kicker anim">${kicker}</div>
    <h2 class="h anim d1">${h}</h2>
    <div class="ph anim d2">Tramwaje</div>${podium(R[kt], kmh, "kmh", true)}
    <div class="ph anim d3">Autobusy</div>${podium(R[kb], kmh, "kmh", true)}
    <p class="fine" style="margin-top:auto">${speedDef} ${wsrc}</p>${foot}` });
  out.push(twoPods("t-paper", "Najszybsze", `Najszybsze: tramwaj ${esc(R.fastest_tram[0].line)} i autobus ${esc(R.fastest_bus[0].line)}`, "fastest_tram", "fastest_bus"));
  out.push(twoPods("t-night", "Najwolniejsze", `Najwolniejsze: tramwaj ${esc(R.slowest_tram[0].line)} i autobus ${esc(R.slowest_bus[0].line)}`, "slowest_tram", "slowest_bus"));

  const md = R.most_delayed;
  out.push(rankSlide("t-mustard", "Najbardziej spóźnione", `Linia ${esc(md[0].line)} spóźnia się typowo o ${minutes(md[0].value)}`, md, mins, "median_delay_s",
    "Mediana opóźnienia na wszystkich przystankach poza pierwszym."));
  const me = R.most_early;
  out.push(rankSlide("t-petrol", "Najbardziej pospieszne", `Linia ${esc(me[0].line)}: ${pct(me[0].value)} przyjazdów ponad minutę przed czasem`, me, pct, "early",
    "Udział przyjazdów ponad minutę przed rozkładem, bez ostatniego przystanku kursu."));
  const mo = R.most_on_time;
  out.push(rankSlide("t-paper", "Jak w Szwajcarii", `Linia ${esc(mo[0].line)}: <span class="acc">${pct(mo[0].value)}</span> przyjazdów o czasie`, mo, pct, "ontime",
    "Udział przyjazdów od 1 min przed do 3 min po rozkładzie."));
  const mu = R.most_unpredictable;
  out.push(rankSlide("t-ink", "Loteria", `Na linii ${esc(mu[0].line)} dobry i zły przyjazd dzieli nawet ${minutes(mu[0].value)}`, mu, minutes, "spread_s",
    "Rozrzut: opóźnienie, którego nie przekracza 90% przyjazdów, minus to, którego nie przekracza 10% (p90 − p10)."));

  out.push({ theme: "t-red", html: `
    <div class="kicker anim">Gdzie ginie popołudnie</div>
    <h2 class="h anim d1">Na tych odcinkach po południu jedzie się nawet ${nf0.format(Math.floor(Math.max(...c.sections.slice(0, 3).map((s) => s.peak_s / s.evening_s))))} razy dłużej niż wieczorem</h2>
    <ol class="sections anim d2">${c.sections.slice(0, 3).map((s) => `<li><span class="st">${esc(s.from)} → ${esc(s.to)}</span><span class="sv"><b>${minutes(s.peak_s)}</b> o 15–17 · ${minutes(s.evening_s)} o 20–22 · ${nf0.format(Math.round(s.metres))} m</span></li>`).join("")}</ol>
    <p class="fine" style="margin-top:auto">Mediana czasu przejazdu między dwoma przystankami, odjazdy 15:00–16:59 i 20:00–21:59. Dni robocze (${c.n_workdays}), ${range}. Dane nie mówią, dlaczego.</p>${foot}` });

  const w = c.worst_day, b = c.best_day;
  out.push({ theme: "t-paper", html: `
    <div class="kicker anim">Najgorszy i najlepszy dzień</div>
    <h2 class="h anim d1">${dayName(w.date).replace(/^./, (x) => x.toUpperCase())}, <span class="acc">${longDate(w.date)}</span>: o czasie tylko ${pct(w.ontime)}</h2>
    <p class="txt anim d2">Najlepiej było w ${dayName(b.date) === "niedziela" ? "niedzielę" : dayName(b.date)} ${longDate(b.date)}: <b>${pct(b.ontime)}</b>.</p>
    <div class="vs anim d3 vs-paper"><div><b>${pct(w.ontime)}</b><span>${longDate(w.date)}, ${nf0.format(w.n)} ${plural(w.n, "przyjazd", "przyjazdy", "przyjazdów")}</span></div><div><b>${pct(b.ontime)}</b><span>${longDate(b.date)}, ${nf0.format(b.n)} ${plural(b.n, "przyjazd", "przyjazdy", "przyjazdów")}</span></div></div>
    <p class="fine" style="margin-top:auto">Udział przyjazdów o czasie w całym mieście. Wszystkie dni (${c.n_days}), ${range}.</p>${foot}` });

  out.push({ theme: "t-red", cls: "slide-card", hold: Infinity, html: `
    <div class="kicker">Karta miasta</div>
    <div class="card-prev" id="card-prev"></div>
    <div class="actions"><button class="btn btn-light" id="share">Udostępnij kartę</button><a class="btn btn-ghost" href="rankingi.html">Wszystkie rankingi</a><a class="btn btn-ghost" href="../">Sprawdź swój kurs</a></div>
    <p class="fine links" style="font-size:14px">Źródło danych: Urząd Miasta Łodzi, otwarte.miasto.lodz.pl. Przetworzone przez GISBoost. Projekt nieoficjalny, niezwiązany z MPK ani ZDiT. <a href="../metodyka.html#miasto">Jak to liczymy</a></p>` });
  return out;
}

async function main() {
  let c;
  try { c = await load(); }
  catch (e) { $("deck").innerHTML = `<article class="slide t-red on"><h2 class="h">Nie udało się wczytać danych.</h2><p class="txt">${esc(e.message)}</p></article>`; return; }
  let canvas = null;
  const deck = openPlayer(slides(c), {
    onClose: () => (location.href = "rankingi.html"),
    onShow: (el) => {
      if (el.querySelector("#card-prev") && !el.querySelector("canvas")) drawCityCard(c).then((x) => { canvas = x; el.querySelector("#card-prev").append(x); });
    },
  });
  deck.querySelector("#share").addEventListener("click", async () => {
    if (canvas) await shareCard(canvas, { name: "krancowka-wrapped-lodz-2026.png", text: `Łódź 2026: ${pct(c.total_all_days.ontime)} przyjazdów o czasie. Zobacz całe miasto:` });
  });
}
if ($("deck")) main();
