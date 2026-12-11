"use client";

import { maplibregl } from "@/components/map/maplibre";
import { useEffect, useRef } from "react";
import { cn } from "@/lib/cn";
import { Icon } from "@/components/ui/Icon";
import { ROUTE_REMAINING } from "./map-colors";
import type { TrackingMapProps } from "./map-types";

const STYLE = (key: string) => `https://api.maptiler.com/maps/streets-v2/style.json?key=${key}`;
const GLIDE_MS = 1200;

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
  dot.innerHTML = `<span aria-hidden="true" class="material-symbols-outlined" style="font-size:22px">electric_moped</span>`;
  const text = document.createElement("span");
  text.className = "whitespace-nowrap rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-on-surface shadow";
  text.textContent = label;
  root.append(dot, text);
  return root;
}

/** MapLibre GL + MapTiler. Loaded lazily by `TrackingMap`; reports failure through `onUnavailable` so the page can fall back. */
export default function LiveMap({ restaurant, destination, courier, className, apiKey, onUnavailable }: TrackingMapProps & { apiKey: string; onUnavailable: () => void }) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markerRef = useRef<maplibregl.Marker | null>(null);
  const courierLabelEl = useRef<HTMLElement | null>(null);
  const fromRef = useRef<[number, number] | null>(null);
  const raf = useRef(0);
  const failed = useRef(false);
  const unavailable = useRef(onUnavailable);
  useEffect(() => {
    unavailable.current = onUnavailable;
  });

  const fit = (map: maplibregl.Map, extra?: { lat: number; lng: number } | null) => {
    const b = new maplibregl.LngLatBounds([restaurant.lng, restaurant.lat], [restaurant.lng, restaurant.lat]);
    b.extend([destination.lng, destination.lat]);
    if (extra) b.extend([extra.lng, extra.lat]);
    map.fitBounds(b, { padding: { top: 90, bottom: 80, left: 50, right: 50 }, maxZoom: 15, duration: 600 });
  };
  const fitRef = useRef(fit);
  useEffect(() => {
    fitRef.current = fit;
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
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "bottom-right");
    map.on("error", (e) => {
      // A style/tiles failure (bad key, offline) makes the map useless: use the static tile instead.
      const status = (e as unknown as { error?: { status?: number } }).error?.status;
      if (status === 401 || status === 403 || !map.isStyleLoaded()) fail();
    });
    map.on("load", () => {
      map.addSource("route", {
        type: "geojson",
        data: { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: [[restaurant.lng, restaurant.lat], [destination.lng, destination.lat]] } },
      });
      map.addLayer({ id: "route", type: "line", source: "route", layout: { "line-cap": "round" }, paint: { "line-color": ROUTE_REMAINING, "line-width": 4, "line-dasharray": [1.4, 1.4] } });
      fitRef.current(map, null);
    });
    new maplibregl.Marker({ element: pin("restaurant", "primary", restaurant.label), anchor: "bottom" }).setLngLat([restaurant.lng, restaurant.lat]).addTo(map);
    new maplibregl.Marker({ element: pin("home_pin", "secondary", destination.label), anchor: "bottom" }).setLngLat([destination.lng, destination.lat]).addTo(map);
    return () => {
      cancelAnimationFrame(raf.current);
      markerRef.current = null;
      mapRef.current = null;
      map.remove();
    };
    // The route points never change for a given order.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiKey, restaurant.lat, restaurant.lng, destination.lat, destination.lng]);

  // Courier marker: glides between polled positions (rAF on lng/lat, applied by MapLibre as a CSS transform).
  const lat = courier?.lat;
  const lng = courier?.lng;
  const label = courier?.label;
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (lat === undefined || lng === undefined) {
      markerRef.current?.remove();
      markerRef.current = null;
      fromRef.current = null;
      return;
    }
    if (courierLabelEl.current && label) courierLabelEl.current.textContent = label;
    const target: [number, number] = [lng, lat];
    if (!markerRef.current) {
      const el = courierEl(label ?? "Livreur");
      courierLabelEl.current = el.lastElementChild as HTMLElement;
      markerRef.current = new maplibregl.Marker({ element: el }).setLngLat(target).addTo(map);
      fromRef.current = target;
      fitRef.current(map, { lat, lng });
      return;
    }
    const from = fromRef.current ?? target;
    fromRef.current = target;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    cancelAnimationFrame(raf.current);
    if (reduce) {
      markerRef.current.setLngLat(target);
      return;
    }
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / GLIDE_MS);
      const e = 1 - (1 - t) ** 3;
      markerRef.current?.setLngLat([from[0] + (target[0] - from[0]) * e, from[1] + (target[1] - from[1]) * e]);
      if (t < 1) raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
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
        onClick={() => mapRef.current && fit(mapRef.current, courier)}
        className="absolute bottom-4 left-4 z-10 grid size-11 place-items-center rounded-full bg-surface-container-lowest text-primary shadow-md hover:bg-surface-container-low"
      >
        <Icon name="my_location" size={22} />
      </button>
    </div>
  );
}
