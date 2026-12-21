#!/usr/bin/env python3
"""Reference pipeline for the city edition: tidy tables -> city_stories.json (all numbers on the slides).

Lives in reference/ next to build_data.py and uses the same day and row rules.
  python reference/build_city.py --manifest manifest.json --tidy tidy --verified out/verified.json \
         --out out/city_stories.json --until 2026-12-15
--verified is the file written by tools/investigate_suspect.py. Without it every suspect slot is dropped.
Route types come from tools/ui_index.route_types (static GTFS).
"""
import argparse, json, sys
from pathlib import Path
import duckdb

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent / "tools")]
import build_data as b  # noqa: E402
from ui_index import route_types  # noqa: E402

MIN_LINE_OBS = 20_000     # line rankings: at least this many arrivals on workdays
MIN_LINE_DAYS_SHARE = 0.6 # ... observed on at least this share of the workdays in the window
RUNNING_LAST_DAYS = 10    # ... and still running in the last N workdays of the window
MIN_STOP_OBS = 3_000      # stop rankings
MIN_SEG_OBS = 500         # section rankings, per time band
TOP = 5
MAX_SPIKE = 0.10          # stop share above both neighbours by more than this -> manual check
# Checked by hand and left out of the stop rankings (docs/RAPORT_MIASTO_M1.md, gate 5): 65A/65B detour
# Sep-Oct 2026, five scheduled stops unobserved before them and 0 s run times after them -> delays are an artefact.
MANUAL_EXCLUDE = ("Legionów-Cmentarna", "Legionów-Żeligowskiego", "Legionów-Artyleryjska NŻ")
# Sections left out by decision (gate 4): the afternoon peak shows up in October only.
SECTION_EXCLUDE = (("Obywatelska-Cieszkowskiego NŻ", "Obywatelska-Jana Pawła II"),)


