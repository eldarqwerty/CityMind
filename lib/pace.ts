/**
 * Keeps the 3D scene at 60 frames a second. It knows nothing about three.js: frame times go in, a step of the quality ladder comes out.
 * One step down after a slow second, one step up after a long smooth time. A step that was too heavy is not tried again.
 */
export type Tier = "low" | "medium" | "high";
export interface Step { tier: Tier; dpr: number }
const SCALES: [Tier, number][] = [["high", 1.75], ["high", 1.5], ["high", 1.25], ["high", 1], ["medium", 1], ["medium", 0.85], ["low", 0.85], ["low", 0.7]];
const PHONE: [Tier, number][] = [["medium", 1.75], ["medium", 1.5], ["medium", 1.25], ["medium", 1], ["low", 1], ["low", 0.85], ["low", 0.7]];

/** Steps from the best picture to the fastest one. Phones have small sharp screens and begin without the heaviest tier. */
export function ladder(ratio: number, phone: boolean): Step[] {
  const out: Step[] = [];
  for (const [tier, scale] of phone ? PHONE : SCALES) {
    const dpr = Math.min(scale, ratio), last = out.at(-1);
    if (!last || last.tier !== tier || last.dpr !== dpr) out.push({ tier, dpr });
  }
  return out;
}

/** 60 frames a second with room for the uneven timing of browsers. */
const SLOW = 17.8, SMOOTH = 17.2, VERY_SLOW = 24, WINDOW = 0.8, CALM = 8;
export class Pace {
  at: number;
  private time = 0;
  private frames = 0;
  private skip = 2;
  private calm = 0;
  private slow = 0;
  /** Best step that is still allowed. */
  private best = 0;
  /** Frame time and step before the first step down in a row. */
  private before: { ms: number; at: number } | null = null;
  private hold = false;
  /** Average time of a frame in the last window. */
  ms = 0;

  constructor(readonly steps: Step[], start = steps.findIndex((s) => s.dpr <= 1.5)) { this.at = Math.max(0, start); }

  /** Takes the time since the last frame in seconds. Returns true when the step has changed. */
  frame(dt: number): boolean {
    // A hidden tab or a dialog of the browser is not a slow frame
    if (dt > 1) { this.time = this.frames = 0; this.skip = 1; return false; }
    this.time += dt; this.frames++;
    if (this.time < WINDOW) return false;
    this.ms = (this.time / this.frames) * 1000;
    this.time = this.frames = 0;
    if (this.skip > 0) { this.skip--; return false; }
    if (this.hold) return false;
    if (this.ms > SLOW) {
      this.calm = 0;
      if (++this.slow < 2 && this.ms < VERY_SLOW) return false;
      this.before ??= { ms: this.ms, at: this.at };
      if (this.at < this.steps.length - 1) return this.go(Math.min(this.steps.length - 1, this.at + (this.ms > 2 * VERY_SLOW ? 2 : 1)), true);
      // The whole way down changed nothing: the screen or a power saving mode limits the frames, so the good picture comes back
      if (this.ms > this.before.ms * 0.9 && this.before.ms < 45) { this.hold = true; return this.go(this.before.at, false); }
      return false;
    }
    this.slow = 0;
    if (this.ms > SMOOTH || ++this.calm < CALM) return false;
    this.before = null;
    return this.at > this.best ? this.go(this.at - 1, false) : false;
  }
  private go(to: number, down: boolean) {
    if (down) this.best = Math.max(this.best, this.at + 1);
    const changed = to !== this.at;
    this.at = to; this.slow = this.calm = 0; this.skip = 1;
    return changed;
  }
}
