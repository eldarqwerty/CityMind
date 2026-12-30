"""Birds, fish and anglers of CityMind.

python assets/blender/animals.py            writes public/models/animals.glb
python assets/blender/animals.py folder     also renders every model into the folder

Everything looks along -Y, sizes are metres. Codes as in street.py: u above 0.5 takes the colour of the instance.
For birds v means: 0.5 wing in flight, 0.75 leg that stays still while the bird pecks. Anglers use the codes of people.py.
"""
import math
import os
import sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..")
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import bmesh
from mathutils import Matrix, Vector

from kit import BLACK, CHROME, WHITE, Model, ball, box, hexa, loft, painted, stick, tube
from pack import pack
from people import person


# Colours are linear
BIRDS = {
    # length, half of the wingspan, chord of the wing, beak length and thickness, colours
    "gull": dict(size=1.0, span=0.68, chord=0.16, beak=(0.07, 0.013), head=(0.86, 0.87, 0.86), body=(0.86, 0.87, 0.86), back=(0.4, 0.45, 0.5), tip=(0.03, 0.03, 0.035), tail=(0.86, 0.87, 0.86), bill=(0.8, 0.42, 0.03), leg=(0.75, 0.36, 0.08), eye=BLACK),
    "pigeon": dict(size=0.68, span=0.35, chord=0.13, beak=(0.032, 0.009), head=(0.09, 0.11, 0.16), body=(0.24, 0.27, 0.33), back=(0.33, 0.37, 0.44), tip=(0.08, 0.09, 0.12), tail=(0.1, 0.12, 0.16), bill=(0.12, 0.11, 0.11), leg=(0.55, 0.1, 0.09), eye=(0.8, 0.2, 0.02)),
    "crow": dict(size=0.95, span=0.5, chord=0.19, beak=(0.075, 0.018), head=(0.016, 0.017, 0.022), body=(0.27, 0.26, 0.25), back=(0.02, 0.021, 0.028), tip=(0.014, 0.014, 0.02), tail=(0.016, 0.017, 0.022), bill=(0.012, 0.012, 0.013), leg=(0.015, 0.015, 0.016), eye=BLACK),
}


def coat(kind, c, y, throat):
    """Colour of the body at a place along it: head, neck and the rest."""
    if y < throat:
        return c["head"]
    if kind == "pigeon" and y < throat + 0.06:
        return (0.035, 0.17, 0.11) if y < throat + 0.03 else (0.17, 0.06, 0.2)
    if kind == "crow" and y < throat + 0.035:
        return c["head"]
    return c["body"]


