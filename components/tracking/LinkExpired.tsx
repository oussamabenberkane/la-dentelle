import { ButtonLink } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/States";
import { getT } from "@/lib/i18n/server";

/** Shown instead of a blank page when a guest tracking link outlived its order (CR-8). No order data. */
export async function LinkExpired({ next }: { next: string }) {
  const t = await getT();
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-10">
      <EmptyState
        icon="schedule"
        title="Ce lien de suivi a expiré"
        action={
          <div className="flex flex-wrap justify-center gap-3">
            <ButtonLink href="/menu" icon="restaurant_menu">
              {t("Voir la carte")}
            </ButtonLink>
            <ButtonLink href={`/connexion?next=${encodeURIComponent(next)}`} variant="outline" icon="login">
              {t("Se connecter")}
            </ButtonLink>
          </div>
        }
      />
    </div>
  );
}
