"use client";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { D, W, type Layout, type Rect } from "@/sim/layout";
import { hash01 } from "@/sim/rng";
import { useUI, type Light } from "@/lib/ui";
import { paintGround } from "./ground";
import { facadeMaterial, sharedGeometries, treeMaterial, uniforms, waterMaterial } from "./materials";
import { Style } from "./parts";

const OX = W / 2, OZ = D / 2;

/** Two land plates with smooth banks, an embankment wall and the painted street texture. */
export function Ground({ layout, roads }: { layout: Layout; roads: Rect[] }) {
  const tier = useUI((s) => s.tier);
  const invalidateTexture = JSON.stringify(roads);
  const texture = useMemo(() => {
    const t = new THREE.CanvasTexture(paintGround(layout, tier === "low" ? 12 : tier === "medium" ? 18 : 24, JSON.parse(invalidateTexture)));
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = tier === "low" ? 2 : 8;
    return t;
  }, [layout, tier, invalidateTexture]);
  useEffect(() => () => texture.dispose(), [texture]);
  const [land, wall] = useMemo(() => {
    const pos: number[] = [], uv: number[] = [], wallPos: number[] = [];
    const quad = (x0: number, x1: number, a0: number, a1: number, b0: number, b1: number) => {
      const v = (x: number, z: number) => { pos.push(x - OX, 0, z - OZ); uv.push(x / W, 1 - z / D); };
      v(x0, a0); v(x0, b0); v(x1, b1); v(x0, a0); v(x1, b1); v(x1, a1);
    };
    const side = (x0: number, z0: number, x1: number, z1: number) => {
      const v = (x: number, y: number, z: number) => wallPos.push(x - OX, y, z - OZ);
      v(x0, 0, z0); v(x0, -1.2, z0); v(x1, -1.2, z1); v(x0, 0, z0); v(x1, -1.2, z1); v(x1, 0, z1);
    };
    const step = 0.5;
    for (let x = 0; x < W; x += step) {
      const a = layout.river(x), b = layout.river(x + step);
      quad(x, x + step, 0, 0, a.top, b.top);
      quad(x, x + step, a.bottom, b.bottom, D, D);
      side(x, a.top, x + step, b.top);
      side(x + step, b.bottom, x, a.bottom);
    }
    const make = (p: number[], t?: number[]) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
      if (t) g.setAttribute("uv", new THREE.Float32BufferAttribute(t, 2));
      g.computeVertexNormals();
      return g;
    };
    return [make(pos, uv), make(wallPos)];
  }, [layout]);
  useEffect(() => () => { land.dispose(); wall.dispose(); }, [land, wall]);
  return (
    <>
      <mesh geometry={land} receiveShadow><meshStandardMaterial map={texture} roughness={0.95} /></mesh>
      <mesh geometry={wall}><meshStandardMaterial color={0xa39c8d} roughness={1} side={THREE.DoubleSide} /></mesh>
    </>
  );
}