def flying(kind):
    c = BIRDS[kind]
    m, k = Model("bird_" + kind), c["size"]
    s = lambda rows: [(y * k, w * k, z * k, h * k) for y, w, z, h in rows]
    painted(m, loft(s([(-0.262, 0.012, 0.0, 0.012), (-0.245, 0.03, 0.006, 0.03), (-0.21, 0.038, 0.01, 0.038), (-0.165, 0.034, 0.004, 0.036), (-0.1, 0.055, -0.004, 0.054), (-0.02, 0.066, -0.006, 0.062), (0.07, 0.054, -0.002, 0.046), (0.15, 0.03, 0.002, 0.022), (0.2, 0.02, 0.004, 0.01)])),
            lambda p, n: coat(kind, c, p.y / k, -0.165), smooth=True)
    tail = [(-0.022, 0.13), (0.022, 0.13), (0.062, 0.3), (-0.062, 0.3)]
    m.add(hexa([(x * k, y * k, -0.004 * k) for x, y in tail] + [(x * k, y * k, 0.006 * k) for x, y in tail]), c["tail"])
    if kind == "pigeon":
        m.add(box(0, 0.285 * k, -0.005 * k, 0.115 * k, 0.03 * k, 0.013 * k), c["tip"])
    long, thick = c["beak"]
    m.add(stick((0, -0.25 * k, 0.004 * k), (0, -0.25 * k - long, -0.006 * k), thick, 0.003, 6), c["bill"])
    for x in (-1, 1):
        m.add(ball(0.008 * k, (x * 0.033 * k, -0.225 * k, 0.018 * k), u=6, v=4), c["eye"])
        # Wing: front edge, back edge and thickness at four places from the shoulder to the tip
        q, w = c["span"], c["chord"]
        rows = [(0.03 * k, -0.1 * k, w, 0.014), (q * 0.42, -0.13 * k, w * 0.96, 0.01), (q * 0.72, -0.075 * k, w * 0.74, 0.007), (q, 0.07 * k, w * (0.18 if kind != "crow" else 0.42), 0.004)]
        for i, ((x0, y0, w0, t0), (x1, y1, w1, t1)) in enumerate(zip(rows, rows[1:])):
            low = [(x * x0, y0, 0.018 * k), (x * x1, y1, 0.018 * k), (x * x1, y1 + w1, 0.018 * k), (x * x0, y0 + w0, 0.018 * k)]
            thick = [t0, t1, t1 * 0.4, t0 * 0.4]
            part = hexa(low + [(a, b, z + t) for (a, b, z), t in zip(low, thick)])
            dark = c["tip"] if i == 2 or kind == "crow" else c["back"]
            painted(m, part, lambda p, n, dark=dark, i=i: dark if n.z > -0.3 or i == 2 else tuple(0.5 * (a + b) for a, b in zip(c["body"], c["back"])), v=0.5)
        if kind == "pigeon":
            for y in (0.0, 0.035):  # two dark bars
                m.add(hexa([(x * 0.05, y - 0.01, 0.03), (x * 0.18, y - 0.012, 0.027), (x * 0.18, y + 0.002, 0.027), (x * 0.05, y + 0.006, 0.03), (x * 0.05, y - 0.01, 0.032), (x * 0.18, y - 0.012, 0.029), (x * 0.18, y + 0.002, 0.029), (x * 0.05, y + 0.006, 0.032)]), c["tip"], v=0.5)
        if kind == "crow":  # separate feathers at the tip
            for i in range(4):
                a = 0.25 + i * 0.27
                x0, y0 = q * 0.97, 0.075 * k + i * w * 0.11
                m.add(stick((x * x0, y0, 0.02), (x * (x0 + 0.1 * math.cos(a)), y0 + 0.1 * math.sin(a), 0.02), 0.009, 0.003, 4), c["tip"], v=0.5)
    return m.finish()


def standing(kind):
    c = BIRDS[kind]
    m, k = Model("bird_" + kind + "_sit"), c["size"]
    slim = {"gull": 1.0, "pigeon": 1.12, "crow": 1.04}[kind]
    s = lambda rows: [(y * k, w * k * slim, z * k, h * k * slim) for y, w, z, h in rows]
    painted(m, loft(s([(-0.15, 0.02, 0.27, 0.03), (-0.13, 0.046, 0.25, 0.055), (-0.08, 0.064, 0.222, 0.072), (0.0, 0.07, 0.195, 0.07), (0.08, 0.052, 0.172, 0.05), (0.15, 0.028, 0.155, 0.025), (0.19, 0.018, 0.148, 0.01)])),
            lambda p, n: coat(kind, c, p.y / k, -0.14), smooth=True)
    neck = c["head"] if kind != "pigeon" else (0.035, 0.17, 0.11)
    m.add(stick((0, -0.1 * k, 0.25 * k), (0, -0.142 * k, 0.33 * k), 0.046 * k * slim, 0.034 * k, 9), neck, smooth=True)
    m.add(ball(0.041 * k, (0, -0.152 * k, 0.345 * k), (0.92, 1.12, 0.98), 10, 7), c["head"], smooth=True)
    long, thick = c["beak"]
    m.add(stick((0, -0.185 * k, 0.343 * k), (0, -0.185 * k - long, 0.33 * k), thick, 0.003, 6), c["bill"])
    tail = [(-0.026, 0.14), (0.026, 0.14), (0.038, 0.3), (-0.038, 0.3)]
    m.add(hexa([(x * k, y * k, (0.18 - y * 0.24) * k) for x, y in tail] + [(x * k, y * k, (0.19 - y * 0.24) * k) for x, y in tail]), c["tail"])
    for x in (-1, 1):
        m.add(ball(0.0085 * k, (x * 0.034 * k, -0.168 * k, 0.355 * k), u=6, v=4), c["eye"])
        # The folded wing lies on the side and ends over the tail
        wing = loft([(y * k, w * k, 0, h * k) for y, w, h in ((-0.1, 0.006, 0.02), (-0.07, 0.016, 0.046), (0.02, 0.018, 0.052), (0.12, 0.013, 0.03), (0.21, 0.007, 0.012), (0.27, 0.003, 0.004))], 8)
        bmesh.ops.transform(wing, matrix=Matrix.Translation((x * 0.058 * k * slim, 0, 0.215 * k)) @ Matrix.Rotation(-0.2, 4, "X") @ Matrix.Rotation(x * 0.12, 4, "Z"), verts=wing.verts)
        painted(m, wing, lambda p, n: c["tip"] if p.y > 0.13 * k or (kind == "pigeon" and 0.05 < p.y / k < 0.09) else c["back"], smooth=True)
        m.add(stick((x * 0.026 * k, 0.0, 0.0), (x * 0.026 * k, 0.012 * k, 0.15 * k), 0.0065 * k, 0.009 * k, 5), c["leg"], v=0.75)
        for a in (-0.45, 0, 0.45):
            m.add(stick((x * 0.026 * k, 0.004, 0.005), (x * 0.026 * k + 0.045 * k * math.sin(a), -0.045 * k * math.cos(a), 0.004), 0.005 * k, 0.003, 4), c["leg"], v=0.75)
    return m.finish()


