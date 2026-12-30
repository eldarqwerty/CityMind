"""Fun fair and New Year square of CityMind.

python assets/blender/fun.py            writes public/models/fun.glb
python assets/blender/fun.py folder     also renders every model into the folder

Metres, the front looks along -Y. Codes: u above 0.5 takes the colour of the instance,
v 1 warm lamp, 0.5 coloured lamp that blinks (see funMaterial in components/scene/fun/models.ts).
"""
import math
import os
import random
import sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..")
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import bmesh
from mathutils import Matrix, Vector

from kit import BLACK, CHROME, WHITE, Model, ball, box, hexa, loft, painted, stick, tube
from pack import pack

TAU = math.tau
rnd = random.Random(11)
CREAM, GOLD, BRASS, STEEL, WOOD, DARK = (0.86, 0.8, 0.66), (0.9, 0.5, 0.08), (0.6, 0.36, 0.09), (0.62, 0.65, 0.68), (0.32, 0.17, 0.075), (0.05, 0.055, 0.065)
RED, BLUE, GREEN, YELLOW, PINK, VIOLET = (0.62, 0.045, 0.035), (0.035, 0.16, 0.5), (0.05, 0.32, 0.12), (0.85, 0.5, 0.04), (0.8, 0.2, 0.36), (0.26, 0.08, 0.42)
BULBS = [(1, 0.12, 0.06), (1, 0.62, 0.12), (0.12, 0.8, 0.22), (0.12, 0.35, 1), (1, 0.25, 0.7)]


def bulb(m, at, r=0.09, color=None, v=0.5):
    """Small lamp of eight sides."""
    x, y, z = at
    bm = bmesh.new()
    top, low = bm.verts.new((x, y, z + r)), bm.verts.new((x, y, z - r))
    ring = [bm.verts.new((x + r * math.cos(i * TAU / 4), y + r * math.sin(i * TAU / 4), z)) for i in range(4)]
    for i in range(4):
        bm.faces.new((ring[i], ring[(i + 1) % 4], top))
        bm.faces.new((ring[(i + 1) % 4], ring[i], low))
    m.add(bm, color or rnd.choice(BULBS), v=v, smooth=True)


def words(m, text, x, y, z, size, color, v=0.0, deep=0.12, turn=0.0):
    """Raised letters, centred at x, that look along -Y."""
    curve = bpy.data.curves.new("text", "FONT")
    curve.body, curve.size, curve.extrude, curve.align_x, curve.resolution_u = text, size, deep / 2, "CENTER", 2
    o = bpy.data.objects.new("text", curve)
    mesh = o.to_mesh()
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.transform(bm, matrix=Matrix.Translation((x, y, z)) @ Matrix.Rotation(turn, 4, "Z") @ Matrix.Rotation(math.pi / 2, 4, "X"), verts=bm.verts)
    m.add(bm, color, v=v)
    bpy.data.objects.remove(o)


def cone_stripes(m, at, r, high, n, r2=0.0, first=(WHITE, 1), second=(CREAM, 0), skirt=0.0):
    """Tent roof with stripes in two colours and a scalloped edge."""
    x, y, z = at
    p = lambda i, q, h: (x + q * math.cos(i / n * TAU), y + q * math.sin(i / n * TAU), z + h)
    for i in range(n):
        c, u = first if i % 2 else second
        bm = bmesh.new()
        v = [bm.verts.new(q) for q in ((p(i, r, 0), p(i + 1, r, 0), p(i + 1, r2, high), p(i, r2, high)) if r2 else (p(i, r, 0), p(i + 1, r, 0), (x, y, z + high)))]
        bm.faces.new(v)
        if skirt:
            a, b = p(i, r, 0), p(i + 1, r, 0)
            half = p(i + 0.5, r * 1.01, -skirt)
            q = [bm.verts.new(k) for k in (a, (a[0], a[1], z - skirt * 0.55), half, (b[0], b[1], z - skirt * 0.55), b)]
            bm.faces.new(q)
        flip = [bm.faces.new([bm.verts.new(w.co + Vector((0, 0, -0.03))) for w in reversed(f.verts)]) for f in list(bm.faces)]
        for f in flip:
            f.normal_update()
        for f in bm.faces:
            f.smooth = False
        # The normals are right already, so the faces go in as they are
        verts = {w: m.bm.verts.new(w.co) for w in bm.verts}
        m._paint([m.bm.faces.new([verts[w] for w in f.verts]) for f in bm.faces], c, u, 0, False)
        bm.free()


R, AXLE = 13.0, 15.6


def wheel():
    """Turns around the Y axis, the hub is the origin."""
    m = Model("fun_wheel")
    at = lambda i, n, r, y: (r * math.cos(i / n * TAU), y, r * math.sin(i / n * TAU))
    for y in (-1.15, 1.15):
        for r, t, n in ((R, 0.13, 48), (R - 1.5, 0.075, 48), (R * 0.45, 0.07, 24)):
            for i in range(n):
                m.add(stick(at(i, n, r, y), at(i + 1, n, r, y), t, sides=5), WHITE, 1 if r == R else 0, smooth=True)
        for i in range(48):  # truss between the two rings
            m.add(stick(at(i, 48, R if i % 2 else R - 1.5, y), at(i + 1, 48, R - 1.5 if i % 2 else R, y), 0.045, sides=4), STEEL, smooth=True)
        for i in range(24):
            m.add(stick(at(i, 24, 0.9, y * 0.8), at(i, 24, R - 1.5, y), 0.06, sides=4), WHITE, smooth=True)
        for i in range(96):
            bulb(m, at(i, 96, R + 0.16, y * 1.06), 0.12)
        for i in range(12):
            for k in range(7):
                bulb(m, at(i * 2, 24, 2.2 + k * 1.35, y * 1.05), 0.1, BULBS[(i + k) % 5])
    for i in range(24):
        m.add(stick(at(i, 24, R, -1.15), at(i, 24, R, 1.15), 0.06, sides=5), STEEL)
        if i % 2 == 0:
            m.add(stick(at(i, 24, R * 0.45, -1.15), at(i + 1, 24, R * 0.45, 1.15), 0.05, sides=4), STEEL)
    m.add(tube(1.0, 3.0, 16, (0, 0, 0), "Y"), WHITE, 1)
    for y in (-1.55, 1.55):
        m.add(tube(1.5, 0.1, 20, (0, y, 0), "Y"), CREAM)
        for i in range(10):
            bulb(m, (1.3 * math.cos(i / 10 * TAU), y * 1.05, 1.3 * math.sin(i / 10 * TAU)), 0.11, v=1, color=(1, 0.8, 0.5))
    return m.finish()