/** Low hills with woods around the city. The river continues through them. */
export function Surroundings({ layout }: { layout: Layout }) {
  const geometry = useMemo(() => {
    const size = 420, n = 110;
    const g = new THREE.PlaneGeometry(size, size, n, n).rotateX(-Math.PI / 2).toNonIndexed();
    const position = g.getAttribute("position") as THREE.BufferAttribute;
    const height = (x: number, z: number) => {
      const out = Math.hypot(Math.max(0, Math.abs(x) - OX), Math.max(0, Math.abs(z) - OZ));
      if (out < 0.5) return -2.5;
      const { top, bottom } = layout.river(x + OX);
      const mid = (top + bottom) / 2 - OZ;
      const bank = Math.min(1, Math.max(0, (Math.abs(z - mid) - 5) / 26));
      const wave = 0.5 + 0.3 * Math.sin(x * 0.045 + 1.3) * Math.cos(z * 0.05) + 0.2 * Math.sin(x * 0.11 + z * 0.07) + 0.16 * (hash01(Math.round(x * 3), Math.round(z * 3)) - 0.5);
      return (Math.abs(z - mid) < 5 ? -2.2 : -0.12) + Math.min(1, out / 90) * bank * wave * 30;
    };
    const colors: number[] = [], c = new THREE.Color();
    for (let i = 0; i < position.count; i++) position.setY(i, height(position.getX(i), position.getZ(i)));
    for (let i = 0; i < position.count; i += 3) {
      const y = (position.getY(i) + position.getY(i + 1) + position.getY(i + 2)) / 3;
      c.setHSL(0.24 - 0.05 * hash01(i, 3), 0.2 + 0.08 * hash01(i, 1), 0.31 + 0.05 * hash01(i, 2) + Math.min(0.1, y * 0.004));
      for (let k = 0; k < 3; k++) colors.push(c.r, c.g, c.b);
    }
    g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    g.computeVertexNormals();
    return { g, height };
  }, [layout]);
  const woods = useMemo(() => {
    const spots: [number, number, number, number][] = [];
    for (let i = 0; i < 2600; i++) {
      const a = hash01(i, 71) * Math.PI * 2, r = 52 + hash01(i, 72) * 90;
      const x = Math.cos(a) * r * 1.1, z = Math.sin(a) * r;
      if (Math.abs(x) < OX + 1.5 && Math.abs(z) < OZ + 1.5) continue;
      const y = geometry.height(x, z);
      if (y < -0.2 || hash01(Math.round(x / 9), Math.round(z / 9), 73) < 0.42) continue;
      spots.push([x, y - 0.1, z, 1.3 + hash01(i, 74) * 1.5]);
    }
    const mesh = new THREE.InstancedMesh(sharedGeometries().tree, treeMaterial(), spots.length);
    const o = new THREE.Object3D(), c = new THREE.Color();
    spots.forEach(([x, y, z, s], i) => {
      o.position.set(x, y, z); o.scale.set(s, s * 1.2, s); o.rotation.y = i; o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix); mesh.setColorAt(i, c.setHSL(0.3, 0.2, 0.55 + 0.2 * hash01(i, 75)));
    });
    return mesh;
  }, [geometry]);
  useEffect(() => () => { geometry.g.dispose(); (woods.material as THREE.Material).dispose(); woods.dispose(); }, [geometry, woods]);
  return (
    <>
      <mesh geometry={geometry.g}><meshStandardMaterial vertexColors flatShading roughness={1} /></mesh>
      <primitive object={woods} />
    </>
  );
}

export function River() {
  const material = useMemo(() => {
    const m = waterMaterial();
    m.uniforms.uTime = uniforms.uTime; m.uniforms.uNight = uniforms.uNight; m.uniforms.uSky = uniforms.uSky;
    m.uniforms.uSun.value = sun; m.uniforms.uSunColor.value = sunColor;
    return m;
  }, []);
  useEffect(() => () => material.dispose(), [material]);
  return <mesh material={material} position={[0, -0.55, 0]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[420, 60]} /></mesh>;
}