def fish(name, deep, back, side, belly, fin):
    """Half a metre long. The middle of the body is at the origin."""
    m = Model(name)
    d = deep
    painted(m, loft([(-0.25, 0.008, -0.004, 0.01), (-0.225, 0.024, 0.0, 0.026 + 0.1 * (d - 0.06)), (-0.16, 0.038, 0.0, d * 0.78), (-0.07, 0.042, 0.0, d), (0.03, 0.035, 0.0, d * 0.86), (0.12, 0.02, 0.0, d * 0.5), (0.19, 0.009, 0.0, 0.02), (0.21, 0.005, 0.0, 0.018)], 12),
            lambda p, n: back if n.z > 0.62 else belly if n.z < -0.5 else side, smooth=True)
    flat = lambda points, t=0.003: hexa([(-t, y, z) for y, z in points] + [(t, y, z) for y, z in points])
    m.add(flat([(0.19, 0.016), (0.31, 0.095), (0.262, 0.0), (0.2, -0.002)]), fin)
    m.add(flat([(0.19, -0.016), (0.31, -0.09), (0.262, 0.0), (0.2, 0.002)]), fin)
    m.add(flat([(-0.09, d * 0.95), (-0.05, d + 0.055), (0.07, d + 0.012), (0.09, d * 0.6)]), fin)
    m.add(flat([(0.08, -d * 0.58), (0.1, -d * 0.6 - 0.05), (0.14, -d * 0.35 - 0.02), (0.15, -d * 0.32)]), fin)
    for x in (-1, 1):
        m.add(hexa([(x * 0.032, -0.14, -0.03), (x * 0.075, -0.07, -0.055), (x * 0.07, -0.05, -0.05), (x * 0.034, -0.11, -0.03), (x * 0.032, -0.14, -0.026), (x * 0.075, -0.07, -0.051), (x * 0.07, -0.05, -0.046), (x * 0.034, -0.11, -0.026)]), fin)
        m.add(ball(0.0105, (x * 0.026, -0.208, 0.011), (0.6, 1, 1), 7, 5), (0.75, 0.6, 0.2))
        m.add(ball(0.006, (x * 0.0305, -0.209, 0.011), (0.6, 1, 1), 6, 4), BLACK)
        m.add(stick((x * 0.0385, -0.158, 0.022), (x * 0.0375, -0.15, -0.03), 0.003, 0.003, 4), tuple(v * 0.4 for v in side))  # gill
    return m.finish()