def wheel_stand():
    m = Model("fun_wheel_stand")
    m.add(box(0, 0, 0, 15.5, 8.6, 0.35), (0.42, 0.4, 0.36))
    m.add(box(0, 0, 0.35, 5.6, 4.4, 0.75), WOOD)
    for i in range(14):
        m.add(box(-2.6 + i * 0.4, 0, 1.1, 0.36, 4.3, 0.05), tuple(c * (0.85 + 0.3 * rnd.random()) for c in WOOD))
    for i in range(3):
        for s in (-1, 1):
            m.add(box(s * (3.0 + i * 0.35), 0, 0.35, 0.36, 2.2, 0.6 - i * 0.2), (0.5, 0.47, 0.42))
    for y in (-2.0, 2.0):
        for x in (-6.6, 6.6):
            m.add(stick((x, y * 1.75, 0.3), (0, y, AXLE), 0.34, 0.22, 8), WHITE, 1)
            m.add(box(x, y * 1.75, 0.3, 1.5, 1.2, 0.3), STEEL)
        for t in (0.35, 0.65):
            a, b = [Vector((x, y * 1.75, 0.3)).lerp(Vector((0, y, AXLE)), t) for x in (-6.6, 6.6)]
            m.add(stick(a, b, 0.11, sides=6), STEEL)
        m.add(tube(0.7, 0.5, 14, (0, y, AXLE), "Y"), STEEL)
        for i in range(12):
            for x in (-6.6, 6.6):
                p = Vector((x, y * 1.75, 0.3)).lerp(Vector((0, y, AXLE)), (i + 1) / 13)
                bulb(m, (p.x, p.y + math.copysign(0.32, y), p.z), 0.11, v=1, color=(1, 0.8, 0.5))
    m.add(stick((0, -2.3, AXLE), (0, 2.3, AXLE), 0.3, sides=10), DARK)
    # Fence and a hut of the operator
    for x in (-7.4, 7.4):
        m.add(stick((x, -4, 1.25), (x, 4, 1.25), 0.05, sides=5), STEEL)
        for i in range(6):
            m.add(stick((x, -4 + i * 1.6, 0.3), (x, -4 + i * 1.6, 1.25), 0.045, sides=5), STEEL)
    m.add(box(4.9, -2.9, 0.35, 1.9, 1.7, 1.1), CREAM)
    m.add(box(4.9, -2.9, 1.45, 1.8, 1.6, 0.95), (0.16, 0.27, 0.32))
    m.add(box(4.9, -2.9, 2.4, 2.4, 2.2, 0.18), WHITE, 1)
    return m.finish()


def cabin():
    """Hangs from the origin."""
    m = Model("fun_cabin")
    m.add(stick((0, -1.1, 0), (0, 1.1, 0), 0.08), STEEL)
    m.add(tube(1.25, 0.12, 12, (0, 0, -0.42)), WHITE, 1)
    m.add(tube(1.2, 0.4, 12, (0, 0, -0.18), tip=0.3), WHITE, 1, smooth=True)
    m.add(tube(1.0, 0.16, 12, (0, 0, -2.75), tip=1.05), DARK)
    for i in range(12):
        a, b = i / 12 * TAU, (i + 1) / 12 * TAU
        for r, (z0, z1), c, u in ((1.06, (-2.68, -1.85), WHITE, 1), (1.09, (-1.93, -1.83), CREAM, 0)):
            if i in (2, 3) and z1 == -1.85:
                continue
            pts = [(r * math.cos(a), r * math.sin(a)), (r * math.cos(b), r * math.sin(b)), ((r - 0.06) * math.cos(b), (r - 0.06) * math.sin(b)), ((r - 0.06) * math.cos(a), (r - 0.06) * math.sin(a))]
            m.add(hexa([(x, y, z0) for x, y in pts] + [(x, y, z1) for x, y in pts]), c, u)
        if i % 2 == 0:
            m.add(stick((1.03 * math.cos(a), 1.03 * math.sin(a), -1.9), (1.1 * math.cos(a), 1.1 * math.sin(a), -0.45), 0.04, sides=5), CREAM)
    for s in (-1, 1):
        m.add(box(s * 0.62, 0, -2.6, 0.45, 1.3, 0.42), WOOD)
    bulb(m, (0, 0, -0.6), 0.12, (1, 0.8, 0.5), 1)
    return m.finish()


def carousel():
    """The whole round floor turns with the roof."""
    m = Model("fun_carousel")
    m.add(tube(5.6, 0.35, 28, (0, 0, 0.42)), WHITE, 1)
    m.add(tube(5.5, 0.06, 28, (0, 0, 0.62)), WOOD)
    for i in range(28):
        bulb(m, (5.68 * math.cos(i / 28 * TAU), 5.68 * math.sin(i / 28 * TAU), 0.45), 0.09, v=1, color=(1, 0.8, 0.5))
    # Drum with mirrors
    for i in range(10):
        a = (i + 0.5) / 10 * TAU
        r = Matrix.Rotation(a, 4, "Z")
        put = lambda b, *q, **o: (bmesh.ops.transform(b, matrix=r, verts=b.verts), m.add(b, *q, **o))
        put(box(1.5, 0, 0.6, 0.12, 0.99, 4.0), CREAM if i % 2 else WHITE, 0 if i % 2 else 1)
        put(box(1.58, 0, 1.4, 0.06, 0.62, 2.2), (0.42, 0.55, 0.62))
        put(box(1.6, 0, 1.25, 0.08, 0.76, 0.1), GOLD)
        put(box(1.6, 0, 3.6, 0.08, 0.76, 0.1), GOLD)
    cone_stripes(m, (0, 0, 5.1), 6.0, 2.1, 24, 0.5, skirt=0.75)
    cone_stripes(m, (0, 0, 7.2), 0.8, 0.8, 12)
    m.add(tube(5.9, 0.14, 24, (0, 0, 5.0)), CREAM)
    m.add(ball(0.24, (0, 0, 8.15), u=10, v=7), GOLD, v=1)
    for i in range(48):
        bulb(m, (6.08 * math.cos(i / 48 * TAU), 6.08 * math.sin(i / 48 * TAU), 4.98), 0.1)
    for i in range(12):
        a = i / 12 * TAU
        for k in range(5):
            r = 5.6 - k * 1.05
            bulb(m, (r * math.cos(a), r * math.sin(a), 5.25 + (6.0 - r) * 0.38), 0.085, BULBS[(i + k) % 5])
    for n, r, first in ((12, 4.6, 0), (8, 3.0, 0.2)):
        for i in range(n):
            a = i / n * TAU + first
            m.add(stick((r * math.cos(a), r * math.sin(a), 0.6), (r * math.cos(a), r * math.sin(a), 5.0), 0.045, sides=6), BRASS)
    return m.finish()


