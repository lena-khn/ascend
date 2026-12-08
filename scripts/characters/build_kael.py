"""Cut Kael's rig master (v3, benchmark style) into animation parts.

Input : assets/characters/kael/src/rig-master-keyed.png   (python key.py rig-master-raw.png rig-master-keyed.png)
        assets/characters/kael/src/fist-keyed.png         (separately generated fist, same style)
Output: assets/characters/kael/parts/*.png                (parts at full resolution, placed in master space)
        assets/characters/kael/rig.parts.json             (part rectangles)
        assets/characters/kael/src/rig-master.png         (keyed + colour-corrected master)

Every pixel of the master belongs to exactly one part (hard, exclusive cuts), so the rest pose
recomposes the master exactly. Areas hidden behind moving parts (torso sides behind the arms, cape
behind the arm and coat, forearm tops inside the sleeve) are filled so motion never opens holes.
This is a programmatic cut, not a hand-painted layered PSD; see docs/characters/PIPELINE.md.
The v2 (flat cel) build is kept in scripts/characters/superseded/ for reference.
"""
import json
import math
import os

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
CH = os.path.join(ROOT, 'assets', 'characters', 'kael')
SRC = os.path.join(CH, 'src')
PARTS = os.path.join(CH, 'parts')
os.makedirs(PARTS, exist_ok=True)
for f in os.listdir(PARTS):
    os.remove(os.path.join(PARTS, f))

W, H = 1024, 1536
SS = 4


def poly_mask(points):
    im = Image.new('L', (W * SS, H * SS), 0)
    ImageDraw.Draw(im).polygon([(x * SS, y * SS) for x, y in points], fill=255)
    return np.asarray(im.resize((W, H), Image.LANCZOS)).astype(np.float32) / 255


def nearest_fill(img, known, region, blur=3.0):
    _, (iy, ix) = ndimage.distance_transform_edt(~known, return_indices=True)
    near = img[iy, ix]
    soft = np.stack([ndimage.gaussian_filter(near[..., c], blur) for c in range(3)], -1)
    out = img.copy()
    out[region] = soft[region]
    return out


# ---------------------------------------------------------------- load + colour correction
m = np.asarray(Image.open(os.path.join(SRC, 'rig-master-keyed.png')).convert('RGBA')).astype(np.float32)
rgb, A = m[..., :3].copy(), m[..., 3] / 255
yy, xx = np.mgrid[0:H, 0:W]
r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
lum = 0.3 * r + 0.59 * g + 0.11 * b

# 1. The hanging pauldron strap and the thigh strap came out brown: make them black leather.
strap_zone = ((xx > 562) & (xx < 604) & (yy > 286) & (yy < 440)) | ((xx > 480) & (xx < 575) & (yy > 690) & (yy < 880))
brown = (r - b > 18) & (r - g > 8) & (lum < 150) & strap_zone
for c, k in enumerate((0.78, 0.8, 0.9)):
    rgb[..., c] = np.where(brown, lum * k, rgb[..., c])
# 2. Pull the cape lining from saturated royal blue toward the benchmark's deeper blue.
blue_px = (b - r > 40) & (b > 60)
gray = lum[..., None]
deep = rgb * 0.8 + gray * 0.2
deep[..., 2] *= 0.92
rgb = np.where(blue_px[..., None], deep, rgb)
r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
lum = 0.3 * r + 0.59 * g + 0.11 * b
blue_px = (b - r > 30) & (b > 50)
print('strap px recoloured:', int(brown.sum()))
Image.fromarray(np.dstack([rgb, A * 255]).clip(0, 255).astype(np.uint8), 'RGBA').save(os.path.join(SRC, 'rig-master.png'))

