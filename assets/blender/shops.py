"""
Small businesses of CityMind: three shops, a car wash, a fuel station, a burger restaurant and what stands around them.

  python assets/blender/shops.py [OUTPUT_FOLDER] [lot_wash,shop_flat]      writes public/models/shops.glb, with a folder also pictures

Metres, the front looks along -Y. Signs and shop windows are pieces of public/models/signs.webp, which was drawn in Figma.
A shop shows the sign and the window of the first brand, components/scene/street/Businesses.tsx moves both to the brand of the instance.
Codes in the UV channel:  u 1 colour of the instance   v 1 warm lamp at night, 0.5 neon in its own colour, 0.05 window with light inside
"""
import math
import os
import random
import sys

import bpy  # first: it makes the modules below available
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import BLACK, CHROME, GLASS, TRIM, WHITE, Model, ball, box, hexa, tube  # noqa: E402
from pack import pack  # noqa: E402

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..")
ASPHALT, LINE, KERB, PAVING, SEAM = (0.06, 0.066, 0.074), (0.62, 0.62, 0.58), (0.4, 0.4, 0.38), (0.42, 0.39, 0.34), (0.3, 0.28, 0.24)
PLASTER, BRICK, WOOD, DARK, GREY = (0.72, 0.68, 0.6), (0.34, 0.13, 0.085), (0.3, 0.17, 0.08), (0.05, 0.055, 0.062), (0.3, 0.32, 0.34)
LEAF, LAMP = (0.1, 0.24, 0.06), (1, 0.8, 0.5)
SIGN, WINDOW = (0, 0, 256, 64), (0, 192, 256, 128)
rnd = random.Random(5)


def facing(x, y, z, w, h, turn=0.0):
    """Corners of an upright side: middle of the lower edge, size, turned around the vertical axis. 0 looks along -Y, 90 along +X."""
    r = Matrix.Rotation(math.radians(turn), 3, "Z")
    return [Vector((x, y, z)) + r @ Vector(p) for p in ((-w / 2, 0, 0), (w / 2, 0, 0), (w / 2, 0, h), (-w / 2, 0, h))]


def board(m, x, y, z, w, h, cell, turn=0.0, both=False, frame=DARK, deep=0.16):
    """A box with a picture in front, or on both sides."""
    r = Matrix.Rotation(math.radians(turn), 3, "Z")
    c = Vector((x, y, z))
    pts = [c + r @ Vector((sx * (w / 2 + 0.06), sy, sz)) for sz in (-0.06, h + 0.06) for sx, sy in ((-1, 0), (1, 0), (1, deep), (-1, deep))]
    m.add(hexa(pts), frame)
    m.picture(facing(*(c + r @ Vector((0, -0.025, 0))), w, h, turn), cell)
    if both:
        m.picture(facing(*(c + r @ Vector((0, deep + 0.025, 0))), w, h, turn + 180), cell)


def bush(m, x, y, z, r):
    for i in range(4):
        a = i * 1.7 + x
        m.add(ball(r * (0.75 + 0.12 * i), (x + math.cos(a) * r * 0.55, y + math.sin(a) * r * 0.4, z + r * 0.55), (1, 1, 0.9), 7, 5), tuple(c * (0.8 + 0.18 * i) for c in LEAF), smooth=True)


def planter(m, x, y, w, d=0.9):
    m.add(box(x, y, 0.05, w, d, 0.55, 1.03), (0.2, 0.21, 0.22))
    for i in range(max(1, round(w / 0.8))):
        bush(m, x - w / 2 + 0.45 + i * (w - 0.9) / max(1, round(w / 0.8) - 1) if w > 1.2 else x, y, 0.55, 0.36)


def bench(m, x, y, turn=0):
    a = (1.7, 0.45) if not turn else (0.45, 1.7)
    m.add(box(x, y, 0.45, *a, 0.07), WOOD)
    for s in (-0.6, 0.6):
        m.add(box(x + (0 if turn else s), y + (s if turn else 0), 0.05, 0.12 if not turn else 0.36, 0.36 if not turn else 0.12, 0.4), DARK)


def glass_door(m, x, y, w=1.3, h=2.5, turn=0.0, frame=DARK):
    r = Matrix.Rotation(math.radians(turn), 3, "Z")
    c = Vector((x, y, 0.05))
    put = lambda sx, sz, ww, hh, out, color, v=0.0: m.quad([c + r @ Vector((px, -out, pz)) for px, pz in ((sx - ww / 2, sz), (sx + ww / 2, sz), (sx + ww / 2, sz + hh), (sx - ww / 2, sz + hh))], color, v=v)
    put(0, 0, w + 0.24, h + 0.14, 0.03, frame)
    put(0, 0.08, w, h - 0.08, 0.05, (0.07, 0.1, 0.12), 0.05)
    put(w * 0.32, 1.0, 0.05, 0.5, 0.08, CHROME)


def awning(m, x, y, z, w, out=1.35, drop=0.55, n=9):
    """Stripes in the colour of the brand and in white."""
    for i in range(n):
        x0, x1 = x - w / 2 + w * i / n, x - w / 2 + w * (i + 1) / n
        color, u = (WHITE, 1) if i % 2 == 0 else ((0.85, 0.84, 0.8), 0)
        a, b, c, d = (x0, y - out, z - drop), (x1, y - out, z - drop), (x1, y, z), (x0, y, z)
        m.quad([a, b, c, d], color, u)
        m.quad([d, c, b, a], tuple(k * 0.55 for k in color), u)
        m.quad([(x0, y - out, z - drop - 0.24), (x1, y - out, z - drop - 0.24), b, a], color, u)


