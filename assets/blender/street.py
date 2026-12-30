"""
Street models of CityMind: vehicles, people (people.py), trees (trees.py), a traffic light and a lamp.

  pip install bpy        (Blender as a Python module), then
  python assets/blender/street.py

Writes public/models/street.glb. Sizes are metres, the front looks along -Y, which becomes +Z in glTF.
Colours are stored per vertex. The UV channel carries two codes for the shaders in components/scene/street/models.ts:
  u  part that takes a colour of the instance   0 none, 1 paint | people: 0.2 hair, 0.4 shirt, 0.6 trousers, 1 skin
  v  moving or shining part                     vehicles: 0.1 and 0.2 blue light, 1/2 tail light, 1 head light | trees: 1 leaves
                                                people: 1/4 and 1/2 legs, 3/4 and 1 arms
                                                traffic light: 1/3 red, 2/3 yellow, 1 green | lamp: 1 glow
"""
import math
import os
import sys

import bpy  # first: it makes the modules below available
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import BLACK, CHROME, GLASS, HEAD, RIM, TAIL, TRIM, WHITE, Model, ball, box, hexa, hull, lerp, tube  # noqa: E402
from pack import pack  # noqa: E402
from people import people  # noqa: E402
from trees import trees  # noqa: E402

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..")
RED, BLUE = (0.8, 0.02, 0.015), (0.01, 0.06, 0.8)


def wheels(m, axles, track, radius, width=0.22, sides=12, arch=1.2):
    for y in axles:
        for s in (-1, 1):
            x = s * track
            # Dark arch behind the wheel, tyre, rim and hub
            m.add(tube(radius * arch, 0.03, 14, (x + s * 0.018, y, radius * 1.06), "X"), BLACK)
            m.add(tube(radius, width, sides, (x - s * (width / 2 - 0.05), y, radius), "X"), TRIM)
            m.add(tube(radius * 0.64, 0.02, 10, (x + s * 0.056, y, radius), "X"), RIM)
            m.add(tube(radius * 0.2, 0.03, 6, (x + s * 0.062, y, radius), "X"), CHROME)


def pane(m, a, b, c, d, inset, lift, color=GLASS):
    """Glass on a flat side with corners a, b, c, d, a little smaller and in front of it."""
    q = [Vector(p) for p in (a, b, c, d)]
    normal = (q[1] - q[0]).cross(q[3] - q[0]).normalized()
    mid = sum(q, Vector()) / 4
    out = []
    for i, p in enumerate(q):
        along, up = q[(i + 1) % 4] - p, q[(i - 1) % 4] - p
        out.append(p + along.normalized() * inset + up.normalized() * inset + normal * lift)
    if normal.dot(mid - Vector((0, mid.y * 0.2, 0.7))) < 0:
        raise ValueError("pane looks inside")
    m.quad(out, color)


def cabin(m, base, roof, posts, u=1):
    """Greenhouse. base and roof: (front y, rear y, half width front, half width rear, z). posts split the side glass."""
    (bf, br, bwf, bwr, bz), (rf, rr, rwf, rwr, rz) = base, roof
    b = [(-bwf, bf, bz), (bwf, bf, bz), (bwr, br, bz), (-bwr, br, bz)]
    t = [(-rwf, rf, rz), (rwf, rf, rz), (rwr, rr, rz), (-rwr, rr, rz)]
    m.add(hexa(b + t), WHITE, u, bevel=0.05, segments=2, smooth=True)
    pane(m, b[0], b[1], t[1], t[0], 0.09, 0.022)
    pane(m, b[2], b[3], t[3], t[2], 0.11, 0.022)
    for lo0, lo1, hi0, hi1, flip in ((b[1], b[2], t[1], t[2], False), (b[0], b[3], t[0], t[3], True)):
        for p, q in zip(posts, posts[1:]):
            c = [lerp(lo0, lo1, p), lerp(lo0, lo1, q), lerp(hi0, hi1, q), lerp(hi0, hi1, p)]
            if flip:
                c = [c[1], c[0], c[3], c[2]]
            pane(m, *c, 0.05, 0.022)


def lamps(m, front, rear, width, zf, zr, w=0.36, h=0.13):
    """Lenses lie on the body: rays find its surface behind every point of a small grid."""
    for y, z, look, color, code in ((front, zf, 1, HEAD, 1), (rear, zr, -1, TAIL, 0.5)):
        if y is None:
            continue
        for s in (-1, 1):
            grid = []
            for j in range(3):
                row = []
                for i in range(6):
                    x, height = s * (width - w + w * i / 5), z + h * j / 2 + 0.02 * i / 5
                    hit = m.shell.ray_cast(Vector((x, -look * 9, height)), Vector((0, look, 0)))[0]
                    row.append(Vector((x, hit.y - look * 0.035, height)))
                grid.append(row)
            for j in range(2):
                for i in range(5):
                    q = [grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]]
                    m.quad(q if s * look > 0 else q[::-1], color, v=code)


