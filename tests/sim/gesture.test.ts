import { describe, expect, it } from "vitest";
import { Detector, Gesture, type Wheel } from "@/lib/gesture";
import { isPad } from "@/lib/pointer";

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
  it("moves the map with two fingers on a touchpad and still zooms with a pinch", () => {
    const g = new Gesture();
    expect(g.read(wheel({ deltaX: 6, deltaY: -9 }), true)).toEqual({ turn: 0, tilt: 0, zoom: 1, x: 6, y: -9 });
    expect(g.read(wheel({ deltaY: -8, ctrlKey: true }), true)).toMatchObject({ x: 0, y: 0 });
    expect(g.read(wheel({ deltaY: -8, ctrlKey: true }), true).zoom).toBeLessThan(1);
    expect(g.read(wheel({ deltaX: 8, altKey: true }), true)).toMatchObject({ x: 0, y: 0, zoom: 1 });
  });
  it("tells a touchpad from a mouse and changes its mind only after clear signs", () => {
    const see = (d: Detector, list: Partial<Wheel>[]) => list.map((o) => d.read(wheel(o))).at(-1);
    const slant = { deltaX: 2, deltaY: 11, wheelDeltaY: -33 }, d = new Detector();
    expect(see(d, [{ deltaY: 5, wheelDeltaY: -15 }, { deltaY: 40, wheelDeltaY: -120 }, { deltaY: 80, wheelDeltaY: -240 }, { deltaY: 40, wheelDeltaY: -120 }])).toBe(null);
    expect(see(d, [slant])).toBe(null); expect(see(d, [slant])).toBe("touchpad");
    expect(see(new Detector(), Array(2).fill({ deltaY: -3.4, ctrlKey: true }))).toBe("touchpad");
    for (const notch of [{ deltaY: 100, wheelDeltaY: -120 }, { deltaY: 4.000244140625, wheelDeltaY: -12 }, { deltaY: 3, deltaMode: 1 }]) {
      expect(see(d, [notch, notch])).toBe(null); expect(see(d, [notch])).toBe("mouse"); see(d, [slant, slant]);
    }
    // Zooming the page with Ctrl and a wheel is not a pinch, a wheel with fine steps stays unknown
    expect(see(new Detector(), Array(4).fill({ deltaY: 100, wheelDeltaY: -120, ctrlKey: true }))).toBe("mouse");
    expect(see(new Detector(), Array(9).fill({ deltaY: 12, wheelDeltaY: -15 }))).toBe(null);
  });
  it("the choice of the player wins over what was seen", () => {
    expect(isPad({ pointer: "auto", seen: "touchpad" })).toBe(true); expect(isPad({ pointer: "auto", seen: "mouse" })).toBe(false);
    expect(isPad({ pointer: "mouse", seen: "touchpad" })).toBe(false); expect(isPad({ pointer: "touchpad", seen: "mouse" })).toBe(true);
  });
  it("one notch of any mouse is a clear step", () => {
    for (const o of [{ deltaY: 100, wheelDeltaY: -120 }, { deltaY: 4.0002, wheelDeltaY: -120 }, { deltaY: 3, deltaMode: 1 }]) {
      const z = new Gesture().read(wheel(o)).zoom;
      expect(z).toBeGreaterThan(1.08); expect(z).toBeLessThan(1.22);
    }
  });
});