def front(m, y, sign_z, wall_h):
    """Window, door, sign and lamps that all shops share. The window is on the left, the door on the right."""
    m.add(box(-1.25, y - 0.05, 0.55, 6.5, 0.16, 2.55), DARK)
    m.picture(facing(-1.25, y - 0.145, 0.68, 6.2, 2.3), WINDOW)
    for x in (-3.3, -1.25, 0.8):
        m.add(box(x, y - 0.16, 0.66, 0.07, 0.05, 2.34), DARK)
    m.add(box(-1.25, y - 0.18, 0.48, 6.7, 0.34, 0.1), (0.5, 0.49, 0.46))
    glass_door(m, 3.45, y, 1.35, 2.55)
    m.add(box(3.45, y - 0.7, 0.05, 1.9, 1.3, 0.03), (0.09, 0.075, 0.07))
    awning(m, -1.25, y - 0.06, 3.32, 6.9)
    board(m, -0.4, y - 0.22, sign_z, 6.4, 1.6, SIGN, deep=0.2)
    for x in (-2.6, -0.4, 1.8):  # lamps that light the sign
        m.add(box(x, y - 0.55, sign_z + 1.78, 0.05, 0.62, 0.04), DARK)
        m.add(tube(0.13, 0.12, 8, (x, y - 0.86, sign_z + 1.74), tip=0.06), DARK)
        m.add(box(x, y - 0.86, sign_z + 1.655, 0.18, 0.18, 0.03), LAMP, v=1)
    m.add(box(4.55, y - 0.12, 2.35, 0.16, 0.16, 0.32, 0.8), LAMP, v=1)


def roof_things(m, z, spots):
    for x, y, w, d, h in spots:
        m.add(box(x, y, z, w, d, h), GREY)
        m.add(tube(min(w, d) * 0.36, 0.05, 10, (x, y, z + h + 0.02)), DARK)


def shop_flat():
    m = Model("shop_flat")
    m.add(box(0, 1.6, 0.03, 10.3, 9.6, 4.9), PLASTER)
    m.add(box(0, 1.6, 0.03, 10.36, 9.66, 0.5), (0.26, 0.25, 0.24))
    for x, y, w, d in ((0, -3.15, 10.5, 0.3), (0, 6.35, 10.5, 0.3), (-5.1, 1.6, 0.3, 9.2), (5.1, 1.6, 0.3, 9.2)):
        m.add(box(x, y, 4.75, w, d, 0.62), (0.5, 0.48, 0.44))
    front(m, -3.2, 3.42, 4.9)
    roof_things(m, 4.93, ((-2.4, 2.6, 1.7, 1.2, 0.8), (0.4, 3.4, 1.1, 1.1, 0.6), (3.0, 1.2, 0.7, 0.7, 1.1)))
    m.add(box(1.2, 0.4, 4.93, 3.0, 1.7, 0.3, 0.9), (0.1, 0.16, 0.2), v=0.05)  # skylight
    return m.finish()


def shop_gable():
    m = Model("shop_gable")
    m.add(box(0, 1.6, 0.03, 10.1, 9.6, 3.7), BRICK)
    m.add(box(0, 1.6, 0.03, 10.18, 9.68, 0.55), (0.24, 0.235, 0.23))
    ridge, eaves, y0, y1 = 7.0, 3.7, -3.2, 6.4
    m.add(hexa([(-5.05, y0, eaves), (5.05, y0, eaves), (5.05, y1, eaves), (-5.05, y1, eaves), (-0.03, y0, ridge), (0.03, y0, ridge), (0.03, y1, ridge), (-0.03, y1, ridge)]), BRICK)
    for s in (-1, 1):  # tiled halves of the roof
        a, b = Vector((s * 5.55, 0, eaves - 0.3)), Vector((0, 0, ridge + 0.12))
        for k in range(6):
            p, q = a.lerp(b, k / 6), a.lerp(b, (k + 1) / 6)
            m.add(hexa([(p.x, y0 - 0.5, p.z), (p.x, y1 + 0.4, p.z), (q.x, y1 + 0.4, q.z), (q.x, y0 - 0.5, q.z), (p.x, y0 - 0.5, p.z + 0.17), (p.x, y1 + 0.4, p.z + 0.17), (q.x, y1 + 0.4, q.z + 0.1), (q.x, y0 - 0.5, q.z + 0.1)]), (0.13, 0.055, 0.04) if k % 2 else (0.16, 0.07, 0.05))
    front(m, -3.2, 3.42, 3.7)
    m.add(tube(0.52, 0.1, 14, (0, -3.24, 5.85), "Y"), (0.7, 0.68, 0.62))
    m.add(tube(0.4, 0.14, 14, (0, -3.24, 5.85), "Y"), (0.1, 0.13, 0.16), v=0.05)
    m.add(box(3.1, 3.6, 4.6, 0.8, 0.8, 2.5), (0.28, 0.11, 0.075))
    m.add(box(3.1, 3.6, 7.1, 0.98, 0.98, 0.18), GREY)
    return m.finish()


def shop_loft():
    m = Model("shop_loft")
    m.add(box(0, 1.6, 0.03, 10.3, 9.6, 5.0), (0.13, 0.145, 0.16))
    m.add(box(0, 1.6, 5.03, 10.3, 9.6, 3.7), (0.5, 0.34, 0.2))
    for i in range(20):  # wooden boards
        m.add(box(-4.9 + i * 0.516, -3.23, 5.1, 0.05, 0.06, 3.5), (0.33, 0.21, 0.12))
    m.add(box(0, 1.6, 8.7, 10.7, 10.0, 0.25), DARK)
    front(m, -3.2, 3.42, 5)
    for x in (-3.2, 0, 3.2):
        m.add(box(x, -3.26, 6.0, 1.9, 0.12, 2.0), DARK)
        m.quad(facing(x, -3.34, 6.12, 1.66, 1.76), (0.11, 0.15, 0.19), v=0.05)
        m.add(box(x, -3.36, 6.1, 0.05, 0.05, 1.8), DARK)
        m.add(box(x, -3.62, 5.62, 1.9, 0.42, 0.3), (0.2, 0.12, 0.07))
        for k in range(5):
            m.add(ball(0.17, (x - 0.72 + k * 0.36, -3.62, 5.98), u=6, v=4), LEAF if k % 2 else (0.6, 0.09, 0.14))
    for s in (-1, 1):
        for y in (-0.6, 2.2, 5.0):
            m.add(box(s * 5.16, y, 6.1, 0.06, 1.3, 1.7), (0.11, 0.15, 0.19), v=0.05)
    roof_things(m, 8.95, ((-2.6, 3.0, 1.8, 1.3, 0.8), (2.8, 3.8, 1.2, 1.2, 0.7)))
    m.add(tube(0.03, 2.2, 5, (3.9, 5.4, 10)), CHROME)
    return m.finish()