def horse():
    """The middle of the back is at a height of 1.35, the pole of the carousel goes through it."""
    m = Model("fun_horse")
    coat = lambda p, n: (0.82, 0.78, 0.7)
    painted(m, loft([(-0.62, 0.1, 1.28, 0.13), (-0.5, 0.2, 1.22, 0.25), (-0.2, 0.22, 1.16, 0.24), (0.15, 0.22, 1.17, 0.23), (0.5, 0.22, 1.24, 0.26), (0.66, 0.12, 1.25, 0.16)], 10), coat, smooth=True)
    m.add(stick((0, -0.5, 1.3), (0, -0.86, 1.86), 0.19, 0.12, 9), (0.82, 0.78, 0.7), smooth=True)
    m.add(stick((0, -0.78, 1.92), (0, -1.16, 1.68), 0.13, 0.075, 8), (0.82, 0.78, 0.7), smooth=True)
    for s in (-1, 1):
        m.add(stick((s * 0.06, -0.8, 2.0), (s * 0.07, -0.78, 2.16), 0.035, 0.008, 5), (0.82, 0.78, 0.7))
        m.add(ball(0.022, (s * 0.095, -0.92, 1.9), u=6, v=4), BLACK)
        for y, knee, foot in ((-0.42, (-0.68, 0.82), (-0.56, 0.42)), (0.48, (0.62, 0.78), (0.86, 0.45))):
            m.add(stick((s * 0.13, y, 1.12), (s * 0.13, *knee), 0.085, 0.055, 7), (0.82, 0.78, 0.7), smooth=True)
            m.add(stick((s * 0.13, *knee), (s * 0.13, *foot), 0.052, 0.038, 6), (0.82, 0.78, 0.7), smooth=True)
            m.add(stick((s * 0.13, *foot), (s * 0.13, foot[0], foot[1] - 0.09), 0.05, 0.06, 6), GOLD)
        m.add(box(s * 0.225, -0.02, 0.92, 0.03, 0.42, 0.42), WHITE, 1)
        m.add(stick((s * 0.24, -0.05, 0.98), (s * 0.24, -0.05, 0.8), 0.02), GOLD)
    for i in range(6):  # mane
        t = i / 5
        m.add(stick((0, -0.42 - t * 0.36, 1.5 + t * 0.5), (0, -0.28 - t * 0.36, 1.42 + t * 0.52), 0.06, 0.02, 5), GOLD)
    m.add(stick((0, 0.64, 1.38), (0, 0.92, 0.95), 0.085, 0.02, 7), GOLD)
    m.add(box(0, -0.02, 1.37, 0.42, 0.5, 0.08, 0.7), WHITE, 1, bevel=0.03)
    m.add(box(0, 0.22, 1.42, 0.34, 0.1, 0.12, 0.8), WHITE, 1)
    m.add(stick((0, -0.05, 0.0), (0, -0.05, 3.3), 0.035, sides=6), BRASS)
    return m.finish()


def ship():
    """Pirate ship. It swings along X around the origin at the top."""
    m = Model("fun_ship")
    low = -7.6
    rows = []
    for i in range(13):
        t = i / 6 - 1
        rows.append((t * 5.6, 1.35 * (1 - abs(t) ** 3 * 0.75), low + 2.1 * t * t, 1.35 + 0.55 * abs(t) ** 3))
    bm = bmesh.new()
    rings = [[bm.verts.new((x, y, z)) for y, z in ((-w, z0 + h), (-w * 0.92, z0 + h * 0.4), (-w * 0.45, z0), (w * 0.45, z0), (w * 0.92, z0 + h * 0.4), (w, z0 + h), (w * 0.86, z0 + h), (w * 0.78, z0 + h * 0.45), (-w * 0.78, z0 + h * 0.45), (-w * 0.86, z0 + h))] for x, w, z0, h in rows]
    for a, b in zip(rings, rings[1:]):
        for i in range(10):
            bm.faces.new((a[i], a[(i + 1) % 10], b[(i + 1) % 10], b[i]))
    bm.faces.new(rings[0])
    bm.faces.new(rings[-1])
    painted(m, bm, lambda p, n: (0.42, 0.22, 0.08) if (p.z * 3.1) % 1 < 0.55 else (0.3, 0.15, 0.06))
    for a, b in zip(rows, rows[1:]):
        for s in (-1, 1):
            m.add(stick((a[0], s * a[1], a[2] + a[3]), (b[0], s * b[1], b[2] + b[3]), 0.09, sides=6), WHITE, 1)
            m.add(stick((a[0], s * (a[1] * 0.97 + 0.02), a[2] + a[3] * 0.62), (b[0], s * (b[1] * 0.97 + 0.02), b[2] + b[3] * 0.62), 0.05, sides=5), GOLD)
            bulb(m, (a[0], s * (a[1] + 0.08), a[2] + a[3] * 0.82), 0.09)
    for i in range(1, 12):
        x, w, z0, h = rows[i]
        if i != 6:
            m.add(box(x, 0, z0 + h * 0.45, 0.5, w * 1.5, 0.3), RED)
            m.add(box(x - math.copysign(0.27, -x), 0, z0 + h * 0.45, 0.08, w * 1.5, 0.75), RED)
    for s in (-1, 1):
        # Dragon heads at both ends
        x = s * 5.7
        m.add(stick((x * 0.97, 0, low + 3.5), (x + s * 0.55, 0, low + 5.2), 0.34, 0.24, 9), GOLD, smooth=True)
        m.add(stick((x + s * 0.4, 0, low + 5.3), (x + s * 1.35, 0, low + 5.0), 0.3, 0.13, 8), GOLD, smooth=True)
        for y in (-0.16, 0.16):
            m.add(ball(0.08, (x + s * 0.72, y * 1.25, low + 5.42), u=7, v=5), BLACK)
            m.add(stick((x + s * 0.3, y, low + 5.45), (x + s * 0.02, y * 1.8, low + 5.85), 0.07, 0.01, 5), CREAM)
        for y in (-1.2, 1.2):
            m.add(stick((s * 2.6, y, low + 1.7), (0, y * 1.15, 0), 0.1, sides=6), WHITE, 1)
            m.add(stick((s * 0.5, y, low + 1.2), (0, y * 1.15, 0), 0.08, sides=6), STEEL)
    m.add(stick((0, -1.7, 0), (0, 1.7, 0), 0.22, sides=10), STEEL)
    return m.finish()


