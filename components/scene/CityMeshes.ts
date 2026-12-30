import * as THREE from "three";
import { D, W, type Layout } from "@/sim/layout";
import { hash01 } from "@/sim/rng";
import { facadeMaterial, isPlain, plainMaterial, sharedGeometries, type Small } from "./materials";
import { FAR, kindAt, leafColor, planted, spots, Tree, treeMaterial, type Spot } from "./nature/trees";
import { isBusiness } from "@/sim/catalog";
import type { Decor } from "./grounds";
import { partsFor, type Geo, type Part, type SceneBuilding } from "./parts";

const NX = 5, NZ = 4;
/** Objects around the city belong to the nearest chunk. */
const chunkOf = (x: number, z: number) =>
  Math.max(0, Math.min(NX - 1, Math.floor((x / W) * NX))) + NX * Math.max(0, Math.min(NZ - 1, Math.floor((z / D) * NZ)));
const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();
const GREY = new THREE.Color(0x4a5058);

interface Chunk { key: string; main: THREE.Group; detail: THREE.Group; fine: THREE.Group; centre: THREE.Vector3 }

/**
 * All buildings and trees as instanced meshes grouped into map chunks. A change rebuilds only the chunks it
 * touches, chunks outside the view are culled and distant chunks drop their small details.
 */
export class CityMeshes {
  readonly group = new THREE.Group();
  private chunks: Chunk[] = [];
  /** [facades, plain parts], first of the buildings, then of their details */
  private materials = [[facadeMaterial(), plainMaterial()], [facadeMaterial(true), plainMaterial(true)]] as const;
  private leaves = treeMaterial();
  private trees: THREE.InstancedMesh[] = [];

  constructor(private layout: Layout) {
    for (let i = 0; i < NX * NZ; i++) {
      const main = new THREE.Group(), detail = new THREE.Group(), fine = new THREE.Group();
      this.group.add(main, detail, fine);
      this.chunks.push({
        key: "", main, detail, fine,
        centre: new THREE.Vector3(((i % NX) + 0.5) * (W / NX) - W / 2, 0, (Math.floor(i / NX) + 0.5) * (D / NZ) - D / 2),
      });
    }
  }

  /** Returns true when something visible changed, so that shadows can be refreshed. */
  update(buildings: SceneBuilding[], cleared: (x: number, z: number) => boolean): boolean {
    const lists: SceneBuilding[][] = this.chunks.map(() => []);
    for (const b of buildings) if (b.kind !== "road") lists[chunkOf(b.x + b.w / 2, b.z + b.d / 2)].push(b);
    let changed = false;
    this.chunks.forEach((chunk, i) => {
      const key = lists[i].map((b) => `${b.id}:${b.level}:${Math.floor(b.progress * 8)}:${b.disabled ? 1 : 0}:${b.height}`).join("|");
      if (key === chunk.key) return;
      chunk.key = key;
      changed = true;
      this.empty(chunk.main);
      this.empty(chunk.detail);
      this.empty(chunk.fine);
      const buckets = new Map<string, { part: Part; b: SceneBuilding }[]>();
      for (const b of lists[i]) {
        // Finished businesses have detailed models with cars and people, see street/shops.ts
        if (isBusiness(b.kind) && b.progress >= 1) continue;
        for (const part of (b as Partial<Decor>).parts ?? partsFor(b)) {
          if (part.move) continue;
          const thin = part.detail && Math.max(part.sx, part.sz) < 0.16, id = (thin && part.geo === "cyl" ? "post" : part.detail && part.geo === "dome" && part.sx < 0.5 ? "bush" : part.detail && part.geo === "box" ? "slab" : part.geo) + (part.geo !== "tree" && isPlain(part.style ?? 0, part.sx, part.sy, part.sz, part.y) ? "=" : "") + (part.detail === 2 ? "*" : part.detail ? "+" : "");
          let list = buckets.get(id);
          if (!list) buckets.set(id, (list = []));
          list.push({ part, b });
        }
      }
      for (const [id, list] of buckets) {
        const detail = /[+*]$/.test(id), geo = id.replace(/[=+*]/g, "") as Geo | Small, plain = id.includes("=");
        if (geo !== "tree") (id.endsWith("*") ? chunk.fine : detail ? chunk.detail : chunk.main).add(this.instanced(geo, list, detail, plain));
      }
      // Trees that belong to buildings
      const gardens = (buckets.get("tree+") ?? []).map(({ part, b }) => {
        const turn = (b.rot * Math.PI) / 2, cos = Math.cos(turn), sin = Math.sin(turn);
        return this.spot(b.x + b.w / 2 - W / 2 + part.x * cos + part.z * sin, part.y, b.z + b.d / 2 - D / 2 - part.x * sin + part.z * cos, part.sx, 0);
      });
      spots.set("gardens" + i, gardens);
      for (const mesh of this.simple(gardens)) chunk.detail.add(mesh);
    });
    if (changed || !this.trees.length) this.plant(cleared);
    return changed;
  }

