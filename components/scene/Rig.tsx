"use client";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import type { OrbitControls as Controls } from "three-stdlib";
import { D, W, type Layout } from "@/sim/layout";
import { Gesture } from "@/lib/gesture";
import { padWheel, usePad } from "@/lib/pointer";
import { useUI } from "@/lib/ui";
import { hold, over } from "./limits";

export type SceneMode = "landing" | "city" | "idle";
interface Pose { x: number; z: number; distance: number; azimuth: number; polar: number }
const HOME: Pose = { x: 1, z: -5, distance: 82, azimuth: -0.62, polar: 1.02 };
const LANDING: Pose = { x: 10, z: -4, distance: 47, azimuth: -0.95, polar: 1.24 };
const ISO: Pose = { x: 0, z: 0, distance: 88, azimuth: -Math.PI / 4, polar: 0.9553 };
const TOP: Pose = { x: 0, z: 0, distance: 98, azimuth: 0, polar: 0.02 };
/** Near enough to look a passer-by in the face. */
const CLOSEST = 0.55, FARTHEST = 150;
/** Close up the camera looks at people and cars, not at the asphalt under them. */
const lift = (distance: number) => 0.1 * (1 - THREE.MathUtils.smoothstep(distance, 1, 5));
const MOUSE = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.ROTATE }, PAD = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.PAN };
const PINCH = 1.8, STEEPEST = 1.47;
const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