def ship_stand():
    m = Model("fun_ship_stand")
    h = 9.2
    m.add(box(0, 0, 0, 13.5, 5.6, 0.25), (0.42, 0.4, 0.36))
    for y in (-2.1, 2.1):
        for x in (-4.4, 4.4):
            m.add(stick((x, y, 0.2), (0, y * 0.92, h), 0.3, 0.2, 8), WHITE, 1)
            m.add(box(x, y, 0.2, 1.0, 0.8, 0.25), STEEL)
            for i in range(9):
                p = Vector((x, y, 0.2)).lerp(Vector((0, y * 0.92, h)), (i + 1) / 10)
                bulb(m, (p.x, p.y + math.copysign(0.28, y), p.z), 0.1, v=1, color=(1, 0.8, 0.5))
        m.add(stick((-2.2, y * 0.96, h * 0.5), (2.2, y * 0.96, h * 0.5), 0.12), STEEL)
        m.add(tube(0.55, 0.35, 14, (0, y * 0.92, h), "Y"), GOLD)
        for i in range(8):
            if y < 0 and i in (3, 4):
                continue
            m.add(box(-5.7 + i * 1.6, y * 1.22, 0.25, 1.5, 0.05, 0.05), STEEL)
            m.add(box(-5.7 + i * 1.6, y * 1.22, 1.2, 1.5, 0.05, 0.05), STEEL)
            m.add(box(-6.4 + i * 1.6, y * 1.22, 0.25, 0.06, 0.06, 1.0), STEEL)
    return m.finish()


def chairs():
    """Flying chairs in full swing: roof, chains and seats turn together."""
    m = Model("fun_chairs")
    m.add(tube(1.15, 0.9, 16, (0, 0, 9.2), tip=1.5), WHITE, 1)
    cone_stripes(m, (0, 0, 10.6), 5.4, 1.7, 20, 0.5, skirt=0.8)
    m.add(tube(5.3, 0.2, 20, (0, 0, 10.5)), CREAM)
    m.add(ball(0.32, (0, 0, 12.6), u=10, v=7), GOLD, v=1)
    for i in range(40):
        bulb(m, (5.45 * math.cos(i / 40 * TAU), 5.45 * math.sin(i / 40 * TAU), 10.5), 0.11)
    for i in range(12):
        a = i / 12 * TAU
        r = Matrix.Rotation(a, 4, "Z")
        put = lambda b, *q, **o: (bmesh.ops.transform(b, matrix=r, verts=b.verts), m.add(b, *q, **o))
        for y in (-0.28, 0.28):
            put(stick((5.0, y, 10.45), (8.0, y, 4.6), 0.025, sides=3), STEEL)
            put(stick((8.0, y, 4.6), (8.32, y, 3.7), 0.03, sides=4), STEEL)
        seat = box(0, 0, 0, 0.5, 0.56, 0.07)
        bmesh.ops.transform(seat, matrix=Matrix.Translation((8.25, 0, 3.72)) @ Matrix.Rotation(-0.42, 4, "Y"), verts=seat.verts)
        put(seat, (RED, YELLOW, BLUE, GREEN)[i % 4])
        put(box(8.3, 0.27, 3.75, 0.5, 0.05, 0.55), (RED, YELLOW, BLUE, GREEN)[i % 4])
    return m.finish()


def chairs_stand():
    m = Model("fun_chairs_stand")
    m.add(tube(5.2, 0.3, 24, (0, 0, 0.15)), (0.42, 0.4, 0.36))
    m.add(tube(1.6, 0.8, 16, (0, 0, 0.7), tip=1.2), WHITE, 1)
    m.add(tube(0.75, 8.6, 14, (0, 0, 5.0), tip=0.6), CREAM)
    for k in range(3):
        for i in range(30):
            t = i / 30
            a = t * TAU * 2 + k * TAU / 3
            r = 0.8 - 0.13 * t
            bulb(m, (r * math.cos(a), r * math.sin(a), 1.2 + t * 7.6), 0.09, BULBS[k])
    return m.finish()


def car():
    """Car of the roller coaster on its rails: the origin lies between them."""
    m = Model("fun_car")
    w = 0.78
    bm = bmesh.new()
    rows = [(-1.05, 0.5, 0.3, 0.62), (-0.85, 0.7, 0.2, 0.86), (-0.35, w, 0.18, 0.92), (0.3, w, 0.18, 0.98), (0.92, w * 0.95, 0.22, 1.1)]
    rings = [[bm.verts.new((x, y, z)) for x, z in ((-ww * 0.8, lo), (-ww, lo + 0.25), (-ww, hi), (-ww * 0.84, hi), (-ww * 0.8, lo + 0.22), (ww * 0.8, lo + 0.22), (ww * 0.84, hi), (ww, hi), (ww, lo + 0.25), (ww * 0.8, lo))] for y, ww, lo, hi in rows]
    for a, b in zip(rings, rings[1:]):
        for i in range(10):
            bm.faces.new((a[i], a[(i + 1) % 10], b[(i + 1) % 10], b[i]))
    bm.faces.new(rings[0])
    bm.faces.new(rings[-1])
    m.add(bm, WHITE, 1)
    m.add(box(0, -0.9, 0.55, 1.05, 0.24, 0.3, 0.8), WHITE, 1, bevel=0.06)
    for x in (-0.36, 0.36):
        m.add(box(x, 0.32, 0.42, 0.62, 0.62, 0.16), DARK)
        m.add(box(x, 0.68, 0.42, 0.6, 0.16, 1.0, 0.85), DARK, bevel=0.05)
        m.add(stick((x - 0.2, 0.02, 0.88), (x + 0.2, 0.02, 0.88), 0.045), YELLOW)
        m.add(ball(0.1, (x, -1.02, 0.55), (1, 0.5, 1), 8, 5), (1, 0.9, 0.6), v=1)
    m.add(box(0, 0, 0.36, w * 2.06, 1.6, 0.07), GOLD)
    for s in (-1, 1):
        for y in (-0.65, 0.65):
            m.add(tube(0.13, 0.12, 10, (s * 0.55, y, 0.12), "X"), DARK)
            m.add(box(s * 0.62, y, 0.0, 0.1, 0.34, 0.3), STEEL)
    return m.finish()