export function Bridges({ layout }: { layout: Layout }) {
  const group = useMemo(() => {
    const parts: [number, number, number, number, number, number, number, number?][] = [];
    layout.bridges.forEach((b, i) => {
      const len = b.to - b.from, z = (b.from + b.to) / 2 - OZ, x = b.x + b.w / 2 - OX;
      parts.push([x, -0.16, z, 2.1, 0.22, len, 0x4a515a], [x - 1.08, 0.05, z, 0.12, 0.16, len, 0xd5d9dd], [x + 1.08, 0.05, z, 0.12, 0.16, len, 0xd5d9dd], [x, 0.061, z, 0.06, 0.005, len, 0xe9c76a]);
      if (i % 2 === 0) {
        // Cable-stayed bridge
        for (const s of [-1, 1]) {
          parts.push([x + s * 1.2, -1.2, z, 0.2, 5.4, 0.26, 0xe7eaee]);
          for (let k = 1; k <= 5; k++)
            for (const t of [-1, 1]) {
              const run = (k * (len / 2 - 0.6)) / 5, top = 4 - (5 - k) * 0.42, length = Math.hypot(run, top);
              parts.push([x + s * 1.2, top / 2 + 0.06, z + (t * run) / 2, 0.035, 0.035, length, 0xf4f6f8, t * Math.atan2(top, run)]);
            }
        }
        parts.push([x, 3.6, z, 2.5, 0.16, 0.2, 0xe7eaee]);
      } else {
        for (let k = 1; k < 4; k++) parts.push([x, -1.4, b.from - OZ + (len * k) / 4, 1.7, 1.25, 0.36, 0xb9b2a4]);
        for (const s of [-1, 1]) for (let k = 0; k <= 8; k++) parts.push([x + s * 1.08, 0.2, b.from - OZ + (len * k) / 8, 0.1, 0.42, 0.1, 0xd5d9dd]);
      }
    });
    const geometry = sharedGeometries().box.clone();
    geometry.setAttribute("aFx", new THREE.InstancedBufferAttribute(new Float32Array(parts.length * 4).fill(Style.Plain), 4));
    const mesh = new THREE.InstancedMesh(geometry, facadeMaterial(), parts.length);
    const o = new THREE.Object3D(), c = new THREE.Color();
    parts.forEach(([x, y, z, sx, sy, sz, color, rx], i) => {
      o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.rotation.set(rx ?? 0, 0, 0); o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix); mesh.setColorAt(i, c.setHex(color));
    });
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }, [layout]);
  useEffect(() => () => { group.geometry.dispose(); (group.material as THREE.Material).dispose(); group.dispose(); }, [group]);
  return <primitive object={group} />;
}

interface Mood { sun: [number, number, number]; color: number; power: number; sky: number; ground: number; ambient: number; top: number; horizon: number; night: number }
const MOODS: Record<Exclude<Light, "auto">, Mood> = {
  day: { sun: [48, 62, 34], color: 0xfff3dd, power: 2.9, sky: 0xcfe3f7, ground: 0x8b8a76, ambient: 1.15, top: 0x4f8fcb, horizon: 0xc7dbe8, night: 0 },
  sunset: { sun: [-58, 27, 34], color: 0xffb57f, power: 2.8, sky: 0xaebfe6, ground: 0x6f6468, ambient: 1.35, top: 0x33507f, horizon: 0xe3ad93, night: 0.34 },
  night: { sun: [-30, 55, -28], color: 0x8fb0ff, power: 0.62, sky: 0x37507e, ground: 0x141b28, ambient: 0.62, top: 0x050a16, horizon: 0x16233a, night: 1 },
};
const sun = new THREE.Vector3(48, 62, 34);
const sunColor = new THREE.Color(0xffffff);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** Automatic light runs through a full day in four minutes. */
function autoMood(seconds: number): [Mood, Mood, number] {
  const { day, sunset, night } = MOODS;
  const stops: [number, Mood][] = [[0, day], [0.38, day], [0.5, sunset], [0.6, night], [0.86, night], [0.94, { ...sunset, sun: [62, 18, 20] }], [1, day]];
  const t = (seconds / 240) % 1;
  const i = stops.findIndex(([at]) => at > t) - 1;
  return [stops[i][1], stops[i + 1][1], (t - stops[i][0]) / (stops[i + 1][0] - stops[i][0])];
}

