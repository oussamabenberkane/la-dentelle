"use client";

import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import type { ZoneDTO } from "@/lib/contracts/settings";
import { Icon } from "@/components/ui/Icon";

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Zone aliases from the back office are already normalised the same way (lowercase, no accents, letters and spaces). */
export function findZone(query: string, zones: ZoneDTO[]): ZoneDTO | null {
  const q = norm(query);
  if (q.length < 3) return null;
  return zones.find((z) => [norm(z.name), ...z.aliases.map(norm)].some((w) => w && (q.includes(w) || w.includes(q)))) ?? null;
}

export const etaLabel = (z: Pick<ZoneDTO, "etaMin" | "etaMax">) => (z.etaMin === z.etaMax ? `${z.etaMin} min` : `${z.etaMin}–${z.etaMax} min`);

type Result = { ok: true; name: string; eta: string } | { ok: false; message: string } | null;

/** "Estimez votre heure de dégustation" (home-page-desktop #suivi). */
export function DeliveryEstimator({ zones }: { zones: ZoneDTO[] }) {
  const [value, setValue] = useState("");
  const [result, setResult] = useState<Result>(null);
  const names = zones.map((z) => z.name.split(" / ")[0]);

  return (
    <section id="suivi" className="relative overflow-hidden bg-primary text-on-primary">
      <div aria-hidden className="pointer-events-none absolute -right-24 -top-40 size-[28rem] rounded-full border border-on-primary/10" />
      <div aria-hidden className="pointer-events-none absolute -right-8 -top-24 size-80 rounded-full border border-on-primary/10" />
      <div className="relative mx-auto grid max-w-7xl grid-cols-1 items-center gap-10 px-6 py-20 lg:grid-cols-12 lg:px-8">
        <div className="lg:col-span-6">
          <p className="flex items-center gap-1.5 text-label-lg text-primary-fixed-dim">
            <Icon name="moped" size={18} /> Nos coursiers livrent Alger
          </p>
          <h2 className="mt-3 text-[32px] font-bold leading-tight tracking-[-0.02em] text-balance">Quand votre commande arrivera-t-elle ?</h2>
          <p className="mt-3 max-w-lg text-body-md text-on-primary/75">
            Entrez votre quartier pour connaître le délai de livraison{names.length > 0 ? `. Nous livrons ${names.join(", ")} et environs.` : "."}
          </p>
        </div>
        <form
          className="lg:col-span-6 xl:col-span-5 xl:col-start-8"
          onSubmit={(e) => {
            e.preventDefault();
            if (value.trim().length < 3) return setResult({ ok: false, message: "Saisissez au moins 3 lettres de votre quartier." });
            const z = findZone(value, zones);
            setResult(
              z
                ? { ok: true, name: z.name, eta: etaLabel(z) }
                : {
                    ok: false,
                    message: names.length ? `Cette zone n'est pas encore desservie. Nous livrons ${names.join(", ")}.` : "Cette zone n'est pas encore desservie.",
                  },
            );
          }}
        >
          <div className="flex flex-col items-stretch gap-2.5 sm:flex-row">
            <label htmlFor="estimate-input" className="sr-only">
              Votre quartier ou adresse
            </label>
            <div className="relative flex-1">
              <Icon name="pin_drop" size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-outline" />
              <input
                id="estimate-input"
                value={value}
                onChange={(e) => {
                  setValue(e.target.value);
                  setResult(null);
                }}
                placeholder="Votre quartier, ex. Hydra"
                className="h-12 w-full rounded-xl border-0 bg-surface-container-lowest pl-10 pr-3 text-sm text-on-surface outline-none placeholder:text-outline focus:ring-2 focus:ring-primary-fixed"
              />
            </div>
            <button
              type="submit"
              className="h-12 whitespace-nowrap rounded-xl bg-surface-container-lowest px-6 text-label-lg text-primary transition-[background-color,transform] hover:bg-primary-fixed active:scale-95"
            >
              Vérifier
            </button>
          </div>
          <AnimatePresence mode="wait">
            {result && (
              <motion.p
                key={JSON.stringify(result)}
                role="status"
                data-testid="estimate-result"
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="mt-3 flex items-start gap-2 rounded-xl bg-on-primary/10 px-3 py-2.5 text-body-sm"
              >
                <Icon name={result.ok ? "check_circle" : "info"} size={18} className={result.ok ? "text-primary-fixed" : "text-on-primary/80"} />
                {result.ok ? (
                  <span>
                    Livraison à <strong>{result.name}</strong> estimée en <strong>{result.eta}</strong>.
                  </span>
                ) : (
                  <span>{result.message}</span>
                )}
              </motion.p>
            )}
          </AnimatePresence>
        </form>
      </div>
    </section>
  );
}
