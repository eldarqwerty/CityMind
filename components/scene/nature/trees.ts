import * as THREE from "three";
import { hash01 } from "@/sim/rng";

/**
 * Every tree has two shapes. The simple one is part of a static mesh and throws the shadow, the detailed one from Blender
 * replaces it near the camera. Both sides use the same distance, so a tree is always drawn exactly once.
 */
export const TREES = ["tree_linden", "tree_birch", "tree_poplar", "tree_spruce", "tree_shrub", "rock"] as const;
export const enum Tree { Linden, Birch, Poplar, Spruce, Shrub, Rock }
export interface Spot { x: number; y: number; z: number; s: number; h: number; turn: number; kind: Tree; color: THREE.Color; order: number }

/** Distance at which the detailed trees begin. Zero until their file is loaded. */
export const nearTrees = { value: 0 };
/** The same value as uSnow in materials.ts, which imports this file. */
export const snow = { value: 0 };
/** Share of the planted trees that the present quality level shows. */
export const planted = { share: 1 };
/** All places by their owner: a chunk of the city, free land, the surroundings. */
export const spots = new Map<string, Spot[]>();

/** Neighbours tend to be of one kind. */
export function kindAt(x: number, z: number): Tree {
  const r = 0.6 * hash01(Math.floor(x / 7), Math.floor(z / 7), 81) + 0.4 * hash01(Math.round(x * 50), Math.round(z * 50), 82);
  return r < 0.42 ? Tree.Linden : r < 0.58 ? Tree.Birch : r < 0.74 ? Tree.Poplar : Tree.Spruce;
}
/** Proportions of the simple shape, close to those of the detailed models. */
export const FAR: Record<number, [number, number]> = { [Tree.Linden]: [1.22, 1], [Tree.Birch]: [0.86, 1.05], [Tree.Poplar]: [0.6, 1.24], [Tree.Spruce]: [1, 1] };
const base = new THREE.Color();
export function leafColor(kind: Tree, r: number, out = new THREE.Color()) {
  const [h, s, l] = kind === Tree.Birch ? [0.2, 0.34, 0.76] : kind === Tree.Poplar ? [0.26, 0.2, 0.72] : kind === Tree.Spruce ? [0.42, 0.12, 0.72] : [0.25, 0.26, 0.74];
  return out.copy(base.setHSL(h + 0.05 * r, s, l + 0.16 * (r - 0.4)));
}

const paint = (g: THREE.BufferGeometry, low: number, high: number) => {
  const flat = g.index ? g.toNonIndexed() : g, p = flat.getAttribute("position"), color = new Float32Array(p.count * 3), a = new THREE.Color(low), b = new THREE.Color(high), c = new THREE.Color();
  flat.computeBoundingBox();
  const { min, max } = flat.boundingBox!;
  for (let i = 0; i < p.count; i += 3) {
    // One shade per face: dark below, light above
    const y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3;
    c.copy(a).lerp(b, (y - min.y) / (max.y - min.y));
    for (let k = 0; k < 3; k++) c.toArray(color, (i + k) * 3);
  }
  flat.setAttribute("color", new THREE.BufferAttribute(color, 3));
  flat.computeVertexNormals();
  if (flat !== g) g.dispose();
  return flat;
};
function merge(parts: THREE.BufferGeometry[]) {
  const out = new THREE.BufferGeometry();
  for (const name of ["position", "normal", "color"]) out.setAttribute(name, new THREE.Float32BufferAttribute(parts.flatMap((g) => [...g.getAttribute(name).array]), 3));
  for (const g of parts) g.dispose();
  return out;
}
export const leafyGeometry = () => merge([
  paint(new THREE.CylinderGeometry(0.02, 0.034, 0.34, 5, 1, true).translate(0, 0.15, 0), 0x5b4331, 0x6b4f3a),
  paint(new THREE.IcosahedronGeometry(0.2, 0).scale(1, 0.95, 1).translate(0.06, 0.42, 0.03), 0x2f6334, 0x4f8a4a),
  paint(new THREE.IcosahedronGeometry(0.17, 0).rotateY(1).translate(-0.09, 0.46, -0.05), 0x336a37, 0x579350),
  paint(new THREE.IcosahedronGeometry(0.185, 0).rotateY(2).translate(0.01, 0.64, 0), 0x457f43, 0x6fae60),
]);
export const spruceGeometry = () => merge([
  paint(new THREE.CylinderGeometry(0.014, 0.022, 0.16, 5, 1, true).translate(0, 0.06, 0), 0x4b3729, 0x5b4331),
  ...[0, 1, 2, 3].map((i) => paint(new THREE.ConeGeometry(0.19 - i * 0.038, 0.3, 7, 1, i > 0).rotateY(i).translate(0, 0.24 + i * 0.165, 0), 0x1b4a30, 0x3d7d50)),
]);
export function rockGeometry() {
  const g = new THREE.IcosahedronGeometry(1, 1), p = g.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = 0.78 + 0.42 * hash01(Math.round(x * 40), Math.round(y * 40), Math.round(z * 40));
    p.setXYZ(i, x * r, y * r * 0.62, z * r);
  }
  const out = paint(g, 0x857a68, 0xb3a78f);
  out.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(p.count * 2), 2));
  return out;
}

/** Simple trees disappear where the detailed ones stand. Shadows use another material and stay. */
export function treeMaterial() {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uNear = nearTrees; shader.uniforms.uSnow = snow;
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nuniform float uNear; varying float vRise;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvRise = normal.y;\n#ifdef USE_INSTANCING\nif (distance(cameraPosition, instanceMatrix[3].xyz) < uNear) transformed *= 0.0;\n#endif");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uSnow; varying float vRise;")
      .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.85, 0.92), uSnow * 0.88 * smoothstep(0.12, 0.5, vRise));");
  };
  return material;
}
