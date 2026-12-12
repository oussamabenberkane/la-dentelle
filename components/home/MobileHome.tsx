"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { cn } from "@/lib/cn";
import type { CatalogueDTO } from "@/lib/contracts/catalogue";
import type { HomeContentDTO } from "@/lib/contracts/content";
import type { RestaurantInfoDTO } from "@/lib/contracts/settings";
import { useT } from "@/lib/i18n/client";
import { homeSectionMenuHref } from "@/lib/storefront/home-section-link";
import { telHref, whatsappHref } from "@/lib/storefront/phone-links";
import { useSession } from "@/lib/store/session";
import { Icon } from "@/components/ui/Icon";
import { ProductCarousel } from "./ProductCarousel";

function Greeting() {
  const t = useT();
  const { ready, viewer } = useSession();
  return (
    <div className="mb-4 flex items-center justify-between">
      <div className="flex min-w-0 items-center gap-2">
        <div className="relative size-12 shrink-0 overflow-hidden rounded-full bg-surface-container shadow-sm">
          <span className={cn("grid size-full place-items-center text-label-lg font-bold uppercase", viewer ? "bg-primary-container text-on-primary" : "bg-surface-container-high text-primary", !ready && "animate-pulse")}>
            {viewer ? (viewer.firstName[0] ?? "?") : ready ? <Icon name="person" /> : null}
          </span>
          <span className="absolute bottom-0 end-0 size-3 rounded-full bg-secondary ring-2 ring-surface" />
        </div>
        <div className="flex min-w-0 flex-col">
          <span className="text-label-md text-on-surface-variant">{t("Sabah El Kheir")}</span>
          {!ready ? (
            <span aria-hidden className="mt-0.5 h-6 w-28 animate-pulse rounded-md bg-surface-container-high" />
          ) : viewer ? (
            <span className="truncate text-headline-sm font-bold tracking-tight text-primary" data-testid="greeting-name">
              {viewer.firstName}
            </span>
          ) : (
            <Link href="/connexion" className="-my-2 inline-block py-2 text-headline-sm font-bold tracking-tight text-primary underline-offset-4 hover:underline">
              {t("Se connecter")}
            </Link>
          )}
        </div>
      </div>
      <Link href="/menu" aria-label={t("Filtrer la carte")} className="grid size-10 place-items-center rounded-full bg-surface-container-lowest text-primary shadow-sm active:scale-95">
        <Icon name="tune" size={20} />
      </Link>
    </div>
  );
}

