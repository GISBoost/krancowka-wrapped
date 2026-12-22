// Rankings page: every ranked line under one metric switch, tram/bus filter, all results of a line on tap,
// plus stops, sections and definitions. Data: data/city_stories.json.
import { esc, nf0, nf1, pct, mins, fmtRange, workdays, plural } from "../player.js";
import { load, NOTES, modeName, bullet, minutes } from "./miasto.js";

const $ = (id) => document.getElementById(id);
const sign = (x) => `${x >= 0 ? "+" : "−"}${nf0.format(Math.abs(Math.round(x * 100)))}%`;
// high = higher value ranks first; short = label inside a line's card
const M = [
  { k: "ontime", label: "Najpunktualniejsze", short: "o czasie", high: true, fmt: pct, def: "Udział przyjazdów od 1 min przed do 3 min po rozkładzie." },
  { k: "median_delay_s", label: "Najbardziej spóźnione", short: "mediana opóźnienia", high: true, fmt: mins, def: "Mediana opóźnienia na wszystkich przystankach poza pierwszym." },
  { k: "late5", label: "Najczęściej ponad 5 min spóźnienia", short: "ponad 5 min spóźnienia", high: true, fmt: pct, def: "Udział przyjazdów spóźnionych o ponad 5 min." },
  { k: "early", label: "Najbardziej pospieszne", short: "ponad minutę przed czasem", high: true, fmt: pct, def: "Udział przyjazdów ponad minutę przed rozkładem, bez ostatniego przystanku kursu." },
  { k: "spread_s", label: "Jak w zegarku (najmniejszy rozrzut)", short: "rozrzut p90 − p10", high: false, fmt: minutes, def: "Rozrzut: opóźnienie, którego nie przekracza 90% przyjazdów, minus to, którego nie przekracza 10%. Mały rozrzut = przewidywalna linia. Od końca: „Loteria”." },
  { k: "kmh", label: "Najszybsze", short: "średnia prędkość", high: true, fmt: (v) => `${nf1.format(v)} km/h`, def: "Suma odległości przez sumę czasu między przystankami, z postojami." },
  { k: "vs_plan", label: "Rozkład optymista", short: "jazda względem rozkładu", high: true, fmt: (v) => sign(v - 1), def: "O ile dłużej niż w rozkładzie trwa jazda między przystankami (czas rzeczywisty przez rozkładowy)." },
  { k: "gain_s", label: "Gubią po drodze", short: "zmiana opóźnienia na kursie", high: true, fmt: mins, def: "Mediana po kursach: opóźnienie na ostatnim minus na pierwszym obserwowanym przystanku (kursy z co najmniej 10 przystankami). Od końca: „Nadrabiają”." },
];
const ui = { metric: "ontime", mode: "", find: "", rev: false };
let C;

function renderLines() {
  const m = M.find((x) => x.k === ui.metric);
  const pool = C.lines.filter((x) => !ui.mode || x.mode === ui.mode);
  const has = pool.filter((x) => x[m.k] != null).sort((a, b) => (m.high !== ui.rev ? b[m.k] - a[m.k] : a[m.k] - b[m.k]) || a.line.localeCompare(b.line, "pl", { numeric: true }));
  const rows = [...has, ...pool.filter((x) => x[m.k] == null)];
  const q = ui.find.trim().toUpperCase();
  $("rk-def").textContent = `${m.def} ${ui.rev ? "Kolejność odwrócona." : ""}`;
  $("rk-list").innerHTML = rows.map((x, i) => {
    if (q && !x.line.toUpperCase().startsWith(q)) return "";
    const note = NOTES[x.line];
    return `<li><details><summary><span class="rk-n">${x[m.k] == null ? "–" : i + 1}.</span>${bullet(x)}<span class="rk-m">${modeName(x)}${note?.keys.includes(m.k) ? `<small>${note.text}</small>` : ""}</span><b>${x[m.k] == null ? "brak" : m.fmt(x[m.k])}</b></summary>
      <dl>${M.map((y) => `<dt>${y.short}</dt><dd>${x[y.k] == null ? "brak" : y.fmt(x[y.k])}</dd>`).join("")}<dt>dane</dt><dd>${nf0.format(x.n)} ${plural(x.n, "przyjazd", "przyjazdy", "przyjazdów")}, ${workdays(x.n_days)}</dd></dl>
      ${note ? `<p class="fine">Linia ${esc(x.line)}: ${note.text}.</p>` : ""}</details></li>`;
  }).join("");
}

function render() {
  const range = fmtRange(C.first, C.last);
  $("rk-src").textContent = `Dni robocze: ${C.n_workdays}, ${range}. ${C.n_ranked_lines} ${plural(C.n_ranked_lines, "linia", "linie", "linii")}: od 20 000 przyjazdów, obecne w co najmniej 60% dni roboczych i kursujące w ostatnich 10. Dotknij linii, żeby zobaczyć wszystkie jej wyniki.`;
  $("rk-metric").innerHTML = M.map((m) => `<option value="${m.k}">${m.label}</option>`).join("") + "";
  $("rk-metric").insertAdjacentHTML("afterend", ` <label class="rk-rev"><input type="checkbox" id="rk-rev"> od końca</label>`);
  const stop = (s) => `<li><span>${esc(s.name)}</span><b>${pct(s.value)}</b><small>${nf0.format(s.n)} ${plural(s.n, "przyjazd", "przyjazdy", "przyjazdów")}</small></li>`;
  $("rk-late").innerHTML = C.stops.latest.map(stop).join("");
  $("rk-early").innerHTML = C.stops.earliest.map(stop).join("");
  $("rk-sections").innerHTML = C.sections.map((s) => `<li><span>${esc(s.from)} → ${esc(s.to)}</span><b>${minutes(s.peak_s)}</b><small>o 15–17, a o 20–22 ${minutes(s.evening_s)} · ${nf0.format(Math.round(s.metres))} m · ${nf0.format(s.n_peak)} i ${nf0.format(s.n_evening)} ${plural(s.n_evening, "przejazd", "przejazdy", "przejazdów")}</small></li>`).join("");
  $("rk-defs").innerHTML = M.map((m) => `<li><b>${m.label}</b>: ${m.def}</li>`).join("")
    + `<li>Kursy, które apka pasażera ukrywa jako niewiarygodne (${nf0.format(C.hidden_departures)} godzin odjazdu), nie wchodzą do miar opóźnienia; do prędkości i odcinków tak.</li>`;
  renderLines();

  $("rk-metric").addEventListener("change", (e) => { ui.metric = e.target.value; renderLines(); });
  $("rk-rev").addEventListener("change", (e) => { ui.rev = e.target.checked; renderLines(); });
  $("rk-find").addEventListener("input", (e) => { ui.find = e.target.value; renderLines(); });
  document.querySelectorAll(".rk-seg button").forEach((b) => b.addEventListener("click", () => {
    ui.mode = b.dataset.mode;
    document.querySelectorAll(".rk-seg button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    renderLines();
  }));
}

load().then((c) => { C = c; render(); }).catch((e) => { $("rk-src").textContent = `Nie udało się wczytać danych: ${e.message}`; });
