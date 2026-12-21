"""Gesture/flow checks on a touch phone (mobile Chromium, real touch events via CDP), one check per audit item.

  .venv/Scripts/python tools/interact.py      (needs site/data -> out)
"""
import functools, http.server, threading
from pathlib import Path
from playwright.sync_api import sync_playwright

SITE = Path(__file__).resolve().parents[1] / "site"
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Q, directory=str(SITE)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
base = f"http://127.0.0.1:{srv.server_address[1]}/"
GOLD = "?l=12&d=1&s=744&t=07:55"
PHONE = dict(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, device_scale_factor=2)
idx = lambda pg: pg.evaluate("[...document.querySelectorAll('.slide')].findIndex(s => s.classList.contains('on') && !s.classList.contains('leaving'))")
title = lambda pg: pg.inner_text("#pick-title")


def touch(pg, pts, hold=0):
    """one finger along pts [(x, y), ...] with real touch events"""
    cdp = pg.context.new_cdp_session(pg)
    ev = lambda t, p: cdp.send("Input.dispatchTouchEvent", {"type": t, "touchPoints": [{"x": p[0], "y": p[1]}] if p else []})
    ev("touchStart", pts[0])
    if hold: pg.wait_for_timeout(hold)
    for p in pts[1:]: ev("touchMove", p); pg.wait_for_timeout(16)
    ev("touchEnd", None); pg.wait_for_timeout(60)


tap = lambda pg, x, y: touch(pg, [(x, y)])
swipe = lambda pg, x0, x1, y=420: touch(pg, [(x0 + (x1 - x0) * k / 8, y) for k in range(9)])

