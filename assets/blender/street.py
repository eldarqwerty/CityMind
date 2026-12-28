"""
Street models of CityMind: cars, a bus, pedestrians, a traffic light and a lamp.

  pip install bpy        (Blender as a Python module), then
  python assets/blender/street.py [preview.png]

Writes public/models/street.glb. Sizes are metres, the front looks along -Y, which becomes +Z in glTF.
Colours are stored per vertex. The UV channel carries two codes for the shaders in components/scene/street.ts:
  u  part that takes a colour of the instance   0 none, 1 paint | people: 1/3 shirt, 2/3 trousers, 1 skin
  v  moving or shining part                     vehicles: 1/2 tail light, 1 head light
                                                people: 1/4 and 1/2 legs, 3/4 and 1 arms
                                                traffic light: 1/3 red, 2/3 yellow, 1 green | lamp: 1 glow
"""
import math
import os
import sys

import bpy  # first: it makes the two modules below available
import bmesh
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..")
WHITE, GLASS, BLACK, TRIM = (1, 1, 1), (0.018, 0.028, 0.04), (0.012, 0.012, 0.014), (0.035, 0.037, 0.04)
RIM, CHROME = (0.42, 0.44, 0.47), (0.5, 0.52, 0.55)
HEAD, TAIL = (0.6, 0.66, 0.7), (0.45, 0.015, 0.01)
SHIRT, PANTS, SKIN = 1 / 3, 2 / 3, 1


class Model:
    """Collects parts into one mesh with a colour and two codes per face."""

    def __init__(self, name):
        self.name, self.bm, self.shell = name, bmesh.new(), None
        self.col = self.bm.loops.layers.float_color.new("Color")
        self.uv = self.bm.loops.layers.uv.new("UVMap")

    def _paint(self, faces, color, u, v, smooth):
        for f in faces:
            f.smooth = smooth
            for loop in f.loops:
                loop[self.col] = (*color, 1)
                loop[self.uv].uv = (u, 1 - v)

    def add(self, part, color, u=0.0, v=0.0, smooth=False, bevel=0.0, segments=1):
        """Moves a temporary bmesh into the model."""
        if bevel:
            edges = [e for e in part.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > 0.5]
            bmesh.ops.bevel(part, geom=edges, offset=bevel, segments=segments, affect="EDGES", profile=0.6)
        bmesh.ops.recalc_face_normals(part, faces=part.faces)
        self.shell = self.shell or BVHTree.FromBMesh(part)  # the first part of a car is its body
        verts = {p: self.bm.verts.new(p.co) for p in part.verts}
        faces = [self.bm.faces.new([verts[p] for p in f.verts]) for f in part.faces]
        self._paint(faces, color, u, v, smooth)
        part.free()

    def quad(self, points, color, u=0.0, v=0.0):
        """One visible side. Points go counterclockwise when seen from outside."""
        self._paint([self.bm.faces.new([self.bm.verts.new(p) for p in points])], color, u, v, False)

    def finish(self):
        mesh = bpy.data.meshes.new(self.name)
        bmesh.ops.triangulate(self.bm, faces=self.bm.faces)
        self.bm.to_mesh(mesh)
        self.bm.free()
        obj = bpy.data.objects.new(self.name, mesh)
        bpy.context.collection.objects.link(obj)
        mesh.color_attributes.active_color_index = 0
        mesh.materials.append(MATERIAL)
        return obj


def hexa(corners):
    """Block from 8 corners: 4 of the bottom and 4 of the top, in the same order."""
    bm = bmesh.new()
    v = [bm.verts.new(c) for c in corners]
    for f in ((3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)):
        bm.faces.new([v[i] for i in f])
    return bm


def box(x, y, z, sx, sy, sz, top=1.0, top_y=None):
    """Centre in x and y, bottom in z. The top can be narrower."""
    a, b, c, d = sx / 2, sy / 2, sx / 2 * top, sy / 2 * (top if top_y is None else top_y)
    return hexa([(x - a, y - b, z), (x + a, y - b, z), (x + a, y + b, z), (x - a, y + b, z),
                 (x - c, y - d, z + sz), (x + c, y - d, z + sz), (x + c, y + d, z + sz), (x - c, y + d, z + sz)])


def tube(radius, depth, sides, at, axis="Z", tip=None):
    bm = bmesh.new()
    turn = {"X": Matrix.Rotation(math.pi / 2, 4, "Y"), "Y": Matrix.Rotation(math.pi / 2, 4, "X"), "Z": Matrix.Identity(4)}[axis]
    bmesh.ops.create_cone(bm, cap_ends=True, segments=sides, radius1=radius, radius2=radius if tip is None else tip, depth=depth, matrix=Matrix.Translation(at) @ turn)
    return bm


def ball(radius, at, scale=(1, 1, 1), u=8, v=6):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=u, v_segments=v, radius=radius, matrix=Matrix.Translation(at) @ Matrix.Diagonal((*scale, 1)))
    return bm


