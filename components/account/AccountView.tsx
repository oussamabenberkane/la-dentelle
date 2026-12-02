"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/cn";
import type { AddressDTO, CustomerProfileDTO } from "@/lib/contracts/account";
import type { OrderSummaryDTO } from "@/lib/contracts/orders";
import type { PromoDTO } from "@/lib/contracts/promos";
import type { ZoneDTO } from "@/lib/contracts/settings";
import { formatPhoneIntl, formatPrice } from "@/lib/format";
import { telHref, whatsappHref } from "@/lib/storefront/phone-links";
import { useFavorites } from "@/lib/store/hooks";
import { setSession } from "@/lib/store/session";
import { useOnHide } from "@/lib/use-on-hide";
import { Icon } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { toast } from "@/components/ui/Toast";
import { AddToCartButton } from "@/components/product/ProductActions";
import { ProductImage } from "@/components/product/ProductImage";
import { ActiveOrderCard, ActiveOrderHero, isActive, OrderHistoryRow } from "@/components/orders/OrderParts";
import { useStorefront } from "@/components/providers/StorefrontProvider";
import { AddressesPanel, AddressSheet, CHANGE_LABELS, PaymentPanel, PrivacyPanel, ProfileSheet, PromosPanel } from "./AccountPanels";

function Avatar({ profile, size = 64 }: { profile: CustomerProfileDTO; size?: number }) {
  return (
    <span className="grid shrink-0 place-items-center rounded-full bg-primary-container text-headline-sm font-bold uppercase text-on-primary" style={{ width: size, height: size }}>
      {profile.firstName[0]}
      {profile.lastName[0] ?? ""}
    </span>
  );
}