# ---------------------------------------------------------------- regions (master pixels)
P = {
    'head': [(320, 0), (650, 0), (650, 140), (578, 150), (560, 160), (547, 186), (522, 206), (512, 240), (440, 242), (424, 214), (404, 199), (384, 190), (320, 186)],
    'arm_r': [(316, 250), (360, 258), (368, 330), (370, 463), (364, 555), (338, 585), (306, 620), (297, 700), (297, 780), (292, 822), (216, 822), (212, 760), (219, 700), (226, 640), (235, 580), (255, 530), (268, 490), (284, 445), (294, 380), (300, 310)],
    'arm_l': [(626, 350), (706, 350), (715, 450), (719, 570), (723, 640), (718, 712), (703, 730), (701, 790), (692, 834), (638, 836), (624, 800), (626, 740), (639, 705), (649, 640), (651, 575), (641, 470), (631, 410)],
    'pauldron': [(586, 214), (640, 210), (676, 226), (697, 262), (702, 320), (700, 386), (672, 390), (640, 372), (610, 352), (590, 322), (582, 290)],
}
ELBOW_CUT = {'r': ((258, 486), (372, 506)), 'l': ((634, 548), (724, 556))}
BELT_Y = 566
LEGS_OVERLAP = 30  # the legs layer continues this far up behind the torso, so a lifted torso never opens a gap
WRIST_R = 698
M = {k: poly_mask(v) > 0.5 for k, v in P.items()}

for side in ('r', 'l'):
    reg = M[f'arm_{side}'] & ~M['pauldron']
    if side == 'l':
        reg &= ~blue_px
    (ax, ay), (bx, by) = ELBOW_CUT[side]
    line = ay + (xx - ax) * (by - ay) / (bx - ax)
    M[f'arm_{side}_lower'] = reg & (yy > line)
    M[f'arm_{side}_upper'] = reg & ~(yy > line)

# Cape: its lining is the only blue on his right half, and everything beyond the lining (outward)
# is the outer cape. The black coat tail between lining strips stays on the body, in front.
cape = np.zeros((H, W), bool)
first_blue = np.full(H, -1)
for y in range(230, 1200):
    row = blue_px[y, 650:960] & (A[y, 650:960] > 0.5)
    nz = np.nonzero(row)[0]
    if len(nz) > 3:
        first_blue[y] = 650 + nz[0]
ys = np.nonzero(first_blue >= 0)[0]
bound = np.interp(np.arange(H), ys, first_blue[ys]) if len(ys) else np.full(H, 9999)
bound = ndimage.median_filter(bound, size=31)
bound[:300] = np.minimum(bound[:300], 705)  # upper cape beside the sleeve, above the lining
cape = (xx >= bound[:, None] - 1) & (yy > 220)
cape |= blue_px & (xx > 560) & (yy > 220)  # the lining strip between coat front and arm
cape &= (A > 0.02) & ~M['arm_l_upper'] & ~M['arm_l_lower'] & ~M['pauldron'] & ~M['head']
M['cape'] = cape

arms = M['arm_r_upper'] | M['arm_r_lower'] | M['arm_l_upper'] | M['arm_l_lower']
taken = M['head'] | arms | M['cape'] | M['pauldron']
M['torso'] = ~taken & (yy < BELT_Y)
M['legs'] = ~taken & (yy >= BELT_Y)

# Islands (bits of one part stranded inside another) go to the part they touch most.
NAMES = ['head', 'torso', 'legs', 'cape', 'pauldron', 'arm_r_upper', 'arm_r_lower', 'arm_l_upper', 'arm_l_lower']
solid = A > 0.1
for _ in range(2):
    for k in NAMES:
        lab, n = ndimage.label(M[k] & solid)
        if n <= 1:
            continue
        sizes = ndimage.sum(np.ones_like(lab), lab, range(1, n + 1))
        main = int(np.argmax(sizes)) + 1
        for i in range(1, n + 1):
            if i == main:
                continue
            isl = lab == i
            ring = ndimage.binary_dilation(isl, iterations=2) & ~isl
            best = max((o for o in NAMES if o != k), key=lambda o: int((M[o] & ring).sum()))
            if (M[best] & ring).sum() == 0:
                continue
            M[k] &= ~isl
            M[best] |= isl