def details(m, length, width, belt, door_ys, plate=True):
    front, rear = -length / 2, length / 2
    m.add(box(0, front - 0.005, 0.24, width * 1.5, 0.06, 0.16), TRIM)
    m.add(box(0, front - 0.01, 0.47, width * 0.95, 0.05, 0.12), BLACK)
    m.add(box(0, rear + 0.005, 0.24, width * 1.5, 0.06, 0.15), TRIM)
    if plate:
        m.add(box(0, front - 0.035, 0.36, 0.46, 0.02, 0.1), (0.8, 0.8, 0.78))
        m.add(box(0, rear + 0.03, 0.55, 0.46, 0.02, 0.1), (0.8, 0.8, 0.78))
    for s in (-1, 1):
        m.add(box(s * (width + 0.07), door_ys[0], belt + 0.02, 0.16, 0.1, 0.13), WHITE, 1)
        for y in door_ys[1:]:
            m.add(box(s * (width + 0.004), y, belt - 0.16, 0.02, 0.17, 0.03), CHROME)
            m.add(box(s * (width - 0.004), y + 0.14, 0.32, 0.012, 0.014, belt - 0.4), BLACK)


def light_bar(m, y, z, width, depth=0.3, colors=(RED, BLUE)):
    """Codes 0.1 and 0.2 blink in turn while the crew is on duty."""
    m.add(box(0, y, z, width, depth * 0.8, 0.05), BLACK)
    for i, s in enumerate((-1, 1)):
        m.add(box(s * width * 0.27, y, z + 0.05, width * 0.42, depth, 0.12, 0.86), colors[i], v=0.1 * (i + 1), bevel=0.015)
    m.add(box(0, y, z + 0.05, width * 0.1, depth * 0.9, 0.1), CHROME)


def cross(m, x, y, z, size):
    """Red cross on a side wall."""
    t = size / 3
    m.add(box(x, y, z - size / 2, 0.016, t, size), RED)
    for d in (-t, t):
        m.add(box(x, y + d, z - t / 2, 0.016, t, t), RED)


def sedan(name, sign=False, police=False):
    m = Model(name)
    m.add(hull([(-2.27, 0.74, 0.3, 0.58, 0.6, 0.64), (-2.12, 0.86, 0.2, 0.66, 0.74, 0.76), (-1.0, 0.9, 0.18, 0.82, 0.78, 0.93), (0.2, 0.9, 0.18, 0.86, 0.8, 0.95),
                (1.55, 0.9, 0.18, 0.86, 0.78, 0.98), (2.12, 0.85, 0.22, 0.82, 0.72, 0.94), (2.27, 0.76, 0.34, 0.72, 0.62, 0.8)]), WHITE, 1, smooth=True)
    cabin(m, (-1.12, 1.62, 0.79, 0.76, 0.9), (-0.32, 0.86, 0.61, 0.6, 1.43), (0.06, 0.47, 0.93))
    details(m, 4.54, 0.9, 0.9, (-0.72, 0.05, 1.0))
    lamps(m, -2.21, 2.22, 0.79, 0.53, 0.62)
    wheels(m, (-1.38, 1.36), 0.87, 0.32)
    if sign:
        m.add(box(0, 0.2, 1.43, 0.62, 0.2, 0.16, 0.85), (0.95, 0.62, 0.05), v=1)
        for s in (-1, 1):
            for k in range(10):
                m.add(box(s * 0.905, -0.95 + k * 0.2, 0.56 + (k % 2) * 0.07, 0.012, 0.1, 0.07), BLACK)
    if police:
        light_bar(m, 0.2, 1.43, 1.1)
        for s in (-1, 1):
            m.add(box(s * 0.903, 0.03, 0.5, 0.014, 2.0, 0.17), BLUE)
            m.add(box(s * 0.903, 0.03, 0.7, 0.014, 2.0, 0.035), RED)
        m.add(box(0, -1.62, 0.862, 1.1, 0.34, 0.012), BLUE)
        m.add(box(0, -2.33, 0.34, 1.1, 0.05, 0.3), BLACK)
    return m.finish()


