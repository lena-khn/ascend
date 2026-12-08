"""Cut Kael's rig master into animation parts.

Input : assets/characters/kael/src/rig-master-keyed.png   (from key.py)
Output: assets/characters/kael/parts/*.png                (source parts, full resolution)
        assets/characters/kael/rig.json                   (part rects, draw order, bone pivots)
        assets/characters/kael/src/rig-master.png         (keyed + colour-corrected master)

Coordinates are pixels in the 1024x1536 master. Every part keeps its position in that space, so
the runtime can place parts with one scale factor. Hidden areas (under the arms, under the cape)
are filled by diffusion from neighbouring pixels so small rotations never expose holes.
This is a programmatic cut, not a hand-painted PSD: see docs/characters/PIPELINE.md.
"""
import json
import math
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
CH = os.path.join(ROOT, 'assets', 'characters', 'kael')
SRC = os.path.join(CH, 'src')
PARTS = os.path.join(CH, 'parts')
os.makedirs(PARTS, exist_ok=True)

W, H = 1024, 1536
SS = 4  # supersampling for anti-aliased polygon masks


def poly_mask(points, feather=0.0):
    im = Image.new('L', (W * SS, H * SS), 0)
    ImageDraw.Draw(im).polygon([(x * SS, y * SS) for x, y in points], fill=255)
    im = im.resize((W, H), Image.LANCZOS)
    if feather:
        im = im.filter(ImageFilter.GaussianBlur(feather))
    return np.asarray(im).astype(np.float32) / 255


def diffuse_fill(rgb, known, region, iters=0):
    """Fill `region` from the nearest `known` pixel, then soften so the fill reads as cloth, not streaks."""
    out = rgb.copy()
    _, (iy, ix) = ndimage.distance_transform_edt(~known, return_indices=True)
    near = rgb[iy, ix]
    soft = np.stack([ndimage.gaussian_filter(near[..., c], 3) for c in range(3)], -1)
    out[region] = soft[region]
    return out


# ---------------------------------------------------------------- load + colour correction
m = np.asarray(Image.open(os.path.join(SRC, 'rig-master-keyed.png')).convert('RGBA')).astype(np.float32)
rgb, A = m[..., :3].copy(), m[..., 3] / 255

# The generator drew the belt and thigh strap brown; the design calls for graphite leather.
yy, xx = np.mgrid[0:H, 0:W]
r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
brown = (r - b > 3) & (r >= g - 2) & (r < 150)
strap_zone = ((yy > 566) & (yy < 612) & (xx > 360) & (xx < 600)) | ((yy > 750) & (yy < 815) & (xx > 325) & (xx < 470))
fix = brown & strap_zone
lum = (0.3 * r + 0.59 * g + 0.11 * b)
for c, k in enumerate((0.92, 0.95, 1.02)):  # neutral graphite with the faintest cool cast
    rgb[..., c] = np.where(fix, lum * k, rgb[..., c])
print('recoloured strap px:', int(fix.sum()))

Image.fromarray(np.dstack([rgb, A * 255]).clip(0, 255).astype(np.uint8), 'RGBA').save(os.path.join(SRC, 'rig-master.png'))

# ---------------------------------------------------------------- part regions
# Internal cuts are hard-edged and mutually exclusive: every pixel belongs to exactly one part,
# so the rest pose recomposes the master exactly (anti-aliased cuts leave see-through seams).
P = {
    'head': [(300, 0), (680, 0), (680, 182), (588, 186), (551, 197), (530, 226), (519, 252), (462, 257), (446, 239), (421, 223), (398, 213), (360, 200), (300, 192)],
    'arm_r': [(345, 270), (352, 300), (356, 470), (368, 478), (368, 548), (346, 600), (322, 650), (296, 664), (300, 760), (318, 792), (310, 846), (232, 846), (196, 790), (200, 700), (226, 660), (236, 600), (238, 520), (244, 470), (278, 410), (298, 320), (318, 280)],
    'arm_l': [(612, 326), (704, 322), (715, 400), (722, 480), (722, 540), (704, 600), (702, 668), (712, 690), (713, 760), (706, 800), (692, 846), (640, 852), (616, 800), (613, 760), (613, 700), (621, 672), (637, 640), (640, 600), (616, 540), (612, 480), (614, 400)],
    'pauldron': [(574, 236), (612, 226), (652, 232), (690, 252), (704, 296), (706, 372), (684, 388), (648, 378), (606, 352), (582, 312)],
    'cape': [(560, 236), (722, 240), (784, 400), (832, 650), (796, 740), (690, 740), (598, 668), (566, 632), (572, 380)],
}
CUFF = {'r': ((258, 520), (362, 548)), 'l': ((612, 532), (722, 538))}  # cuff lower edge, end points
M = {k: poly_mask(v) > 0.5 for k, v in P.items()}

