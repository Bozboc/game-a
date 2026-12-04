"""Play Store graphics: the 512x512 app icon and the 1024x500 feature graphic (needs Pillow).

Run:  python tools/gen_play_assets.py     (screenshots come from store/play/screenshots, taken from the running game)
Writes store/play/icon-512.png and store/play/feature-graphic-1024x500.png
"""
import pathlib
import sys

from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from gen_android_icons import BLUE, banknote  # noqa: E402

OUT = pathlib.Path(__file__).resolve().parent.parent / "store" / "play"
SHOTS = OUT / "screenshots"
TITLE_FONT = "C:/Windows/Fonts/ariblk.ttf"
BODY_FONT = "C:/Windows/Fonts/arialbd.ttf"


def gradient(w, h, top, bottom):
    img = Image.new("RGB", (w, h))
    px = img.load()
    for y in range(h):
        t = y / (h - 1)
        c = tuple(round(top[i] + (bottom[i] - top[i]) * t) for i in range(3))
        for x in range(w):
            px[x, y] = c
    return img


def store_icon():
    """512x512, full square (Google Play masks the corners itself)."""
    s = 512 * 2
    bg = gradient(s, s, (92, 118, 232), (46, 70, 200)).convert("RGBA")
    d = ImageDraw.Draw(bg)
    d.ellipse([-s * 0.25, -s * 0.55, s * 1.25, s * 0.42], fill=(120, 142, 245, 90))
    note = banknote(s, 0.0)
    bg.alpha_composite(note)
    return bg.resize((512, 512), Image.LANCZOS).convert("RGB")


def phone(shot_path, height):
    """A screenshot in a dark rounded frame."""
    shot = Image.open(shot_path).convert("RGB")
    w = round(shot.width * height / shot.height)
    shot = shot.resize((w, height), Image.LANCZOS)
    pad = 8
    frame = Image.new("RGBA", (w + pad * 2, height + pad * 2), (0, 0, 0, 0))
    d = ImageDraw.Draw(frame)
    d.rounded_rectangle([0, 0, frame.width - 1, frame.height - 1], 34, fill=(30, 38, 70))
    mask = Image.new("L", shot.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, shot.width - 1, shot.height - 1], 28, fill=255)
    frame.paste(shot, (pad, pad), mask)
    return frame


def feature_graphic():
    w, h = 1024 * 2, 500 * 2
    img = gradient(w, h, (70, 98, 224), (40, 62, 190)).convert("RGBA")
    glow = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse([-300, -500, 900, 460], fill=(255, 255, 255, 26))
    gd.ellipse([w - 900, h - 440, w + 200, h + 500], fill=(255, 255, 255, 20))
    img.alpha_composite(glow)
    d = ImageDraw.Draw(img)
    # icon + title on the left
    img.alpha_composite(banknote(380, 0.0), (60, 90))
    d.text((90, 640), "Mall Mogul", font=ImageFont.truetype(TITLE_FONT, 156), fill=(255, 255, 255), anchor="ls")
    d.text((96, 750), "Build your own shopping mall.", font=ImageFont.truetype(BODY_FONT, 62), fill=(214, 224, 255), anchor="ls")
    d.text((96, 840), "Lease it out or run it yourself.", font=ImageFont.truetype(BODY_FONT, 62), fill=(214, 224, 255), anchor="ls")
    # two phones on the right
    big = phone(SHOTS / "01-overview.jpg", 860)
    small = phone(SHOTS / "02-shop-menu.jpg", 760)
    img.alpha_composite(small, (w - 900, 200))
    img.alpha_composite(big, (w - 560, 120))
    return img.resize((1024, 500), Image.LANCZOS).convert("RGB")


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    store_icon().convert("RGBA").save(OUT / "icon-512.png", optimize=True)
    feature_graphic().save(OUT / "feature-graphic-1024x500.png", optimize=True)
    print("wrote icon-512.png and feature-graphic-1024x500.png")
