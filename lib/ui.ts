"use client";
import { create } from "zustand";
import type { Kind } from "@/sim/catalog";
import type { LayerId } from "@/sim/layers";

export type Selection = { type: "building"; id: string } | { type: "district"; id: number } | { type: "plot"; id: number };
export type Light = "day" | "sunset" | "night" | "auto";
export type Season = "auto" | "winter" | "summer";
/** The automatic season follows the calendar: snow from December to February. */
export const isWinter = (s: Season, month = new Date().getMonth()) => s === "winter" || (s === "auto" && (month === 11 || month < 2));
export type Quality = "low" | "medium" | "high" | "auto";
export type CameraCommand =
  | { type: "focus"; x: number; z: number; distance: number }
  | { type: "reset" | "top" | "iso" | "home" }
  | { type: "zoom" | "rotate"; by: number };
export const SECTIONS = ["overview", "mayor", "construction", "economy", "population", "transport", "environment", "services", "council", "scenarios", "history", "settings"] as const;
export type Section = (typeof SECTIONS)[number];
/** Proposed, not yet built objects shown as holograms on the map. */
export interface Ghost { kind: Kind; x: number; z: number; w: number; d: number; rot: number }

interface UI {
  selection: Selection | null;
  hover: Selection | null;
  tool: Kind | null;
  rot: number;
  cell: { x: number; z: number } | null;
  /** position pinned by a click or tap, waiting for confirmation */
  pinned: { x: number; z: number } | null;
  roadStart: { x: number; z: number } | null;
  layer: LayerId | null;
  light: Light;
  season: Season;
  quality: Quality;
  /** how the camera is moved. seen: the device that the wheel events have shown, see lib/pointer.ts */
  pointer: "auto" | "mouse" | "touchpad";
  seen: "mouse" | "touchpad" | null;
  /** the card that explains the touchpad has been read */
  padRead: boolean;
  view: "3d" | "2d";
  webgl: boolean;
  chrome: boolean;
  /** true for the first seconds after the start button of the front page */
  entering: boolean;
  section: Section | null;
  camera: (CameraCommand & { n: number }) | null;
  ghosts: Ghost[];
  assistant: boolean;
  /** question prepared for the council by another panel */
  draft: string;
  tier: "low" | "medium" | "high";
  /** the card with next steps on the map */
  hints: boolean;
  set: (patch: Partial<Omit<UI, "set" | "fly" | "pickTool" | "cancel">>) => void;
  fly: (command: CameraCommand) => void;
  pickTool: (tool: Kind | null) => void;
  cancel: () => void;
}
export const useUI = create<UI>()((set, get) => ({
  selection: null, hover: null, tool: null, rot: 0, cell: null, pinned: null, roadStart: null, layer: null,
  light: "sunset", season: "auto", quality: "auto", pointer: "auto", seen: null, padRead: false, view: "3d", webgl: true, chrome: true, entering: false, section: null, camera: null, ghosts: [],
  assistant: false, draft: "", tier: "high", hints: true,
  set: (patch) => set(patch),
  fly: (command) => set({ camera: { ...command, n: (get().camera?.n ?? 0) + 1 } }),
  pickTool: (tool) => set({ tool, rot: 0, pinned: null, roadStart: null, cell: null, selection: null, hover: null }),
  /** Escape steps back one level at a time. */
  cancel: () => {
    const s = get();
    if (s.pinned || s.roadStart) set({ pinned: null, roadStart: null });
    else if (s.tool) set({ tool: null, cell: null });
    else if (s.selection) set({ selection: null });
    else if (s.section) set({ section: null });
    else if (s.layer) set({ layer: null });
  },
}));

const KEY = "cm2:prefs", SAVED = ["light", "season", "quality", "view", "hints", "pointer", "seen", "padRead"] as const;
/** Interface preferences live in the browser. The city itself is stored by lib/game.ts. */
export function loadPrefs() {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    const patch: Partial<UI> = {};
    if (["day", "sunset", "night", "auto"].includes(p.light)) patch.light = p.light;
    if (["auto", "winter", "summer"].includes(p.season)) patch.season = p.season;
    if (["low", "medium", "high", "auto"].includes(p.quality)) patch.quality = p.quality;
    if (["3d", "2d"].includes(p.view)) patch.view = p.view;
    if (["auto", "mouse", "touchpad"].includes(p.pointer)) patch.pointer = p.pointer;
    if (["mouse", "touchpad"].includes(p.seen)) patch.seen = p.seen;
    if (p.padRead === true) patch.padRead = true;
    if (p.hints === false) patch.hints = false;
    useUI.setState(patch);
  } catch { /* defaults stay in place when storage is blocked */ }
  return useUI.subscribe((s, prev) => {
    if (SAVED.every((k) => s[k] === prev[k])) return;
    try { localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(SAVED.map((k) => [k, s[k]])))); } catch { /* ignore */ }
  });
}
