"use client";
import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { CATALOG, type Kind } from "@/sim/catalog";
import { at, Cell, D, W } from "@/sim/layout";
import { useUI } from "@/lib/ui";
import type { CityViewProps } from "./CityCanvas";
import { paintGround } from "./ground";
import { buildNetwork } from "./street/network";
import { BRANDS, openPlaces, placesOf, playerPlaces, type Place } from "./street/places";

export const KIND_COLOR: Record<Kind, string> = {
  house: "#e8d9c4", apartments: "#d8c0a0", tower: "#c7a583", office: "#8db3d6", skyscraper: "#5f93c9", techpark: "#77c5d5", factory: "#a08f7a", warehouse: "#8c98a3", mall: "#d79bb5", shops: "#b9a88a", diner: "#dd3520", fuel: "#0c2948", carwash: "#0d69cb",
  school: "#f0c648", university: "#d9a441", clinic: "#f3a5a5", hospital: "#ee7070", police: "#6b8fe8", fire: "#e0714f", transit: "#3984ff", park: "#5cae62", solar: "#355f9c",
  powerplant: "#b9b6b0", recycling: "#69a487", government: "#cfc3e6", road: "#454c55",
};

const SIGNS = { wash: 7, fuel: 8, burger: 6 } as const, LOTS = { wash: "#0d69cb", fuel: "#0c2948", burger: "#dd3520", shops: "#8d8371" } as const;
/** Small businesses with the emblems of their signs. */
function Businesses({ places, own }: { places: Place[]; own?: boolean }) {
  return (
    <g aria-hidden pointerEvents="none" {...{ [own ? "data-own-businesses" : "data-businesses"]: places.length }}>
      {places.map((p) => {
        const xs = p.cells.map((c) => c % W), zs = p.cells.map((c) => Math.floor(c / W)), x = Math.min(...xs), z = Math.min(...zs), w = Math.max(...xs) - x + 1, d = Math.max(...zs) - z + 1;
        const list = p.kind === "shops" ? p.shops.map((s) => BRANDS[s.brand].sign) : [SIGNS[p.kind]], size = p.kind === "shops" ? 0.92 : 1.9;
        return (
          <g key={p.id}>
            <rect x={x + 0.1} y={z + 0.1} width={w - 0.2} height={d - 0.2} rx={0.2} fill={LOTS[p.kind]} opacity={0.85} />
            {list.map((sign, i) => {
              const step = (i - (list.length - 1) / 2) * 0.98;
              return (
                <svg key={i} x={x + w / 2 - size / 2 + (w > d ? step : 0)} y={z + d / 2 - size / 2 + (w > d ? 0 : list.length > 1 ? step : 0)} width={size} height={size} viewBox={`${(sign % 4) * 256 + 4} ${Math.floor(sign / 4) * 64 + 2} 60 60`}>
                  <image href="/models/signs.webp" width={1024} height={704} />
                </svg>
              );
            })}
          </g>
        );
      })}
    </g>
  );
}

