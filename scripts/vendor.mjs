// MapLibre starts its worker from a separate address, so the two worker files are served as they are.
import { copyFileSync, mkdirSync } from "node:fs";
const from = new URL("../node_modules/maplibre-gl/dist/", import.meta.url), to = new URL("../public/vendor/maplibre/", import.meta.url);
mkdirSync(to, { recursive: true });
for (const f of ["maplibre-gl-worker.mjs", "maplibre-gl-shared.mjs"]) copyFileSync(new URL(f, from), new URL(f, to));