def lot_shops():
    m = Model("lot_shops")
    m.add(box(0, 0, -0.2, 33.9, 22.5, 0.24), PAVING)
    for i in range(1, 17):
        m.add(box(-17 + i * 2, -7.4, 0.0, 0.05, 7.6, 0.046), SEAM)
    for y in (-9.4, -7.4, -5.4):
        m.add(box(0, y, 0.0, 33.7, 0.05, 0.047), SEAM)
    for x in (-11.36, 0, 11.36):  # way from the pavement to every door
        m.add(box(x + 3.45, -7.4, 0.0, 1.9, 7.4, 0.05), (0.52, 0.47, 0.39))
    for x in (-5.68, 5.68):
        planter(m, x, -10.2, 2.6)
        bench(m, x - 0.4, -8.9)
    planter(m, -16.0, -9.6, 1.2)
    planter(m, 16.1, -9.6, 1.0)
    # Light garland between posts
    posts = [(-16.6, -10.9), (-5.7, -10.9), (5.3, -10.9), (16.6, -10.9)]
    for x, y in posts:
        m.add(tube(0.06, 4.0, 6, (x, y, 2.0)), DARK)
    for (xa, ya), (xb, _) in zip(posts, posts[1:]):
        last = None
        for k in range(13):
            t = k / 12
            p = Vector((xa + (xb - xa) * t, ya, 3.95 - 0.9 * 4 * t * (1 - t)))
            if last:
                m.add(hexa([last + Vector(o) for o in ((0, -0.015, 0), (0, 0.015, 0))] + [p + Vector(o) for o in ((0, 0.015, 0), (0, -0.015, 0))] + [last + Vector(o) for o in ((0, -0.015, 0.03), (0, 0.015, 0.03))] + [p + Vector(o) for o in ((0, 0.015, 0.03), (0, -0.015, 0.03))]), DARK)
            if 0 < k < 12:
                m.add(ball(0.09, p - Vector((0, 0, 0.09)), u=5, v=4), LAMP, v=1)
            last = p
    # Back yard: containers, pallets, bicycles
    for i, c in enumerate(((0.05, 0.2, 0.1), (0.05, 0.12, 0.3), (0.35, 0.28, 0.03))):
        m.add(box(-9.5 + i * 1.5, 9.0, 0.05, 1.25, 1.0, 1.25, 1.06), c)
        m.add(box(-9.5 + i * 1.5, 9.0, 1.3, 1.36, 1.1, 0.1), tuple(k * 0.6 for k in c))
    for k in range(4):
        m.add(box(4.0, 9.0, 0.05 + k * 0.17, 1.5, 1.2, 0.12), (0.36, 0.24, 0.13))
    m.add(box(9.6, 8.9, 0.05, 1.6, 1.2, 1.2), (0.42, 0.31, 0.2))
    for i in range(4):
        m.add(tube(0.03, 0.8, 5, (-0.9 + i * 0.6, -10.6, 0.42)), CHROME)
    return m.finish()


def set_cafe():
    m = Model("set_cafe")
    for x, y in ((-3.6, -6.1), (-0.6, -6.4)):
        m.add(tube(0.42, 0.05, 12, (x, y, 0.76)), (0.62, 0.55, 0.45))
        m.add(tube(0.035, 2.6, 6, (x, y, 1.35)), (0.6, 0.6, 0.58))
        m.add(tube(0.25, 0.06, 10, (x, y, 0.08)), DARK)
        for i in range(8):  # umbrella
            a, b = i * math.pi / 4, (i + 1) * math.pi / 4
            p = [(x + math.cos(a) * 1.35, y + math.sin(a) * 1.35, 2.25), (x + math.cos(b) * 1.35, y + math.sin(b) * 1.35, 2.25), (x, y, 2.72)]
            color, u = (WHITE, 1) if i % 2 else ((0.86, 0.84, 0.78), 0)
            m.quad(p, color, u)
            m.quad(p[::-1], tuple(k * 0.6 for k in color), u)
        for s in (-1, 1):
            cx = x + s * 0.85
            m.add(box(cx, y, 0.44, 0.42, 0.42, 0.05), (0.2, 0.12, 0.06))
            m.add(box(cx + s * 0.2, y, 0.46, 0.05, 0.42, 0.45), (0.2, 0.12, 0.06))
            for dx in (-0.16, 0.16):
                for dy in (-0.16, 0.16):
                    m.add(box(cx + dx, y + dy, 0.05, 0.035, 0.035, 0.4), DARK)
            m.add(tube(0.045, 0.1, 6, (x + s * 0.2, y + 0.08 * s, 0.84)), (0.85, 0.84, 0.8))
    m.add(box(1.7, -7.0, 0.05, 0.6, 0.5, 0.95, 1, 0.12), (0.05, 0.05, 0.055))  # board with the menu of the day
    return m.finish()


