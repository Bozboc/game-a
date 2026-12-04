"""Inline SVG <img src> files into a self-contained HTML page (viewable anywhere).

Usage:
  python tools/inline_mockup.py                       # mockups/floor1.src.html -> floor1.html
  python tools/inline_mockup.py props-gallery         # mockups/props-gallery.src.html -> props-gallery.html

Pages that contain id="phone" also get an auto-fit script (scales the phone frame to the window height).
"""
import base64
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
name = sys.argv[1] if len(sys.argv) > 1 else "floor1"
SRC = ROOT / "mockups" / f"{name}.src.html"
OUT = ROOT / "mockups" / f"{name}.html"

html = SRC.read_text(encoding="utf-8")


def inline(match: re.Match) -> str:
    svg = (SRC.parent / match.group(1)).resolve().read_bytes()
    return 'src="data:image/svg+xml;base64,' + base64.b64encode(svg).decode() + '"'


html = re.sub(r'src="(\.\./assets-src/[^"]+\.svg)"', inline, html)

if 'id="phone"' in html:
    fit = """<script>
  // Scale the phone frame to fit the window height
  function fit(){ const s=Math.min(1,(innerHeight-32)/844); document.getElementById('phone').style.zoom=s; }
  addEventListener('resize',fit); fit();
</script>
</body>"""
    html = html.replace("</body>", fit)

OUT.write_text(html, encoding="utf-8")
print("wrote", OUT, len(html) // 1024, "KiB")
