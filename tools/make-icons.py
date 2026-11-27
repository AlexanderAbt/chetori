#!/usr/bin/env python3
"""Erzeugt die App-Icons (Sprechblase auf Türkis).  python3 tools/make-icons.py"""
from pathlib import Path
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent.parent / "icons"
TEAL = (48, 72, 201)
TEAL_DARK = (37, 56, 166)
WHITE = (255, 255, 255)
GOLD = (242, 169, 59)


def draw_icon(size: int, maskable: bool = False, rounded: bool = False) -> Image.Image:
    s = size * 4  # supersampling
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    if rounded:
        d.rounded_rectangle([0, 0, s, s], radius=int(s * 0.22), fill=TEAL)
    else:
        d.rectangle([0, 0, s, s], fill=TEAL)
    d.ellipse([s * -0.2, s * 0.55, s * 0.9, s * 1.6], fill=TEAL_DARK)
    pad = 0.2 if maskable else 0.14
    # zwei überlappende Sprechblasen (Dialog)
    bx0, by0, bx1, by1 = s * pad, s * (pad + 0.04), s * (1 - pad - 0.12), s * (0.62 - pad * 0.3)
    d.rounded_rectangle([bx0, by0, bx1, by1], radius=int(s * 0.1), fill=WHITE)
    d.polygon([(bx0 + s * 0.12, by1 - 2), (bx0 + s * 0.08, by1 + s * 0.12), (bx0 + s * 0.26, by1 - 2)], fill=WHITE)
    cx0, cy0, cx1, cy1 = s * (pad + 0.26), s * (0.5 - pad * 0.1), s * (1 - pad), s * (0.86 - pad * 0.6)
    d.rounded_rectangle([cx0, cy0, cx1, cy1], radius=int(s * 0.09), fill=GOLD)
    d.polygon([(cx1 - s * 0.12, cy1 - 2), (cx1 - s * 0.06, cy1 + s * 0.1), (cx1 - s * 0.24, cy1 - 2)], fill=GOLD)
    # Punkte in der weißen Blase
    r = s * 0.035
    my = (by0 + by1) / 2
    for i in range(3):
        mx = bx0 + (bx1 - bx0) * (0.3 + 0.2 * i)
        d.ellipse([mx - r, my - r, mx + r, my + r], fill=TEAL)
    return img.resize((size, size), Image.LANCZOS)


OUT.mkdir(exist_ok=True)
draw_icon(192).save(OUT / "icon-192.png")
draw_icon(512).save(OUT / "icon-512.png")
draw_icon(512, maskable=True).save(OUT / "icon-512-maskable.png")
draw_icon(180).convert("RGB").save(OUT / "apple-touch-icon.png")
print("Icons erstellt in", OUT)
