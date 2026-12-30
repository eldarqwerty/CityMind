import * as THREE from "three";
import { hash01 } from "@/sim/rng";
import type { Layout } from "@/sim/layout";
import { uniforms } from "../materials";
import { noiseTexture } from "../nature/noise";
import { Batch } from "./batch";
import { patched, type StreetModels } from "./models";
import { METRE } from "./places";
import { banks, BENDS, catchAt, crowAt, dolphinAt, ESCORT, escortAt, FISH as SPECIES, fishOf, FLOCK, gullAt, leapAt, Leaps, pigeonAt, POD, sharkAt, SCHOOL, swimmerAt, WATER, type Bird, type Habitat, type Stand, type Swimmer } from "./wildlife";

/** Animals are drawn a little larger than they are, otherwise nobody would notice them. */
const BIRD = METRE * 1.4, FISH = METRE * 2.3, DOLPHIN = METRE * 7, SHARK = METRE * 7.6;
const FEATHERS = [0xffffff, 0xffffff, 0xc4c8d0, 0xe8c9a8, 0xffffff].map((c, i) => new THREE.Color(c).multiplyScalar(i === 4 ? 2.4 : 1));
const GLOW = "totalEmissiveRadiance += diffuseColor.rgb * uNight * 0.08;";

/** aState: phase and strength of the wing beat, roll, pitch. The wings bend more towards their tips. */
const flyMaterial = () => patched("fly", null, {
  head: "", color: "vColor.rgb *= instanceColor;",
  move: `{ if (abs(uv.y - 0.5) < 0.1) {
      float side = sign(transformed.x), w = max(0.0, abs(transformed.x) - 0.03), a = 0.16 + aState.y * 0.85 * sin(aState.x), b = aState.y * 1.1 * sin(aState.x - 0.9) - 0.18;
      transformed.y += w * sin(a) + w * w * b; transformed.x = side * (min(abs(transformed.x), 0.03) + w * cos(a));
    }
    transformed.y -= 0.03 * aState.y * sin(aState.x);
    float cr = cos(aState.z), sr = sin(aState.z), cp = cos(aState.w), sp = sin(aState.w);
    transformed.xy = vec2(transformed.x * cr - transformed.y * sr, transformed.x * sr + transformed.y * cr);
    transformed.yz = vec2(transformed.y * cp + transformed.z * sp, transformed.z * cp - transformed.y * sp); }`,
}, { glow: GLOW });
/** aState: how far the bird bends down, height of its hips. */
const perchMaterial = () => patched("perch", null, {
  head: "", color: "vColor.rgb *= instanceColor;",
  move: "if (uv.y < 0.6) { float c = cos(aState.x), s = sin(aState.x), y = transformed.y - aState.y; transformed.yz = vec2(aState.y + y * c - transformed.z * s, transformed.z * c + y * s); }",
}, { glow: GLOW });
/** aState: phase and strength of the tail, pitch, 1 when the tail beats up and down. */
const BEND = `{ float bend = aState.y * (0.25 - transformed.z) * (0.25 - transformed.z) * sin(aState.x + transformed.z * 5.0); if (aState.w > 0.5) transformed.y += bend * 0.8; else transformed.x += bend;
  float c = cos(aState.z), s = sin(aState.z); transformed.yz = vec2(transformed.y * c + transformed.z * s, transformed.z * c - transformed.y * s); }`;
const fishMaterial = () => patched("fish", 0.22, {
  head: "", color: "", move: BEND,
}, { glow: GLOW });

/**
 * The water is not transparent. Whatever swims below it is seen through the surface: every point moves along the line of sight to just above the water,
 * so shape and perspective stay right. The order of the points along that line stays too. At a low angle the water only mirrors the sky.
 */
