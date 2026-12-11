import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";

// MapLibre looks for its worker next to its own module, which a bundled app does not have: without
// this the map stays blank. `new URL(..., import.meta.url)` makes the bundler publish the file.
maplibregl.setWorkerUrl(new URL("../../node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).toString());

export { maplibregl };
