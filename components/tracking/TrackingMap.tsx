"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import { motion } from "motion/react";
import { useState, useSyncExternalStore, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { projectToMap } from "@/lib/tracking";
import { useT } from "@/lib/i18n/client";
import { Icon } from "@/components/ui/Icon";
import { ROUTE_REMAINING } from "./map-colors";
import type { TrackingMapProps } from "./map-types";

// MapLibre is ~800 KB: it loads only on /suivi, only for account owners, only in the browser.
const LiveMap = dynamic(() => import("./LiveMap"), {
  ssr: false,
  loading: () => <div role="status" aria-busy="true" className="absolute inset-0 animate-pulse bg-surface-container-high" />,
});

const MAPTILER_KEY = process.env.NEXT_PUBLIC_MAPTILER_KEY;

let webglCache: boolean | undefined;
function hasWebGL() {
  if (webglCache !== undefined) return webglCache;
  try {
    const c = document.createElement("canvas");
    webglCache = !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    webglCache = false;
  }
  return webglCache;
}

const noopSubscribe = () => () => {};

function Marker({ x, y, children }: { x: number; y: number; children: ReactNode }) {
  return (
    <div className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${x * 100}%`, top: `${y * 100}%` }}>
      {children}
    </div>
  );
}

/** Fallback: the static tile of Algiers with an SVG route and CSS-positioned markers. */
function StaticMap({ restaurant, destination, courier, className, notice }: TrackingMapProps & { notice?: string }) {
  const t = useT();
  const [zoom, setZoom] = useState(1.15);
  const a = projectToMap(restaurant);
  const d = projectToMap(destination);
  const c = courier ? projectToMap(courier) : null;
  const cx = (a.x + d.x) / 2;
  const cy = (a.y + d.y) / 2;
  const pct = (v: number) => v * 100;
  return (
    <div className={cn("relative overflow-hidden bg-surface-container-high", className)} style={{ containerType: "size" }} data-testid="tracking-map">
      <div
        className="absolute aspect-square transition-[width] duration-500"
        style={{
          width: `calc(max(100cqw, 100cqh) * ${zoom})`,
          left: `calc(50cqw - max(100cqw, 100cqh) * ${zoom} * ${cx})`,
          top: `calc(50cqh - max(100cqw, 100cqh) * ${zoom} * ${cy})`,
        }}
      >
        <Image src="/images/map-bejaia.png" alt={t("Carte de Béjaïa")} fill sizes="900px" className="object-cover opacity-90 saturate-[0.85]" loading="eager" />
        <svg viewBox="0 0 100 100" className="absolute inset-0 size-full" aria-hidden>
          <path d={`M${pct(a.x)} ${pct(a.y)} L${pct(d.x)} ${pct(d.y)}`} fill="none" stroke={ROUTE_REMAINING} strokeWidth={0.9} strokeDasharray="1.6 1.2" strokeLinecap="round" />
        </svg>
        <Marker x={a.x} y={a.y}>
          <div className="flex flex-col items-center gap-1">
            <span className="grid size-9 place-items-center rounded-full bg-primary text-on-primary shadow-md ring-2 ring-white">
              <Icon name="restaurant" size={18} />
            </span>
            <span className="whitespace-nowrap rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold text-on-primary shadow">{restaurant.label}</span>
          </div>
        </Marker>
        <Marker x={d.x} y={d.y}>
          <div className="flex flex-col items-center gap-1">
            <span className="grid size-9 place-items-center rounded-full border-2 border-secondary bg-white text-secondary shadow-md">
              <Icon name="home_pin" size={18} />
            </span>
            <span className="max-w-40 truncate whitespace-nowrap rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-on-surface shadow">{destination.label}</span>
          </div>
        </Marker>
        {c && courier && (
          <motion.div className="pointer-events-none absolute inset-0" initial={false} animate={{ x: `${c.x * 100}%`, y: `${c.y * 100}%` }} transition={{ type: "spring", stiffness: 60, damping: 18 }} data-testid="courier-marker">
            <div className="absolute left-0 top-0 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1">
              <span className="relative grid size-12 place-items-center rounded-full bg-secondary-container text-on-secondary-fixed shadow-lg ring-4 ring-white">
                <Icon name="electric_moped" size={22} />
              </span>
              <span className="whitespace-nowrap rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-on-surface shadow">● {courier.label}</span>
            </div>
          </motion.div>
        )}
      </div>
      {notice && (
        <p className="absolute left-3 top-3 z-10 flex max-w-[calc(100%-1.5rem)] items-center gap-1.5 rounded-lg bg-surface-container-lowest/95 px-3 py-2 text-label-md text-on-surface-variant shadow-md">
          <Icon name="info" size={16} className="shrink-0 text-secondary" /> {t(notice)}
        </p>
      )}
      <button
        type="button"
        aria-label={t(zoom > 1.4 ? "Vue d'ensemble" : "Zoomer sur le trajet")}
        onClick={() => setZoom((z) => (z > 1.4 ? 1.15 : 1.7))}
        className="absolute bottom-4 right-4 z-10 grid size-11 place-items-center rounded-full bg-surface-container-lowest text-primary shadow-md hover:bg-surface-container-low"
      >
        <Icon name="my_location" size={22} />
      </button>
    </div>
  );
}

/** Live map for account owners; falls back to the static tile (with a notice) without a key or WebGL. */
export function TrackingMap(props: TrackingMapProps & { children?: ReactNode }) {
  const { children, ...map } = props;
  const [broken, setBroken] = useState(false);
  const webgl = useSyncExternalStore(noopSubscribe, hasWebGL, () => true);
  const live = !!MAPTILER_KEY && webgl && !broken;
  return (
    <div className="relative">
      {live ? (
        <LiveMap {...map} apiKey={MAPTILER_KEY} onUnavailable={() => setBroken(true)} />
      ) : (
        <StaticMap {...map} notice="Carte en direct indisponible sur cet appareil." />
      )}
      {children}
    </div>
  );
}
