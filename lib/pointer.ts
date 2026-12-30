import { Detector, type Wheel } from "./gesture";
import { useUI } from "./ui";

const detector = new Detector();
/** Before the first wheel event nothing tells the devices apart. Most Macs are laptops, other computers count as having a mouse. */
const guess = () => typeof navigator !== "undefined" && /Mac/.test(navigator.platform) && navigator.maxTouchPoints === 0;
/** The choice in the settings wins, then what the wheel events have shown, then the guess. */
export const isPad = (s: { pointer: "auto" | "mouse" | "touchpad"; seen: "mouse" | "touchpad" | null }) => (s.pointer === "auto" ? (s.seen ? s.seen === "touchpad" : guess()) : s.pointer === "touchpad");
export const usePad = () => useUI(isPad);
/** Learns from a wheel event and tells whether it should move the camera like a touchpad. */
export function padWheel(e: Wheel) {
  const seen = detector.read(e), ui = useUI.getState();
  if (seen && seen !== ui.seen) ui.set({ seen });
  return isPad(useUI.getState());
}