rects = {}


def save_part(name, img, alpha, pad=2):
    alpha = np.clip(alpha, 0, 1)
    ys_, xs_ = np.nonzero(alpha > 0.003)
    x0, y0 = max(0, xs_.min() - pad), max(0, ys_.min() - pad)
    x1, y1 = min(W, xs_.max() + 1 + pad), min(H, ys_.max() + 1 + pad)
    out = np.dstack([img, alpha * 255]).clip(0, 255).astype(np.uint8)[y0:y1, x0:x1]
    out[out[..., 3] == 0, :3] = 0
    Image.fromarray(out, 'RGBA').save(os.path.join(PARTS, name + '.png'))
    rects[name] = {'x': int(x0), 'y': int(y0), 'w': int(x1 - x0), 'h': int(y1 - y0)}


def neutral(img):
    l_ = img[..., 0] * 0.3 + img[..., 1] * 0.59 + img[..., 2] * 0.11
    return np.stack([l_ * 0.96, l_ * 0.98, l_ * 1.08], -1)


# Torso: the body's sides behind each upper arm, drawn as a smooth coat fill with a dark contour.
torso_a = A * M['torso']
TORSO_SIDE = [
    [(345, 258), (322, 280), (318, 340), (322, 430), (334, 566), (390, 566), (390, 258)],
    [(600, 300), (640, 350), (650, 440), (648, 566), (600, 566), (590, 300)],
]
side = np.zeros((H, W), bool)
for poly in TORSO_SIDE:
    side |= poly_mask(poly) > 0.5
zone = (arms | M['pauldron'] | M['cape']) & side & (yy < BELT_Y) & ~(torso_a > 0.5)
t_rgb = rgb.copy()
fill = nearest_fill(rgb, torso_a > 0.9, zone, blur=8)
t_rgb[zone] = neutral(fill)[zone]
sil = (torso_a > 0.5) | zone
contour = zone & ~ndimage.binary_erosion(sil, iterations=2)
t_rgb[contour] = [14, 14, 18]
save_part('torso', t_rgb, np.maximum(torso_a, zone.astype(np.float32)))

# Head: neck extended down behind the collar (the head is drawn behind the torso).
neck = (poly_mask([(440, 222), (514, 222), (518, 280), (436, 280)]) > 0.5) & (A > 0.5)
save_part('head', rgb, np.maximum(A * M['head'], neck.astype(np.float32)))

# Legs (coat skirt, trousers, boots): static, as cut. Fill behind the cape edge is not needed.
legs_a = A * M['legs']
legs_a = np.maximum(legs_a, A * (~(M['head'] | arms | M['cape'] | M['pauldron'])) * ((yy >= BELT_Y - LEGS_OVERLAP) & (yy < BELT_Y)))
save_part('legs', rgb, legs_a)

# Cape: fill behind the left arm and the coat tail so it can sway.
cape_a = A * M['cape']
behind = ((M['arm_l_upper'] | M['arm_l_lower'] | M['pauldron']) | ((A > 0.5) & ~M['cape'] & (xx > 600) & (yy > 300))) & (A > 0.5)
behind &= ndimage.binary_dilation(cape_a > 0.5, iterations=30) & (xx > 590) & (yy > 240) & (yy < 1180)
c_rgb = nearest_fill(rgb, cape_a > 0.9, behind, blur=5)
# what was hidden behind the arm and coat sits in their shadow: darker, so it reads as depth
dist = ndimage.distance_transform_edt(behind)
shade = 0.72 - 0.22 * np.clip(dist / 14, 0, 1)
c_rgb[behind] = c_rgb[behind] * shade[behind][:, None]
save_part('cape', c_rgb, np.maximum(cape_a, behind.astype(np.float32)))

