import { describe, expect, it } from "vitest";
import { ladder, Pace, type Step } from "@/lib/pace";

/** A display that shows a frame at the next refresh after the picture is ready. */
function run(pace: Pace, seconds: number, cost: (s: Step) => number, refresh = 1 / 60) {
  let changes = 0;
  for (let t = 0; t < seconds;) { const dt = Math.max(refresh, cost(pace.steps[pace.at])); t += dt; if (pace.frame(dt)) changes++; }
  return changes;
}
const pixels = (full: number) => (s: Step) => (full / 1000) * (s.dpr / 1.5) ** 2 * (s.tier === "high" ? 1 : s.tier === "medium" ? 0.75 : 0.45);

describe("keeping 60 frames a second", () => {
  it("leaves out steps that a simple screen cannot show", () => {
    expect(ladder(1, false).map((s) => s.tier + s.dpr)).toEqual(["high1", "medium1", "medium0.85", "low0.85", "low0.7"]);
    expect(ladder(3, true)[0]).toEqual({ tier: "medium", dpr: 1.75 });
  });
  it("a fast device gets the best picture and stays there", () => {
    const p = new Pace(ladder(2, false));
    run(p, 60, pixels(4));
    expect(p.at).toBe(0);
    expect(run(p, 120, pixels(4))).toBe(0);
  });
  it("a slow device reaches 60 frames within a few seconds and does not swing", () => {
    for (const full of [20, 28, 40]) {
      const p = new Pace(ladder(2, false));
      run(p, 12, pixels(full));
      expect(pixels(full)(p.steps[p.at])).toBeLessThan(1 / 56);
      run(p, 60, pixels(full));
      expect(run(p, 120, pixels(full))).toBe(0);
      expect(p.ms).toBeLessThan(17.8);
    }
  });
  it("takes the simplest picture when nothing is fast enough", () => {
    const p = new Pace(ladder(1, false));
    run(p, 60, () => 0.2);
    expect(p.at).toBe(p.steps.length - 1);
  });
  it("keeps the good picture on a screen that is limited to 30 frames", () => {
    const p = new Pace(ladder(2, false)), start = p.at;
    run(p, 60, pixels(5), 1 / 30);
    expect(p.at).toBe(start);
    expect(run(p, 60, pixels(5), 1 / 30)).toBe(0);
  });
  it("ignores a hidden tab", () => {
    const p = new Pace(ladder(2, false)), start = p.at;
    run(p, 4, pixels(4));
    for (let i = 0; i < 5; i++) p.frame(30);
    expect(p.at).toBeLessThanOrEqual(start);
  });
});