blue = (b - r > 25) & (b > 60)
skin_px = (r - b > 35) & (r > 120)
silver = (np.abs(r - b) < 26) & (lum > 70)

# Pauldron: the steel plate and its outline, holes filled (dark reflections stay on the plate).
pl = ndimage.binary_fill_holes(ndimage.binary_dilation(silver & M['pauldron'], iterations=3)) & M['pauldron']
M['pauldron'] = pl

for side in ('r', 'l'):
    reg = M[f'arm_{side}'] & ~pl
    if side == 'l':
        reg &= ~blue  # the cape lining touching the forearm stays on the cape
    (ax, ay), (bx, by) = CUFF[side]
    cuff_y = ay + (xx - ax) * (by - ay) / (bx - ax)
    below = yy > cuff_y - 14
    lower = reg & (yy > cuff_y + 3)
    lower |= reg & below & skin_px  # forearm skin that reaches up into the cuff opening
    M[f'arm_{side}_lower'] = lower
    M[f'arm_{side}_upper'] = reg & ~lower

arm_l = M['arm_l_upper'] | M['arm_l_lower']
arms = arm_l | M['arm_r_upper'] | M['arm_r_lower']
M['cape'] = M['cape'] & ~arm_l & ~pl & ~M['head']
taken = M['head'] | arms | M['cape'] | pl
M['torso'] = ~taken & (yy < 604)
M['legs'] = ~taken & (yy >= 604)

# Islands: any piece of a part that is not connected to its main body is a mis-cut (a bit of jacket
# caught in an arm polygon, a stray outline pixel). Give each to the part it touches most.
NAMES = ['head', 'torso', 'legs', 'cape', 'pauldron', 'arm_r_upper', 'arm_r_lower', 'arm_l_upper', 'arm_l_lower']
solid_px = A > 0.1
for _ in range(2):
    for k in NAMES:
        lab, n = ndimage.label(M[k] & solid_px)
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
            M[k] = M[k] & ~isl
            M[best] = M[best] | isl
M = {k: v.astype(np.float32) for k, v in M.items()}
P['arm_r_upper'] = P['arm_r_lower'] = P['arm_r']
P['arm_l_upper'] = P['arm_l_lower'] = P['arm_l']


def save_part(name, rgb_img, alpha, pad=2):
    alpha = np.clip(alpha, 0, 1)
    ys, xs = np.nonzero(alpha > 0.003)
    x0, y0 = max(0, xs.min() - pad), max(0, ys.min() - pad)
    x1, y1 = min(W, xs.max() + 1 + pad), min(H, ys.max() + 1 + pad)
    out = np.dstack([rgb_img, alpha * 255]).clip(0, 255).astype(np.uint8)[y0:y1, x0:x1]
    out[out[..., 3] == 0, :3] = 0
    Image.fromarray(out, 'RGBA').save(os.path.join(PARTS, name + '.png'))
    return {'x': int(x0), 'y': int(y0), 'w': int(x1 - x0), 'h': int(y1 - y0)}


rects = {}
solid = A > 0.5

# Torso: fill what the arms, cape and pauldron covered so they can move without holes.
torso_a = A * M['torso']
hole = (arms > 0.5) | (M['pauldron'] > 0.5)
# The body's sides behind each upper arm, as they would be drawn: a smooth jacket fill bounded by
# a drawn contour, so lifting an arm reveals a finished torso edge instead of a smear.
TORSO_SIDE = [
    [(352, 270), (334, 284), (326, 330), (329, 420), (337, 520), (349, 604), (380, 604), (380, 270)],  # his right
    [(598, 296), (628, 318), (634, 420), (628, 520), (612, 604), (585, 604), (585, 296)],              # his left
]
side = np.zeros((H, W), bool)
for poly in TORSO_SIDE:
    side |= poly_mask(poly) > 0.5
