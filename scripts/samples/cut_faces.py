"""Download the fictional face contact sheet and cut it into 12 square crops.

Finds the dark gutters between tiles by scanning row/column brightness, so the
crop follows the real grid rather than assuming equal tiles.
"""
import io, json, os, sys, urllib.request
from PIL import Image

cfg = json.load(open("scripts/samples/faces.json"))
raw = urllib.request.urlopen(cfg["url"], timeout=60).read()
img = Image.open(io.BytesIO(raw)).convert("RGB")
W, H = img.size
g = img.convert("L")
px = g.load()

def bands(length, other, along_x):
    # mean brightness of each column (along_x) or row
    means = []
    for i in range(length):
        s = 0
        step = max(1, other // 200)
        n = 0
        for j in range(0, other, step):
            s += px[i, j] if along_x else px[j, i]
            n += 1
        means.append(s / n)
    return means

def splits(means, parts):
    # pick parts-1 darkest separators, each near the expected even split
    L = len(means)
    cuts = []
    for k in range(1, parts):
        center = L * k // parts
        win = L // (parts * 4)
        lo, hi = center - win, center + win
        idx = min(range(lo, hi), key=lambda i: means[i])
        # expand to the whole dark band
        a = idx
        while a > lo and means[a - 1] < means[idx] + 12: a -= 1
        b = idx
        while b < hi and means[b + 1] < means[idx] + 12: b += 1
        cuts.append((a, b))
    edges = [(0, 0)] + cuts + [(L, L)]
    return [(edges[i][1] + (1 if i else 0), edges[i + 1][0]) for i in range(parts)]

xs = splits(bands(W, H, True), cfg["cols"])
ys = splits(bands(H, W, False), cfg["rows"])
out = "public/samples/faces"
os.makedirs(out, exist_ok=True)
n = 0
for r, (y0, y1) in enumerate(ys):
    for c, (x0, x1) in enumerate(xs):
        tile = img.crop((x0, y0, x1, y1))
        w, h = tile.size
        s = min(w, h)
        # inset 4% to drop any gutter edge, keep the face centred
        pad = int(s * 0.04)
        left = (w - s) // 2 + pad
        top = (h - s) // 2 + pad
        sq = tile.crop((left, top, left + s - 2 * pad, top + s - 2 * pad)).resize((256, 256), Image.LANCZOS)
        n += 1
        sq.save(f"{out}/face-{n:02d}.jpg", quality=82, optimize=True)
print("grid", W, H, "xs", xs, "ys", ys, "saved", n)
