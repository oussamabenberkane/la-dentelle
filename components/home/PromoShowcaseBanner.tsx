"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/cn";
import type { ShowcaseDTO } from "@/lib/contracts/promos";
import { formatDate, formatPrice } from "@/lib/format";
import { useSession } from "@/lib/store/session";

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

/**
 * Home banner for a showcased promo code (public, or personal to the signed-in owner). Display only:
 * the checkout revalidates the code on the server. Guests cannot use codes (account-only perk), so
 * they get a sign-in line instead of nothing.
 */
export function PromoShowcaseBanner({ promo, className }: { promo: ShowcaseDTO; className?: string }) {
  const { ready, viewer } = useSession();
  const [copied, setCopied] = useState<"idle" | "ok" | "fail">("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  const conditions = [
    promo.message && promo.minSubtotal > 0 ? `Dès ${formatPrice(promo.minSubtotal)} d'achat` : null,
    promo.endsAt ? `Valable jusqu'au ${formatDate(promo.endsAt)}` : null,
  ]
    .filter(Boolean)
    .join(". ");

  async function copy() {
    const ok = await copyText(promo.code);
    setCopied(ok ? "ok" : "fail");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied("idle"), 2200);
  }

  return (
    <div className={className}>
      <section
        aria-label={promo.personal ? "Votre offre" : "Offre du moment"}
        data-testid="promo-showcase"
        data-code={promo.code}
        className="relative overflow-hidden rounded-3xl border border-secondary-fixed-dim/60 bg-surface-container-lowest px-5 py-5 shadow-card md:px-8 md:py-6"
      >
        <div aria-hidden className="pointer-events-none absolute -right-14 -top-20 size-56 rounded-full border border-secondary-fixed-dim/50" />
        <div aria-hidden className="pointer-events-none absolute -right-4 -top-10 size-36 rounded-full border border-secondary-fixed-dim/40" />
        <div className="relative flex flex-col gap-4 md:flex-row md:items-center md:justify-between md:gap-8">
          <div className="min-w-0">
            <p className="inline-flex items-center gap-1.5 rounded-full bg-secondary-fixed px-2.5 py-1 text-label-md font-bold text-on-secondary-fixed">
              <Icon name="redeem" size={15} /> {promo.personal ? "Pour vous" : "Offre du moment"}
            </p>
            <h2 data-testid="promo-showcase-title" className="mt-2 text-headline-sm font-bold tracking-tight text-on-surface md:text-headline-md">
              {promo.title}
            </h2>
            <p className="mt-0.5 max-w-prose text-body-md text-on-surface-variant">{promo.message ?? promo.label}</p>
            {conditions && <p className="mt-1 text-body-sm text-on-surface-variant">{conditions}</p>}
            {ready && !viewer && (
              <p data-testid="promo-showcase-signin" className="mt-1 text-body-sm font-semibold text-on-surface">
                <Link href="/connexion?next=%2F" className="text-primary underline underline-offset-2">
                  Connectez-vous
                </Link>{" "}
                pour l&apos;utiliser.
              </p>
            )}
          </div>
          <div className="flex shrink-0 flex-col gap-2 sm:flex-row sm:items-center md:flex-col md:items-stretch lg:flex-row lg:items-center">
            <div className="flex h-11 items-center justify-between gap-2 rounded-full border border-dashed border-secondary bg-secondary-fixed/40 pl-4 pr-1">
              <span data-testid="promo-showcase-code" className="font-mono text-label-lg font-bold tracking-wider text-on-secondary-fixed">
                {promo.code}
              </span>
              <button
                type="button"
                onClick={() => void copy()}
                data-testid="promo-showcase-copy"
                aria-label={`Copier le code ${promo.code}`}
                className="inline-flex min-h-9 items-center gap-1 rounded-full bg-surface-container-lowest px-3 text-label-md font-bold text-primary hover:bg-surface-container-low active:scale-95"
              >
                <Icon name={copied === "ok" ? "check" : "content_copy"} size={15} />
                {copied === "ok" ? "Copié" : "Copier"}
              </button>
            </div>
            <Link
              href="/menu"
              data-testid="promo-showcase-cta"
              className={cn("inline-flex h-11 items-center justify-center rounded-xl bg-primary-container px-5 text-label-lg font-bold text-on-primary hover:bg-primary active:scale-[0.97]")}
            >
              Commander
            </Link>
          </div>
        </div>
        <p role="status" className="sr-only">
          {copied === "ok" ? `Code ${promo.code} copié.` : copied === "fail" ? "Copie impossible : recopiez le code à la main." : ""}
        </p>
        {copied === "fail" && (
          <p className="relative mt-2 text-body-sm text-error" aria-hidden>
            Copie impossible : recopiez le code à la main.
          </p>
        )}
      </section>
    </div>
  );
}
