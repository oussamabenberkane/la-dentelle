"use client";

import { maplibregl } from "@/components/map/maplibre";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import type { LngLat } from "@/lib/contracts/orders";
import { Icon } from "@/components/ui/Icon";
import { ROUTE_REMAINING, ROUTE_TRAVELLED } from "./map-colors";
import type { TrackingMapProps } from "./map-types";
import { buildPath, pathFrom, pathUntil, pointAt, snapToPath, type Path } from "./route-geometry";

const STYLE = (key: string) => `https://api.maptiler.com/maps/streets-v2/style.json?key=${key}`;
const GLIDE_MS = 1200;
const DRAW_MS = 1400;
/** Lets the camera settle on the route before the line starts drawing. */
const DRAW_DELAY_MS = 500;
/** A courier closer than this to the route (GPS jitter) is shown on it; farther means another street. */
const ON_ROUTE_M = 60;
const ROUTE_CREDIT = '<a href="https://openrouteservice.org/" target="_blank" rel="noreferrer">© openrouteservice.org par HeiGIT</a>';

/** What the map currently shows, kept outside React state because animation frames write to it. */
interface Scene {
  ends: LngLat[];
  /** Road route, null while there is only the straight dashed line. */
  path: Path | null;
  courier: LngLat | null;
  /** Metres of the route the courier has covered. */
  covered: number;
  drawing: boolean;
}

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const line = (coordinates: LngLat[]) => ({ type: "Feature" as const, properties: {}, geometry: { type: "LineString" as const, coordinates } });

function setLine(map: maplibregl.Map, id: string, coordinates: LngLat[]) {
  map.getSource<maplibregl.GeoJSONSource>(id)?.setData(line(coordinates));
}

/** The whole route in emerald, and an ochre thread over the part still to travel. */
function paintRoute(map: maplibregl.Map, { path, covered, drawing }: Scene) {
  if (!path || drawing) return;
  setLine(map, "route", path.points);
  setLine(map, "route-ahead", pathFrom(path, covered));
}

function addRouteLayers(map: maplibregl.Map, start: LngLat) {
  if (map.getSource("route")) return;
  const layout = { "line-cap": "round" as const, "line-join": "round" as const };
  map.addSource("route", { type: "geojson", data: line([start, start]), attribution: ROUTE_CREDIT });
  map.addSource("route-ahead", { type: "geojson", data: line([start, start]) });
  map.addLayer({ id: "route", type: "line", source: "route", layout, paint: { "line-color": ROUTE_TRAVELLED, "line-width": 8 } });
  map.addLayer({ id: "route-ahead", type: "line", source: "route-ahead", layout, paint: { "line-color": ROUTE_REMAINING, "line-width": 4 } });
}

/**
 * Fits the camera to both addresses, the road between them and the courier, zoomed out enough to keep
 * some neighbourhood around them. The top margin clears the status card and the pins above their points.
 */
function frame(map: maplibregl.Map, { ends, path, courier }: Scene) {
  const points = [...ends, ...(path?.points ?? []), ...(courier ? [courier] : [])];
  const bounds = points.reduce((b, p) => b.extend(p), new maplibregl.LngLatBounds(points[0], points[0]));
  const side = map.getContainer().clientWidth < 640 ? 72 : 140;
  map.fitBounds(bounds, { padding: { top: 150, bottom: 100, left: side, right: side }, maxZoom: 14.5, duration: 600 });
}

function pin(icon: string, tone: "primary" | "secondary", label: string) {
  const root = document.createElement("div");
  root.className = "flex flex-col items-center gap-1";
  const dot = document.createElement("span");
  dot.className = cn(
    "grid size-9 place-items-center rounded-full shadow-md ring-2 ring-white",
    tone === "primary" ? "bg-primary text-on-primary" : "border-2 border-secondary bg-white text-secondary",
  );
  dot.innerHTML = `<span aria-hidden="true" class="material-symbols-outlined" style="font-size:18px">${icon}</span>`;
  const text = document.createElement("span");
  text.className = "max-w-40 truncate whitespace-nowrap rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-on-surface shadow";
  text.textContent = label;
  root.append(dot, text);
  return root;
}

