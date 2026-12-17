#!/usr/bin/env python3
"""Reference pipeline for Petla: easy-GTFS-RT tidy tables -> static site data.

  python build_data.py fetch --manifest manifest.json --city lodz --tidy tidy/ [--until 2026-12-22]
  python build_data.py build --manifest manifest.json --city lodz --tidy tidy/ --out out/ [--until ...]

Needs: pip install duckdb. manifest.json = https://gisboost.github.io/gtfs-dashboard/manifest.json
"""
import argparse, array, base64, concurrent.futures as cf, datetime as dt, gzip, json, os, re, statistics, urllib.request
from pathlib import Path
import duckdb

ON_TIME = (-60, 180)      # seconds, inclusive
MAX_ABS_DELAY = 3600      # rows with |delay| >= this are dropped
MIN_DAY_ROWS = 100_000    # Lodz: a normal day has 110k-200k usable rows; recalibrate per city
MIN_SLOT_DAYS = 20        # a departure is shown only with this many observed days
SUSPECT_P10 = 600         # 90% of days later than this -> suspect, hide until checked by hand
MISSING = -32768
HOLIDAYS = {"2026-08-15", "2026-11-01", "2026-11-11", "2026-12-24", "2026-12-25", "2026-12-26",
            "2027-01-01", "2027-01-06"}

def day_list(args):
    m = json.load(open(args.manifest, encoding="utf-8"))
    return [d for d in m["cities"][args.city]["days"]
            if d.get("status") == "ok" and d["assets"].get("tidy_table")
            and (not args.until or d["date"] <= args.until)]

def fetch(args):
    Path(args.tidy).mkdir(parents=True, exist_ok=True)
    def one(d):
        url = d["assets"]["tidy_table"]; dst = Path(args.tidy) / url.rsplit("/", 1)[1]
        if not dst.exists():
            tmp = dst.with_suffix(".part"); urllib.request.urlretrieve(url, tmp); tmp.rename(dst)
    with cf.ThreadPoolExecutor(6) as ex:
        list(ex.map(one, day_list(args)))

def day_class(d):
    if d.isoformat() in HOLIDAYS or d.weekday() == 6: return "sun"
    return "sat" if d.weekday() == 5 else "work"

def load(args):
    con = duckdb.connect(str(args.out).rstrip("/\\") + ".duckdb")  # outside out/, never deployed
    con.execute("SET memory_limit='4GB'; SET threads=2")
    text = ["route_short_name", "stop_id", "stop_name", "obs_local", "route_id", "from_stop_id",
            "route_group", "trip_id", "trip_headsign"]
    types = {k: "VARCHAR" for k in text}
    files = [str(Path(args.tidy) / d["assets"]["tidy_table"].rsplit("/", 1)[1]) for d in day_list(args)]
    for i, f in enumerate(files):
        sql = f"""SELECT CAST(service_date AS DATE) d, route_short_name line, CAST(direction_id AS TINYINT) dir,
          trip_headsign headsign, stop_id, stop_name, CAST(stop_sequence AS SMALLINT) seq,
          strftime(timezone('Europe/Warsaw', CAST(sched_dep AS TIMESTAMPTZ)), '%H:%M') t,
          CAST(delay_s AS INTEGER) delay_s, CAST(seg_time_s AS FLOAT) seg_time_s,
          CAST(seg_dist_m AS FLOAT) seg_dist_m, seg_status, is_first_stop
          FROM read_csv('{f}', header=true, types={types})"""
        con.execute(("CREATE OR REPLACE TABLE obs AS " if i == 0 else "INSERT INTO obs ") + sql)
    con.execute(f"CREATE OR REPLACE TABLE good AS SELECT d FROM obs GROUP BY d HAVING count(*) >= {MIN_DAY_ROWS}")
    con.execute(f"""CREATE OR REPLACE VIEW f AS SELECT obs.* FROM obs JOIN good USING (d)
        WHERE delay_s IS NOT NULL AND NOT is_first_stop AND abs(delay_s) < {MAX_ABS_DELAY}""")
    return con

def persona(ontime, early, med, p90):
    if early >= 0.15: return "sprinter"
    if ontime >= 0.85: return "wybraniec"
    if ontime < 0.50: return "stoik"
    if p90 - med >= 300: return "hazardzista"
    return "realista"

def slot_stats(values):
    v = sorted(values); n = len(v)
    med, p90, p10 = statistics.median(v), v[int(0.9 * (n - 1))], v[int(0.1 * (n - 1))]
    ontime = sum(ON_TIME[0] <= x <= ON_TIME[1] for x in v) / n
    early = sum(x < ON_TIME[0] for x in v) / n
    return dict(n=n, ontime=round(ontime, 4), early=round(early, 4), median_s=med, p90_s=p90, p10_s=p10,
                worst_s=v[-1], waited_min=round(sum(max(0, x) for x in v) / 60, 1),
                persona=persona(ontime, early, med, p90), suspect=p10 > SUSPECT_P10)

def safe(s): return re.sub(r"[^A-Za-z0-9_-]", "_", s)

