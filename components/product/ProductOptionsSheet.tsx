"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/cn";
import type { ProductDTO } from "@/lib/contracts/catalogue";
import { useFormat, useT } from "@/lib/i18n/client";
import { MAX_QUANTITY } from "@/lib/store/actions";
import { useCartQuantity } from "@/lib/store/hooks";
import { useHydrated } from "@/lib/store/store";
import { Icon } from "@/components/ui/Icon";
import { QuantitySelector } from "@/components/ui/QuantitySelector";
import { ProductImage } from "./ProductImage";

interface Props {
  product: ProductDTO;
  open: boolean;
  onClose: () => void;
  /** Called with the chosen size (when the dish has sizes) and the quantity. */
  onConfirm: (size: { id: string; label: string } | undefined, quantity: number) => void;
}

/** Two columns (photo | options) from tablets up, and on a phone turned sideways, where height is short. */
const WIDE_QUERY = "(min-width: 768px), (min-width: 560px) and (max-height: 500px)";
const subscribeWide = (cb: () => void) => {
  const mq = window.matchMedia(WIDE_QUERY);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};
const useWide = () =>
  useSyncExternalStore(
    subscribeWide,
    () => window.matchMedia(WIDE_QUERY).matches,
    () => false,
  );

const FOCUSABLE = 'button:not([disabled]),[href],input:not([disabled]),[tabindex]:not([tabindex="-1"])';

/**
 * Options pop-up opened from a product card: photo, badge, sizes with their prices, quantity and a
 * single add button. Bottom sheet on phones, centred card on tablets, photo-beside-options on wide
 * screens. Totals shown here are previews: the server re-reads prices when the order is placed.
 */
export function ProductOptionsSheet({ product, open, onClose, onConfirm }: Props) {
  const hydrated = useHydrated();
  if (!hydrated) return null;
  // The panel mounts per opening, so its choices (size, quantity) always start fresh.
  return createPortal(<AnimatePresence>{open && <OptionsPanel product={product} onClose={onClose} onConfirm={onConfirm} />}</AnimatePresence>, document.body);
}

