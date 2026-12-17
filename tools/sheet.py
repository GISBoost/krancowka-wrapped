"""Contact sheet of screenshots: tools/sheet.py shots/360x640 'glob' out.png [cols]"""
import base64, sys
from pathlib import Path
from playwright.sync_api import sync_playwright
d, pat, out = Path(sys.argv[1]).resolve(), sys.argv[2], sys.argv[3]
cols = int(sys.argv[4]) if len(sys.argv) > 4 else 5
files = sorted(d.glob(pat))
html = f"<body style='margin:0;background:#888;display:grid;grid-template-columns:repeat({cols},1fr);gap:6px'>" + "".join(
    f"<figure style='margin:0'><img src='data:image/png;base64,{base64.b64encode(f.read_bytes()).decode()}' style='width:100%'><figcaption style='font:12px sans-serif'>{f.name}</figcaption></figure>" for f in files)
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={"width": 1800, "height": 400})
    pg.set_content(html); pg.wait_for_timeout(500); pg.screenshot(path=out, full_page=True); b.close()
