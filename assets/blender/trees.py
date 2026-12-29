"""Trees of CityMind for the near view. Height is about 9.4 m, the same as the simple trees of components/scene/trees.ts. UV v is 1 on leaves."""
import math
import random

import bmesh
from mathutils import Matrix, Vector, noise

from kit import Model, tube

BARK, LEAF, DEEP, LIGHT = (0.115, 0.065, 0.036), (0.075, 0.24, 0.055), (0.03, 0.11, 0.03), (0.16, 0.36, 0.085)


def mix(a, b, t):
    t = max(0, min(1, t))
    return tuple(p + (q - p) * t for p, q in zip(a, b))


def limb(m, a, b, r0, r1, color=BARK, sides=6):
    a, b = Vector(a), Vector(b)
    d = b - a
    part = tube(r0, d.length, sides, (0, 0, 0), tip=r1)
    bmesh.ops.transform(part, matrix=Matrix.Translation((a + b) / 2) @ d.to_track_quat("Z", "Y").to_matrix().to_4x4(), verts=part.verts)
    m.add(part, color, smooth=True)


def crown(m, blobs, low, high, rough=0.24, seed=0):
    """Leaf clusters: uneven balls, without the faces that are hidden inside a neighbour. Colour goes from deep green below to light green above."""
    for i, (x, y, z, r, flat) in enumerate(blobs):
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1)
        at = Vector((x, y, z))
        for v in bm.verts:
            n = v.co.normalized()
            bump = noise.noise(n * 1.9 + Vector((seed * 7 + i * 3.1, 0, 0))) * rough + noise.noise(n * 4.3 + Vector((i, seed, 5))) * rough * 0.8
            v.co = at + Vector((n.x, n.y, n.z * flat)) * r * (1 + bump)
        others = [(Vector((a, b, c)), q * 0.74) for j, (a, b, c, q, _) in enumerate(blobs) if j != i]
        gone = [f for f in bm.faces if any((f.calc_center_median() - o).length < q for o, q in others)]
        bmesh.ops.delete(bm, geom=gone, context="FACES")
        # One face after another, because each has its own shade
        verts = {v: m.bm.verts.new(v.co) for v in bm.verts}
        for f in bm.faces:
            c = f.calc_center_median()
            up = (c.z - low) / (high - low)
            shade = up * 0.62 + f.normal.z * 0.24 + 0.1 + noise.noise(c * 1.4 + Vector((seed, 0, 0))) * 0.3
            color = mix(DEEP, LEAF, shade * 2) if shade < 0.5 else mix(LEAF, LIGHT, shade * 2 - 1)
            m._paint([m.bm.faces.new([verts[v] for v in f.verts])], color, 0, 1, False)
        bm.free()


def linden():
    m = Model("tree_linden")
    limb(m, (0, 0, -0.2), (0.05, 0, 1.7), 0.34, 0.2, sides=8)
    limb(m, (0.05, 0, 1.6), (0, 0.05, 4.6), 0.2, 0.1)
    for a, z, r in ((0.4, 2.0, 1.5), (2.5, 2.3, 1.6), (4.4, 2.1, 1.4)):
        limb(m, (0.03, 0, z), (math.cos(a) * r, math.sin(a) * r, z + 1.7), 0.11, 0.05, sides=5)
    crown(m, [(0, 0, 5.3, 2.15, 0.95), (1.65, 0.45, 4.6, 1.55, 0.9), (-1.3, 1.25, 4.8, 1.6, 0.9), (-0.85, -1.5, 4.5, 1.55, 0.9), (0.95, -1.2, 6.3, 1.5, 0.95), (-0.95, 0.2, 6.9, 1.7, 0.95), (0.75, 0.85, 7.1, 1.55, 0.95), (0, 0, 8.2, 1.35, 0.9)], 2.9, 9.2, seed=1)
    return m.finish()


