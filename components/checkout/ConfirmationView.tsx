"use client";

import { motion } from "motion/react";
import type { OrderDTO } from "@/lib/contracts/orders";
import { useFormat, useT } from "@/lib/i18n/client";
import { ButtonLink } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { EmptyState } from "@/components/ui/States";

export function ConfirmationView({ order, token }: { order: OrderDTO | null; token: string | null }) {
  const t = useT();
  const { price, time } = useFormat();

  if (!order) {
    return (
      <div className="mx-auto w-full max-w-2xl px-4 py-10">
        <EmptyState icon="receipt_long" title={t("Commande introuvable")} action={<ButtonLink href="/menu">{t("Voir la carte")}</ButtonLink>} />
      </div>
    );
  }

  const guest = order.access === "guest";
  const trackingPath = `/suivi?id=${encodeURIComponent(order.id)}${guest && token ? `&t=${encodeURIComponent(token)}` : ""}`;
  const facts = [
    { label: t("Arrivée estimée"), value: order.etaAt ? time(order.etaAt) : t("À confirmer") },
    { label: t("À payer en espèces"), value: price(order.total) },
    ...(order.handoverCode ? [{ label: t("Code de remise"), value: order.handoverCode }] : []),
  ];

  return (
    <div className="mx-auto w-full max-w-xl px-4 pb-16 pt-8 md:py-14">
      <div className="flex flex-col items-center text-center">
        <motion.span
          initial={{ scale: 0.4, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: "spring", stiffness: 300, damping: 16 }}
          className="mb-4 grid size-16 place-items-center rounded-full bg-primary text-on-primary"
        >
          <Icon name="check" size={36} />
        </motion.span>
        <h1 className="text-[24px] font-bold text-primary md:text-[28px]">{t("Commande envoyée")}</h1>
        <p className="mt-1 text-label-lg text-on-surface-variant" data-testid="order-id" dir="ltr">
          {order.id}
        </p>
      </div>

      <dl className="mt-6 divide-y divide-outline-variant/40 rounded-2xl border border-outline-variant/60 bg-surface-container-lowest px-4">
        {facts.map((f) => (
          <div key={f.label} className="flex items-center justify-between gap-3 py-3.5">
            <dt className="text-body-md text-on-surface-variant">{f.label}</dt>
            <dd className="text-[17px] font-bold text-primary">{f.value}</dd>
          </div>
        ))}
      </dl>

      <ul className="mt-4 space-y-2 px-1">
        {order.lines.map((l) => (
          <li key={`${l.slug}-${l.size ?? ""}`} className="flex justify-between gap-3 text-body-md text-on-surface">
            <span>
              <strong className="text-primary">{l.quantity}×</strong> {l.name}
            </span>
            <span className="whitespace-nowrap font-semibold">{price(l.lineTotal)}</span>
          </li>
        ))}
      </ul>

      <div className="mt-8 flex flex-col gap-3">
        <ButtonLink href={trackingPath} variant="solid" size="lg" icon="near_me">
          {t("Suivre ma commande")}
        </ButtonLink>
        <ButtonLink href="/menu" variant="secondary" size="lg">
          {t("Retour à la carte")}
        </ButtonLink>
      </div>
    </div>
  );
}