def species(name, long, deep, tail, color, fin, snout=0.0, barbels=False, scutes=None, dorsal=(-0.09, 0.09), fork=0.0):
    """Fish with its own proportions. long: 1 is half a metre. color(y, up) gives the skin: y from -0.25 to 0.2, up from -1 to 1."""
    m, d = Model(name), deep
    rows = [(-0.25 - snout, 0.006 + 0.3 * snout * 0.03, -0.004, 0.009), (-0.225, 0.026, 0.0, 0.026 + 0.1 * (d - 0.06)), (-0.19, 0.034, 0.0, d * 0.62), (-0.15, 0.039, 0.0, d * 0.84), (-0.09, 0.043, 0.0, d), (-0.02, 0.041, 0.0, d * 0.97), (0.05, 0.033, 0.0, d * 0.8), (0.11, 0.022, 0.0, d * 0.54), (0.16, 0.013, 0.0, d * 0.33), (0.2, 0.007, 0.0, d * 0.26)]
    # More rings than the shape needs, so the pattern of the skin has small pieces
    rows = [tuple(a + (b - a) * i / 4 for a, b in zip(p, q)) for p, q in zip(rows, rows[1:]) for i in range(4)] + rows[-1:]
    bm = loft([(y * long, w, z, h) for y, w, z, h in rows], 18)
    painted(m, bm, lambda p, n: color(p.y / long, n.z), smooth=True)
    flat = lambda points, c, t=0.0028: m.add(hexa([(-t, y * long, z) for y, z in points] + [(t, y * long, z) for y, z in points]), c)
    # Tail with two lobes, a sturgeon has a long upper one
    flat([(0.185, d * 0.22), (0.31 + fork, tail * (1 + 6 * fork)), (0.262, 0.004), (0.19, -0.002)], fin)
    flat([(0.185, -d * 0.22), (0.3 - fork, -tail), (0.262, -0.004 + 0.02 * fork), (0.19, 0.002)], fin)
    y0, y1 = dorsal
    flat([(y0, d * 0.9), (y0 + 0.035, d + 0.055), (y1 - 0.03, d + 0.02), (y1, d * 0.6)], fin)
    flat([(0.07, -d * 0.62), (0.09, -d * 0.66 - 0.045), (0.13, -d * 0.4 - 0.02), (0.145, -d * 0.35)], fin)
    flat([(-0.02, -d * 0.92), (0.0, -d - 0.04), (0.035, -d - 0.015), (0.045, -d * 0.76)], fin)
    for x in (-1, 1):
        m.add(hexa([(x * 0.034, -0.145 * long, -0.02), (x * 0.09, -0.085 * long, -0.05), (x * 0.082, -0.06 * long, -0.045), (x * 0.036, -0.115 * long, -0.022), (x * 0.034, -0.145 * long, -0.016), (x * 0.09, -0.085 * long, -0.046), (x * 0.082, -0.06 * long, -0.041), (x * 0.036, -0.115 * long, -0.018)]), fin)
        m.add(ball(0.0115, (x * 0.027, -0.212 * long, 0.012), (0.6, 1, 1), 7, 5), (0.8, 0.62, 0.2))
        m.add(ball(0.0066, (x * 0.0325, -0.213 * long, 0.012), (0.6, 1, 1), 6, 4), BLACK)
        m.add(stick((x * 0.0385, -0.165 * long, 0.024), (x * 0.0375, -0.155 * long, -0.03), 0.003, 0.003, 4), tuple(v * 0.45 for v in color(-0.16, 0)))
        if barbels:
            for y in (-0.222, -0.232):
                m.add(stick((x * 0.014, y * long, -0.014), (x * 0.021, y * long - 0.006, -0.05), 0.0026, 0.001, 3), (0.5, 0.45, 0.38))
        if scutes:
            for i in range(13):
                m.add(ball(0.0075, (x * (0.041 - 0.0016 * abs(i - 4)), (-0.16 + i * 0.026) * long, 0.004), (0.5, 1.2, 1), 6, 4), scutes)
    if scutes:
        for i in range(11):
            m.add(ball(0.009, (0, (-0.15 + i * 0.026) * long, d * (0.98 - 0.0055 * (i - 2) ** 2)), (0.7, 1.4, 1), 6, 4), scutes)
    return m.finish()


def spots(y, up, size, share):
    """The same irregular spots for every face."""
    v = math.sin(y * size * 12.9 + up * 7.3) * 43758.5453
    return v - math.floor(v) < share