def birch():
    m = Model("tree_birch")
    white = (0.62, 0.61, 0.57)
    limb(m, (0, 0, -0.2), (0.12, 0, 3.0), 0.2, 0.15, white, 8)
    limb(m, (0.12, 0, 2.9), (0.0, 0.1, 6.6), 0.15, 0.06, white)
    rng = random.Random(3)
    for i in range(9):
        a, z = rng.random() * 6.28, 0.35 + i * 0.36
        r = 0.2 - z * 0.016
        m.add(tube(0.045, 0.05, 5, (0.04 * z + math.cos(a) * (r - 0.02), math.sin(a) * (r - 0.02), z)), (0.02, 0.02, 0.02))
    for a, z in ((1.0, 2.9), (3.2, 3.4), (5.1, 3.1)):
        limb(m, (0.1, 0, z), (math.cos(a) * 1.2, math.sin(a) * 1.2, z + 1.5), 0.06, 0.03, white, 5)
    crown(m, [(0, 0, 5.3, 1.55, 1.2), (0.95, 0.5, 4.5, 1.1, 1.15), (-0.95, 0.55, 4.7, 1.1, 1.15), (-0.1, -1.0, 4.4, 1.1, 1.2), (0.35, -0.2, 6.9, 1.35, 1.2), (-0.4, 0.3, 7.6, 1.15, 1.25), (0.05, 0, 8.6, 0.9, 1.35)], 3.0, 9.9, 0.34, 2)
    return m.finish()


def poplar():
    m = Model("tree_poplar")
    limb(m, (0, 0, -0.2), (0, 0, 2.2), 0.27, 0.2, sides=8)
    limb(m, (0, 0, 2.1), (0, 0, 8.0), 0.2, 0.06)
    crown(m, [(0, 0, 3.2, 1.15, 1.5), (0.25, 0.2, 4.6, 1.32, 1.5), (-0.25, -0.15, 6.0, 1.36, 1.5), (0.2, -0.15, 7.4, 1.26, 1.5), (-0.1, 0.15, 8.8, 1.08, 1.5), (0.05, 0, 10.2, 0.82, 1.7)], 1.6, 12, 0.3, 4)
    return m.finish()


def spruce():
    m = Model("tree_spruce")
    limb(m, (0, 0, -0.2), (0, 0, 9.0), 0.24, 0.04)
    rng, tiers = random.Random(5), 8
    for t in range(tiers):
        z, r = 1.2 + t * 1.02, 2.15 * (1 - t / (tiers + 0.6)) ** 0.9
        n = 11 if t < 4 else 9
        top = m.bm.verts.new((0, 0, z + 1.75))
        turn = rng.random()
        ring = []
        for i in range(n * 2):
            # Points of branches hang lower than the gaps between them
            tip = i % 2 == 0
            a, q = (i / 2 + turn) / n * 2 * math.pi, r * ((0.92 + rng.random() * 0.2) if tip else 0.62)
            ring.append(m.bm.verts.new((math.cos(a) * q, math.sin(a) * q, z - (0.32 if tip else -0.18) + rng.random() * 0.12)))
        middle = m.bm.verts.new((0, 0, z + 0.4))
        for i in range(n * 2):
            a, b = ring[i], ring[(i + 1) % (n * 2)]
            shade = 0.22 + 0.5 * t / tiers + rng.random() * 0.22
            m._paint([m.bm.faces.new((a, b, top))], mix((0.012, 0.06, 0.03), (0.05, 0.19, 0.08), shade), 0, 1, False)
            m._paint([m.bm.faces.new((b, a, middle))], (0.01, 0.035, 0.018), 0, 1, False)
    return m.finish()


def shrub():
    """Dry steppe bush for the sand around the city."""
    m = Model("tree_shrub")
    rng = random.Random(8)
    for i in range(24):
        a, lean = i / 24 * 6.283 + rng.random() * 0.3, 0.2 + rng.random() * 0.75
        base, tip = Vector((math.cos(a) * 0.12, math.sin(a) * 0.12, -0.1)), Vector((math.cos(a) * lean, math.sin(a) * lean, 0.5 + rng.random() * 0.5))
        side = Vector((-math.sin(a), math.cos(a), 0)) * 0.075
        color = mix((0.2, 0.2, 0.075), (0.36, 0.31, 0.13), rng.random())
        mid = (base + tip) / 2 + Vector((0, 0, 0.18))
        for q in ((base, mid + side, tip), (base, tip, mid - side)):
            for flip in (1, -1):
                m._paint([m.bm.faces.new([m.bm.verts.new(p) for p in q[::flip]])], color, 0, 1, False)
    return m.finish()


def trees():
    return [linden(), birch(), poplar(), spruce(), shrub()]
