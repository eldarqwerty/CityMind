import { hash01 } from "@/sim/rng";

/** Somebody on a boat. Metres of assets/blender/street.py: x to the side, y to the stern, the height of the floor, direction of the view (0 ahead). */
export interface Passenger { x: number; y: number; floor: number; look: number; sits: boolean; captain?: boolean; id: number }
const DECK = { motor: 0.855, ferry: 4.86 };
/** People on a boat: a captain, some on the benches and some at the railing. Every boat has its own guests. */
export function aboard(boat: number, ferry: boolean): Passenger[] {
  const out: Passenger[] = [], base = 12000 + boat * 100, put = (share: number, p: Omit<Passenger, "id">) => { const id = base + out.length; if (hash01(id, 601) < share || p.captain) out.push({ ...p, id }); else out.push({ ...p, id: -1 }); };
  if (!ferry) {
    const f = DECK.motor;
    put(1, { x: 0, y: -2.05, floor: f, look: 0, sits: false, captain: true });
    for (const x of [-0.52, 0, 0.52]) put(0.85, { x, y: 3.28, floor: f, look: 0, sits: true });
    put(0.8, { x: 0.78, y: 2.3, floor: f, look: -1.2, sits: false }); put(0.7, { x: -0.78, y: 2.45, floor: f, look: 1.4, sits: false }); put(0.5, { x: 0.42, y: -2.5, floor: f, look: -0.5, sits: false });
  } else {
    const f = DECK.ferry;
    put(1, { x: 0, y: -4.05, floor: f, look: 0, sits: false, captain: true });
    for (const y of [-3.2, -1.2, 0.8, 2.8, 4.8]) for (const s of [-1, 1]) for (const x of [0.5, 1.2]) put(0.72, { x: s * x, y: y + 0.2, floor: f, look: 0, sits: true });
    for (const [x, y, look] of [[-1.3, -4.1, 0.5], [1.2, -4.15, -0.4], [1.42, -1.1, -1.5], [-1.42, 0.4, 1.6], [1.42, 3.2, -1.7], [-1.42, 4.0, 1.4], [0.5, 6.1, 3.1], [-0.6, 6.15, 3.3], [-1.1, 6.0, 2.8]]) put(0.75, { x, y, floor: f, look, sits: false });
  }
  return out.filter((p) => p.id >= 0);
}