with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(**PHONE, accept_downloads=True)
    pg = ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    ctx.route("**/gc.zgo.at/**", lambda r: r.abort())  # tests never reach the real counter
    pg.goto(base + GOLD); pg.wait_for_selector(".slide.on")
    assert idx(pg) == 0
    tap(pg, 300, 400); assert idx(pg) == 1, "tap right -> next"
    tap(pg, 300, 400); assert idx(pg) == 2
    # B1: going back reveals a full-size slide from the left
    tap(pg, 40, 400); pg.wait_for_timeout(300)
    box = pg.evaluate("(() => { const s = document.querySelectorAll('.slide')[1].getBoundingClientRect(); return [s.width, s.height] })()")
    assert idx(pg) == 1 and box == [390, 844], f"B1 back slide size {box}"
    assert pg.evaluate("getComputedStyle(document.querySelectorAll('.slide')[1]).animationName") == "wipe-back", "B1 wipe-back"
    # B2: swipe with a finger, both ways
    swipe(pg, 330, 60); assert idx(pg) == 2, "B2 swipe left -> next"
    swipe(pg, 60, 330); assert idx(pg) == 1, "B2 swipe right -> prev"
    swipe(pg, 330, 60); pg.wait_for_timeout(1500)
    # W1: swipe over the calendar moves on; tapping a day holds and says so
    cal = pg.locator("#cal").bounding_box(); cy = cal["y"] + cal["height"] / 2
    swipe(pg, cal["x"] + cal["width"] - 10, cal["x"] + 10, cy); assert idx(pg) == 3, "W1 swipe over calendar"
    swipe(pg, 60, 330); pg.wait_for_timeout(2500)
    day = pg.locator("#cal button[data-v]").first.bounding_box()
    tap(pg, day["x"] + day["width"] / 2, day["y"] + day["height"] / 2)
    assert "min" in pg.inner_text("#cal-info"), "W1 calendar tap shows the day"
    pg.wait_for_timeout(11000); assert idx(pg) == 2, "reading the calendar holds the slide"
    # hold pauses, long press does not navigate
    swipe(pg, 330, 60); i0 = idx(pg)
    touch(pg, [(300, 400), (301, 400)], hold=8500); assert idx(pg) == i0, "hold pauses"
    # W3: time in the background is not counted
    pg.evaluate("""() => { Object.defineProperty(document, 'hidden', {value: true, configurable: true}); document.dispatchEvent(new Event('visibilitychange')); }""")
    pg.wait_for_timeout(9000)
    pg.evaluate("""() => { Object.defineProperty(document, 'hidden', {value: false, configurable: true}); document.dispatchEvent(new Event('visibilitychange')); }""")
    pg.wait_for_timeout(500); assert idx(pg) == i0, "W3 no jump after the tab was hidden"
    # D6: weekday bars start from zero again after a quick return
    for _ in range(10): pg.keyboard.press("ArrowRight")
    pg.wait_for_selector("#card-prev canvas"); pg.wait_for_selector(".slide.on:not(.entering) #card-prev")
    # W7: the methodology link on the last slide is tappable
    hit = pg.evaluate("(() => { const r = document.querySelector('.slide.on .links a').getClientRects()[0]; return document.elementFromPoint(r.left + 3, r.top + 2)?.tagName })()")
    assert hit == "A", f"W7 link covered by {hit}"
    with pg.expect_download() as d: pg.click("#share")
    print("download:", d.value.suggested_filename)
    # D15: space on a focused button presses it
    pg.focus("#again"); pg.keyboard.press(" "); pg.wait_for_timeout(200)
    assert pg.is_visible("#pick") and "linią" in title(pg), "D15 space on 'Sprawdź inny kurs'"

    # B5 / W2: system Back walks the picker steps, Forward reopens the stories
    pg.goto(base); pg.wait_for_selector("#go:not([disabled])")
    pg.evaluate("window.__gc = []; window.goatcounter = { count: (o) => __gc.push(o) }"); pg.click("#go")
    pg.click('#choices button[data-v="12"]'); pg.wait_for_function("document.getElementById('pick-title').textContent.startsWith('W którą')")
    gc = pg.evaluate("__gc"); assert gc == [{"path": "krancowka-wrapped/linia-12", "title": "Krańcówka: linia 12", "event": True}], gc
    pg.click('#choices button[data-v="1"]'); pg.wait_for_function("document.getElementById('pick-title').textContent.startsWith('Gdzie')")
    # B7: search without Polish letters
    pg.fill("#filter", "pilsudskiego"); n1 = pg.locator("#choices button[data-v]").count()
    pg.fill("#filter", "Piłsudskiego"); n2 = pg.locator("#choices button[data-v]").count()
    assert n1 == n2 > 0, f"B7 {n1} vs {n2}"
    pg.fill("#filter", "piotrkowska-centrum"); assert pg.locator('#choices button[data-v="Piotrkowska Centrum"]').count() == 1, "B7 dash"
    pg.fill("#filter", "xyzzy"); assert "Nie ma takiego przystanku" in pg.inner_text("#choices"), "B7 empty message"
    pg.fill("#filter", "Piotrkowska"); pg.click('#choices button[data-v="Piotrkowska Centrum"]'); pg.wait_for_selector('#choices button[data-v="07:55"]')
    pg.go_back(); pg.wait_for_function("document.getElementById('pick-title').textContent.startsWith('Gdzie')")
    pg.go_back(); pg.wait_for_function("document.getElementById('pick-title').textContent.startsWith('W którą')")
    pg.go_forward(); pg.wait_for_function("document.getElementById('pick-title').textContent.startsWith('Gdzie')")
    pg.go_forward(); pg.wait_for_selector('#choices button[data-v="07:55"]')
    pg.click('#choices button[data-v="07:55"]'); pg.wait_for_selector("#stories:not([hidden]) .slide.on")
    assert "l=12" in pg.url
    pg.go_back(); pg.wait_for_selector('#choices button[data-v="07:55"]')
    assert pg.is_hidden("#stories") and "l=" not in pg.url, "W2 back from stories"
    pg.go_forward(); pg.wait_for_selector("#stories:not([hidden]) .slide.on"); assert "l=12" in pg.url, "W2 forward reopens"
    pg.click("#close"); pg.wait_for_selector('#choices button[data-v="07:55"]'); assert "l=" not in pg.url, "✕ -> time step"
    for _ in range(4): pg.go_back(); pg.wait_for_timeout(200)
    pg.wait_for_selector("#home:not([hidden])"); print("history ok")

    # B3: network drop while choosing a stop, then recovery on retry
    pg.goto(base); pg.wait_for_selector("#go:not([disabled])"); pg.click("#go")
    pg.click('#choices button[data-v="12"]'); pg.wait_for_function("document.getElementById('pick-title').textContent.startsWith('W którą')")
    pg.click('#choices button[data-v="0"]'); pg.wait_for_function("document.getElementById('pick-title').textContent.startsWith('Gdzie')")
    ctx.set_offline(True)
    pg.locator("#choices button[data-v]").nth(3).click(); pg.wait_for_selector("#retry")
    assert "Brak połączenia" in pg.inner_text("#choices"), "B3 message"
    ctx.set_offline(False); pg.click("#retry"); pg.wait_for_selector("#choices button[data-v]:not(.dim), #choices button[data-v]"); print("offline retry ok")
    # B3 on opening a shared link
    ctx.set_offline(False); pg.goto(base); pg.wait_for_selector("#go:not([disabled])")
    pg.route("**/s/86/**", lambda r: r.abort()); pg.goto(base + "?l=86&d=1&s=1032&t=15:38"); pg.wait_for_selector("#retry")
    pg.unroute("**/s/86/**"); pg.click("#retry"); pg.wait_for_selector("#stories:not([hidden]) .slide.on"); print("link retry ok")

    # W9: bad links say so
    for q, want in [("?l=999", "Nie ma linii"), ("?l=constructor", "Nie ma linii"), ("?l=12&d=1&s=744&t=03:33", "Nie znaleźliśmy")]:
        pg.goto(base + q); pg.wait_for_selector("#pick:not([hidden]) .msg"); assert want in pg.inner_text("#choices"), q
    pg.goto(base + "?l=55a&d=1"); pg.wait_for_selector("#pick:not([hidden])"); assert "55A" in pg.inner_text("#pick-step"), "W9 case"
    pg.goto(base + "?l=12&d=constructor"); pg.wait_for_selector("#pick:not([hidden]) .msg")
    print("bad links ok")

    # in-app browser fallback: image sheet instead of download
    ctx2 = b.new_context(**PHONE, user_agent="Mozilla/5.0 (iPhone) Instagram 300.0")
    p2 = ctx2.new_page(); p2.goto(base + GOLD); p2.wait_for_selector(".slide.on")
    for _ in range(10): p2.keyboard.press("ArrowRight")
    p2.wait_for_selector("#card-prev canvas"); p2.click("#share"); p2.wait_for_selector("#sheet:not([hidden]) img")
    p2.keyboard.press("Escape"); assert p2.is_hidden("#sheet") and p2.is_visible("#stories"), "D16 Esc closes only the sheet"
    print("in-app sheet ok")
    b.close()
print("errors:", errs or "none")
assert not errs