# Arms. The lower arm gets its sleeve extended up into the upper sleeve (rounded) for the elbow.
for side_, elbow in (('r', (310, 495)), ('l', (678, 548))):
    save_part(f'arm_{side_}_upper', rgb, A * M[f'arm_{side_}_upper'])
    lo_a = A * M[f'arm_{side_}_lower']
    rows = np.nonzero((lo_a > 0.9).sum(axis=1) > 25)[0]
    top = rows.min() + 4
    span = np.nonzero(lo_a[top] > 0.9)[0]
    xl, xr = span.min() + 2, span.max() - 2
    lo_rgb = rgb.copy()
    ext = np.zeros((H, W), bool)
    ey = elbow[1]
    for y in range(ey - 40, top):
        keep = lo_a[y, xl:xr + 1] > 0.5
        lo_rgb[y, xl:xr + 1] = np.where(keep[:, None], rgb[y, xl:xr + 1], rgb[top, xl:xr + 1])
        ext[y, xl:xr + 1] = True
    cap = poly_mask([(xl, top), (xr, top), (xr, ey - 10), ((xl + xr) / 2, ey - 44), (xl, ey - 10)]) > 0.5
    ext &= cap
    lo_alpha = np.maximum(lo_a, ext.astype(np.float32))
    if side_ == 'r':
        hand = lo_alpha * (yy >= WRIST_R)
        fore = lo_alpha * (yy < WRIST_R)
        save_part('arm_r_lower', lo_rgb, fore)
        save_part('hand_r', lo_rgb, hand)
    else:
        save_part('arm_l_lower', lo_rgb, lo_alpha)

save_part('pauldron', rgb, A * M['pauldron'])

# ---------------------------------------------------------------- fist (swap for the right hand)
fist_np = np.asarray(Image.open(os.path.join(SRC, 'fist-keyed.png')).convert('RGBA')).astype(np.float32)
fa = fist_np[..., 3] > 128
rows_f = np.nonzero(fa.any(axis=1))[0]
# the wrist band: the row band where the bright steel edge crosses the forearm
FIST_CROP = 650  # keep glove + wrist band; drop bracer/sleeve below (the rig's own forearm continues)
fist_np[FIST_CROP:, :, 3] = 0
band = fa[600]
bx = np.nonzero(band)[0]
FIST_ANCHOR = ((bx.min() + bx.max()) / 2, 615)
wrist_w_src = bx.max() - bx.min()
gl = np.nonzero((A[WRIST_R - 4] > 0.5) & M['arm_r_lower'][WRIST_R - 4])[0]
wrist_w_dst = gl.max() - gl.min()
FIST_SCALE = wrist_w_dst / wrist_w_src * 1.06
ELBOW_R, STRAP_R = (310, 495), ((gl.min() + gl.max()) / 2, WRIST_R - 4)
ax_, ay_ = STRAP_R[0] - ELBOW_R[0], STRAP_R[1] - ELBOW_R[1]
phi = math.atan2(-ax_, ay_) + math.pi
c_, s_ = math.cos(phi), math.sin(phi)
R2 = np.array([[c_, -s_], [s_, c_]]) * FIST_SCALE
off = np.array(STRAP_R) - R2 @ np.array(FIST_ANCHOR)
M3 = np.array([[R2[0, 0], R2[0, 1], off[0]], [R2[1, 0], R2[1, 1], off[1]], [0, 0, 1]])
pre_s = FIST_SCALE * 2
small = Image.fromarray(fist_np.clip(0, 255).astype(np.uint8), 'RGBA').resize((int(1024 * pre_s), int(1024 * pre_s)), Image.LANCZOS)
pre = np.array([[1 / pre_s, 0, 0], [0, 1 / pre_s, 0], [0, 0, 1]])
inv = np.linalg.inv(M3 @ pre)
placed = np.asarray(small.transform((W, H), Image.AFFINE, tuple(inv[:2].reshape(-1)), Image.BICUBIC)).astype(np.float32)
save_part('fist_r', placed[..., :3], placed[..., 3] / 255)
print('fist scale', round(FIST_SCALE, 3), 'wrist', wrist_w_src, '->', wrist_w_dst)

