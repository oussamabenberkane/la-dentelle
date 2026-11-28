"use client";

import type { ProductDTO } from "@/lib/contracts/catalogue";
import { useFavorites } from "@/lib/store/hooks";
import { useSession } from "@/lib/store/session";
import { useHydrated } from "@/lib/store/store";
import { ButtonLink } from "@/components/ui/Button";
import { EmptyState, PageSkeleton } from "@/components/ui/States";
import { CompactCard, FeatureCard } from "@/components/product/ProductCard";

export function FavoritesView({ products }: { products: ProductDTO[] }) {
  const hydrated = useHydrated();
  const { ready, viewer } = useSession();
  const slugs = useFavorites();
  if (!hydrated || !ready) return <PageSkeleton />;
  const list = slugs.flatMap((s) => products.find((p) => p.slug === s) ?? []);

  return (
    <div className="mx-auto w-full max-w-[1320px] px-4 pt-4 xs:px-margin md:px-6 md:py-12">
      <h1 className="mb-1 text-headline-lg-mobile text-primary md:text-headline-lg">Mes Favoris</h1>
      {!viewer && list.length > 0 && <p className="mb-6 text-body-sm text-on-surface-variant">Enregistrés sur cet appareil. Connectez-vous et ils vous suivent partout.</p>}
      {list.length === 0 ? (
        <EmptyState
          icon="favorite"
          title="Aucun favori pour l'instant"
          description="Touchez le cœur d'un plat pour l'épingler ici et le retrouver en un geste."
          action={
            <ButtonLink href="/menu" icon="restaurant_menu">
              Explorer la carte
            </ButtonLink>
          }
          className="mt-6"
        />
      ) : (
        <>
          <div className="mt-4 grid grid-cols-2 gap-3 md:hidden">
            {list.map((p) => (
              <CompactCard key={p.slug} product={p} />
            ))}
          </div>
          <div className="mt-6 hidden grid-cols-2 gap-5 md:grid lg:grid-cols-4">
            {list.map((p) => (
              <FeatureCard key={p.slug} product={p} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