def hull(sections):
    """Body shell from cross sections along the car: (y, half width, bottom, side height, half width on top, top height)."""
    bm = bmesh.new()
    rings = [[bm.verts.new(p) for p in ((-w * 0.94, y, lo), (-w, y, lo + (side - lo) * 0.45), (-w * 0.985, y, side), (-t, y, top),
                                        (t, y, top), (w * 0.985, y, side), (w, y, lo + (side - lo) * 0.45), (w * 0.94, y, lo))]
             for y, w, lo, side, t, top in sections]
    for a, b in zip(rings, rings[1:]):
        for i in range(8):
            bm.faces.new((a[i], a[(i + 1) % 8], b[(i + 1) % 8], b[i]))
    bm.faces.new(rings[0])
    bm.faces.new(rings[-1])
    return bm


def wheels(m, axles, track, radius, width=0.22, sides=12):
    for y in axles:
        for s in (-1, 1):
            x = s * track
            # Dark arch behind the wheel, tyre, rim and hub
            m.add(tube(radius * 1.2, 0.03, 14, (x + s * 0.018, y, radius * 1.06), "X"), BLACK)
            m.add(tube(radius, width, sides, (x - s * (width / 2 - 0.05), y, radius), "X"), TRIM)
            m.add(tube(radius * 0.64, 0.02, 10, (x + s * 0.056, y, radius), "X"), RIM)
            m.add(tube(radius * 0.2, 0.03, 6, (x + s * 0.062, y, radius), "X"), CHROME)


def lerp(a, b, t):
    return Vector(a) + (Vector(b) - Vector(a)) * t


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


def sedan(name, sign=False):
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


def van():
    m = Model("car_van")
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


def person(name, height, dress=False, hair=(0.05, 0.03, 0.02), long_hair=False, bag=None):
    """Upright figure. The shader swings the limbs around the hips and the shoulders."""
    m, k = Model(name), height / 1.76
    p = lambda x, y, z: (x * k, y * k, z * k)
    shoulder = 0.2 if not dress else 0.175
    for s, leg, arm in ((-1, 0.25, 1.0), (1, 0.5, 0.75)):
        x = s * 0.09
        m.add(tube(0.058 * k, 0.8 * k, 6, p(x, 0, 0.48), tip=0.085 * k), WHITE, SKIN if dress else PANTS, leg, smooth=True)
        m.add(box(x * k, -0.045 * k, 0, 0.1 * k, 0.27 * k, 0.09 * k, 0.8), BLACK, v=leg)
        m.add(tube(0.036 * k, 0.56 * k, 6, p(s * (shoulder + 0.035), 0, 1.13), tip=0.052 * k), WHITE, SHIRT, arm, smooth=True)
        m.add(ball(0.045 * k, p(s * (shoulder + 0.035), 0, 0.82), u=6, v=4), WHITE, SKIN, arm, smooth=True)
    if dress:
        m.add(tube(0.25 * k, 0.56 * k, 9, p(0, 0, 0.8), tip=0.13 * k), WHITE, PANTS, smooth=True)
    else:
        m.add(box(0, 0, 0.82 * k, 0.31 * k, 0.2 * k, 0.16 * k), WHITE, PANTS, bevel=0.03 * k, smooth=True)
    waist = 0.27 if dress else 0.32
    m.add(hexa([p(-waist / 2, -0.09, 0.96), p(waist / 2, -0.09, 0.96), p(waist / 2, 0.09, 0.96), p(-waist / 2, 0.09, 0.96),
                p(-shoulder, -0.1, 1.44), p(shoulder, -0.1, 1.44), p(shoulder, 0.1, 1.44), p(-shoulder, 0.1, 1.44)]), WHITE, SHIRT, bevel=0.045 * k, segments=2, smooth=True)
    m.add(tube(0.05 * k, 0.12 * k, 6, p(0, 0, 1.48)), WHITE, SKIN, smooth=True)
    grow = 1.18 if height < 1.4 else 1
    m.add(ball(0.105 * k * grow, p(0, -0.005, 1.63), (0.92, 1, 1.18), 8, 7), WHITE, SKIN, smooth=True)
    m.add(ball(0.114 * k * grow, p(0, 0.022, 1.66), (0.96, 1, 1.12), 8, 6), hair, smooth=True)
    if long_hair:
        m.add(box(0, 0.085 * k, 1.36 * k, 0.17 * k, 0.07 * k, 0.32 * k), hair, bevel=0.025 * k, smooth=True)
    if bag:
        m.add(box(0, 0.16 * k, 1.02 * k, 0.27 * k, 0.15 * k, 0.4 * k, 0.86), bag, bevel=0.04 * k, smooth=True)
    return m.finish()


