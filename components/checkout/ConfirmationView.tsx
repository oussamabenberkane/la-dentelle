"use client";

import Link from "next/link";
import { motion } from "motion/react";
import { CHANGE_PREFERENCE_LABEL } from "@/lib/contracts/account";
import type { OrderDTO } from "@/lib/contracts/orders";
import { formatPhone, formatPrice, formatTime } from "@/lib/format";
import { useHintDismissed } from "@/lib/store/hints";
import { ButtonLink } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { EmptyState } from "@/components/ui/States";
import { useSession } from "@/lib/store/session";

/** One quiet card for guests (marketing moment b): dismissible, remembered per order, never shown to members. */
function GuestAccountCard({ orderId, trackingPath }: { orderId: string; trackingPath: string }) {
  const [dismissed, dismiss] = useHintDismissed(`confirmation:${orderId}`);
  if (dismissed) return null;
  return (
    <section aria-label="Créer un compte" className="mt-6 flex items-start gap-4 rounded-3xl bg-secondary-fixed/40 p-5">
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-secondary-container text-on-secondary-fixed">
        <Icon name="near_me" />
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="text-label-lg font-bold text-on-surface">Suivez votre livreur en direct</h2>
        <p className="mt-0.5 max-w-prose text-body-sm text-on-surface-variant">
          Avec un compte gratuit, la carte en temps réel et vos codes promo s&apos;ajoutent à cette commande.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <ButtonLink href={`/connexion?mode=inscription&next=${encodeURIComponent(trackingPath)}`} size="sm" variant="solid">
            Créer un compte
          </ButtonLink>
          <button type="button" onClick={dismiss} className="min-h-9 rounded-lg px-3 text-label-md font-semibold text-on-surface-variant hover:bg-surface-container">
            Plus tard
          </button>
        </div>
      </div>
    </section>
  );
}

