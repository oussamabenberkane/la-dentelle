"use client";

import dynamic from "next/dynamic";
import { useEffect, useId, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/Button";
import { inputClasses } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { useOnHide } from "@/lib/use-on-hide";
import { MAPTILER_KEY, reverseGeocode, searchPlaces, type Place } from "./geocoding";

const PickerMap = dynamic(() => import("./PickerMap"), {
  ssr: false,
  loading: () => <div role="status" aria-label="Chargement de la carte" className="absolute inset-0 animate-pulse bg-surface-container-high" />,
});

export interface PickedLocation {
  lat: number;
  lng: number;
  area: string;
  /** "" when the point has no known street: keep what the customer typed. */
  street: string;
}

/**
 * Where to deliver: the device's GPS, an address search, or a tap on the map. All three set the same
 * pin. GPS works even when the map or the search service is unavailable.
 */
export function LocationPicker({ value, onChange, error }: { value: { lat: number; lng: number } | null; onChange: (l: PickedLocation) => void; error?: string }) {
  const id = useId();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Place[] | null>(null);
  const [searchFailed, setSearchFailed] = useState(false);
  const [locating, setLocating] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [mapBroken, setMapBroken] = useState(false);
  /** Drops the answer of a reverse lookup when the pin has moved since. */
  const latest = useRef(0);
  useOnHide(() => {
    setResults(null);
    setLocating(false);
  });

  useEffect(() => {
    const text = query.trim();
    if (!MAPTILER_KEY || text.length < 3) return;
    const abort = new AbortController();
    const timer = setTimeout(() => {
      searchPlaces(text, abort.signal)
        .then((places) => {
          setResults(places);
          setSearchFailed(false);
        })
        .catch(() => {
          if (!abort.signal.aborted) setSearchFailed(true);
        });
    }, 350);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [query]);

  const dropPin = async (point: { lat: number; lng: number }) => {
    const n = ++latest.current;
    setGpsError(null);
    onChange({ ...point, area: "", street: "" });
    const place = await reverseGeocode(point.lat, point.lng);
    if (place && n === latest.current) onChange({ ...point, area: place.area, street: place.street });
  };

  const choose = (p: Place) => {
    latest.current++;
    setQuery("");
    setResults(null);
    setGpsError(null);
    onChange({ lat: p.lat, lng: p.lng, area: p.area, street: p.street });
  };

  const locate = () => {
    if (!navigator.geolocation) return setGpsError("Cet appareil ne donne pas sa position. Cherchez votre adresse ou touchez la carte.");
    setLocating(true);
    setGpsError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        void dropPin({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      },
      (e) => {
        setLocating(false);
        setGpsError(
          e.code === e.PERMISSION_DENIED
            ? "Accès à la position refusé. Autorisez-le dans le navigateur, ou cherchez votre adresse."
            : "Position introuvable pour le moment. Réessayez, ou cherchez votre adresse.",
        );
      },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 30_000 },
    );
  };

  const showResults = query.trim().length >= 3 && (results !== null || searchFailed);

  return (
    <div className="flex flex-col gap-3" role="group" aria-label="Point de livraison">
      {/* `aria-invalid` lets the form focus this control when the pin is missing. */}
      <Button variant="secondary" icon="my_location" loading={locating} onClick={locate} className="min-h-12 w-full" aria-invalid={error ? true : undefined}>
        Utiliser ma position actuelle
      </Button>

      {MAPTILER_KEY && (
        <div>
          <label htmlFor={id} className="sr-only">
            Chercher une adresse
          </label>
          <div className="relative">
            <Icon name="search" size={20} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-outline" />
            <input
              id={id}
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setResults(null);
                setSearchFailed(false);
              }}
              onKeyDown={(e) => {
                // Inside the checkout form: Enter picks the first result, it never places the order.
                if (e.key !== "Enter") return;
                e.preventDefault();
                if (results?.[0]) choose(results[0]);
              }}
              placeholder="Ou cherchez une rue, un quartier…"
              autoComplete="off"
              className={cn(inputClasses, "pl-11")}
            />
          </div>
          {showResults && (
            <div role="status">
              {searchFailed ? (
                <p className="mt-2 text-body-sm text-error">La recherche ne répond pas. Placez le repère sur la carte.</p>
              ) : results?.length === 0 ? (
                <p className="mt-2 text-body-sm text-on-surface-variant">Aucune adresse trouvée. Essayez un autre nom ou touchez la carte.</p>
              ) : (
                <ul aria-label="Résultats" className="mt-2 overflow-hidden rounded-lg border border-outline-variant/40 bg-surface-container-lowest">
                  {results?.map((p) => (
                    <li key={`${p.lat},${p.lng},${p.label}`} className="border-b border-outline-variant/20 last:border-0">
                      <button type="button" onClick={() => choose(p)} className="flex min-h-11 w-full items-start gap-2 px-3 py-2.5 text-left text-body-sm text-on-surface hover:bg-surface-container-low">
                        <Icon name="location_on" size={18} className="mt-px shrink-0 text-primary" />
                        {p.label}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}

      {MAPTILER_KEY && !mapBroken ? (
        <div className={cn("relative h-64 overflow-hidden rounded-xl border bg-surface-container-high", error ? "border-error" : "border-outline-variant/40")}>
          <PickerMap apiKey={MAPTILER_KEY} value={value} onPick={dropPin} onUnavailable={() => setMapBroken(true)} />
        </div>
      ) : (
        <p className="rounded-lg bg-surface-container-low px-3 py-2.5 text-body-sm text-on-surface-variant">Carte indisponible : utilisez votre position actuelle.</p>
      )}

      {gpsError || error ? (
        <p role="alert" className="flex items-start gap-1 text-body-sm text-error">
          <Icon name="error" size={16} className="mt-0.5" />
          <span>{gpsError ?? error}</span>
        </p>
      ) : (
        <p role="status" className="flex items-start gap-1.5 text-body-sm text-on-surface-variant">
          <Icon name={value ? "check_circle" : "info"} size={16} className={cn("mt-0.5", value && "text-primary")} />
          {value ? "Point de livraison enregistré. Déplacez le repère pour l'ajuster." : "Indiquez le point exact où le livreur doit vous retrouver."}
        </p>
      )}
    </div>
  );
}
