"""Picker index for the site: out/ui.json (run after reference/build_data.py build).

  .venv/Scripts/python tools/ui_index.py --manifest manifest.json --out out

Per line: tram/bus (static GTFS route_type), per direction: stops grouped by name, only stops with at least
one pickable departure (same rules as stats.js), current-network stops first in route order, then stops served
only by the old timetable. Uses out.duckdb for stop order.
"""
import argparse, array, base64, csv, gzip, io, json, re, sys, urllib.request, zipfile
from collections import defaultdict
from pathlib import Path
import duckdb

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "reference"))
import build_data as b  # noqa: E402  (same quality gates as the pipeline)


def route_types(manifest, cache):
    """route_short_name -> 'tram'|'bus'. Newest feed wins; an older feed fills lines of the old network."""
    days = [d for d in json.load(open(manifest, encoding="utf-8"))["cities"]["lodz"]["days"] if d["assets"].get("static_gtfs")]
    picks = [days[-1], max((d for d in days if d["date"] < "2026-10-05"), key=lambda d: d["date"])]
    out = {}
    for d in reversed(picks):  # old first, new overwrites
        url = d["assets"]["static_gtfs"]; dst = cache / url.rsplit("/", 1)[1]
        if not dst.exists():
            cache.mkdir(parents=True, exist_ok=True); urllib.request.urlretrieve(url, dst)
        with zipfile.ZipFile(dst) as z:
            for r in csv.DictReader(io.TextIOWrapper(z.open("routes.txt"), "utf-8-sig")):
                out[r["route_short_name"]] = "tram" if r["route_type"] == "0" else "bus"
    return out


def pickable(path, meta, recent_from, ok=()):
    """times a user may pick in one stop file -> {time: (n_workdays, current)}"""
    f = json.loads(gzip.decompress(path.read_bytes()))
    res = {}
    for t, blob in f.items():
        a = array.array("h", base64.b64decode(blob))
        v = [x for i, x in enumerate(a) if x != b.MISSING and meta["classes"][i] == "work"]
        if len(v) < b.MIN_SLOT_DAYS or (b.slot_stats(v)["suspect"] and t not in ok): continue
        cur = sum(1 for i, x in enumerate(a) if x != b.MISSING and meta["days"][i] >= recent_from) >= 4
        res[t] = (len(v), cur)
    return res


def name_fixer(names):
    """GTFS stop_name is cut at 40 characters ("... (Konstantyn"). Complete the last word from words of full
    names (inside brackets: from bracketed words) when the completion is unique, then close the bracket."""
    full = [n for n in names if len(n) < 40]
    words = {w for n in full for w in re.findall(r"[\w.]+", n)}
    inner = {w for n in full for br in re.findall(r"\(([^)]*)\)", n) for w in re.findall(r"[\w.]+", br)}

    def fix(n):
        if len(n) < 40: return n
        m = re.search(r"[\w.]+$", n)
        if m:
            pool = inner if n.count("(") > n.count(")") else words  # an open bracket: a place name
            c = {w for w in pool if w.startswith(m.group()) and w != m.group()}
            if len(c) == 1: n = n[: m.start()] + c.pop()
        return n + ")" if n.count("(") > n.count(")") else n
    return fix


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--manifest", required=True); ap.add_argument("--out", default="out")
    a = ap.parse_args(); out = Path(a.out)
    idx = json.load(open(out / "index.json", encoding="utf-8")); meta = json.load(open(out / "meta.json"))
    import datetime as dt
    last = dt.date.fromisoformat(meta["days"][-1]); recent_from = str(last - dt.timedelta(days=6))
    types = route_types(a.manifest, ROOT / "tidy" / "static")
    vp = out / "verified.json"  # from tools/investigate_suspect.py; missing = hide all suspect slots
    verified = json.load(open(vp, encoding="utf-8")) if vp.exists() else {}

    con = duckdb.connect(str(out).rstrip("/\\") + ".duckdb", read_only=True)
    heads = {(l, str(d)): h for l, d, h in con.execute(f"""
        SELECT line, dir, mode(headsign) FROM f WHERE d > DATE '{last}' - 14 GROUP BY ALL""").fetchall()}
    # depot runs ("DO ZAJEZDNI", "ZJAZD") share direction_id with the main route but drive the other way;
    # a stop served mostly by them does not belong in this direction's list
    # ponytail: name heuristic on headsign; replace with shape/stop-pattern clustering if other cities need it
    depot = lambda h: h is not None and ("ZAJEZDNI" in h.upper() or "ZJAZD" in h.upper())
    stop_head = {(l, str(d), s): h for l, d, s, h in con.execute("SELECT line, dir, stop_id, mode(headsign) FROM f GROUP BY ALL").fetchall()}
    # route position from the main variant: median stop_sequence in the last 14 days, else whole window
    seq = {(l, str(d), s): (rs, al) for l, d, s, rs, al in con.execute(f"""
        WITH m AS (SELECT line, dir, mode(headsign) h FROM f WHERE d > DATE '{last}' - 14 GROUP BY ALL)
        SELECT line, dir, stop_id, median(seq) FILTER (WHERE d > DATE '{last}' - 14 AND headsign = m.h),
               median(seq) FILTER (WHERE m.h IS NULL OR headsign = m.h OR NOT (headsign ILIKE '%zajezdni%' OR headsign ILIKE '%zjazd%'))
        FROM f LEFT JOIN m USING (line, dir) GROUP BY ALL""").fetchall()}

    fix = name_fixer({n for dirs in idx.values() for e in dirs.values() for _, n, _ in e["stops"]})
    ui, n_stops = {}, 0
    for line, dirs in idx.items():
        ld = {}
        for d, e in dirs.items():
            by_name = defaultdict(list)
            for sid, name, path in e["stops"]:
                if depot(stop_head[(line, d, sid)]) and not depot(heads.get((line, d), e["headsign"])): continue
                times = pickable(out / path, meta, recent_from, verified.get(f"{line}/{d}_{sid}", ()))
                if times: by_name[fix(name)].append((sid, times))
            stops = []
            for name, ids in by_name.items():
                cur = any(c for _, ts in ids for _, c in ts.values())
                ids.sort(key=lambda x: -sum(n for n, _ in x[1].values()))
                rs, al = seq[(line, d, ids[0][0])]  # position of the busiest platform
                pos = rs if rs is not None else (al if al is not None else 999)
                stops.append((not cur, pos, name, [s for s, _ in ids]))
            if not stops: continue
            stops.sort()
            cur_names = [s[2] for s in stops if not s[0]]
            ld[d] = dict(headsign=heads.get((line, d), e["headsign"]), first=(cur_names or [stops[0][2]])[0],
                         last=(cur_names or [stops[-1][2]])[-1], stops=[[n, ids, 0 if old else 1] for old, _, n, ids in stops])
            n_stops += len(stops)
        if ld: ui[line] = dict(type=types.get(line, "bus"), dirs=ld)
    (out / "ui.json").write_text(json.dumps(ui, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    missing = sorted(l for l in ui if l not in types)
    print(f"lines {len(ui)} (tram {sum(v['type'] == 'tram' for v in ui.values())}), stop names {n_stops}, "
          f"type unknown -> bus: {missing}, size {(out / 'ui.json').stat().st_size / 1e3:.0f} kB")


if __name__ == "__main__":
    main()
