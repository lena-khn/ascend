import sys
from PIL import Image, ImageFilter
import numpy as np
base = sys.argv[1]
src = Image.open(base + '/source/kael-master-refined.png').convert('RGB')
a = np.asarray(src).astype(float)
h = a.shape[0]; y = np.arange(h)[:, None, None] / h
fade = np.clip((0.97 - y) / (0.97 - 0.82), 0, 1); fade = fade * fade * (3 - 2 * fade)
out = (a * fade).clip(0, 255).astype('uint8')
Image.fromarray(out).save(base + '/kael-hero.webp', 'WEBP', quality=92, method=6)
r, g, b = a[..., 0], a[..., 1], a[..., 2]
blue = np.clip((b - r) - 8, 0, None) / 60.0
lum = (0.3 * r + 0.59 * g + 0.11 * b) / 255
m = np.clip(blue * (0.35 + lum * 2), 0, 1) * fade[..., 0]
yy, xx = np.mgrid[0:a.shape[0], 0:a.shape[1]]
face = ((xx - 425) / 150.0) ** 2 + ((yy - 420) / 115.0) ** 2 < 1
m[face] = 0
mask = Image.fromarray((m * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(10))
glow = Image.new('RGBA', src.size, (150, 190, 255, 0)); glow.putalpha(mask)
glow.resize((512, 768), Image.LANCZOS).save(base + '/kael-rim-glow.webp', 'WEBP', quality=88, method=6)
# preview of the glow layer on black for inspection
prev = Image.new('RGB', (512, 768)); prev.paste(glow.resize((512, 768)), (0, 0), glow.resize((512, 768)))
prev.save(sys.argv[2])
print('glow max', np.asarray(mask).max())
