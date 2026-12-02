"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import type { CatalogueDTO } from "@/lib/contracts/catalogue";
import type { HomeContentDTO } from "@/lib/contracts/content";
import type { RestaurantInfoDTO } from "@/lib/contracts/settings";
import { telHref, whatsappHref } from "@/lib/storefront/phone-links";
import { useSession } from "@/lib/store/session";
import { Icon } from "@/components/ui/Icon";
import { CompactCard } from "@/components/product/ProductCard";

function Greeting() {
  const { ready, viewer } = useSession();
  return (
    <div className="mb-4 flex items-center justify-between">
      <div className="flex min-w-0 items-center gap-2">
        <div className="relative size-12 shrink-0 overflow-hidden rounded-full bg-surface-container shadow-sm">
          <span className={cn("grid size-full place-items-center text-label-lg font-bold uppercase", viewer ? "bg-primary-container text-on-primary" : "bg-surface-container-high text-primary", !ready && "animate-pulse")}>
            {viewer ? (viewer.firstName[0] ?? "?") : ready ? <Icon name="person" /> : null}
          </span>
          <span className="absolute bottom-0 right-0 size-3 rounded-full bg-secondary ring-2 ring-surface" />
        </div>
        <div className="flex min-w-0 flex-col">
          <span className="text-label-md text-on-surface-variant">Sabah El Kheir</span>
          {!ready ? (
            <span aria-hidden className="mt-0.5 h-6 w-28 animate-pulse rounded-md bg-surface-container-high" />
          ) : viewer ? (
            <span className="truncate text-headline-sm font-bold tracking-tight text-primary" data-testid="greeting-name">
              {viewer.firstName}
            </span>
          ) : (
            <Link href="/connexion" className="-my-2 inline-block py-2 text-headline-sm font-bold tracking-tight text-primary underline-offset-4 hover:underline">
              Se connecter
            </Link>
          )}
        </div>
      </div>
      <Link
        href="/menu"
        aria-label="Filtrer la carte"
        className="grid size-10 place-items-center rounded-full bg-surface-container-lowest text-primary shadow-sm active:scale-95"
      >
        <Icon name="tune" size={20} />
      </Link>
    </div>
  );
}

