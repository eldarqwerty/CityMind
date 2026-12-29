import { describe, expect, it } from "vitest";
import { Gesture, type Wheel } from "@/lib/gesture";

const wheel = (o: Partial<Wheel>): Wheel => ({ deltaX: 0, deltaY: 0, deltaMode: 0, ctrlKey: false, altKey: false, timeStamp: 0, ...o });
function swipe(g: Gesture, n: number, o: Partial<Wheel>, from = 0) {
  const sum = { turn: 0, tilt: 0, zoom: 1 };
  for (let i = 0; i < n; i++) { const m = g.read(wheel({ ...o, timeStamp: from + i * 16 })); sum.turn += m.turn; sum.tilt += m.tilt; sum.zoom *= m.zoom; }
  return sum;
}
describe("touchpad and mouse wheel", () => {
  it("turns all the way round with a few swipes and does not zoom", () => {
    const m = swipe(new Gesture(), 140, { deltaX: 10, deltaY: 2 });
    expect(m.turn).toBeGreaterThan(Math.PI * 1.98);
    expect(m.zoom).toBe(1);
    expect(swipe(new Gesture(), 10, { deltaX: -10 }).turn).toBeLessThan(0);
  });
  it("zooms by the length of the swipe, not by the number of events", () => {
    const few = swipe(new Gesture(), 10, { deltaY: -40, deltaX: 3 }), many = swipe(new Gesture(), 100, { deltaY: -4 });
    expect(few.zoom).toBeCloseTo(many.zoom, 5);
    expect(few.zoom).toBeGreaterThan(0.4); expect(few.zoom).toBeLessThan(0.6);
    expect(few.turn).toBe(0);
  });
  it("switches from turning to zooming when the fingers change direction", () => {
    const g = new Gesture();
    swipe(g, 20, { deltaX: 12 });
    expect(swipe(g, 20, { deltaY: 12 }, 330).zoom).toBeGreaterThan(1.1);
  });
  it("tilts with Option and zooms with a pinch", () => {
    expect(swipe(new Gesture(), 10, { deltaY: 10, altKey: true })).toMatchObject({ zoom: 1, turn: 0 });
    expect(swipe(new Gesture(), 10, { deltaY: 10, altKey: true }).tilt).toBeGreaterThan(0.4);
    expect(swipe(new Gesture(), 10, { deltaY: -8, ctrlKey: true }).zoom).toBeLessThan(0.5);
  });
  it("one notch of any mouse is a clear step", () => {
    for (const o of [{ deltaY: 100, wheelDeltaY: -120 }, { deltaY: 4.0002, wheelDeltaY: -120 }, { deltaY: 3, deltaMode: 1 }]) {
      const z = new Gesture().read(wheel(o)).zoom;
      expect(z).toBeGreaterThan(1.08); expect(z).toBeLessThan(1.22);
    }
  });
});
