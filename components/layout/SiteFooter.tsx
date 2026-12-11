import Image from "next/image";
import Link from "next/link";
import type { StorefrontSettingsDTO } from "@/lib/contracts/settings";
import { getT } from "@/lib/i18n/server";
import { telHref } from "@/lib/storefront/phone-links";
import { summarizeHours } from "@/lib/storefront/hours-summary";
import { bookableHours } from "@/lib/contracts/opening-hours";

const INSTAGRAM = "https://www.instagram.com/la_dentelle_restaurant/";

/** Desktop footer: who, where, when, how to reach us. Hidden on mobile. */
export async function SiteFooter({ settings }: { settings: StorefrontSettingsDTO }) {
  const t = await getT();
  const { restaurant } = settings;
  const hours = summarizeHours(bookableHours(settings.hours, settings.weekendOrdering), t);
  return (
    <footer className="hidden w-full bg-primary-deep text-on-primary md:block">
      <div className="mx-auto flex max-w-[1200px] flex-wrap items-start justify-between gap-8 px-6 py-10">
        <div className="flex items-center gap-3">
          <Image src="/images/logo.png" alt="" width={56} height={56} className="size-14 rounded-full" />
          <div className="text-body-md">
            <p className="font-bold" dir="ltr">
              {restaurant.name}
            </p>
            <p className="text-on-primary/75">{t(restaurant.address)}</p>
          </div>
        </div>
        {hours.length > 0 && (
          <ul className="space-y-1 text-body-md text-on-primary/85">
            {hours.map((h) => (
              <li key={h.days} className="flex justify-between gap-6">
                <span>{h.days}</span>
                <span className="whitespace-nowrap tabular" dir="ltr">
                  {h.times}
                </span>
              </li>
            ))}
          </ul>
        )}
        <ul className="space-y-1 text-body-md">
          <li>
            <a className="hover:underline" href={telHref(restaurant.phone)} dir="ltr">
              {restaurant.phone}
            </a>
          </li>
          <li>
            <a className="hover:underline" href={INSTAGRAM} target="_blank" rel="noreferrer">
              Instagram
            </a>
          </li>
          <li>
            <Link className="hover:underline" href="/confidentialite">
              {t("Confidentialité")}
            </Link>
          </li>
        </ul>
      </div>
    </footer>
  );
}
