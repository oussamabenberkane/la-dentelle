import Link from "next/link";
import type { StorefrontSettingsDTO } from "@/lib/contracts/settings";
import { getT } from "@/lib/i18n/server";
import { telHref } from "@/lib/storefront/phone-links";
import { summarizeHours } from "@/lib/storefront/hours-summary";
import { bookableHours } from "@/lib/contracts/opening-hours";
import { Icon } from "@/components/ui/Icon";

/** Desktop footer. Hidden on mobile. */
export async function SiteFooter({ settings }: { settings: StorefrontSettingsDTO }) {
  const t = await getT();
  const { restaurant } = settings;
  const hours = summarizeHours(bookableHours(settings.hours, settings.weekendOrdering), t);
  return (
    <footer id="a-propos" className="hidden w-full bg-primary-deep text-on-primary md:block">
      <div className="mx-auto max-w-[1320px] px-6 py-16">
        <div className="mb-12 grid grid-cols-2 gap-10 lg:grid-cols-3">
          <div className="col-span-2 space-y-4 lg:col-span-2">
            <div className="flex items-center gap-3">
              <span className="grid size-8 place-items-center rounded-lg bg-on-primary/10 text-primary-fixed">
                <Icon name="restaurant" size={20} />
              </span>
              <span className="text-headline-sm font-bold uppercase tracking-tight text-on-primary" dir="ltr">
                {restaurant.name}
              </span>
            </div>
            <p className="max-w-sm text-body-md text-on-primary/70">
              {t("L'excellence de la haute gastronomie algérienne réinventée au cœur d'Alger. Produits d'exception du terroir, safran de Tizi Ouzou, huiles d'olive de Kabylie et agneaux confits des hauts plateaux livrés avec un soin méticuleux.")}
            </p>
            <p className="max-w-sm text-body-sm text-on-primary/70">{t(restaurant.address)}</p>
          </div>
          <div>
            <h2 className="mb-4 text-label-lg text-primary-fixed-dim">{t("Horaires")}</h2>
            {hours.length > 0 ? (
              <ul className="space-y-2 text-body-md text-on-primary/85">
                {hours.map((h) => (
                  <li key={h.days} className="flex justify-between gap-3">
                    <span>{h.days}</span>
                    <span className="whitespace-nowrap tabular" dir="ltr">
                      {h.times}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-body-md text-on-primary/70">{t("Horaires communiqués par téléphone.")}</p>
            )}
            <p className="mt-4 text-body-sm text-on-primary/70">
              {t("Salons privés & réceptions sur réservation :")}{" "}
              <a href={telHref(restaurant.conciergePhone ?? restaurant.phone)} dir="ltr" className="font-bold text-on-primary underline-offset-2 hover:underline">
                {restaurant.conciergePhone ?? restaurant.phone}
              </a>
            </p>
          </div>
        </div>
        <div className="flex flex-col items-center justify-between gap-4 border-t border-on-primary/15 pt-8 text-label-md text-on-primary/70 lg:flex-row">
          <p>{t("© 2026 {name} Alger. Tous droits réservés. Maison de Haute Gastronomie Algérienne.", { name: restaurant.name })}</p>
          <div className="flex flex-wrap items-center justify-center gap-6 font-medium">
            <Link className="hover:text-on-primary" href="/menu">
              {t("La carte")}
            </Link>
            <Link className="hover:text-on-primary" href="/suivi">
              {t("Suivre ma commande")}
            </Link>
            <Link className="hover:text-on-primary" href="/confidentialite">
              {t("Confidentialité")}
            </Link>
            <a className="hover:text-on-primary" href={telHref(restaurant.phone)}>
              {t("Nous appeler")}
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
