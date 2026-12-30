import * as THREE from "three";

/** Instances of one model that are written anew in every frame. */
export class Batch {
  readonly mesh: THREE.InstancedMesh;
  readonly state: THREE.InstancedBufferAttribute;
  readonly pants: THREE.InstancedBufferAttribute | null = null;
  n = 0;
  constructor(name: string, geometry: THREE.BufferGeometry, material: THREE.Material, readonly size: number, pants = false) {
    const g = new THREE.BufferGeometry();
    g.setIndex(geometry.index);
    for (const [name, a] of Object.entries(geometry.attributes)) g.setAttribute(name, a);
    this.state = new THREE.InstancedBufferAttribute(new Float32Array(size * 4), 4);
    g.setAttribute("aState", this.state);
    if (pants) g.setAttribute("aPants", (this.pants = new THREE.InstancedBufferAttribute(new Float32Array(size * 3), 3)));
    this.mesh = new THREE.InstancedMesh(g, material, size);
    this.mesh.name = name;
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(size * 3).fill(1), 3);
    this.mesh.frustumCulled = false;
    for (const a of this.buffers()) a.setUsage(THREE.DynamicDrawUsage);
  }
  private buffers() { return [this.mesh.instanceMatrix, this.mesh.instanceColor!, this.state, ...(this.pants ? [this.pants] : [])]; }
  get full() { return this.n >= this.size; }
  /** The model looks along (dx, dz). */
  add(x: number, y: number, z: number, dx: number, dz: number, scale: number, color: THREE.Color | null, a = 0, b = 0, c = 0, d = 0, pants: THREE.Color | null = null, long = scale) {
    if (this.full) return;
    const i = this.n++;
    this.mesh.instanceMatrix.array.set([dz * scale, 0, -dx * scale, 0, 0, scale, 0, 0, dx * long, 0, dz * long, 0, x, y, z, 1], i * 16);
    if (color) color.toArray(this.mesh.instanceColor!.array, i * 3);
    this.state.array.set([a, b, c, d], i * 4);
    if (pants) pants.toArray(this.pants!.array, i * 3);
  }
  /** Anywhere and at any angle. The matrix contains the size. */
  place(m: THREE.Matrix4, color: THREE.Color | null, a = 0, b = 0, c = 0, d = 0, pants: THREE.Color | null = null) {
    if (this.full) return;
    const i = this.n++;
    m.toArray(this.mesh.instanceMatrix.array, i * 16);
    if (color) color.toArray(this.mesh.instanceColor!.array, i * 3);
    this.state.array.set([a, b, c, d], i * 4);
    if (pants) pants.toArray(this.pants!.array, i * 3);
  }
  /** A fixed thing with its own height, turned around the vertical axis. */
  put(x: number, y: number, z: number, turn: number, wide: number, high: number, color: THREE.Color, a = 0, b = 0) {
    if (this.full) return;
    const i = this.n++, cos = Math.cos(turn) * wide, sin = Math.sin(turn) * wide;
    this.mesh.instanceMatrix.array.set([cos, 0, -sin, 0, 0, high, 0, 0, sin, 0, cos, 0, x, y, z, 1], i * 16);
    color.toArray(this.mesh.instanceColor!.array, i * 3);
    this.state.array[i * 4] = a; this.state.array[i * 4 + 1] = b;
  }
  flush() {
    this.mesh.count = this.n;
    this.mesh.visible = this.n > 0;
    if (this.n) for (const b of this.buffers()) { b.clearUpdateRanges(); b.addUpdateRange(0, this.n * b.itemSize); b.needsUpdate = true; }
    this.n = 0;
  }
  dispose() {
    // Shared attributes belong to the loaded models. Without them only the buffers of this batch are released.
    this.mesh.geometry.dispose(); this.mesh.dispose();
  }
}