def load(con, a):
    types = {k: "VARCHAR" for k in ["route_short_name", "stop_id", "stop_name", "from_stop_name", "trip_id",
                                    "trip_headsign", "obs_local", "from_stop_id", "route_id", "route_group"]}
    days = b.day_list(a)
    for i, d in enumerate(days):
        f = str(Path(a.tidy) / d["assets"]["tidy_table"].rsplit("/", 1)[1]).replace("'", "''")
        sql = f"""SELECT CAST(service_date AS DATE) d, route_short_name line, CAST(direction_id AS TINYINT) dir,
          trip_id, stop_id, stop_name, from_stop_name, CAST(stop_sequence AS SMALLINT) seq,
          strftime(timezone('Europe/Warsaw', CAST(sched_dep AS TIMESTAMPTZ)), '%H:%M') t,
          CAST(delay_s AS INTEGER) delay_s, CAST(seg_time_s AS FLOAT) st, CAST(sched_seg_time_s AS FLOAT) sst,
          CAST(seg_dist_m AS FLOAT) sd, seg_status, is_first_stop
          FROM read_csv('{f}', header=true, types={types})"""
        con.execute(("CREATE OR REPLACE TABLE obs AS " if i == 0 else "INSERT INTO obs ") + sql)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--manifest", required=True); ap.add_argument("--tidy", required=True)
    ap.add_argument("--out", default="out/city_stories.json"); ap.add_argument("--verified")
    ap.add_argument("--city", default="lodz"); ap.add_argument("--until"); ap.add_argument("--since")
    ap.add_argument("--db", help="work database (default: <out>.duckdb)"); ap.add_argument("--reuse", action="store_true")
    a = ap.parse_args()
    db = a.db or a.out + ".duckdb"
    Path(a.out).parent.mkdir(parents=True, exist_ok=True)
    con = duckdb.connect(db)
    con.execute("SET memory_limit='4GB'; SET threads=2")
    if not a.reuse:
        load(con, a)
    q = lambda s: con.execute(s).fetchall()
    since = f"AND d >= DATE '{a.since}'" if a.since else ""
    con.execute(f"""CREATE OR REPLACE TEMP TABLE good AS SELECT d FROM obs WHERE true {since}
                    GROUP BY d HAVING count(*) >= {b.MIN_DAY_ROWS}""")
    days = [r[0] for r in q("SELECT d FROM good ORDER BY d")]
    work = [d for d in days if b.day_class(d) == "work"]
    con.execute("CREATE OR REPLACE TEMP TABLE wd (d DATE)")
    con.executemany("INSERT INTO wd VALUES (?)", [[d] for d in work])

    # terminus of every trip-day, needed because arriving early at the last stop harms nobody
    con.execute("""CREATE OR REPLACE TEMP TABLE term AS
        SELECT d, trip_id, max(seq) last_seq FROM obs JOIN wd USING (d) GROUP BY ALL""")

    # departures the passenger app hides: p10 > 600 s and not verified. Same rule, same result.
    ver = json.load(open(a.verified, encoding="utf-8")) if a.verified else {}
    sus = q(f"""WITH day AS (SELECT line, dir, stop_id, t, d, round(median(delay_s)) v FROM obs JOIN wd USING (d)
                   WHERE delay_s IS NOT NULL AND NOT is_first_stop AND abs(delay_s) < {b.MAX_ABS_DELAY} GROUP BY ALL),
                 slot AS (SELECT line, dir, stop_id, t, list_sort(list(v)) l FROM day GROUP BY ALL)
                 SELECT line, dir, stop_id, t FROM slot
                 WHERE len(l) >= {b.MIN_SLOT_DAYS} AND l[CAST(floor(0.1 * (len(l) - 1)) AS INTEGER) + 1] > {b.SUSPECT_P10}""")
    hidden = [s for s in sus if s[3] not in ver.get(f"{s[0]}/{s[1]}_{s[2]}", [])]
    con.execute("CREATE OR REPLACE TEMP TABLE hidden (line VARCHAR, dir TINYINT, stop_id VARCHAR, t VARCHAR)")
    if hidden:
        con.executemany("INSERT INTO hidden VALUES (?, ?, ?, ?)", hidden)

    # f: arrivals on workdays, same row rules as build_data.py, minus hidden departures
    con.execute(f"""CREATE OR REPLACE TEMP TABLE f AS
        SELECT o.d, o.line, o.trip_id, o.stop_name, o.seq, o.delay_s, o.seq = m.last_seq AS is_last
        FROM obs o JOIN wd USING (d) JOIN term m USING (d, trip_id) ANTI JOIN hidden h USING (line, dir, stop_id, t)
        WHERE o.delay_s IS NOT NULL AND NOT o.is_first_stop AND abs(o.delay_s) < {b.MAX_ABS_DELAY}""")

    types = route_types(a.manifest, Path(a.tidy) / "static")
    con.execute("CREATE OR REPLACE TEMP TABLE rt (line VARCHAR, mode VARCHAR)")
    con.executemany("INSERT INTO rt VALUES (?, ?)", list(types.items()))

    on = f"delay_s BETWEEN {b.ON_TIME[0]} AND {b.ON_TIME[1]}"
    recent = work[-RUNNING_LAST_DAYS:][0]
    con.execute(f"""CREATE OR REPLACE TEMP TABLE ln AS
        SELECT line, count(*) n, count(DISTINCT d) n_days, avg(({on})::INT) ontime, median(delay_s) median_delay_s,
          avg((delay_s > 300)::INT) late5, avg((delay_s < {b.ON_TIME[0]})::INT) FILTER (WHERE NOT is_last) early,
          quantile_cont(delay_s, 0.9) - quantile_cont(delay_s, 0.1) spread_s
        FROM f GROUP BY line
        HAVING count(*) >= {MIN_LINE_OBS} AND count(DISTINCT d) >= {int(MIN_LINE_DAYS_SHARE * len(work))} AND max(d) >= DATE '{recent}'""")
    con.execute("""CREATE OR REPLACE TEMP TABLE sp AS
        SELECT line, sum(sd) / sum(st) * 3.6 kmh, sum(st) / sum(sst) vs_plan
        FROM obs JOIN wd USING (d) WHERE seg_status = 'ok' AND sst > 0 GROUP BY line""")
    # delay gained between the first and last observed stop of a trip (at least 10 observed stops)
    con.execute("""CREATE OR REPLACE TEMP TABLE gain AS
        SELECT line, median(g) gain_s FROM (SELECT line, d, trip_id, arg_max(delay_s, seq) - arg_min(delay_s, seq) g
          FROM f GROUP BY ALL HAVING count(*) >= 10) GROUP BY line""")

    def table(sql):
        cur = con.execute(sql)
        cols = [c[0] for c in cur.description]
        return [{k: (round(v, 4) if isinstance(v, float) else v) for k, v in zip(cols, r)} for r in cur.fetchall()]

    lines = table("""SELECT ln.*, sp.kmh, sp.vs_plan, gain.gain_s, coalesce(rt.mode, 'bus') AS "mode"
                     FROM ln JOIN sp USING (line) LEFT JOIN gain USING (line) LEFT JOIN rt USING (line)
                     ORDER BY ln.line""")

    def rank(key, high_first, mode=None):
        pool = [x for x in lines if x[key] is not None and (mode is None or x["mode"] == mode)]
        pool.sort(key=lambda x: (-x[key] if high_first else x[key], x["line"]))
        return [dict(line=x["line"], mode=x["mode"], value=x[key], n=x["n"], days=x["n_days"]) for x in pool[:TOP]]

    rankings = {}
    for m in ("tram", "bus"):
        rankings[f"fastest_{m}"] = rank("kmh", True, m)
        rankings[f"slowest_{m}"] = rank("kmh", False, m)
    for name, key, high in [("most_on_time", "ontime", True), ("least_on_time", "ontime", False),
                            ("most_delayed", "median_delay_s", True), ("most_early", "early", True),
                            ("most_unpredictable", "spread_s", True), ("most_predictable", "spread_s", False),
                            ("optimistic_timetable", "vs_plan", True), ("loses_en_route", "gain_s", True),
                            ("recovers_en_route", "gain_s", False)]:
        rankings[name] = rank(key, high)

    # A stop whose share jumps far above BOTH neighbours on the same trips is more likely a badly placed
    # stop point than a real effect, so it is left out of the ranking and listed for a manual check.
    con.execute(f"""CREATE OR REPLACE TEMP TABLE st AS
        WITH x AS (SELECT stop_name, delay_s, is_last, lag(delay_s) OVER w AS prv, lead(delay_s) OVER w AS nxt
                   FROM f WINDOW w AS (PARTITION BY d, trip_id ORDER BY seq))
        SELECT stop_name AS name, count(*) n, avg((delay_s > 300)::INT) late5,
          avg((delay_s < {b.ON_TIME[0]})::INT) FILTER (WHERE NOT is_last) early,
          coalesce(avg((delay_s > 300)::INT) - greatest(avg((prv > 300)::INT), avg((nxt > 300)::INT)), 0) late_spike,
          coalesce(avg((delay_s < {b.ON_TIME[0]})::INT) FILTER (WHERE NOT is_last)
            - greatest(avg((prv < {b.ON_TIME[0]})::INT), avg((nxt < {b.ON_TIME[0]})::INT)), 0) early_spike
        FROM x GROUP BY 1 HAVING count(*) >= {MIN_STOP_OBS}""")
    stops, stops_to_check = {}, {}
    excl = ", ".join("'" + n.replace("'", "''") + "'" for n in MANUAL_EXCLUDE)
    for key, col, spike in [("latest", "late5", "late_spike"), ("earliest", "early", "early_spike")]:
        stops[key] = table(f"""SELECT name, {col} AS value, n FROM st WHERE {col} IS NOT NULL AND {spike} <= {MAX_SPIKE} AND name NOT IN ({excl})
                               ORDER BY 2 DESC, 1 LIMIT {TOP}""")
        stops_to_check[key] = table(f"""SELECT name, {col} AS value, {spike} AS spike FROM st WHERE {spike} > {MAX_SPIKE} OR name IN ({excl})
                                        ORDER BY 2 DESC, 1""")

    # where afternoons cost the most: median run time 15:00-16:59 against 20:00-21:59, by scheduled departure
    sec_excl = ", ".join("('" + a.replace("'", "''") + "', '" + z.replace("'", "''") + "')" for a, z in SECTION_EXCLUDE)
    sections = table(f"""WITH s AS (SELECT from_stop_name a, stop_name z,
          median(st) FILTER (WHERE left(t, 2) IN ('15', '16')) peak_s,
          median(st) FILTER (WHERE left(t, 2) IN ('20', '21')) evening_s, median(sd) metres,
          count(*) FILTER (WHERE left(t, 2) IN ('15', '16')) n_peak,
          count(*) FILTER (WHERE left(t, 2) IN ('20', '21')) n_evening
        FROM obs JOIN wd USING (d) WHERE seg_status = 'ok' AND from_stop_name IS NOT NULL GROUP BY 1, 2)
      SELECT a AS "from", z AS "to", peak_s, evening_s, metres, n_peak, n_evening FROM s
      WHERE n_peak >= {MIN_SEG_OBS} AND n_evening >= {MIN_SEG_OBS} AND (a, z) NOT IN ({sec_excl}) ORDER BY peak_s - evening_s DESC, 1, 2 LIMIT {TOP}""")

    share = f"avg(({on})::INT)"
    total_all = table(f"""SELECT count(*) n, {share} ontime FROM obs JOIN good USING (d)
        WHERE delay_s IS NOT NULL AND NOT is_first_stop AND abs(delay_s) < {b.MAX_ABS_DELAY}""")[0]
    total = table(f"""SELECT count(*) n, {share} ontime, avg((delay_s > {b.ON_TIME[1]})::INT) late,
                      avg((delay_s < {b.ON_TIME[0]})::INT) early FROM f""")[0]
    hours = table(f"""SELECT CAST(left(t, 2) AS INTEGER) AS "hour", {share} ontime FROM obs o JOIN wd USING (d)
        WHERE delay_s IS NOT NULL AND NOT is_first_stop AND abs(delay_s) < {b.MAX_ABS_DELAY}
        GROUP BY 1 HAVING count(*) >= 50000 ORDER BY 1""")
    mode_speed = table("""SELECT coalesce(rt.mode, 'bus') AS "mode", CAST(left(t, 2) AS INTEGER) AS "hour",
        sum(sd) / sum(st) * 3.6 kmh FROM obs JOIN wd USING (d) LEFT JOIN rt USING (line)
        WHERE seg_status = 'ok' AND left(t, 2) BETWEEN '06' AND '21' GROUP BY 1, 2 ORDER BY 1, 2""")
    daily = table(f"""SELECT CAST(d AS VARCHAR) AS "date", {share} ontime, count(*) n FROM obs JOIN good USING (d)
        WHERE delay_s IS NOT NULL AND NOT is_first_stop AND abs(delay_s) < {b.MAX_ABS_DELAY} GROUP BY d ORDER BY d""")

    res = dict(city=a.city, first=str(days[0]), last=str(days[-1]), n_days=len(days), n_workdays=len(work),
               hidden_departures=len(hidden), total_all_days=total_all, total_workdays=total, hours_workdays=hours, mode_speed=mode_speed,
               worst_day=min(daily, key=lambda x: x["ontime"]), best_day=max(daily, key=lambda x: x["ontime"]),
               n_ranked_lines=len(lines), rankings=rankings, stops=stops, stops_to_check=stops_to_check, sections=sections, lines=lines)
    Path(a.out).write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding="utf-8")
    print(json.dumps({k: res[k] for k in res if k not in ("hours_workdays", "mode_speed", "lines", "stops_to_check")}, ensure_ascii=False))


if __name__ == "__main__":
    main()