def perch(y, up):
    if up < -0.55:
        return (0.8, 0.72, 0.5)
    dark = math.sin((y + 0.03) * 92) > 0.25 and y > -0.17
    return (0.03, 0.06, 0.018) if dark or up > 0.75 else (0.28, 0.36, 0.08)


def pike(y, up):
    if up < -0.55:
        return (0.78, 0.74, 0.55)
    return (0.45, 0.46, 0.16) if spots(y, up, 31, 0.33) and y > -0.2 else (0.1, 0.14, 0.04) if up > 0.5 else (0.16, 0.2, 0.055)


def trout(y, up):
    if up < -0.55:
        return (0.82, 0.78, 0.7)
    if abs(up) < 0.28:
        return (0.72, 0.2, 0.2)
    return (0.04, 0.045, 0.03) if up > 0.2 and spots(y, up, 47, 0.3) else (0.19, 0.24, 0.12) if up > 0.3 else (0.55, 0.52, 0.44)


def sturgeon(y, up):
    return (0.74, 0.7, 0.62) if up < -0.45 else (0.1, 0.095, 0.085) if up > 0.3 else (0.2, 0.19, 0.17)


def koi(y, up):
    v = math.sin(y * 41 + 0.7) + 0.9 * math.sin(y * 23 + up * 2.4)
    return (0.9, 0.17, 0.02) if v > 0.35 and up > -0.6 else (0.88, 0.85, 0.8)


def dolphin():
    """Drawn as long as a fish. The tail beats up and down."""
    m = Model("sea_dolphin")
    back, side, belly = (0.075, 0.11, 0.155), (0.24, 0.31, 0.38), (0.75, 0.78, 0.8)
    rows = [(-0.262, 0.006, -0.012, 0.006), (-0.25, 0.011, -0.011, 0.01), (-0.213, 0.0135, -0.007, 0.0125), (-0.203, 0.02, 0.0, 0.022), (-0.185, 0.031, 0.007, 0.033), (-0.15, 0.041, 0.005, 0.043), (-0.09, 0.05, 0.0, 0.051), (-0.02, 0.05, 0.0, 0.052), (0.05, 0.039, 0.002, 0.042), (0.12, 0.023, 0.004, 0.028), (0.18, 0.011, 0.005, 0.015), (0.215, 0.006, 0.005, 0.008)]
    painted(m, loft(rows, 18), lambda p, n: belly if n.z < -0.42 - 0.9 * max(0, p.y - 0.05) else back if n.z > 0.35 + 1.2 * max(0, -p.y - 0.14) else side, smooth=True)
    # Dorsal fin bends back, flippers, flukes
    for (y0, z0, l0), (y1, z1, l1) in (((-0.03, 0.045, 0.075), (0.008, 0.078, 0.042)), ((0.008, 0.078, 0.042), (0.045, 0.1, 0.008))):
        m.add(hexa([(-0.004, y0, z0), (0.004, y0, z0), (0.003, y0 + l0, z0 - 0.004), (-0.003, y0 + l0, z0 - 0.004), (-0.0025, y1, z1), (0.0025, y1, z1), (0.002, y1 + l1, z1 - 0.003), (-0.002, y1 + l1, z1 - 0.003)]), back, smooth=True)
    for x in (-1, 1):
        for rows2 in (((0.038, -0.13, -0.022, 0.04), (0.068, -0.1, -0.05, 0.034)), ((0.068, -0.1, -0.05, 0.034), (0.085, -0.066, -0.068, 0.01))):
            (x0, y0, z0, l0), (x1, y1, z1, l1) = rows2
            m.add(hexa([(x * x0, y0, z0), (x * x1, y1, z1), (x * x1, y1 + l1, z1), (x * x0, y0 + l0, z0), (x * x0, y0, z0 + 0.007), (x * x1, y1, z1 + 0.004), (x * x1, y1 + l1, z1 + 0.003), (x * x0, y0 + l0, z0 + 0.004)]), back, smooth=True)
        for (x0, y0, l0), (x1, y1, l1) in (((0.0, 0.203, 0.05), (0.04, 0.228, 0.034)), ((0.04, 0.228, 0.034), (0.075, 0.262, 0.008))):
            m.add(hexa([(x * x0, y0, 0.002), (x * x1, y1, 0.003), (x * x1, y1 + l1, 0.003), (x * x0, y0 + l0, 0.002), (x * x0, y0, 0.01), (x * x1, y1, 0.007), (x * x1, y1 + l1, 0.006), (x * x0, y0 + l0, 0.007)]), back, smooth=True)
        m.add(ball(0.0062, (x * 0.0325, -0.186, 0.003), (0.6, 1, 1), 8, 5), BLACK)
        m.add(ball(0.0019, (x * 0.0362, -0.188, 0.0056), u=5, v=4), WHITE)
        line = [(0.0095, -0.255, -0.0125), (0.014, -0.225, -0.0125), (0.021, -0.205, -0.011), (0.03, -0.19, -0.004)]  # smile
        for a, b in zip(line, line[1:]):
            m.add(stick((x * a[0], a[1], a[2]), (x * b[0], b[1], b[2]), 0.0014, 0.0014, 4), (0.03, 0.04, 0.05))
    return m.finish()


