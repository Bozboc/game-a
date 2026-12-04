"""Unit icons for the extra mall shop types (assets-src/props/unit-<id>.svg). Original art, drawn from basic shapes.

Run:  python tools/gen_shop_icons.py   (safe to re-run; overwrites)
"""
import pathlib

PROPS = pathlib.Path(__file__).resolve().parent.parent / "assets-src" / "props"
INK = "#2F3D63"
W = "#fff"


def card(color, glyph):
    return (
        '<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128" '
        'stroke-linejoin="round" stroke-linecap="round">'
        '<rect x="4" y="4" width="120" height="120" rx="16" fill="#FBFCFF" stroke="#C9D1E3" stroke-width="2.5"/>'
        f'<g stroke="{INK}" stroke-width="3" fill="{color}">{glyph}</g></svg>\n'
    )


GLYPHS = {
    "icecream": ("#F78FB3", '<path d="M44 66 L64 108 L84 66 Z" fill="#E6B26B"/><circle cx="50" cy="58" r="17"/>'
                 '<circle cx="78" cy="58" r="17" fill="#FFD9E6"/><circle cx="64" cy="42" r="17" fill="#B77A52"/>'),
    "bakery": ("#D9A05B", '<ellipse cx="64" cy="70" rx="40" ry="26"/><path d="M44 58 l8 -8 M60 54 l8 -8 M76 58 l8 -8" fill="none"/>'),
    "shoes": ("#8E6BBF", '<path d="M24 82 L24 52 Q24 44 34 46 L52 52 Q60 70 82 72 Q104 72 104 86 L104 92 L24 92 Z"/>'
              '<rect x="24" y="86" width="80" height="8" rx="3" fill="#fff"/>'),
    "jewelry": ("#E0B100", '<circle cx="64" cy="76" r="26" fill="none" stroke-width="8"/>'
                '<path d="M52 38 L76 38 L84 50 L64 70 L44 50 Z" fill="#8EE6F5"/>'),
    "cosmetics": ("#E94F9B", '<rect x="48" y="62" width="32" height="44" rx="4"/><rect x="52" y="44" width="24" height="20" rx="3" fill="#fff"/>'
                  '<path d="M54 44 L64 24 L74 44 Z"/>'),
    "books": ("#4C8BF5", '<rect x="24" y="76" width="80" height="20" rx="3"/><rect x="30" y="54" width="72" height="20" rx="3" fill="#E5484D"/>'
              '<rect x="22" y="32" width="76" height="20" rx="3" fill="#3DBE6E"/>'),
    "pharmacy": ("#1FA67A", '<rect x="26" y="26" width="76" height="76" rx="18"/><path d="M64 42 V86 M42 64 H86" stroke="#fff" stroke-width="12" fill="none"/>'),
    "optical": ("#3FA7C9", '<circle cx="42" cy="70" r="22" fill="#DDF4FB"/><circle cx="86" cy="70" r="22" fill="#DDF4FB"/>'
                '<path d="M64 66 Q64 60 64 66 M62 68 H66 M20 62 L14 52 M108 62 L114 52" fill="none"/>'),
    "mobile": ("#5B6CFF", '<rect x="40" y="22" width="48" height="84" rx="10"/><rect x="46" y="32" width="36" height="56" rx="3" fill="#DDE3FF"/>'
               '<circle cx="64" cy="97" r="4" fill="#fff"/>'),
    "sports": ("#F2542D", '<circle cx="64" cy="64" r="38" fill="#fff"/><path d="M64 26 V102 M26 64 H102 M37 37 Q64 64 37 91 M91 37 Q64 64 91 91" fill="none"/>'),
    "salon": ("#B565D9", '<circle cx="44" cy="90" r="14" fill="#fff"/><circle cx="84" cy="90" r="14" fill="#fff"/>'
              '<path d="M52 78 L92 26 M76 78 L36 26" fill="none" stroke-width="6"/>'),
    "homedecor": ("#5FAE6B", '<path d="M42 28 H86 L98 66 H30 Z" fill="#FFE29A"/><rect x="60" y="66" width="8" height="28" fill="#8FA3D1"/>'
                  '<rect x="42" y="94" width="44" height="10" rx="4"/>'),
    "arcade": ("#7C4DFF", '<rect x="34" y="20" width="60" height="92" rx="8"/><rect x="42" y="30" width="44" height="32" rx="3" fill="#0F1630"/>'
               '<circle cx="52" cy="82" r="5" fill="#E5484D"/><circle cx="76" cy="82" r="5" fill="#F5B800"/><rect x="58" y="92" width="12" height="10" rx="2" fill="#fff"/>'),
}

if __name__ == "__main__":
    for cid, (color, glyph) in GLYPHS.items():
        (PROPS / f"unit-{cid}.svg").write_text(card(color, glyph), encoding="utf-8")
        print("wrote unit-" + cid + ".svg")
