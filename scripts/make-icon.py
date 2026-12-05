from PIL import Image, ImageDraw
import math, os

S = 2048
R = S / 2
img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
d = ImageDraw.Draw(img)

# rounded black tile
pad = int(S * 0.035)
d.rounded_rectangle([pad, pad, S - pad, S - pad], radius=int(S * 0.225), fill=(8, 8, 9, 255))

ring_r = S * 0.345
ring_w = int(S * 0.052)
track = (30, 30, 33, 255)
d.ellipse([R - ring_r, R - ring_r, R + ring_r, R + ring_r], outline=track, width=ring_w)

stops = [(0.0, (74, 222, 128)), (0.5, (250, 204, 21)), (0.78, (249, 115, 22)), (1.0, (239, 68, 68))]
def grad(t):
    for i in range(len(stops) - 1):
        a, ca = stops[i]; b, cb = stops[i + 1]
        if a <= t <= b:
            k = (t - a) / (b - a)
            return tuple(int(ca[j] + (cb[j] - ca[j]) * k) for j in range(3)) + (255,)
    return stops[-1][1] + (255,)

start, sweep = -90, 292
steps = 420
for i in range(steps + 1):
    t = i / steps
    ang = math.radians(start + sweep * t)
    x = R + ring_r * math.cos(ang)
    y = R + ring_r * math.sin(ang)
    r = ring_w / 2
    d.ellipse([x - r, y - r, x + r, y + r], fill=grad(t))

# digital colon in the middle
dot_r = S * 0.046
for cy in (R - S * 0.115, R + S * 0.115):
    d.ellipse([R - dot_r, cy - dot_r, R + dot_r, cy + dot_r], fill=(245, 245, 245, 255))

icon = img.resize((1024, 1024), Image.LANCZOS)
os.makedirs("build", exist_ok=True)
os.makedirs("docs", exist_ok=True)
icon.save("build/icon.png")
icon.save("docs/icon.png")
icon.save("build/icon.ico", sizes=[(256, 256), (128, 128), (64, 64), (48, 48), (32, 32), (16, 16)])
print("icon written", os.path.getsize("build/icon.ico"))