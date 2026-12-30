"use client";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { plotsOf, type Deposit, type Plot } from "@/sim/land";
import { D, W, type Layout, type Rect } from "@/sim/layout";
import { hash01 } from "@/sim/rng";
import { useUI } from "@/lib/ui";
import { paintPlots, ROW, TILE, tileOf } from "./ground";
import { facadeMaterial, sharedGeometries, uniforms } from "./materials";
import { plateMaterial, plotCover, SOIL } from "./nature/land";
import { partsFor, Style, type Part, type SceneBuilding } from "./parts";
import { BEAM } from "./sites";

const OX = W / 2, OZ = D / 2;

/* ---------- The ground of the plots ---------- */
function plate(plots: Plot[]) {
  const pos: number[] = [], uv: number[] = [], soil: number[] = [], rim: number[] = [], rows = Math.ceil(plots.length / ROW), c = new THREE.Color();
  for (const p of plots) {
    const t = tileOf(p), xs = [0, p.w / 2, p.w], zs = [0, p.d / 2, p.d];
    c.setHex(SOIL[p.deposit]);
    const v = (i: number, j: number) => { pos.push(p.x + xs[i] - OX, 0, p.z + zs[j] - OZ); uv.push((t.x + xs[i]) / (ROW * TILE), 1 - (t.z + zs[j]) / (rows * TILE)); soil.push(c.r, c.g, c.b); rim.push(i === 1 ? p.w / 2 : 0, j === 1 ? p.d / 2 : 0); };
    // Four quarters, so the distance to the border is linear in each of them
    for (const i of [0, 1]) for (const j of [0, 1]) { v(i, j); v(i, j + 1); v(i + 1, j + 1); v(i, j); v(i + 1, j + 1); v(i + 1, j); }
  }
  const g = new THREE.BufferGeometry();
  for (const [name, list, size] of [["position", pos, 3], ["uv", uv, 2], ["aSoil", soil, 3], ["aRim", rim, 2]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
  g.computeVertexNormals();
  return g;
}

/* ---------- Boards and stakes of land that is for sale ---------- */
const BADGE: Record<Deposit, string> = { oil: "#1d2126", ore: "#9b4a30", stone: "#8b8478", soil: "#5f8a3f" };
/** Drop, crystals, blocks or a sprout in a square of the size s. */
export function depositIcon(g: CanvasRenderingContext2D, d: Deposit, x: number, y: number, s: number) {
  const at = (px: number, py: number) => [x + px * s, y + py * s] as const, shape = (...p: [number, number][]) => { g.beginPath(); p.forEach((q, i) => (i ? g.lineTo(...at(...q)) : g.moveTo(...at(...q)))); g.closePath(); g.fill(); };
  g.fillStyle = "#fff";
  if (d === "oil") { g.beginPath(); g.moveTo(...at(0.5, 0.1)); g.bezierCurveTo(...at(0.58, 0.34), ...at(0.8, 0.46), ...at(0.8, 0.64)); g.arc(...at(0.5, 0.64), 0.3 * s, 0, Math.PI); g.bezierCurveTo(...at(0.2, 0.46), ...at(0.42, 0.34), ...at(0.5, 0.1)); g.fill(); }
  else if (d === "ore") { shape([0.5, 0.12], [0.66, 0.34], [0.58, 0.86], [0.42, 0.86], [0.34, 0.34]); shape([0.24, 0.44], [0.33, 0.58], [0.36, 0.86], [0.2, 0.86], [0.12, 0.6]); shape([0.76, 0.44], [0.88, 0.6], [0.8, 0.86], [0.64, 0.86], [0.67, 0.58]); }
  else if (d === "stone") { shape([0.34, 0.2], [0.66, 0.2], [0.7, 0.48], [0.3, 0.48]); shape([0.1, 0.54], [0.46, 0.54], [0.46, 0.84], [0.06, 0.84]); shape([0.54, 0.54], [0.9, 0.54], [0.94, 0.84], [0.54, 0.84]); }
  else { g.fillRect(...at(0.47, 0.42), 0.06 * s, 0.46 * s); for (const k of [-1, 1]) { g.beginPath(); g.moveTo(...at(0.5, 0.56)); g.quadraticCurveTo(...at(0.5 + k * 0.06, 0.2), ...at(0.5 + k * 0.4, 0.2)); g.quadraticCurveTo(...at(0.5 + k * 0.38, 0.54), ...at(0.5, 0.56)); g.fill(); } }
}
function boards(plots: Plot[], sold: Set<number>) {
  const canvas = document.createElement("canvas"), cw = 256, ch = 128, cols = 4, rows = Math.ceil(plots.length / cols);
  canvas.width = cols * cw; canvas.height = rows * ch;
  const g = canvas.getContext("2d")!, pos: number[] = [], uv: number[] = [];
  plots.forEach((p, i) => {
    const x = (i % cols) * cw, y = Math.floor(i / cols) * ch;
    g.fillStyle = "#f3f1ea"; g.fillRect(x, y, cw, ch);
    g.fillStyle = BADGE[p.deposit]; g.fillRect(x + 8, y + 8, 112, 112);
    depositIcon(g, p.deposit, x + 20, y + 20, 88);
    g.fillStyle = "#14181d"; g.font = "700 50px system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(`$${p.price}M`, x + 188, y + 68, 124);
    if (sold.has(p.id)) return;
    const { cx, cz, ax, az } = boardOf(p), half = 1.25, lo = 0.75, hi = 2;
    const quad = (s: 1 | -1) => {
      const v = (a: number, h: number) => { pos.push(cx + ax * a * half * s + az * 0.05 * s, h ? hi : lo, cz + az * a * half * s - ax * 0.05 * s); uv.push((x + (a > 0 ? 0 : cw)) / canvas.width, 1 - (y + (h ? 0 : ch)) / canvas.height); };
      // The writing runs from left to right on both sides
      v(1, 0); v(-1, 0); v(-1, 1); v(1, 0); v(-1, 1); v(1, 1);
    };
    quad(1); quad(-1);
  });
  const map = new THREE.CanvasTexture(canvas), geometry = new THREE.BufferGeometry();
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0, side: THREE.DoubleSide }));
  return { mesh, dispose() { map.dispose(); geometry.dispose(); mesh.material.dispose(); } };
}
/** Middle of a board and the direction along it. It stands at the side of the city, next to the future road. */
function boardOf(p: Plot) {
  const across = p.side === "north" || p.side === "south", near = p.side === "north" ? p.z + p.d - 0.9 : p.side === "south" ? p.z + 0.9 : p.side === "west" ? p.x + p.w - 0.9 : p.x + 0.9;
  return across ? { cx: p.x + p.w / 2 - OX + 2.6, cz: near - OZ, ax: 1, az: 0 } : { cx: near - OX, cz: p.z + p.d / 2 - OZ + 2.6, ax: 0, az: 1 };
}
function stakes(plots: Plot[], sold: Set<number>, taken: Rect[]) {
  const list: [number, number, number, number, number, number, number][] = [];
  for (const p of plots) {
    const own = sold.has(p.id), x0 = p.x - OX + 0.12, x1 = x0 + p.w - 0.24, z0 = p.z - OZ + 0.12, z1 = z0 + p.d - 0.24, high = own ? 0.22 : 0.42;
    const post = (x: number, z: number) => {
      if (taken.some((r) => x > r.x - OX - 0.2 && x < r.x + r.w - OX + 0.2 && z > r.z - OZ - 0.2 && z < r.z + r.d - OZ + 0.2)) return;
      list.push([x, 0, z, 0.07, high, 0.07, own ? 0xe9ecee : 0x8a6a4c]); if (!own) list.push([x, high - 0.1, z, 0.08, 0.1, 0.08, 0xe8763a]); };
    for (let i = 0; i <= 6; i++) { const u = i / 6; post(x0 + (x1 - x0) * u, z0); post(x0 + (x1 - x0) * u, z1); if (i && i < 6) { post(x0, z0 + (z1 - z0) * u); post(x1, z0 + (z1 - z0) * u); } }
    if (own) continue;
    for (const z of [z0, z1]) list.push([(x0 + x1) / 2, 0.33, z, x1 - x0, 0.025, 0.02, 0xf2c14e]);
    for (const x of [x0, x1]) list.push([x, 0.33, (z0 + z1) / 2, 0.02, 0.025, z1 - z0, 0xf2c14e]);
    const b = boardOf(p);
    for (const s of [-1, 1]) list.push([b.cx + b.ax * s * 0.95, 0, b.cz + b.az * s * 0.95, 0.09, 2.02, 0.09, 0x6b737a]);
  }
  const geometry = sharedGeometries().box.clone(), mesh = new THREE.InstancedMesh(geometry, facadeMaterial(), list.length), o = new THREE.Object3D(), c = new THREE.Color();
  geometry.setAttribute("aFx", new THREE.InstancedBufferAttribute(new Float32Array(list.length * 4).fill(Style.Plain), 4));
  list.forEach(([x, y, z, sx, sy, sz, color], i) => { o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); mesh.setColorAt(i, c.setHex(color)); });
  mesh.receiveShadow = true;
  return { mesh, dispose() { geometry.dispose(); (mesh.material as THREE.Material).dispose(); mesh.dispose(); } };
}