function courierEl(label: string) {
  const root = document.createElement("div");
  root.setAttribute("data-testid", "courier-marker");
  root.className = "flex flex-col items-center gap-1";
  const dot = document.createElement("span");
  dot.className = "relative grid size-12 place-items-center rounded-full bg-secondary-container text-on-secondary-fixed shadow-lg ring-4 ring-white";
  dot.innerHTML = `<span aria-hidden="true" class="absolute inset-0 animate-[ping_2.4s_cubic-bezier(0,0,0.2,1)_infinite] rounded-full bg-secondary-container/60 motion-reduce:hidden"></span><span aria-hidden="true" class="material-symbols-outlined relative" style="font-size:22px">electric_moped</span>`;
  const text = document.createElement("span");
  text.className = "whitespace-nowrap rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-on-surface shadow";
  text.textContent = label;
  root.append(dot, text);
  return root;
}

/** MapLibre GL + MapTiler. Loaded lazily by `TrackingMap`; reports failure through `onUnavailable` so the page can fall back. */
export default function LiveMap({ restaurant, destination, courier, route, className, apiKey, onUnavailable }: TrackingMapProps & { apiKey: string; onUnavailable: () => void }) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markerRef = useRef<maplibregl.Marker | null>(null);
  const courierLabelEl = useRef<HTMLElement | null>(null);
  const scene = useRef<Scene>({ ends: [], path: null, courier: null, covered: 0, drawing: false });
  const [loadedMap, setLoadedMap] = useState<maplibregl.Map | null>(null);
  const glideRaf = useRef(0);
  const failed = useRef(false);
  const unavailable = useRef(onUnavailable);
  useEffect(() => {
    unavailable.current = onUnavailable;
  });

  // Map creation (once)
  useEffect(() => {
    if (!container.current) return;
    const fail = () => {
      if (failed.current) return;
      failed.current = true;
      unavailable.current();
    };
    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({
        container: container.current,
        style: STYLE(apiKey),
        center: [(restaurant.lng + destination.lng) / 2, (restaurant.lat + destination.lat) / 2],
        zoom: 12,
        attributionControl: { compact: true },
        cooperativeGestures: false,
      });
    } catch {
      fail();
      return;
    }
    mapRef.current = map;
    const current: Scene = { ends: [[restaurant.lng, restaurant.lat], [destination.lng, destination.lat]], path: null, courier: null, covered: 0, drawing: false };
    scene.current = current;
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "bottom-right");
    map.on("error", (e) => {
      // A style/tiles failure (bad key, offline) makes the map useless: use the static tile instead.
      const status = (e as unknown as { error?: { status?: number } }).error?.status;
      if (status === 401 || status === 403 || !map.isStyleLoaded()) fail();
    });
    map.on("load", () => {
      // Shown until (and unless) a road route arrives.
      map.addSource("straight", { type: "geojson", data: line(current.ends) });
      map.addLayer({ id: "straight", type: "line", source: "straight", layout: { "line-cap": "round" }, paint: { "line-color": ROUTE_REMAINING, "line-width": 4, "line-dasharray": [1.4, 1.4] } });
      frame(map, current);
      setLoadedMap(map);
    });
    new maplibregl.Marker({ element: pin("restaurant", "primary", restaurant.label), anchor: "bottom" }).setLngLat([restaurant.lng, restaurant.lat]).addTo(map);
    new maplibregl.Marker({ element: pin("home_pin", "secondary", destination.label), anchor: "bottom" }).setLngLat([destination.lng, destination.lat]).addTo(map);
    return () => {
      cancelAnimationFrame(glideRaf.current);
      markerRef.current = null;
      mapRef.current = null;
      setLoadedMap(null);
      map.remove();
    };
    // The route points never change for a given order.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiKey, restaurant.lat, restaurant.lng, destination.lat, destination.lng]);

  // Road route: replaces the dashed line and draws itself once, from the restaurant to the door.
  // Keyed by content, because every poll returns a new array.
  const routeKey = route?.length ? JSON.stringify(route) : "";
  useEffect(() => {
    const map = loadedMap;
    // A later poll without a route keeps the one already on screen.
    if (!map || map !== mapRef.current || !routeKey) return;
    const current = scene.current;
    const [from, to] = current.ends;
    const path = buildPath([from, ...(JSON.parse(routeKey) as LngLat[]), to]);
    current.path = path;
    const snapped = current.courier ? snapToPath(path, current.courier) : null;
    current.covered = snapped && snapped.offset <= ON_ROUTE_M ? snapped.along : 0;

    addRouteLayers(map, from);
    map.setLayoutProperty("straight", "visibility", "none");
    frame(map, current);

    if (reducedMotion()) {
      paintRoute(map, current);
      return;
    }
    current.drawing = true;
    let raf = 0;
    let start: number | null = null;
    const step = (now: number) => {
      start ??= now + DRAW_DELAY_MS;
      const t = Math.min(1, Math.max(0, (now - start) / DRAW_MS));
      const eased = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
      const drawn = pathUntil(path, path.length * eased);
      setLine(map, "route", drawn);
      setLine(map, "route-ahead", drawn);
      if (t < 1) {
        raf = requestAnimationFrame(step);
      } else {
        current.drawing = false;
        paintRoute(map, current);
      }
    };
    raf = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(raf);
      current.drawing = false;
    };
  }, [loadedMap, routeKey]);

  // Courier marker: glides between polled positions, along the streets when both are on the route.
  const lat = courier?.lat;
  const lng = courier?.lng;
  const label = courier?.label;
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const current = scene.current;
    cancelAnimationFrame(glideRaf.current);
    if (lat === undefined || lng === undefined) {
      markerRef.current?.remove();
      markerRef.current = null;
      current.courier = null;
      current.covered = 0;
      paintRoute(map, current);
      return;
    }
    if (courierLabelEl.current && label) courierLabelEl.current.textContent = label;
    const target: LngLat = [lng, lat];
    current.courier = target;
    const { path } = current;
    const end = path ? snapToPath(path, target) : null;
    const endOnRoute = !!end && end.offset <= ON_ROUTE_M;
    const rest = path && end && endOnRoute ? pointAt(path, end.along) : target;

    if (!markerRef.current) {
      const el = courierEl(label ?? "Livreur");
      courierLabelEl.current = el.lastElementChild as HTMLElement;
      markerRef.current = new maplibregl.Marker({ element: el }).setLngLat(rest).addTo(map);
      if (end && endOnRoute) current.covered = end.along;
      paintRoute(map, current);
      frame(map, current);
      return;
    }

    const marker = markerRef.current;
    // Where the marker is now, which may be midway through the previous glide.
    const from = marker.getLngLat().toArray() as LngLat;
    const begin = path ? snapToPath(path, from) : null;
    const followsRoute = endOnRoute && !!begin && begin.offset <= ON_ROUTE_M;
    const move = (e: number) => {
      if (path && begin && end && followsRoute) {
        current.covered = begin.along + (end.along - begin.along) * e;
        marker.setLngLat(pointAt(path, current.covered));
      } else {
        if (end && endOnRoute) current.covered = end.along;
        marker.setLngLat([from[0] + (rest[0] - from[0]) * e, from[1] + (rest[1] - from[1]) * e]);
      }
      paintRoute(map, current);
    };
    if (reducedMotion()) {
      move(1);
      return;
    }
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / GLIDE_MS));
      move(1 - (1 - t) ** 3);
      if (t < 1) glideRaf.current = requestAnimationFrame(step);
    };
    glideRaf.current = requestAnimationFrame(step);
  }, [lat, lng, label]);

  return (
    <div className={cn("relative overflow-hidden bg-surface-container-high", className)} data-testid="tracking-map">
      {/* MapLibre forces `position: relative` on its element, so a sized wrapper does the positioning. */}
      <div className="absolute inset-0">
        <div ref={container} className="size-full" />
      </div>
      <button
        type="button"
        aria-label="Recentrer la carte sur le trajet"
        onClick={() => mapRef.current && frame(mapRef.current, scene.current)}
        className="absolute bottom-14 left-4 z-10 grid size-11 place-items-center rounded-full bg-surface-container-lowest text-primary shadow-md hover:bg-surface-container-low sm:bottom-4"
      >
        <Icon name="my_location" size={22} />
      </button>
    </div>
  );
}
