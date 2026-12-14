"""Chroma-key generated sprites: flood-fill background from the borders, despill, trim, resize, save webp."""
import sys, os
from PIL import Image, ImageDraw, ImageChops, ImageFilter

def key(src, dst, height, key_rgb=(0, 255, 0), thresh=110):
    im = Image.open(src).convert('RGB')
    w, h = im.size
    marker = (255, 0, 254) if key_rgb == (0, 255, 0) else (0, 254, 1)
    pts = [(0, 0), (w-1, 0), (0, h-1), (w-1, h-1), (w//2, 0), (w//2, h-1), (0, h//2), (w-1, h//2)]
    for p in pts:
        if ImageChops.difference(Image.new('RGB', (1, 1), im.getpixel(p)), Image.new('RGB', (1, 1), key_rgb)).getbbox() is None or sum(abs(a-b) for a, b in zip(im.getpixel(p), key_rgb)) < 200:
            ImageDraw.floodfill(im, p, marker, thresh=thresh)
    r, g, b = im.split()
    # alpha: 0 where pixel == marker
    mr = r.point(lambda v: 255 if v == marker[0] else 0)
    mg = g.point(lambda v: 255 if v == marker[1] else 0)
    mb = b.point(lambda v: 255 if v == marker[2] else 0)
    bg = ImageChops.multiply(ImageChops.multiply(mr, mg), mb)
    # second pass: enclosed pockets of pure key colour (gaps under chairs, between legs)
    if key_rgb == (0, 255, 0):
        pocket = ImageChops.multiply(ImageChops.multiply(g.point(lambda v: 255 if v > 170 else 0), r.point(lambda v: 255 if v < 110 else 0)), b.point(lambda v: 255 if v < 110 else 0))
    else:
        pocket = ImageChops.multiply(ImageChops.multiply(r.point(lambda v: 255 if v > 170 else 0), b.point(lambda v: 255 if v > 170 else 0)), g.point(lambda v: 255 if v < 110 else 0))
    bg = ImageChops.lighter(bg, pocket)
    alpha = ImageChops.invert(bg).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.8))
    # despill green (or magenta)
    if key_rgb == (0, 255, 0):
        g = ImageChops.darker(g, ImageChops.lighter(r, b).point(lambda v: min(255, v + 18)))
    else:
        spill = ImageChops.subtract(ImageChops.darker(r, b), g)
        r = ImageChops.subtract(r, spill); b = ImageChops.subtract(b, spill)
    out = Image.merge('RGBA', (r, g, b, alpha))
    bbox = alpha.point(lambda v: 255 if v > 20 else 0).getbbox()
    out = out.crop(bbox)
    if height:
        out = out.resize((round(out.width * height / out.height), height), Image.LANCZOS)
    out.save(dst, 'WEBP', quality=88, method=6)
    return out.size

if __name__ == '__main__':
    src, dst, height = sys.argv[1], sys.argv[2], int(sys.argv[3])
    k = (255, 0, 255) if len(sys.argv) > 4 and sys.argv[4] == 'magenta' else (0, 255, 0)
    print(dst, key(src, dst, height, k))
