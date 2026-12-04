"""Generate the Android launcher icons and splash screens (needs Pillow). Run: python tools/gen_android_icons.py"""
import pathlib
from PIL import Image, ImageDraw, ImageFont

RES = pathlib.Path(__file__).resolve().parent.parent / "android" / "app" / "src" / "main" / "res"
BLUE, GREEN, DARK, INK = (58, 85, 214), (61, 190, 110), (31, 122, 69), (47, 61, 99)
FONT = "C:/Windows/Fonts/arialbd.ttf"


def banknote(size, pad=0.0):
    """A green banknote with a ring and a dollar sign on a transparent square."""
    s = size * 4
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    m = s * (0.17 + pad)
    x0, x1 = m, s - m
    h = (x1 - x0) * 0.62
    y0 = (s - h) / 2
    r = (x1 - x0) * 0.1
    d.rounded_rectangle([x0, y0 + s * 0.02, x1, y0 + h + s * 0.02], r, fill=DARK)
    d.rounded_rectangle([x0, y0, x1, y0 + h], r, fill=GREEN, outline=(255, 255, 255), width=int(s * 0.018))
    d.rounded_rectangle([x0 + s * 0.05, y0 + s * 0.05, x1 - s * 0.05, y0 + h - s * 0.05], r * 0.6, outline=(185, 240, 205), width=int(s * 0.012))
    cx, cy, cr = s / 2, y0 + h / 2, h * 0.3
    d.ellipse([cx - cr, cy - cr, cx + cr, cy + cr], fill=(143, 224, 174), outline=DARK, width=int(s * 0.014))
    f = ImageFont.truetype(FONT, int(cr * 1.5))
    d.text((cx, cy), "$", font=f, fill=DARK, anchor="mm")
    for dx in (-1, 1):
        px = cx + dx * (x1 - x0) * 0.36
        d.ellipse([px - s * 0.016, cy - s * 0.016, px + s * 0.016, cy + s * 0.016], fill=(185, 240, 205))
    return img.resize((size, size), Image.LANCZOS)


def icon(size, round_=False):
    s = size * 4
    bg = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(bg)
    if round_:
        d.ellipse([0, 0, s - 1, s - 1], fill=BLUE)
    else:
        d.rounded_rectangle([0, 0, s - 1, s - 1], s * 0.22, fill=BLUE)
    d.ellipse([-s * 0.2, -s * 0.5, s * 1.2, s * 0.45], fill=(92, 118, 232))  # soft highlight
    bg = bg.resize((size, size), Image.LANCZOS)
    bg.alpha_composite(banknote(size, 0.0))
    return bg


def main():
    densities = {"mdpi": 1, "hdpi": 1.5, "xhdpi": 2, "xxhdpi": 3, "xxxhdpi": 4}
    for name, k in densities.items():
        folder = RES / f"mipmap-{name}"
        folder.mkdir(parents=True, exist_ok=True)
        icon(round(48 * k)).save(folder / "ic_launcher.png")
        icon(round(48 * k), True).save(folder / "ic_launcher_round.png")
        fg = Image.new("RGBA", (round(108 * k),) * 2, (0, 0, 0, 0))  # adaptive icon: keep art in the central 66 %
        art = banknote(round(108 * k * 0.9), 0.06)
        fg.alpha_composite(art, (round(108 * k * 0.05),) * 2)
        fg.save(folder / "ic_launcher_foreground.png")

    (RES / "values" / "ic_launcher_background.xml").write_text(
        '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#3A55D6</color>\n</resources>\n',
        encoding="utf-8",
    )

    # splash screens: soft white-blue background, the banknote and the name (same size as the existing placeholders)
    for path in RES.glob("drawable*/splash.png"):
        w, h = Image.open(path).size
        sp = Image.new("RGB", (w, h), (247, 249, 253))
        side = int(min(w, h) * 0.34)
        sp.paste(banknote(side), ((w - side) // 2, int(h * 0.5 - side * 0.9)), banknote(side))
        d = ImageDraw.Draw(sp)
        d.text((w / 2, h * 0.5 + side * 0.35), "MALL MOGUL", font=ImageFont.truetype(FONT, int(side * 0.26)), fill=INK, anchor="mm")
        sp.save(path)
    print("icons and splash screens written")


if __name__ == "__main__":
    main()
