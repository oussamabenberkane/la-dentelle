"use client";

import { maplibregl } from "@/components/map/maplibre";
import { useEffect, useRef } from "react";
import { CITY_CENTER } from "./geocoding";

type Point = { lat: number; lng: number };

function pinElement() {
  const el = document.createElement("div");
  el.className = "grid size-11 cursor-grab place-items-center rounded-full bg-primary text-on-primary shadow-lg ring-4 ring-white";
  el.innerHTML = `<span aria-hidden="true" class="material-symbols-outlined" style="font-size:22px">home_pin</span>`;
  return el;
}

/** Map with one draggable pin: tap or drag to move it. Loaded lazily by `LocationPicker`. */
export default function PickerMap({ value, onPick, onUnavailable, apiKey }: { value: Point | null; onPick: (p: Point) => void; onUnavailable: () => void; apiKey: string }) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markerRef = useRef<maplibregl.Marker | null>(null);
  /** Point the user just set on the map itself: no need to fly there. */
  const fromMap = useRef<string | null>(null);
  const callbacks = useRef({ onPick, onUnavailable });
  useEffect(() => {
    callbacks.current = { onPick, onUnavailable };
  });

  useEffect(() => {
    if (!container.current) return;
    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({
        container: container.current,
        style: `https://api.maptiler.com/maps/streets-v2/style.json?key=${apiKey}`,
        center: [CITY_CENTER.lng, CITY_CENTER.lat],
        zoom: 11,
        attributionControl: { compact: true },
        // One finger scrolls the page, two fingers move the map.
        cooperativeGestures: true,
        locale: {
          "CooperativeGesturesHandler.WindowsHelpText": "Ctrl + molette pour zoomer",
          "CooperativeGesturesHandler.MacHelpText": "⌘ + molette pour zoomer",
          "CooperativeGesturesHandler.MobileHelpText": "Utilisez deux doigts pour déplacer la carte",
          "NavigationControl.ZoomIn": "Zoomer",
          "NavigationControl.ZoomOut": "Dézoomer",
        },
      });
    } catch {
      callbacks.current.onUnavailable();
      return;
    }
    mapRef.current = map;
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    map.on("error", (e) => {
      const status = (e as unknown as { error?: { status?: number } }).error?.status;
      if (status === 401 || status === 403) callbacks.current.onUnavailable();
    });
    map.on("click", (e) => {
      const p = { lat: e.lngLat.lat, lng: e.lngLat.lng };
      fromMap.current = `${p.lat},${p.lng}`;
      callbacks.current.onPick(p);
    });
    return () => {
      markerRef.current = null;
      mapRef.current = null;
      map.remove();
    };
  }, [apiKey]);

  const lat = value?.lat;
  const lng = value?.lng;
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (lat === undefined || lng === undefined) {
      markerRef.current?.remove();
      markerRef.current = null;
      return;
    }
    if (!markerRef.current) {
      const marker = new maplibregl.Marker({ element: pinElement(), draggable: true }).setLngLat([lng, lat]).addTo(map);
      marker.on("dragend", () => {
        const at = marker.getLngLat();
        fromMap.current = `${at.lat},${at.lng}`;
        callbacks.current.onPick({ lat: at.lat, lng: at.lng });
      });
      markerRef.current = marker;
    } else {
      markerRef.current.setLngLat([lng, lat]);
    }
    if (fromMap.current !== `${lat},${lng}`) map.easeTo({ center: [lng, lat], zoom: Math.max(map.getZoom(), 16) });
  }, [lat, lng]);

  // MapLibre forces `position: relative` on its element, so a sized wrapper does the positioning.
  return (
    <div className="absolute inset-0">
      <div ref={container} className="size-full" />
    </div>
  );
}
