"use client";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { isWinter, useUI } from "@/lib/ui";
import { uniforms } from "./materials";

/** Flakes per box: a small one around the camera and a large one in front of it. */
const COUNT = { low: 350, medium: 1300, high: 2600 }, BOXES = [9, 64];
/** Snow falls in boxes that move with the camera. Every flake returns at the other side, so nothing is ever written after the start. */
export function Snowfall() {
  const tier = useUI((s) => s.tier), winter = useUI((s) => isWinter(s.season));
  const layers = useMemo(() => BOXES.map((size, k) => {
    const n = COUNT.high, p = new Float32Array(n * 3), g = new THREE.BufferGeometry();
    for (let i = 0; i < p.length; i++) p[i] = ((Math.sin((i + 1) * 12.9898 + k * 7.1) * 43758.5453) % 1 + 1) % 1;
    g.setAttribute("position", new THREE.BufferAttribute(p, 3));
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uTime: uniforms.uTime, uNight: uniforms.uNight, uSnow: uniforms.uSnow, uSize: { value: size }, uMiddle: { value: new THREE.Vector3() }, uScale: { value: 900 }, uDpr: { value: 1 } },
      vertexShader: `uniform float uTime, uSize, uScale, uDpr, uSnow; uniform vec3 uMiddle; varying float vA;
        void main() {
          float r = fract(position.x * 91.7 + position.y * 37.3), fall = uTime * (0.42 + 0.3 * r);
          vec3 w = position * uSize + vec3(uTime * 0.16 + 0.22 * sin(uTime * 0.7 + r * 40.0), -fall, 0.2 * cos(uTime * 0.6 + r * 60.0));
          w = mod(w - uMiddle + 0.5 * uSize, uSize) - 0.5 * uSize; vec3 rim = abs(w) / (0.5 * uSize); w += uMiddle;
          vec4 mv = viewMatrix * vec4(w, 1.0); float d = max(0.05, -mv.z), real = (0.016 + 0.014 * r) * uScale / d;
          gl_PointSize = clamp(real, 1.6 * uDpr, 9.0 * uDpr);
          vA = uSnow * (1.0 - smoothstep(0.75, 1.0, max(rim.x, max(rim.y, rim.z)))) * smoothstep(0.35, 1.1, d) * mix(1.0, clamp(real / (1.6 * uDpr), 0.3, 1.0), 0.75) * step(-0.5, w.y);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `uniform float uNight; varying float vA;
        void main() {
          float a = (1.0 - smoothstep(0.35, 1.0, length(gl_PointCoord - 0.5) * 2.0)) * vA;
          if (a < 0.01) discard;
          gl_FragColor = vec4(mix(vec3(1.0), vec3(0.5, 0.56, 0.68), uNight), a * 0.9);
          #include <colorspace_fragment>
        }`,
    });
    const points = new THREE.Points(g, m);
    points.frustumCulled = false; points.renderOrder = 20; points.name = "snowfall";
    return points;
  }), []);
  useEffect(() => () => { for (const l of layers) { l.geometry.dispose(); l.material.dispose(); } }, [layers]);
  useFrame(({ camera, gl }) => {
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    layers.forEach((l, k) => {
      const u = l.material.uniforms;
      l.visible = !still && (winter || uniforms.uSnow.value > 0.02);
      l.geometry.setDrawRange(0, COUNT[tier]);
      camera.getWorldDirection(u.uMiddle.value).multiplyScalar(BOXES[k] * 0.42).add(camera.position);
      u.uScale.value = gl.domElement.height * camera.projectionMatrix.elements[5] * 0.5; u.uDpr.value = gl.getPixelRatio();
    });
  });
  return layers.map((l, i) => <primitive key={i} object={l} />);
}
