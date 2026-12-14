import sys
from PIL import Image
im = Image.open(sys.argv[1]).convert('RGB'); W, H = im.size; print('size', W, H)
px = im.load()
def navy(p): r, g, b = p; return b > r + 20 and b < 120 and r < 45 and g < 60
seen = set(); comps = []
step = 2
for y in range(0, H, step):
    for x in range(0, W, step):
        if (x, y) in seen or not navy(px[x, y]): continue
        stack = [(x, y)]; seen.add((x, y)); pts = []
        while stack:
            cx, cy = stack.pop(); pts.append((cx, cy))
            for nx, ny in ((cx+step, cy), (cx-step, cy), (cx, cy+step), (cx, cy-step)):
                if 0 <= nx < W and 0 <= ny < H and (nx, ny) not in seen and navy(px[nx, ny]):
                    seen.add((nx, ny)); stack.append((nx, ny))
        if len(pts) > 2000: comps.append(pts)
for pts in comps:
    xs = [p[0] for p in pts]; x0, x1 = min(xs), max(xs)
    left = [p[1] for p in pts if p[0] <= x0 + 4]; right = [p[1] for p in pts if p[0] >= x1 - 4]
    touches = x0 == 0 or x1 >= W - 2 or min(p[1] for p in pts) == 0
    print(dict(n=len(pts), x0=x0, x1=x1, yt0=min(left), yb0=max(left), yt1=min(right), yb1=max(right), edge=touches))
