"""Halves a .glb: normals in 4 bytes, colours in 4 and codes in 4 instead of 36 (glTF extension KHR_mesh_quantization)."""
import json
import struct

import numpy as np

KINDS = {5121: np.uint8, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
WIDTH = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}


def pack(path):
    raw = open(path, "rb").read()
    size = struct.unpack("<I", raw[12:16])[0]
    doc, data = json.loads(raw[20:20 + size]), raw[28 + size:]

    def read(i):
        a = doc["accessors"][i]
        view, n = doc["bufferViews"][a["bufferView"]], WIDTH[a["type"]]
        kind = KINDS[a["componentType"]]
        out = np.frombuffer(data, kind, a["count"] * n, view.get("byteOffset", 0) + a.get("byteOffset", 0)).reshape(-1, n)
        return out / np.iinfo(kind).max if a.get("normalized") else out

    accessors, views, blob = [], [], bytearray()

    def write(values, component, shape, target, normalized=False, limits=False):
        views.append({"buffer": 0, "byteOffset": len(blob), "byteLength": values.nbytes, "target": target})
        a = {"bufferView": len(views) - 1, "componentType": component, "count": len(values), "type": shape}
        if normalized:
            a["normalized"] = True
        if limits:
            a["min"], a["max"] = values.min(0).tolist(), values.max(0).tolist()
        blob.extend(values.tobytes())
        blob.extend(b"\0" * (-len(blob) % 4))
        accessors.append(a)
        return len(accessors) - 1

    for mesh in doc["meshes"]:
        for p in mesh["primitives"]:
            at = p["attributes"]
            place, normal = read(at["POSITION"]).astype(np.float32), np.rint(read(at["NORMAL"]) * 127).astype(np.int8)
            color, code = np.rint(np.clip(read(at["COLOR_0"]), 0, 1) * 255).astype(np.uint8), np.rint(np.clip(read(at["TEXCOORD_0"]), 0, 1) * 65535).astype(np.uint16)
            if color.shape[1] == 3:
                color = np.pad(color, ((0, 0), (0, 1)), constant_values=255)
            rows = np.concatenate([place.view(np.uint8).reshape(len(place), -1), np.pad(normal, ((0, 0), (0, 1))).view(np.uint8), color, code.view(np.uint8).reshape(len(code), -1)], 1)
            _, first, back = np.unique(rows, axis=0, return_index=True, return_inverse=True)
            order = np.argsort(first)
            rank = np.empty_like(order)
            rank[order] = np.arange(len(order))
            keep, index = first[order], rank[back.reshape(-1)][read(p["indices"]).reshape(-1)]
            stride = lambda v: np.pad(v, ((0, 0), (0, 1)))
            p["attributes"] = {"POSITION": write(place[keep], 5126, "VEC3", 34962, limits=True), "NORMAL": write(stride(normal[keep]), 5120, "VEC3", 34962, True),
                               "COLOR_0": write(color[keep], 5121, "VEC4", 34962, True), "TEXCOORD_0": write(code[keep], 5123, "VEC2", 34962, True)}
            views[accessors[p["attributes"]["NORMAL"]]["bufferView"]]["byteStride"] = 4
            wide = len(keep) > 65535
            p["indices"] = write(index.reshape(-1, 1).astype(np.uint32 if wide else np.uint16), 5125 if wide else 5123, "SCALAR", 34963)
    doc.update(accessors=accessors, bufferViews=views, buffers=[{"byteLength": len(blob)}], extensionsUsed=["KHR_mesh_quantization"], extensionsRequired=["KHR_mesh_quantization"])
    text = json.dumps(doc, separators=(",", ":")).encode()
    text += b" " * (-len(text) % 4)
    with open(path, "wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2, 28 + len(text) + len(blob)) + struct.pack("<II", len(text), 0x4E4F534A) + text + struct.pack("<II", len(blob), 0x004E4942) + blob)