/** Mobile home (home-page-mobile). Hero card, chips and picks all follow the back-office content. */
export function MobileHome({ content, catalogue, restaurant, banner }: { content: HomeContentDTO; catalogue: CatalogueDTO; restaurant: RestaurantInfoDTO; banner?: ReactNode }) {
  const router = useRouter();
  const [q, setQ] = useState("");

  const bySlug = new Map(catalogue.products.map((p) => [p.slug, p]));
  const hero = content.heroSlides.find((s) => s.active) ?? null;
  const sections = content.sections.filter((s) => s.active);
  const picks = sections.find((s) => s.key === "plats-signatures") ?? sections[0] ?? null;
  const signatures = (picks?.productSlugs ?? []).flatMap((slug) => bySlug.get(slug) ?? []).slice(0, 4);
  const chips = catalogue.categories.slice(0, 6).map((c) => ({
    ...c,
    image: catalogue.products.find((p) => p.category === c.id && p.images[0])?.images[0] ?? null,
  }));
  const venue = restaurant.conciergePhone ?? restaurant.phone;

  return (
    <div className="flex flex-col px-4 pt-2 xs:px-margin md:hidden">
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
          <span className="sr-only">Rechercher un plat</span>
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Rechercher un plat, rechta, matlouh..."
            className="h-full w-full bg-transparent text-body-md text-on-surface outline-none placeholder:text-outline"
          />
        </label>
      </form>

      {banner}

      {hero && (
        <div className="relative mb-4 overflow-hidden rounded-3xl bg-primary p-4 text-on-primary shadow-[0_12px_28px_-6px_rgba(0,68,61,0.28)]">
          <div aria-hidden className="pointer-events-none absolute -right-12 -top-12 size-48 rounded-full bg-primary-container/30 blur-2xl" />
          <div className="relative z-10 flex items-center justify-between gap-2">
            <div className="flex min-w-0 flex-1 flex-col pr-1">
              <div className="mb-1.5 flex items-center gap-1.5">
                {hero.badge.icon && <Icon name={hero.badge.icon} size={18} className="text-secondary-container" />}
                <span className="text-label-sm uppercase tracking-wider text-secondary-container">{hero.badge.label}</span>
              </div>
              <h2 className="mb-1 line-clamp-3 text-headline-sm font-bold leading-tight">{hero.title}</h2>
              <p className="mb-4 line-clamp-2 text-body-sm text-primary-fixed-dim">{hero.text}</p>
              <Link
                href={hero.cta.href}
                className="inline-flex h-10 w-fit max-w-full items-center gap-1 rounded-full bg-surface-container-lowest px-4 text-label-lg text-primary shadow-sm active:scale-95"
              >
                <span className="truncate">{hero.cta.label}</span> <Icon name="arrow_forward" size={16} />
              </Link>
            </div>
            <div className="relative size-28 shrink-0 rounded-full bg-gradient-to-tr from-secondary/50 via-primary-fixed-dim/30 to-secondary-container p-1 shadow-md">
              <div className="relative size-full overflow-hidden rounded-full">
                <Image src={hero.image} alt={hero.alt} fill sizes="112px" className="object-cover" loading="eager" />
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="no-scrollbar -mx-4 mb-4 flex items-center gap-2 overflow-x-auto px-4 xs:-mx-margin xs:px-margin">
        <Link href="/menu" className="flex h-11 shrink-0 items-center gap-1 rounded-full bg-primary px-4 text-on-primary shadow-sm active:scale-95">
          <span className="grid size-6 place-items-center rounded-full bg-white/20">
            <Icon name="restaurant" size={16} className="text-secondary-fixed" />
          </span>
          <span className="text-label-lg font-bold">Tous</span>
        </Link>
        {chips.map((c) => (
          <Link
            key={c.id}
            href={`/menu?categorie=${c.id}`}
            className="flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-surface-container-lowest pl-2.5 pr-4 text-on-surface shadow-[0_2px_10px_rgba(0,0,0,0.03)] active:scale-95"
          >
            <span className="relative grid size-6 shrink-0 place-items-center overflow-hidden rounded-full bg-surface-container text-primary">
              {c.image ? <Image src={c.image} alt="" fill sizes="24px" className="object-cover" /> : <Icon name={c.icon} size={15} />}
            </span>
            <span className="text-label-lg">{c.short}</span>
          </Link>
        ))}
      </div>

      <Link
        href="/menu"
        className="mb-6 flex h-12 w-full items-center justify-center gap-1 rounded-full bg-on-surface text-label-lg text-surface-container-lowest shadow-md active:scale-[0.98]"
      >
        Explorer toute la Carte <Icon name="arrow_forward_ios" size={16} />
      </Link>

      {signatures.length > 0 && (
        <>
          <div className="mb-2 flex items-end justify-between gap-2">
            <div className="flex min-w-0 flex-col">
              <h2 className="text-headline-sm font-bold text-primary">{picks?.title ?? "Nos Signatures du Terroir"}</h2>
              {picks?.text && <span className="line-clamp-2 text-body-sm text-on-surface-variant">{picks.text}</span>}
            </div>
            <Link href="/menu" className="-my-2 flex shrink-0 items-center py-3 text-label-md font-bold text-secondary">
              Voir tout <Icon name="chevron_right" size={16} />
            </Link>
          </div>
          <div className="mb-6 grid grid-cols-2 gap-2">
            {signatures.map((p, i) => (
              <CompactCard key={p.slug} product={p} priority={i < 2} />
            ))}
          </div>
        </>
      )}

      <div className="flex items-center gap-3 rounded-3xl bg-secondary-fixed/40 p-4 shadow-sm">
        <span className="grid size-12 shrink-0 place-items-center rounded-full bg-secondary text-on-secondary shadow-sm">
          <Icon name="table_restaurant" />
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="text-label-lg font-bold text-on-surface">Réserver un Salon Privé</span>
          <span className="text-body-sm text-on-surface-variant">Pour vos dîners d&apos;exception : appelez-nous.</span>
        </div>
        <div className="flex shrink-0 flex-col gap-1.5">
          <a
            href={telHref(venue)}
            aria-label={`Appeler le restaurant au ${venue}`}
            className="grid h-9 place-items-center rounded-full bg-primary px-4 text-label-md font-semibold text-on-primary active:scale-95"
          >
            Appeler
          </a>
          {restaurant.whatsapp && (
            <a
              href={whatsappHref(restaurant.whatsapp)}
              target="_blank"
              rel="noreferrer"
              aria-label="Écrire au restaurant sur WhatsApp"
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
