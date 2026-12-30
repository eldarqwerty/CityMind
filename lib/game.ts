"use client";
import { create } from "zustand";
import { createCity, reduce } from "@/sim/engine";
import { digest, parseState } from "@/sim/schema";
import type { CityState, Command, ErrorCode } from "@/sim/types";
import type { SlotInfo } from "@/server/cities";
import { idbGet, idbSet } from "./idb";

interface Pending { id: string; command: Command }
/** saved: the server has everything; saving: a request is on its way; offline: kept on this device until the server answers */
export type SaveStatus = "saved" | "saving" | "offline";
export type Speed = 0 | 1 | 2 | 5 | 10;
export interface Toast { id: number; tone: "good" | "bad" | "info"; key: string; params?: Record<string, string | number> }
/** forked: a new, imported or restored city that the server has not received yet */
interface Mirror { version: number; state: CityState; queue: Pending[]; forked?: boolean }
interface LocalSlot { info: SlotInfo; state: CityState }

interface Game {
  state: CityState | null;
  version: number;
  status: SaveStatus;
  ai: boolean;
  speed: Speed;
  pauseOnEvents: boolean;
  slots: SlotInfo[];
  /** true while a city of somebody else is on the screen: it can be looked at, not changed */
  visiting: boolean;
  toasts: Toast[];
  boot: () => Promise<void>;
  /** Applies a command at once and sends it to the server. Returns the reason when the rules forbid it. */
  dispatch: (command: Command) => ErrorCode | null;
  setSpeed: (speed: Speed) => void;
  /** Waits until the server has every command. Returns false when the city lives only in this browser. */
  settle: () => Promise<boolean>;
  /** Takes a state that the server has just stored. */
  adopt: (r: { version: number; state: CityState }) => void;
  /** Shows a shared city. The own one waits and is never overwritten by it. */
  visit: (state: CityState) => Promise<void>;
  leave: () => void;
  /** Stores a copy of the city for everybody with the link. Returns the address. */
  share: () => Promise<string | null>;
  toast: (tone: Toast["tone"], key: string, params?: Toast["params"]) => void;
  dismiss: (id: number) => void;
  newCity: (seed: number, name: string) => Promise<void>;
  importCity: (raw: unknown) => Promise<boolean>;
  refreshSlots: () => Promise<void>;
  saveSlot: (name: string) => Promise<boolean>;
  loadSlot: (id: string) => Promise<void>;
  deleteSlot: (id: string) => Promise<void>;
}

class ApiError extends Error { constructor(readonly status: number, readonly code: string) { super(code); } }
export async function api<T>(path: string, method = "GET", data?: unknown): Promise<T> {
  let r: Response;
  try {
    r = await fetch("/api/v2/" + path, { method, headers: { "Content-Type": "application/json", "X-CityMind": "1" }, body: data === undefined ? undefined : JSON.stringify(data), signal: AbortSignal.timeout(15_000) });
  } catch { throw new ApiError(0, "network"); }
  const value = await r.json().catch(() => ({ error: "server" }));
  if (!r.ok) throw new ApiError(r.status, value.error);
  return value;
}
const away = (e: unknown) => e instanceof ApiError && (e.status === 0 || e.status >= 500);

interface Own { state: CityState | null; version: number; status: SaveStatus }
let own: Own | null = null, booting: Promise<void> | null = null;
let queue: Pending[] = [], sending = false, timer: ReturnType<typeof setTimeout> | undefined, mirrorTimer: ReturnType<typeof setTimeout> | undefined, retry = 0, toastId = 0, forked = false;
/** Commands of one request; months that pass without decisions are merged before they are sent. */
function enqueue(command: Command) {
  const last = queue.at(-1);
  if (command.type === "advance" && last?.command.type === "advance" && !(sending && queue.length <= inFlight) && last.command.months + command.months <= 240)
    last.command = { type: "advance", months: last.command.months + command.months };
  else queue.push({ id: crypto.randomUUID(), command });
}
let inFlight = 0;