/** The same objects and identifiers as in 3D. Works without WebGL, with a keyboard and with touch. */
export default function CityMap2D({ interactive = true, ...p }: Omit<CityViewProps, "crowd"> & { interactive?: boolean }) {
  const { layout } = p;
  const [url, setUrl] = useState("");
  const [view, setView] = useState({ x: 0, y: 0, w: W, h: D });
  const selection = useUI((s) => s.selection), command = useUI((s) => s.camera);
  const svg = useRef<SVGSVGElement>(null), pointers = useRef(new Map<number, { x: number; y: number }>()), moved = useRef(0);
  const roadKey = JSON.stringify(p.roads);
  useEffect(() => {
    const canvas = paintGround(layout, 12, JSON.parse(roadKey));
    // The river is drawn on top because the texture only knows cells
    const g = canvas.getContext("2d")!;
    g.fillStyle = "#24516e";
    g.beginPath();
    for (let x = 0; x <= W; x += 0.5) g.lineTo(x * 12, layout.river(x).top * 12);
    for (let x = W; x >= 0; x -= 0.5) g.lineTo(x * 12, layout.river(x).bottom * 12);
    g.fill();
    g.fillStyle = "#59616b";
    for (const b of layout.bridges) g.fillRect(b.x * 12, b.from * 12, b.w * 12, (b.to - b.from) * 12);
    let link = "";
    canvas.toBlob((blob) => { if (blob) setUrl((link = URL.createObjectURL(blob))); });
    return () => URL.revokeObjectURL(link);
  }, [layout, roadKey]);
  const clamp = (v: typeof view) => {
    const w = Math.min(W, Math.max(12, v.w)), h = (w * D) / W;
    return { w, h, x: Math.min(W - w, Math.max(0, v.x)), y: Math.min(D - h, Math.max(0, v.y)) };
  };
  const zoom = (factor: number, cx = view.x + view.w / 2, cy = view.y + view.h / 2) =>
    setView((v) => { const w = Math.min(W, Math.max(12, v.w * factor)), k = w / v.w; return clamp({ w, h: v.h * k, x: cx - (cx - v.x) * k, y: cy - (cy - v.y) * k }); });
  useEffect(() => {
    if (!command || !interactive) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (command.type === "focus") { const w = Math.max(20, command.distance); setView(clamp({ w, h: 0, x: command.x - w / 2, y: command.z - (w * D) / W / 2 })); }
    else if (command.type === "zoom") zoom(command.by);
    else if (command.type !== "rotate") setView({ x: 0, y: 0, w: W, h: D });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [command]);
  useEffect(() => {
    const el = svg.current!;
    if (!interactive) return;
    const wheel = (e: WheelEvent) => { e.preventDefault(); const q = point(e.clientX, e.clientY); zoom(e.deltaY > 0 ? 1.15 : 0.87, q.x, q.y); };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [interactive]);
  const point = (clientX: number, clientY: number) => {
    const q = new DOMPoint(clientX, clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse());
    return { x: q.x, y: q.y };
  };
  const down = (e: RPointerEvent) => { pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved.current = 0; };
  const move = (e: RPointerEvent) => {
    const q = point(e.clientX, e.clientY), ui = useUI.getState();
    if (ui.tool && !ui.pinned && e.pointerType !== "touch") ui.set({ cell: { x: Math.floor(q.x), z: Math.floor(q.y) } });
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    const others = [...pointers.current].filter(([id]) => id !== e.pointerId).map(([, v]) => v);
    const now = { x: e.clientX, y: e.clientY };
    moved.current += Math.hypot(now.x - prev.x, now.y - prev.y);
    if (moved.current > 5 && !svg.current!.hasPointerCapture(e.pointerId)) svg.current!.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, now);
    if (others.length) { const a = Math.hypot(prev.x - others[0].x, prev.y - others[0].y), b = Math.hypot(now.x - others[0].x, now.y - others[0].y); if (a && b) zoom(a / b); return; }
    const k = 1 / svg.current!.getScreenCTM()!.a;
    if (moved.current > 5) setView((v) => clamp({ ...v, x: v.x - (now.x - prev.x) * k, y: v.y - (now.y - prev.y) * k }));
  };
  const up = (e: RPointerEvent) => {
    const had = pointers.current.delete(e.pointerId);
    if (!had || moved.current > 5) return;
    const q = point(e.clientX, e.clientY), x = Math.floor(q.x), z = Math.floor(q.y);
    if (x < 0 || z < 0 || x >= W || z >= D) return;
    const ui = useUI.getState();
    if (ui.tool) return p.onCell({ x, z });
    const b = p.buildings.find((o) => o.kind !== "road" && x >= o.x && x < o.x + o.w && z >= o.z && z < o.z + o.d);
    ui.set({ selection: b ? { type: "building", id: b.id } : layout.cells[at(x, z)] === Cell.Water ? null : { type: "district", id: layout.districtOf[at(x, z)] } });
  };
  const places = useMemo(() => {
    const taken = new Set<number>();
    for (const r of [...p.buildings, ...p.roads]) for (let z = r.z; z < r.z + r.d; z++) for (let x = r.x; x < r.x + r.w; x++) taken.add(at(x, z));
    const net = buildNetwork(layout), spare = openPlaces(placesOf(layout, net), (c) => taken.has(c));
    return { spare, own: playerPlaces(net, p.buildings, spare) };
  }, [layout, p.buildings, p.roads]);
  const plates = layout.districts.map((d) => d.rects.map((r) => `M${r.x} ${r.z}h${r.w}v${r.d}h${-r.w}z`).join(""));
  const chosen = selection?.type === "building" ? p.buildings.find((b) => b.id === selection.id) : undefined;
  const ghosts = useUI((s) => s.ghosts);
  return (
    <svg ref={svg} viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`} className="size-full touch-none select-none bg-[#0c141d]" role="group" aria-label={p.label}
      onPointerDown={interactive ? down : undefined} onPointerMove={interactive ? move : undefined} onPointerUp={interactive ? up : undefined} onPointerCancel={(e) => pointers.current.delete(e.pointerId)}>
      {url ? <image href={url} width={W} height={D} style={{ filter: "brightness(.62) saturate(.8)" }} /> : null}
      {layout.districts.map((d, i) => {
        const active = selection?.type === "district" && selection.id === i;
        return (
          <path key={d.id} d={plates[i]} fill={p.colors ? p.colors[i] : "#3984ff"} opacity={p.colors ? 0.6 : active ? 0.22 : 0} tabIndex={interactive ? 0 : undefined} role={interactive ? "button" : undefined}
            aria-label={interactive ? p.districtNames[i] + (p.districtValues ? ", " + p.districtValues[i] : "") : undefined} className="outline-none focus-visible:opacity-40"
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); useUI.getState().set({ selection: { type: "district", id: i } }); } }} />
        );
      })}
      <Businesses places={places.spare} />
      {p.buildings.map((b) => b.kind === "road" ? null : (
        <rect key={b.id} data-id={b.id} x={b.x + 0.18} y={b.z + 0.18} width={b.w - 0.36} height={b.d - 0.36} rx={0.18} fill={p.colors ? p.colors[b.district] : KIND_COLOR[b.kind]} stroke={b.progress < 1 ? "#fbbf24" : "#0b1018"}
          strokeWidth={b.progress < 1 ? 0.2 : 0.1} strokeDasharray={b.progress < 1 ? "0.5 0.35" : undefined} opacity={b.disabled ? 0.4 : 1} />
      ))}
      <Businesses places={places.own} own />
      {p.routes ? layout.routes.map((r, i) => <polygon key={r.id} points={r.points.map((q) => q.join()).join(" ")} fill="none" stroke={["#f0b429", "#49c6ff", "#ff7f6b"][i]} strokeWidth={0.4} opacity={0.9} />) : null}
      {chosen ? (
        <>
          <rect x={chosen.x} y={chosen.z} width={chosen.w} height={chosen.d} fill="none" stroke="#49c6ff" strokeWidth={0.35} />
          {CATALOG[chosen.kind].radius && CATALOG[chosen.kind].radius < 60 ? <circle cx={chosen.x + chosen.w / 2} cy={chosen.z + chosen.d / 2} r={CATALOG[chosen.kind].radius} fill="none" stroke="#49c6ff" strokeWidth={0.2} opacity={0.7} /> : null}
        </>
      ) : null}
      {ghosts.map((g, i) => <rect key={i} x={g.x} y={g.z} width={g.w} height={g.d} fill="#49c6ff" opacity={0.7} />)}
      {p.preview ? (
        <g>
          <rect x={p.preview.ghost.x} y={p.preview.ghost.z} width={p.preview.ghost.w} height={p.preview.ghost.d} fill={p.preview.ok ? "#36d399" : "#f87171"} opacity={0.75} />
          {p.preview.bad.map((c) => <rect key={c.x + "," + c.z} x={c.x} y={c.z} width={1} height={1} fill="#b91c1c" />)}
        </g>
      ) : null}
      {view.w > 45 || !interactive ? layout.districts.map((d, i) => (
        <text key={d.id} x={d.x} y={d.z} textAnchor="middle" fontSize={view.w / 52} fill="#fff" stroke="#070a10" strokeWidth={view.w / 260} paintOrder="stroke" fontWeight={600} pointerEvents="none">
          {p.districtNames[i]}{p.districtValues ? <tspan x={d.x} dy="1.25em" fontWeight={500}>{p.districtValues[i]}</tspan> : null}
        </text>
      )) : null}
    </svg>
  );
}