def coupe():
    """Sports car with the engine in front: long bonnet, low roof, small wing."""
    m = Model("car_sport")
    m.add(hull([(-2.2, 0.72, 0.2, 0.44, 0.56, 0.5), (-2.05, 0.9, 0.13, 0.56, 0.74, 0.64), (-1.36, 0.95, 0.12, 0.76, 0.76, 0.81), (-0.4, 0.92, 0.12, 0.76, 0.76, 0.86), (0.7, 0.92, 0.12, 0.78, 0.76, 0.88),
                (1.35, 0.97, 0.14, 0.82, 0.74, 0.92), (2.02, 0.92, 0.2, 0.8, 0.72, 0.9), (2.18, 0.82, 0.32, 0.72, 0.64, 0.8)]), WHITE, 1, smooth=True)
    cabin(m, (-0.62, 1.72, 0.76, 0.66, 0.82), (0.16, 0.78, 0.56, 0.52, 1.24), (0.08, 0.62))
    details(m, 4.3, 0.92, 0.82, (-0.3, 0.6))
    lamps(m, -2.12, 2.12, 0.86, 0.46, 0.68, 0.34, 0.09)
    m.add(box(0, 2.02, 1.03, 1.5, 0.24, 0.035), WHITE, 1)
    for s in (-1, 1):
        m.add(box(s * 0.55, 2.04, 0.88, 0.04, 0.14, 0.16), BLACK)
        m.add(box(s * 0.3, -1.25, 0.782, 0.16, 0.5, 0.03), BLACK)
        m.add(tube(0.055, 0.08, 8, (s * 0.45, 2.2, 0.27), "Y"), CHROME)
    wheels(m, (-1.36, 1.34), 0.92, 0.33, 0.26, 14, 1.09)
    return m.finish()


def supercar():
    """Wedge with the engine behind the seats."""
    m = Model("car_super")
    m.add(hull([(-2.25, 0.8, 0.12, 0.3, 0.6, 0.34), (-2.0, 0.94, 0.1, 0.44, 0.74, 0.5), (-1.36, 0.99, 0.1, 0.72, 0.8, 0.735), (-0.9, 0.97, 0.1, 0.7, 0.74, 0.74), (-0.3, 0.96, 0.1, 0.72, 0.76, 0.8), (0.6, 0.97, 0.1, 0.78, 0.78, 0.86),
                (1.3, 1.01, 0.12, 0.84, 0.78, 0.92), (2.05, 0.97, 0.2, 0.84, 0.78, 0.92), (2.2, 0.9, 0.34, 0.78, 0.7, 0.86)]), WHITE, 1, smooth=True)
    cabin(m, (-1.12, 1.75, 0.76, 0.6, 0.72), (0.02, 0.6, 0.52, 0.48, 1.13), (0.1, 0.56))
    m.add(box(0, -2.18, 0.1, 1.7, 0.2, 0.05), BLACK)
    m.add(box(0, 2.16, 0.18, 1.5, 0.12, 0.22), BLACK)
    m.add(box(0, 1.98, 1.13, 1.78, 0.3, 0.04), BLACK)
    for i in range(4):
        m.add(box(0, 1.05 + i * 0.17, 0.965 - i * 0.012, 0.8 - i * 0.05, 0.08, 0.03), BLACK)
    for s in (-1, 1):
        m.add(box(s * 0.62, 1.99, 0.9, 0.05, 0.2, 0.24), BLACK)
        m.add(hexa([(s * 0.965 - 0.02, 0.35, 0.36), (s * 0.965 + 0.02, 0.35, 0.36), (s * 0.99 + 0.02, 0.86, 0.36), (s * 0.99 - 0.02, 0.86, 0.36), (s * 0.965 - 0.02, 0.5, 0.68), (s * 0.965 + 0.02, 0.5, 0.68), (s * 0.99 + 0.02, 0.86, 0.72), (s * 0.99 - 0.02, 0.86, 0.72)]), BLACK)
        m.add(box(s * 1.0, -0.62, 0.8, 0.2, 0.1, 0.1), WHITE, 1)
        m.add(tube(0.07, 0.08, 9, (s * 0.2, 2.22, 0.42), "Y"), CHROME)
    lamps(m, -2.12, 2.14, 0.88, 0.36, 0.7, 0.36, 0.06)
    wheels(m, (-1.36, 1.32), 0.955, 0.34, 0.28, 14, 1.07)
    return m.finish()