def gate():
    m = Model("fun_gate")
    for s in (-1, 1):
        x = s * 5.6
        m.add(box(x, 0, 0, 2.2, 2.2, 5.4), CREAM)
        m.add(box(x, 0, 0, 2.4, 2.4, 0.7), WHITE, 1)
        m.add(box(x, 0, 5.3, 2.6, 2.6, 0.28), WHITE, 1)
        cone_stripes(m, (x, 0, 5.6), 1.85, 3.2, 12, skirt=0.5)
        m.add(stick((x, 0, 8.7), (x, 0, 10.2), 0.045), STEEL)
        m.add(hexa([(x, -0.02, 9.55), (x + 1.1, -0.02, 9.8), (x + 1.1, 0.02, 9.8), (x, 0.02, 9.55), (x, -0.02, 10.15), (x + 1.1, -0.02, 9.95), (x + 1.1, 0.02, 9.95), (x, 0.02, 10.15)]), WHITE, 1)
        m.add(box(x, -1.12, 1.3, 1.3, 0.1, 1.5), (0.14, 0.25, 0.3))
        m.add(box(x, -1.32, 1.1, 1.6, 0.5, 0.12), WOOD)
        m.add(box(x, -1.16, 3.4, 1.5, 0.1, 0.8), RED)
        words(m, "TICKET" if s < 0 else "KASSA", x, -1.24, 3.62, 0.42, (0.95, 0.85, 0.6))
    # Arch with the name, a star and lamps
    n = 16
    for i in range(n):
        a, b = math.pi * i / n, math.pi * (i + 1) / n
        pts = lambda t, r: (-4.6 * math.cos(t) * r, 5.0 + 2.1 * math.sin(t) * r)
        q = [pts(a, 1), pts(b, 1), pts(b, 1.42), pts(a, 1.42)]
        m.add(hexa([(x, -0.3, z) for x, z in q] + [(x, 0.3, z) for x, z in q]), WHITE, 1)
        for r in (1.03, 1.39):
            x, z = pts((a + b) / 2, r)
            bulb(m, (x, -0.38, z), 0.12)
            bulb(m, (x, 0.38, z), 0.12)
    m.add(box(0, 0, 4.7, 9.2, 0.4, 1.5), DARK)
    words(m, "BAQYT PARK", 0, -0.24, 5.05, 1.25, (1, 0.72, 0.25), v=1)
    words(m, "BAQYT PARK", 0, 0.24, 5.05, 1.25, (1, 0.72, 0.25), v=1, turn=math.pi)
    star(m, (0, 0, 8.6), 0.95, 0.3)
    return m.finish()


def star(m, at, r, deep, color=(1, 0.68, 0.18), v=1.0):
    x, y, z = at
    bm = bmesh.new()
    ring = [bm.verts.new((x + (r if i % 2 == 0 else r * 0.42) * math.sin(i / 10 * TAU), y, z + (r if i % 2 == 0 else r * 0.42) * math.cos(i / 10 * TAU))) for i in range(10)]
    front, back = bm.verts.new((x, y - deep, z)), bm.verts.new((x, y + deep, z))
    for i in range(10):
        bm.faces.new((ring[i], ring[(i + 1) % 10], front))
        bm.faces.new((ring[(i + 1) % 10], ring[i], back))
    m.add(bm, color, v=v)


def tent():
    """Stall with a striped roof, prizes on shelves and a counter."""
    m = Model("fun_tent")
    m.add(box(0, 0, 0, 3.4, 3.0, 0.12), WOOD)
    m.add(box(0, 1.35, 0.1, 3.2, 0.1, 2.3), CREAM)
    for s in (-1, 1):
        m.add(box(s * 1.6, 0.1, 0.1, 0.1, 2.6, 2.3), CREAM)
        m.add(stick((s * 1.6, -1.35, 0), (s * 1.6, -1.35, 2.5), 0.05), CREAM)
    m.add(box(0, -1.25, 0.1, 3.3, 0.35, 0.95), WHITE, 1)
    for i in range(6):
        m.add(box(-1.35 + i * 0.54, -1.435, 0.12, 0.26, 0.03, 0.9), CREAM)
    m.add(box(0, -1.28, 1.05, 3.5, 0.55, 0.08), WOOD)
    for z in (0.7, 1.35, 1.95):
        m.add(box(0, 1.15, z, 3.0, 0.35, 0.05), WOOD)
        for i in range(8):
            c = rnd.choice((RED, BLUE, YELLOW, PINK, GREEN, (0.4, 0.22, 0.1), (0.75, 0.72, 0.66)))
            x = -1.3 + i * 0.37
            m.add(ball(0.13, (x, 1.1, z + 0.17), u=7, v=5), c, smooth=True)
            m.add(ball(0.085, (x, 1.08, z + 0.35), u=7, v=5), c, smooth=True)
    # Four sides of cloth
    n = 6
    for q in range(4):
        r = Matrix.Rotation(q * math.pi / 2, 4, "Z")
        for i in range(n):
            a, b = -1.9 + 3.8 * i / n, -1.9 + 3.8 * (i + 1) / n
            c, u = (WHITE, 1) if i % 2 else (CREAM, 0)
            top = 0.0
            for pts in ([(a, -1.9, 2.45), (b, -1.9, 2.45), (top, 0, 4.1)], [(a, -1.93, 2.12), ((a + b) / 2, -1.95, 1.98), (b, -1.93, 2.12), (b, -1.9, 2.45), (a, -1.9, 2.45)]):
                m.quad([r @ Vector(p) for p in pts], c, u)
                m.quad([r @ Vector((x * 0.99, y * 0.99, z - 0.03)) for x, y, z in reversed(pts)], c, u)
        for i in range(8):
            p = r @ Vector((-1.75 + i * 0.5, -1.97, 2.42))
            bulb(m, p, 0.07)
    m.add(ball(0.15, (0, 0, 4.15), u=8, v=6), GOLD, v=1)
    return m.finish()