export function ConfirmationView({ order, token }: { order: OrderDTO | null; token: string | null }) {
  const { viewer } = useSession();

  if (!order) {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-10">
        <EmptyState
          icon="receipt_long"
          title="Commande introuvable"
          description="Ce lien n'est plus valable ou ne vous donne pas accès à cette commande. Retrouvez vos commandes dans votre compte, ou repartez de la carte."
          action={<ButtonLink href="/menu">Retour à la carte</ButtonLink>}
        />
      </div>
    );
  }

  const guest = order.access === "guest";
  const trackingPath = `/suivi?id=${encodeURIComponent(order.id)}${guest && token ? `&t=${encodeURIComponent(token)}` : ""}`;
  const count = order.lines.reduce((n, l) => n + l.quantity, 0);
  const waiting = order.status === "en_attente";

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-16 pt-6 xs:px-margin md:py-14">
      <div className="flex flex-col items-center text-center">
        <motion.span
          initial={{ scale: 0.4, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: "spring", stiffness: 300, damping: 16 }}
          className="relative mb-5 grid size-20 place-items-center rounded-full bg-primary text-secondary-container shadow-float"
        >
          <motion.span
            className="absolute inset-0 rounded-full border-2 border-primary-container"
            initial={{ scale: 1, opacity: 0.8 }}
            animate={{ scale: 1.6, opacity: 0 }}
            transition={{ duration: 1.4, repeat: 2, ease: "easeOut" }}
          />
          <Icon name="check" size={44} />
        </motion.span>
        <span className="text-label-sm uppercase tracking-widest text-secondary">Commande envoyée</span>
        <h1 className="mt-1 text-headline-lg-mobile text-primary md:text-headline-lg">
          Merci{viewer ? ` ${viewer.firstName}` : ""}, votre commande est transmise !
        </h1>
        <p className="mt-2 max-w-md text-body-md text-on-surface-variant">
          Votre commande <strong className="text-primary" data-testid="order-id">{order.id}</strong> attend la confirmation du restaurant.{" "}
          {order.etaAt ? (
            <>
              Livraison estimée vers <strong className="text-primary">{formatTime(order.etaAt)}</strong>.
            </>
          ) : (
            "Vous serez informé de l'heure de livraison dès qu'elle est confirmée."
          )}
        </p>
      </div>

      <div className="mt-8 overflow-hidden rounded-3xl bg-surface-container-lowest shadow-card">
        <div className={`grid gap-px bg-outline-variant/30 ${order.handoverCode ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
          {[
            { icon: "schedule", label: "Arrivée estimée", value: order.etaAt ? formatTime(order.etaAt) : waiting ? "À confirmer" : "—" },
            { icon: "payments", label: "À régler en espèces", value: formatPrice(order.total) },
            ...(order.handoverCode ? [{ icon: "key", label: "Code de remise", value: order.handoverCode }] : []),
          ].map((c) => (
            <div key={c.label} className="flex items-center gap-3 bg-surface-container-lowest p-4">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-surface-container text-primary">
                <Icon name={c.icon} size={20} />
              </span>
              <span className="flex flex-col">
                <span className="text-label-sm uppercase tracking-wider text-on-surface-variant">{c.label}</span>
                <span className="text-headline-sm font-bold text-primary">{c.value}</span>
              </span>
            </div>
          ))}
        </div>
        <div className="space-y-4 p-5 md:p-6">
          <ul className="divide-y divide-outline-variant/20">
            {order.lines.map((l) => (
              <li key={l.slug} className="flex items-center justify-between gap-3 py-2.5 text-body-md">
                <span className="text-on-surface">
                  <span className="font-bold text-primary">{l.quantity}×</span> {l.name}
                </span>
                <span className="whitespace-nowrap font-semibold text-on-surface">{formatPrice(l.lineTotal)}</span>
              </li>
            ))}
          </ul>
          <div className="space-y-1.5 border-t border-outline-variant/30 pt-4 text-body-md">
            <div className="flex justify-between text-on-surface-variant">
              <span>Sous-total ({count} articles)</span>
              <span>{formatPrice(order.subtotal)}</span>
            </div>
            {order.discount > 0 && (
              <div className="flex justify-between text-primary-container">
                <span>Code {order.promoCode}</span>
                <span className="font-bold">− {formatPrice(order.discount)}</span>
              </div>
            )}
            <div className="flex justify-between text-on-surface-variant">
              <span>Livraison</span>
              <span>{order.deliveryFee ? formatPrice(order.deliveryFee) : "Offerte"}</span>
            </div>
            <div className="flex justify-between text-headline-sm font-bold text-primary">
              <span>Total</span>
              <span data-testid="confirmation-total">{formatPrice(order.total)}</span>
            </div>
          </div>
          <div className="grid gap-3 rounded-2xl bg-surface-container-low p-4 text-body-sm text-on-surface-variant sm:grid-cols-2">
            <p className="flex items-start gap-2">
              <Icon name="location_on" size={18} className="text-primary" />
              <span>
                <strong className="block text-on-surface">{order.contact.fullName}</strong>
                {order.address.building && <>{order.address.building}, </>}
                {order.address.street}, {order.address.zoneName} · +213 {formatPhone(order.contact.phone)}
              </span>
            </p>
            <p className="flex items-start gap-2">
              <Icon name="payments" size={18} className="text-primary" />
              <span>
                <strong className="block text-on-surface">Espèces à la livraison</strong>
                {CHANGE_PREFERENCE_LABEL[order.changePreference]}
              </span>
            </p>
          </div>
          {guest && (
            <p className="flex items-start gap-2 text-body-sm text-on-surface-variant">
              <Icon name="link" size={18} className="mt-px shrink-0 text-primary" />
              <span>
                Gardez ce lien pour suivre votre commande :{" "}
                <Link href={trackingPath} className="font-bold text-primary underline-offset-2 hover:underline">
                  suivre ma commande
                </Link>
                .{order.email ? " Il vous a aussi été envoyé par email." : ""}
              </span>
            </p>
          )}
        </div>
      </div>

      {guest && !viewer && <GuestAccountCard orderId={order.id} trackingPath={trackingPath} />}

      <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center">
        <ButtonLink href={trackingPath} variant="solid" size="lg" icon="near_me">
          Suivre ma commande
        </ButtonLink>
        {guest ? (
          <ButtonLink href="/menu" variant="secondary" size="lg">
            Retour à la carte
          </ButtonLink>
        ) : (
          <ButtonLink href="/compte/commandes" variant="secondary" size="lg" icon="receipt_long">
            Mes commandes
          </ButtonLink>
        )}
      </div>
    </div>
  );
}
