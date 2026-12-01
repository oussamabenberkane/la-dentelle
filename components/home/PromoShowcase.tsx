import { Suspense } from "react";
import { getPublicShowcase, getShowcaseForViewer } from "@/lib/server/promos/showcase";
import { PromoShowcaseBanner } from "./PromoShowcaseBanner";

/** Cached public banner: part of the static shell, shown while the viewer-specific one resolves. */
async function PublicShowcase({ className }: { className?: string }) {
  const [promo] = await getPublicShowcase();
  return promo ? <PromoShowcaseBanner promo={promo} className={className} /> : null;
}

/** Request-time pick for THIS visitor (adds their personal codes). Needs <Suspense>. */
async function ViewerShowcase({ className }: { className?: string }) {
  const promo = await getShowcaseForViewer();
  return promo ? <PromoShowcaseBanner promo={promo} className={className} /> : null;
}

/**
 * Home promo banner (at most one): the most recently showcased public code, or the signed-in customer's
 * personal one. `className` positions the wrapper and only exists while a banner does.
 */
export function PromoShowcase({ className }: { className?: string }) {
  return (
    <Suspense fallback={<PublicShowcase className={className} />}>
      <ViewerShowcase className={className} />
    </Suspense>
  );
}
