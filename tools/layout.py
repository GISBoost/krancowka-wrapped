"""Layout checks per slide on phone sizes: nothing sticks out sideways, footer stays on screen, calendar days
are big enough to tap, landscape phones get the rotate hint. Prints offenders, exits 1 if any.

  .venv/Scripts/python tools/layout.py      (needs site/data -> out)
"""
import functools, http.server, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright

SITE = Path(__file__).resolve().parents[1] / "site"
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Q, directory=str(SITE)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
base = f"http://127.0.0.1:{srv.server_address[1]}/"
SIZES = [(320, 568), (360, 560), (360, 640), (390, 844), (412, 915), (430, 932)]
LINKS = ["?l=12&d=1&s=744&t=07:55", "?l=12&d=1&s=744&t=07:55&d2=0&s2=543&t2=16:06", "?l=86&d=1&s=1032&t=15:38", "?l=3&d=0&s=661&t=06:10"]
CHECK = """() => {
  const s = document.querySelector('.slide.on'), r = s.getBoundingClientRect(), bad = [];
  for (const e of s.querySelectorAll('h1,h2,.big,.mid,.lead,.txt,.fine,.sfoot,.pill,.wk,.rank,.vs,.legend,.actions'))
    { const b = e.getBoundingClientRect(); if (b.right > r.right + 1 || e.scrollWidth > e.clientWidth + 1) bad.push('wide ' + e.className + ' ' + Math.round(b.right - r.right)); }
  const f = s.querySelector('.sfoot, .actions'); if (f && f.getBoundingClientRect().bottom > r.bottom + 1) bad.push('foot below screen ' + Math.round(f.getBoundingClientRect().bottom - r.bottom));
  const st = s.querySelector('.stamp'); if (st) { const b = st.getBoundingClientRect(); if (b.right > r.right - 12) bad.push('persona too wide ' + Math.round(b.right - r.right)); }
  const c = s.querySelector('#cal button[data-d]'); if (c && c.getBoundingClientRect().height < 7) bad.push('calendar day ' + c.getBoundingClientRect().height.toFixed(1) + 'px');
  return bad;
}"""

bad = []
with sync_playwright() as p:
    b = p.chromium.launch()
    for w, h in SIZES:
        ctx = b.new_context(viewport={"width": w, "height": h}, is_mobile=True, has_touch=True)
        pg = ctx.new_page(); pg.emulate_media(reduced_motion="reduce")  # final layout, no animation
        for q in LINKS:
            pg.goto(base + q); pg.wait_for_selector(".slide.on")
            n = pg.locator(".slide").count()
            for i in range(n):
                pg.wait_for_timeout(150)
                for m in pg.evaluate(CHECK): bad.append(f"{w}x{h} {q} slide {i + 1}: {m}")
                pg.keyboard.press("ArrowRight")
        ctx.close()
    # W6: phone in landscape gets the rotate hint, not a 206 px frame
    ctx = b.new_context(viewport={"width": 844, "height": 390}, is_mobile=True, has_touch=True); pg = ctx.new_page()
    pg.goto(base + LINKS[0]); pg.wait_for_selector(".slide.on")
    if not pg.is_visible(".rotate"): bad.append("844x390: no rotate hint")
    # desktop keeps the 9:16 frame
    ctx = b.new_context(viewport={"width": 1366, "height": 820}); pg = ctx.new_page()
    pg.goto(base + LINKS[0]); pg.wait_for_selector(".slide.on")
    if pg.is_visible(".rotate") or pg.evaluate("getComputedStyle(document.getElementById('phone')).borderRadius") != "34px": bad.append("desktop frame")
    b.close()
print("\n".join(bad) or "layout ok")
sys.exit(1 if bad else 0)
