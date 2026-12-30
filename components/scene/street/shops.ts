import * as THREE from "three";
import { hash01 } from "@/sim/rng";
import { uniforms } from "../materials";
import { Batch } from "./batch";
import { patched, type StreetModels } from "./models";
import { BRANDS, METRE, SHOP_MODELS, spotOf, type Place } from "./places";

let sheet: THREE.Texture | null = null;
/** Signs, windows and price boards drawn in Figma. Until the file is there the boards are white. */
function signs() {
  if (sheet) return sheet;
  sheet = new THREE.TextureLoader().load("/models/signs.webp");
  sheet.flipY = false; sheet.colorSpace = THREE.SRGBColorSpace; sheet.anisotropy = 8;
  return sheet;
}
/** Colour alpha 0 marks a picture. aState moves the sign (xy) and the window (zw) of a shop to its brand. The other codes are explained in assets/blender/shops.py. */
const shopMaterial = () => patched("shop", null,
  {
    head: "varying float vPicture;",
    color: "vColor.rgb *= mix(vec3(1.0), instanceColor, step(0.5, uv.x) * step(0.5, color.a)); vPicture = 1.0 - color.a; if (color.a < 0.5) vCode = uv + (uv.y < 0.2 ? aState.xy : aState.zw);",
  },
  {
    head: "uniform sampler2D uSigns; varying float vPicture;",
    color: "if (vPicture > 0.5) diffuseColor.rgb = texture2D(uSigns, vCode).rgb;",
    glow: `if (vPicture > 0.5) totalEmissiveRadiance += diffuseColor.rgb * (0.12 + 0.95 * uNight);
    else if (vCode.y > 0.75) totalEmissiveRadiance += diffuseColor.rgb * (0.1 + 2.6 * uNight);
    else if (vCode.y > 0.25) totalEmissiveRadiance += diffuseColor.rgb * (0.25 + 1.4 * uNight);
    else if (vCode.y > 0.03) totalEmissiveRadiance += vec3(1.0, 0.7, 0.38) * uNight * 0.85;
    else totalEmissiveRadiance += diffuseColor.rgb * uNight * 0.09;`,
    snow: "vPicture > 0.5 || vCode.y > 0.03 ? 0.0 : mix(0.45, 1.0, smoothstep(0.02, 0.12, vPlace.y))",
  }, { uSigns: { value: signs() } });

/** Somebody who stays at a place: at a table, at a vacuum cleaner, at the entrance. */
export interface Guest { x: number; y: number; z: number; dx: number; dz: number; sits: boolean; kind: number; order: number; id: number }
/** Heights above the ground of the city, so lots never flicker through it. */
export const BASE = 0.004;
const WORKER = 12, SITTING = [0, 1, 2, 3, 4, 11];
export function guests(p: Place): Guest[] {
  const out: Guest[] = [];
  const add = (x: number, y: number, tx: number, ty: number, floor: number, sits: boolean, kind = -1) => {
    const n = out.length, [wx, wz] = spotOf(p, x, y), [ax, az] = spotOf(p, tx, ty), l = Math.hypot(ax - wx, az - wz) || 1, id = p.seed * 7 + n;
    out.push({ x: wx, z: wz, y: BASE + floor * METRE, dx: (ax - wx) / l, dz: (az - wz) / l, sits, kind: kind >= 0 ? kind : SITTING[Math.floor(hash01(id, 61) * SITTING.length)], order: hash01(id, 62), id });
  };
  for (const s of p.shops) if (BRANDS[s.brand].set === "set_cafe") for (const [tx, ty] of [[-3.6, -6.1], [-0.6, -6.4]]) for (const side of [-1, 1]) add(s.x + tx + side * 0.8, ty, s.x + tx, ty, 0.04, true);
  if (p.kind === "burger") for (const [x, y] of [[-5.6, -7.4], [-2.4, -8.6], [4.8, -7.4], [-5.6, -11.6], [4.8, -11.6]]) for (const side of [-1, 1]) add(x + (hash01(p.seed, x, side) - 0.5) * 0.7, y + side * 0.7, x, y, 0.16, true);
  if (p.kind === "wash") { add(9.9, -0.6, 11.5, 0.6, 0.03, false, WORKER); for (const x of vacuums(p)) add(x + 1.45, -5.2, x + 0.4, -5.6, 0.03, false); }
  if (p.kind === "fuel") add(4.4, 6.2, 3.4, 0, 0.03, false, WORKER);
  return out.filter((g) => !g.sits || g.order < 0.75);
}
/** Middle of the taken places at the vacuum cleaners of a car wash. */
export const vacuums = (p: Place) => [-3.8, 0, 3.8].filter((x) => hash01(p.seed, Math.round(x * 10), 63) < 0.7);

const POOLS: Record<Place["kind"], [number, number, number, number][]> = { shops: [[-12.6, -6.5, 1.25, 0.42], [-1.25, -6.5, 1.25, 0.42], [10.1, -6.5, 1.25, 0.42]], wash: [[-3, 4, 1.5, 0.5], [4, 4, 1.5, 0.5]], fuel: [[-4, -2, 1.9, 0.6], [4, -2, 1.9, 0.6], [2, 4.5, 1.6, 0.4]], burger: [[-3, -6, 1.7, 0.45], [4, -6, 1.7, 0.45]] };