/* ---------- Things that move: smoke and the beams of the pumps ---------- */
const spot = (b: SceneBuilding, p: Part): [number, number, number] => { const a = (b.rot * Math.PI) / 2, cos = Math.cos(a), sin = Math.sin(a); return [b.x + b.w / 2 - OX + p.x * cos + p.z * sin, p.y, b.z + b.d / 2 - OZ - p.x * sin + p.z * cos]; };
const PUFFS = { low: 5, medium: 10, high: 14 };
const smokeMaterial = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, uniforms: { uTime: { value: 0 }, uScale: { value: 900 }, uNight: uniforms.uNight, uSky: uniforms.uSky },
  vertexShader: `attribute vec3 aPuff; uniform float uTime, uScale; varying vec4 vC; varying float vFire, vTurn; uniform float uNight; uniform vec3 uSky;
    void main() {
      float kind = aPuff.x, steam = step(0.5, kind) * step(kind, 1.5), flame = step(1.5, kind);
      float t = fract(uTime * mix(mix(0.085, 0.07, steam), 0.9, flame) + aPuff.y), wind = 0.6 + 0.8 * aPuff.z;
      vec3 p = position;
      p.y += t * mix(mix(2.6, 2.2, steam), 0.42, flame);
      p.xz += (vec2(1.0, 0.42) * t * t * mix(2.6, 0.12, flame) + (vec2(aPuff.z, fract(aPuff.z * 7.3)) - 0.5) * t * mix(0.7, 0.08, flame)) * wind;
      float size = mix(mix(0.24 + 1.5 * t, 0.65 + 1.7 * t, steam), 0.34 * (1.15 - t), flame);
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      gl_PointSize = min(size * uScale / -mv.z, 420.0);
      float fade = smoothstep(0.0, 0.08, t) * pow(1.0 - t, 1.3);
      vec3 grey = mix(mix(vec3(0.2, 0.185, 0.17), vec3(0.46, 0.45, 0.44), t), vec3(0.93), steam) * mix(vec3(1.0), 0.16 + 0.5 * uSky, uNight * 0.9);
      vC = vec4(mix(grey, mix(vec3(1.7, 1.0, 0.35), vec3(1.4, 0.32, 0.06), t), flame), fade * mix(mix(0.5, 0.36, steam), 0.85, flame));
      vFire = flame; vTurn = aPuff.z * 40.0;
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: `varying vec4 vC; varying float vFire, vTurn;
    void main() {
      vec2 q = gl_PointCoord * 2.0 - 1.0; float r = length(q), a = atan(q.y, q.x) + vTurn;
      r += (0.1 * sin(a * 3.0) + 0.07 * sin(a * 5.0 + 1.0)) * (1.0 - vFire);
      float soft = 1.0 - smoothstep(0.15, 0.95, r);
      if (soft <= 0.0) discard;
      gl_FragColor = vec4(vC.rgb * (0.9 + 0.2 * (0.5 - gl_PointCoord.y)), vC.a * soft);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});