torso_fill_zone = hole & side & (yy < 604)
torso_known = (torso_a > 0.9)
near = diffuse_fill(rgb, torso_known, torso_fill_zone)
soft = np.stack([ndimage.gaussian_filter(near[..., c], 9) for c in range(3)], -1)
torso_rgb = rgb.copy()
fl = soft[..., 0] * 0.3 + soft[..., 1] * 0.59 + soft[..., 2] * 0.11
neutral = np.stack([fl * 0.97, fl * 0.97, fl * 1.06], -1)  # jacket black, never green-tinted
torso_rgb[torso_fill_zone] = neutral[torso_fill_zone]
new_sil = (torso_a > 0.5) | torso_fill_zone
contour = torso_fill_zone & ~ndimage.binary_erosion(new_sil, iterations=2)
torso_rgb[contour] = [24, 22, 27]
torso_alpha = np.maximum(torso_a, ndimage.gaussian_filter(torso_fill_zone.astype(np.float32), 0.6) * torso_fill_zone + torso_fill_zone * 0.0)
torso_alpha = np.maximum(torso_alpha, torso_fill_zone.astype(np.float32))
rects['torso'] = save_part('torso', torso_rgb, torso_alpha)

# Head: extend the neck down under the collar (drawn behind the torso) for overlap.
head_a = A * M['head']
neck_ext = poly_mask([(458, 240), (524, 240), (528, 290), (454, 290)]) * A
rects['head'] = save_part('head', rgb, np.maximum(head_a, neck_ext))

# Legs: as cut.
rects['legs'] = save_part('legs', rgb, A * M['legs'])

# Cape: fill under the left arm and the pauldron rim so it can sway.
cape_a = A * M['cape']
cape_hole = ((M['arm_l_upper'] + M['arm_l_lower'] + M['pauldron']) > 0.5) & ndimage.binary_dilation(cape_a > 0.5, iterations=40)
# only where the cape really continues behind the arm: above its hem line, inside the silhouette
CAPE_BEHIND_ARM = [(600, 300), (724, 300), (724, 540), (706, 600), (703, 668), (640, 646), (612, 560)]
cape_hole &= (poly_mask(CAPE_BEHIND_ARM) > 0.5) & (A > 0.5)
cape_rgb = diffuse_fill(rgb, cape_a > 0.9, cape_hole, iters=320)
rects['cape'] = save_part('cape', cape_rgb, np.maximum(cape_a, cape_hole.astype(np.float32)))

# Arms. Lower arms get skin extended up under the cuff (rounded) so the elbow can bend.
for side, elbow in (("r", (312, 512)), ("l", (668, 508))):
    up_a = A * M[f'arm_{side}_upper']
    rects[f'arm_{side}_upper'] = save_part(f'arm_{side}_upper', rgb, up_a)
    lo_a = A * M[f'arm_{side}_lower']
    ex, ey = elbow
    # take the first clean skin rows below the cuff and repeat them upward
    rows = np.nonzero((lo_a > 0.9).sum(axis=1) > 30)[0]
    top = rows.min() + 6
    lo_rgb = rgb.copy()
    ext = np.zeros((H, W), np.float32)
    span = np.nonzero(lo_a[top] > 0.9)[0]
    xl, xr = span.min() + 1, span.max() - 1
    for y in range(ey - 30, top):
        keep = lo_a[y, xl:xr + 1] > 0.5  # never repaint real forearm pixels
        lo_rgb[y, xl:xr + 1] = np.where(keep[:, None], rgb[y, xl:xr + 1], rgb[top, xl:xr + 1])
        ext[y, xl:xr + 1] = 1
    cap = poly_mask([(xl, top), (xr, top), (xr, ey - 6), ((xl + xr) / 2, ey - 34), (xl, ey - 6)])
    ext = np.minimum(ext, cap)
    lo_alpha = np.maximum(lo_a, ext)
    rects[f'arm_{side}_lower'] = save_part(f'arm_{side}_lower', lo_rgb, lo_alpha)

rects['pauldron'] = save_part('pauldron', rgb, A * M['pauldron'])

