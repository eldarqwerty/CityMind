/**
 * Functional specification of every object type. One object on the map stands for a small quarter of similar
 * buildings, and its price is the municipal share of the project.
 * Money is in $M, energy in MW, pollution in index points.
 */
export const KINDS = [
  "house", "apartments", "tower", "office", "skyscraper", "techpark", "factory", "warehouse", "mall", "shops", "diner", "fuel", "carwash",
  "school", "university", "clinic", "hospital", "police", "fire", "transit", "park", "solar",
  "powerplant", "recycling", "government", "oilwell", "mine", "quarry", "farm", "road",
] as const;
export type Kind = (typeof KINDS)[number];
export type Category = "housing" | "business" | "resources" | "services" | "infrastructure";
export type Sector = "industry" | "office" | "tech" | "commerce" | "public";

export interface KindSpec {
  category: Category;
  /** footprint in cells, before rotation */
  size: [number, number];
  /** height range in world units for generated variants */
  height: [number, number];
  cost: number;
  upkeep: number;
  months: number;
  housing: number;
  jobs: number;
  sector: Sector;
  /** positive = demand, negative = generation */
  energy: number;
  pollution: number;
  /** service radius in cells, 0 when the object has no catchment */
  radius: number;
  /** people served (health, education, safety) or daily trips (transit) */
  capacity: number;
  /** small business: rent for the city in $M a month at full turnover, customers it needs for that, trips a day it attracts. Extraction: the share of the city at a normal price */
  income: number;
  need: number;
  trips: number;
}

const spec = (
  category: Category, size: [number, number], height: [number, number], cost: number, upkeep: number, months: number,
  rest: Partial<KindSpec> = {},
): KindSpec => ({
  category, size, height, cost, upkeep, months,
  housing: 0, jobs: 0, sector: "public", energy: 0, pollution: 0, radius: 0, capacity: 0, income: 0, need: 0, trips: 0, ...rest,
});

