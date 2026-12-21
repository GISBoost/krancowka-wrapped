// 1080x1920 share card drawn on <canvas> (not a DOM screenshot) + share/download/in-app fallback.
import { pct, mins, hours, PERSONAS } from "./stories.js";
import { delayClass } from "./stats.js";

const W = 1080, H = 1920, X = 90;
const C = { paper: "#EFE8D8", ink: "#1E1D26", red: "#D2382F", mustard: "#EAB141", night: "#121827", cls: ["#2E5E6F", "#4A8BB0", "#EAB141", "#F28A1E", "#E4412F", "#8A6BB8"] };
const F = (w, px) => `${w} ${px}px "Hanken Grotesk", Helvetica, Arial, sans-serif`;

const siteUrl = () => /^(localhost|127\.)/.test(location.hostname)
  ? "gisboost.github.io" // ponytail: local preview has no public address yet; real host is used once deployed
  : (location.host + location.pathname).replace(/index\.html$/, "").replace(/\/$/, "");

function wrap(g, text, maxW) {
  const lines = []; let cur = "";
  for (const w of text.split(" ")) {
    const t = cur ? cur + " " + w : w;
    if (g.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t;
  }
  return [...lines, cur];
}

// loop decoration and brand line (top safe zone, decorative only)
function deco(g, label = "KRAŃCÓWKA WRAPPED · ŁÓDŹ 2026") {
  g.lineWidth = 24; g.lineCap = "butt";
  [[C.paper, 96], [C.mustard, 62], [C.red, 28]].forEach(([col, r]) => {
    g.strokeStyle = col; g.beginPath(); g.moveTo(W + 10, 130 - r); g.lineTo(880, 130 - r);
    g.arc(880, 130, r, -Math.PI / 2, Math.PI / 2, true); g.lineTo(W + 10, 130 + r); g.stroke();
  });
  g.fillStyle = C.mustard; g.font = F(700, 30); g.letterSpacing = "5px";
  g.fillText(label, X, 150); g.letterSpacing = "0px";
}

export async function drawCard(info) {
  await Promise.all([F(800, 100), F(700, 40), F(400, 40)].map((f) => document.fonts.load(f, "ąęłńóśźż")));
  const { s, all: obs, line, legs, two } = info; // info = prep() from stories.js
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  c.setAttribute("role", "img");
  const g = c.getContext("2d");
  g.fillStyle = C.night; g.fillRect(0, 0, W, H);

  deco(g);

  // who
  g.font = F(800, 76); const bw = Math.max(150, g.measureText(line).width + 60);
  g.fillStyle = C.paper; g.beginPath(); g.roundRect(X, 300, bw, 120, 20); g.fill();
  g.fillStyle = C.ink; g.textAlign = "center"; g.fillText(line, X + bw / 2, 388); g.textAlign = "left";
  g.fillStyle = C.paper; g.font = F(800, 52);
  const nameX = X + bw + 34, nameW = W - X - nameX;
  const nl = wrap(g, two ? "Tam i z powrotem" : legs[0].stopName, nameW).slice(0, 2);
  nl.forEach((t, k) => g.fillText(t, nameX, 352 + k * 58 - (nl.length - 1) * 22));
  g.font = F(400, 36); g.globalAlpha = 0.85;
  const fit = (t) => { while (g.measureText(t).width > W - 2 * X) t = t.slice(0, -2) + "…"; return t; };
  legs.forEach((l, k) => g.fillText(fit(two ? `${l.time} · ${l.stopName} → ${l.headsign}` : `${l.time} · → ${l.headsign}`), X, 485 + k * 46));
  g.globalAlpha = 1;

  // on time
  g.fillStyle = C.paper; g.font = F(700, 44); g.fillText(two ? "Twoje kursy były o czasie w" : "Był o czasie w", X, 620);
  g.fillStyle = C.mustard; g.font = F(800, 330); g.letterSpacing = "-12px"; g.fillText(pct(s.ontime), X - 12, 900); g.letterSpacing = "0px";
  g.fillStyle = C.paper; g.font = F(700, 60); g.fillText(two ? "przejazdów" : "dni roboczych", X, 985);

  // two numbers
  const col = (x, big, small) => { g.font = F(800, 96); g.fillStyle = C.paper; g.fillText(big, x, 1135); g.font = F(400, 36); g.globalAlpha = .85; wrap(g, small, 420).forEach((t, k) => g.fillText(t, x, 1190 + k * 44)); g.globalAlpha = 1; };
  col(X, hours(s.waited_min), "czekania ponad rozkład");
  col(560, mins(s.median_s), "typowe opóźnienie");

  // persona
  const [pn, pl] = PERSONAS[s.persona];
  g.fillStyle = C.red; g.beginPath(); g.roundRect(X, 1262, W - 2 * X, 132, 22); g.fill();
  g.fillStyle = C.paper; g.font = F(700, 30); g.letterSpacing = "4px"; g.fillText("TYP PASAŻERA", X + 36, 1306); g.letterSpacing = "0px";
  g.font = F(800, 62); g.fillText(pn, X + 36, 1370);
  const pw = g.measureText(pn).width; g.font = F(400, 30); wrap(g, pl, W - 2 * X - 72 - Math.max(260, pw) - 30).slice(0, 2).forEach((t, k) => g.fillText(t, X + 36 + Math.max(260, pw) + 30, 1322 + k * 36));

  // mini calendar: one column per week, rows Mon..Fri
  const byDay = new Map();
  for (const o of obs) byDay.set(o.date, Math.max(byDay.get(o.date) ?? -Infinity, o.v)); // worse ride of the day
  const { meta } = info, cls = new Map(meta.days.map((d, i) => [d, meta.classes[i]])), work = [];
  for (let t = Date.parse(obs[0].date); t <= Date.parse(obs.at(-1).date); t += 864e5) {
    const d = new Date(t).toISOString().slice(0, 10), wd = new Date(t).getUTCDay();
    if (wd > 0 && wd < 6 && (!cls.has(d) || cls.get(d) === "work")) work.push(d);
  }
  const wk = (d) => Math.floor((Date.parse(d) / 864e5 + 3) / 7); // monday-based week number
  const w0 = wk(work[0]), nW = wk(work.at(-1)) - w0 + 1, cell = Math.min(32, Math.floor((W - 2 * X) / nW)) - 4;
  for (const d of work) {
    const v = byDay.get(d), x = X + (wk(d) - w0) * (cell + 4), y = 1424 + ((new Date(d).getUTCDay() + 6) % 7) * (cell + 4);
    if (v === undefined) { g.strokeStyle = "rgba(239,232,216,.35)"; g.lineWidth = 2; g.strokeRect(x + 1, y + 1, cell - 2, cell - 2); }
    else { g.fillStyle = C.cls[delayClass(v)]; g.fillRect(x, y, cell, cell); }
  }

  // source, range, address (kept above the bottom ~250 px)
  g.fillStyle = C.paper; g.font = F(800, 36); g.fillText(siteUrl(), X, 1620);
  g.globalAlpha = .8; g.font = F(400, 28);
  g.fillText(info.src, X, 1662);
  g.fillText("„O czasie” = od 1 min przed do 3 min po rozkładzie.", X, 1700);
  g.fillText("Dane: Otwarte Dane Łódź (GTFS-RT), przetworzone przez GISBoost.", X, 1738);
  g.globalAlpha = 1;
  c.setAttribute("aria-label", `Karta: linia ${line}, ${legs.map((l) => `${l.stopName} ${l.time}`).join(" i ")}, o czasie ${pct(s.ontime)}, typ ${pn}`);
  return c;
}

// city edition card; c = city_stories.json
export async function drawCityCard(c) {
  await Promise.all([F(800, 100), F(700, 40), F(400, 40)].map((f) => document.fonts.load(f, "ąęłńóśźż")));
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H; cv.setAttribute("role", "img");
  const g = cv.getContext("2d"), R = c.rankings, n1 = (x) => x.toLocaleString("pl-PL", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  g.fillStyle = C.night; g.fillRect(0, 0, W, H);
  deco(g, "KRAŃCÓWKA WRAPPED · MIASTO");

  g.fillStyle = C.paper; g.font = F(800, 120); g.letterSpacing = "-4px"; g.fillText("Łódź 2026", X, 380); g.letterSpacing = "0px";
  g.font = F(700, 44); g.fillText(`${n1(c.total_all_days.n / 1e6)} mln przyjazdów, o czasie`, X, 480);
  g.fillStyle = C.mustard; g.font = F(800, 330); g.letterSpacing = "-12px"; g.fillText(pct(c.total_all_days.ontime), X - 12, 770); g.letterSpacing = "0px";

  // clock: worst and best hour on workdays
  const hs = c.hours_workdays, lo = hs.reduce((a, b) => (b.ontime < a.ontime ? b : a)), hi = hs.reduce((a, b) => (b.ontime > a.ontime ? b : a));
  const col = (x, big, small) => { g.font = F(800, 96); g.fillStyle = C.paper; g.fillText(big, x, 930); g.font = F(400, 36); g.globalAlpha = .85; g.fillText(small, x, 980); g.globalAlpha = 1; };
  col(X, pct(lo.ontime), `o czasie o ${lo.hour}:00`);
  col(560, pct(hi.ontime), `o czasie o ${hi.hour}:00`);

  // four ranking rows
  const rows = [["Najszybszy tramwaj", R.fastest_tram[0], `${n1(R.fastest_tram[0].value)} km/h`],
    ["Najszybszy autobus", R.fastest_bus[0], `${n1(R.fastest_bus[0].value)} km/h`],
    ["Najpunktualniejsza", R.most_on_time[0], pct(R.most_on_time[0].value)],
    ["Najbardziej spóźniona", R.most_delayed[0], mins(R.most_delayed[0].value)]];
  rows.forEach(([label, x, v], k) => {
    const y = 1070 + k * 120;
    g.fillStyle = x.mode === "tram" ? C.red : "#2E5E6F"; g.beginPath(); g.roundRect(X, y, 150, 96, 18); g.fill();
    g.fillStyle = C.paper; g.font = F(800, 56); g.textAlign = "center"; g.fillText(x.line, X + 75, y + 68); g.textAlign = "left";
    g.font = F(700, 40); g.fillText(label, X + 180, y + 60);
    g.font = F(800, 48); g.fillStyle = C.mustard; g.textAlign = "right"; g.fillText(v, W - X, y + 64); g.textAlign = "left";
  });

  const range = `${c.first.slice(8, 10)}.${c.first.slice(5, 7)}–${c.last.slice(8, 10)}.${c.last.slice(5, 7)}.${c.last.slice(0, 4)}`;
  g.fillStyle = C.paper; g.font = F(800, 36); g.fillText(siteUrl(), X, 1620);
  g.globalAlpha = .8; g.font = F(400, 28);
  g.fillText(`${c.n_days} dni z danymi, ${range}. Rankingi: ${c.n_workdays} dni roboczych.`, X, 1662);
  g.fillText("„O czasie” = od 1 min przed do 3 min po rozkładzie.", X, 1700);
  g.fillText("Dane: Otwarte Dane Łódź (GTFS-RT), przetworzone przez GISBoost.", X, 1738);
  g.globalAlpha = 1;
  cv.setAttribute("aria-label", `Karta miasta: Łódź 2026, o czasie ${pct(c.total_all_days.ontime)} przyjazdów`);
  return cv;
}

const inApp = () => /FBAN|FBAV|FB_IAB|Instagram|TikTok|musical_ly|Bytedance|Line\//i.test(navigator.userAgent);

// what = {name: file name, text: share text; the site address is appended}
export async function shareCard(canvas, { name, text }) {
  const blob = await new Promise((r) => canvas.toBlob(r, "image/png"));
  const file = new File([blob], name, { type: "image/png" });
  if (inApp()) return sheet(blob);
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: "Krańcówka Wrapped 2026", text: `${text} https://${siteUrl()}` }); return; }
    catch (e) { if (e.name === "AbortError") return; }
  }
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

function sheet(blob) {
  const s = document.getElementById("sheet"), img = document.getElementById("sheet-img");
  img.src = URL.createObjectURL(blob); s.hidden = false;
  document.getElementById("sheet-close").onclick = () => { s.hidden = true; URL.revokeObjectURL(img.src); };
}