# ---------------------------------------------------------------- right hand: split + fist swap
# The open right hand becomes its own slot so the victory clip can swap in a clenched fist.
lo = np.asarray(Image.open(os.path.join(PARTS, 'arm_r_lower.png'))).astype(np.float32)
r0 = rects['arm_r_lower']
full = np.zeros((H, W, 4), np.float32)
full[r0['y']:r0['y'] + r0['h'], r0['x']:r0['x'] + r0['w']] = lo
WRIST_CUT = 652
hand = full.copy(); hand[:WRIST_CUT, :, 3] = 0
fore = full.copy(); fore[WRIST_CUT:, :, 3] = 0
rects['arm_r_lower'] = save_part('arm_r_lower', fore[..., :3], fore[..., 3] / 255)
rects['hand_r'] = save_part('hand_r', hand[..., :3], hand[..., 3] / 255)

# Fist (separately generated, see src/fist-raw.png). Placed in rest space along the forearm axis so
# it lands upright when the forearm is raised. Anchor = centre of the wrist strap.
fist_np = np.asarray(Image.open(os.path.join(SRC, 'fist-keyed.png')).convert('RGBA')).astype(np.float32)
# Remove the generator's cool rim light along the glove edge: it sits on the wrong side for the
# scene's key light once the fist is placed, and reads as a stray strand over the dark jacket.
fa = fist_np[..., 3] > 128
edge = fa & ~ndimage.binary_erosion(fa, iterations=7)
fr_, fg_, fb_ = fist_np[..., 0], fist_np[..., 1], fist_np[..., 2]
rim = edge & (fb_ > fr_ + 8) & ((fr_ + fg_ + fb_) / 3 > 70)
rim = ndimage.binary_dilation(rim, iterations=1) & fa
fist_np[rim, :3] = [28, 26, 30]
fist_np[790:, :, 3] = 0  # keep the wrist strap, drop the forearm stub (the rig's forearm meets the strap)
fist = Image.fromarray(fist_np.clip(0, 255).astype(np.uint8), 'RGBA').crop((0, 0, 1024, 830))
FIST_ANCHOR, FIST_SCALE = (505, 732), 0.205
ELBOW_R, STRAP_R = (312, 512), (252, 668)
ax, ay = STRAP_R[0] - ELBOW_R[0], STRAP_R[1] - ELBOW_R[1]
phi = math.atan2(-ax, ay) + math.pi  # rotation taking image-up (0,-1) onto the forearm direction
c, s_ = math.cos(phi), math.sin(phi)
# output -> source mapping for PIL (inverse of: scale about anchor, rotate, move anchor to STRAP_R)
inv = np.linalg.inv(np.array([
    [FIST_SCALE * c, -FIST_SCALE * s_, 0],
    [FIST_SCALE * s_, FIST_SCALE * c, 0],
    [0, 0, 1]]))
off = np.array([STRAP_R[0], STRAP_R[1]]) - (np.array([[FIST_SCALE * c, -FIST_SCALE * s_], [FIST_SCALE * s_, FIST_SCALE * c]]) @ np.array(FIST_ANCHOR))
M3 = np.array([[FIST_SCALE * c, -FIST_SCALE * s_, off[0]], [FIST_SCALE * s_, FIST_SCALE * c, off[1]], [0, 0, 1]])
inv = np.linalg.inv(M3)
small = fist.resize((int(1024 * FIST_SCALE * 2), int(830 * FIST_SCALE * 2)), Image.LANCZOS)  # pre-shrink for quality
pre = np.array([[0.5 / FIST_SCALE, 0, 0], [0, 0.5 / FIST_SCALE, 0], [0, 0, 1]])  # small-px -> fist-px
inv_small = np.linalg.inv(pre) @ inv
placed = small.transform((W, H), Image.AFFINE, tuple(inv_small[:2].reshape(-1)), Image.BICUBIC)
pa = np.asarray(placed).astype(np.float32)
rects['fist_r'] = save_part('fist_r', pa[..., :3], pa[..., 3] / 255)

# ---------------------------------------------------------------- face overlays (eyes, mouth)
skin = np.array([248, 205, 172], np.float32)


