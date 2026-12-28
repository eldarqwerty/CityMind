import type { DistrictState } from "./types";

/** Heat layers. `good` tells whether a high value is desirable, which also selects the colour scale. */
export const LAYERS = {
  density: { key: "population", good: null, unit: "perKm2" },
  traffic: { key: "traffic", good: false, unit: "index" },
  airPollution: { key: "pollution", good: false, unit: "index" },
  noise: { key: "noise", good: false, unit: "index" },
  income: { key: "income", good: true, unit: "income" },
  landValue: { key: "landValue", good: true, unit: "landIndex" },
  transit: { key: "transit", good: true, unit: "percent" },
  healthcare: { key: "healthcare", good: true, unit: "percent" },
  education: { key: "education", good: true, unit: "percent" },
  energy: { key: "energy", good: null, unit: "mw" },
  satisfaction: { key: "satisfaction", good: true, unit: "index" },
} as const satisfies Record<string, { key: keyof DistrictState; good: boolean | null; unit: string }>;
export type LayerId = keyof typeof LAYERS;
export const LAYER_IDS = Object.keys(LAYERS) as LayerId[];

/** Fixed ranges keep colours comparable between months and scenarios. */
const RANGE: Record<LayerId, [number, number]> = {
  density: [0, 28000], traffic: [0, 100], airPollution: [0, 100], noise: [20, 80], income: [8, 32], landValue: [20, 200],
  transit: [0, 100], healthcare: [0, 100], education: [0, 100], energy: [0, 160], satisfaction: [30, 90],
};
export const layerRange = (id: LayerId) => RANGE[id];
/** Cells are 20 m wide, so 2500 cells make a square kilometre. */
export function layerValue(id: LayerId, d: DistrictState, area: number): number {
  return id === "density" ? d.population / (area / 2500) / 10 : d[LAYERS[id].key];
}

const SCALES = {
  /** One hue for plain quantities. For indicators with a good and a bad end: orange and teal poles with a grey middle,
   *  which stays readable with red-green colour blindness. */
  neutral: [[28, 58, 102], [38, 104, 184], [74, 156, 235], [186, 222, 252]],
  bad: [[24, 164, 150], [92, 152, 158], [124, 130, 142], [205, 128, 88], [240, 104, 52]],
  good: [[240, 104, 52], [205, 128, 88], [124, 130, 142], [92, 152, 158], [24, 164, 150]],
} as const;
export function ramp(id: LayerId, t: number): [number, number, number] {
  const good = LAYERS[id].good;
  const stops = SCALES[good === null ? "neutral" : good ? "good" : "bad"];
  const p = Math.min(1, Math.max(0, t)) * (stops.length - 1), i = Math.min(stops.length - 2, Math.floor(p));
  return [0, 1, 2].map((k) => Math.round(stops[i][k] + (stops[i + 1][k] - stops[i][k]) * (p - i))) as [number, number, number];
}
export const share = (id: LayerId, value: number) => (value - RANGE[id][0]) / (RANGE[id][1] - RANGE[id][0]);
export const layerColor = (id: LayerId, value: number) => `rgb(${ramp(id, share(id, value)).join(",")})`;

/** The strongest reasons behind a district value: other indicators compared with the city average. */
const DRIVERS: Record<LayerId, (keyof DistrictState)[]> = {
  density: ["housing", "landValue", "satisfaction"], traffic: ["jobs", "population", "transit", "infrastructure"], airPollution: ["jobs", "traffic", "green"],
  noise: ["traffic", "jobs", "green"], income: ["employment", "education", "landValue"], landValue: ["satisfaction", "pollution", "infrastructure", "transit"],
  transit: ["population", "infrastructure"], healthcare: ["population", "satisfaction"], education: ["population", "satisfaction"], energy: ["population", "jobs"],
  satisfaction: ["employment", "healthcare", "education", "pollution", "traffic", "safety", "green"],
};
export function drivers(id: LayerId, index: number, districts: DistrictState[]) {
  const total = districts.reduce((s, d) => s + d.population, 0);
  return DRIVERS[id].map((key) => {
    const plain = key === "population" || key === "jobs";
    const avg = plain ? districts.reduce((s, d) => s + d[key], 0) / districts.length : districts.reduce((s, d) => s + d[key] * d.population, 0) / total;
    return { key, value: districts[index][key], average: avg, delta: avg ? (districts[index][key] - avg) / avg : 0 };
  }).toSorted((a, b) => Math.abs(b.delta) - Math.abs(a.delta)).slice(0, 3);
}