export function Rig({ mode, layout }: { mode: SceneMode; layout: Layout }) {
  const controls = useRef<Controls>(null);
  const { camera, gl, size } = useThree();
  const surface = useThree((s) => s.events.connected as HTMLElement | undefined) ?? gl.domElement;
  const flight = useRef<{ from: Pose; to: Pose; t: number; seconds: number } | null>(null);
  const keys = useRef(new Set<string>());
  const calm = useRef(false);
  const narrow = size.width < 700, pad = usePad();

  const pose = (): Pose => {
    const target = controls.current!.target, s = new THREE.Spherical().setFromVector3(camera.position.clone().sub(target));
    return { x: target.x, z: target.z, distance: s.radius, azimuth: s.theta, polar: s.phi };
  };
  const place = (p: Pose) => {
    controls.current!.target.set(p.x, lift(p.distance), p.z);
    camera.position.setFromSphericalCoords(p.distance, Math.max(0.01, p.polar), p.azimuth).add(controls.current!.target);
    settle();
    controls.current!.update();
  };
  /** Lifts the camera over the hills. Its place on the map stays, so zooming out and turning never throw it back. */
  const settle = () => {
    const c = controls.current!, p = camera.position;
    p.y = over(layout, p, Math.max(0.12, camera.near * 1.1));
    // The controls would shorten the way of a lifted camera and pull it in a little in every frame
    c.maxDistance = Math.max(FARTHEST, p.distanceTo(c.target) + 0.001);
  };
  const fly = (to: Partial<Pose>, seconds = 1.1) => {
    const from = pose(), next = { ...from, ...to };
    // Turn along the shorter way
    next.azimuth = from.azimuth + Math.atan2(Math.sin(next.azimuth - from.azimuth), Math.cos(next.azimuth - from.azimuth));
    if (calm.current) place(next);
    else flight.current = { from, to: next, t: 0, seconds };
  };

  useEffect(() => { calm.current = matchMedia("(prefers-reduced-motion: reduce)").matches; }, []);
  const previous = useRef<SceneMode | null>(null);
  useEffect(() => {
    if (!controls.current) return;
    const scale = narrow ? 1.35 : 1;
    if (previous.current === null || previous.current === "idle") place(mode === "landing" ? { ...LANDING, distance: LANDING.distance * scale } : { ...HOME, distance: HOME.distance * scale });
    else if (mode === "city" && previous.current === "landing") fly({ ...HOME, distance: HOME.distance * scale }, 2.4);
    else if (mode === "landing") fly({ ...LANDING, distance: LANDING.distance * scale }, 1.6);
    previous.current = mode;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  const command = useUI((s) => s.camera);
  useEffect(() => {
    if (!command || !controls.current) return;
    if (command.type === "focus") fly({ x: command.x - W / 2, z: command.z - D / 2, distance: command.distance, polar: 0.92 });
    else if (command.type === "reset") fly({ ...HOME, distance: HOME.distance * (narrow ? 1.35 : 1) });
    else if (command.type === "home") fly({ ...LANDING, distance: LANDING.distance * (narrow ? 1.35 : 1) }, 1.4);
    else if (command.type === "top") fly({ ...TOP, distance: TOP.distance * (narrow ? 1.5 : 1) });
    else if (command.type === "iso") fly(ISO);
    else if (command.type === "zoom") fly({ distance: THREE.MathUtils.clamp(pose().distance * command.by, CLOSEST, FARTHEST) }, 0.35);
    else if (command.type === "rotate") fly({ azimuth: pose().azimuth + command.by }, 0.45);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [command]);

  useEffect(() => {
    if (mode !== "city") return;
    const held = keys.current;
    const down = (e: KeyboardEvent) => { if (!typing(e.target) && !e.ctrlKey && !e.metaKey && !e.altKey) held.add(e.code); };
    const up = (e: KeyboardEvent) => held.delete(e.code);
    const clear = () => held.clear();
    addEventListener("keydown", down); addEventListener("keyup", up); addEventListener("blur", clear);
    return () => { clear(); removeEventListener("keydown", down); removeEventListener("keyup", up); removeEventListener("blur", clear); };
  }, [mode]);
  useEffect(() => {
    // Any manual input takes over from a running camera flight
    const stop = () => { flight.current = null; };
    const el = gl.domElement;
    el.addEventListener("pointerdown", stop); el.addEventListener("wheel", stop, { passive: true });
    return () => { el.removeEventListener("pointerdown", stop); el.removeEventListener("wheel", stop); };
  }, [gl]);

  useEffect(() => {
    if (mode !== "city") return;
    const gesture = new Gesture();
    const orbit = (turn: number, tilt: number) => { flight.current = null; const p = pose(); place({ ...p, azimuth: p.azimuth + turn, polar: THREE.MathUtils.clamp(p.polar + tilt, 0.02, STEEPEST) }); };
    /** Two fingers push the map: what lies under them moves along. */
    const push = (x: number, y: number) => {
      flight.current = null;
      const p = pose(), unit = (2 * p.distance * Math.tan(THREE.MathUtils.degToRad((camera as THREE.PerspectiveCamera).fov / 2))) / gl.domElement.clientHeight;
      // Seen from the side the ground is shortened, but at the horizon it must not fly away
      const right = x * unit, back = (y * unit) / Math.max(0.6, Math.cos(p.polar)), sin = Math.sin(p.azimuth), cos = Math.cos(p.azimuth);
      place({ ...p, x: p.x + cos * right + sin * back, z: p.z - sin * right + cos * back });
    };
    const wheel = (e: WheelEvent) => {
      const c = controls.current;
      if (!c) return;
      // Also keeps a sideways swipe from leaving the page
      e.preventDefault();
      const event = e as WheelEvent & { wheelDeltaY?: number }, { turn, tilt, zoom, x, y } = gesture.read(event, padWheel(event));
      if (zoom === 1) { e.stopPropagation(); if (turn || tilt) orbit(turn, tilt); else if (x || y) push(x, y); return; }
      // The controls zoom to the pointer by 0.95 to the power of this speed
      c.zoomSpeed = Math.abs(Math.log(zoom) / Math.log(0.95));
    };
    const touch = () => { if (controls.current) controls.current.zoomSpeed = PINCH; };
    surface.addEventListener("wheel", wheel, { capture: true, passive: false }); surface.addEventListener("pointerdown", touch, true);
    // Safari on a Mac has its own events for a pinch and for two turning fingers
    type Twist = UIEvent & { scale: number; rotation: number; clientX: number; clientY: number };
    let scale = 1, rotation = 0;
    const begin = (e: Event) => { e.preventDefault(); scale = 1; rotation = 0; };
    const change = (e: Event) => {
      e.preventDefault();
      const t = e as Twist, by = t.scale / scale, angle = THREE.MathUtils.degToRad(t.rotation - rotation);
      scale = t.scale; rotation = t.rotation;
      if (angle) orbit(angle, 0);
      if (by > 0 && by !== 1) gl.domElement.dispatchEvent(new WheelEvent("wheel", { deltaY: -Math.log(by) * 100, ctrlKey: true, clientX: t.clientX, clientY: t.clientY, bubbles: true, cancelable: true }));
    };
    const mac = navigator.maxTouchPoints === 0;
    if (mac) { surface.addEventListener("gesturestart", begin); surface.addEventListener("gesturechange", change); }
    return () => {
      surface.removeEventListener("wheel", wheel, true); surface.removeEventListener("pointerdown", touch, true);
      surface.removeEventListener("gesturestart", begin); surface.removeEventListener("gesturechange", change);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, surface, gl]);

  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.05), c = controls.current;
    if (!c) return;
    // Close to the ground the camera must not cut into people and cars, far away a larger value keeps the depth exact
    const near = THREE.MathUtils.clamp(camera.position.distanceTo(c.target) * 0.06, 0.06, 0.5);
    if (Math.abs(camera.near - near) > near * 0.1) { camera.near = near; camera.updateProjectionMatrix(); }
    const f = flight.current;
    if (f) {
      f.t = Math.min(1, f.t + raw / f.seconds);
      const e = f.t < 0.5 ? 4 * f.t ** 3 : 1 - (-2 * f.t + 2) ** 3 / 2;
      const mix = (k: keyof Pose) => f.from[k] + (f.to[k] - f.from[k]) * e;
      place({ x: mix("x"), z: mix("z"), distance: mix("distance"), azimuth: mix("azimuth"), polar: mix("polar") });
      if (f.t >= 1) flight.current = null;
      return;
    }
    if (mode === "landing" && !calm.current) {
      const p = pose();
      place({ ...p, azimuth: p.azimuth + dt * 0.022 });
      return;
    }
    const k = keys.current;
    const x = Number(k.has("KeyD") || k.has("ArrowRight")) - Number(k.has("KeyA") || k.has("ArrowLeft"));
    const y = Number(k.has("KeyW") || k.has("ArrowUp")) - Number(k.has("KeyS") || k.has("ArrowDown"));
    const turn = Number(k.has("KeyE")) - Number(k.has("KeyQ")), closer = Number(k.has("Equal") || k.has("NumpadAdd")) - Number(k.has("Minus") || k.has("NumpadSubtract"));
    if (x || y) {
      const p = pose(), speed = dt * (Math.min(6, p.distance) + p.distance * 0.75);
      const dx = (Math.cos(p.azimuth) * x - Math.sin(p.azimuth) * y) * speed, dz = (-Math.sin(p.azimuth) * x - Math.cos(p.azimuth) * y) * speed;
      c.target.x += dx; c.target.z += dz; camera.position.x += dx; camera.position.z += dz;
    }
    if (turn) { const p = pose(); place({ ...p, azimuth: p.azimuth + turn * dt * 1.5 }); }
    if (closer) { const p = pose(); place({ ...p, distance: THREE.MathUtils.clamp(p.distance * Math.exp(-closer * dt * 1.4), CLOSEST, FARTHEST) }); }
    // The camera never leaves the city and the land around it
    const [hx, hz] = hold(c.target.x, c.target.z), cx = hx - c.target.x, cz = hz - c.target.z;
    if (cx || cz) { c.target.x += cx; c.target.z += cz; camera.position.x += cx; camera.position.z += cz; }
    const rise = lift(camera.position.distanceTo(c.target)) - c.target.y;
    if (rise) { camera.position.y += rise; c.target.y += rise; }
    settle();
  });

  return (
    <OrbitControls
      ref={controls} enabled={mode === "city"} enableDamping dampingFactor={0.12} zoomToCursor zoomSpeed={PINCH} rotateSpeed={pad ? 1.15 : 1} minDistance={CLOSEST} maxDistance={FARTHEST} maxPolarAngle={STEEPEST} screenSpacePanning={false}
      // On a touchpad a second button is hard to hold, so one pressed finger turns and two move. Shift swaps the first button on every device.
      mouseButtons={pad ? PAD : MOUSE} touches={{ ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE }}
    />
  );
}
