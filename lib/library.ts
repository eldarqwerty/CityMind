"use client";
import { create } from "zustand";
import type { Dataset } from "./datasets";
import { idbGet, idbSet } from "./idb";

/** Imported files stay in this browser and are never sent to the server. */
interface Library { loaded: boolean; list: Dataset[]; load: () => Promise<void>; add: (d: Dataset) => Promise<boolean>; remove: (id: string) => Promise<void> }
export const useLibrary = create<Library>()((set, get) => ({
  loaded: false, list: [],
  load: async () => { if (!get().loaded) set({ list: (await idbGet<Dataset[]>("datasets")) ?? [], loaded: true }); },
  add: async (d) => { await get().load(); const list = [d, ...get().list].slice(0, 40); const kept = await idbSet("datasets", list); set({ list }); return kept; },
  remove: async (id) => { const list = get().list.filter((d) => d.id !== id); set({ list }); await idbSet("datasets", list); },
}));