TREE = 26.0


def tree_far():
    """The same tree for the distance: ragged tiers instead of boughs, fewer balls and larger lamps."""
    m = Model("xmas_tree_far")
    reach = lambda z: 0.5 + 7.6 * (1 - (z - 2.4) / (TREE - 2.4)) ** 0.88
    rows = 9
    for k in range(rows):
        z, high = 2.3 + (TREE - 4.6) * k / rows, (TREE - 3) / rows * 1.55
        for i in range(11):  # every tier is a star of folded leaves
            a, b, c = ((i + v + k * 0.4) / 11 * TAU for v in (0, 0.5, 1))
            r = reach(z)
            at = lambda q, w, y: (w * math.cos(q), w * math.sin(q), y)
            shade = 0.8 + 0.4 * ((i * 7 + k * 3) % 5) / 5
            for p in ((at(a, r * 0.78, z), at(b, r * 1.04, z - 0.1 * r), (0, 0, z + high)), (at(b, r * 1.04, z - 0.1 * r), at(c, r * 0.78, z), (0, 0, z + high))):
                bm = bmesh.new()
                bm.faces.new([bm.verts.new(v) for v in p])
                m._paint([m.bm.faces.new([m.bm.verts.new(v.co) for v in f.verts]) for f in bm.faces], (0.026 * shade, 0.125 * shade, 0.046 * shade), 0, 0, False)
                bm.free()
    for i in range(64):
        t = (i + 0.5) / 64
        z, a = 3.0 + (TREE - 5.2) * (1 - math.sqrt(1 - t * 0.985)), i * 2.39996
        r = reach(z) + 0.12
        m.add(ball(0.42 - 0.14 * (z / TREE), (r * math.cos(a), r * math.sin(a), z - 0.3 * reach(z)), u=5, v=4), (RED, GOLD, (0.75, 0.78, 0.82), BLUE)[i % 4], smooth=True, v=0.1)
    for i in range(170):
        t = i / 170
        z, a = 2.4 + (TREE - 3.8) * t ** 0.86, t * TAU * 11
        r = reach(z) * 1.02 + 0.15
        bulb(m, (r * math.cos(a), r * math.sin(a), z - 0.25 * reach(z)), 0.2, BULBS[i % 4])
    star(m, (0, 0, TREE + 1.0), 1.6, 0.42)
    m.add(tube(5.4, 0.6, 14, (0, 0, 0.3)), (0.5, 0.06, 0.05))
    return m.finish()


def tree():
    """Christmas tree of 26 metres: about four hundred boughs with needles, balls, bows, a garland and a star."""
    m = Model("xmas_tree")
    reach = lambda z: 0.5 + 7.6 * (1 - (z - 2.4) / (TREE - 2.4)) ** 0.88
    m.add(tube(0.55, TREE - 3, 9, (0, 0, (TREE - 3) / 2), tip=0.08), (0.12, 0.065, 0.03))
    m.add(tube(5.6, TREE - 4.0, 18, (0, 0, 2.6 + (TREE - 4.0) / 2), tip=0.1), (0.008, 0.03, 0.014))
    rows = 25
    for k in range(rows):
        t = k / (rows - 1)
        z, n = 2.6 + (TREE - 3.4) * (t ** 0.94), max(6, round(21 * (1 - t * 0.78)))
        for i in range(n):
            a = (i + (k % 2) * 0.5 + 0.25 * rnd.random()) / n * TAU
            long = reach(z) * (0.92 + 0.16 * rnd.random())
            drop, d = 0.3 * long + 0.1, Vector((math.cos(a), math.sin(a), 0))
            side = Vector((-d.y, d.x, 0))
            root, tip = Vector((0, 0, z)) + d * long * 0.45, Vector((0, 0, z - drop)) + d * long
            shade = 0.75 + 0.5 * rnd.random()
            # Middle twig and three pairs of fingers that get shorter outwards
            m.add(stick(root, tip + Vector((0, 0, 0.12)), 0.28 * (1 - 0.6 * t) + 0.05, 0.03, 3), (0.02 * shade, 0.1 * shade, 0.038 * shade), smooth=True)
            for j in range(3):
                b = root.lerp(tip, 0.3 + 0.25 * j)
                spread = long * (0.24 - 0.045 * j) + 0.12
                for s in (-1, 1):
                    m.add(stick(b, b + side * s * spread + d * spread * 0.75 + Vector((0, 0, -0.18 * spread)), 0.2 * (1 - 0.6 * t) + 0.04, 0.015, 3), (0.028 * shade, 0.135 * shade, 0.05 * shade), smooth=True)
    for i in range(150):  # balls
        t = (i + 0.5) / 150
        z = 3.0 + (TREE - 5.2) * (1 - math.sqrt(1 - t * 0.985))
        a = i * 2.39996
        r = reach(z) * 1.0 + 0.12
        size = 0.36 - 0.14 * (z / TREE)
        c = (RED, GOLD, (0.75, 0.78, 0.82), BLUE, RED, GOLD, VIOLET)[i % 7]
        at = Vector((r * math.cos(a), r * math.sin(a), z - 0.34 * reach(z) - 0.1))
        m.add(ball(size, at, u=9, v=6), c, smooth=True, v=0.1)
        m.add(tube(0.07, 0.12, 5, at + Vector((0, 0, size + 0.03))), GOLD)
    for i in range(520):  # garland in nine turns
        t = i / 520
        z = 2.4 + (TREE - 3.8) * t ** 0.86
        a = t * TAU * 11
        r = reach(z) * 1.02 + 0.1
        bulb(m, (r * math.cos(a), r * math.sin(a), z - 0.27 * reach(z) + 0.05 * math.sin(i * 1.3)), 0.12, BULBS[i % 4])
    star(m, (0, 0, TREE + 1.0), 1.6, 0.42)
    # Podium, gifts and a low fence
    m.add(tube(5.4, 0.5, 24, (0, 0, 0.25)), (0.5, 0.06, 0.05))
    m.add(tube(5.5, 0.1, 24, (0, 0, 0.55)), GOLD)
    m.add(tube(1.7, 1.6, 12, (0, 0, 1.2), tip=1.2), RED)
    for i in range(22):
        a, r, s = i / 22 * TAU, 3.4 + 1.3 * rnd.random(), 0.55 + 0.6 * rnd.random()
        x, y, c, k = r * math.cos(a), r * math.sin(a), rnd.choice((RED, BLUE, GREEN, VIOLET, (0.8, 0.78, 0.72), YELLOW)), rnd.choice((GOLD, (0.85, 0.85, 0.85)))
        m.add(box(x, y, 0.6, s, s, s * 0.8), c)
        m.add(box(x, y, 0.59, s * 0.18, s * 1.04, s * 0.83), k)
        m.add(box(x, y, 0.59, s * 1.04, s * 0.18, s * 0.83), k)
        for q in (-1, 1):
            m.add(ball(s * 0.16, (x + q * s * 0.15, y, 0.62 + s * 0.88), (1.3, 0.6, 0.8), 6, 4), k)
    for i in range(32):
        a = i / 32 * TAU
        m.add(stick((6.3 * math.cos(a), 6.3 * math.sin(a), 0), (6.3 * math.cos(a), 6.3 * math.sin(a), 0.95), 0.06, sides=5), (0.85, 0.85, 0.85))
        b = (i + 1) / 32 * TAU
        m.add(stick((6.3 * math.cos(a), 6.3 * math.sin(a), 0.8), (6.3 * math.cos(b), 6.3 * math.sin(b), 0.8), 0.045, sides=4), RED)
    return m.finish()


