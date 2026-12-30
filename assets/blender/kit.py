"""Shapes and the mesh collector shared by the other scripts of this folder."""
import math

import bpy  # first: it makes the two modules below available
import bmesh
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

WHITE, GLASS, BLACK, TRIM = (1, 1, 1), (0.018, 0.028, 0.04), (0.012, 0.012, 0.014), (0.035, 0.037, 0.04)
RIM, CHROME = (0.42, 0.44, 0.47), (0.5, 0.52, 0.55)
HEAD, TAIL = (0.6, 0.66, 0.7), (0.45, 0.015, 0.01)
HAIR, SHIRT, PANTS, SKIN = 0.2, 0.4, 0.6, 1

bpy.ops.wm.read_factory_settings(use_empty=True)
MATERIAL = bpy.data.materials.new("street")
MATERIAL.use_nodes = True
_nodes = MATERIAL.node_tree
_attribute = _nodes.nodes.new("ShaderNodeVertexColor")
_attribute.layer_name = "Color"
_nodes.links.new(_attribute.outputs["Color"], _nodes.nodes["Principled BSDF"].inputs["Base Color"])
_nodes.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.35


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

    def picture(self, points, cell):
        """A side with a piece of public/models/signs.webp. cell: left, top, width and height on the 1024 x 704 sheet. Alpha 0 tells the shader."""
        x, y, w, h = cell
        face = self.bm.faces.new([self.bm.verts.new(p) for p in points])
        for loop, (u, v) in zip(face.loops, ((x, y + h), (x + w, y + h), (x + w, y), (x, y))):
            loop[self.col] = (1, 1, 1, 0)
            loop[self.uv].uv = (u / 1024, 1 - v / 704)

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


def lerp(a, b, t):
    return Vector(a) + (Vector(b) - Vector(a)) * t


def stick(a, b, r1, r2=None, sides=6):
    """A round bar between two points."""
    a, b = Vector(a), Vector(b)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=sides, radius1=r1, radius2=r1 if r2 is None else r2, depth=(b - a).length,
                          matrix=Matrix.Translation((a + b) / 2) @ (b - a).to_track_quat("Z", "Y").to_matrix().to_4x4())
    return bm


def loft(sections, sides=10):
    """Body from ellipses across the Y axis: (y, half width, middle height, half height)."""
    bm = bmesh.new()
    rings = [[bm.verts.new((w * math.sin(i / sides * math.tau), y, z + h * math.cos(i / sides * math.tau))) for i in range(sides)] for y, w, z, h in sections]
    for a, b in zip(rings, rings[1:]):
        for i in range(sides):
            bm.faces.new((a[i], a[(i + 1) % sides], b[(i + 1) % sides], b[i]))
    bm.faces.new(rings[0])
    bm.faces.new(rings[-1])
    return bm


def painted(m, part, color, **o):
    """Adds a part and colours each face by its middle and its normal."""
    m.bm.faces.ensure_lookup_table()
    n = len(m.bm.faces)
    m.add(part, WHITE, **o)
    m.bm.faces.ensure_lookup_table()
    for f in m.bm.faces[n:]:
        f.normal_update()
        c = color(f.calc_center_median(), f.normal)
        for loop in f.loops:
            loop[m.col] = (*c, 1)
