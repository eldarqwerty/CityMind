"use client";
import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { CATALOG, type Kind } from "@/sim/catalog";
import { groundAt, plotsOf } from "@/sim/land";
import { at, D, inside, W } from "@/sim/layout";
import { Gesture } from "@/lib/gesture";
import { padWheel } from "@/lib/pointer";
import { useUI } from "@/lib/ui";
import type { CityViewProps } from "./CityCanvas";
import { DEPOSIT_COLOR, DepositIcon } from "../DepositIcon";
import { paintGround } from "./ground";
import { selectionAt } from "./Overlays";
import { buildNetwork } from "./street/network";
import { BRANDS, openPlaces, placesOf, playerPlaces, type Place } from "./street/places";

export const KIND_COLOR: Record<Kind, string> = {
  house: "#e8d9c4", apartments: "#d8c0a0", tower: "#c7a583", office: "#8db3d6", skyscraper: "#5f93c9", techpark: "#77c5d5", factory: "#a08f7a", warehouse: "#8c98a3", mall: "#d79bb5", shops: "#b9a88a", diner: "#dd3520", fuel: "#0c2948", carwash: "#0d69cb",
  school: "#f0c648", university: "#d9a441", clinic: "#f3a5a5", hospital: "#ee7070", police: "#6b8fe8", fire: "#e0714f", transit: "#3984ff", park: "#5cae62", solar: "#355f9c",
  powerplant: "#b9b6b0", recycling: "#69a487", government: "#cfc3e6", oilwell: "#d9a22b", mine: "#a5563c", quarry: "#b9ae98", farm: "#7fae4a", road: "#454c55",
};

