"""
Clean-up pass on the approved Kael master (no repainting, the drawing is unchanged):
1. Removes the faint generation grid, only where the image is smooth (background), never on lineart.
2. Crisps lineart slightly (unsharp mask with a threshold, so flat areas and gradients are untouched).
3. Adds a fine dither in the smoothed areas so dark gradients don't band.
4. Grades the deepest shadows a touch cooler, toward ASCEND steel blue, so the art sits in the UI palette.
Usage: python refine_master.py <assets/welcome/source>
"""
import sys
from PIL import Image, ImageFilter
import numpy as np
from scipy.ndimage import uniform_filter, gaussian_filter

d = sys.argv[1]
im = Image.open(d + '/hero-candidate-2-approved.png').convert('RGB')
a = np.asarray(im).astype(float)
lum = a.mean(2)
# local standard deviation: low = smooth background
m1 = uniform_filter(lum, 9); m2 = uniform_filter(lum * lum, 9)
std = np.sqrt(np.clip(m2 - m1 * m1, 0, None))
smooth = np.clip((4.0 - std) / 2.0, 0, 1)            # 1 where std<2, 0 where std>4
smooth = gaussian_filter(smooth, 3)[..., None]
blur = np.dstack([gaussian_filter(a[..., c], 3.0) for c in range(3)])
a = a * (1 - smooth) + blur * smooth
# lineart crispness
sharp = np.asarray(Image.fromarray(a.clip(0, 255).astype('uint8')).filter(ImageFilter.UnsharpMask(radius=1.3, percent=45, threshold=4))).astype(float)
a = sharp * (1 - smooth) + a * smooth
# fine dither where smoothed, so dark gradients don't band on OLED screens (fixed seed: reproducible)
a = a + np.random.default_rng(7).normal(0, 0.7, a.shape) * smooth
# cool the deep shadows slightly (lum < 40), leave skin and highlights alone
lum = a.mean(2, keepdims=True)
w = np.clip((40 - lum) / 40, 0, 1) * 0.35
cool = a * np.array([0.94, 0.97, 1.06])
a = a * (1 - w) + cool * w
Image.fromarray(a.clip(0, 255).astype('uint8')).save(d + '/kael-master-refined.png')
print('smooth area %', round(float(smooth.mean()) * 100, 1))
