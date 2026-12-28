"use client";
import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef, useState } from "react";
import { LngLatBounds, Map as MapLibre, Marker, NavigationControl, ScaleControl, setWorkerUrl, type GeoJSONSource, type StyleSpecification } from "maplibre-gl";
import { KZ_CITIES, type Dataset, type Geo, type KzCity } from "@/lib/datasets";
import { useT } from "@/lib/i18n";
import { Segmented } from "../ui";

setWorkerUrl("/vendor/maplibre/maplibre-gl-worker.mjs");
const layer = (id: string, type: "line" | "fill", paint: Record<string, unknown>, name = id) => ({ id, type, source: "kz", filter: ["==", ["get", "layer"], name], paint }) as StyleSpecification["layers"][number];
/** Offline base map from Natural Earth. It needs no keys and no outside requests. */
const BASE: StyleSpecification = {
  version: 8, sources: { kz: { type: "geojson", data: "/data/kazakhstan.json", attribution: "Natural Earth" } },
  layers: [
    { id: "sea", type: "background", paint: { "background-color": "#080c13" } }, layer("country", "fill", { "fill-color": "#141d2a" }), layer("urban", "fill", { "fill-color": "#4a5d78" }), layer("lake", "fill", { "fill-color": "#173a55" }),
    layer("river", "line", { "line-color": "#24557a", "line-width": 1.1 }), layer("region", "line", { "line-color": "#33445c", "line-width": 0.8, "line-dasharray": [3, 2] }), layer("road", "line", { "line-color": "#6d5a3c", "line-width": 0.9 }),
    layer("rail", "line", { "line-color": "#7d8aa0", "line-width": 0.9, "line-dasharray": [4, 2] }), layer("border", "line", { "line-color": "#6f87a8", "line-width": 1.4 }, "country"),
  ],
};
const STREETS = "https://tiles.openfreemap.org/styles/fiord";
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export default function KzMap({ city, onCity, geo }: { city: KzCity; onCity: (c: KzCity) => void; geo: (Dataset & { kind: "geo" })[] }) {
  const { t } = useT();
  const box = useRef<HTMLDivElement>(null), map = useRef<MapLibre | null>(null), pins = useRef(new Map<KzCity, HTMLButtonElement>());
  const [base, setBase] = useState<"local" | "streets">("local"), [problem, setProblem] = useState<"" | "webgl" | "tiles">(""), [ready, setReady] = useState(0);
  const choose = useRef(onCity);
  useEffect(() => { choose.current = onCity; });
  useEffect(() => {
    let m: MapLibre;
    try { m = new MapLibre({ container: box.current!, style: BASE, center: [67.5, 48.3], zoom: 3.6, minZoom: 2.5, maxZoom: 17, attributionControl: { compact: true }, cooperativeGestures: matchMedia("(pointer: coarse)").matches }); }
    catch { queueMicrotask(() => setProblem("webgl")); return; }
    map.current = m;
    const elements = pins.current;
    m.addControl(new NavigationControl({ visualizePitch: true }), "top-right").addControl(new ScaleControl(), "bottom-right");
    m.on("style.load", () => setReady((n) => n + 1));
    m.on("error", (e) => { if (String((e.error as Error)?.message ?? "").includes("openfreemap") || m.getStyle()?.sources?.kz === undefined) setProblem("tiles"); });
    for (const c of KZ_CITIES) { const b = document.createElement("button"); b.type = "button"; b.className = "kz-pin"; b.dataset.city = c.id; b.addEventListener("click", () => choose.current(c.id)); elements.set(c.id, b); new Marker({ element: b, anchor: "left" }).setLngLat([...c.at]).addTo(m); }
    return () => { m.remove(); map.current = null; elements.clear(); };
  }, []);
  useEffect(() => { for (const [id, b] of pins.current) { b.replaceChildren(t("kz." + id)); b.setAttribute("aria-pressed", String(id === city)); } }, [t, city, ready]);
  useEffect(() => { const c = KZ_CITIES.find((x) => x.id === city)!; map.current?.flyTo({ center: [...c.at], zoom: base === "local" ? c.zoom - 2.4 : 12.4, animate: !calm(), duration: 1600 }); }, [city, base]);
  // Imported layers are added again after every change of the base map
  const key = geo.map((d) => d.id).join();
  useEffect(() => {
    const m = map.current;
    if (!m || !ready) return;
    const bounds = new LngLatBounds(), data: Geo = { type: "FeatureCollection", features: geo.flatMap((d) => d.geo.features) };
    const visit = (c: unknown): void => { if (Array.isArray(c)) { if (typeof c[0] === "number") bounds.extend([c[0], c[1] as number]); else c.forEach(visit); } };
    data.features.forEach((f) => visit(f.geometry.coordinates));
    const source = m.getSource<GeoJSONSource>("own");
    if (source) source.setData(data as never);
    else {
      m.addSource("own", { type: "geojson", data: data as never });
      m.addLayer({ id: "own-fill", type: "fill", source: "own", filter: ["==", ["geometry-type"], "Polygon"], paint: { "fill-color": "#3984ff", "fill-opacity": 0.25 } });
      m.addLayer({ id: "own-line", type: "line", source: "own", filter: ["!=", ["geometry-type"], "Point"], paint: { "line-color": "#49c6ff", "line-width": 1.6 } });
      m.addLayer({ id: "own-point", type: "circle", source: "own", filter: ["==", ["geometry-type"], "Point"], paint: { "circle-color": "#49c6ff", "circle-radius": 5, "circle-stroke-color": "#0b1018", "circle-stroke-width": 1.5 } });
    }
    if (!bounds.isEmpty()) m.fitBounds(bounds, { padding: 60, maxZoom: 14, animate: !calm() });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, ready]);
  const change = (next: "local" | "streets") => { setBase(next); setProblem(""); map.current?.setStyle(next === "local" ? BASE : STREETS); };
  return (
    <div className="relative size-full" data-kz-map={ready ? "ready" : "loading"}>
      <div ref={box} className="size-full" role="region" aria-label={t("kz.map")} />
      <div className="absolute top-3 left-3 grid justify-items-start gap-2"><Segmented className="bg-[#0b1018]" label={t("kz.base")} value={base} onChange={change} options={[{ value: "local", label: t("kz.base.local") }, { value: "streets", label: t("kz.base.streets") }]} />
        {problem ? <p role="alert" className="panel max-w-64 px-3 py-2 text-[13px] text-warn">{t("kz.problem." + problem)}</p> : null}</div>
    </div>
  );
}