def pickup():
    m = Model("car_pickup")
    m.add(hull([(-2.6, 0.82, 0.42, 0.82, 0.72, 0.9), (-2.45, 0.95, 0.34, 0.92, 0.84, 1.04), (-1.3, 0.97, 0.32, 1.05, 0.88, 1.14), (0.6, 0.97, 0.32, 1.05, 0.88, 1.14), (0.62, 0.97, 0.32, 0.7, 0.9, 0.74), (2.55, 0.96, 0.36, 0.7, 0.9, 0.74)]), WHITE, 1, smooth=True)
    cabin(m, (-1.42, 0.62, 0.87, 0.87, 1.11), (-0.75, 0.42, 0.7, 0.7, 1.74), (0.05, 0.5, 0.95))
    for s in (-1, 1):
        m.add(box(s * 0.92, 1.6, 0.7, 0.09, 1.95, 0.45), WHITE, 1, bevel=0.02)
        m.add(box(s * 0.92, 1.6, 1.15, 0.1, 1.95, 0.03), BLACK)
        m.add(box(s * 0.84, 2.57, 0.78, 0.13, 0.05, 0.32), TAIL, v=0.5)
        m.add(tube(0.03, 1.0, 6, (s * 0.72, 0.72, 1.45)), CHROME)
    m.add(box(0, 2.53, 0.7, 1.75, 0.07, 0.45), WHITE, 1, bevel=0.02)
    m.add(box(0, 0.72, 1.7, 1.5, 0.06, 0.06), CHROME)
    m.add(box(0, 1.6, 0.74, 1.74, 1.85, 0.03), TRIM)
    m.add(box(-0.35, 1.3, 0.77, 0.7, 0.6, 0.38), (0.28, 0.17, 0.08))
    details(m, 5.2, 0.97, 1.1, (-1.0, -0.2, 0.5))
    lamps(m, -2.54, None, 0.86, 0.8, 0.8, 0.32, 0.17)
    wheels(m, (-1.65, 1.62), 0.95, 0.4, 0.26)
    return m.finish()


def hatch():
    m = Model("car_hatch")
    m.add(hull([(-1.95, 0.7, 0.3, 0.6, 0.58, 0.66), (-1.8, 0.83, 0.2, 0.68, 0.72, 0.79), (-0.95, 0.87, 0.18, 0.84, 0.76, 0.96), (0.9, 0.87, 0.18, 0.88, 0.78, 0.98),
                (1.78, 0.83, 0.22, 0.88, 0.74, 0.98), (1.95, 0.76, 0.34, 0.8, 0.66, 0.9)]), WHITE, 1, smooth=True)
    cabin(m, (-1.12, 1.84, 0.77, 0.75, 0.93), (-0.36, 1.35, 0.61, 0.6, 1.5), (0.06, 0.45, 0.8))
    details(m, 3.9, 0.87, 0.92, (-0.7, 0.02, 0.92))
    lamps(m, -1.89, 1.91, 0.74, 0.57, 0.72, 0.32, 0.15)
    wheels(m, (-1.2, 1.2), 0.84, 0.31)
    return m.finish()


def suv():
    m = Model("car_suv")
    m.add(hull([(-2.3, 0.8, 0.4, 0.78, 0.7, 0.86), (-2.15, 0.93, 0.3, 0.88, 0.82, 1.0), (-1.05, 0.96, 0.27, 1.02, 0.86, 1.13), (1.4, 0.96, 0.27, 1.05, 0.88, 1.15),
                (2.18, 0.93, 0.3, 1.05, 0.86, 1.15), (2.32, 0.88, 0.42, 0.98, 0.8, 1.08)]), WHITE, 1, smooth=True)
    cabin(m, (-1.2, 2.22, 0.87, 0.86, 1.1), (-0.55, 1.95, 0.7, 0.7, 1.72), (0.05, 0.38, 0.7, 0.97))
    details(m, 4.62, 0.96, 1.1, (-0.8, -0.05, 0.95))
    for s in (-1, 1):
        m.add(box(s * 0.62, 0.7, 1.72, 0.04, 2.1, 0.06), TRIM)
    lamps(m, -2.24, 2.27, 0.84, 0.75, 0.86, 0.34, 0.16)
    wheels(m, (-1.42, 1.42), 0.945, 0.38)
    return m.finish()