function Card({ title, icon, aside, children, className }: { title: string; icon: string; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-2xl bg-surface-container-lowest p-5 shadow-card md:p-6", className)} aria-label={title}>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-headline-sm font-semibold text-primary">
          <Icon name={icon} /> {title}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

function Favorites({ compact }: { compact?: boolean }) {
  const slugs = useFavorites();
  const { products } = useStorefront();
  const list = slugs.flatMap((s) => products.find((p) => p.slug === s) ?? []);
  if (list.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-outline-variant bg-surface-container-lowest p-6 text-center text-body-sm text-on-surface-variant">
        Épinglez vos plats préférés avec le <Icon name="favorite" size={16} className="align-text-bottom text-error" /> pour les retrouver ici.
        <Link href="/menu" className="mt-2 block min-h-9 font-bold text-primary">
          Parcourir la carte
        </Link>
      </div>
    );
  }
  return (
    <div className={cn("grid gap-3", compact ? "grid-cols-2" : "grid-cols-2 lg:grid-cols-3")}>
      {list.slice(0, 6).map((p) => (
        <div key={p.slug} className="overflow-hidden rounded-xl bg-surface-container-lowest shadow-card">
          <Link href={`/menu/${p.slug}`} className="relative block aspect-[16/10]">
            <ProductImage product={p} sizes="240px" />
            <span className="absolute right-2 top-2 rounded-full bg-surface-container-lowest/90 px-2 py-0.5 text-[10px] font-bold text-primary">{formatPrice(p.price)}</span>
          </Link>
          <div className="p-3">
            <p className="mb-2 truncate text-label-lg text-on-surface">{p.shortName}</p>
            <AddToCartButton product={p} size="xs" icon="add_shopping_cart" label="Commander" className="w-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

function ConciergeCard({ venue, whatsapp }: { venue: string; whatsapp: string | null }) {
  return (
    <section className="relative overflow-hidden rounded-2xl bg-primary p-6 text-on-primary shadow-float">
      <span aria-hidden className="absolute -bottom-10 -right-10 size-40 rounded-full border-[14px] border-white/5" />
      <p className="flex items-center gap-2 text-label-sm uppercase tracking-wider text-secondary-container">
        <Icon name="workspace_premium" size={18} /> Conciergerie
      </p>
      <h2 className="mt-2 text-headline-sm font-bold">Salons Privés &amp; Réceptions</h2>
      <p className="mt-2 text-body-sm text-primary-fixed-dim">Notre salon mauresque est privatisable à Hydra. Appelez-nous : le maître d&apos;hôtel organise votre réception sur mesure.</p>
      <a href={telHref(venue)} className="mt-4 flex min-h-12 items-center justify-between rounded-xl bg-white/10 px-4 py-3 text-label-lg hover:bg-white/15">
        <span className="flex items-center gap-2">
          <Icon name="support_agent" size={20} /> {venue}
        </span>
        <span className="rounded bg-secondary-container px-1.5 py-0.5 text-[10px] font-bold text-on-secondary-fixed">Appeler</span>
      </a>
      {whatsapp && (
        <a href={whatsappHref(whatsapp)} target="_blank" rel="noreferrer" className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-secondary-container text-label-lg font-bold text-on-secondary-fixed hover:bg-secondary-fixed">
          <Icon name="chat" size={20} /> Écrire sur WhatsApp
        </a>
      )}
    </section>
  );
}

export function AccountView({ profile, orders, promos, zones, isStaff }: { profile: CustomerProfileDTO; orders: OrderSummaryDTO[]; promos: PromoDTO[]; zones: ZoneDTO[]; isStaff: boolean }) {
  const router = useRouter();
  const { restaurant } = useStorefront();
  const [profileOpen, setProfileOpen] = useState(0);
  const [editing, setEditing] = useState<{ address: AddressDTO | null; n: number } | null>(null);
  const [panel, setPanel] = useState<null | "addresses" | "payment" | "promos" | "privacy">(null);
  const [signingOut, setSigningOut] = useState(false);
  useOnHide(() => {
    setProfileOpen(0);
    setEditing(null);
    setPanel(null);
  });

  const active = orders.find(isActive);
  const history = orders.filter((o) => o !== active);
  const fullName = `${profile.firstName} ${profile.lastName}`.trim();
  const venue = restaurant?.conciergePhone ?? restaurant?.phone ?? null;
  const openAddress = (address: AddressDTO | null) => setEditing({ address, n: orders.length + (address ? 1 : 0) + Math.random() });
  const usablePromos = promos.filter((p) => p.usable).length;

  const signOut = async () => {
    setSigningOut(true);
    try {
      await authClient.signOut();
      setSession({ ready: true, viewer: null, favorites: [] });
      toast({ title: "À bientôt !", description: "Vous êtes déconnecté.", tone: "info", icon: "logout" });
      router.push("/");
      router.refresh();
    } catch {
      setSigningOut(false);
      toast({ title: "Déconnexion impossible", description: "Vérifiez votre réseau puis réessayez.", tone: "error" });
    }
  };

  return (
    <>
      {/* =============================================== Desktop (orders-desktop) */}
      <div className="hidden md:block">
        <div className="bg-gradient-to-br from-surface via-surface to-secondary-fixed/30 pb-10 pt-6">
          <div className="mx-auto max-w-[1280px] px-6">
            <div className="mb-6 flex items-center justify-between">
              <nav aria-label="Fil d'Ariane" className="flex items-center gap-1 text-label-md text-on-surface-variant">
                <Link href="/" className="hover:text-primary">
                  Accueil
                </Link>
                <Icon name="chevron_right" size={16} />
                <span className="font-bold text-on-surface">Mon espace</span>
              </nav>
              {isStaff && (
                <Link href="/admin" className="flex items-center gap-2 rounded-full bg-surface-container-lowest px-3 py-1.5 text-label-md font-bold text-primary shadow-sm hover:bg-surface-container-low">
                  <Icon name="storefront" size={16} /> Espace équipe
                </Link>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-6 rounded-2xl bg-surface-container-lowest p-6 shadow-card lg:p-8">
              <div className="flex items-center gap-6">
                <Avatar profile={profile} size={72} />
                <div>
                  <h1 className="text-headline-md font-semibold text-on-surface" data-testid="profile-name">
                    {fullName}
                  </h1>
                  <p className="mt-1 text-body-sm text-on-surface-variant">Client depuis {new Date(profile.memberSince).getUTCFullYear()}</p>
                  <p className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1 text-body-sm text-on-surface">
                    {profile.phone && (
                      <span className="flex items-center gap-1.5 whitespace-nowrap" data-testid="profile-phone">
                        <Icon name="phone_iphone" size={16} /> {formatPhoneIntl(profile.phone)}
                      </span>
                    )}
                    <span className="flex items-center gap-1.5">
                      <Icon name="mail" size={16} /> {profile.email}
                    </span>
                    <button type="button" onClick={() => setProfileOpen(profileOpen + 1)} className="flex min-h-8 items-center gap-1 font-bold text-primary hover:underline">
                      <Icon name="edit" size={16} /> Modifier mes informations
                    </button>
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="mx-auto grid max-w-[1280px] grid-cols-1 gap-8 px-6 pb-16 lg:grid-cols-12">
          <div className="flex flex-col gap-8 lg:col-span-7">
            {active && (
              <section aria-label="Commande en cours">
                <h2 className="mb-3 flex items-center gap-2 text-headline-sm font-semibold text-primary">
                  <span className="size-2 rounded-full bg-tertiary-container" /> Commande en cours
                </h2>
                <ActiveOrderCard order={active} />
              </section>
            )}
            <section aria-label="Historique des commandes">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-headline-sm font-semibold text-primary">Historique des Commandes</h2>
                <Link href="/compte/commandes" className="flex min-h-8 items-center gap-1 text-label-md text-on-surface hover:text-primary">
                  Tout afficher ({orders.length}) <Icon name="arrow_forward" size={16} />
                </Link>
              </div>
              {history.length ? (
                <ul className="flex flex-col gap-3">
                  {history.slice(0, 3).map((o) => (
                    <OrderHistoryRow key={o.id} order={o} />
                  ))}
                </ul>
              ) : (
                <p className="rounded-2xl bg-surface-container-lowest p-6 text-body-sm text-on-surface-variant shadow-card">
                  Aucune commande passée pour le moment.{" "}
                  <Link href="/menu" className="font-bold text-primary hover:underline">
                    Découvrir la carte
                  </Link>
                </p>
              )}
            </section>
            <section aria-label="Vos créations favorites">
              <h2 className="mb-3 text-headline-sm font-semibold text-primary">Vos Créations Favorites</h2>
              <Favorites />
            </section>
          </div>

          <div className="flex flex-col gap-6 lg:col-span-5">
            {venue && <ConciergeCard venue={venue} whatsapp={restaurant?.whatsapp ?? null} />}
            <Card
              title="Mes codes promo"
              icon="redeem"
              aside={usablePromos > 0 ? <span className="text-[10px] font-bold uppercase text-secondary">{usablePromos} disponible{usablePromos > 1 ? "s" : ""}</span> : undefined}
            >
              <PromosPanel promos={promos} />
            </Card>
            <Card
              title="Adresses Enregistrées"
              icon="location_on"
              aside={
                <button type="button" onClick={() => openAddress(null)} className="flex min-h-8 items-center gap-1 text-label-md text-primary hover:underline">
                  <Icon name="add" size={16} /> Ajouter
                </button>
              }
            >
              <AddressesPanel profile={profile} onEdit={openAddress} />
            </Card>
            <Card title="Modes de Règlement" icon="payments" aside={<span className="text-[10px] font-bold uppercase text-on-surface-variant">Dinar Algérien (DA)</span>}>
              <PaymentPanel profile={profile} />
            </Card>
            <Card title="Confidentialité" icon="security">
              <PrivacyPanel />
            </Card>
            <button
              type="button"
              onClick={signOut}
              disabled={signingOut}
              className="flex h-12 items-center justify-center gap-2 rounded-xl bg-surface-container text-label-lg text-on-surface-variant hover:bg-surface-container-high hover:text-error disabled:opacity-60"
            >
              <Icon name="logout" size={20} /> Se déconnecter
            </button>
          </div>
        </div>
      </div>

      {/* =============================================== Mobile (profile-mobile) */}
      <div className="flex flex-col gap-5 px-4 pt-2 xs:px-margin md:hidden">
        <div>
          <h1 className="text-headline-sm font-bold text-primary">Mon Espace Gourmet</h1>
        </div>

        <div className="rounded-3xl bg-gradient-to-br from-surface-container-lowest from-60% to-secondary-fixed/30 p-5 shadow-card">
          <div className="flex items-start gap-4">
            <Avatar profile={profile} size={68} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-headline-sm font-bold text-on-surface" data-testid="profile-name-mobile">
                {fullName}
              </p>
              <p className="text-body-sm text-on-surface-variant">{profile.phone ? <span className="whitespace-nowrap">{formatPhoneIntl(profile.phone)}</span> : profile.email}</p>
              <p className="mt-1 text-label-sm uppercase text-secondary">Client depuis {new Date(profile.memberSince).getUTCFullYear()}</p>
            </div>
            <button type="button" aria-label="Modifier mes informations" onClick={() => setProfileOpen(profileOpen + 1)} className="grid size-11 place-items-center rounded-full text-outline hover:bg-surface-container hover:text-primary">
              <Icon name="edit" size={20} />
            </button>
          </div>
        </div>

        {active && <ActiveOrderHero order={active} />}

        <div>
          <p className="mb-2 px-1 text-label-sm uppercase tracking-wider text-secondary">Services personnels</p>
          <ul className="overflow-hidden rounded-3xl bg-surface-container-lowest shadow-card">
            {(
              [
                { icon: "location_on", title: "Mes Adresses à Alger", text: [...new Set(profile.addresses.map((a) => a.zoneName.split(" / ")[0]))].join(", ") || "Aucune adresse", badge: `${profile.addresses.length} lieu${profile.addresses.length > 1 ? "x" : ""}`, onClick: () => setPanel("addresses") },
                { icon: "receipt_long", title: "Historique des Commandes", text: `${orders.length} commande${orders.length > 1 ? "s" : ""}`, href: "/compte/commandes" },
                { icon: "redeem", title: "Mes codes promo", text: usablePromos ? `${usablePromos} code${usablePromos > 1 ? "s" : ""} disponible${usablePromos > 1 ? "s" : ""}` : "Aucun code disponible", onClick: () => setPanel("promos") },
                { icon: "payments", title: "Paiement en Espèces", text: `Préférence : ${CHANGE_LABELS[profile.changePreference]}`, onClick: () => setPanel("payment") },
                { icon: "security", title: "Confidentialité", text: "Exporter ou supprimer mes données", onClick: () => setPanel("privacy") },
                ...(venue ? [{ icon: "concierge", title: "Conciergerie Privée", text: `${venue} · salons privés`, href: telHref(venue) }] : []),
                ...(isStaff ? [{ icon: "storefront", title: "Espace équipe", text: "Commandes, carte, réglages", href: "/admin" }] : []),
              ] as { icon: string; title: string; text: string; badge?: string; href?: string; onClick?: () => void }[]
            ).map((item, i) => {
              const content = (
                <>
                  <span className="grid size-12 shrink-0 place-items-center rounded-full bg-surface-container text-primary">
                    <Icon name={item.icon} />
                  </span>
                  <span className="min-w-0 flex-1 text-left">
                    <span className="block truncate text-label-lg text-on-surface">{item.title}</span>
                    <span className="block truncate text-body-sm text-on-surface-variant">{item.text}</span>
                  </span>
                  {item.badge && <span className="shrink-0 rounded-full bg-secondary-fixed/60 px-2 py-0.5 text-[10px] font-bold text-on-secondary-fixed-variant">{item.badge}</span>}
                  <Icon name="chevron_right" className="shrink-0 text-outline-variant" />
                </>
              );
              const cls = cn("flex w-full items-center gap-3 px-4 py-4 transition-colors hover:bg-surface-container-low", i % 2 === 1 && "bg-surface-container-low/50");
              return (
                <li key={item.title}>
                  {item.href ? (
                    <Link href={item.href} className={cls}>
                      {content}
                    </Link>
                  ) : (
                    <button type="button" onClick={item.onClick} className={cls}>
                      {content}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </div>

        <section aria-label="Vos créations favorites">
          <h2 className="mb-2 px-1 text-label-sm uppercase tracking-wider text-secondary">Vos créations favorites</h2>
          <Favorites compact />
        </section>

        <div className="flex flex-col items-center gap-2">
          <button type="button" onClick={signOut} disabled={signingOut} className="flex h-12 items-center gap-2 rounded-full bg-surface-container-high px-6 text-label-lg text-on-surface hover:text-error disabled:opacity-60">
            <Icon name="logout" size={20} /> Se déconnecter de ce profil
          </button>
          <Link href="/confidentialite" className="-my-1 py-3 text-label-md text-on-surface-variant hover:text-primary">
            Politique de confidentialité
          </Link>
        </div>

        <Sheet open={panel === "addresses"} onClose={() => setPanel(null)} title="Mes adresses à Alger">
          <div className="pb-4">
            <AddressesPanel
              profile={profile}
              onEdit={(a) => {
                setPanel(null);
                openAddress(a);
              }}
            />
            <button
              type="button"
              onClick={() => {
                setPanel(null);
                openAddress(null);
              }}
              className="mt-3 flex min-h-12 w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-outline-variant py-3 text-label-lg text-primary"
            >
              <Icon name="add" size={18} /> Ajouter une adresse
            </button>
          </div>
        </Sheet>
        <Sheet open={panel === "promos"} onClose={() => setPanel(null)} title="Mes codes promo">
          <div className="pb-4">
            <PromosPanel promos={promos} />
          </div>
        </Sheet>
        <Sheet open={panel === "payment"} onClose={() => setPanel(null)} title="Paiement en espèces">
          <div className="pb-4">
            <PaymentPanel profile={profile} />
          </div>
        </Sheet>
        <Sheet open={panel === "privacy"} onClose={() => setPanel(null)} title="Confidentialité">
          <div className="pb-4">
            <PrivacyPanel />
          </div>
        </Sheet>
      </div>

      {/* key resets the form each time the sheet is opened */}
      <ProfileSheet key={`p${profileOpen}`} profile={profile} open={profileOpen > 0} onClose={() => setProfileOpen(0)} />
      {editing && <AddressSheet key={editing.n} profile={profile} zones={zones} address={editing.address} open onClose={() => setEditing(null)} />}
    </>
  );
}