export const CATALOG: Record<Kind, KindSpec> = {
  house: spec("housing", [2, 2], [0.7, 1.1], 6, 0, 4, { housing: 900, energy: 0.1 }),
  apartments: spec("housing", [3, 3], [1.8, 3.4], 24, 0, 10, { housing: 3600, jobs: 60, sector: "commerce", energy: 0.8 }),
  tower: spec("housing", [3, 3], [4.5, 7.5], 52, 0, 16, { housing: 7500, jobs: 160, sector: "commerce", energy: 1.9 }),
  office: spec("business", [3, 3], [2.6, 5], 32, 0, 12, { jobs: 1600, sector: "office", energy: 1.6 }),
  skyscraper: spec("business", [3, 3], [8, 14], 95, 0, 24, { jobs: 5200, sector: "office", energy: 5 }),
  techpark: spec("business", [4, 4], [1.6, 2.8], 72, 0.12, 18, { jobs: 3000, sector: "tech", energy: 4 }),
  factory: spec("business", [4, 3], [1.2, 1.9], 42, 0, 12, { jobs: 2400, sector: "industry", energy: 9, pollution: 9 }),
  warehouse: spec("business", [4, 3], [0.9, 1.3], 15, 0, 6, { jobs: 600, sector: "industry", energy: 0.8, pollution: 1.5 }),
  mall: spec("business", [4, 4], [1.1, 1.7], 38, 0, 10, { jobs: 1500, sector: "commerce", energy: 3, pollution: 1 }),
  shops: spec("business", [3, 2], [0.5, 0.5], 10, 0, 4, { jobs: 240, sector: "commerce", energy: 0.4, income: 0.18, need: 14_000, trips: 1100 }),
  diner: spec("business", [3, 3], [0.5, 0.5], 9, 0, 4, { jobs: 190, sector: "commerce", energy: 0.4, income: 0.17, need: 24_000, trips: 1500 }),
  fuel: spec("business", [3, 3], [0.5, 0.5], 14, 0, 5, { jobs: 60, sector: "commerce", energy: 0.3, pollution: 1.5, income: 0.34, need: 34_000, trips: 2600 }),
  carwash: spec("business", [3, 3], [0.5, 0.5], 8, 0, 3, { jobs: 70, sector: "commerce", energy: 0.4, income: 0.16, need: 28_000, trips: 900 }),
  school: spec("services", [3, 3], [0.9, 1.4], 24, 0.22, 10, { jobs: 110, energy: 0.4, radius: 16, capacity: 14000 }),
  university: spec("services", [5, 4], [1.5, 2.6], 110, 0.9, 24, { jobs: 900, energy: 3, radius: 60, capacity: 36000 }),
  clinic: spec("services", [2, 2], [0.9, 1.3], 13, 0.2, 6, { jobs: 90, energy: 0.3, radius: 14, capacity: 15000 }),
  hospital: spec("services", [4, 3], [2.2, 3.6], 85, 0.95, 18, { jobs: 1100, energy: 4, radius: 32, capacity: 62000 }),
  police: spec("services", [2, 2], [0.9, 1.3], 11, 0.18, 6, { jobs: 120, energy: 0.3, radius: 22, capacity: 34000 }),
  fire: spec("services", [2, 2], [0.8, 1.1], 10, 0.16, 6, { jobs: 90, energy: 0.3, radius: 20, capacity: 34000 }),
  transit: spec("infrastructure", [3, 2], [0.8, 1], 30, 0.3, 9, { jobs: 140, energy: 1.5, radius: 18, capacity: 26000 }),
  park: spec("infrastructure", [3, 3], [0.1, 0.1], 5, 0.04, 3, { jobs: 8, pollution: -3, radius: 10 }),
  solar: spec("infrastructure", [4, 4], [0.3, 0.3], 28, 0.06, 8, { jobs: 20, energy: -38 }),
  powerplant: spec("infrastructure", [5, 4], [1.8, 2.4], 98, 0.7, 20, { jobs: 260, sector: "industry", energy: -240, pollution: 12 }),
  recycling: spec("infrastructure", [4, 3], [1, 1.4], 34, 0.3, 12, { jobs: 180, energy: 1.2, pollution: -7, radius: 26 }),
  government: spec("services", [4, 3], [1.8, 2.6], 46, 0.4, 14, { jobs: 1000, energy: 1.5, radius: 20 }),
  oilwell: spec("resources", [4, 4], [0.5, 0.5], 34, 0.08, 10, { jobs: 320, sector: "industry", energy: 2.5, pollution: 8, income: 1.15, trips: 700 }),
  mine: spec("resources", [5, 4], [0.5, 0.5], 30, 0.07, 12, { jobs: 700, sector: "industry", energy: 4, pollution: 6, income: 0.92, trips: 900 }),
  quarry: spec("resources", [5, 4], [0.5, 0.5], 17, 0.04, 7, { jobs: 260, sector: "industry", energy: 1.2, pollution: 4, income: 0.52, trips: 1300 }),
  farm: spec("resources", [5, 4], [0.5, 0.5], 12, 0.03, 5, { jobs: 180, sector: "commerce", energy: 1, income: 0.33, trips: 300 }),
  road: spec("infrastructure", [1, 1], [0, 0], 0.9, 0.004, 2),
};

/** Small businesses take customers from the streets, so their front looks at a road. */
export const BUSINESS = ["shops", "diner", "fuel", "carwash"] as const;
export type Business = (typeof BUSINESS)[number];
export const isBusiness = (kind: Kind): kind is Business => (BUSINESS as readonly Kind[]).includes(kind);
/** Extraction of raw materials, only on land outside the city with the right deposit. */
export const RESOURCES = ["oilwell", "mine", "quarry", "farm"] as const;
export type Resource = (typeof RESOURCES)[number];
export const isResource = (kind: Kind): kind is Resource => (RESOURCES as readonly Kind[]).includes(kind);
export const BUILDABLE = KINDS.filter((k) => k !== "road");
export const MAX_LEVEL = 3;
/** Every level adds half of the original capacity and costs a share of the original price. */
export const levelFactor = (level: number) => 1 + 0.5 * (level - 1);
export const upgradeCost = (kind: Kind, level: number) => Math.round(CATALOG[kind].cost * 0.45 * level * 10) / 10;
export const demolishCost = (kind: Kind, base: boolean) =>
  Math.round(CATALOG[kind].cost * (base ? 0.25 : 0.06) * 10) / 10;
export const MAX_ROAD = 24;