/** Mobile home, below the hero. Chips and picks follow the back-office content. */
export function MobileHome({ content, catalogue, restaurant }: { content: HomeContentDTO; catalogue: CatalogueDTO; restaurant: RestaurantInfoDTO }) {
  const t = useT();
  const router = useRouter();
  const [q, setQ] = useState("");

  const bySlug = new Map(catalogue.products.map((p) => [p.slug, p]));
  const sections = content.sections.filter((s) => s.active);
  const rows = sections
    .map((s) => ({ ...s, products: s.productSlugs.flatMap((slug) => bySlug.get(slug) ?? []) }))
    .filter((s) => s.products.length > 0);
  const chips = catalogue.categories.slice(0, 6).map((c) => ({
    ...c,
    image: catalogue.products.find((p) => p.category === c.id && p.images[0])?.images[0] ?? null,
  }));
  const venue = restaurant.conciergePhone ?? restaurant.phone;

  return (
    <div className="flex flex-col px-4 pb-4 pt-6 xs:px-margin md:hidden">
      <Greeting />

      <form
        role="search"
        className="mb-4"
        onSubmit={(e) => {
          e.preventDefault();
          router.push(q.trim() ? `/menu?q=${encodeURIComponent(q.trim())}` : "/menu");
        }}
      >
        <label className="flex h-12 w-full items-center gap-2 rounded-full bg-surface-container-lowest px-4 shadow-card transition-shadow focus-within:shadow-md">
          <Icon name="search" size={22} className="text-outline" />
          <span className="sr-only">{t("Rechercher un plat")}</span>
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t("Rechercher un plat, rechta, matlouh...")}
            className="h-full w-full bg-transparent text-body-md text-on-surface outline-none placeholder:text-outline"
          />
        </label>
      </form>

      <div className="no-scrollbar -mx-4 mb-4 flex items-center gap-2 overflow-x-auto px-4 xs:-mx-margin xs:px-margin">
        <Link href="/menu" className="flex h-11 shrink-0 items-center gap-1 rounded-full bg-primary px-4 text-on-primary shadow-sm active:scale-95">
          <span className="grid size-6 place-items-center rounded-full bg-white/20">
            <Icon name="restaurant" size={16} className="text-secondary-fixed" />
          </span>
          <span className="text-label-lg font-bold">{t("Tous")}</span>
        </Link>
        {chips.map((c) => (
          <Link
            key={c.id}
            href={`/menu?categorie=${c.id}`}
            className="flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-surface-container-lowest ps-2.5 pe-4 text-on-surface shadow-[0_2px_10px_rgba(0,0,0,0.03)] active:scale-95"
          >
            <span className="relative grid size-6 shrink-0 place-items-center overflow-hidden rounded-full bg-surface-container text-primary">
              {c.image ? <Image src={c.image} alt="" fill sizes="24px" className="object-cover" /> : <Icon name={c.icon} size={15} />}
            </span>
            <span className="text-label-lg">{c.short}</span>
          </Link>
        ))}
      </div>

      <Link href="/menu" className="mb-6 flex h-12 w-full items-center justify-center gap-1 rounded-full bg-on-surface text-label-lg text-surface-container-lowest shadow-md active:scale-[0.98]">
        {t("Explorer toute la Carte")} <Icon name="arrow_forward_ios" size={16} className="icon-directional" />
      </Link>

      {rows.map((s, si) => (
        <section key={s.key} aria-labelledby={`m-${s.key}-title`} className="mb-6">
          <ProductCarousel
            compact
            label={s.title}
            priority={si === 0}
            // TEMP (preview): each dish shown twice so the rows scroll, as on desktop.
            products={[...s.products, ...s.products]}
            header={
              <div className="flex min-w-0 flex-1 flex-col">
                <h2 id={`m-${s.key}-title`} className="text-headline-sm font-bold text-primary">
                  {s.title}
                </h2>
                <div className="flex items-center justify-between gap-2">
                  {s.text && <span className="line-clamp-1 min-w-0 text-body-sm text-on-surface-variant">{s.text}</span>}
                  <Link href={homeSectionMenuHref(s, s.products, catalogue.categories)} className="-my-2 flex shrink-0 items-center py-3 text-label-md font-bold text-secondary">
                    {t("Voir tout")} <Icon name="chevron_right" size={16} className="icon-directional" />
                  </Link>
                </div>
              </div>
            }
          />
        </section>
      ))}

      <div className="flex items-center gap-3 rounded-3xl bg-secondary-fixed/40 p-4 shadow-sm">
        <span className="grid size-12 shrink-0 place-items-center rounded-full bg-secondary text-on-secondary shadow-sm">
          <Icon name="table_restaurant" />
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="text-label-lg font-bold text-on-surface">{t("Réserver un Salon Privé")}</span>
          <span className="text-body-sm text-on-surface-variant">{t("Pour vos dîners d'exception : appelez-nous.")}</span>
        </div>
        <div className="flex shrink-0 flex-col gap-1.5">
          <a href={telHref(venue)} aria-label={t("Appeler le restaurant au {phone}", { phone: venue })} className="grid h-9 place-items-center rounded-full bg-primary px-4 text-label-md font-semibold text-on-primary active:scale-95">
            {t("Appeler")}
          </a>
          {restaurant.whatsapp && (
            <a
              href={whatsappHref(restaurant.whatsapp)}
              target="_blank"
              rel="noreferrer"
              aria-label={t("Écrire au restaurant sur WhatsApp")}
              className="grid h-9 place-items-center rounded-full bg-surface-container-lowest px-4 text-label-md font-semibold text-primary shadow-sm active:scale-95"
            >
              WhatsApp
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