export function Atmosphere({ far }: { far: number }) {
  const light = useUI((s) => s.light), tier = useUI((s) => s.tier);
  const { scene, gl } = useThree();
  const dir = useRef<THREE.DirectionalLight>(null), hemi = useRef<THREE.HemisphereLight>(null);
  const now = useRef({ sun: new THREE.Vector3(...MOODS.sunset.sun), color: new THREE.Color(MOODS.sunset.color), power: 3, sky: new THREE.Color(MOODS.sunset.sky), ground: new THREE.Color(MOODS.sunset.ground), ambient: 1, top: new THREE.Color(MOODS.sunset.top), horizon: new THREE.Color(MOODS.sunset.horizon), night: 0.55, shadow: 0 });
  const sky = useMemo(() => new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, sun: { value: sun }, sunColor: { value: sunColor }, night: uniforms.uNight },
    vertexShader: "varying vec3 v; void main(){ v = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `uniform vec3 top, horizon, sun, sunColor; uniform float night; varying vec3 v;
      float h(vec3 p){ return fract(sin(dot(p, vec3(12.98, 78.23, 37.71))) * 43758.5453); }
      void main(){ vec3 d = normalize(v); float t = pow(clamp(d.y, 0.0, 1.0), 0.55);
        vec3 c = mix(horizon, top, t); float a = max(dot(d, normalize(sun)), 0.0);
        c += sunColor * (pow(a, 420.0) * 1.4 + pow(a, 9.0) * 0.18) * (1.0 - 0.6 * night);
        c += vec3(0.8, 0.88, 1.0) * step(0.9975, h(floor(d * 190.0))) * smoothstep(0.7, 1.0, night) * step(0.05, d.y) * 0.7;
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }), []);
  const fog = useMemo(() => new THREE.Fog(0xffffff, 70, 260), []);
  useEffect(() => {
    scene.fog = fog;
    return () => { scene.fog = null; sky.dispose(); };
  }, [scene, fog, sky]);
  useEffect(() => { gl.shadowMap.needsUpdate = true; }, [gl, tier]);

  useFrame(({ clock }, dt) => {
    const s = now.current;
    const [a, b, t] = light === "auto" ? autoMood(clock.elapsedTime) : [MOODS[light], MOODS[light], 0];
    const k = 1 - Math.exp(-dt * 3);
    const tint = (c: THREE.Color, x: number, y: number) => c.lerp(tmp.setHex(x).lerp(tmp2.setHex(y), t), k);
    s.sun.lerp(v1.set(...a.sun).lerp(v2.set(...b.sun), t), k);
    tint(s.color, a.color, b.color); tint(s.sky, a.sky, b.sky); tint(s.ground, a.ground, b.ground); tint(s.top, a.top, b.top); tint(s.horizon, a.horizon, b.horizon);
    s.power = mix(s.power, mix(a.power, b.power, t), k); s.ambient = mix(s.ambient, mix(a.ambient, b.ambient, t), k); s.night = mix(s.night, mix(a.night, b.night, t), k);
    sun.copy(s.sun); sunColor.copy(s.color).multiplyScalar(Math.min(1, s.power / 2));
    uniforms.uNight.value = s.night; uniforms.uTime.value += dt; uniforms.uSky.value.copy(s.horizon).lerp(s.top, 0.35);
    sky.uniforms.top.value.copy(s.top); sky.uniforms.horizon.value.copy(s.horizon);
    fog.color.copy(s.horizon); fog.near = far * 0.28; fog.far = far;
    if (dir.current && hemi.current) {
      dir.current.position.copy(s.sun); dir.current.color.copy(s.color); dir.current.intensity = s.power;
      hemi.current.color.copy(s.sky); hemi.current.groundColor.copy(s.ground); hemi.current.intensity = s.ambient;
    }
    // Shadows are redrawn only while the sun moves, at most four times a second
    s.shadow += dt;
    if (s.shadow > 0.25 && s.sun.distanceToSquared(last) > 0.6) { last.copy(s.sun); s.shadow = 0; gl.shadowMap.needsUpdate = true; }
  });
  return (
    <>
      <mesh material={sky} frustumCulled={false} renderOrder={-1}><sphereGeometry args={[340, 24, 16]} /></mesh>
      <hemisphereLight ref={hemi} />
      <directionalLight ref={dir} castShadow={tier !== "low"} shadow-mapSize={tier === "high" ? [3072, 3072] : [1536, 1536]} shadow-bias={-0.0006} shadow-normalBias={0.05}
        key={tier}>
        <orthographicCamera attach="shadow-camera" args={[-64, 64, 62, -62, 1, 190]} />
      </directionalLight>
    </>
  );
}
const tmp = new THREE.Color(), tmp2 = new THREE.Color(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), last = new THREE.Vector3();
