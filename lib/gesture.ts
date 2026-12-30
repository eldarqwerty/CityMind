/**
 * Turns wheel events into camera moves. On a touchpad two fingers move the map and a pinch zooms, one pressed finger turns (see Rig.tsx).
 * Otherwise a wheel zooms and a sideways swipe turns. With Option or Alt two fingers turn and tilt.
 */
export interface Wheel { deltaX: number; deltaY: number; deltaMode: number; ctrlKey: boolean; altKey: boolean; timeStamp: number; wheelDeltaY?: number }
/** turn and tilt in radians. zoom is the factor of the distance, below 1 comes closer. x and y move the map, in pixels. */
export interface Move { turn: number; tilt: number; zoom: number; x: number; y: number }
const REST: Move = { turn: 0, tilt: 0, zoom: 1, x: 0, y: 0 };
const RADIANS = 0.0045, LINE = 33, PAUSE = 180;
const limit = (v: number, by: number) => Math.max(-by, Math.min(by, v));

/** One notch of a mouse wheel. A touchpad on a Mac reports exactly three times the pixels, so 40 pixels are no notch. */
export function isNotch(e: Wheel) {
  if (e.deltaX || !e.deltaY) return false;
  const steps = Math.abs(e.deltaY) / 4.000244140625, delta = e.wheelDeltaY ?? 0;
  return e.deltaMode === 1 || (Math.abs(steps - Math.round(steps)) < 1e-6 && steps > 0.5) || (!!delta && delta % 120 === 0 && Math.abs(delta) !== Math.abs(e.deltaY) * 3);
}
/** Tells a touchpad from a mouse. Only clear signs count: two fingers never move along one axis exactly, a wheel always does. */
export class Detector {
  private notches = 0;
  private slants = 0;
  read(e: Wheel): "mouse" | "touchpad" | null {
    if (isNotch(e)) { this.slants = 0; return ++this.notches >= 3 ? "mouse" : null; }
    // Browsers report a pinch as a wheel with Ctrl, in fractions of a pixel
    const pinch = e.ctrlKey && Math.abs(e.deltaY) < 50 && !Number.isInteger(e.deltaY);
    if (!pinch && !(e.deltaX && e.deltaY)) return null;
    this.notches = 0;
    return ++this.slants >= 2 ? "touchpad" : null;
  }
}

export class Gesture {
  private x = 0;
  private y = 0;
  private last = -Infinity;
  private sideways = false;

  read(e: Wheel, pad = false): Move {
    const unit = e.deltaMode === 1 ? LINE : e.deltaMode === 2 ? 400 : 1, dx = e.deltaX * unit, dy = e.deltaY * unit;
    // Browsers report a pinch as a wheel with Ctrl
    if (e.ctrlKey) return { ...REST, zoom: Math.exp(limit(dy, 50) * 0.01) };
    if (e.altKey) return { ...REST, turn: dx * RADIANS, tilt: dy * RADIANS };
    if (pad) return { ...REST, x: dx, y: dy };
    if (e.timeStamp - this.last > PAUSE) { this.x = this.y = 0; this.sideways = false; }
    this.last = e.timeStamp;
    // Fingers never move along one axis exactly: the recent direction decides, and it takes a clear change to switch
    this.x = this.x * 0.8 + Math.abs(dx); this.y = this.y * 0.8 + Math.abs(dy);
    this.sideways = this.sideways ? this.y < this.x * 1.6 : this.x > this.y * 1.2;
    if (this.sideways) return { ...REST, turn: dx * RADIANS };
    // One slow notch of a mouse on macOS is only a few pixels
    const notch = e.deltaMode === 1 || (!dx && !!e.wheelDeltaY && e.wheelDeltaY % 120 === 0);
    return { ...REST, zoom: dy ? Math.exp(Math.sign(dy) * Math.min(120, Math.max(notch ? 60 : 0, Math.abs(dy))) * 0.0016) : 1 };
  }
}
