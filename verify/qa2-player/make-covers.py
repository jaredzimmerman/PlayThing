#!/usr/bin/env python3
"""Adversarial covers for qa2-player. Known tones, realistic shapes."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter
import math, random
H = Path(__file__).parent
S = 800
def save(name, img): img.save(H / name); print(name, img.size)
def canvas(c): return Image.new("RGB", (S, S), c)

# near-black cover (dark ambient / metal): dim blue moon
img = canvas((10, 13, 24)); d = ImageDraw.Draw(img)
d.ellipse([480, 90, 700, 310], fill=(38, 52, 92)); d.rectangle([0, 620, S, S], fill=(6, 7, 12))
for x in range(0, S, 40): d.line([x, 620, x+120, S], fill=(18, 24, 44), width=3)
save("cover-dark.png", img)
# pure black / pure white / mid grey (extraction extremes)
save("cover-black.png", canvas((0, 0, 0)))
save("cover-white.png", canvas((255, 255, 255)))
img = canvas((119, 119, 119)); d = ImageDraw.Draw(img)
d.ellipse([200, 200, 600, 600], fill=(128, 128, 128)); d.rectangle([0, 680, S, S], fill=(108, 108, 108))
save("cover-grey.png", img)
# near-white minimal (pale paper, thin ink)
img = canvas((244, 241, 234)); d = ImageDraw.Draw(img)
for i in range(9): d.line([90, 140+i*58, 560-i*30, 140+i*58], fill=(70, 70, 74), width=5)
d.ellipse([580, 560, 690, 670], outline=(150, 60, 50), width=8)
save("cover-paper.png", img)
# saturated magenta/red
img = canvas((214, 0, 92)); d = ImageDraw.Draw(img)
d.ellipse([80, 80, 560, 560], fill=(255, 30, 30)); d.ellipse([420, 380, 760, 720], fill=(120, 0, 200))
save("cover-saturated.png", img)
# split: bright left, dark right. Blur static is rotate(180deg), so the
# bright half lands behind the right-hand text column.
img = canvas((16, 22, 48)); d = ImageDraw.Draw(img)
d.rectangle([0, 0, 420, S], fill=(250, 226, 120)); d.ellipse([40, 180, 380, 520], fill=(255, 248, 210))
save("cover-split.png", img)
# mid green whose white contrast sits just above the 3:1 ink-flip floor
img = canvas((46, 140, 84)); d = ImageDraw.Draw(img)
d.ellipse([120, 120, 520, 520], fill=(64, 168, 104)); d.rectangle([0, 640, S, S], fill=(30, 104, 62))
save("cover-green.png", img)
# B/W photo-ish mono (greyscale only, no chroma anywhere)
img = canvas((34, 34, 34)); d = ImageDraw.Draw(img)
for i in range(14):
    v = 40 + i*14
    d.ellipse([60+i*22, 90+i*16, 740-i*18, 700-i*14], outline=(v, v, v), width=16)
save("cover-bw.png", img)
# non-square 16:9 (MA local / video thumb): circles show stretch
img = Image.new("RGB", (1280, 720), (24, 60, 110)); d = ImageDraw.Draw(img)
for cx in (220, 640, 1060): d.ellipse([cx-160, 200, cx+160, 520], fill=(240, 180, 60), outline=(255,255,255), width=8)
d.rectangle([0, 600, 1280, 720], fill=(12, 30, 60))
save("cover-wide.png", img)
# detailed 512px (MA imageproxy size=512) to judge upscale softness
random.seed(7); img = Image.new("RGB", (512, 512), (30, 34, 70)); d = ImageDraw.Draw(img)
for _ in range(2600):
    x, y = random.randrange(512), random.randrange(512); r = random.randrange(1, 5)
    d.ellipse([x-r, y-r, x+r, y+r], fill=(random.randrange(120,256), random.randrange(80,220), random.randrange(40,180)))
for i in range(0, 512, 16): d.line([i, 430, i, 512], fill=(230, 230, 230), width=2)
save("cover-512.png", img)
# skin/red real-ish second track for transitions is five-star; add teal
img = canvas((0, 96, 110)); d = ImageDraw.Draw(img)
d.ellipse([140, 100, 660, 620], fill=(0, 170, 180)); d.ellipse([300, 260, 520, 480], fill=(250, 200, 90))
save("cover-teal.png", img)
