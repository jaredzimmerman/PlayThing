#!/usr/bin/env python3
"""Contact sheets with labels, 3 across, each frame 640 wide."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
import sys
H = Path(__file__).parent
try: FONT = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 20)
except Exception: FONT = ImageFont.load_default()
def sheet(name, ids, cols=3, w=640):
    ids = [i for i in ids if (H/'shots'/f'{i}.png').exists()]
    if not ids: print('empty', name); return
    h = int(w*1280/1920); lab = 30
    rows = (len(ids)+cols-1)//cols
    out = Image.new("RGB", (cols*w, rows*(h+lab)), (18,18,18)); d = ImageDraw.Draw(out)
    for n, i in enumerate(ids):
        x, y = (n%cols)*w, (n//cols)*(h+lab)
        out.paste(Image.open(H/'shots'/f'{i}.png').resize((w,h), Image.LANCZOS), (x, y+lab))
        d.text((x+6, y+4), i, fill=(255,220,120), font=FONT)
    out.save(H/'sheets'/f'{name}.png'); print(name, len(ids), out.size)
if __name__ == '__main__':
    shots = sorted(p.stem for p in (H/'shots').glob('*.png'))
    groups = {}
    for s in shots:
        if s.startswith('core-'):
            bg = '-'.join(s.split('-')[1:-2]) if False else None
            for b in ['black-oled','match-dark','match','contrast','blur','spotlight']:
                if s.startswith(f'core-{b}-'): bg = b; break
            groups.setdefault(f'core-{bg}', []).append(s)
        else:
            groups.setdefault(s.split('-')[0], []).append(s)
    order = ['none','small','medium','large','extra-large','text-only']
    for g, ids in groups.items():
        if g.startswith('core-'):
            ids.sort(key=lambda s: ([i for i,o in enumerate(order) if f'-{o}-' in s] or [9])[0] * 2 + (0 if s.endswith('shown') else 1))
            sheet(g, ids, cols=2, w=860)
        else:
            for i in range(0, len(ids), 9):
                sheet(f'{g}-{i//9+1}', sorted(ids)[i:i+9], cols=3, w=700)
