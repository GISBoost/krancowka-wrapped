// node site/test_stats.mjs [out_dir]  -> checks stats.js against golden.json built by build_data.py
import { readFileSync, readdirSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { join } from "node:path";
import assert from "node:assert/strict";
import { decodeSlot, workObs, slotStats, listTimes, delayClass, bestWorst, median, MIN_SLOT_DAYS } from "./stats.js";

const out = process.argv[2] || "out";
const json = (p) => JSON.parse(readFileSync(join(out, p), "utf-8"));
const gz = (p) => JSON.parse(gunzipSync(readFileSync(join(out, p))).toString("utf-8"));
const meta = json("meta.json");
const verified = json("verified.json");
const golden = JSON.parse(readFileSync("reference/golden.json", "utf-8"));

// 1. example slot reproduces golden.example exactly
const g = golden.example;
const arr = decodeSlot(gz(`s/${g.line}/${g.dir}_${g.stop_id}.json.gz`)[g.time]);
const st = slotStats(workObs(arr, meta).map((o) => o.v));
for (const k of Object.keys(st)) assert.deepEqual(st[k], g[k], `example.${k}`);
console.log("ok example", g.line, g.time, st);

// small invariants
assert.equal(median([1, 2, 3, 4]), 2.5);
assert.deepEqual([-61, -60, 60, 61, 180, 181, 360, 361, 600, 601].map(delayClass), [5, 0, 0, 1, 1, 2, 2, 3, 3, 4]);
assert.deepEqual(bestWorst([-186, 120, 30, 30, 200]), { best: [2, 3], worst: [4] }); // early -3.1 min is not "best"
assert.equal(bestWorst([126, 126, 140, 126, 150]), null); // spread < 30 s


// 2. over all files: suspect slots never listed, counts equal golden.counts (pass --all, ~1 min)
if (process.argv.includes("--all")) {
  let shown = 0, suspect = 0, leaked = 0, unhidden = 0;
  for (const line of readdirSync(join(out, "s")))
    for (const f of readdirSync(join(out, "s", line))) {
      const file = gz(`s/${line}/${f}`);
      const ok = verified[`${line}/${f.replace(".json.gz", "")}`] || [];
      const listed = new Set(listTimes(file, meta, ok).map((x) => x.t));
      for (const [t, b] of Object.entries(file)) {
        const obs = workObs(decodeSlot(b), meta);
        if (obs.length < MIN_SLOT_DAYS) continue;
        const s = slotStats(obs.map((o) => o.v));
        if (s.suspect) { suspect++; if (listed.has(t) !== ok.includes(t)) leaked++; if (listed.has(t)) unhidden++; } else shown++;
      }
    }
  assert.equal(leaked, 0, "suspect slot listed iff verified");
  assert.equal(shown, golden.counts.shown, "shown");
  assert.equal(suspect, golden.counts.suspect, "suspect");
  console.log("ok all files", { shown, suspect, leaked, unhidden });
}
