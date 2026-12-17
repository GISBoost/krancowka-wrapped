"""Gesture/flow checks on a mobile viewport: tap next/prev, swipe, hold-to-pause, calendar tap, card download, 'check another'."""
import functools, http.server, threading
from pathlib import Path
from playwright.sync_api import sync_playwright
SITE = Path(__file__).resolve().parents[1] / "site"
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Q, directory=str(SITE)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
base = f"http://127.0.0.1:{srv.server_address[1]}/"
idx = lambda pg: pg.evaluate("[...document.querySelectorAll('.slide')].findIndex(s => s.classList.contains('on') && !s.classList.contains('leaving'))")
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={"width": 390, "height": 844}, has_touch=True, accept_downloads=True)
    pg = ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(base + "?l=12&d=1&s=744&t=07:55"); pg.wait_for_selector(".slide.on")
    assert idx(pg) == 0
    pg.mouse.click(300, 400); pg.wait_for_timeout(100); assert idx(pg) == 1, "tap right -> next"
    pg.mouse.click(40, 400); pg.wait_for_timeout(100); assert idx(pg) == 0, "tap left -> prev"
    pg.mouse.move(300, 400); pg.mouse.down(); pg.mouse.move(60, 410, steps=5); pg.mouse.up(); assert idx(pg) == 1, "swipe left -> next"
    pg.mouse.move(300, 400); pg.mouse.down(); pg.wait_for_timeout(8000); assert idx(pg) == 1, "hold pauses"; pg.mouse.up()
    pg.wait_for_timeout(100); assert idx(pg) == 1, "long press does not navigate"
    pg.wait_for_timeout(8500); assert idx(pg) == 2, "autoplay advances"
    pg.click("#cal button[data-v]"); info = pg.inner_text("#cal-info"); assert "min" in info, info
    pg.wait_for_timeout(11000); assert idx(pg) == 2, "reading the calendar holds the slide"
    for _ in range(10): pg.keyboard.press("ArrowRight")
    pg.wait_for_selector("#card-prev canvas")
    with pg.expect_download() as d: pg.click("#share")
    print("download:", d.value.suggested_filename)
    pg.click("#again"); assert pg.is_visible("#pick") and "linią" in pg.inner_text("#pick-title")
    pg.goto(base); pg.wait_for_selector("#last:not([hidden])"); print("last:", pg.inner_text("#last"))
    # in-app browser fallback: image sheet instead of download
    ctx2 = b.new_context(viewport={"width": 390, "height": 844}, user_agent="Mozilla/5.0 (iPhone) Instagram 300.0")
    p2 = ctx2.new_page(); p2.goto(base + "?l=12&d=1&s=744&t=07:55"); p2.wait_for_selector(".slide.on")
    for _ in range(10): p2.keyboard.press("ArrowRight")
    p2.wait_for_selector("#card-prev canvas"); p2.click("#share"); p2.wait_for_selector("#sheet:not([hidden]) img")
    p2.screenshot(path=str(SITE.parent / "shots" / "inapp_sheet.png")); print("in-app sheet ok")
    b.close()
print("errors:", errs or "none")