/** The map shows the land around the city too. Both margins keep the proportions of the city. */
const MX = 12, MZ = 11, FW = W + 2 * MX, HOME = { x: -MX, y: -MZ, w: FW, h: D + 2 * MZ };
const SIGNS = { wash: 7, fuel: 8, burger: 6 } as const, LOTS = { wash: "#0d69cb", fuel: "#0c2948", burger: "#dd3520", shops: "#8d8371" } as const;
/** Small businesses with the emblems of their signs. */
function Businesses({ places, own }: { places: Place[]; own?: boolean }) {
  return (
    <g aria-hidden pointerEvents="none" {...{ [own ? "data-own-businesses" : "data-businesses"]: places.length }}>
      {places.map((p) => {
        const xs = p.cells.map((c) => c % W), zs = p.cells.map((c) => Math.floor(c / W)), { x, z, w, d } = p.box ?? { x: Math.min(...xs), z: Math.min(...zs), w: Math.max(...xs) - Math.min(...xs) + 1, d: Math.max(...zs) - Math.min(...zs) + 1 };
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
  const [view, setView] = useState(HOME);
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
    const w = Math.min(FW, Math.max(12, v.w)), h = (w * D) / W;
    // Near the edge the map may move on, otherwise a panel would cover the plots there
    const px = Math.min(w * 0.35, (FW - w) / 2), py = Math.min(w * 0.45, (FW - w) / 2);
    return { w, h, x: Math.min(W + MX - w + px, Math.max(-MX - px, v.x)), y: Math.min(D + MZ - h + py, Math.max(-MZ - py, v.y)) };
  };
  const zoom = (factor: number, cx = view.x + view.w / 2, cy = view.y + view.h / 2) =>
    setView((v) => { const w = Math.min(FW, Math.max(12, v.w * factor)), k = w / v.w; return clamp({ w, h: v.h * k, x: cx - (cx - v.x) * k, y: cy - (cy - v.y) * k }); });
  useEffect(() => {
    if (!command || !interactive) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (command.type === "focus") { const w = Math.max(20, command.distance); setView(clamp({ w, h: 0, x: command.x - w / 2, y: command.z - (w * D) / W / 2 + (innerWidth < 768 ? w * 0.45 : 0) })); }
    else if (command.type === "zoom") zoom(command.by);
    else if (command.type !== "rotate") setView(HOME);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [command]);
  useEffect(() => {
    const el = svg.current!;
    if (!interactive) return;
    const gesture = new Gesture();
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const event = e as WheelEvent & { wheelDeltaY?: number }, m = gesture.read(event, padWheel(event)), q = point(e.clientX, e.clientY), k = 1 / svg.current!.getScreenCTM()!.a;
      if (m.x || m.y) setView((v) => clamp({ ...v, x: v.x + m.x * k, y: v.y + m.y * k }));
      else if (m.zoom !== 1) zoom(m.zoom, q.x, q.y);
    };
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
    if (groundAt({ seed: layout.seed, land: [] }, x, z) === "bounds") return;
    const ui = useUI.getState();
    if (ui.tool) return p.onCell({ x, z });
    const b = p.buildings.find((o) => o.kind !== "road" && x >= o.x && x < o.x + o.w && z >= o.z && z < o.z + o.d);
    ui.set({ selection: b ? { type: "building", id: b.id } : selectionAt(layout, x, z) });
  };
  const places = useMemo(() => {
    const taken = new Set<number>();
    for (const r of [...p.buildings, ...p.roads]) for (let z = r.z; z < r.z + r.d; z++) for (let x = r.x; x < r.x + r.w; x++) if (inside(x, z)) taken.add(at(x, z));
    const net = buildNetwork(layout), spare = openPlaces(placesOf(layout, net), (c) => taken.has(c));
    return { spare, own: playerPlaces(net, p.buildings, spare) };
  }, [layout, p.buildings, p.roads]);
  const plates = layout.districts.map((d) => d.rects.map((r) => `M${r.x} ${r.z}h${r.w}v${r.d}h${-r.w}z`).join(""));
  const chosen = selection?.type === "building" ? p.buildings.find((b) => b.id === selection.id) : undefined;
  const ghosts = useUI((s) => s.ghosts);
  const river = useMemo(() => {
    const xs = Array.from({ length: FW + 1 }, (_, i) => i - MX);
    return [...xs.map((x) => `${x} ${layout.river(x).top.toFixed(2)}`), ...xs.toReversed().map((x) => `${x} ${layout.river(x).bottom.toFixed(2)}`)].join("L");
  }, [layout]);
  const plots = plotsOf(layout.seed), outer = p.roads.filter((r) => r.x < 0 || r.z < 0 || r.x + r.w > W || r.z + r.d > D);
  const pick = (id: number) => useUI.getState().set({ selection: { type: "plot", id } });
  return (
    <svg ref={svg} viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`} className="size-full touch-none select-none bg-[#0c141d]" role="group" aria-label={p.label}
      onPointerDown={interactive ? down : undefined} onPointerMove={interactive ? move : undefined} onPointerUp={interactive ? up : undefined} onPointerCancel={(e) => pointers.current.delete(e.pointerId)}>
      <rect x={-MX} y={-MZ} width={FW} height={D + 2 * MZ} fill="#4a4a38" pointerEvents="none" />
      <path d={`M${river}z`} fill="#1a3a4e" pointerEvents="none" />
      {url ? <image href={url} width={W} height={D} style={{ filter: "brightness(.62) saturate(.8)" }} /> : null}
      {layout.districts.map((d, i) => {
        const active = selection?.type === "district" && selection.id === i;
        return (
          <path key={d.id} d={plates[i]} fill={p.colors ? p.colors[i] : "#3984ff"} opacity={p.colors ? 0.6 : active ? 0.22 : 0} tabIndex={interactive ? 0 : undefined} role={interactive ? "button" : undefined}
            aria-label={interactive ? p.districtNames[i] + (p.districtValues ? ", " + p.districtValues[i] : "") : undefined} className="outline-none focus-visible:opacity-40"
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); useUI.getState().set({ selection: { type: "district", id: i } }); } }} />
        );
      })}
      {plots.map((q) => {
        const own = p.land.includes(q.id), active = selection?.type === "plot" && selection.id === q.id, size = own ? 2.4 : 3.6;
        return (
          <g key={"plot" + q.id} data-plot={q.id} data-owned={own}>
            <rect x={q.x + 0.15} y={q.z + 0.15} width={q.w - 0.3} height={q.d - 0.3} rx={0.3} fill={own ? "#6d6a52" : DEPOSIT_COLOR[q.deposit]} fillOpacity={own ? 1 : 0.8} stroke={active ? "#49c6ff" : own ? "#c9c5b2" : "#f2c14e"} strokeWidth={active ? 0.4 : 0.2} strokeDasharray={own ? undefined : "0.9 0.6"}
              tabIndex={interactive ? 0 : undefined} role={interactive ? "button" : undefined} aria-label={interactive ? p.plotNames?.[q.id] : undefined} className="outline-none focus-visible:stroke-cyan"
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(q.id); } }} />
            <g color="#fff" opacity={own ? 0.45 : 1} pointerEvents="none">
              <DepositIcon deposit={q.deposit} size={size} x={own ? q.x + 0.5 : q.x + q.w / 2 - size / 2} y={own ? q.z + 0.5 : q.z + q.d / 2 - size / 2 - 1} />
              {own ? null : <text x={q.x + q.w / 2} y={q.z + q.d / 2 + 3.2} textAnchor="middle" fontSize={2.1} fontWeight={600} fill="#fff">{`$${q.price}M`}</text>}
            </g>
          </g>
        );
      })}
      {outer.map((r) => <rect key={r.x + ":" + r.z} x={r.x} y={r.z} width={r.w} height={r.d} fill="#30353b" stroke="#8b8a80" strokeWidth={0.1} pointerEvents="none" />)}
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
