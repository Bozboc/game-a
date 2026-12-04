"""Generate the remaining 2D props (units, amenities, tokens) as SVG.

Style = docs/03-design-principles.md section 2b. Run:  python tools/gen_props.py
Writes into assets-src/props and assets-src/tokens. Safe to re-run (overwrites).
"""
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
PROPS = ROOT / "assets-src" / "props"
TOKENS = ROOT / "assets-src" / "tokens"
PROPS.mkdir(parents=True, exist_ok=True)
TOKENS.mkdir(parents=True, exist_ok=True)

INK, DK, MID, PALE = "#2F3D63", "#52648F", "#8FA3D1", "#DCE4F5"
STAFF, GREEN, RED, GOLD = "#3B6FD1", "#3DBE6E", "#E5484D", "#F5B800"
SKY, ORANGE, PINK, PURPLE = "#56B6EE", "#FF9F43", "#E86FA8", "#9B51E0"


def svg(w, h, body):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}" '
            f'stroke-linejoin="round" stroke-linecap="round">{body}</svg>\n')


def frame(w, h, fill="#FBFCFF"):
    return f'<rect x="4" y="4" width="{w-8}" height="{h-8}" rx="16" fill="{fill}" stroke="#C9D1E3" stroke-width="2.5"/>'


def content(w, body):
    # 26 px band at the top is left free for the purple zone label
    return f'<g transform="translate({w*0.05:.1f} 20) scale(.9)" stroke="{INK}" stroke-width="2.5">{body}</g>'


def rect(x, y, w, h, fill, r=4, extra=""):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{fill}" {extra}/>'


def circ(cx, cy, r, fill, extra=""):
    return f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="{fill}" {extra}/>'


def staff(x, y, color=STAFF):
    """Head-and-shoulders staff token; draw before the desk so the desk overlaps the shoulders."""
    return (f'<path d="M{x-12} {y+14} a12 9 0 0 1 24 0 Z" fill="{color}"/>'
            f'<circle cx="{x}" cy="{y}" r="7.5" fill="{color}"/>')


def write(folder, name, text):
    (folder / name).write_text(text, encoding="utf-8")
    print("wrote", folder.name + "/" + name)


NS = "stroke='none'"

# ------------------------------------------------------------------ units
def restaurant():
    w, h = 192, 128
    b = staff(112, 16) + staff(142, 16)
    b += rect(4, 26, 164, 22, "#fff", 5)
    b += rect(10, 30, 30, 14, DK, 3) + circ(20, 37, 3.5, PALE, NS) + circ(31, 37, 3.5, PALE, NS)
    b += circ(62, 37, 5.5, "#fff") + circ(62, 37, 2.2, RED, NS) + circ(78, 37, 5.5, "#fff") + circ(78, 37, 2.2, RED, NS)
    for x in (28, 74, 120):
        b += circ(x, 78, 12, "#fff") + circ(x, 78, 4.5, RED, NS)
        b += circ(x, 99, 5, MID)
    b += staff(154, 72) + rect(138, 86, 30, 16, "#fff", 4)
    return svg(w, h, frame(w, h) + content(w, b))