function OptionsPanel({ product, onClose, onConfirm }: Omit<Props, "open">) {
  const t = useT();
  const { price } = useFormat();
  const wide = useWide();
  const titleId = useId();
  const sizeLabelId = useId();
  const panel = useRef<HTMLDivElement>(null);

  const hasSizes = product.sizes.length > 0;
  const [sizeId, setSizeId] = useState<string | undefined>(() => product.sizes[Math.floor((product.sizes.length - 1) / 2)]?.id);
  const [qty, setQty] = useState(1);
  const size = product.sizes.find((s) => s.id === sizeId) ?? product.sizes[0];
  const inCart = useCartQuantity(product.slug, size?.id);
  const max = Math.max(1, MAX_QUANTITY - inCart);
  const full = inCart >= MAX_QUANTITY;
  const unit = size?.price ?? product.price;

  // Escape, focus trap, scroll lock, focus back to the card button.
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focus = window.setTimeout(() => {
      // Never focus a text field here: there is none, and the panel itself is enough for screen readers.
      (panel.current?.querySelector<HTMLElement>('[aria-checked="true"]') ?? panel.current)?.focus();
    }, 60);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key !== "Tab" || !panel.current) return;
      const items = panel.current.querySelectorAll<HTMLElement>(FOCUSABLE);
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === panel.current)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener("keydown", onKey);
      window.clearTimeout(focus);
      back?.focus?.();
    };
  }, [onClose]);

  const hidden = wide ? { y: 16, scale: 0.97, opacity: 0 } : { y: "100%" };

  return (
        <div className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center sm:p-4">
          <motion.div
            className="absolute inset-0 bg-on-surface/45 sm:backdrop-blur-[2px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25, ease: "easeOut" }}
            onClick={onClose}
          />
          <motion.div
            ref={panel}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            tabIndex={-1}
            data-wide={wide}
            initial={hidden}
            animate={{ y: 0, scale: 1, opacity: 1 }}
            exit={{ ...hidden, transition: { duration: 0.22, ease: [0.4, 0, 1, 1] } }}
            transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
            className={cn(
              "group relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-surface-container-lowest shadow-float outline-none",
              "sm:max-h-[calc(100dvh-2rem)] sm:max-w-[30rem] sm:rounded-3xl",
              "data-[wide=true]:grid data-[wide=true]:max-w-[51rem] data-[wide=true]:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] data-[wide=true]:grid-rows-[minmax(0,1fr)]",
            )}
          >
            <div className="relative aspect-[16/10] max-h-[34dvh] shrink-0 bg-surface-container group-data-[wide=true]:aspect-auto group-data-[wide=true]:max-h-none group-data-[wide=true]:min-h-[22rem]">
              <ProductImage product={product} sizes="(min-width:768px) 400px, 100vw" />
              {product.badge && (
                <span className="absolute start-3 top-3 rounded-md bg-secondary-fixed px-2 py-0.5 text-[11px] font-bold text-on-secondary-fixed">{t(product.badge)}</span>
              )}
              <div className="absolute inset-x-0 top-2 mx-auto h-1 w-10 rounded-full bg-surface-container-lowest/80 group-data-[wide=true]:hidden" aria-hidden />
            </div>

            <div className="flex min-h-0 flex-1 flex-col">
              <button
                type="button"
                onClick={onClose}
                aria-label={t("Fermer")}
                className="absolute end-3 top-3 z-10 grid size-10 place-items-center rounded-full bg-surface-container-lowest/95 text-on-surface shadow-soft transition-colors hover:bg-on-surface hover:text-surface-container-lowest group-data-[wide=true]:bg-surface-container-low group-data-[wide=true]:shadow-none"
               
              >
                <Icon name="close" size={20} />
              </button>

              <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-2 pt-5 group-data-[wide=true]:px-8 group-data-[wide=true]:pt-8">
                <h2 id={titleId} className="pe-12 text-headline-sm font-bold leading-tight text-on-surface group-data-[wide=true]:text-headline-md">
                  {product.name}
                </h2>
                {product.description && <p className="mt-2 text-body-md text-on-surface-variant">{product.description}</p>}

                {hasSizes ? (
                  <>
                    <p id={sizeLabelId} className="mb-2.5 mt-5 text-label-lg font-bold text-on-surface">
                      {t("Taille")}
                    </p>
                    <div role="radiogroup" aria-labelledby={sizeLabelId} className="grid grid-cols-[repeat(auto-fit,minmax(5.25rem,1fr))] gap-2">
                      {product.sizes.map((s, i) => {
                        const on = s.id === size?.id;
                        return (
                          <button
                            key={s.id}
                            type="button"
                            role="radio"
                            aria-checked={on}
                            onClick={() => setSizeId(s.id)}
                            className={cn(
                              "relative grid min-h-[5.5rem] content-start justify-items-center gap-1 rounded-2xl border-[1.5px] px-2 pb-3 pt-3.5 transition-[background-color,border-color,transform] active:scale-[0.97]",
                              on ? "border-primary-container bg-primary-fixed/40" : "border-outline-variant bg-surface-container-lowest hover:border-outline",
                            )}
                          >
                            <span className="grid h-9 place-items-center" aria-hidden>
                              {/* the dentelle circle grows with the size */}
                              <span
                                className={cn("rounded-full transition-colors", on ? "bg-secondary-fixed-dim ring-2 ring-secondary-container" : "bg-secondary-fixed/70")}
                                style={{ width: 20 + Math.min(i, 4) * 6, height: 20 + Math.min(i, 4) * 6 }}
                              />
                            </span>
                            <span className="text-label-lg font-bold text-on-surface">{s.label}</span>
                            <span className="whitespace-nowrap text-label-md text-on-surface-variant tabular">{price(s.price)}</span>
                            <span
                              aria-hidden
                              className={cn("absolute end-1.5 top-1.5 grid size-5 place-items-center rounded-full bg-primary-container text-on-primary transition-transform", on ? "scale-100" : "scale-0")}
                            >
                              <Icon name="check" size={13} />
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </>
                ) : (
                  <p className="mt-5 inline-block whitespace-nowrap rounded-lg bg-secondary-fixed px-3 py-1.5 text-label-lg font-bold text-on-secondary-fixed tabular">{price(product.price)}</p>
                )}
              </div>

              <div className="pb-safe flex flex-wrap items-center gap-2.5 border-t border-outline-variant/30 px-5 pb-4 pt-3.5 group-data-[wide=true]:border-0 group-data-[wide=true]:px-8 group-data-[wide=true]:pb-7">
                <QuantitySelector value={Math.min(qty, max)} onChange={setQty} max={max} size="md" className="shrink-0" />
                <button
                  type="button"
                  disabled={full}
                  onClick={() => onConfirm(size ? { id: size.id, label: size.label } : undefined, Math.min(qty, max))}
                  className="flex h-[3.25rem] min-w-[8rem] flex-1 items-center justify-between gap-3 rounded-full bg-primary-container px-5 text-label-lg font-bold text-on-primary transition-[background-color,transform] hover:bg-primary active:scale-[0.98] disabled:bg-surface-container-high disabled:text-on-surface-variant"
                >
                  <span className="whitespace-nowrap">{t("Ajouter")}</span>
                  <span className="whitespace-nowrap tabular">{price(unit * Math.min(qty, max))}</span>
                </button>
              </div>
            </div>
          </motion.div>
        </div>
  );
}