/** Draws the businesses: full models near the camera, simple ones in the distance and simple ones that only throw shadows. */
export class Shops {
  readonly group = new THREE.Group();
  private batches = new Map<string, Batch>();
  private material = shopMaterial();
  private ghost = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  private casters: THREE.InstancedMesh[] = [];
  private white = new THREE.Color(1, 1, 1);
  private red = new THREE.Color(0xd9321f);
  private tints = BRANDS.map((b) => new THREE.Color(b.tint));
  private places: Place[] = [];
  private turn = 0;
  /** The shadows of the city have to be drawn again. */
  changed = false;

  constructor(private models: StreetModels) {
    for (const [name, geometry] of Object.entries(models)) if (/^(shop|lot|set|wash|foam)/.test(name)) {
      const b = new Batch(name, geometry, this.material, name === "foam" ? 12 : name === "shop_far" ? 60 : 40);
      b.mesh.receiveShadow = name !== "foam" && name !== "wash_brush";
      this.batches.set(name, b);
      this.group.add(b.mesh);
    }
  }
  open(places: Place[]) {
    this.places = places; this.changed = true;
    this.clear();
    const lists = new Map<string, Place[]>(), m = new THREE.Matrix4();
    for (const p of places) if (p.kind !== "shops") lists.set(p.kind, [...(lists.get(p.kind) ?? []), p]);
    const put = (name: string, at: [number, number, Place][]) => {
      const geometry = this.models[name];
      if (!geometry || !at.length) return;
      const mesh = new THREE.InstancedMesh(geometry, this.ghost, at.length);
      at.forEach(([x, z, p], i) => mesh.setMatrixAt(i, m.set(p.dz * METRE, 0, p.dx * METRE, x, 0, METRE, 0, BASE, -p.dx * METRE, 0, p.dz * METRE, z, 0, 0, 0, 1)));
      mesh.castShadow = true; mesh.name = "shadow_" + name; mesh.computeBoundingSphere();
      this.casters.push(mesh); this.group.add(mesh);
    };
    for (const [kind, list] of lists) put(`lot_${kind}_far`, list.map((p) => [p.x, p.z, p]));
    put("shop_far", places.flatMap((p) => p.shops.map((s): [number, number, Place] => [...spotOf(p, s.x, 0), p])));
  }
  /** Foam on a car in the wash. x: metres along the lot, the cars drive from plus to minus. */
  foam(p: Place, x: number, at: { x: number; z: number; dx: number; dz: number }) {
    const amount = Math.min(1, Math.max(0, (4.6 - x) / 2.2)) * Math.min(1, Math.max(0, (x + 3.6) / 2.4));
    if (amount > 0.02) this.batches.get("foam")?.add(at.x, BASE - (1 - amount) * 0.05, at.z, at.dx, at.dz, METRE * (0.72 + 0.28 * amount), this.white);
  }
  frame(dt: number, reach: number, away: (x: number, z: number) => number, seen: (x: number, z: number, r: number) => boolean, ground: Batch, washing: (p: Place) => boolean) {
    this.turn = (this.turn + dt * 7) % (Math.PI * 200);
    const night = uniforms.uNight.value, w = 1024, h = 704;
    for (const p of this.places) {
      if (!seen(p.x, p.z, 2.4)) continue;
      const near = away(p.x, p.z) < reach, put = (name: string, x: number, y: number, tint = this.white, a = 0, b = 0, c = 0, d = 0) => { const [wx, wz] = spotOf(p, x, y); this.batches.get(name)?.add(wx, near ? BASE : BASE * 4, wz, p.dx, p.dz, METRE, tint, a, b, c, d); };
      put(`lot_${p.kind}${near ? "" : "_far"}`, 0, 0, this.red);
      for (const s of p.shops) {
        const b = BRANDS[s.brand], tint = this.tints[s.brand];
        put(near ? SHOP_MODELS[s.model] : "shop_far", s.x, 0, tint, ((b.sign % 4) * 256) / w, (Math.floor(b.sign / 4) * 64) / h, ((b.window % 4) * 256) / w, (Math.floor(b.window / 4) * 128) / h);
        if (near && b.set) put(b.set, s.x, 0, tint);
      }
      if (near && p.kind === "wash") {
        const a = washing(p) ? this.turn : 0;
        for (const x of [3.4, -1.2]) for (const side of [-1, 1]) { const [wx, wz] = spotOf(p, x, 5 + side * 1.55); this.batches.get("wash_brush")?.add(wx, BASE, wz, Math.sin(a * side), Math.cos(a * side), METRE, this.white); }
      }
      if (night > 0.03) for (const [x, y, size, power] of POOLS[p.kind]) { const [wx, wz] = spotOf(p, x, y); ground.add(wx, p.kind === "burger" ? 0.024 : 0.014, wz, 0, 1, size, null, 0, power); }
    }
    for (const b of this.batches.values()) b.flush();
  }
  private clear() { for (const m of this.casters) { this.group.remove(m); m.dispose(); } this.casters = []; }
  dispose() { this.clear(); for (const b of this.batches.values()) b.dispose(); this.material.dispose(); this.ghost.dispose(); }
}
