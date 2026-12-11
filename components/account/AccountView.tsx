"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { authClient } from "@/lib/auth-client";
import type { AddressDTO, CustomerProfileDTO } from "@/lib/contracts/account";
import type { OrderSummaryDTO } from "@/lib/contracts/orders";
import { formatPhoneIntl } from "@/lib/format";
import { useT } from "@/lib/i18n/client";
import { setSession } from "@/lib/store/session";
import { useOnHide } from "@/lib/use-on-hide";
import { Icon } from "@/components/ui/Icon";
import { toast } from "@/components/ui/Toast";
import { ActiveOrderCard, isActive, OrderHistoryRow } from "@/components/orders/OrderParts";
import { AddressesPanel, AddressSheet, PrivacyPanel, ProfileSheet } from "./AccountPanels";

function Section({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section aria-label={title}>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-[17px] font-bold text-on-surface">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

export function AccountView({ profile, orders, isStaff }: { profile: CustomerProfileDTO; orders: OrderSummaryDTO[]; isStaff: boolean }) {
  const t = useT();
  const router = useRouter();
  const [profileOpen, setProfileOpen] = useState(0);
  const [editing, setEditing] = useState<{ address: AddressDTO | null; n: number } | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  useOnHide(() => {
    setProfileOpen(0);
    setEditing(null);
  });

  const active = orders.find(isActive);
  const history = orders.filter((o) => o !== active);
  const fullName = `${profile.firstName} ${profile.lastName}`.trim();
  const openAddress = (address: AddressDTO | null) => setEditing({ address, n: orders.length + (address ? 1 : 0) + Math.random() });

  const signOut = async () => {
    setSigningOut(true);
    try {
      await authClient.signOut();
      setSession({ ready: true, viewer: null });
      router.push("/");
      router.refresh();
    } catch {
      setSigningOut(false);
      toast({ title: "Déconnexion impossible", tone: "error" });
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-7 px-4 pb-10 pt-4 md:py-10">
      <div className="flex items-center gap-4 rounded-2xl border border-outline-variant/60 bg-surface-container-lowest p-4">
        <span className="grid size-14 shrink-0 place-items-center rounded-full bg-primary-container text-[18px] font-bold uppercase text-on-primary">
          {profile.firstName[0]}
          {profile.lastName[0] ?? ""}
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[19px] font-bold text-on-surface" data-testid="profile-name">
            {fullName}
          </h1>
          <p className="truncate text-body-sm text-on-surface-variant" dir="ltr" data-testid="profile-phone">
            {profile.phone ? formatPhoneIntl(profile.phone) : profile.email}
          </p>
        </div>
        <button type="button" aria-label={t("Modifier mes informations")} onClick={() => setProfileOpen(profileOpen + 1)} className="grid size-11 shrink-0 place-items-center rounded-full text-on-surface-variant hover:bg-surface-container">
          <Icon name="edit" size={20} />
        </button>
      </div>

      {isStaff && (
        <Link href="/admin" className="flex h-12 items-center justify-center gap-2 rounded-xl bg-surface-container text-label-lg text-primary hover:bg-surface-container-high">
          <Icon name="storefront" size={20} /> {t("Espace équipe")}
        </Link>
      )}

      {active && (
        <Section title={t("Commande en cours")}>
          <ActiveOrderCard order={active} />
        </Section>
      )}

      {history.length > 0 && (
        <Section
          title={t("Mes commandes")}
          aside={
            <Link href="/compte/commandes" className="flex min-h-8 items-center gap-0.5 text-label-lg text-primary hover:underline">
              {t("Voir tout")} <Icon name="chevron_right" size={18} />
            </Link>
          }
        >
          <ul className="flex flex-col gap-3">
            {history.slice(0, 3).map((o) => (
              <OrderHistoryRow key={o.id} order={o} />
            ))}
          </ul>
        </Section>
      )}

      <Section
        title={t("Mes adresses")}
        aside={
          <button type="button" onClick={() => openAddress(null)} className="flex min-h-8 items-center gap-1 text-label-lg text-primary hover:underline">
            <Icon name="add" size={18} /> {t("Ajouter")}
          </button>
        }
      >
        <AddressesPanel profile={profile} onEdit={openAddress} />
      </Section>

      <Section title={t("Mes données")}>
        <PrivacyPanel />
      </Section>

      <button
        type="button"
        onClick={signOut}
        disabled={signingOut}
        className="flex h-12 items-center justify-center gap-2 rounded-xl bg-surface-container text-label-lg text-on-surface hover:text-error disabled:opacity-60"
      >
        <Icon name="logout" size={20} /> {t("Se déconnecter")}
      </button>

      {/* key resets the form each time the sheet is opened */}
      <ProfileSheet key={`p${profileOpen}`} profile={profile} open={profileOpen > 0} onClose={() => setProfileOpen(0)} />
      {editing && <AddressSheet key={editing.n} profile={profile} address={editing.address} open onClose={() => setEditing(null)} />}
    </div>
  );
}