def strings():
    """Ten poles around the tree with lamps on ropes up to its top."""
    m = Model("xmas_lights")
    for i in range(10):
        a = (i + 0.5) / 10 * TAU
        x, y = 12.6 * math.cos(a), 12.6 * math.sin(a)
        m.add(stick((x, y, 0), (x, y, 5.2), 0.09, 0.06, 6), DARK)
        m.add(ball(0.22, (x, y, 5.35), u=8, v=6), (1, 0.85, 0.6), v=1)
        top, low = Vector((0.6 * math.cos(a), 0.6 * math.sin(a), 22.5)), Vector((x, y, 5.2))
        last = None
        for k in range(23):
            t = k / 22
            p = top.lerp(low, t) - Vector((0, 0, 2.6 * 4 * t * (1 - t)))
            if last is not None:
                m.add(stick(last, p, 0.018, sides=3), DARK)
            bulb(m, p - Vector((0, 0, 0.12)), 0.11, (1, 0.72, 0.35), 1)
            last = p
        b = (i + 1.5) / 10 * TAU
        q = Vector((12.6 * math.cos(b), 12.6 * math.sin(b), 5.2))
        for k in range(1, 10):
            t = k / 10
            bulb(m, low.lerp(q, t) - Vector((0, 0, 0.9 * 4 * t * (1 - t))), 0.11, BULBS[k % 4])
    return m.finish()


def stall():
    """Wooden house of a Christmas market."""
    m = Model("xmas_stall")
    m.add(box(0, 0, 0, 3.8, 2.8, 0.14), WOOD)
    for i in range(7):
        c = tuple(v * (0.85 + 0.35 * rnd.random()) for v in WOOD)
        m.add(box(0, 1.25, 0.14 + i * 0.34, 3.5, 0.1, 0.32), c)
        for s in (-1, 1):
            m.add(box(s * 1.72, 0, 0.14 + i * 0.34, 0.1, 2.5, 0.32), c)
        if i < 3:
            m.add(box(0, -1.25, 0.14 + i * 0.34, 3.5, 0.1, 0.32), c)
    m.add(box(0, -1.35, 1.14, 3.7, 0.65, 0.08), (0.45, 0.27, 0.13))
    for i in range(14):
        x, c = -1.6 + i * 0.245, rnd.choice((RED, GOLD, GREEN, CREAM, (0.36, 0.17, 0.07), BLUE))
        m.add(ball(0.09, (x, -1.42 + 0.14 * (i % 2), 1.3), u=7, v=5), c, smooth=True)
    m.add(box(0, 1.1, 1.5, 3.2, 0.3, 0.05), (0.45, 0.27, 0.13))
    for i in range(8):
        m.add(box(-1.4 + i * 0.4, 1.08, 1.55, 0.24, 0.22, 0.2 + 0.18 * rnd.random()), rnd.choice((RED, GOLD, GREEN, CREAM, BLUE)))
    # Gable roof of boards
    for s in (-1, 1):
        for i in range(6):
            t0, t1 = i / 6, (i + 1) / 6 + 0.04
            y0, y1, z0, z1 = s * 1.75 * (1 - t0), s * 1.75 * (1 - min(1, t1)), 2.4 + 1.15 * t0, 2.4 + 1.15 * min(1, t1)
            m.add(hexa([(-2.1, y0, z0), (2.1, y0, z0), (2.1, y1, z1), (-2.1, y1, z1), (-2.1, y0, z0 + 0.1), (2.1, y0, z0 + 0.1), (2.1, y1, z1 + 0.05), (-2.1, y1, z1 + 0.05)]), WHITE, 1)
        for i in range(12):
            bulb(m, (-2.0 + i * 0.364, s * 1.8, 2.34 - 0.1 * (i % 2)), 0.075)
    for s in (-1, 1):
        m.add(hexa([(s * 1.72, -1.3, 2.4), (s * 1.72, 1.3, 2.4), (s * 1.78, 1.3, 2.4), (s * 1.78, -1.3, 2.4), (s * 1.72, -0.05, 3.4), (s * 1.72, 0.05, 3.4), (s * 1.78, 0.05, 3.4), (s * 1.78, -0.05, 3.4)]), WOOD)
    m.add(box(0, -1.62, 2.45, 2.0, 0.08, 0.42), RED)
    words(m, "SHAI", 0, -1.69, 2.54, 0.36, (1, 0.8, 0.4), v=1)
    bulb(m, (0, -0.4, 2.2), 0.13, (1, 0.8, 0.5), 1)
    return m.finish()