# ---------------------------------------------------------------- face overlays
FACE = (415, 95, 540, 225)
fx0, fy0, fx1, fy1 = FACE
sub = rgb[fy0:fy1, fx0:fx1]
true_skin = (sub[..., 0] > 110) & (sub[..., 0] - sub[..., 2] > 40) & (sub[..., 0] - sub[..., 1] > 25)
true_skin = ndimage.binary_erosion(true_skin, iterations=1)
_, (iy, ix) = ndimage.distance_transform_edt(~true_skin, return_indices=True)
plate = sub[iy, ix]
plate = np.stack([ndimage.gaussian_filter(plate[..., c], 1.4) for c in range(3)], -1)
CLEAN = rgb.copy()
CLEAN[fy0:fy1, fx0:fx1] = plate
S8 = 8
LINE = (26, 18, 22)


def face_patch(name, box, painter):
    x0, y0, x1, y1 = box
    base = Image.fromarray(np.dstack([rgb, A * 255]).clip(0, 255).astype(np.uint8)[y0:y1, x0:x1], 'RGBA')
    big = base.resize(((x1 - x0) * S8, (y1 - y0) * S8), Image.LANCZOS)
    painter(ImageDraw.Draw(big), big, x0, y0)
    big.resize((x1 - x0, y1 - y0), Image.LANCZOS).save(os.path.join(PARTS, name + '.png'))
    rects[name] = {'x': x0, 'y': y0, 'w': x1 - x0, 'h': y1 - y0}


def paste_clean(big, x0, y0, mask_small, core=None):
    """Paste the clean-skin plate through a mask given in master pixels (0..1), never over hair
    (dark strands), except inside `core`, where dark pixels are the feature being removed."""
    h_, w_ = mask_small.shape
    sub_ = rgb[y0:y0 + h_, x0:x0 + w_]
    hair = (0.3 * sub_[..., 0] + 0.59 * sub_[..., 1] + 0.11 * sub_[..., 2] < 55) & ~(sub_[..., 2] - sub_[..., 0] > 25)
    hair = ndimage.binary_opening(hair, iterations=1)
    if core is not None:
        # a strand is hair if it reaches outside the core; lashes stay inside it
        lab, n = ndimage.label(hair)
        outside = set(np.unique(lab[(core < 0.5) & hair]).tolist())
        hair = np.isin(lab, list(outside - {0}))
    msk = np.clip(mask_small, 0, 1) * (1 - hair)
    tile = Image.fromarray(np.dstack([CLEAN[y0:y0 + h_, x0:x0 + w_], np.full((h_, w_), 255)]).clip(0, 255).astype(np.uint8), 'RGBA')
    mk = Image.fromarray((msk * 255).astype(np.uint8)).resize(big.size, Image.LANCZOS).filter(ImageFilter.GaussianBlur(S8 * 0.6))
    big.paste(tile.resize(big.size, Image.LANCZOS), (0, 0), mk)


def ellipse_small(box, cx, cy, rx, ry):
    x0, y0, x1, y1 = box
    yy_, xx_ = np.mgrid[y0:y1, x0:x1]
    return ((((xx_ - cx) / rx) ** 2 + ((yy_ - cy) / ry) ** 2) < 1).astype(np.float32)


