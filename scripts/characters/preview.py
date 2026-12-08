"""Compose Kael's parts with bone transforms for QA (seams, holes, pose checks).
usage: python preview.py out.png [pose-name ...]"""
import json
import math
import os
import sys

import numpy as np
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
CH = os.path.join(ROOT, 'assets', 'characters', 'kael')
rig = json.load(open(os.path.join(CH, 'rig.json')))
parts = json.load(open(os.path.join(CH, 'rig.parts.json')))['parts']
W, H = rig['size']
imgs = {k: Image.open(os.path.join(CH, 'parts', k + '.png')).convert('RGBA') for k in parts}
bones = {b['name']: b for b in rig['bones']}


def mat(rot=0, tx=0, ty=0, sx=1, sy=1, px=0, py=0):
    a = math.radians(rot)
    c, s = math.cos(a), math.sin(a)
    T = lambda x, y: np.array([[1, 0, x], [0, 1, y], [0, 0, 1]], float)
    R = np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]], float)
    S = np.array([[sx, 0, 0], [0, sy, 0], [0, 0, 1]], float)
    return T(tx, ty) @ T(px, py) @ R @ S @ T(-px, -py)


def world(name, pose):
    b = bones[name]
    p = pose.get(name, {})
    m = mat(p.get('rot', 0), p.get('x', 0), p.get('y', 0), 1 + p.get('sx', 0), 1 + p.get('sy', 0), *b['pivot'])  # sx/sy are deltas, as in the app
    return (world(b['parent'], pose) @ m) if b.get('parent') else m


def render(pose, show=None, bg=(14, 14, 16, 255)):
    canvas = Image.new('RGBA', (W, H), bg)
    show = show or {}
    for slot in rig['slots']:
        name = show.get(slot['name'], slot['attachment'])
        if not name:
            continue
        r = parts[name]
        M = world(slot['bone'], pose) @ mat(tx=r['x'], ty=r['y'])
        inv = np.linalg.inv(M)
        layer = imgs[name].transform((W, H), Image.AFFINE, tuple(inv[:2].reshape(-1)), Image.BICUBIC)
        canvas.alpha_composite(layer)
    return canvas


POSES = {
    'rest': ({}, {}),
    'blink': ({}, {'eye_r': 'eye_r_closed', 'eye_l': 'eye_l_closed'}),
    'smile': ({}, {'mouth': 'mouth_smile'}),
    'open': ({}, {'mouth': 'mouth_open'}),
    'sway': ({'root': {'rot': 0.4}, 'head': {'rot': 2.5}, 'cape': {'rot': 3}, 'arm_r_upper': {'rot': 4}, 'arm_r_lower': {'rot': 6}, 'arm_l_upper': {'rot': -4}, 'arm_l_lower': {'rot': -6}}, {}),
    'levelrise': ({'torso': {'y': -9, 'sy': 0.016}, 'cape': {'rot': -2.8}, 'arm_r_upper': {'rot': 7}, 'arm_l_upper': {'rot': -7}, 'arm_r_lower': {'rot': 12}, 'arm_l_lower': {'rot': -12}, 'head': {'y': -3}}, {'mouth': None}),
    'victory': ({'torso': {'y': -7, 'sy': 0.012}, 'arm_r_upper': {'rot': 11}, 'arm_r_lower': {'rot': 160}, 'head': {'rot': -3, 'y': -2}, 'arm_l_upper': {'rot': -3}, 'arm_l_lower': {'rot': -7}, 'cape': {'rot': -1.6}}, {'hand_r': 'fist_r', 'mouth': 'mouth_open'}),
}


if __name__ == '__main__':
    out = sys.argv[1]
    names = sys.argv[2:] or ['rest']
    frames = [render(*POSES[n]) for n in names]
    sheet = Image.new('RGBA', (W * len(frames), H))
    for i, f in enumerate(frames):
        sheet.paste(f, (i * W, 0))
    sheet.save(out)
    print('wrote', out)
