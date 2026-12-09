"""Generate PNG app icons (gearbox-free) for the PWA from scratch.
Style matches icon.svg: dark rounded bg, blue isometric box, amber tape stripe.
"""
from PIL import Image, ImageDraw
import os

WEB = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "web")
S = 512  # supersample canvas

BG = "#1a1a2e"
BOX = (37, 99, 235)      # blue
FACE = (37, 99, 235, 90) # translucent fill (RGBA)
EDGE = (96, 165, 250)    # light blue
TAPE = (245, 158, 11)    # amber

def rounded_bg(d):
    d.rounded_rectangle([0, 0, S, S], radius=96, fill=BG)

def box(d):
    # isometric box centered, matching SVG proportions
    pts_top    = [(96, 190), (256, 120), (416, 190), (256, 260)]
    pts_front_l= [(96, 190), (256, 260), (256, 430), (96, 360)]
    pts_front_r= [(256, 260), (416, 190), (416, 360), (256, 430)]
    # translucent faces
    overlay = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    od = ImageDraw.Draw(overlay)
    od.polygon(pts_top, fill=(37, 99, 235, 70))
    od.polygon(pts_front_l, fill=(37, 99, 235, 45))
    od.polygon(pts_front_r, fill=(37, 99, 235, 60))
    d.bitmap((0, 0), overlay)
    # edges
    for poly, col in [
        (pts_top + [pts_top[0]], EDGE),
        ([pts_top[0], pts_top[2]], EDGE),
        ([(256, 260), (256, 430)], EDGE),
        ([(96, 190), (96, 360), (256, 430)], (59, 130, 246)),
        ([(416, 190), (416, 360), (256, 430)], (59, 130, 246)),
    ]:
        d.line(poly, fill=col, width=18, joint="curve")
    # amber tape stripe across the top
    d.line([(176, 155), (336, 225)], fill=TAPE, width=14)

def make(size, fname):
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    rounded_bg(d)
    box(d)
    img = img.resize((size, size), Image.LANCZOS)
    # flatten onto white-safe bg for iOS (no transparency there)
    out = Image.new("RGB", (size, size), BG)
    out.paste(img, mask=img.split()[3])
    path = os.path.join(WEB, fname)
    out.save(path, "PNG")
    print("wrote", path, os.path.getsize(path), "bytes")

make(512, "icon-512.png")
make(192, "icon-192.png")
make(180, "apple-touch-icon.png")
