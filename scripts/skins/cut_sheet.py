#!/usr/bin/env python3
# Cut one sheet (nine different characters, 3 by 3, on white) into nine pictures: <out folder>/<name>.webp
# usage: cut_sheet.py <sheet> <out folder> <nine names in reading order, - to leave one out> [how much of the height to keep, from the top]
# e.g. cut_sheet.py maid-3.png src/skins/maid 18 19 20 21 22 23 24 25 q .76      A person is cut at the chest, so the face is still a face in the sidebar.
# HOLES="299,216 61.5,216.5" names points of the sheet where backdrop shows through, closed in by hair or an arm: nothing else tells it from a white apron.
# Needs Pillow, numpy and scipy.
import sys, os, numpy as np
from PIL import Image
from scipy import ndimage as nd
SIDE, PAD, FOOT, WIDE, UP = 240, 1.25, .06, 1.22, 2          # the canvas; the character's box plus a quarter of air; a little of that below its feet; how much wider than tall it may be

def alpha_of(rgb):
    n = rgb.astype(int); mx, mn = n.max(2), n.min(2)
    lab, k = nd.label((mx - mn < 16) & (mn > 236))           # near-white that touches the edge of the sheet is backdrop
    edge = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]])); bg = np.isin(lab, [*edge[edge > 0], *[lab[int(float(y) * UP), int(float(x) * UP)] for x, y in (h.split(',') for h in os.environ.get('HOLES', '').split())]])
    a = np.where(bg, 0., 1.)
    near = nd.binary_dilation(bg, iterations=3) & ~bg         # the blurred rim of the outline: part ink, part backdrop
    t = np.clip((250 - mn) / 150., 0, 1); a[near] = t[near]
    return a

def main():
    sheet, out, names, keep = sys.argv[1], sys.argv[2], sys.argv[3:12], float((sys.argv[12:] or [1])[0])
    if len(names) != 9: sys.exit('nine names, please')
    im = Image.open(sheet).convert('RGB'); im = im.resize((im.width * UP, im.height * UP), Image.LANCZOS); W, H = im.size
    rgb = np.asarray(im).astype(float); a = alpha_of(rgb); lab, k = nd.label(a > .35); size = nd.sum(a > .35, lab, range(1, k + 1)); box = nd.find_objects(lab)
    big = {}
    for i in np.argsort(size)[::-1][:9]:
        y, x = box[i]; c = int((y.start + y.stop) / 2 / (H / 3)) * 3 + int((x.start + x.stop) / 2 / (W / 3))
        if c in big: sys.exit(f'{sheet}: two figures in place {c + 1}')
        big[c] = i
    if len(big) < 9 or min(size[i] for i in big.values()) < .3 * max(size[i] for i in big.values()): sys.exit(f'{sheet}: not nine figures')
    fg = np.where(a[..., None] > .02, np.clip((rgb - 255 * (1 - a[..., None])) / np.maximum(a[..., None], .02), 0, 255), rgb)      # take the white out of the rim
    os.makedirs(out, exist_ok=True)
    for c, name in enumerate(names):
        if name == '-': continue
        y, x = box[big[c]]; m = (y.stop - y.start) // 6; part = {big[c]}
        for i in range(k):                                    # a halo or a star that does not touch the figure still belongs to it
            v, u = box[i]
            if i not in big.values() and size[i] > 150 and v.start > y.start - m and v.stop < y.stop + m and u.start > x.start - m and u.stop < x.stop + m: part.add(i)
        y0 = max(0, min(box[i][0].start for i in part) - 3); y1 = min(H, max(box[i][0].stop for i in part) + 3); x0 = max(0, min(box[i][1].start for i in part) - 3); x1 = min(W, max(box[i][1].stop for i in part) + 3)
        own = nd.binary_dilation(np.isin(lab[y0:y1, x0:x1], [i + 1 for i in part]), iterations=3)
        p = Image.fromarray(np.dstack([fg[y0:y1, x0:x1], a[y0:y1, x0:x1] * own * 255]).round().astype('uint8'), 'RGBA')
        if keep < 1:                                          # what the cut leaves loose at the bottom edge (a hand, a tail) goes
            q = np.asarray(p.crop((0, 0, p.width, int(p.height * keep)))).copy(); l, n = nd.label(q[..., 3] > 90); main_ = np.argmax(nd.sum(l > 0, l, range(1, n + 1))) + 1
            for j in set(l[-4:].ravel()) - {0, main_}: q[nd.binary_dilation(l == j, iterations=4) & (l != main_)] = 0
            p = Image.fromarray(q, 'RGBA'); p = p.crop(p.getbbox())
        S = max(p.height, p.width / WIDE); side = int(S * PAD); f = Image.new('RGBA', (side, side), (0, 0, 0, 0))
        f.paste(p, ((side - p.width) // 2, side - int(S * FOOT) - p.height))
        f.resize((SIDE, SIDE), Image.LANCZOS).save(f'{out}/{name}.webp', quality=88, method=6)
    print(out, *names, 'ok')
main()