def closed_eye(cx, cy, rx, ry, lid_y, tilt=0.0):
    def paint(d, big, x0, y0):
        X = lambda v: (v - x0) * S8
        Y = lambda v: (v - y0) * S8
        box = (x0, y0, x0 + big.size[0] // S8, y0 + big.size[1] // S8)
        # the eye's own lashes are dark like hair: inside the eye core they must be painted over
        paste_clean(big, x0, y0, ellipse_small(box, cx, cy, rx, ry), core=ellipse_small(box, cx, cy - 1, rx * 0.98, ry * 0.95))
        # lash line: a gentle downward arc, thicker toward the outer corner
        pts = []
        for i in range(21):
            u = i / 20
            x = cx - rx * 0.92 + 2 * rx * 0.92 * u
            y = lid_y + 2.0 * math.sin(math.pi * u) + tilt * (u - 0.5)
            pts.append((X(x), Y(y)))
        d2 = ImageDraw.Draw(big)
        d2.line(pts, fill=LINE + (255,), width=int(1.7 * S8), joint='curve')
        d2.line(pts[12:] if cx > 465 else pts[:9], fill=LINE + (255,), width=int(2.3 * S8), joint='curve')
        # soft lid shadow just above the line
        d2.line([(px, py - 2.2 * S8) for px, py in pts[3:-3]], fill=(150, 108, 96, 120), width=int(1.4 * S8), joint='curve')
    return paint


EYE_R_BOX = (424, 120, 458, 148)   # his right eye (screen left), under the fringe
EYE_L_BOX = (468, 108, 506, 138)   # his left eye
face_patch('eye_r_closed', EYE_R_BOX, closed_eye(441, 133, 11, 6.5, 134, tilt=1.0))
face_patch('eye_l_closed', EYE_L_BOX, closed_eye(487, 123, 13, 6.5, 124, tilt=-1.0))

MOUTH_BOX = (446, 166, 496, 192)


def mouth(kind):
    def paint(d, big, x0, y0):
        X = lambda v: (v - x0) * S8
        Y = lambda v: (v - y0) * S8
        box = (x0, y0, x0 + big.size[0] // S8, y0 + big.size[1] // S8)
        paste_clean(big, x0, y0, ellipse_small(box, 470, 177.5, 20, 7.5))
        d2 = ImageDraw.Draw(big)
        if kind == 'smile':
            # the resting line, corners lifted: quiet satisfaction
            top = [(X(456), Y(174.2)), (X(462), Y(176.0)), (X(470), Y(176.6)), (X(478), Y(176.0)), (X(485), Y(173.6))]
            d2.line(top, fill=(70, 34, 34, 255), width=int(1.5 * S8), joint='curve')
            d2.line([(X(462), Y(181.5)), (X(476), Y(181.5))], fill=(178, 128, 114, 170), width=int(1.6 * S8))
        else:
            # confident parted smile: upper line, a thin row of teeth, dark mouth, lower lip
            top = [(X(455), Y(174.0)), (X(462), Y(175.6)), (X(470), Y(176.0)), (X(478), Y(175.6)), (X(486), Y(173.4))]
            low = [(X(484), Y(176.2)), (X(477), Y(179.4)), (X(470), Y(180.2)), (X(463), Y(179.4)), (X(457), Y(176.4))]
            d2.polygon(top + low, fill=(58, 22, 26, 255))
            d2.polygon(top + [(X(484), Y(175.2)), (X(470), Y(177.4)), (X(457), Y(175.4))], fill=(226, 214, 208, 255))
            d2.line(top, fill=(48, 22, 24, 255), width=int(1.4 * S8), joint='curve')
            d2.line(low, fill=(110, 58, 56, 200), width=int(0.9 * S8), joint='curve')
            d2.line([(X(462), Y(183.0)), (X(477), Y(183.0))], fill=(176, 126, 112, 170), width=int(1.6 * S8))
    return paint


face_patch('mouth_open', MOUTH_BOX, mouth('open'))
face_patch('mouth_smile', MOUTH_BOX, mouth('smile'))

with open(os.path.join(CH, 'rig.parts.json'), 'w') as f:
    json.dump({'size': [W, H], 'parts': rects}, f, indent=1)
print(json.dumps({k: (v['x'], v['y'], v['w'], v['h']) for k, v in rects.items()}))