const KIND = { dark: 0, steam: 1, flame: 2 };

function Motion({ buildings }: { buildings: SceneBuilding[] }) {
  const working = buildings.filter((b) => (b.kind === "factory" || b.kind === "powerplant" || b.kind === "oilwell" || b.kind === "mine") && b.progress >= 1 && !b.disabled);
  const key = working.map((b) => `${b.id}:${b.level}:${b.height}`).join();
  const calm = useRef(false), time = useRef(40);
  useEffect(() => {
    const q = matchMedia("(prefers-reduced-motion: reduce)"), read = () => { calm.current = q.matches; };
    read(); q.addEventListener("change", read);
    return () => q.removeEventListener("change", read);
  }, []);
  const draw = useMemo(() => {
    const parts = working.flatMap((b) => partsFor(b).filter((p) => p.smoke || p.move).map((p) => ({ b, p })));
    const vents = parts.filter((x) => x.p.smoke), beams = parts.filter((x) => x.p.move === "beam");
    const n = vents.length * PUFFS.high, pos = new Float32Array(n * 3), puff = new Float32Array(n * 3);
    // Puffs of all chimneys in turn, so a lower quality draws only the first ones of each
    for (let k = 0; k < PUFFS.high; k++) vents.forEach(({ b, p }, i) => {
      const at = k * vents.length + i, [x, y, z] = spot(b, p);
      pos.set([x, y + p.sy * 0.98, z], at * 3); puff.set([KIND[p.smoke!], hash01(at, 5), hash01(at, 6)], at * 3);
    });
    const smoke = new THREE.Points(new THREE.BufferGeometry(), smokeMaterial());
    smoke.geometry.setAttribute("position", new THREE.BufferAttribute(pos, 3)); smoke.geometry.setAttribute("aPuff", new THREE.BufferAttribute(puff, 3));
    smoke.frustumCulled = false; smoke.renderOrder = 20; smoke.name = "smoke";
    // Beam with the head over the well and a weight at the other end
    const box = (w: number, h: number, d: number, y: number, z: number, color: number) => { const g = new THREE.BoxGeometry(w, h, d).translate(0, y, z), c = new THREE.Color(color); g.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: g.getAttribute("position").count }, () => c.toArray()).flat(), 3)); return g; };
    const pieces = [box(0.075, 0.09, BEAM.long, 0, 0, 0xe3a92b), box(0.09, 0.3, 0.12, -0.03, BEAM.long / 2, 0xe3a92b), box(0.2, 0.22, 0.16, -0.04, -BEAM.long / 2, 0x2c3238), box(0.05, 0.05, 0.05, -0.05, 0, 0x5d6872)];
    const shape = new THREE.BufferGeometry(), index: number[] = [];
    let base = 0;
    for (const g of pieces) { index.push(...[...g.index!.array].map((i) => i + base)); base += g.getAttribute("position").count; }
    for (const name of ["position", "normal", "color"]) shape.setAttribute(name, new THREE.Float32BufferAttribute(pieces.flatMap((g) => [...g.getAttribute(name).array]), 3));
    shape.setIndex(index); pieces.forEach((g) => g.dispose());
    const pump = new THREE.InstancedMesh(shape, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }), Math.max(1, beams.length));
    pump.count = beams.length; pump.receiveShadow = true; pump.frustumCulled = false;
    const list = beams.map(({ b, p }) => ({ at: new THREE.Vector3(...spot(b, p)), turn: (b.rot * Math.PI) / 2, phase: p.phase ?? 0 }));
    return { vents: vents.length, smoke, pump, list, dispose() { smoke.geometry.dispose(); smoke.material.dispose(); shape.dispose(); (pump.material as THREE.Material).dispose(); pump.dispose(); } };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useEffect(() => () => draw.dispose(), [draw]);
  const o = useMemo(() => new THREE.Object3D(), []);
  useFrame(({ camera, gl }, dt) => {
    if (!calm.current) time.current += Math.min(dt, 0.1);
    const t = time.current, { smoke, pump, list } = draw;
    smoke.material.uniforms.uTime.value = t; smoke.material.uniforms.uScale.value = gl.domElement.height * camera.projectionMatrix.elements[5] * 0.5;
    smoke.geometry.setDrawRange(0, draw.vents * PUFFS[useUI.getState().tier]);
    list.forEach((b, i) => { o.position.copy(b.at); o.rotation.set(Math.sin(t * 1.5 + b.phase) * 0.26, b.turn, 0, "YXZ"); o.updateMatrix(); pump.setMatrixAt(i, o.matrix); });
    if (list.length) pump.instanceMatrix.needsUpdate = true;
  });
  return <><primitive object={draw.smoke} /><primitive object={draw.pump} /></>;
}