def build(args):
    out = Path(args.out); (out / "s").mkdir(parents=True, exist_ok=True)
    con = load(args)
    days = [r[0] for r in con.execute("SELECT d FROM good ORDER BY d").fetchall()]
    idx = {d: i for i, d in enumerate(days)}
    cur = con.execute("""SELECT line, dir, stop_id, t, d, CAST(round(median(delay_s)) AS INTEGER)
                         FROM f GROUP BY ALL ORDER BY line, dir, stop_id, t, d""")
    key, slots, personas, counts = None, {}, {}, dict(files=0, slots=0, shown=0, suspect=0)
    def flush():
        if key is None: return
        line, d_, stop = key; enc = {}
        for t, arr in slots.items():
            vals = [x for x, i in zip(arr, range(len(arr))) if x != MISSING and day_class(days[i]) == "work"]
            counts["slots"] += 1
            if len(vals) >= MIN_SLOT_DAYS:
                st = slot_stats(vals)
                if st["suspect"]: counts["suspect"] += 1
                else:
                    counts["shown"] += 1; personas[st["persona"]] = personas.get(st["persona"], 0) + 1
            enc[t] = base64.b64encode(arr.tobytes()).decode()
        p = out / "s" / safe(line); p.mkdir(exist_ok=True)
        (p / f"{d_}_{safe(stop)}.json.gz").write_bytes(gzip.compress(json.dumps(enc).encode(), 6, mtime=0))
        counts["files"] += 1
    while rows := cur.fetchmany(200_000):
        for line, d_, stop, t, d, v in rows:
            if (line, d_, stop) != key:
                flush(); key, slots = (line, d_, stop), {}
            if t not in slots: slots[t] = array.array("h", [MISSING]) * len(days)
            slots[t][idx[d]] = v
    flush()

    index = {}
    for line, d_, stop, name, head, seq in con.execute("""SELECT line, dir, stop_id, any_value(stop_name),
            mode(headsign), median(seq) FROM f GROUP BY line, dir, stop_id ORDER BY line, dir, 6""").fetchall():
        e = index.setdefault(line, {}).setdefault(str(d_), dict(headsign=head, stops=[]))
        e["stops"].append([stop, name, f"s/{safe(line)}/{d_}_{safe(stop)}.json.gz"])

    q = lambda s: con.execute(s).fetchall()
    share = f"avg(CAST(delay_s BETWEEN {ON_TIME[0]} AND {ON_TIME[1]} AS INTEGER))"
    daily = [(str(d), round(o, 4), n) for d, o, n in q(f"SELECT d, {share}, count(*) FROM f GROUP BY d ORDER BY d")]
    lines = [dict(line=l, ontime=round(o, 4), median_s=m, n=n) for l, o, m, n in q(
        f"SELECT line, {share}, median(delay_s), count(*) FROM f GROUP BY line HAVING count(*) >= 50000 ORDER BY 2")]
    work = [d for d in days if day_class(d) == "work"]
    con.execute("CREATE OR REPLACE TEMP TABLE wd (d DATE)"); con.executemany("INSERT INTO wd VALUES (?)", [[d] for d in work])
    # slot figures are workdays only, so the "whole line" comparison needs the same days
    lw = dict(q(f"SELECT line, {share} FROM f JOIN wd USING (d) GROUP BY line"))
    for row in lines:
        row["ontime_workdays"] = round(lw[row["line"]], 4)
    hours = [(int(h), round(o, 4)) for h, o in q(
        f"SELECT substr(t,1,2), {share} FROM f JOIN wd USING (d) GROUP BY 1 HAVING count(*) >= 50000 ORDER BY 1")]
    speed = q("SELECT sum(seg_dist_m)/sum(seg_time_s)*3.6 FROM obs JOIN good USING (d) WHERE seg_status='ok'")[0][0]
    city = dict(city=args.city, first=str(days[0]), last=str(days[-1]), n_days=len(days),
                n_obs=q("SELECT count(*) FROM f")[0][0],
                ontime=round(q(f"SELECT {share} FROM f")[0][0], 4), speed_kmh=round(speed, 2),
                worst_day=min(daily, key=lambda x: x[1]), best_day=max(daily, key=lambda x: x[1]),
                hours_workdays=hours, lines=lines, daily=daily)
    meta = dict(days=[str(d) for d in days], classes=[day_class(d) for d in days], on_time_s=ON_TIME,
                missing=MISSING, min_slot_days=MIN_SLOT_DAYS, suspect_p10_s=SUSPECT_P10)
    for name, obj in [("index", index), ("city", city), ("meta", meta)]:
        (out / f"{name}.json").write_text(json.dumps(obj, ensure_ascii=False), encoding="utf-8")

    # golden values: read the example slot back from the published file, exactly as the browser will
    blob = json.loads(gzip.decompress((out / "s" / "12" / "1_744.json.gz").read_bytes()))["07:55"]
    arr = array.array("h", base64.b64decode(blob))
    vals = [x for i, x in enumerate(arr) if x != MISSING and meta["classes"][i] == "work"]
    size = sum(p.stat().st_size for p in (out / "s").rglob("*.gz"))
    golden = dict(until=args.until, city={k: city[k] for k in ("first", "last", "n_days", "n_obs", "ontime",
                  "speed_kmh", "worst_day", "best_day")}, example=dict(line="12", dir=1, stop_id="744", time="07:55",
                  **slot_stats(vals)), counts=counts, personas=personas, data_gz_mb=round(size / 1e6, 1))
    (out / "golden.json").write_text(json.dumps(golden, ensure_ascii=False, indent=1), encoding="utf-8")
    print(json.dumps(golden, ensure_ascii=False, indent=1))

if __name__ == "__main__":
    ap = argparse.ArgumentParser(); ap.add_argument("cmd", choices=["fetch", "build"])
    ap.add_argument("--manifest", required=True); ap.add_argument("--city", default="lodz")
    ap.add_argument("--tidy", required=True); ap.add_argument("--out", default="out"); ap.add_argument("--until")
    a = ap.parse_args(); fetch(a) if a.cmd == "fetch" else build(a)
