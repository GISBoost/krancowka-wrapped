"""Investigate suspect slots (p10 > 600 s): real congestion or trip mis-assignment?

Reads tidy tables directly (needs trip_id and scheduled segment times, which out.duckdb drops).
Usage: .venv/Scripts/python tools/investigate_suspect.py --tidy tidy --out out --db <path>.duckdb --emit out/verified.json
Run after build_data.py, before ui_index.py (ui_index reads verified.json).
"""
import argparse, array, base64, glob, gzip, json, sys
from pathlib import Path
import duckdb

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "reference"))
import build_data as b  # noqa: E402  (same slot rules as the pipeline)

ap = argparse.ArgumentParser()
ap.add_argument("--tidy", required=True)
ap.add_argument("--out", default="out", help="build_data output (index.json, meta.json, s/)")
ap.add_argument("--db", required=True)
ap.add_argument("--emit", help="write verified.json (suspect slots allowed on the list)")
ap.add_argument("--reload", action="store_true")
a = ap.parse_args()

con = duckdb.connect(a.db)
con.execute("SET memory_limit='4GB'; SET threads=2")
if a.reload or not con.sql("select 1 from information_schema.tables where table_name='t'").fetchall():
    files = sorted(glob.glob(f"{a.tidy}/lodz_tidy_*.csv.gz"))
    text = {k: "VARCHAR" for k in ["route_short_name", "stop_id", "trip_id", "obs_local", "from_stop_id",
                                     "route_id", "route_group", "trip_headsign", "stop_name", "from_stop_name"]}
    for i, f in enumerate(files):
        sql = f"""SELECT CAST(service_date AS DATE) d, route_short_name line, CAST(direction_id AS TINYINT) dir,
          trip_id, stop_id, CAST(stop_sequence AS SMALLINT) seq,
          strftime(timezone('Europe/Warsaw', CAST(sched_dep AS TIMESTAMPTZ)), '%H:%M') t,
          CAST(delay_s AS INTEGER) delay_s, CAST(seg_time_s AS FLOAT) seg_s, CAST(sched_seg_time_s AS FLOAT) sched_seg_s,
          CAST(seg_dist_m AS FLOAT) dist_m, seg_status st, is_first_stop first,
          CAST(sched_headway_s AS FLOAT) sh, CAST(headway_s AS FLOAT) hw, CAST(trip_coverage AS FLOAT) cov
          FROM read_csv('{f}', header=true, types={text})
          WHERE day_type='WEEKDAY' AND delay_s IS NOT NULL AND abs(CAST(delay_s AS DOUBLE)) < 3600"""
        con.execute(("CREATE OR REPLACE TABLE t AS " if i == 0 else "INSERT INTO t ") + sql)
        print(f"{i+1}/{len(files)}", end="\r", flush=True)
# suspect slots, exactly as the site decides them (workday values of each slot file)
out = Path(a.out); meta = json.load(open(out / "meta.json")); sus = []
for line, dirs in json.load(open(out / "index.json", encoding="utf-8")).items():
    for d, e in dirs.items():
        for sid, _, path in e["stops"]:
            for t, blob in json.loads(gzip.decompress((out / path).read_bytes())).items():
                v = [x for i, x in enumerate(array.array("h", base64.b64decode(blob))) if x != b.MISSING and meta["classes"][i] == "work"]
                if len(v) >= b.MIN_SLOT_DAYS and b.slot_stats(v)["suspect"]: sus.append((line, int(d), sid, t))
con.execute("CREATE OR REPLACE TABLE s (line VARCHAR, dir TINYINT, stop_id VARCHAR, t VARCHAR)")
con.executemany("INSERT INTO s VALUES (?, ?, ?, ?)", sus)

# Per trip-day: delay at each suspect stop, delay at its earliest observed stop, running time ratio up to that stop.
con.execute("""CREATE OR REPLACE TABLE trip AS
WITH hit AS (SELECT t.d, t.trip_id, t.line, t.dir, t.stop_id, t.t, t.seq, t.delay_s dly, t.sh,
                    (s.line IS NOT NULL) sus
             FROM t LEFT JOIN s USING (line, dir, stop_id, t)
             WHERE NOT t.first AND t.t BETWEEN '14:30' AND '17:59'),
start AS (SELECT d, trip_id, arg_min(delay_s, seq) dstart, min(seq) seq0 FROM t WHERE NOT first GROUP BY ALL),
run AS (SELECT h.d, h.trip_id, h.seq, sum(x.seg_s) obs_s, sum(x.sched_seg_s) sch_s, sum(x.dist_m) m
        FROM hit h JOIN t x ON x.d=h.d AND x.trip_id=h.trip_id AND x.seq<=h.seq
        WHERE x.st='ok' AND x.sched_seg_s>0 GROUP BY ALL)
SELECT h.*, st.dstart, st.seq0, r.obs_s, r.sch_s, r.m FROM hit h JOIN start st USING (d, trip_id)
LEFT JOIN run r USING (d, trip_id, seq)""")