export const useGame = create<Game>()((set, get) => {
  const mine = (): Own => own ?? get();
  const mirror = () => {
    clearTimeout(mirrorTimer);
    mirrorTimer = setTimeout(() => { const { state, version } = mine(); if (state) void idbSet("city", { version, state, queue, forked } satisfies Mirror); }, 400);
  };
  const schedule = (ms: number) => { clearTimeout(timer); timer = setTimeout(() => void flush(), ms); };
  const adopt = (r: { version: number; state: CityState }, patch: Partial<Game> = {}) => { queue = []; forked = false; set({ state: r.state, version: r.version, status: "saved", ...patch }); mirror(); };

  async function flush(): Promise<void> {
    if (own || sending || !(queue.length || forked)) return;
    sending = true;
    if (forked) {
      const state = get().state!;
      try {
        const r = await api<{ version: number; state: CityState }>("import", "POST", { state });
        // Months may have passed while the request was running, they follow as a new upload
        if (get().state === state) adopt(r); else set({ version: r.version });
        retry = 0;
      } catch { retry++; set({ status: "offline" }); }
      sending = false;
      if (forked) schedule(Math.min(60_000, 3000 * 2 ** retry));
      return;
    }
    const batch = queue.slice(0, 40);
    inFlight = batch.length;
    set({ status: "saving" });
    try {
      const whole = batch.length === queue.length;
      const r = await api<{ version: number; digest: string; state?: CityState }>("city", "POST", { version: get().version, commands: batch, ...(whole ? { digest: digest(get().state!) } : {}) });
      queue = queue.slice(batch.length);
      retry = 0;
      // The server result wins if the two copies ever disagree
      if (!queue.length && whole && r.state) set({ state: r.state });
      set({ version: r.version, status: queue.length ? "saving" : "saved" });
      mirror();
    } catch (e) {
      if (away(e)) { retry++; set({ status: "offline" }); mirror(); schedule(Math.min(60_000, 3000 * 2 ** retry)); }
      else {
        const conflict = e instanceof ApiError && e.status === 409;
        try {
          const r = await api<{ version: number; state: CityState }>("city");
          if (r.version < get().version) { queue = []; forked = true; set({ version: r.version, status: "saving" }); mirror(); setTimeout(() => schedule(0)); return; }
          adopt(r, { speed: 0 }); get().toast("bad", conflict ? "toast.conflict" : "toast.rejected"); } catch { set({ status: "offline" }); }
      }
    } finally {
      sending = false; inFlight = 0;
      if (queue.length && get().status !== "offline") schedule(60);
    }
  }
  if (typeof window !== "undefined") {
    addEventListener("online", () => schedule(100));
    // Unsent commands are kept in IndexedDB when the page closes
    addEventListener("pagehide", () => { const { state, version } = mine(); if (state) void idbSet("city", { version, state, queue, forked } satisfies Mirror); });
    document.addEventListener("visibilitychange", () => { if (document.hidden) schedule(0); });
  }
  const localSlots = async () => (await idbGet<LocalSlot[]>("slots")) ?? [];

  return {
    state: null, version: 0, status: "saved", ai: false, speed: 0, pauseOnEvents: true, slots: [], visiting: false, toasts: [],
    boot: () => (booting ??= (async () => {
      if (get().state) return;
      const local = await idbGet<Mirror>("city");
      try {
        const r = await api<{ version: number; state: CityState; ai: boolean }>("city");
        set({ ai: r.ai });
        // A copy of an earlier version of the game is brought to the current format
        // Versions only grow. A server that is behind has lost the city, so the copy of this browser goes there again
        if (local && (local.forked || r.version < local.version)) { forked = true; set({ state: parseState(local.state), version: r.version, status: "saving" }); schedule(0); return; }
        // Commands made offline are replayed when nobody changed the city in between
        if (local?.queue?.length && local.version === r.version && local.state.seed === r.state.seed) {
          queue = local.queue;
          set({ state: parseState(local.state), version: r.version, status: "saving" });
          schedule(0);
        } else adopt(r);
      } catch {
        let state = createCity();
        if (local) try { state = parseState(local.state); } catch { /* a damaged local copy is not used */ }
        queue = local?.queue ?? []; forked = !!local?.forked;
        set({ state, version: local?.version ?? 0, status: "offline" });
        schedule(15_000);
      }
    })().finally(() => { booting = null; })),
    dispatch: (command) => {
      const { state, pauseOnEvents, speed, visiting } = get();
      if (!state || visiting) return "unknown";
      const r = reduce(state, command);
      if (!r.ok) {
        // After an election the clock waits for the decision of the player
        if (command.type === "advance") { set({ speed: 0 }); get().toast("info", "err." + r.error); }
        return r.error;
      }
      const voted = (r.state.mayor?.results.length ?? 0) > (state.mayor?.results.length ?? 0);
      const started = r.state.events.filter((e) => !state.events.some((x) => x.uid === e.uid));
      enqueue(command);
      set({ state: r.state, ...(speed && (voted || (started.length && pauseOnEvents)) ? { speed: 0 } : {}) });
      mirror();
      if (get().status !== "offline") schedule(command.type === "advance" ? 1600 : 150);
      return null;
    },
    setSpeed: (speed) => set((s) => (s.visiting ? {} : { speed })),
    settle: async () => {
      // The first answer about the city also brings the cookie of a new visitor
      await booting;
      for (let i = 0; i < 80 && (queue.length || forked || sending) && get().status !== "offline"; i++) { if (sending) await new Promise((r) => setTimeout(r, 100)); else await flush(); }
      return get().status === "saved" && !queue.length && !forked;
    },
    adopt: (r) => adopt(r),
    visit: async (state) => {
      await booting;
      // An answer that is still on its way belongs to the own city
      while (sending) await new Promise((r) => setTimeout(r, 50));
      const { state: before, version, status } = get();
      if (!own) { own = { state: before, version, status }; clearTimeout(timer); }
      set({ state, visiting: true, speed: 0 });
    },
    leave: () => {
      if (!own) return;
      const back = own;
      own = null;
      set({ ...back, visiting: false, speed: 0 });
      if (!back.state) void get().boot(); else if (queue.length || forked) schedule(100);
    },
    share: async () => {
      if (get().visiting) return location.href;
      if (!(await get().settle())) return null;
      try { return `${location.origin}/s/${(await api<{ id: string }>("share", "POST", {})).id}`; } catch { return null; }
    },
    toast: (tone, key, params) => { const id = ++toastId; set((s) => ({ toasts: [...s.toasts.slice(-2), { id, tone, key, params }] })); setTimeout(() => get().dismiss(id), 5200); },
    dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
    newCity: async (seed, name) => {
      set({ speed: 0 });
      try { adopt(await api("city", "PUT", { seed, name })); } catch (e) { if (!away(e)) throw e; queue = []; forked = true; set({ state: createCity(seed, name || undefined), status: "offline" }); mirror(); }
    },
    importCity: async (raw) => {
      let state: CityState;
      try { state = parseState(raw); } catch { return false; }
      set({ speed: 0 });
      try { adopt(await api("import", "POST", { state })); } catch (e) { if (!away(e)) return false; queue = []; forked = true; set({ state, status: "offline" }); mirror(); }
      return true;
    },
    refreshSlots: async () => { try { set({ slots: (await api<{ slots: SlotInfo[] }>("slots")).slots }); } catch { set({ slots: (await localSlots()).map((s) => s.info) }); } },
    saveSlot: async (name) => {
      await get().settle();
      try { set({ slots: (await api<{ slots: SlotInfo[] }>("slots", "POST", { action: "save", name })).slots }); return true; } catch (e) {
        if (!away(e)) return false;
        const { state } = get(), list = await localSlots();
        if (!state || list.length >= 8) return false;
        const info: SlotInfo = { id: crypto.randomUUID().slice(0, 8), name, city: state.name, month: state.month, population: state.history.at(-1)![1], cash: state.cash, savedAt: new Date().toISOString(), auto: false };
        const next = [{ info, state }, ...list];
        const ok = await idbSet("slots", next);
        if (ok) set({ slots: next.map((s) => s.info) });
        return ok;
      }
    },
    loadSlot: async (id) => {
      set({ speed: 0 });
      try { adopt(await api("slots", "POST", { action: "load", id })); } catch (e) {
        const found = (await localSlots()).find((s) => s.info.id === id);
        if (!away(e) || !found) { get().toast("bad", "toast.loadFailed"); return; }
        queue = []; forked = true; set({ state: found.state, status: "offline" }); mirror();
      }
      get().toast("good", "toast.loaded");
      await get().refreshSlots();
    },
    deleteSlot: async (id) => {
      try { set({ slots: (await api<{ slots: SlotInfo[] }>("slots", "POST", { action: "delete", id })).slots }); } catch {
        const next = (await localSlots()).filter((s) => s.info.id !== id);
        await idbSet("slots", next); set({ slots: next.map((s) => s.info) });
      }
    },
  };
});