def person_far():
    """A few boxes with the same codes, for people who are only some pixels high."""
    m = Model("person_far")
    for s, leg, arm in ((-1, 0.25, 1.0), (1, 0.5, 0.75)):
        m.add(box(s * 0.08, 0, 0, 0.13, 0.15, 0.88), WHITE, PANTS, leg)
        m.add(box(s * 0.24, 0, 0.82, 0.09, 0.1, 0.6), WHITE, SHIRT, arm)
    m.add(box(0, 0, 0.88, 0.36, 0.2, 0.58), WHITE, SHIRT)
    m.add(box(0, 0, 1.48, 0.19, 0.21, 0.28), (0.45, 0.4, 0.38), SKIN)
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


def preview(path, objects):
    """Contact sheet for a look at the models, painted like in the game."""
    paint = [(0.55, 0.05, 0.04), (0.05, 0.16, 0.35), (0.75, 0.76, 0.78), (0.03, 0.035, 0.04), (0.85, 0.5, 0.04), (0.85, 0.5, 0.04)]
    places = {"car_sedan": (-6, 0), "car_hatch": (-3, 0), "car_suv": (0, 0), "car_van": (3, 0), "car_taxi": (6, 0), "bus": (-9.6, 3.2), "car_far": (9, 0), "bus_far": (12.4, 3.2),
              "person_man": (-2.6, -4.6), "person_woman": (-1.4, -4.6), "person_child": (-0.4, -4.6), "person_student": (0.6, -4.6), "person_far": (1.5, -4.6), "signal": (2.6, -4.6), "lamp": (4.4, -4)}
    scene = bpy.context.scene
    copies = []
    for i, o in enumerate(objects):
        c = o.copy(); c.data = o.data.copy(); scene.collection.objects.link(c); copies.append(c)
        c.location = (*places[o.name], 0); c.rotation_euler.z = 0.55 if not o.name.startswith("person") else 0.4
        col, uv = c.data.color_attributes[0].data, c.data.uv_layers[0].data
        for a, b in zip(col, uv):
            u = b.uv[0]
            if u > 0.01:
                a.color = (*({1: (0.1, 0.35, 0.4), 2: (0.06, 0.08, 0.14), 3: (0.62, 0.36, 0.24)}[round(u * 3)] if o.name.startswith("person") else paint[i % 6]), 1)
        o.hide_render = True
    bpy.ops.mesh.primitive_plane_add(size=200)
    ground = bpy.context.object
    floor = bpy.data.materials.new("floor"); floor.use_nodes = True
    floor.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.35, 0.36, 0.38, 1); ground.data.materials.append(floor)
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN")); sun.data.energy = 3.2; sun.data.angle = 0.1; sun.rotation_euler = (0.7, 0.25, 0.5); scene.collection.objects.link(sun)
    world = bpy.data.worlds.new("w"); world.use_nodes = True; world.node_tree.nodes["Background"].inputs[0].default_value = (0.55, 0.68, 0.85, 1); world.node_tree.nodes["Background"].inputs[1].default_value = 0.7; scene.world = world
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); scene.collection.objects.link(cam); scene.camera = cam
    cam.data.lens = 48; cam.location = (1.4, -21, 9.5); cam.rotation_euler = (Vector((0.9, 0.4, 0.9)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    scene.render.engine = "CYCLES"; scene.cycles.samples = 24; scene.cycles.use_denoising = False
    scene.view_settings.view_transform = "Standard"
    scene.render.resolution_x, scene.render.resolution_y, scene.render.filepath = 1800, 800, os.path.abspath(path)
    bpy.ops.render.render(write_still=True)


bpy.ops.wm.read_factory_settings(use_empty=True)
MATERIAL = bpy.data.materials.new("street")
MATERIAL.use_nodes = True
_nodes = MATERIAL.node_tree
_attribute = _nodes.nodes.new("ShaderNodeVertexColor")
_attribute.layer_name = "Color"
_nodes.links.new(_attribute.outputs["Color"], _nodes.nodes["Principled BSDF"].inputs["Base Color"])
_nodes.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.35

models = [
    sedan("car_sedan"), hatch(), suv(), van(), sedan("car_taxi", True), bus(), far("car_far", 4.4, 1.8, 1.4, (0.2, 2.6)), far("bus_far", 11.6, 2.5, 2.9, (0, 11.2)),
    person("person_man", 1.8), person("person_woman", 1.68, True, (0.12, 0.05, 0.02), True), person("person_child", 1.25, hair=(0.2, 0.1, 0.04)), person("person_student", 1.74, hair=(0.03, 0.02, 0.02), bag=(0.09, 0.12, 0.16)), person_far(),
    signal(), lamp(),
]
for o in models:
    print(f"{o.name:16} {len(o.data.polygons):5} triangles")
target = os.path.abspath(os.path.join(ROOT, "public", "models", "street.glb"))
bpy.ops.export_scene.gltf(filepath=target, export_format="GLB", export_yup=True, export_vertex_color="ACTIVE", export_materials="NONE", export_texcoords=True, export_normals=True, export_animations=False, export_skins=False)
print("saved", os.path.getsize(target) // 1024, "KB")
if len(sys.argv) > 1 and sys.argv[-1].endswith(".png"):
    preview(sys.argv[-1], models)