def shark():
    """A good-natured one: big eyes, a wide smile and pink cheeks. It never eats anybody."""
    m = Model("sea_shark")
    back, belly = (0.13, 0.22, 0.31), (0.82, 0.85, 0.86)
    rows = [(-0.262, 0.012, 0.012, 0.01), (-0.245, 0.032, 0.009, 0.024), (-0.21, 0.05, 0.004, 0.039), (-0.16, 0.06, 0.0, 0.052), (-0.09, 0.061, 0.0, 0.058), (-0.02, 0.054, 0.0, 0.054), (0.05, 0.039, 0.002, 0.042), (0.12, 0.023, 0.004, 0.027), (0.18, 0.012, 0.006, 0.015), (0.21, 0.008, 0.007, 0.012)]
    painted(m, loft(rows, 18), lambda p, n: belly if n.z < -0.12 else back, smooth=True)
    flat = lambda pts, c, t=0.004: m.add(hexa([(-t, y, z) for y, z in pts] + [(t, y, z) for y, z in pts]), c)
    flat([(-0.055, 0.05), (0.012, 0.128), (0.026, 0.122), (0.022, 0.044)], back)
    flat([(0.115, 0.026), (0.142, 0.05), (0.148, 0.047), (0.142, 0.018)], back, 0.003)
    flat([(0.19, 0.014), (0.275, 0.115), (0.29, 0.112), (0.232, 0.006)], back)
    flat([(0.19, 0.0), (0.232, 0.008), (0.262, -0.058), (0.25, -0.058)], back)
    for x in (-1, 1):
        m.add(hexa([(x * 0.05, -0.11, -0.03), (x * 0.15, -0.03, -0.062), (x * 0.146, -0.012, -0.062), (x * 0.048, -0.04, -0.03), (x * 0.05, -0.11, -0.021), (x * 0.15, -0.03, -0.057), (x * 0.146, -0.012, -0.058), (x * 0.048, -0.04, -0.023)]), back)
        m.add(ball(0.0145, (x * 0.045, -0.207, 0.021), (0.55, 1, 1), 10, 7), (0.9, 0.9, 0.88))
        m.add(ball(0.0095, (x * 0.0505, -0.2095, 0.021), (0.5, 1, 1), 9, 6), BLACK)
        m.add(ball(0.0032, (x * 0.0545, -0.213, 0.0252), u=6, v=4), WHITE)
        m.add(ball(0.0085, (x * 0.0555, -0.182, -0.001), (0.3, 1, 0.7), 8, 5), (0.85, 0.3, 0.32))
        for i in range(4):
            m.add(stick((x * 0.0605, -0.14 + i * 0.013, 0.016), (x * 0.0585, -0.137 + i * 0.013, -0.016), 0.0014, 0.0014, 4), (0.05, 0.09, 0.13))
        smile = [(0.0, -0.2505, -0.008), (0.02, -0.2465, -0.0085), (0.036, -0.232, -0.0065), (0.0475, -0.212, -0.002), (0.0545, -0.194, 0.0065)]
        for i, (a, b) in enumerate(zip(smile, smile[1:])):
            m.add(stick((x * a[0], a[1], a[2]), (x * b[0], b[1], b[2]), 0.0026, 0.0026, 5), (0.22, 0.03, 0.04))
            for t in (0.3, 0.75):  # small round teeth
                p = [a[k] + (b[k] - a[k]) * t for k in range(3)]
                m.add(ball(0.0038, (x * p[0] * 1.02, p[1] - 0.001, p[2] - 0.0042), (0.8, 0.8, 1), 6, 4), WHITE)
    return m.finish()