def van(name="car_van", ambulance=False):
    m = Model(name)
    m.add(hull([(-2.6, 0.84, 0.36, 0.8, 0.74, 0.9), (-2.45, 0.97, 0.26, 0.92, 0.86, 1.05), (-1.9, 1.0, 0.24, 1.1, 0.9, 1.24), (2.5, 1.0, 0.24, 1.1, 0.92, 1.24), (2.6, 0.97, 0.36, 1.08, 0.9, 1.22)]), WHITE, 1, smooth=True)
    b = [(-0.94, -2.0, 1.2), (0.94, -2.0, 1.2), (0.95, 2.58, 1.2), (-0.95, 2.58, 1.2)]
    t = [(-0.82, -1.3, 2.25), (0.82, -1.3, 2.25), (0.86, 2.54, 2.3), (-0.86, 2.54, 2.3)]
    m.add(hexa(b + t), WHITE, 1, bevel=0.08, segments=2, smooth=True)
    pane(m, b[0], b[1], t[1], t[0], 0.1, 0.022)
    for s, i, j in ((1, 1, 2), (-1, 0, 3)):
        c = [lerp(b[i], b[j], 0.04), lerp(b[i], b[j], 0.27), lerp(t[i], t[j], 0.17), lerp(t[i], t[j], 0.02)]
        pane(m, *(c if s > 0 else [c[1], c[0], c[3], c[2]]), 0.08, 0.022)
        m.add(box(s * 1.0, 0.75, 0.35, 0.012, 0.015, 1.6), BLACK)
        m.add(box(s * 0.99, 0.7, 1.22, 0.03, 2.9, 0.03), TRIM)
    for s in (-1, 1):
        pane(m, *[(x, 2.575 - (z - 1.2) * 0.036, z) for x, z in ((s * 0.42 + 0.3, 1.45), (s * 0.42 - 0.3, 1.45), (s * 0.42 - 0.3, 2.05), (s * 0.42 + 0.3, 2.05))], 0.02, 0.03)
    details(m, 5.2, 1.0, 1.15, (-1.5, -0.65))
    lamps(m, -2.54, 2.57, 0.88, 0.76, 0.8, 0.3, 0.2)
    wheels(m, (-1.75, 1.6), 0.982, 0.36)
    if ambulance:
        light_bar(m, -1.0, 2.26, 1.4, colors=(BLUE, BLUE))
        light_bar(m, 2.35, 2.3, 1.2, 0.18, (BLUE, BLUE))
        for s in (-1, 1):
            m.add(box(s * 1.004, 0.3, 0.8, 0.014, 4.3, 0.22), RED)
            cross(m, s * 0.965, 1.55, 1.72, 0.55)
        m.add(box(0, -2.2, 1.17, 0.9, 0.3, 0.012), RED)
    return m.finish()


def cab(m, y0, y1, width, low, high, paint=1):
    """Upright cab of a lorry with a big windscreen. The front is at y0."""
    a, b = width / 2, width / 2 * 0.93
    m.add(hexa([(-a, y0, low), (a, y0, low), (a, y1, low), (-a, y1, low), (-b, y0 + 0.22, high), (b, y0 + 0.22, high), (b, y1, high), (-b, y1, high)]), WHITE, paint, bevel=0.09, segments=2, smooth=True)
    at = lambda z: y0 + 0.22 * (z - low) / (high - low) - 0.012
    wide = lambda z: a + (b - a) * (z - low) / (high - low)
    lo, hi = low + (high - low) * 0.5, high - 0.22
    m.quad([(-a * 0.86, at(lo), lo), (a * 0.86, at(lo), lo), (b * 0.88, at(hi), hi), (-b * 0.88, at(hi), hi)], GLASS)
    for s in (-1, 1):
        q = [(s * (wide(z) + 0.012), y, z) for y, z in ((y0 + 0.42, lo), (y1 - 0.25, lo), (y1 - 0.25, hi), (y0 + 0.5, hi))]
        m.quad(q if s > 0 else [q[1], q[0], q[3], q[2]], GLASS)
        m.add(box(s * (a + 0.13), y0 + 0.12, lo + 0.05, 0.08, 0.12, 0.42), BLACK)
        m.add(box(s * a * 0.74, y0 - 0.02, low + 0.22, 0.34, 0.08, 0.18), HEAD, v=1)
        m.add(box(s * (a + 0.004), y1 - 0.5, lo - 0.2, 0.02, 0.18, 0.04), CHROME)
    m.add(box(0, y0 - 0.02, low + 0.02, width * 0.98, 0.14, 0.17), TRIM)
    m.add(box(0, y0 - 0.005, low + 0.5, width * 0.6, 0.05, 0.3), BLACK)


def fire_truck():
    m = Model("truck_fire")
    m.add(box(0, 0.2, 0.5, 2.1, 7.6, 0.25), TRIM)
    cab(m, -4.1, -1.75, 2.4, 0.5, 2.75)
    m.add(box(0, 1.25, 0.72, 2.42, 5.7, 2.0), WHITE, 1, bevel=0.05)
    for s in (-1, 1):
        for i in range(3):
            y = -0.75 + i * 1.62 + (0.35 if i == 2 else 0)
            m.add(box(s * 1.212, y, 1.32 if i == 1 else 0.95, 0.02, 1.3, 1.1 if i == 1 else 1.47), (0.4, 0.42, 0.45))
            for k in range(6):
                m.add(box(s * 1.224, y, 1.42 + k * 0.16, 0.012, 1.26, 0.02), TRIM)
        m.add(box(s * 1.216, 1.25, 2.5, 0.02, 5.6, 0.1), (0.85, 0.85, 0.85))
        m.add(box(s * 1.205, -2.85, 1.33, 0.02, 1.8, 0.1), (0.85, 0.85, 0.85))
        # Ladder: two rails and rungs
        m.add(box(s * 0.36, 0.6, 3.05, 0.08, 6.6, 0.16), (0.55, 0.57, 0.6))
        m.add(box(s * 1.0, 4.11, 0.85, 0.22, 0.04, 0.42), TAIL, v=0.5)
        m.add(box(s * 0.5, 1.6, 2.72, 0.1, 0.5, 0.34), TRIM)
    for i in range(14):
        m.add(box(0, -2.5 + i * 0.48, 3.1, 0.72, 0.05, 0.05), (0.55, 0.57, 0.6))
    m.add(tube(0.42, 0.2, 12, (0, 3.2, 2.82)), TRIM)
    for i in range(8):
        m.add(box(-1.05 + i * 0.3, 4.115, 0.55, 0.15, 0.03, 0.16), (0.9, 0.8, 0.05) if i % 2 else RED)
    light_bar(m, -2.7, 2.75, 1.9, 0.34, (BLUE, BLUE))
    light_bar(m, 3.95, 2.72, 1.6, 0.16, (BLUE, BLUE))
    wheels(m, (-2.95, 2.55), 1.19, 0.5, 0.32, 14, 1.12)
    return m.finish()