  private instanced(geo: Geo | Small, list: { part: Part; b: SceneBuilding }[], detail: boolean, plain: boolean) {
    const source = sharedGeometries()[geo];
    const geometry = new THREE.BufferGeometry();
    geometry.index = source.index;
    for (const [name, attribute] of Object.entries(source.attributes)) geometry.setAttribute(name, attribute);
    const fx = new Float32Array(list.length * 4);
    const mesh = new THREE.InstancedMesh(geometry, this.materials[detail ? 1 : 0][plain ? 1 : 0], list.length);
    list.forEach(({ part, b }, i) => {
      const turn = (b.rot * Math.PI) / 2;
      const cos = Math.cos(turn), sin = Math.sin(turn);
      p.set(b.x + b.w / 2 - W / 2 + part.x * cos + part.z * sin, part.y, b.z + b.d / 2 - D / 2 - part.x * sin + part.z * cos);
      q.setFromEuler(e.set(part.rx, part.ry + turn, 0, "YXZ"));
      mesh.setMatrixAt(i, m.compose(p, q, s.set(part.sx, part.sy, part.sz)));
      c.setHex(part.color);
      if (b.disabled) c.lerp(GREY, 0.6);
      mesh.setColorAt(i, c);
      const lit = b.disabled || b.progress < 1 ? 0 : b.kind === "factory" || b.kind === "warehouse" ? 0.45 : part.style === 1 ? 0.55 : 0.42;
      fx.set([part.style, b.seed % 97, b.district, lit], i * 4);
    });
    geometry.setAttribute("aFx", new THREE.InstancedBufferAttribute(fx, 4));
    mesh.castShadow = !detail;
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    return mesh;
  }

  private spot(x: number, y: number, z: number, scale: number, order: number): Spot {
    const kind = kindAt(x, z), r = hash01(Math.round(x * 100), Math.round(z * 100), 5);
    return { x, y, z, s: scale, h: scale * (0.92 + 0.2 * r), turn: x * 9, kind, color: leafColor(kind, r), order };
  }
  /** Simple shapes for the distance and for shadows. Conifers need their own mesh. */
  private simple(list: Spot[]) {
    return ([["tree", false], ["spruce", true]] as const).flatMap(([geo, spruce]) => {
      const mine = list.filter((t) => (t.kind === Tree.Spruce) === spruce);
      if (!mine.length) return [];
      const mesh = new THREE.InstancedMesh(sharedGeometries()[geo], this.leaves, mine.length);
      mine.forEach((t, i) => {
        const [wide, high] = FAR[t.kind];
        mesh.setMatrixAt(i, m.compose(p.set(t.x, t.y, t.z), q.setFromEuler(e.set(0, t.turn, 0)), s.set(t.s * wide, t.h * high, t.s * wide)));
        mesh.setColorAt(i, t.color);
      });
      mesh.computeBoundingSphere();
      return [mesh];
    });
  }
  private plant(cleared: (x: number, z: number) => boolean) {
    for (const t of this.trees) { this.group.remove(t); t.dispose(); }
    const lists: Spot[][] = this.chunks.map(() => []);
    for (const t of this.layout.trees) if (!cleared(Math.floor(t.x), Math.floor(t.z))) lists[chunkOf(t.x, t.z)].push(this.spot(t.x - W / 2, 0, t.z - D / 2, t.s * 1.15, 0));
    this.trees = lists.flatMap((list, i) => {
      // Their order inside a mesh decides which trees a lower quality level leaves out
      for (const spruce of [true, false]) { const mine = list.filter((t) => (t.kind === Tree.Spruce) === spruce); mine.forEach((t, k) => { t.order = (k + 0.5) / mine.length; }); }
      spots.set("planted" + i, list);
      return this.simple(list);
    });
    for (const mesh of this.trees) { mesh.castShadow = true; this.group.add(mesh); }
  }

  /** Level of detail: small roof and street details only near the camera, trees thinned out far away. */
  lod(camera: THREE.Vector3, tier: "low" | "medium" | "high") {
    const reach = tier === "low" ? 0 : tier === "medium" ? 30 : 46;
    // Near blocks are drawn first and hide the pixels of those behind them, before anything else in the scene
    this.chunks.map((chunk) => ({ chunk, d: chunk.centre.distanceTo(camera) })).sort((a, b) => a.d - b.d).forEach(({ chunk }, i) => { for (const g of [chunk.main, chunk.detail, chunk.fine]) g.renderOrder = i - NX * NZ; });
    for (const chunk of this.chunks) { const d = chunk.centre.distanceTo(camera); chunk.detail.visible = d < reach; chunk.fine.visible = d < reach * 0.42; }
    planted.share = tier === "low" ? 0.45 : tier === "medium" ? 0.75 : 1;
    for (const t of this.trees) t.count = Math.round(t.instanceMatrix.count * planted.share);
  }

  private empty(group: THREE.Group) {
    for (const child of [...group.children] as THREE.InstancedMesh[]) {
      group.remove(child);
      // Attributes shared with other meshes stay in memory, only this instance data is released
      if (child.geometry.hasAttribute("aFx")) { child.geometry.deleteAttribute("aFx"); child.geometry.dispose(); }
      child.dispose();
    }
  }
  dispose() {
    for (const chunk of this.chunks) { this.empty(chunk.main); this.empty(chunk.detail); this.empty(chunk.fine); }
    for (const t of this.trees) t.dispose();
    this.chunks.forEach((_, i) => { spots.delete("gardens" + i); spots.delete("planted" + i); });
    for (const m of this.materials.flat()) m.dispose();
    this.leaves.dispose();
  }
}