def snowman():
    m = Model("xmas_snowman")
    snow = (0.82, 0.86, 0.92)
    for r, z in ((0.62, 0.52), (0.46, 1.32), (0.31, 1.92)):
        m.add(ball(r, (0, 0, z), u=14, v=10), snow, smooth=True)
    m.add(stick((0, -0.28, 1.94), (0, -0.66, 1.9), 0.06, 0.005, 7), (0.9, 0.25, 0.02))
    for x in (-0.1, 0.1):
        m.add(ball(0.04, (x, -0.285, 2.02), u=6, v=4), BLACK)
    for z in (1.15, 1.35, 1.55):
        m.add(ball(0.045, (0, -0.455 + abs(z - 1.35) * 0.2, z), u=6, v=4), BLACK)
    for i in range(5):
        a = (i - 2) * 0.33
        m.add(ball(0.022, (0.16 * math.sin(a), -0.295, 1.83 - 0.03 * math.cos(a)), u=5, v=4), BLACK)
    m.add(tube(0.33, 0.13, 12, (0, 0, 1.66)), RED)
    m.add(box(0.16, -0.38, 1.16, 0.15, 0.08, 0.48), RED)
    m.add(tube(0.4, 0.05, 14, (0, 0, 2.17)), DARK)
    m.add(tube(0.25, 0.42, 14, (0, 0, 2.38)), DARK)
    m.add(tube(0.256, 0.08, 14, (0, 0, 2.24)), RED)
    for s in (-1, 1):
        m.add(stick((s * 0.4, 0, 1.45), (s * 0.95, -0.1, 1.8), 0.035, 0.02, 5), WOOD)
        for a in (0.3, 1.0):
            m.add(stick((s * 0.86, -0.08, 1.74), (s * (0.86 + 0.2 * math.cos(a)), -0.1, 1.74 + 0.22 * math.sin(a)), 0.02, 0.012, 4), WOOD)
    return m.finish()


def deer():
    """Figure of light."""
    m = Model("xmas_deer")
    bars = [((0, -0.7, 1.3), (0, 0.7, 1.25)), ((0, -0.7, 1.3), (0, -1.0, 2.0)), ((0, -1.0, 2.0), (0, -1.4, 1.9)), ((0, -0.7, 1.0), (0, 0.7, 0.95)), ((0, -0.7, 1.3), (0, -0.7, 1.0)), ((0, 0.7, 1.25), (0, 0.7, 0.95)), ((0, 0.7, 1.25), (0, 0.9, 1.4))]
    for s in (-1, 1):
        bars += [((0, -0.65, 1.0), (s * 0.18, -0.75, 0)), ((0, 0.65, 0.95), (s * 0.18, 0.75, 0)), ((0, -1.0, 2.0), (s * 0.35, -0.95, 2.5)), ((s * 0.35, -0.95, 2.5), (s * 0.3, -1.1, 2.95)), ((s * 0.35, -0.95, 2.5), (s * 0.68, -0.85, 2.8)), ((s * 0.2, -0.97, 2.25), (s * 0.42, -1.2, 2.45))]
    for a, b in bars:
        a, b = Vector(a), Vector(b)
        m.add(stick(a, b, 0.045, sides=5), (1, 0.75, 0.4), v=1)
        for i in range(max(2, round((b - a).length / 0.16))):
            bulb(m, a.lerp(b, i / max(1, round((b - a).length / 0.16) - 1)), 0.075, (1, 0.8, 0.5), 1)
    bulb(m, (0, -1.44, 1.9), 0.11, (1, 0.05, 0.03), 1)
    return m.finish()


def arch():
    """Entrance of the square."""
    m = Model("xmas_arch")
    n = 26
    for y in (-0.5, 0.5):
        last = None
        for i in range(n + 1):
            a = math.pi * i / n
            p = Vector((-5.2 * math.cos(a), y, 6.4 * math.sin(a)))
            if last is not None:
                m.add(stick(last, p, 0.09, sides=6), GREEN)
                for k in range(3):
                    bulb(m, last.lerp(p, k / 3) + Vector((0, math.copysign(0.12, y), 0)), 0.1, BULBS[(i + k) % 4])
                if i % 2:
                    m.add(stick((p.x, -0.5, p.z), (p.x, 0.5, p.z), 0.05), GREEN)
            last = p
    m.add(box(0, 0, 4.5, 7.4, 0.3, 1.5), (0.35, 0.03, 0.03))
    for turn, y in ((0, -0.2), (math.pi, 0.2)):
        words(m, "JA\u00d1A JYL", 0, y, 4.85, 1.3, (1, 0.76, 0.34), v=1, turn=turn)
    star(m, (0, 0, 7.1), 0.8, 0.25)
    return m.finish()


models = [wheel(), wheel_stand(), cabin(), carousel(), horse(), ship(), ship_stand(), chairs(), chairs_stand(), car(), gate(), tent(), tree(), tree_far(), strings(), stall(), snowman(), deer(), arch()]
for o in models:
    print(f"{o.name:20} {len(o.data.polygons):6} triangles")
target = os.path.abspath(os.path.join(ROOT, "public", "models", "fun.glb"))
bpy.ops.export_scene.gltf(filepath=target, export_format="GLB", export_yup=True, export_vertex_color="ACTIVE", export_materials="NONE", export_texcoords=True, export_normals=True, export_animations=False, export_skins=False)
pack(target)
print("saved", os.path.getsize(target) // 1024, "KB")


def pictures(out):
    os.makedirs(out, exist_ok=True)
    scene = bpy.context.scene
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.rotation_euler, sun.data.energy = (0.75, 0.2, 0.6), 3.2
    scene.collection.objects.link(sun)
    scene.world = bpy.data.worlds.new("sky")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.5, 0.66, 0.88, 1)
    camera = scene.camera = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
    camera.data.lens = 60
    scene.collection.objects.link(camera)
    scene.render.engine, scene.cycles.samples, scene.cycles.max_bounces = "CYCLES", 10, 3
    scene.view_settings.view_transform = "Standard"
    scene.render.resolution_x = scene.render.resolution_y = 420
    for o in models:
        o.hide_render = True
    for o in models:
        o.hide_render = False
        corners = [Vector(c) for c in o.bound_box]
        aim, size = sum(corners, Vector()) / 8, o.dimensions.length
        camera.location = aim + Vector((0.6, -1, 0.35)).normalized() * size * 1.75
        camera.rotation_euler = (aim - camera.location).to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = os.path.join(out, o.name + ".png")
        bpy.ops.render.render(write_still=True)
        o.hide_render = True


if __name__ == "__main__" and len(sys.argv) > 1:
    pictures(os.path.abspath(sys.argv[1]))
