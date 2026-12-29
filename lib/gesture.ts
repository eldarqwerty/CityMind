/**
 * Turns wheel events of mice and touchpads into camera moves. Two fingers sideways turn, up and down zoom, a pinch zooms,
 * with Option or Alt two fingers turn and tilt. A mouse wheel only zooms, so no guess about the device is needed.
 */
export interface Wheel { deltaX: number; deltaY: number; deltaMode: number; ctrlKey: boolean; altKey: boolean; timeStamp: number; wheelDeltaY?: number }
/** turn and tilt in radians. zoom is the factor of the distance, below 1 comes closer. */
export interface Move { turn: number; tilt: number; zoom: number }
const RADIANS = 0.0045, LINE = 33, PAUSE = 180;
const limit = (v: number, by: number) => Math.max(-by, Math.min(by, v));

export class Gesture {
  private x = 0;
  private y = 0;
  private last = -Infinity;
  private sideways = false;

  read(e: Wheel): Move {
    const unit = e.deltaMode === 1 ? LINE : e.deltaMode === 2 ? 400 : 1, dx = e.deltaX * unit, dy = e.deltaY * unit;
    // Browsers report a pinch as a wheel with Ctrl
    if (e.ctrlKey) return { turn: 0, tilt: 0, zoom: Math.exp(limit(dy, 50) * 0.01) };
    if (e.altKey) return { turn: dx * RADIANS, tilt: dy * RADIANS, zoom: 1 };
    if (e.timeStamp - this.last > PAUSE) { this.x = this.y = 0; this.sideways = false; }
    this.last = e.timeStamp;
    // Fingers never move along one axis exactly: the recent direction decides, and it takes a clear change to switch
    this.x = this.x * 0.8 + Math.abs(dx); this.y = this.y * 0.8 + Math.abs(dy);
    this.sideways = this.sideways ? this.y < this.x * 1.6 : this.x > this.y * 1.2;
    if (this.sideways) return { turn: dx * RADIANS, tilt: 0, zoom: 1 };
    // One slow notch of a mouse on macOS is only a few pixels
    const notch = e.deltaMode === 1 || (!dx && !!e.wheelDeltaY && e.wheelDeltaY % 120 === 0);
    return { turn: 0, tilt: 0, zoom: dy ? Math.exp(Math.sign(dy) * Math.min(120, Math.max(notch ? 60 : 0, Math.abs(dy))) * 0.0016) : 1 };
  }
}
