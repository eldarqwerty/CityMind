import * as THREE from "three";
import { D, W, type Layout } from "@/sim/layout";
import { hash01 } from "@/sim/rng";
import { facadeMaterial, sharedGeometries, treeMaterial } from "./materials";
import { partsFor, type Geo, type Part, type SceneBuilding } from "./parts";

const NX = 5, NZ = 4;
const chunkOf = (x: number, z: number) =>
  Math.min(NX - 1, Math.floor((x / W) * NX)) + NX * Math.min(NZ - 1, Math.floor((z / D) * NZ));
const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();
const GREY = new THREE.Color(0x4a5058);

interface Chunk { key: string; main: THREE.Group; detail: THREE.Group; centre: THREE.Vector3 }

/**
 * All buildings and trees as instanced meshes grouped into map chunks. A change rebuilds only the chunks it
 * touches, chunks outside the view are culled and distant chunks drop their small details.
 */
export class CityMeshes {
  readonly group = new THREE.Group();
  private chunks: Chunk[] = [];
  private material = facadeMaterial();
  private leaves = treeMaterial();
  private trees: THREE.InstancedMesh[] = [];

  constructor(private layout: Layout) {
    for (let i = 0; i < NX * NZ; i++) {
      const main = new THREE.Group(), detail = new THREE.Group();
      this.group.add(main, detail);
      this.chunks.push({
        key: "", main, detail,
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
      const buckets = new Map<string, { part: Part; b: SceneBuilding }[]>();
      for (const b of lists[i])
        for (const part of partsFor(b)) {
          const id = part.geo + (part.detail ? "+" : "");
          let list = buckets.get(id);
          if (!list) buckets.set(id, (list = []));
          list.push({ part, b });
        }
      for (const [id, list] of buckets) {
        const detail = id.endsWith("+");
        (detail ? chunk.detail : chunk.main).add(this.instanced((detail ? id.slice(0, -1) : id) as Geo, list, detail));
      }
    });
    if (changed || !this.trees.length) this.plant(cleared);
    return changed;
  }

  private instanced(geo: Geo, list: { part: Part; b: SceneBuilding }[], detail: boolean) {
    const source = sharedGeometries()[geo];
    const geometry = new THREE.BufferGeometry();
    geometry.index = source.index;
    for (const [name, attribute] of Object.entries(source.attributes)) geometry.setAttribute(name, attribute);
    const fx = new Float32Array(list.length * 4);
    const mesh = new THREE.InstancedMesh(geometry, geo === "tree" ? this.leaves : this.material, list.length);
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

  private plant(cleared: (x: number, z: number) => boolean) {
    for (const t of this.trees) { this.group.remove(t); t.dispose(); }
    const lists: Layout["trees"][] = this.chunks.map(() => []);
    for (const t of this.layout.trees) if (!cleared(Math.floor(t.x), Math.floor(t.z))) lists[chunkOf(t.x, t.z)].push(t);
    this.trees = lists.filter((l) => l.length).map((list) => {
      const mesh = new THREE.InstancedMesh(sharedGeometries().tree, this.leaves, list.length);
      list.forEach((t, i) => {
        q.setFromEuler(e.set(0, t.x * 9, 0));
        mesh.setMatrixAt(i, m.compose(p.set(t.x - W / 2, 0, t.z - D / 2), q, s.setScalar(t.s * 1.15)));
        mesh.setColorAt(i, c.setHSL(0.27 + 0.05 * hash01(i, 5), 0.25, 0.68 + 0.2 * hash01(i, 6)));
      });
      mesh.castShadow = true;
      mesh.computeBoundingSphere();
      this.group.add(mesh);
      return mesh;
    });
  }

  /** Level of detail: small roof and street details only near the camera, trees thinned out far away. */
  lod(camera: THREE.Vector3, tier: "low" | "medium" | "high") {
    const reach = tier === "low" ? 0 : tier === "medium" ? 38 : 72;
    for (const chunk of this.chunks) chunk.detail.visible = chunk.centre.distanceTo(camera) < reach;
    for (const t of this.trees) t.count = Math.floor(t.instanceMatrix.count * (tier === "low" ? 0.45 : tier === "medium" ? 0.75 : 1));
  }

  private empty(group: THREE.Group) {
    for (const child of [...group.children] as THREE.InstancedMesh[]) {
      group.remove(child);
      // Attributes shared with other meshes stay in memory, only this instance data is released
      child.geometry.deleteAttribute("aFx");
      child.geometry.dispose();
      child.dispose();
    }
  }
  dispose() {
    for (const chunk of this.chunks) { this.empty(chunk.main); this.empty(chunk.detail); }
    for (const t of this.trees) t.dispose();
    this.material.dispose();
    this.leaves.dispose();
  }
}
