"""Headless walk-through of the site: every screen and slide at several viewports, console errors, OG image.

  .venv/Scripts/python tools/shots.py            -> shots/<viewport>/*.png, site/og.png
Needs site/data -> out (junction/symlink) and `playwright install chromium`.
"""
import functools, http.server, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
SITE, SHOTS = ROOT / "site", ROOT / "shots"
VIEWPORTS = {"360x640": (360, 640), "390x844": (390, 844), "desktop": (1366, 820)}
# (label, deep link): golden example, the line-86 afternoon, a long stop name on a lettered line
CASES = [("12", "?l=12&d=1&s=744&t=07:55"), ("86", None), ("55A", None)]


def serve():
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    h = functools.partial(Quiet, directory=str(SITE))
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), h)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return f"http://127.0.0.1:{srv.server_address[1]}/"


def slides(page, out, prefix):
    page.wait_for_selector("#stories:not([hidden]) .slide.on")
    page.keyboard.press(" ")  # pause autoplay
    n = page.locator(".slide").count()
    for i in range(n):
        page.wait_for_timeout(2800)  # slower reveals (up to ~2.4 s)
        if page.locator(".slide.on #card-prev").count():
            page.wait_for_selector(".slide.on #card-prev canvas")
            page.wait_for_timeout(300)
        page.screenshot(path=out / f"{prefix}_slide{i + 1}.png")
        page.keyboard.press("ArrowRight")
    return n


def main():
    base, errors = serve(), []
    with sync_playwright() as p:
        b = p.chromium.launch()
        for vp, (w, h) in VIEWPORTS.items():
            out = SHOTS / vp; out.mkdir(parents=True, exist_ok=True)
            ctx = b.new_context(viewport={"width": w, "height": h}, device_scale_factor=1)
            page = ctx.new_page()
            page.on("console", lambda m, vp=vp: m.type == "error" and errors.append(f"{vp}: {m.text}"))
            page.on("pageerror", lambda e, vp=vp: errors.append(f"{vp}: {e}"))

            # full click path for the golden example: home -> line -> dir -> stop -> time
            page.goto(base); page.wait_for_selector("#go:not([disabled])")
            page.screenshot(path=out / "0_home.png"); page.click("#go")
            page.screenshot(path=out / "1_line.png"); page.click('#choices button[data-v="12"]')
            page.wait_for_function("document.getElementById('pick-title').textContent.startsWith('W którą') && !document.querySelector('.burst')"); page.screenshot(path=out / "2_dir.png"); page.click('#choices button[data-v="1"]')
            page.screenshot(path=out / "3_stop.png")
            page.fill("#filter", "Piotrkowska"); page.click('#choices button[data-v="Piotrkowska Centrum"]')
            page.wait_for_selector('#choices button[data-v="07:55"]')
            page.screenshot(path=out / "4_time.png"); page.click('#choices button[data-v="07:55"]')
            print(vp, "12:", slides(page, out, "12"), "slides")

            # both directions: 12 to Retkinia 07:55, back towards Stoki in the afternoon
            page.goto(base); page.wait_for_selector("#go:not([disabled])"); page.click("#go")
            page.click('#choices button[data-v="12"]'); page.click('#choices button[data-v="both"]')
            page.fill("#filter", "Piotrkowska"); page.click('#choices button[data-v="Piotrkowska Centrum"]')
            page.click('#choices button[data-v="07:55"]')
            page.screenshot(path=out / "5_back_stop.png")
            page.fill("#filter", "Piotrkowska"); page.locator("#choices button[data-v]").first.click()
            page.wait_for_function("document.getElementById('pick-title').textContent.startsWith('O której') && !document.querySelector('.burst')"); page.wait_for_selector("#choices button[data-v]")
            pm = [t for t in page.locator("#choices button[data-v]:not(.dim)").all_inner_texts() if t >= "16:00"]
            page.screenshot(path=out / "6_back_time.png"); page.click(f'#choices button[data-v="{pm[0]}"]')
            print(vp, "12 both:", slides(page, out, "both"), "slides")

            # line 86 dir 1, a visible afternoon slot; 55A with the longest stop name
            for line in ("86", "55A"):
                page.goto(base); page.wait_for_selector("#go:not([disabled])"); page.click("#go")
                page.click(f'#choices button[data-v="{line}"]'); page.wait_for_function("document.getElementById('pick-title').textContent.startsWith('W którą') && !document.querySelector('.burst')"); page.click('#choices button[data-v="1"]')
                page.wait_for_function("document.getElementById('pick-title').textContent.startsWith('Gdzie') && !document.querySelector('.burst')")
                names = page.locator("#choices button[data-v]").all_inner_texts()
                k = max(range(len(names)), key=lambda i: len(names[i])) if line == "55A" else int(len(names) * 0.5)
                page.locator("#choices button[data-v]").nth(k).click()
                page.wait_for_function("document.getElementById('pick-title').textContent.startsWith('O której') && !document.querySelector('.burst')"); page.wait_for_selector("#choices button[data-v]")
                times = page.locator("#choices button[data-v]:not(.dim)").all_inner_texts() or page.locator("#choices button[data-v]").all_inner_texts()
                pm = [t for t in times if "15:30" <= t <= "17:00"] or times
                if line == "86": page.screenshot(path=out / "86_time.png")
                page.click(f'#choices button[data-v="{pm[0]}"]')
                print(vp, line, names[k], pm[0], slides(page, out, line), "slides")
            page.goto(base + "metodyka.html"); page.screenshot(path=out / "metodyka.png", full_page=True)

            # city edition: every slide, then the rankings page with line 43 opened
            page.goto(base + "miasto/")
            print(vp, "miasto:", slides(page, out, "miasto"), "slides")
            page.goto(base + "miasto/rankingi.html"); page.wait_for_selector("#rk-list li")
            page.screenshot(path=out / "rankingi.png", full_page=True)
            page.select_option("#rk-metric", "spread_s"); page.check("#rk-rev")
            page.locator("#rk-list summary").first.click(); page.screenshot(path=out / "rankingi_loteria.png")
            ctx.close()

        # Open Graph image 1200x630
        ctx = b.new_context(viewport={"width": 1200, "height": 630}); page = ctx.new_page()
        page.goto(base + "metodyka.html")
        page.evaluate("""() => { document.body.innerHTML = `<div style="position:fixed;inset:0;background:#D2382F;color:#EFE8D8;padding:70px 80px;font-family:'Hanken Grotesk'">
          <div class="kicker" style="color:#EFE8D8;font-size:24px">Łódź · 2026</div>
          <div style="font-weight:800;font-size:128px;line-height:.9;letter-spacing:-.04em;margin-top:40px">Krańcówka<br>Wrapped <span style="color:#EAB141">2026</span></div>
          <div style="font-weight:700;font-size:36px;margin-top:40px">Jaki rok miał Twój kurs? Sprawdź w prawdziwych danych.</div>
          <svg viewBox="0 0 400 240" style="position:absolute;right:-60px;top:40px;width:520px;fill:none;stroke-width:22"><path d="M-10 30H280a90 90 0 0 1 0 180H-10" stroke="#EFE8D8"/><path d="M-10 62H280a58 58 0 0 1 0 116H-10" stroke="#EAB141"/><path d="M-10 94H280a26 26 0 0 1 0 52H-10" stroke="#1E1D26"/></svg></div>`; }""")
        page.evaluate("document.fonts.ready"); page.wait_for_timeout(300)
        page.screenshot(path=SITE / "og.png")
        b.close()
    print("console errors:", errors or "none")
    sys.exit(1 if errors else 0)


if __name__ == "__main__":
    main()