def set_market():
    m = Model("set_market")
    fruit = ((0.75, 0.1, 0.03), (0.8, 0.36, 0.02), (0.14, 0.34, 0.04), (0.75, 0.55, 0.05), (0.3, 0.03, 0.12))
    for i in range(5):
        x = -4.0 + i * 1.15
        for row in range(2):
            y, z = -4.75 - row * 0.62, 0.72 - row * 0.3
            m.add(box(x, y, 0.05, 1.05, 0.6, z - 0.05), (0.14, 0.17, 0.12))
            m.add(box(x, y, z, 1.05, 0.6, 0.16), (0.42, 0.28, 0.14))
            c = fruit[(i + row * 2) % 5]
            for k in range(12):
                m.add(ball(0.115, (x - 0.39 + (k % 4) * 0.26, y - 0.2 + (k // 4) * 0.2, z + 0.19), u=5, v=4), tuple(v * rnd.uniform(0.8, 1.15) for v in c))
    for k in range(3):  # trolleys
        m.add(box(4.75 - k * 0.32, -8.1, 0.5, 0.62, 0.45, 0.42, 1.1), (0.45, 0.47, 0.5))
        m.add(box(4.75 - k * 0.32, -8.1, 0.12, 0.6, 0.42, 0.05), DARK)
    return m.finish()


def set_flowers():
    m = Model("set_flowers")
    tones = ((0.75, 0.08, 0.2), (0.85, 0.5, 0.04), (0.8, 0.78, 0.74), (0.42, 0.12, 0.6), (0.8, 0.25, 0.4), (0.8, 0.18, 0.04))
    for i in range(12):
        x, y, z = -4.3 + (i % 6) * 0.95, -4.7 - (i // 6) * 0.85, 0.05 + (0.35 if i < 6 else 0)
        if i < 6:
            m.add(box(x, y, 0.05, 0.9, 0.6, 0.35), (0.42, 0.28, 0.16))
        m.add(tube(0.2, 0.42, 9, (x, y, z + 0.21), tip=0.25), (0.36, 0.4, 0.42))
        for k in range(9):
            a, r = k * 2.4, 0.09 + 0.024 * k
            m.add(ball(0.095, (x + math.cos(a) * r, y + math.sin(a) * r, z + 0.62 - r * 0.35), u=5, v=4), tones[(i * 5 + k // 7) % 6] if k % 4 else LEAF)
    return m.finish()


def set_books():
    m = Model("set_books")
    for x in (-3.2, -0.8):
        m.add(box(x, -4.9, 0.35, 1.9, 0.75, 0.1), WOOD)
        for s in (-1, 1):
            m.add(box(x + s * 0.92, -4.9, 0.05, 0.07, 0.7, 1.05), WOOD)
        for row in range(2):
            m.add(box(x, -4.9 + row * 0.2, 0.7 + row * 0.3, 1.8, 0.4, 0.05), WOOD)
            for k in range(16):
                m.add(box(x - 0.8 + k * 0.107, -4.95 + row * 0.2, 0.75 + row * 0.3, 0.085, 0.24, rnd.uniform(0.2, 0.29)), rnd.choice(((0.4, 0.05, 0.04), (0.04, 0.12, 0.2), (0.6, 0.38, 0.06), (0.05, 0.17, 0.09), (0.7, 0.66, 0.55))))
    bench(m, 0.9, -7.4)
    return m.finish()


def set_barber():
    m = Model("set_barber")
    m.add(tube(0.17, 1.3, 12, (4.75, -3.6, 1.95)), (0.8, 0.8, 0.8))
    for k in range(5):
        for i in range(12):
            a, b = i * math.pi / 6, (i + 1) * math.pi / 6
            z = lambda t: 1.32 + k * 0.25 + t * 0.25 / (2 * math.pi)
            m.quad([(4.75 + 0.178 * math.cos(a), -3.6 + 0.178 * math.sin(a), z(a)), (4.75 + 0.178 * math.cos(b), -3.6 + 0.178 * math.sin(b), z(b)), (4.75 + 0.178 * math.cos(b), -3.6 + 0.178 * math.sin(b), z(b) + 0.1), (4.75 + 0.178 * math.cos(a), -3.6 + 0.178 * math.sin(a), z(a) + 0.1)], (0.7, 0.03, 0.03) if k % 2 else (0.02, 0.08, 0.5), v=0.5)
    for z in (1.25, 2.65):
        m.add(tube(0.23, 0.12, 12, (4.75, -3.6, z)), CHROME)
    bench(m, -2.6, -4.9)
    planter(m, 0.2, -5.0, 1.0)
    return m.finish()


def ground(m, lanes):
    """Asphalt lot with the ways of the cars, two driveways over the pavement and kerbs."""
    m.add(box(0, 0, -0.2, 33.9, 33.9, 0.23), ASPHALT)
    for x in (-11.5, 11.5):
        m.quad([(x - 3.1, -18.9, 0.045), (x + 3.1, -18.9, 0.045), (x + 2.5, -16.9, 0.045), (x - 2.5, -16.9, 0.045)], ASPHALT)
    for s in (-1, 1):
        m.add(box(s * 16.3, 0, 0.0, 1.2, 33.8, 0.2), (0.13, 0.2, 0.08))
        m.add(box(s * 15.65, 0, 0.0, 0.18, 33.8, 0.24), KERB)
        for k in range(6):
            bush(m, s * 16.3, -13.5 + k * 5.4, 0.12, 0.42)
    m.add(box(0, 16.4, 0.0, 31.2, 1.0, 0.2), (0.13, 0.2, 0.08))
    for x, y, turn in lanes:  # arrows
        r = Matrix.Rotation(math.radians(turn), 3, "Z")
        for part in (((-0.12, -0.9), (0.12, -0.9), (0.12, 0.3), (-0.12, 0.3)), ((-0.45, 0.3), (0.45, 0.3), (0, 1.0))):
            m.quad([Vector((x, y, 0.045)) + r @ Vector((*p, 0)) for p in part], LINE)


def totem(m, x, y, cell):
    m.add(box(x, y + 0.2, 0.0, 2.5, 1.1, 0.35), KERB)
    board(m, x, y, 1.2, 2.3, 4.6, cell, both=True, deep=0.4)
    m.add(box(x, y + 0.2, 0.3, 1.6, 0.3, 0.9), DARK)


def room(m, x, y, w, d, h, wall, stripe):
    """Low building with a flat roof."""
    m.add(box(x, y, 0.03, w, d, h), wall)
    m.add(box(x, y, h - 0.45, w + 0.3, d + 0.3, 0.75), stripe)
    m.add(box(x, y, h + 0.2, w - 0.3, d - 0.3, 0.12), GREY)


def lot_wash():
    m = Model("lot_wash")
    blue, white = (0.012, 0.14, 0.6), (0.78, 0.8, 0.82)
    ground(m, ((11.5, -9, 0), (11.5, 1, 0), (-11.5, 0, 180), (-11.5, -11, 180)))
    # Tunnel: the cars go from +X to -X at y = 5
    m.add(box(0, 5, 0.0, 15, 4.4, 0.045), (0.028, 0.034, 0.042))
    m.add(box(0, 5, 0.0, 14.6, 0.3, 0.055), (0.2, 0.21, 0.22))
    m.add(box(0, 7.65, 0.03, 15, 0.3, 4.3), white)
    m.add(box(0, 7.47, 1.2, 14.8, 0.06, 0.5), blue)
    for i in range(5):
        x = -7.3 + i * 3.65
        m.add(box(x, 2.45, 0.03, 0.32, 0.32, 4.3), white)
        m.add(box(x, 5.0, 3.75, 0.2, 5.0, 0.25), GREY)
    m.add(box(0, 2.42, 0.03, 14.8, 0.16, 0.75), blue)
    m.add(box(0, 7.65, 4.3, 15.4, 0.7, 0.45), white)  # the roof is open, so the cars and the brushes are visible from above
    m.add(box(0, 2.45, 4.3, 15.4, 0.7, 0.45), white)
    for s in (-1, 1):
        m.add(box(s * 7.35, 5.05, 4.3, 0.7, 4.5, 0.45), white)
    for i in range(1, 4):
        m.add(box(-7.3 + i * 3.65, 5.05, 4.42, 0.22, 4.5, 0.2), white)
    board(m, 0, 2.02, 4.2, 14.9, 1.397, (384, 608, 512, 48), deep=0.2, frame=blue)
    board(m, 7.75, 5.05, 4.25, 5.2, 1.3, (768, 64, 256, 64), 90, deep=0.2, frame=blue)
    for x in (4.4, 0.8, -2.8):  # frames of the machine with nozzles
        for y in (3.0, 7.0):
            m.add(box(x, y, 0.03, 0.3, 0.3, 3.3), (0.03, 0.3, 0.55))
        m.add(box(x, 5, 3.2, 0.36, 4.3, 0.36), (0.03, 0.3, 0.55))
        for k in range(5):
            m.add(tube(0.05, 0.16, 6, (x, 3.6 + k * 0.7, 3.14)), CHROME)
    for x in (-4.8, -5.6):  # dryers
        m.add(tube(0.42, 3.6, 12, (x, 5, 3.15), "Y"), (0.65, 0.3, 0.02))
    for k in range(5):
        for y in (2.75, 7.35):
            m.add(box(-5.6 + k * 2.8, y, 4.2, 1.6, 0.16, 0.08), (0.8, 0.92, 1), v=1)
    m.add(box(6.6, 2.7, 3.4, 0.5, 0.12, 0.5), (0.03, 0.7, 0.2), v=0.5)
    # Waiting room behind
    room(m, 0, 12.2, 13, 6.4, 3.5, white, blue)
    m.picture(facing(-1.5, 15.45, 0.8, 5, 2.2, 180), WINDOW)
    for s in (-1, 1):
        m.quad(facing(s * 6.53, 11.4, 0.9, 3.6, 1.7, s * 90), (0.1, 0.14, 0.17), v=0.05)
        glass_door(m, s * 6.53, 14.2, 1.2, 2.4, s * 90)
    # Vacuum cleaners under a light roof
    for x in (-5.7, -1.9, 1.9, 5.7):
        m.add(box(x, -6.6, 0.0, 0.12, 6.2, 0.042), LINE)
    for x in (-3.8, 0, 3.8):
        m.add(box(x, -3.0, 0.03, 0.6, 0.6, 1.5), (0.75, 0.52, 0.03), bevel=0.06)
        m.add(tube(0.2, 0.3, 10, (x, -3.0, 1.65)), CHROME)
        m.add(box(x, -3.0, 1.5, 0.14, 0.14, 1.7), CHROME)
        for i in range(8):  # hose
            a = i * math.pi / 8
            m.add(ball(0.055, (x + 0.35 + 0.35 * math.cos(math.pi - a), -3.35, 1.5 + 0.55 * math.sin(a)), u=5, v=4), BLACK)
    m.add(box(0, -4.3, 3.2, 12.4, 3.6, 0.14), blue)
    for x in (-6, 6):
        m.add(box(x, -3.0, 0.03, 0.18, 0.18, 3.2), white)
    m.add(box(0, -4.3, 3.16, 11.6, 0.12, 0.05), (0.8, 0.92, 1), v=1)
    board(m, 8.6, -4.4, 0.9, 3.0, 1.5, (640, 448, 256, 128))
    m.add(box(8.6, -4.3, 0.03, 0.2, 0.14, 0.9), DARK)
    m.add(box(9.1, 0.5, 0.03, 0.5, 0.6, 1.35), (0.75, 0.52, 0.03))  # cashier
    m.quad(facing(9.36, 0.5, 0.85, 0.4, 0.35, 90), (0.2, 0.75, 0.9), v=0.5)
    totem(m, 0, -14.6, (128, 448, 128, 256))
    planter(m, -4, -14.6, 3.2)
    planter(m, 4, -14.6, 3.2)
    return m.finish()


def wash_brush():
    """Stands on the ground and turns. Two tones make the turning visible."""
    m = Model("wash_brush")
    m.add(tube(0.07, 2.9, 6, (0, 0, 1.45)), CHROME)
    for i in range(12):
        a, b = i * math.pi / 6, (i + 0.8) * math.pi / 6
        color = ((0.02, 0.2, 0.75), (0.75, 0.04, 0.05), (0.8, 0.8, 0.82))[i % 3]
        r = 0.62
        m.add(hexa([(0.06 * math.cos(a), 0.06 * math.sin(a), 0.25), (r * math.cos(a), r * math.sin(a), 0.25), (r * math.cos(b), r * math.sin(b), 0.25), (0.06 * math.cos(b), 0.06 * math.sin(b), 0.25),
                    (0.06 * math.cos(a), 0.06 * math.sin(a), 2.5), (r * math.cos(a), r * math.sin(a), 2.5), (r * math.cos(b), r * math.sin(b), 2.5), (0.06 * math.cos(b), 0.06 * math.sin(b), 2.5)]), color)
    return m.finish()


def foam():
    """Bubbles around a car, the front looks along -Y."""
    m = Model("foam")
    for i in range(60):
        row, y = i % 5, -2.05 + 4.1 * (i // 5) / 11 + rnd.uniform(-0.12, 0.12)
        cabin = -0.4 < y < 1.2
        x, z = ((row * 2 - 1) * 0.92, rnd.uniform(0.35, 0.95)) if row < 2 else ((row - 3) * (0.42 if cabin else 0.55) + rnd.uniform(-0.12, 0.12), 1.44 if cabin else 0.98)
        m.add(ball(rnd.uniform(0.15, 0.29), (x, y, z), u=6, v=4), (0.88, 0.94, 0.98), smooth=True)
    return m.finish()


def lot_fuel():
    m = Model("lot_fuel")
    navy, orange, white = (0.012, 0.05, 0.12), (0.8, 0.24, 0.02), (0.78, 0.8, 0.82)
    ground(m, ((11.5, -11, 0), (-11.5, -11, 180), (11.5, -1, 0), (-11.5, -1, 180)))
    # Two lanes at y = -5 and y = 2.5, the pumps stand between them
    m.add(box(0, -1.25, 0.0, 11, 1.3, 0.25), KERB)
    for x in (-3.0, 3.0):
        m.add(box(x, -1.25, 0.25, 0.95, 0.6, 1.75), white, bevel=0.05)
        m.add(box(x, -1.25, 2.0, 1.05, 0.7, 0.28), orange)
        for s, t in ((-1, 0), (1, 180)):
            m.quad(facing(x, -1.25 + s * 0.312, 1.25, 0.62, 0.45, t), (0.15, 0.6, 0.75), v=0.5)
            m.add(box(x - 0.25, -1.25 + s * 0.36, 0.75, 0.12, 0.12, 0.36), DARK)
            m.add(box(x + 0.25, -1.25 + s * 0.36, 0.75, 0.12, 0.12, 0.36), (0.05, 0.4, 0.12))
    for x in (-4.9, 4.9):
        m.add(box(x, -1.25, 0.03, 0.5, 0.5, 5.2), white)
        m.add(tube(0.14, 0.9, 8, (x + (0.75 if x < 0 else -0.75), -1.25, 0.7)), (0.75, 0.52, 0.03))
    m.add(box(0, -1.25, 5.2, 15.8, 12.4, 0.95), navy)
    for s, t in ((-1, 0), (1, 180)):
        m.picture(facing(0, -1.25 + s * 6.23, 5.2, 15.2, 0.95, t), (384, 576, 512, 32))
        m.quad(facing(s * 7.93, -1.25, 5.33, 12.3, 0.2, s * 90), orange, v=0.5)
    for x in (-5, 0, 5):
        for y in (-5, -1.25, 2.5):
            m.add(box(x, y, 5.15, 1.5, 0.7, 0.06), (1, 0.95, 0.85), v=1)
    m.add(box(0, -1.25, 6.15, 15.4, 12.0, 0.06), (0.35, 0.37, 0.4))
    # Shop
    room(m, 0, 10.9, 18, 7.4, 3.8, white, navy)
    for x in (-5.4, 1.2):
        m.add(box(x, 7.16, 0.5, 5.6, 0.12, 2.6), DARK)
        m.picture(facing(x, 7.07, 0.62, 5.3, 2.36), (512, 192, 256, 128))
    glass_door(m, 6.2, 7.2, 1.9, 2.6)
    board(m, -2, 6.85, 3.35, 5.2, 1.3, (0, 128, 256, 64), deep=0.2, frame=navy)
    board(m, 6.2, 6.85, 3.45, 3.6, 0.9, (768, 128, 256, 64), deep=0.2, frame=navy)
    for i in range(4):
        m.add(box(-8.3 + i * 0.5, 6.7, 0.03, 0.42, 0.42, 1.25), ((0.6, 0.05, 0.03), (0.05, 0.25, 0.55))[i % 2])
    roof_things(m, 4.12, ((-5, 12, 1.8, 1.3, 0.8), (3, 12.4, 1.2, 1.2, 0.6)))
    m.add(box(8.6, -13.2, 0.0, 2.0, 1.2, 0.3), KERB)  # air and water
    m.add(box(8.6, -13.2, 0.3, 0.6, 0.5, 1.3), (0.05, 0.25, 0.55), bevel=0.05)
    totem(m, 0, -14.8, (256, 448, 128, 256))
    planter(m, -4.2, -14.8, 3.6)
    planter(m, 4.2, -14.8, 3.6)
    return m.finish()


def lot_burger():
    m = Model("lot_burger")
    red, yellow, cream = (0.6, 0.028, 0.012), (0.85, 0.52, 0.03), (0.7, 0.62, 0.48)
    ground(m, ((11.5, -11, 0), (11.5, 7, 0), (-9.6, 7.5, 180), (-11.5, -13, 180), (0, 11.5, 90)))
    m.add(box(0, -5.2, 0.0, 16, 21.6, 0.16), PAVING)
    for i in range(8):
        m.add(box(-7.4 + i * 2.1, -10.4, 0.0, 0.05, 11, 0.167), SEAM)
    # Restaurant
    m.add(box(0, 2.6, 0.03, 13, 11, 4.0), cream)
    m.add(box(0, 2.6, 0.03, 13.1, 11.1, 0.9), (0.14, 0.05, 0.035))
    m.add(box(0, 2.6, 3.7, 13.5, 11.5, 1.1), red)
    m.add(box(0, 2.6, 3.62, 13.6, 11.6, 0.14), yellow, v=0.5)
    m.add(box(0, 2.6, 4.8, 13.1, 11.1, 0.08), GREY)
    m.add(box(-3.2, -2.9, 0.03, 4.2, 0.8, 6.0), red)  # tower with a big burger on the roof
    m.picture(facing(-3.2, -3.33, 3.5, 2.2, 2.2), (14, 456, 100, 100))
    for x, w in ((-3.2, 5.4), (4.4, 3.4)):
        m.add(box(x, -3.36 if x < 0 else -2.96, 0.75, w, 0.12, 2.3), DARK)
        m.picture(facing(x, -3.43 if x < 0 else -3.03, 0.87, w - 0.24, 2.06), (0, 192, 256, 128) if x < 0 else (110, 196, 146, 110))
    glass_door(m, 1.4, -2.92, 1.7, 2.6)
    board(m, 3.0, -3.3, 3.72, 7.0, 0.99, (384, 656, 512, 48), deep=0.12, frame=red)
    awning(m, 4.4, -2.95, 3.4, 3.8, 1.2, 0.45, 6)
    z, x, y = 6.2, 2.6, 2.8  # burger
    for r, h, s, c in ((1.75, 0.55, 1.0, (0.62, 0.3, 0.06)), (1.9, 0.14, 1.0, (0.12, 0.42, 0.06)), (1.8, 0.4, 1.0, (0.13, 0.05, 0.02)), (1.85, 0.1, 1.0, (0.85, 0.5, 0.03))):
        m.add(tube(r, h, 18, (x, y, z + h / 2)), c, bevel=0.05)
        z += h
    m.add(ball(1.78, (x, y, z), (1, 1, 0.62), 18, 10), (0.66, 0.32, 0.06), smooth=True)
    for k in range(18):
        a, q = k * 2.4, 0.25 + 0.062 * k
        m.add(ball(0.09, (x + math.cos(a) * q, y + math.sin(a) * q, z + 0.62 * math.sqrt(max(0, 1.78 ** 2 - q * q)) + 0.01), (1, 1, 0.6), 5, 4), (0.85, 0.75, 0.55))
    m.add(box(x, y, 4.85, 0.5, 0.5, 1.4), DARK)
    roof_things(m, 4.88, ((-3.2, 5.6, 1.8, 1.3, 0.8), (-0.8, 6.2, 1.1, 1.1, 1.2)))
    # Window for the cars on the side of the way out, board for the order on the way in
    m.add(box(-6.56, 3.4, 1.0, 0.16, 2.6, 1.7), DARK)
    m.quad(facing(-6.66, 3.4, 1.1, 2.3, 1.5, -90), (0.5, 0.36, 0.2), v=0.05)
    m.add(box(-6.95, 3.4, 0.95, 0.7, 2.6, 0.1), (0.5, 0.5, 0.5))
    m.add(box(-7.2, 3.4, 3.0, 1.5, 3.2, 0.16), yellow)
    board(m, 8.7, -2.6, 0.95, 3.0, 1.5, (384, 448, 256, 128), 0)
    m.add(box(8.7, -2.5, 0.03, 0.2, 0.14, 0.95), DARK)
    m.add(box(9.2, 0.6, 0.03, 0.28, 0.28, 1.3), red)
    # Terrace
    for x, y in ((-5.6, -7.4), (-2.4, -8.6), (4.8, -7.4), (-5.6, -11.6), (4.8, -11.6)):
        m.add(box(x, y, 0.75, 1.5, 0.8, 0.07), yellow)
        m.add(box(x, y, 0.15, 0.16, 0.5, 0.6), DARK)
        for s in (-1, 1):
            m.add(box(x, y + s * 0.72, 0.45, 1.5, 0.34, 0.06), red)
            m.add(box(x, y + s * 0.72, 0.15, 0.1, 0.26, 0.3), DARK)
        m.add(tube(0.035, 2.3, 6, (x, y, 1.3)), CHROME)
        for i in range(4):
            a, b = math.pi / 4 + i * math.pi / 2, math.pi / 4 + (i + 1) * math.pi / 2
            p = [(x + math.cos(a) * 1.5, y + math.sin(a) * 1.5, 2.2), (x + math.cos(b) * 1.5, y + math.sin(b) * 1.5, 2.2), (x, y, 2.7)]
            m.quad(p, red if i % 2 else yellow)
            m.quad(p[::-1], tuple(k * 0.5 for k in (red if i % 2 else yellow)))
    totem(m, 0.6 + 6.6, -14.6, (0, 448, 128, 256))
    planter(m, -5.5, -15.0, 4.4)
    return m.finish()


def far(name, blocks, pictures):
    """The same silhouettes for the distance."""
    m = Model(name)
    for b, color, u in blocks:
        m.add(box(*b), color, u)
    for p, cell in pictures:
        m.picture(facing(*p), cell)
    return m.finish()


LOT = ((0, 0, -0.2, 33.9, 33.9, 0.23), ASPHALT, 0)
models = [
    shop_flat(), shop_gable(), shop_loft(), lot_shops(), set_cafe(), set_market(), set_flowers(), set_books(), set_barber(),
    lot_wash(), wash_brush(), foam(), lot_fuel(), lot_burger(),
    far("shop_far", (((0, 1.6, 0, 10.3, 9.6, 5.0), (0.5, 0.42, 0.34), 0), ((-1.25, -3.6, 2.8, 6.9, 0.9, 0.4), WHITE, 1)), (((-0.4, -3.3, 3.42, 6.4, 1.6), SIGN), ((-1.25, -3.25, 0.6, 6.2, 2.3), WINDOW))),
    far("lot_shops_far", (((0, 0, -0.2, 33.9, 22.5, 0.24), PAVING, 0),), ()),
    far("lot_wash_far", (LOT, ((0, 7.65, 0, 15, 0.5, 4.7), (0.6, 0.64, 0.68), 0), ((0, 2.45, 4.1, 15.2, 0.7, 1.4), (0.012, 0.14, 0.6), 0), ((-7.35, 5, 4.2, 0.7, 5.5, 0.5), WHITE, 0), ((7.35, 5, 4.2, 0.7, 5.5, 0.5), WHITE, 0), ((0, 12.2, 0, 13, 6.4, 3.8), (0.012, 0.14, 0.6), 0), ((0, -4.3, 3.1, 12.4, 3.6, 0.2), (0.012, 0.14, 0.6), 0)), (((0, 1.95, 4.2, 14.9, 1.4), (384, 608, 512, 48)), ((0, -14.6, 1.2, 2.3, 4.6), (128, 448, 128, 256)))),
    far("lot_fuel_far", (LOT, ((0, -1.25, 5.2, 15.8, 12.4, 1.0), (0.2, 0.22, 0.26), 0), ((-4.9, -1.25, 0, 0.6, 0.6, 5.2), WHITE, 0), ((4.9, -1.25, 0, 0.6, 0.6, 5.2), WHITE, 0), ((0, 10.9, 0, 18, 7.4, 4.0), (0.6, 0.62, 0.64), 0)), (((0, -7.5, 5.2, 15.2, 0.95), (384, 576, 512, 32)), ((0, -14.8, 1.2, 2.3, 4.6), (256, 448, 128, 256)))),
    far("lot_burger_far", (LOT, ((0, 2.6, 0, 13, 11, 3.7), (0.6, 0.52, 0.4), 0), ((0, 2.6, 3.7, 13.5, 11.5, 1.1), (0.6, 0.028, 0.012), 0), ((2.6, 2.8, 6.2, 3.3, 3.3, 2.2), (0.6, 0.3, 0.06), 0)), (((3.0, -3.35, 3.72, 7.0, 0.99), (384, 656, 512, 48)), ((7.2, -14.6, 1.2, 2.3, 4.6), (0, 448, 128, 256)))),
]
for o in models:
    print(f"{o.name:16} {len(o.data.polygons):5} triangles")
if __name__ == "__main__" and len(sys.argv) < 3:  # a run for some pictures leaves the file alone
    target = os.path.abspath(os.path.join(ROOT, "public", "models", "shops.glb"))
    bpy.ops.export_scene.gltf(filepath=target, export_format="GLB", export_yup=True, export_vertex_color="ACTIVE", export_materials="NONE", export_texcoords=True, export_normals=True, export_animations=False, export_skins=False)
    pack(target)
    print("saved", os.path.getsize(target) // 1024, "KB")


def pictures(out, only):
    """Renders by day and at night, with the signs and the first brand colour, as the game shows them."""
    os.makedirs(out, exist_ok=True)
    scene = bpy.context.scene
    m = bpy.data.materials.new("shown")
    m.use_nodes = True
    n, link, shader = m.node_tree.nodes, m.node_tree.links.new, m.node_tree.nodes["Principled BSDF"]
    base, glow, image = n.new("ShaderNodeVertexColor"), n.new("ShaderNodeVertexColor"), n.new("ShaderNodeTexImage")
    base.layer_name, glow.layer_name = "Color", "Glow"
    image.image = bpy.data.images.load(os.path.abspath(os.path.join(ROOT, "public", "models", "signs.webp")))
    look, shine = n.new("ShaderNodeMix"), n.new("ShaderNodeMix")
    for mix, a in ((look, base), (shine, glow)):
        mix.data_type = "RGBA"
        link(base.outputs["Alpha"], mix.inputs["Factor"])
        link(image.outputs["Color"], mix.inputs[6])
        link(a.outputs["Color"], mix.inputs[7])
    link(look.outputs[2], shader.inputs["Base Color"])
    link(shine.outputs[2], shader.inputs["Emission Color"])
    shader.inputs["Roughness"].default_value = 0.6
    for o in models:
        o.hide_render = True
        light, color, uv = o.data.color_attributes.new("Glow", "FLOAT_COLOR", "CORNER"), o.data.color_attributes["Color"], o.data.uv_layers[0]
        o.data.color_attributes.active_color_index = 0
        for i, c in enumerate(color.data):
            if c.color[3] < 0.5:
                continue
            u, v = uv.data[i].uv[0], 1 - uv.data[i].uv[1]
            if u > 0.5:
                c.color = (0.04, 0.25, 0.1, 1)
            light.data[i].color = (*((1, 0.72, 0.4) if 0.03 < v < 0.07 else c.color[:3] if v > 0.25 else (0, 0, 0)), 1)
        o.data.materials.clear()
        o.data.materials.append(m)
    bpy.ops.mesh.primitive_plane_add(size=400, location=(0, 0, -0.02))
    floor = bpy.data.materials.new("floor")
    floor.use_nodes = True
    floor.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.2, 0.22, 0.17, 1)
    bpy.context.object.data.materials.append(floor)
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.rotation_euler = (0.75, 0.2, 0.6)
    scene.collection.objects.link(sun)
    scene.world = bpy.data.worlds.new("sky")
    scene.world.use_nodes = True
    sky = scene.world.node_tree.nodes["Background"].inputs
    camera = scene.camera = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
    camera.data.lens = 50
    scene.collection.objects.link(camera)
    scene.render.engine, scene.cycles.samples, scene.cycles.max_bounces = "CYCLES", 16, 4
    scene.render.threads_mode, scene.render.threads = "FIXED", 1 if only else 4
    scene.view_settings.view_transform = "Standard"
    scene.render.resolution_x, scene.render.resolution_y, scene.render.resolution_percentage = 1200, 850, int(os.environ.get("RENDER_SCALE", 100))
    extra = {"lot_wash": [("wash_brush", x, y) for x in (3.4, -1.2) for y in (3.45, 6.55)], "lot_shops": [("shop_flat", -11.36, 0), ("shop_gable", 0, 0), ("shop_loft", 11.36, 0), ("set_market", -11.36, 0), ("set_cafe", 0, 0), ("set_flowers", 11.36, 0)]}
    for o in models:
        if only and o.name not in only:
            continue
        group = [(o, 0, 0)] + [(bpy.data.objects[k], x, y) for k, x, y in extra.get(o.name, [])]
        for part, x, y in group:
            part.hide_render, part.location = False, (x, y, 0)
        size = o.dimensions.length
        aim = Vector((0, -1.5 if size > 20 else 0, o.dimensions.z * 0.35))
        camera.location = aim + Vector((0.55, -1, 0.5)).normalized() * size * (1.25 if size > 20 else 1.6)
        camera.rotation_euler = (aim - camera.location).to_track_quat("-Z", "Y").to_euler()
        for night in (False, True):
            sun.data.energy, sun.data.color = (0.35, (0.55, 0.68, 1)) if night else (3.2, (1, 0.95, 0.88))
            sky[0].default_value, sky[1].default_value = ((0.02, 0.035, 0.08, 1), 1) if night else ((0.5, 0.66, 0.88, 1), 0.8)
            shader.inputs["Emission Strength"].default_value = 1.6 if night else 0.1
            scene.render.filepath = os.path.join(out, f"{o.name}-{'night' if night else 'day'}.png")
            bpy.ops.render.render(write_still=True)
        for part, _, _ in group:
            part.hide_render = True


if __name__ == "__main__" and len(sys.argv) > 1:
    pictures(os.path.abspath(sys.argv[1]), sys.argv[2].split(",") if len(sys.argv) > 2 else [])
