#!/usr/bin/env python3
"""Synthetic audit covers. Flat, known tones only, so a colour result can
be checked against what is actually in the image. Real covers (Five Star,
Circus) come from verify/transition."""
from pathlib import Path
from PIL import Image, ImageDraw

HERE = Path(__file__).parent
S = 800

def save(name, draw):
    img = Image.new("RGB", (S, S))
    draw(ImageDraw.Draw(img))
    img.save(HERE / name)

# Mid-tone salmon with a real mid-tone blue: no light tone above the old
# secondary rule's 0.65 lightness floor and no dark swatch, which is the
# shape that made both Spotlight blobs #cd6f64 on a real cover.
def mid_hues(d):
    d.rectangle([0, 0, S, S], fill=(205, 111, 100))       # #cd6f64
    d.rectangle([0, 500, S, S], fill=(74, 111, 165))      # #4a6fa5
    d.ellipse([480, 90, 720, 330], fill=(74, 111, 165))
save("cover-mid-hues.png", mid_hues)

# One hue family with real darker and lighter shades of itself.
def mono_shades(d):
    d.rectangle([0, 0, S, S], fill=(205, 111, 100))
    d.rectangle([0, 520, S, S], fill=(146, 72, 63))
    d.ellipse([90, 90, 380, 380], fill=(222, 152, 139))
save("cover-mono-shades.png", mono_shades)

# Truly one flat tone. No second real colour exists to pick.
save("cover-flat.png", lambda d: d.rectangle([0, 0, S, S], fill=(205, 111, 100)))

# Light, saturated cover: white-text legibility in Match / Blur.
def light(d):
    d.rectangle([0, 0, S, S], fill=(232, 212, 77))        # #e8d44d
    d.ellipse([150, 150, 650, 650], fill=(240, 224, 130))
    d.rectangle([0, 680, S, S], fill=(60, 52, 30))
save("cover-light.png", light)

print("covers written")