# Clean skin plate: every face line/eye/mouth pixel replaced by the nearest true-skin pixel, softened.
# Patches paste this (not a flat colour) so cheek and lid shading continue under removed features.
FACE = (425, 115, 560, 215)
fx0, fy0, fx1, fy1 = FACE
sub = rgb[fy0:fy1, fx0:fx1]
true_skin = (sub[..., 0] - sub[..., 2] > 50) & (sub[..., 0] - sub[..., 1] > 32) & (sub[..., 1] > 168) & ((0.3 * sub[..., 0] + 0.59 * sub[..., 1] + 0.11 * sub[..., 2]) > 185)
true_skin = ndimage.binary_erosion(true_skin, iterations=1)
_, (iy, ix) = ndimage.distance_transform_edt(~true_skin, return_indices=True)
plate = sub[iy, ix]
plate = np.stack([ndimage.gaussian_filter(plate[..., c], 1.6) for c in range(3)], -1)
CLEAN = rgb.copy()
CLEAN[fy0:fy1, fx0:fx1] = plate


def clean_skin(big, x0, y0, s, mask_big):
    w, h = big.size[0] // s, big.size[1] // s
    tile = Image.fromarray(np.dstack([CLEAN[y0:y0 + h, x0:x0 + w], np.full((h, w), 255)]).clip(0, 255).astype(np.uint8), 'RGBA')
    big.paste(tile.resize(big.size, Image.LANCZOS), (0, 0), mask_big)


def ellipse_mask(size, box, feather):
    m = Image.new('L', size, 0)
    ImageDraw.Draw(m).ellipse(box, fill=255)
    return m.filter(ImageFilter.GaussianBlur(feather))


def face_patch(name, box, painter):
    """Render a face overlay: a skin-coloured patch with drawn features, at 8x then downsampled."""
    x0, y0, x1, y1 = box
    s = 8
    base = Image.fromarray(np.dstack([rgb, A * 255]).clip(0, 255).astype(np.uint8)[y0:y1, x0:x1], 'RGBA')
    big = base.resize(((x1 - x0) * s, (y1 - y0) * s), Image.LANCZOS)
    d = ImageDraw.Draw(big)
    painter(d, s, x0, y0, big)
    small = big.resize((x1 - x0, y1 - y0), Image.LANCZOS)
    small.save(os.path.join(PARTS, name + '.png'))
    rects[name] = {'x': x0, 'y': y0, 'w': x1 - x0, 'h': y1 - y0}


def sample(x, y):
    return tuple(int(v) for v in rgb[y, x])


SKIN_R = sample(452, 152)   # under his right eye
SKIN_L = sample(515, 151)
LINE = (38, 26, 28)
LID = (226, 170, 140)