/** Land for sale around the city with its boards, bought land with its roads, and everything that smokes. */
export function Outskirts({ layout, land, roads, buildings }: { layout: Layout; land: number[]; roads: Rect[]; buildings: SceneBuilding[] }) {
  const tier = useUI((s) => s.tier), { gl } = useThree();
  const plots = plotsOf(layout.seed), roadKey = JSON.stringify(roads.filter((r) => r.x < 0 || r.z < 0 || r.x + r.w > W || r.z + r.d > D).map(({ x, z, w, d }) => ({ x, z, w, d }))), sold = land.join();
  const outer = (r: Rect) => r.x < 0 || r.z < 0 || r.x + r.w > W || r.z + r.d > D, takenKey = JSON.stringify([...roads, ...buildings].filter(outer).map(({ x, z, w, d }) => ({ x, z, w, d })));
  const geometry = useMemo(() => plate(plots), [plots]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const ground = useMemo(() => {
    const built = JSON.parse(roadKey) as Rect[], map = new THREE.CanvasTexture(paintPlots(plots, tier === "low" ? 12 : 24, built)), cover = plotCover(plots, built);
    map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = tier === "low" ? 2 : 8;
    const material = plateMaterial(map, cover, true);
    return { material, dispose() { material.dispose(); map.dispose(); cover.dispose(); } };
  }, [plots, roadKey, tier]);
  useEffect(() => () => ground.dispose(), [ground]);
  const marks = useMemo(() => { const own = new Set(sold ? sold.split(",").map(Number) : []); return { boards: boards(plots, own), stakes: stakes(plots, own, JSON.parse(takenKey)) }; }, [plots, sold, takenKey]);
  useEffect(() => { gl.shadowMap.needsUpdate = true; return () => { marks.boards.dispose(); marks.stakes.dispose(); }; }, [marks, gl]);
  useFrame(() => { marks.boards.mesh.material.emissiveIntensity = 0.05 + 0.5 * uniforms.uNight.value; });
  return (
    <>
      <mesh geometry={geometry} material={ground.material} receiveShadow renderOrder={10} />
      <primitive object={marks.boards.mesh} />
      <primitive object={marks.stakes.mesh} />
      <Motion buildings={buildings} />
    </>
  );
}