def truck():
    m = Model("truck_box")
    m.add(box(0, 0.2, 0.55, 1.0, 6.6, 0.22), TRIM)
    cab(m, -3.55, -1.75, 2.3, 0.5, 2.6)
    m.add(box(0, 0.98, 0.85, 2.42, 5.1, 2.35), (0.72, 0.73, 0.74), bevel=0.03)
    for s in (-1, 1):
        m.add(box(s * 1.214, 0.98, 1.6, 0.012, 4.7, 0.5), WHITE, 1)
        m.add(box(s * 1.0, 0.7, 0.5, 0.06, 2.2, 0.3), TRIM)
        m.add(box(s * 0.95, 3.52, 0.62, 0.3, 0.05, 0.16), TAIL, v=0.5)
        m.add(box(s * 0.3, 3.54, 0.95, 0.03, 0.03, 2.1), CHROME)
    m.add(box(0, 3.535, 0.9, 0.02, 0.015, 2.2), BLACK)
    wheels(m, (-2.6, 2.1), 1.14, 0.47, 0.3, 12, 1.12)
    return m.finish()


def bus():
    m = Model("bus")
    m.add(box(0, 0, 0.32, 2.5, 11.6, 2.6), WHITE, 1, bevel=0.14, segments=2, smooth=True)
    m.add(box(0, 0, 0.28, 2.44, 11.3, 0.3), TRIM)
    m.add(box(0, 0.8, 2.9, 1.7, 5.4, 0.26, 0.92), (0.75, 0.77, 0.8), bevel=0.05)
    m.add(box(0, -3.9, 2.9, 1.5, 1.6, 0.2, 0.9), (0.75, 0.77, 0.8), bevel=0.05)
    m.quad([(-1.1, -5.82, 1.15), (1.1, -5.82, 1.15), (1.1, -5.82, 2.45), (-1.1, -5.82, 2.45)], GLASS)
    m.quad([(-0.85, -5.822, 2.55), (0.85, -5.822, 2.55), (0.85, -5.822, 2.8), (-0.85, -5.822, 2.8)], (1, 0.55, 0.08), v=1)
    m.quad([(1.0, 5.82, 1.6), (-1.0, 5.82, 1.6), (-1.0, 5.82, 2.5), (1.0, 5.82, 2.5)], GLASS)
    for s in (-1, 1):
        x = s * 1.262
        for k in range(8):
            y0, y1 = -5.15 + k * 1.33, -5.15 + k * 1.33 + 1.21
            low = 0.45 if s > 0 and k in (0, 3, 6) else 1.25
            q = [(x, y0, low), (x, y1, low), (x, y1, 2.45), (x, y0, 2.45)]
            m.quad(q if s > 0 else [q[1], q[0], q[3], q[2]], GLASS)
            if low < 1:
                m.add(box(x, (y0 + y1) / 2, 0.45, 0.02, 0.05, 2.0), CHROME)
        m.add(box(s * 1.258, 0, 0.98, 0.012, 11.2, 0.12), (0.9, 0.9, 0.9))
        m.add(box(s * 1.42, -5.7, 1.9, 0.14, 0.12, 0.42), BLACK)
        m.add(box(s * 0.95, -5.8, 0.62, 0.36, 0.06, 0.2), HEAD, v=1)
        m.add(box(s * 1.05, 5.8, 0.75, 0.2, 0.06, 0.5), TAIL, v=0.5)
    wheels(m, (-3.4, 2.9), 1.22, 0.48, 0.3)
    return m.finish()