modes = json.load(open(out / "ui.json", encoding="utf-8")) if (out / "ui.json").exists() else {}
con.execute("CREATE OR REPLACE TABLE mode (line VARCHAR, mode VARCHAR)")
if modes: con.executemany("INSERT INTO mode VALUES (?, ?)", [(k, v["type"]) for k, v in modes.items()])

def show(title, q):
    print(f"\n## {title}"); con.sql(q).show(max_width=200)

show("Suspect vs other trips 14:30-18:00 (weekday): where does the delay come from?", """
SELECT CASE WHEN sus THEN 'suspect' ELSE 'other' END grp, count(*) n,
  round(median(dly)/60,1) med_delay_min, round(median(dstart)/60,1) med_delay_at_start_min,
  round(median(dly-dstart)/60,1) med_growth_min,
  round(100*avg(CASE WHEN dstart > 600 THEN 1 ELSE 0 END),1) pct_start_gt10min,
  round(sum(obs_s)/sum(sch_s),2) runtime_ratio,
  round(3.6*sum(m)/sum(obs_s),1) obs_kmh, round(3.6*sum(m)/sum(sch_s),1) sched_kmh
FROM trip GROUP BY 1""")

show("Suspect trips: share of the delay accumulated en route", """
SELECT round(100*sum(greatest(dly-dstart,0))/sum(dly),1) pct_en_route, round(100*sum(least(dstart,dly))/sum(dly),1) pct_late_start
FROM trip WHERE sus AND dly>0""")

show("Mis-assignment test: delay as multiple of scheduled headway (uniform -> ~20% within 0.1)", """
SELECT CASE WHEN sus THEN 'suspect' ELSE 'other dly>600' END grp, count(*) n,
  round(100*avg(CASE WHEN abs(dly/sh - round(dly/sh)) < 0.1 THEN 1 ELSE 0 END),1) pct_near_k_headways,
  round(median(sh)/60,1) med_headway_min
FROM trip WHERE sh BETWEEN 300 AND 1800 AND (sus OR dly>600) GROUP BY 1""")

show("Suspect slots by month: is it new-network only?", """
SELECT strftime(d,'%Y-%m') m, count(*) n, round(median(dly)/60,1) med_min FROM trip WHERE sus GROUP BY 1 ORDER BY 1""")

show("Per line (suspect trips): running time ratio and speed", """
SELECT line, count(*) n, round(median(dly)/60,1) med_min, round(median(dstart)/60,1) start_min,
  round(sum(obs_s)/sum(sch_s),2) ratio, round(3.6*sum(m)/sum(obs_s),1) kmh, round(3.6*sum(m)/sum(sch_s),1) sched_kmh
FROM trip WHERE sus GROUP BY 1 ORDER BY n DESC LIMIT 16""")

show("Same lines, same hours, non-suspect slots (are the whole lines slow?)", """
SELECT line, count(*) n, round(median(dly)/60,1) med_min, round(sum(obs_s)/sum(sch_s),2) ratio
FROM trip WHERE NOT sus AND line IN (SELECT DISTINCT line FROM s) GROUP BY 1 ORDER BY n DESC LIMIT 16""")

show("City context, 15:00-17:59 weekday, by mode", """
SELECT mode,
  count(*) n, round(median(dly)/60,1) med_min, round(100*avg(CASE WHEN dly>600 THEN 1 ELSE 0 END),1) pct_gt10,
  round(sum(obs_s)/sum(sch_s),2) ratio
FROM trip JOIN mode USING (line) WHERE t BETWEEN '15:00' AND '17:59' GROUP BY 1""")

# Verdict per suspect slot. Show it when the delay demonstrably builds up en route (vehicles slower than the
# timetable): median delay at the trip's first observed stop <= 10 min and running time >= 1.15x scheduled.
# Late-start slots stay hidden: without vehicle_id we cannot tell a late previous trip from a wrong assignment.
# ponytail: only 14:30-17:59 is analysed (95% of suspect slots); morning suspect slots stay hidden.
rows = con.sql("""SELECT line, dir, stop_id, t FROM trip WHERE sus GROUP BY ALL
                  HAVING median(dstart) <= 600 AND sum(obs_s) / sum(sch_s) >= 1.15 ORDER BY ALL""").fetchall()
ver = {}
for line, d, stop, t in rows: ver.setdefault(f"{line}/{d}_{stop}", []).append(t)
if a.emit:
    json.dump(ver, open(a.emit, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print(f"\nverified suspect slots shown: {len(rows)} of {con.execute('select count(*) from s').fetchall()[0][0]}")