def supermarket():
    w, h = 192, 192
    b = rect(4, 2, 164, 12, PALE, 3)
    b += ''.join(f'<path d="M{x} 4 V12" stroke-width="1.8"/>' for x in range(22, 164, 18))
    cols = ["#E86FA8", GREEN, ORANGE, SKY, GOLD]
    for x in (18, 72, 126):
        b += rect(x, 28, 28, 86, "#fff", 5)
        for i in range(5):
            b += rect(x + 4, 32 + i * 16, 20, 11, cols[(i + x // 18) % 5], 2)
    b += rect(4, 124, 24, 14, "#fff", 3) + '<path d="M10 124 V138 M16 124 V138 M22 124 V138" stroke-width="1.5"/>'
    b += staff(66, 130) + rect(36, 146, 62, 18, "#fff", 4) + rect(40, 150, 22, 10, DK, 2)
    b += staff(132, 130) + rect(102, 146, 62, 18, "#fff", 4) + rect(106, 150, 22, 10, DK, 2)
    return svg(w, h, frame(w, h) + content(w, b))


def gym():
    w, h = 192, 192
    b = ""
    for x in (14, 52, 90):
        b += rect(x, 14, 26, 56, "#fff", 5) + rect(x + 4, 28, 18, 38, DK, 3) + rect(x + 3, 17, 20, 8, "#E3D3F8", 2)
    b += rect(132, 14, 36, 62, "#fff", 5)
    for y in (24, 44, 64):
        b += f'<path d="M140 {y} H160" stroke-width="3"/>' + circ(139, y, 4.5, PURPLE) + circ(161, y, 4.5, PURPLE)
    for x in (14, 62, 110):
        b += rect(x, 90, 42, 16, "#D9C3F5", 6)
    b += circ(34, 140, 12, "#fff") + circ(34, 140, 4.5, PURPLE, NS)
    b += circ(76, 140, 12, "#fff") + circ(76, 140, 4.5, PURPLE, NS)
    b += circ(112, 138, 9, "#E3D3F8")
    b += staff(146, 120) + rect(124, 134, 46, 18, "#fff", 4)
    return svg(w, h, frame(w, h) + content(w, b))


def cinema():
    w, h = 256, 256
    b = rect(20, 4, 190, 12, DK) + rect(26, 18, 178, 6, "#BFE3FA", 2, NS)
    for row in range(5):
        y = 40 + row * 24
        for s in range(8):
            x = 26 + s * 22 + (12 if s >= 4 else 0)
            b += rect(x, y, 17, 15, DK if row % 2 == 0 else "#6A7DB0", 4)
    b += staff(46, 170) + rect(14, 182, 68, 22, "#fff", 5) + rect(56, 187, 12, 9, GOLD, 2)
    b += staff(184, 170) + rect(150, 182, 68, 22, "#fff", 5)
    b += rect(164, 184, 18, 16, "#fff", 3) + rect(164, 184, 6, 16, RED, 2, NS) + rect(176, 184, 6, 16, RED, 2, NS)
    posters = [ORANGE, SKY, PINK, GREEN, PURPLE]
    for i, c in enumerate(posters):
        b += rect(18 + i * 42, 214, 30, 22, c, 3)
    return svg(w, h, frame(w, h) + content(w, b))


def hotel():
    w, h = 256, 256
    b = ""
    for i in range(4):
        x = 10 + i * 54
        b += rect(x, 4, 48, 62, "#FFF9EC", 5) + rect(x + 6, 14, 36, 48, "#fff", 5)
        b += rect(x + 6, 34, 36, 28, "#E9C46A", 5) + rect(x + 11, 18, 14, 10, "#fff", 4)
    b += rect(8, 80, 214, 150, "#F6EAD0", 10, "stroke='#E3CFA0'")
    b += staff(118, 108) + rect(82, 120, 72, 22, "#fff", 5) + circ(102, 131, 4.5, GOLD)
    b += rect(16, 148, 58, 22, "#C79A3B", 9) + rect(16, 144, 58, 8, "#A87E28", 4)
    b += circ(45, 192, 10, "#fff") + rect(16, 208, 58, 20, "#C79A3B", 9)
    b += rect(158, 98, 58, 52, PALE, 5) + rect(163, 104, 22, 40, MID, 3) + rect(189, 104, 22, 40, MID, 3)
    b += rect(164, 176, 44, 26, "#fff", 4) + rect(169, 180, 15, 18, "#A0704B", 3) + rect(188, 180, 15, 18, STAFF, 3)
    b += circ(190, 216, 10, "#59BC6A") + rect(184, 222, 12, 8, "#AAB6D2", 2)
    return svg(w, h, frame(w, h) + content(w, b))


# -------------------------------------------------------------- amenities
def escalator():
    b = rect(4, 4, 56, 120, "#E4EAF7", 8, f"stroke='{INK}' stroke-width='2.5'")
    b += rect(4, 4, 11, 120, DK, 5, f"stroke='{INK}' stroke-width='2.5'") + rect(49, 4, 11, 120, DK, 5, f"stroke='{INK}' stroke-width='2.5'")
    b += ''.join(f'<path d="M19 {y} H45" stroke="#9AA6C2" stroke-width="2"/>' for y in range(16, 118, 9))
    b += f'<path d="M23 72 L32 61 L41 72" fill="none" stroke="{GREEN}" stroke-width="4.5"/>'
    return svg(64, 128, b)


def restroom():
    s = f"stroke='{INK}' stroke-width='2.5'"
    b = rect(4, 4, 56, 56, "#fff", 12, s)
    b += circ(20, 20, 5.5, STAFF, s) + rect(13, 28, 14, 20, STAFF, 5, s)
    b += circ(44, 20, 5.5, PINK, s) + f'<path d="M44 27 L34 48 H54 Z" fill="{PINK}" {s}/>'
    b += '<path d="M32 12 V52" stroke="#C9D1E3" stroke-width="2"/>'
    return svg(64, 64, b)


def info_desk():
    s = f"stroke='{INK}' stroke-width='2.5'"
    b = f'<path d="M36 28 a12 9 0 0 1 24 0 Z" fill="{STAFF}" {s}/>' + circ(48, 14, 7.5, STAFF, s)
    b += rect(6, 26, 84, 32, "#fff", 12, s) + circ(48, 42, 10, STAFF, s)
    b += circ(48, 36, 1.8, "#fff", NS) + rect(46.5, 40, 3, 8, "#fff", 1, NS)
    return svg(96, 64, b)


def atm():
    s = f"stroke='{INK}' stroke-width='2.5'"
    b = rect(8, 6, 48, 52, DK, 8, s) + rect(14, 12, 36, 16, "#8CD0F5", 3, s)
    for r in range(2):
        for c in range(3):
            b += rect(16 + c * 11, 34 + r * 8, 8, 5, PALE, 1.5, NS)
    b += rect(18, 51, 28, 4, "#1f2a47", 2, NS)
    return svg(64, 64, b)


def kids_area():
    w = h = 128
    b = '<rect x="4" y="4" width="120" height="120" rx="16" fill="#FFF7FB" stroke="#F2C4DA" stroke-width="2.5" stroke-dasharray="8 7"/>'
    s = f"stroke='{INK}' stroke-width='2.5'"
    for (x, y, c) in ((14, 28, ORANGE), (46, 28, SKY), (14, 60, GREEN), (46, 60, GOLD)):
        b += rect(x, y, 32, 32, c, 6, s)
    b += rect(88, 24, 28, 54, "#fff", 12, s) + rect(94, 32, 16, 38, "#8CD0F5", 7, NS) + circ(102, 30, 5, RED, s)
    b += circ(88, 98, 21, "#CFE6FA", s)
    for (x, y, c) in ((80, 92, RED), (95, 90, GOLD), (92, 104, GREEN), (80, 106, ORANGE)):
        b += circ(x, y, 4.5, c, s)
    return svg(w, h, b)


def bench():
    s = f"stroke='{INK}' stroke-width='2.5'"
    b = rect(8, 22, 48, 22, MID, 8, s) + rect(8, 22, 48, 8, "#6C80B8", 4, s)
    return svg(64, 64, b)


# ----------------------------------------------------------------- tokens
def shopper(fill, edge, ring=False):
    b = circ(16, 16, 13, "none", f"stroke='{edge}' stroke-opacity='.35' stroke-width='3'")
    b += circ(16, 16, 9, fill, "stroke='#fff' stroke-width='3'")
    if ring:
        b += circ(16, 16, 13.5, "none", "stroke='#7BD79E' stroke-width='3'")
    return svg(32, 32, b)


def staff_token(accent, extra=""):
    s = f"stroke='{INK}' stroke-width='2'"
    b = f'<path d="M5 30 a11 9 0 0 1 22 0 Z" fill="{accent}" {s}/>' + circ(16, 15, 7, accent, s) + extra
    return svg(32, 32, b)


def main():
    write(PROPS, "unit-restaurant.svg", restaurant())
    write(PROPS, "unit-supermarket.svg", supermarket())
    write(PROPS, "unit-gym.svg", gym())
    write(PROPS, "unit-cinema.svg", cinema())
    write(PROPS, "unit-hotel.svg", hotel())
    write(PROPS, "escalator.svg", escalator())
    write(PROPS, "restroom.svg", restroom())
    write(PROPS, "info-desk.svg", info_desk())
    write(PROPS, "atm.svg", atm())
    write(PROPS, "kids-area.svg", kids_area())
    write(PROPS, "bench.svg", bench())
    write(TOKENS, "shopper-normal.svg", shopper(GREEN, "#2E9A57"))
    write(TOKENS, "shopper-serving.svg", shopper(GREEN, "#2E9A57", ring=True))
    write(TOKENS, "shopper-vip.svg", shopper(GOLD, "#B88700"))
    write(TOKENS, "shopper-unhappy.svg", shopper(RED, "#A02025"))
    write(TOKENS, "staff-cashier.svg", staff_token(STAFF))
    write(TOKENS, "staff-cook.svg", staff_token("#F4F6FB", circ(16, 8, 5.5, "#fff", f"stroke='{INK}' stroke-width='2'")))
    write(TOKENS, "staff-manager.svg", staff_token("#7D5BD6", circ(16, 27, 2.6, GOLD, NS)))
    write(TOKENS, "staff-security.svg", staff_token(DK, rect(9, 6, 14, 5, INK, 2, NS) + rect(7, 10, 18, 2.5, INK, 1, NS)))
    write(TOKENS, "staff-cleaner.svg", staff_token("#2BB5A6", rect(10, 6, 12, 4, "#fff", 2, f"stroke='{INK}' stroke-width='1.5'")))


if __name__ == "__main__":
    main()
