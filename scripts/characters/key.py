"""Chroma-key a generated character on #00FF00 into clean RGBA (despilled, un-premultiplied edges).
usage: python key.py in.png out.png"""
import sys
import numpy as np
from PIL import Image

src, dst = sys.argv[1], sys.argv[2]
a = np.asarray(Image.open(src).convert('RGB')).astype(np.float32)
r, g, b = a[..., 0], a[..., 1], a[..., 2]
diff = g - np.maximum(r, b)              # 255 on pure green, <= 0 on the character
alpha = np.clip(1 - (diff - 40) / (150 - 40), 0, 1)
# Un-premultiply against pure green, then despill: no character colour is greener than max(r, b).
key = np.array([0, 255, 0], np.float32)
safe = np.maximum(alpha, 1e-3)[..., None]
fg = (a - (1 - alpha[..., None]) * key) / safe
fg = np.clip(fg, 0, 255)
# Despill: ASCEND characters have no green in their palette, so green never exceeds the red/blue
# average (+8). This also removes green bounce light the generator painted into hair strands.
fg[..., 1] = np.minimum(fg[..., 1], (fg[..., 0] + fg[..., 2]) / 2 + 8)
alpha[alpha < 0.02] = 0
# Edge decontamination: semi-transparent pixels (hair wisps, outlines) take the colour of the nearest
# solid pixel, so no trace of the green screen survives on dark hair or cloth edges.
from scipy import ndimage
solid = alpha > 0.85
_, (iy, ix) = ndimage.distance_transform_edt(~solid, return_indices=True)
edge = (alpha > 0) & ~solid
fg[edge] = fg[iy, ix][edge]
out = np.dstack([fg, alpha * 255]).astype(np.uint8)
out[alpha == 0, :3] = 0
Image.fromarray(out, 'RGBA').save(dst)
print('keyed', src, '->', dst, 'opaque px', int((alpha > 0.5).sum()))