def far(name, length, width, height, roof):
    """Simple shape for a long distance: body, dark glass band, lights."""
    m = Model(name)
    m.add(box(0, 0, 0.2, width, length, height * 0.45), WHITE, 1)
    m.add(box(0, roof[0], 0.2 + height * 0.45, width * 0.9, roof[1], height * 0.4, 0.86, 0.72 if length < 6 else 1), GLASS)
    m.quad([(-width * 0.38, roof[0] - roof[1] * 0.36, height * 0.86 + 0.2), (width * 0.38, roof[0] - roof[1] * 0.36, height * 0.86 + 0.2),
            (width * 0.38, roof[0] + roof[1] * 0.36, height * 0.86 + 0.2), (-width * 0.38, roof[0] + roof[1] * 0.36, height * 0.86 + 0.2)], WHITE, 1)
    for s in (-1, 1):
        x = s * width * 0.32
        m.add(box(x, -length / 2, 0.5, width * 0.28, 0.08, 0.22), HEAD, v=1)
        m.add(box(x, length / 2, 0.5, width * 0.28, 0.08, 0.22), TAIL, v=0.5)
    return m.finish()


def signal():
    """Stands at a corner, the lights look along -Y."""
    m = Model("signal")
    m.add(tube(0.14, 0.3, 8, (0, 0, 0.15)), TRIM)
    m.add(tube(0.06, 3.3, 8, (0, 0, 1.8)), (0.13, 0.14, 0.15), smooth=True)
    m.add(box(0, -0.08, 2.9, 0.36, 0.24, 1.0), BLACK, bevel=0.03)
    for i, color in enumerate(((0.75, 0.03, 0.02), (0.8, 0.45, 0.02), (0.05, 0.6, 0.15))):
        z = 3.72 - i * 0.31
        m.add(tube(0.115, 0.05, 10, (0, -0.21, z), "Y"), color, v=(i + 1) / 3)
        m.add(box(0, -0.28, z + 0.1, 0.27, 0.18, 0.03), BLACK)
    return m.finish()


def lamp():
    m = Model("lamp")
    grey = (0.16, 0.17, 0.18)
    m.add(tube(0.13, 0.5, 8, (0, 0, 0.25)), grey)
    m.add(tube(0.085, 6.2, 8, (0, 0, 3.3), tip=0.05), grey, smooth=True)
    m.add(hexa([(-0.04, 0.05, 6.3), (0.04, 0.05, 6.3), (0.04, 0.05, 6.4), (-0.04, 0.05, 6.4), (-0.03, -1.5, 6.62), (0.03, -1.5, 6.62), (0.03, -1.5, 6.7), (-0.03, -1.5, 6.7)]), grey)
    m.add(box(0, -1.75, 6.6, 0.26, 0.75, 0.1, 0.8), grey, bevel=0.02)
    m.add(box(0, -1.75, 6.56, 0.2, 0.62, 0.04), (1, 0.8, 0.5), v=1)
    return m.finish()


