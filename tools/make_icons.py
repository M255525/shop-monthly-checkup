# 產生 PWA 圖示：程式自繪「木框黑板＋紅黃綠燈＋粉筆折線＋收銀小票」，沒有外部素材。
import os
from PIL import Image, ImageDraw

WOOD, WOOD_D, BOARD, CHALK = '#8A5A32', '#6B4424', '#26443A', '#F4F1E8'
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'icons')
os.makedirs(out, exist_ok=True)


def draw(size, pad):
    s = 4 * size
    im = Image.new('RGB', (s, s), WOOD_D)
    d = ImageDraw.Draw(im)
    x0, x1 = pad * s, (1 - pad) * s
    w = x1 - x0
    d.rounded_rectangle([x0, x0, x1, x1], radius=w * .14, fill=WOOD)
    b = w * .08
    d.rounded_rectangle([x0 + b, x0 + b, x1 - b, x1 - b], radius=w * .07, fill=BOARD)
    # 三個燈
    cy, r = x0 + w * .27, w * .075
    for i, c in enumerate(('#E8604C', '#F2B632', '#5CC27E')):
        cx = x0 + w * (.28 + i * .2)
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=c)
    # 粉筆折線
    pts = [(.2, .72), (.34, .6), (.46, .66), (.6, .48), (.74, .52)]
    d.line([(x0 + w * px, x0 + w * py) for px, py in pts], fill=CHALK, width=int(w * .035), joint='curve')
    # 收銀小票（下緣鋸齒）
    rx0, rx1, ry0, ry1 = x0 + w * .6, x0 + w * .86, x0 + w * .55, x0 + w * .9
    teeth = 5; tw = (rx1 - rx0) / teeth
    poly = [(rx0, ry0), (rx1, ry0), (rx1, ry1)]
    for k in range(teeth):
        poly += [(rx1 - tw * (k + .5), ry1 - tw * .5), (rx1 - tw * (k + 1), ry1)]
    d.polygon(poly, fill='#FFFDF8')
    for k in range(3):
        ly = ry0 + (ry1 - ry0) * (.2 + k * .2)
        d.line([(rx0 + tw * .5, ly), (rx1 - tw * (.5 if k < 2 else 1.6), ly)], fill='#9A8F80', width=int(w * .018))
    return im.resize((size, size), Image.LANCZOS)


draw(192, .04).save(os.path.join(out, 'icon-192.png'))
draw(512, .04).save(os.path.join(out, 'icon-512.png'))
draw(512, .14).save(os.path.join(out, 'icon-maskable-512.png'))
print('ok')
