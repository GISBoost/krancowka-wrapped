// Pure functions shared by the browser and node tests. Mirrors reference/build_data.py exactly.
export const ON_TIME = [-60, 180];
export const MISSING = -32768;
export const MIN_SLOT_DAYS = 20;
export const SUSPECT_P10 = 600;

const b64bytes = (s) =>
  typeof atob === "function"
    ? Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
    : new Uint8Array(Buffer.from(s, "base64"));

// base64(Int16 LE), one value per meta.days entry
export function decodeSlot(b64) {
  const b = b64bytes(b64);
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const out = new Array(b.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = dv.getInt16(i * 2, true);
  return out;
}

export function median(sorted) {
  const n = sorted.length, h = n >> 1;
  return n % 2 ? sorted[h] : (sorted[h - 1] + sorted[h]) / 2;
}

const round = (x, d) => Math.round(x * 10 ** d) / 10 ** d;

export function persona(ontime, early, med, p90) {
  if (early >= 0.15) return "sprinter";
  if (ontime >= 0.85) return "wybraniec";
  if (ontime < 0.5) return "stoik";
  if (p90 - med >= 300) return "hazardzista";
  return "realista";
}

export function slotStats(values) {
  const v = [...values].sort((a, b) => a - b), n = v.length;
  const med = median(v), p90 = v[Math.floor(0.9 * (n - 1))], p10 = v[Math.floor(0.1 * (n - 1))];
  const ontime = v.filter((x) => x >= ON_TIME[0] && x <= ON_TIME[1]).length / n;
  const early = v.filter((x) => x < ON_TIME[0]).length / n;
  return {
    n, ontime: round(ontime, 4), early: round(early, 4), median_s: med, p90_s: p90, p10_s: p10,
    worst_s: v[n - 1], waited_min: round(v.reduce((s, x) => s + Math.max(0, x), 0) / 60, 1),
    persona: persona(ontime, early, med, p90), suspect: p10 > SUSPECT_P10,
  };
}

// workday observations of one slot: [{i, date, v}]
export function workObs(arr, meta) {
  const o = [];
  arr.forEach((v, i) => { if (v !== MISSING && meta.classes[i] === "work") o.push({ i, date: meta.days[i], v }); });
  return o;
}

// "current timetable": >= 4 observations in the last 7 calendar days of the window
export function isCurrent(arr, meta) {
  const last = new Date(meta.days[meta.days.length - 1] + "T00:00:00Z");
  const from = new Date(last - 6 * 864e5).toISOString().slice(0, 10);
  return arr.filter((v, i) => v !== MISSING && meta.days[i] >= from).length >= 4;
}

// times a user may pick: enough workdays and not suspect, unless verified (tools/investigate_suspect.py)
export function listTimes(file, meta, verified = []) {
  const out = [];
  for (const t of Object.keys(file).sort()) {
    const arr = decodeSlot(file[t]);
    const obs = workObs(arr, meta);
    if (obs.length < MIN_SLOT_DAYS) continue;
    const st = slotStats(obs.map((o) => o.v));
    if (st.suspect && !verified.includes(t)) continue;
    out.push({ t, current: isCurrent(arr, meta), n: st.n });
  }
  return out;
}

// median delay per weekday Mon..Fri (0..4); null if any weekday has < minN observations
export function weekdayMedians(obs, minN = 5) {
  const b = [[], [], [], [], []];
  for (const o of obs) {
    const wd = (new Date(o.date + "T00:00:00Z").getUTCDay() + 6) % 7;
    if (wd < 5) b[wd].push(o.v);
  }
  if (b.some((x) => x.length < minN)) return null;
  return b.map((x) => ({ n: x.length, median_s: median([...x].sort((p, q) => p - q)) }));
}

// calendar class: 5 more than 1 min early, 0 -1..1 min, 1 1-3, 2 3-6, 3 6-10, 4 >10
export function delayClass(s) {
  const m = s / 60;
  return m < -1 ? 5 : m <= 1 ? 0 : m <= 3 ? 1 : m <= 6 ? 2 : m <= 10 ? 3 : 4;
}

// weekday slide: best/worst = typical delay closest to / furthest from the timetable (early counts too);
// days within 30 s of each other are "similar" and not ranked
export function bestWorst(medians, flat = 30) {
  // compared as shown on the slide (0,1 min): days that read the same are tied, not one picked at random
  const a = medians.map((x) => Math.round(Math.abs(x) / 6) * 6), lo = Math.min(...a), hi = Math.max(...a);
  if (hi - lo < flat) return null;
  return { best: a.flatMap((x, k) => (x === lo ? [k] : [])), worst: a.flatMap((x, k) => (x === hi ? [k] : [])) };
}

// line rank, 1 = most punctual; city.lines is sorted ascending by ontime
export function lineRank(lines, line) {
  const i = lines.findIndex((l) => l.line === line);
  return i < 0 ? null : { rank: lines.length - i, of: lines.length, ...lines[i] };
}
