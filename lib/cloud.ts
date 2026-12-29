"use client";
import type { SupabaseClient } from "@supabase/supabase-js";
import { create } from "zustand";
import { digest } from "@/sim/schema";
import type { CityState } from "@/sim/types";
import { useGame } from "./game";

/** Both values are public by design: access is limited by Row Level Security, not by hiding the key. */
const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL, KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
export const cloudConfigured = !!URL_ && !!KEY;
export interface Remote { slot: string; title: string; name: string; month: number; population: number; revision: number; updated_at: string }
interface Cloud {
  user: { id: string; email: string } | null;
  ready: boolean;
  sync: "idle" | "saving" | "saved" | "choice" | "error";
  remote: Remote | null;
  saves: Remote[];
  start: () => void;
  signIn: (email: string, password: string, create: boolean) => Promise<"ok" | "confirm" | "error">;
  signOut: () => Promise<void>;
  /** Resolves the first meeting of two different cities. Nothing is overwritten before this choice. */
  choose: (side: "cloud" | "local") => Promise<void>;
  saveCopy: (title: string) => Promise<boolean>;
  restore: (slot: string) => Promise<boolean>;
  remove: (slot: string) => Promise<void>;
  insert: (table: "ai_reports" | "scenario_snapshots", row: Record<string, unknown>) => Promise<boolean>;
}
const COLUMNS = "slot,title,name,month,population,revision,updated_at", MEMORY = "cm2:cloud";
interface Memory { user: string; revision: number; digest: string }
const recall = (): Memory | null => { try { return JSON.parse(localStorage.getItem(MEMORY) ?? "null"); } catch { return null; } };
const remember = (m: Memory) => { try { localStorage.setItem(MEMORY, JSON.stringify(m)); } catch { /* the choice is asked again next time */ } };
/** What to do when a signed-in browser meets the cloud copy. */
export function decide(remote: Pick<Remote, "revision"> | null, known: Memory | null, user: string, local: string): "upload" | "same" | "download" | "choice" {
  if (!remote) return "upload";
  if (known?.user !== user) return "choice";
  if (known.revision === remote.revision) return known.digest === local ? "same" : "upload";
  // The cloud is newer. If nothing changed here since the last meeting, it can be taken without a question
  return known.digest === local ? "download" : "choice";
}

let client: Promise<SupabaseClient> | null = null;
const connect = () => (client ??= import("@supabase/supabase-js").then((m) => m.createClient(URL_!, KEY!)));

export const useCloud = create<Cloud>()((set, get) => {
  let started = false, timer: ReturnType<typeof setTimeout> | undefined, busy = false;
  /** Somebody else's city is never sent to the own account. */
  const state = () => { const g = useGame.getState(); return g.visiting ? null : g.state; };
  async function list() {
    const db = await connect(), { data, error } = await db.from("cities").select(COLUMNS).order("updated_at", { ascending: false });
    if (error) throw error;
    const rows = data as Remote[];
    set({ remote: rows.find((r) => r.slot === "main") ?? null, saves: rows.filter((r) => r.slot !== "main") });
  }
  async function push(slot: string, expected: number, city: CityState, title = ""): Promise<{ ok: boolean; revision: number }> {
    const db = await connect(), { data, error } = await db.rpc("save_city", { slot_name: slot, expected, city, slot_title: title });
    if (error) throw error;
    return (data as { ok: boolean; revision: number }[])[0];
  }
  async function pull(slot: string) {
    const db = await connect(), { data, error } = await db.from("cities").select("state,revision").eq("slot", slot).single();
    if (error) throw error;
    // The document is checked like any imported file, the replaced city stays among automatic saves
    if (!(await useGame.getState().importCity((data as { state: unknown }).state))) throw new Error("import");
    return (data as { revision: number }).revision;
  }
  async function upload(expected: number) {
    const city = state(), user = get().user;
    if (!city || !user) return;
    set({ sync: "saving" });
    const r = await push("main", expected, city);
    if (!r.ok) { await list(); set({ sync: "choice" }); return; }
    remember({ user: user.id, revision: r.revision, digest: digest(city) });
    set((s) => ({ sync: "saved", remote: { slot: "main", title: "", name: city.name, month: city.month, population: city.history.at(-1)![1], ...(s.remote ?? {}), revision: r.revision, updated_at: new Date().toISOString() } }));
  }
  async function meet() {
    const user = get().user, city = state();
    if (!user || !city || busy) return;
    busy = true;
    try {
      await list();
      const { remote } = get(), action = decide(remote, recall(), user.id, digest(city));
      if (action === "upload") await upload(remote?.revision ?? 0);
      else if (action === "download") { const revision = await pull("main"); remember({ user: user.id, revision, digest: digest(state()!) }); set({ sync: "saved" }); }
      else set({ sync: action === "same" ? "saved" : "choice" });
    } catch { set({ sync: "error" }); } finally { busy = false; }
  }
  function schedule() {
    clearTimeout(timer);
    if (get().user && get().sync !== "choice") timer = setTimeout(() => void meet(), 6000);
  }
  return {
    user: null, ready: false, sync: "idle", remote: null, saves: [],
    start: () => {
      if (started || !cloudConfigured) return;
      started = true;
      void connect().then((db) => {
        db.auth.onAuthStateChange((_, s) => {
          const user = s?.user ? { id: s.user.id, email: s.user.email ?? "" } : null, changed = user?.id !== get().user?.id;
          set({ user, ready: true, ...(user ? {} : { sync: "idle", remote: null, saves: [] }) });
          // Supabase asks not to call it again inside this callback
          if (user && changed) setTimeout(() => void meet(), 0);
        });
      });
      useGame.subscribe((s, before) => { if (s.state !== before.state) { if (before.state) schedule(); else void meet(); } });
    },
    signIn: async (email, password, isNew) => {
      const db = await connect(), { data, error } = isNew ? await db.auth.signUp({ email, password, options: { emailRedirectTo: location.origin + "/city" } }) : await db.auth.signInWithPassword({ email, password });
      return error ? "error" : data.session ? "ok" : "confirm";
    },
    signOut: async () => { clearTimeout(timer); await (await connect()).auth.signOut({ scope: "local" }); },
    choose: async (side) => {
      const { remote, user } = get();
      if (!remote || !user) return;
      try { if (side === "local") await upload(remote.revision); else { set({ sync: "saving" }); const revision = await pull("main"); remember({ user: user.id, revision, digest: digest(state()!) }); set({ sync: "saved" }); } } catch { set({ sync: "error" }); }
    },
    saveCopy: async (title) => { try { const r = await push("s-" + crypto.randomUUID().slice(0, 12), 0, state()!, title.slice(0, 60)); await list(); return r.ok; } catch { return false; } },
    restore: async (slot) => { try { await pull(slot); return true; } catch { return false; } },
    remove: async (slot) => { try { await (await connect()).from("cities").delete().eq("slot", slot); await list(); } catch { set({ sync: "error" }); } },
    insert: async (table, row) => { if (!get().user) return false; try { const { error } = await (await connect()).from(table).insert(row); return !error; } catch { return false; } },
  };
});
