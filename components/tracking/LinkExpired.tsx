import { GUEST_LINK_TTL_HOURS } from "@/lib/contracts/order-status";
import { ButtonLink } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/States";

/** Shown instead of a blank page when a guest tracking link outlived its order (CR-8). No order data. */
export function LinkExpired({ next }: { next: string }) {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10">
      <EmptyState
        icon="schedule"
        title="Ce lien de suivi a expiré"
        description={`Pour protéger vos données personnelles, le lien de suivi cesse de fonctionner ${GUEST_LINK_TTL_HOURS} heures après la fin de la commande. Si elle est rattachée à votre compte, retrouvez-la en vous connectant.`}
        action={
          <div className="flex flex-wrap justify-center gap-3">
            <ButtonLink href="/menu" icon="restaurant_menu">
              Voir le menu
            </ButtonLink>
            <ButtonLink href={`/connexion?next=${encodeURIComponent(next)}`} variant="outline" icon="login">
              Me connecter
            </ButtonLink>
          </div>
        }
      />
    </div>
  );
}
