"""
Builds Kael's idle-motion layers from the approved master.

Each layer is a soft-edged piece of the painting (hair locks, cape) that includes the smooth background
around it, so when the app sways it a few pixels, the vacated space is filled by the layer's own
background, not a hole. Region edges are kept in smooth areas or near the pivot, where motion is ~0.

Usage: python make_motion_layers.py <assets/welcome> <preview-dir>
"""
import sys, json
from PIL import Image, ImageDraw, ImageFilter
import numpy as np

base_dir, prev_dir = sys.argv[1], sys.argv[2]
master = Image.open(base_dir + '/source/kael-master-refined.png').convert('RGB')
W, H = master.size
# Same bottom fade as kael-hero.webp (make_assets.py), so layers match the base exactly.
_a = np.asarray(master).astype(float)
_y = np.arange(H)[:, None, None] / H
_f = np.clip((0.97 - _y) / (0.97 - 0.82), 0, 1); _f = _f * _f * (3 - 2 * _f)
master = Image.fromarray((_a * _f).clip(0, 255).astype('uint8'))

# Region polygons (source px), pivot line (motion is 0 there, grows linearly below), max sway in px, feather.
REGIONS = {
    'hair-left':  dict(poly=[(170, 230), (290, 205), (318, 300), (300, 360), (296, 450), (326, 515), (322, 565), (280, 578), (170, 578)], pivot=250, sway=5.0, feather=12),
    'hair-right': dict(poly=[(585, 175), (700, 175), (720, 330), (690, 505), (645, 522), (612, 470), (608, 330), (575, 250)], pivot=215, sway=4.0, feather=16),
    'hair-top':   dict(poly=[(300, 120), (560, 110), (640, 170), (600, 235), (420, 250), (300, 235)], pivot=245, sway=-2.5, feather=20),
    'cape':       dict(poly=[(900, 790), (1024, 720), (1024, 1340), (880, 1340), (850, 1100), (858, 880)], pivot=780, sway=7.0, feather=30),
}

def region_mask(poly, feather):
    m = Image.new('L', (W, H), 0)
    ImageDraw.Draw(m).polygon(poly, fill=255)
    return m.filter(ImageFilter.GaussianBlur(feather))

def shift_rows(arr, pivot, sway, t):
    """Horizontal shift growing linearly below the pivot (a skew): what the app's skewX does."""
    out = np.empty_like(arr)
    ys = np.arange(arr.shape[0])
    span = 1300 - pivot if pivot > 500 else 560 - pivot
    for y in ys:
        dx = max(0.0, (y - pivot) / span) * sway * t if pivot < y or sway < 0 else 0.0
        if sway < 0:  # top spikes: motion grows upward from the pivot
            dx = max(0.0, (pivot - y) / 140) * -sway * t
        xs = np.arange(arr.shape[1]) - dx
        x0 = np.clip(np.floor(xs).astype(int), 0, arr.shape[1] - 1); x1 = np.clip(x0 + 1, 0, arr.shape[1] - 1)
        f = (xs - np.floor(xs))[:, None]
        out[y] = arr[y, x0] * (1 - f) + arr[y, x1] * f
    return out

meta = {'size': [W, H], 'layers': {}}
rgb = np.asarray(master).astype(float)
layers = {}
for name, r in REGIONS.items():
    m = region_mask(r['poly'], r['feather'])
    xs = [p[0] for p in r['poly']]; ys = [p[1] for p in r['poly']]
    pad = r['feather'] * 2 + 10
    box = (max(0, min(xs) - pad), max(0, min(ys) - pad), min(W, max(xs) + pad), min(H, max(ys) + pad))
    layer = master.convert('RGBA'); layer.putalpha(m)
    layer.crop(box).save(f"{base_dir}/kael-{name}.webp", 'WEBP', quality=90, method=6)
    meta['layers'][name] = dict(box=list(box), pivotY=r['pivot'], sway=r['sway'])
    layers[name] = (np.asarray(m).astype(float) / 255, r)
json.dump(meta, open(base_dir + '/source/motion-layers.json', 'w'), indent=1)

def frame(t):
    out = rgb.copy()
    for name, (alpha, r) in layers.items():
        a = shift_rows(np.dstack([rgb, alpha * 255]), r['pivot'], r['sway'], t)
        al = a[..., 3:4] / 255
        out = out * (1 - al) + a[..., :3] * al
    return out.clip(0, 255).astype('uint8')

for t, label in [(1, 'plus'), (-1, 'minus')]:
    f = Image.fromarray(frame(t))
    f.crop((150, 100, 750, 650)).resize((1200, 1100), Image.LANCZOS).save(f'{prev_dir}/motion-head-{label}.png')
    f.crop((600, 520, 1024, 1350)).save(f'{prev_dir}/motion-cape-{label}.png')
# difference map between the two extremes: where it moves, and that the face doesn't
d = np.abs(frame(1).astype(int) - frame(-1).astype(int)).sum(2)
Image.fromarray(np.clip(d * 4, 0, 255).astype('uint8')).save(f'{prev_dir}/motion-diff.png')
print('face moved px:', int((d[300:600, 325:570] > 6).sum()), ' pauldron moved px:', int((d[560:770, 640:900] > 6).sum()))
