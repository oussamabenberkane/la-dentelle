import type { StorefrontSettingsDTO } from "@/lib/contracts/settings";
import { formatEta, formatPrice } from "@/lib/format";
import { ButtonLink } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";

/** Home page delivery pitch: one delay and one fee, whatever the address. */
export function DeliveryBanner({ settings }: { settings: StorefrontSettingsDTO }) {
  const { deliveryFee, freeDeliveryThreshold, etaMin, etaMax } = settings;
  const price =
    deliveryFee === 0
      ? "Livraison offerte."
      : freeDeliveryThreshold === 0
        ? `Livraison à ${formatPrice(deliveryFee)}.`
        : `Livraison à ${formatPrice(deliveryFee)}, offerte dès ${formatPrice(freeDeliveryThreshold)} de plats.`;

  return (
    <section id="suivi" className="relative overflow-hidden bg-primary text-on-primary">
      <div aria-hidden className="pointer-events-none absolute -right-24 -top-40 size-[28rem] rounded-full border border-on-primary/10" />
      <div aria-hidden className="pointer-events-none absolute -right-8 -top-24 size-80 rounded-full border border-on-primary/10" />
      <div className="relative mx-auto grid max-w-7xl grid-cols-1 items-center gap-10 px-6 py-20 lg:grid-cols-12 lg:px-8">
        <div className="lg:col-span-7">
          <p className="flex items-center gap-1.5 text-label-lg text-primary-fixed-dim">
            <Icon name="moped" size={18} /> Nous livrons à Béjaïa
          </p>
          <h2 className="mt-3 text-[32px] font-bold leading-tight tracking-[-0.02em] text-balance">Chez vous en {formatEta(etaMin, etaMax)}</h2>
          <p className="mt-3 max-w-lg text-body-md text-on-primary/75">
            Au moment de commander, partagez votre position ou placez un repère sur la carte : le livreur vient exactement là. {price}
          </p>
        </div>
        <div className="lg:col-span-5 lg:justify-self-end">
          <ButtonLink href="/menu" variant="secondary" icon="restaurant_menu">
            Voir la carte
          </ButtonLink>
        </div>
      </div>
    </section>
  );
}