const swimMaterial = () => new THREE.ShaderMaterial({
  transparent: true, vertexColors: true, uniforms: { uNight: uniforms.uNight, uTime: uniforms.uTime },
  vertexShader: `attribute vec4 aState; uniform float uTime; varying vec3 vC, vW, vN; varying float vDeep;
    void main() {
      vec3 transformed = position; ${BEND}
      vec4 w = instanceMatrix * vec4(transformed, 1.0); vec3 middle = instanceMatrix[3].xyz;
      vC = color.rgb; vDeep = ${WATER.toFixed(2)} - w.y; vN = mat3(instanceMatrix) * normal;
      w.xz += min(vDeep, 0.1) * 0.03 * vec2(sin(w.z * 60.0 + uTime * 2.6), cos(w.x * 52.0 + uTime * 2.1));
      vec3 ray = w.xyz - cameraPosition; float far = length(ray), t = (${WATER.toFixed(2)} - cameraPosition.y) / min(ray.y, -0.001) * far;
      vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * vec4(cameraPosition + ray / far * (min(t, far) - 0.03 + 0.08 * clamp(far - length(middle - cameraPosition), -0.25, 0.25)), 1.0);
    }`,
  fragmentShader: `uniform float uNight, uTime; varying vec3 vC, vW, vN; varying float vDeep;
    void main() {
      if (vDeep < 0.0) discard;
      float steep = normalize(cameraPosition - vW).y, light = 0.62 + 0.5 * normalize(vN).y, caustic = 0.9 + 0.22 * sin(vW.x * 38.0 + uTime * 1.7 + 2.0 * sin(vW.z * 27.0 - uTime)) * step(0.0, vN.y), murk = 1.0 - exp(-vDeep * 6.5);
      gl_FragColor = vec4(mix(vC * light * caustic, vec3(0.012, 0.085, 0.11), 0.2 + 0.72 * murk) * (1.0 - 0.85 * uNight), smoothstep(0.08, 0.42, steep) * (0.97 - 0.55 * murk) * (1.0 - 0.4 * uNight));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});
/** Rings and torn foam on the water. aState: age from 0 to 1, power, shift of the noise. */
const ringMaterial = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, uniforms: { uNight: uniforms.uNight, uNoise: { value: noiseTexture() } },
  vertexShader: "attribute vec4 aState; varying vec4 vS; varying vec2 vP; void main() { vS = aState; vP = position.xz * 2.0; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }",
  fragmentShader: `uniform float uNight; uniform sampler2D uNoise; varying vec4 vS; varying vec2 vP;
    void main() {
      float r = length(vP), front = 0.12 + 0.86 * sqrt(vS.x), wave = 0.0;
      for (int i = 0; i < 3; i++) { float at = front - float(i) * 0.17; if (at > 0.0) wave += (1.0 - smoothstep(0.0, 0.035 + 0.03 * vS.x, abs(r - at))) * (1.0 - 0.28 * float(i)); }
      vec2 q = vP * 0.05 + vec2(vS.z * 0.137, vS.z * 0.071);
      float n = 0.6 * texture2D(uNoise, q).r + 0.4 * texture2D(uNoise, q * 2.7).r, rough = 0.35 + 0.95 * n;
      float foam = smoothstep(0.42, 0.62, n + 0.34 * (1.0 - smoothstep(0.0, 0.2 + 0.5 * vS.x, r)) - 0.55 * vS.x) * (1.0 - smoothstep(0.16, 0.3 + 0.5 * vS.x, r)) * vS.y;
      float fade = (1.0 - vS.x) * (1.0 - vS.x);
      gl_FragColor = vec4(vec3(0.75, 0.86, 0.88) * (1.0 - 0.85 * uNight), clamp(wave * rough * fade * 0.5 * min(1.0, vS.y + 0.2) + foam * 0.8, 0.0, 0.9));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});

export interface Eye { eye: THREE.Vector3; away: (x: number, z: number) => number; seen: (x: number, z: number, r: number) => boolean; night: number; range: number }
type Kind = "gull" | "pigeon" | "crow";
/** Height of the hips in the models of assets/blender/animals.py. */
const HIPS: Record<Kind, number> = { gull: 0.17, pigeon: 0.115, crow: 0.16 }, BEAT: Record<Kind, number> = { gull: 11, pigeon: 30, crow: 15 };

export class Animals {
  readonly group = new THREE.Group();
  readonly leaps: Leaps;
  private air = {} as Record<Kind, Batch>; private feet = {} as Record<Kind, Batch>;
  private fish: Batch[]; private swim: Batch[]; private sea: Batch[]; private seaSwim: Batch[]; private rounds: number[] = []; private rings: Batch; private drops: Batch; private all: Batch[];
  private made: (THREE.Material | THREE.BufferGeometry)[];
  constructor(models: StreetModels, private layout: Layout) {
    this.leaps = new Leaps(layout);
    const fly = flyMaterial(), perch = perchMaterial(), fish = fishMaterial(), swim = swimMaterial(), ring = ringMaterial(), drop = new THREE.MeshLambertMaterial({ color: 0xe6f2f4 });
    const square = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), ball = new THREE.IcosahedronGeometry(1, 0);
    for (const k of ["gull", "pigeon", "crow"] as const) { this.air[k] = new Batch("fly_" + k, models["bird_" + k], fly, 130); this.feet[k] = new Batch("sit_" + k, models[`bird_${k}_sit`], perch, 130); }
    this.fish = SPECIES.map(([k]) => new Batch(k, models[k], fish, 12)); this.sea = ["sea_dolphin", "sea_shark"].map((k) => new Batch(k, models[k], fish, POD));
    this.swim = SPECIES.map(([k]) => new Batch("swim_" + k, models[k], swim, 44)); this.seaSwim = ["sea_dolphin", "sea_shark"].map((k) => new Batch("swim_" + k, models[k], swim, POD));
    this.rings = new Batch("rings", square, ring, 40); this.drops = new Batch("drops", ball, drop, 300);
    this.all = [...Object.values(this.air), ...Object.values(this.feet), ...this.fish, ...this.swim, ...this.sea, ...this.seaSwim, this.rings, this.drops];
    this.made = [fly, perch, fish, swim, ring, drop, square, ball];
    this.rings.mesh.renderOrder = 2; for (const s of [...this.swim, ...this.seaSwim]) s.mesh.renderOrder = 1;
    this.group.add(...this.all.map((b) => b.mesh));
  }
  dispose() { for (const b of this.all) b.dispose(); for (const m of this.made) m.dispose(); }

  /** Draws a bird. The direction and the tilt follow from its place a moment later. */
  private bird(kind: Kind, id: number, time: number, at: (t: number) => Bird, { away, seen, range }: Eye, ground: Batch, look: Stand | null, reach = range) {
    const p = at(time), d = away(p.x, p.z);
    if (d > reach || !seen(p.x, p.z, 0.6 + Math.max(0, p.y))) return;
    const size = BIRD * (kind === "pigeon" ? 1.18 : 1) * Math.min(1, (reach - d) / (reach * 0.15)), color = FEATHERS[kind === "pigeon" ? id % FEATHERS.length : 0];
    if (!p.air) {
      const next = at(time + 0.12), mx = next.x - p.x, mz = next.z - p.z, n = Math.hypot(mx, mz), turn = hash01(id, 151) * 6.28 + 1.6 * Math.sin(Math.floor(time * 0.4 + id * 0.37) * 2.4 + id), walks = n > 0.0015 && n < 0.05;
      const dx = walks ? mx / n : look ? look.dx * Math.cos(turn * 0.12) - look.dz * Math.sin(turn * 0.12) : Math.sin(turn), dz = walks ? mz / n : look ? look.dz * Math.cos(turn * 0.12) + look.dx * Math.sin(turn * 0.12) : Math.cos(turn);
      this.feet[kind].add(p.x, p.y, p.z, dx, dz, size, color, p.down, HIPS[kind]);
      if (p.y < 0.02 && d < 14) ground.add(p.x, 0.005, p.z, 0, 1, 0.055, null, 0.38);
      return;
    }
    const a = at(time + 0.06), b = at(time + 0.3), mx = a.x - p.x, my = a.y - p.y, mz = a.z - p.z, n = Math.hypot(mx, mz) || 1, qx = b.x - a.x, qz = b.z - a.z, m = Math.hypot(qx, qz) || 1;
    const turn = (mx * qz - mz * qx) / (n * m);
    this.air[kind].add(p.x, p.y, p.z, mx / n, mz / n, size, color, time * BEAT[kind] * (0.92 + 0.16 * hash01(id, 152)) + id, p.flap, Math.max(-0.8, Math.min(0.8, turn * 2.6)), Math.max(-0.7, Math.min(0.7, Math.atan2(my, n))));
    if (p.y > 0 && p.y < 1.6 && d < 16) { const [top, bottom] = banks(this.layout, p.x); if (p.z < top || p.z > bottom) ground.add(p.x, 0.005, p.z, 0, 1, 0.09, null, 0.26 * (1 - p.y / 1.6)); }
  }

  frame(dt: number, time: number, focus: { x: number; z: number; radius: number }, home: Habitat, view: Eye, ground: Batch) {
    const { away, seen, night, range, eye } = view;
    if (range && eye.y < range * 1.6) {
      // Most birds sleep at night
      const awake = (id: number) => hash01(id, 150) > night * 0.8;
      home.circles.forEach((c) => { if (awake(c.id)) this.bird("gull", c.id, time, (t) => gullAt(c, t), view, ground, null, range * 1.6); });
      if (night < 0.7) for (let i = 0; i < ESCORT; i++) if (escortAt(this.layout, i, time).air) this.bird("gull", 200 + i, time, (t) => escortAt(this.layout, i, t), view, ground, null, range * 1.6);
      home.quay.forEach((s, i) => { if (awake(300 + i)) this.bird("gull", 300 + i, time, () => ({ x: s.x, y: 0, z: s.z, air: false, flap: 0, down: 0 }), view, ground, s); });
      home.crows.forEach((c) => { if (awake(400 + c.id)) this.bird("crow", c.id, time, (t) => crowAt(c, t), view, ground, null); });
      for (const f of home.flocks) if (away(f.x, f.z) < range + 2.5) for (let i = 0; i < FLOCK; i++) if (awake(f.id * FLOCK + i)) this.bird("pigeon", f.id * FLOCK + i, time, (t) => pigeonAt(f, i, t), view, ground, null);

      for (const s of home.schools) {
        const [top, bottom] = banks(this.layout, s.x);
        if (away(s.x, s.side ? bottom - 1 : top + 1) > range * 0.8 + 3) continue;
        const kind = fishOf(s.id);
        for (let i = 0; i < SPECIES[kind][1]; i++) {
          const p = swimmerAt(this.layout, s, i, time), q = swimmerAt(this.layout, s, i, time + 0.2), n = Math.hypot(q.x - p.x, q.z - p.z) || 1, id = s.id * SCHOOL + i;
          if (away(p.x, p.z) < range * 0.8 && seen(p.x, p.z, 0.8)) this.swim[kind].add(p.x, WATER - 0.022 - 0.09 * p.deep, p.z, (q.x - p.x) / n, (q.z - p.z) / n, FISH * (0.95 + 0.5 * hash01(id, 143)), null, time * 5 + id, 0.6 * BENDS[kind]);
        }
      }
      // Dolphins and the shark are drawn twice: what is above the water and what is seen through it
      const large = (kind: 0 | 1, p: Swimmer, size: number, beat: number, power: number) => { for (const b of [this.sea[kind], this.seaSwim[kind]]) b.add(p.x, p.y, p.z, p.dx, p.dz, size, null, beat, power, p.pitch, kind ? 0 : 1); };
      for (let i = 0; i < POD; i++) {
        const p = dolphinAt(this.layout, i, time), size = DOLPHIN * (i === 4 ? 0.62 : 0.92 + 0.16 * hash01(i, 162));
        // Splashes where it leaves the water and where it comes back
        const now = p.round * 2 + (p.phase < 0.5 ? 0 : 1);
        if (this.rounds[i] !== undefined && this.rounds[i] !== now && dt > 0 && away(p.x, p.z) < range * 1.6) this.leaps.splash(p.x, p.z, p.phase < 0.5 ? 0.8 : 1.25);
        this.rounds[i] = now;
        if (away(p.x, p.z) < range * 1.6 && seen(p.x, p.z, 0.8)) large(0, p, size, time * 6 + i, 0.7);
      }
      const shark = sharkAt(this.layout, time);
      if (away(shark.x, shark.z) < range * 1.6 && seen(shark.x, shark.z, 0.8)) {
        large(1, shark, SHARK, time * 3.4, 0.6);
        for (const k of [0, 0.5]) { const age = (time * 0.7 + k) % 1; this.rings.add(shark.x - shark.dx * age * 0.42, WATER + 0.009, shark.z - shark.dz * age * 0.42, 0, 1, 0.3, null, age, 0.3, k * 9); }
      }
      this.leaps.step(dt, time, focus);
      for (const l of this.leaps.list) { const p = leapAt(l); this.fish[l.kind].add(p.x, p.y, p.z, l.dx, l.dz, FISH * l.size, null, l.age * 26, BENDS[l.kind], p.pitch); }
      for (const s of this.leaps.splashes) {
        this.rings.add(s.x, WATER + 0.009, s.z, 0, 1, 0.75 * s.power, null, s.age / 2.4, s.power, s.id * 1.7);
        if (s.age < 0.7) for (let k = 0; k < 12; k++) {
          const a = hash01(s.id, k, 153) * Math.PI * 2, v = (0.05 + 0.2 * hash01(s.id, k, 154)) * s.power, up = (0.35 + 0.5 * hash01(s.id, k, 155)) * s.power, y = up * s.age - 1.25 * s.age * s.age;
          if (y > 0) this.drops.add(s.x + Math.cos(a) * (0.02 + v * s.age), WATER + y, s.z + Math.sin(a) * (0.02 + v * s.age), 0, 1, 0.0025 + 0.0045 * hash01(s.id, k, 156), null);
        }
      }
      home.anglers.forEach((a, i) => {
        if (away(a.x, a.z) > range) return;
        const spot = (side: number, front: number): [number, number] => [a.x + (a.dz * side + a.dx * front) * METRE, a.z + (a.dz * front - a.dx * side) * METRE], [fx, fz] = spot(0, 4.15), u = catchAt(i, time), beat = (time * 0.42 + i * 0.3) % 1;
        this.rings.add(fx, WATER + 0.009, fz, 0, 1, u === null ? 0.2 : 0.45, null, beat, u !== null && u < 0.15 ? 0.6 : 0.12, i);
        if (u === null) return;
        // Out of the water on the line, then over to the bucket
        const v = Math.max(0, (u - 0.62) / 0.38), [bx, bz] = spot(0.62, 0.05), up = Math.min(1, u / 0.6);
        this.fish[(i * 3) % SPECIES.length].add(fx + (bx - fx) * v, WATER + (0.68 * up) * (1 - v) + (0.57 + 0.12) * v + 0.1 * Math.sin(v * Math.PI) - 0.07 * v, fz + (bz - fz) * v, a.dx, a.dz, FISH * 0.62, null, time * 22, 1.4 * (1 - 0.5 * v), Math.PI / 2);
      });
    }
    for (const b of this.all) b.flush();
  }
}