def boat(name, length, width, cabin_y, cabin_length, height, decks):
    """The front looks along -Y, the water line is at z = 0."""
    m, a, w = Model(name), length / 2, width / 2
    top = 0.55 + length * 0.03
    m.add(hull([(-a, 0.06, 0.25, top + 0.2, 0.05, top + 0.24), (-a * 0.8, w * 0.5, -0.1, top + 0.12, w * 0.48, top + 0.16), (-a * 0.45, w * 0.92, -0.25, top + 0.04, w * 0.88, top + 0.08), (a * 0.3, w, -0.25, top, w * 0.96, top + 0.04), (a, w * 0.88, -0.2, top, w * 0.84, top + 0.04)]), WHITE, 1, smooth=True)
    m.add(box(0, 0.05 * length, top + 0.02, width * 0.8, length * 0.72, 0.05), (0.32, 0.19, 0.09))
    z = top + 0.05
    for d in range(decks):
        k = 1 - d * 0.28
        m.add(box(0, cabin_y + d * cabin_length * 0.06, z, width * 0.72 * (1 - d * 0.12), cabin_length * k, height, 0.95), (0.82, 0.82, 0.8), bevel=0.05)
        for s in (-1, 1):
            n = max(2, round(cabin_length * k / 1.3))
            for i in range(n):
                y = cabin_y + d * cabin_length * 0.06 + ((i + 0.5) / n - 0.5) * cabin_length * k * 0.92
                m.add(box(s * width * 0.352 * (1 - d * 0.12), y, z + height * 0.42, 0.04, cabin_length * k / n * 0.66, height * 0.38), (0.1, 0.13, 0.16), v=0.05)
        m.add(box(0, cabin_y + d * cabin_length * 0.06 - cabin_length * k / 2 + 0.02, z + height * 0.42, width * 0.58, 0.06, height * 0.4), GLASS)
        z += height
    m.add(box(0, cabin_y, z, width * 0.66, cabin_length * (1 - (decks - 1) * 0.28) * 1.06, 0.07), WHITE, 1)
    m.add(tube(0.03, 0.9, 6, (0, cabin_y + 0.3, z + 0.45)), CHROME)
    m.add(ball(0.09, (0, cabin_y + 0.3, z + 0.95), u=6, v=4), HEAD, v=1)
    for s in (-1, 1):
        m.add(box(s * width * 0.3, -a * 0.72, top + 0.2, 0.12, 0.12, 0.12), HEAD, v=1)
        for i in range(int(length / 2)):
            m.add(tube(0.018, 0.5, 5, (s * w * 0.86, a * 0.92 - i * 1.3, top + 0.28)), CHROME)
        m.add(box(s * w * 0.86, a * 0.92 - (int(length / 2) - 1) * 0.65, top + 0.52, 0.03, (int(length / 2) - 1) * 1.3, 0.03), CHROME)
    # Seats and railings for the passengers, who are drawn by the page: components/scene/street/aboard.ts
    wood = (0.42, 0.22, 0.09)

    def bench(x, y, floor, sx, back):
        m.add(box(x, y, floor + 0.44, sx, 0.42, 0.07), wood)
        for s in (-1, 1):
            m.add(box(x + s * (sx / 2 - 0.15), y, floor + 0.22, 0.08, 0.36, 0.44), (0.3, 0.32, 0.34))
        m.add(box(x, y + back * 0.24, floor + 0.72, sx, 0.05, 0.34), wood)

    if decks == 1:
        bench(0, a * 0.78, top + 0.05, width * 0.62, 1)
        for s in (-1, 1):
            m.add(tube(0.2, 0.09, 10, (s * width * 0.37, cabin_y + 0.9, top + height * 0.62), axis="X"), (0.85, 0.16, 0.04))
    else:
        roof, long, half = z + 0.07, cabin_length * 0.72 * 1.06, width * 0.31
        for y in (-3.2, -1.2, 0.8, 2.8, 4.8):
            bench(-width * 0.16, cabin_y + y - 0.8, roof, width * 0.26, 1)
            bench(width * 0.16, cabin_y + y - 0.8, roof, width * 0.26, 1)
        ends = [(-half, -long / 2 + 0.15), (half, -long / 2 + 0.15), (half, long / 2 - 0.15), (-half, long / 2 - 0.15)]
        for (x0, y0), (x1, y1) in zip(ends, ends[1:] + ends[:1]):
            n = max(2, round(math.hypot(x1 - x0, y1 - y0) / 1.4))
            for h in (0.55, 1.05):
                m.add(box((x0 + x1) / 2, cabin_y + (y0 + y1) / 2, roof + h, abs(x1 - x0) + 0.05, abs(y1 - y0) + 0.05, 0.05), CHROME)
            for i in range(n):
                m.add(tube(0.022, 1.05, 5, (x0 + (x1 - x0) * i / n, cabin_y + y0 + (y1 - y0) * i / n, roof + 0.52)), CHROME)
        for s in (-1, 1):
            for y in (-3.5, 1.0, 5.5):
                m.add(tube(0.34, 0.12, 12, (s * width * 0.37, cabin_y + y, 1.29 + height * 0.8), axis="X"), (0.85, 0.16, 0.04))
                m.add(tube(0.17, 0.14, 10, (s * width * 0.37, cabin_y + y, 1.29 + height * 0.8), axis="X"), WHITE)
    return m.finish()


models = [
    sedan("car_sedan"), hatch(), suv(), van(), sedan("car_taxi", True), coupe(), supercar(), pickup(), sedan("car_police", police=True), van("car_ambulance", True), fire_truck(), truck(), bus(),
    far("car_far", 4.4, 1.8, 1.4, (0.2, 2.6)), far("truck_far", 7.6, 2.4, 2.8, (0, 7.2)), far("bus_far", 11.6, 2.5, 2.9, (0, 11.2)),
    boat("boat_motor", 8.5, 2.7, 0.2, 3.0, 1.25, 1), boat("boat_ferry", 23, 5.4, 1.0, 15, 1.75, 2),
    *people(), signal(), lamp(), *trees(),
]
for o in models:
    print(f"{o.name:16} {len(o.data.polygons):5} triangles")
if __name__ == "__main__" or not os.environ.get("STREET_KEEP"):
    target = os.path.abspath(os.path.join(ROOT, "public", "models", "street.glb"))
    bpy.ops.export_scene.gltf(filepath=target, export_format="GLB", export_yup=True, export_vertex_color="ACTIVE", export_materials="NONE", export_texcoords=True, export_normals=True, export_animations=False, export_skins=False)
    pack(target)
    print("saved", os.path.getsize(target) // 1024, "KB")