OLIVE, KHAKI = (0.075, 0.09, 0.035), (0.2, 0.17, 0.09)
WATER = -6.2  # height of the river under the embankment


def angler(name, seat):
    """Stands or sits (the shader folds the legs) and holds a rod in both hands. seat: how much lower the hips are in the scene."""
    o = person(name + "_body", 1.78 if not seat else 1.72, "cap" if not seat else "sides", "tee" if not seat else "hoodie", shoes=(0.05, 0.06, 0.03), hair_color=None if not seat else (0.55, 0.55, 0.56))
    m = Model(name)
    m.bm.from_mesh(o.data)
    m.col, m.uv = m.bm.loops.layers.float_color["Color"], m.bm.loops.layers.uv["UVMap"]
    m.shell = True
    bpy.data.objects.remove(o)
    k = (1.78 if not seat else 1.72) / 1.76
    arms, turn = set(), 0.98
    for f in m.bm.faces:
        code = 1 - f.loops[0][m.uv].uv.y
        if code > 0.6:
            arms.update(f.verts)
            for loop in f.loops:
                loop[m.uv].uv.y = 1
    for v in arms:
        down, y = 1.4 * k - v.co.z, v.co.y
        v.co.x -= math.copysign(0.33 * max(0, down), v.co.x)
        v.co.y, v.co.z = y * math.cos(turn) - down * math.sin(turn), 1.4 * k - down * math.cos(turn) - y * math.sin(turn)
    # Rod with a reel. The line hangs into the water
    m.add(stick((0, -0.18, 0.84), (0, -0.62, 1.14), 0.017, 0.015), (0.28, 0.17, 0.08))
    path = [(0, -0.62, 1.14), (0, -1.7, 1.98), (0, -2.7, 2.62), (0, -3.5, 2.9), (0, -3.95, 2.92)]
    for i, (a, b) in enumerate(zip(path, path[1:])):
        m.add(stick(a, b, 0.0135 - i * 0.0025, 0.011 - i * 0.0025), (0.02, 0.022, 0.03) if i % 2 == 0 else (0.3, 0.03, 0.02))
    m.add(tube(0.045, 0.05, 9, (0.035, -0.5, 1.0), "X"), CHROME)
    low = WATER + seat
    m.add(stick(path[-1], (0, -4.15, low), 0.004, 0.004, 3), (0.75, 0.78, 0.8))
    m.add(ball(0.05, (0, -4.15, low + 0.02), u=8, v=5), (0.75, 0.05, 0.02))
    m.add(tube(0.012, 0.16, 5, (0, -4.15, low + 0.12)), (0.9, 0.9, 0.85))
    # Hat, vest with pockets, bucket and tackle box
    crown = 1.70 * k
    m.add(tube(0.205, 0.014, 14, (0, -0.01, crown), tip=0.15), KHAKI if not seat else OLIVE, smooth=True)
    m.add(tube(0.125, 0.11, 12, (0, -0.005, crown + 0.055), tip=0.098), KHAKI if not seat else OLIVE, smooth=True)
    if not seat:
        torso = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
        m.add(hexa([(a * 0.172, b * 0.108, 1.0) for a, b in torso] + [(a * 0.176, b * 0.114, 1.45) for a, b in torso]), OLIVE, bevel=0.03)
        for x in (-0.085, 0.085):
            for z in (1.07, 1.26):
                m.add(box(x, -0.118, z, 0.1, 0.03, 0.1), tuple(v * 1.5 for v in OLIVE), bevel=0.008)
    m.add(tube(0.13, 0.27, 12, (0.62, -0.05, 0.135 + seat), tip=0.16), (0.03, 0.12, 0.3), smooth=True)
    m.add(tube(0.146, 0.01, 12, (0.62, -0.05, 0.235 + seat)), (0.03, 0.09, 0.1))
    m.add(stick((0.6, -0.02, 0.2 + seat), (0.52, 0.03, 0.42 + seat), 0.03, 0.012), (0.42, 0.47, 0.48))
    m.add(hexa([(0.51, 0.02, 0.4 + seat), (0.53, 0.02, 0.4 + seat), (0.53, 0.04, 0.4 + seat), (0.51, 0.04, 0.4 + seat), (0.42, 0.0, 0.5 + seat), (0.53, 0.0, 0.54 + seat), (0.53, 0.015, 0.54 + seat), (0.42, 0.015, 0.5 + seat)]), (0.3, 0.33, 0.33))
    m.add(box(-0.6, 0.02, seat, 0.42, 0.24, 0.2), (0.35, 0.06, 0.02), bevel=0.015)
    m.add(box(-0.6, 0.02, 0.2 + seat, 0.43, 0.25, 0.04), (0.05, 0.05, 0.055), bevel=0.01)
    if seat:  # folding chair
        m.add(box(0, 0.03, 0.78, 0.46, 0.42, 0.03), OLIVE)
        m.add(hexa([(-0.23, 0.24, 0.86), (0.23, 0.24, 0.86), (0.23, 0.26, 0.86), (-0.23, 0.26, 0.86), (-0.23, 0.34, 1.26), (0.23, 0.34, 1.26), (0.23, 0.36, 1.26), (-0.23, 0.36, 1.26)]), OLIVE)
        for x in (-0.24, 0.24):
            m.add(stick((x, -0.2, seat), (x, 0.35, 1.28), 0.012), CHROME)
            m.add(stick((x, 0.28, seat), (x, -0.18, 0.79), 0.012), CHROME)
    return m.finish()