def closed_eye(cx0, cx1, cy, skin_c, bbox, forelock_clip=None):
    def paint(d, s, x0, y0, big):
        X = lambda v: (v - x0) * s
        Y = lambda v: (v - y0) * s
        # cover the open eye with skin, soft edges, keep the brow
        em = np.asarray(ellipse_mask(big.size, [X(cx0 - 2), Y(cy - 11), X(cx1 + 3), Y(cy + 8)], s * 0.9)).astype(np.float32)
        # never paint over hair: protect dark pixels outside the eye's own core
        sub_ = rgb[y0:y0 + big.size[1] // s, x0:x0 + big.size[0] // s]
        dark = (0.3 * sub_[..., 0] + 0.59 * sub_[..., 1] + 0.11 * sub_[..., 2]) < 70
        core = np.zeros_like(dark)
        yy_, xx_ = np.mgrid[0:dark.shape[0], 0:dark.shape[1]]
        core = (((xx_ + x0 - (cx0 + cx1) / 2) / ((cx1 - cx0) / 2 + 1)) ** 2 + ((yy_ + y0 - cy + 2) / 8) ** 2) < 1
        hair_guard = Image.fromarray(((dark & ~core) * 255).astype(np.uint8)).resize(big.size, Image.LANCZOS)
        em = em * (1 - np.asarray(hair_guard).astype(np.float32) / 255)
        clean_skin(big, x0, y0, s, Image.fromarray(em.clip(0, 255).astype(np.uint8)))
        d.arc([X(cx0 + 2), Y(cy - 10), X(cx1 - 2), Y(cy + 1)], 200, 330, fill=(214, 160, 132, 255), width=int(0.9 * s))  # lid crease
        # lid crease shadow, then the closed lash line (gentle downward arc), outer lash flick
        d.arc([X(cx0), Y(cy - 7), X(cx1), Y(cy + 3)], 12, 168, fill=LINE + (255,), width=int(2.3 * s))
        # a short lash flick at the outer corner, as in the open eye
        outer = cx0 if cx0 < 470 else cx1
        d.line([(X(outer), Y(cy - 1.5)), (X(outer + (-2.5 if outer == cx0 else 2.5)), Y(cy - 3.0))], fill=LINE + (255,), width=int(1.6 * s))
        if forelock_clip:
            # put the forelock hair back on top
            hair = Image.fromarray(np.dstack([rgb, A * 255]).clip(0, 255).astype(np.uint8)[bbox[1]:bbox[3], bbox[0]:bbox[2]], 'RGBA').resize(big.size, Image.LANCZOS)
            # only true hair pixels: dark and not blue (the iris under the lock must stay covered)
            x0b, y0b, x1b, y1b = bbox
            sub = rgb[y0b:y1b, x0b:x1b]
            hairpx = ((0.3 * sub[..., 0] + 0.59 * sub[..., 1] + 0.11 * sub[..., 2]) < 80) & ~((sub[..., 2] - sub[..., 0]) > 12)
            hm = Image.fromarray((hairpx * 255).astype(np.uint8)).resize(big.size, Image.LANCZOS)
            mk = np.asarray(poly_mask_local(forelock_clip, bbox, s)).astype(np.float32) * np.asarray(hm).astype(np.float32) / 255
            big.paste(hair, (0, 0), Image.fromarray(mk.astype(np.uint8)))
    return paint


def poly_mask_local(points, bbox, s):
    x0, y0, x1, y1 = bbox
    im = Image.new('L', ((x1 - x0) * s, (y1 - y0) * s), 0)
    ImageDraw.Draw(im).polygon([((x - x0) * s, (y - y0) * s) for x, y in points], fill=255)
    return im.filter(ImageFilter.GaussianBlur(s * 0.4))


FORELOCK = [(458, 118), (470, 118), (482, 160), (478, 172), (466, 150), (459, 132)]
EYE_R_BOX = (432, 124, 474, 158)
EYE_L_BOX = (494, 124, 542, 158)
face_patch('eye_r_closed', EYE_R_BOX, closed_eye(440, 466, 143, SKIN_R, EYE_R_BOX, FORELOCK))
face_patch('eye_l_closed', EYE_L_BOX, closed_eye(500, 536, 142, SKIN_L, EYE_L_BOX))


def happy_eye(cx0, cx1, cy, skin_c, bbox, forelock_clip=None):
    """Closed, smiling eye (upward arc): the celebration expression."""
    base = closed_eye(cx0, cx1, cy, skin_c, bbox, None)

    def paint(d, s, x0, y0, big):
        X = lambda v: (v - x0) * s
        Y = lambda v: (v - y0) * s
        em = np.asarray(ellipse_mask(big.size, [X(cx0 - 2), Y(cy - 11), X(cx1 + 3), Y(cy + 8)], s * 0.9)).astype(np.float32)
        # never paint over hair: protect dark pixels outside the eye's own core
        sub_ = rgb[y0:y0 + big.size[1] // s, x0:x0 + big.size[0] // s]
        dark = (0.3 * sub_[..., 0] + 0.59 * sub_[..., 1] + 0.11 * sub_[..., 2]) < 70
        core = np.zeros_like(dark)
        yy_, xx_ = np.mgrid[0:dark.shape[0], 0:dark.shape[1]]
        core = (((xx_ + x0 - (cx0 + cx1) / 2) / ((cx1 - cx0) / 2 + 1)) ** 2 + ((yy_ + y0 - cy + 2) / 8) ** 2) < 1
        hair_guard = Image.fromarray(((dark & ~core) * 255).astype(np.uint8)).resize(big.size, Image.LANCZOS)
        em = em * (1 - np.asarray(hair_guard).astype(np.float32) / 255)
        clean_skin(big, x0, y0, s, Image.fromarray(em.clip(0, 255).astype(np.uint8)))
        d.arc([X(cx0 + 2), Y(cy - 10), X(cx1 - 2), Y(cy + 1)], 200, 330, fill=(214, 160, 132, 255), width=int(0.9 * s))  # lid crease
        d.arc([X(cx0 + 1), Y(cy - 4), X(cx1 - 1), Y(cy + 10)], 200, 340, fill=LINE + (255,), width=int(2.2 * s))
        if forelock_clip:
            closed_eye(cx0, cx1, cy, skin_c, bbox, forelock_clip)  # no-op for drawing; keeps signature parity
            x0b, y0b, x1b, y1b = bbox
            sub = rgb[y0b:y1b, x0b:x1b]
            hairpx = ((0.3 * sub[..., 0] + 0.59 * sub[..., 1] + 0.11 * sub[..., 2]) < 80) & ~((sub[..., 2] - sub[..., 0]) > 12)
            hm = Image.fromarray((hairpx * 255).astype(np.uint8)).resize(big.size, Image.LANCZOS)
            hair = Image.fromarray(np.dstack([rgb, A * 255]).clip(0, 255).astype(np.uint8)[y0b:y1b, x0b:x1b], 'RGBA').resize(big.size, Image.LANCZOS)
            mk = np.asarray(poly_mask_local(forelock_clip, bbox, s)).astype(np.float32) * np.asarray(hm).astype(np.float32) / 255
            big.paste(hair, (0, 0), Image.fromarray(mk.astype(np.uint8)))
    return paint


face_patch('eye_r_happy', EYE_R_BOX, happy_eye(441, 465, 143, SKIN_R, EYE_R_BOX, FORELOCK))
face_patch('eye_l_happy', EYE_L_BOX, happy_eye(501, 535, 142, SKIN_L, EYE_L_BOX))

MOUTH_BOX = (462, 182, 512, 206)
SKIN_M = sample(486, 186)
MOUTH_LINE = (112, 62, 58)


def mouth(kind):
    def paint(d, s, x0, y0, big):
        X = lambda v: (v - x0) * s
        Y = lambda v: (v - y0) * s
        # skin over the original line and lip shadow, feathered so the patch edge never shows
        clean_skin(big, x0, y0, s, ellipse_mask(big.size, [X(464), Y(184.5), X(510), Y(203.5)], s * 1.0))
        if kind == 'open':
            # joyful open mouth: the smile line becomes the top edge, a soft D below it
            top = [(X(469), Y(190.6)), (X(477), Y(192.4)), (X(486), Y(193.0)), (X(495), Y(192.4)), (X(504), Y(190.2))]
            shape = top + [(X(499), Y(196.5)), (X(492), Y(200.2)), (X(486), Y(201.0)), (X(480), Y(200.2)), (X(473), Y(196.5))]
            d.polygon(shape, fill=(122, 48, 54, 255))
            d.ellipse([X(478), Y(196.8), X(494), Y(203.0)], fill=(214, 112, 112, 255))  # tongue
            d.polygon(shape, outline=MOUTH_LINE + (255,))
            d.line(top, fill=(70, 34, 36, 255), width=int(1.4 * s), joint='curve')
            m2 = Image.new('L', big.size, 0)
            ImageDraw.Draw(m2).polygon(shape, fill=255)

            d2 = ImageDraw.Draw(big)
            d2.line(top, fill=(70, 34, 36, 255), width=int(1.4 * s), joint='curve')
            d2.line([(X(481), Y(203.4)), (X(491), Y(203.4))], fill=(226, 170, 145, 255), width=int(1.0 * s))  # lower-lip shade
        elif kind == 'set':
            # determined: shorter, level, slightly firmer line
            d.line([(X(474), Y(192.0)), (X(486), Y(192.6)), (X(498), Y(192.0))], fill=(92, 50, 48, 255), width=int(1.5 * s), joint='curve')
            d.line([(X(482), Y(199.6)), (X(491), Y(199.6))], fill=(226, 172, 146, 255), width=int(1.0 * s))
    return paint


face_patch('mouth_open', MOUTH_BOX, mouth('open'))
face_patch('mouth_set', MOUTH_BOX, mouth('set'))

with open(os.path.join(CH, 'rig.parts.json'), 'w') as f:
    json.dump({'size': [W, H], 'parts': rects}, f, indent=1)
print(json.dumps(rects))