models = [
    *(f(k) for k in BIRDS for f in (flying, standing)),
    fish("fish_carp", 0.082, (0.16, 0.09, 0.025), (0.55, 0.33, 0.09), (0.72, 0.58, 0.32), (0.4, 0.13, 0.03)),
    fish("fish_asp", 0.058, (0.05, 0.075, 0.09), (0.5, 0.56, 0.6), (0.8, 0.82, 0.82), (0.2, 0.17, 0.16)),
    species("fish_perch", 0.92, 0.078, 0.075, perch, (0.75, 0.12, 0.03), dorsal=(-0.12, 0.05)),
    species("fish_pike", 1.62, 0.056, 0.085, pike, (0.36, 0.17, 0.05), snout=0.025, dorsal=(0.06, 0.15)),
    species("fish_trout", 1.1, 0.07, 0.07, trout, (0.4, 0.3, 0.2), dorsal=(-0.05, 0.05)),
    species("fish_sturgeon", 1.9, 0.052, 0.07, sturgeon, (0.13, 0.12, 0.11), snout=0.035, barbels=True, scutes=(0.62, 0.56, 0.45), dorsal=(0.09, 0.16), fork=0.05),
    species("fish_koi", 1.05, 0.08, 0.085, koi, (0.85, 0.6, 0.45), barbels=True),
    dolphin(), shark(),
    angler("person_angler", 0), angler("person_angler_sit", 0.36),
]
for o in models:
    print(f"{o.name:20} {len(o.data.polygons):5} triangles")
target = os.path.abspath(os.path.join(ROOT, "public", "models", "animals.glb"))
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
    scene.render.engine, scene.cycles.samples, scene.cycles.max_bounces = "CYCLES", 12, 3
    scene.view_settings.view_transform = "Standard"
    scene.render.resolution_x, scene.render.resolution_y = 480, 380
    for o in models:
        o.hide_render = True
    for o in models:
        o.hide_render = False
        man = "angler" in o.name
        size, aim = (3.0, Vector((0, -0.6, 1.1))) if man else (o.dimensions.length, Vector((0, 0, o.dimensions.z * 0.45 if "sit" in o.name else 0)))
        camera.location = aim + Vector((0.9, -1, 0.65)).normalized() * size * 1.75
        camera.rotation_euler = (aim - camera.location).to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = os.path.join(out, o.name + ".png")
        bpy.ops.render.render(write_still=True)
        o.hide_render = True


if __name__ == "__main__" and len(sys.argv) > 1:
    pictures(os.path.abspath(sys.argv[1]))
