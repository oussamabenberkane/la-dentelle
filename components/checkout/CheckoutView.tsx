"use client";

import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { useState, type FormEvent, type ReactNode } from "react";
import { placeOrder } from "@/app/actions/orders";
import { updateProfile } from "@/app/actions/account";
import { cn } from "@/lib/cn";
import type { CustomerProfileDTO } from "@/lib/contracts/account";
import { formatPhone, formatPhoneIntl, isValidAlgerianMobile, isValidEmail, normalizePhone } from "@/lib/format";
import { useFormat, useT } from "@/lib/i18n/client";
import { clearCart, lineKey } from "@/lib/store/actions";
import { rememberGuestOrder } from "@/lib/store/guest-orders";
import { useCart } from "@/lib/store/hooks";
import { useAppState, useHydrated } from "@/lib/store/store";
import { useQuote } from "@/lib/store/use-quote";
import { useOnHide } from "@/lib/use-on-hide";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { TextField } from "@/components/ui/Field";
import { EmptyState, PageSkeleton } from "@/components/ui/States";
import { toast } from "@/components/ui/Toast";
import { CartLineRow, lineProblem, TotalsBlock } from "@/components/cart/CartParts";
import { LocationPicker, type PickedLocation } from "@/components/map/LocationPicker";

interface FormState {
  fullName: string;
  phone: string;
  email: string;
  addressId: string | null; // saved address being used, null = new
  point: { lat: number; lng: number } | null;
  area: string;
  street: string;
  building: string;
  instructions: string;
  saveToProfile: boolean;
}

const pointOf = (a: { lat: number | null; lng: number | null } | undefined) => (a && a.lat !== null && a.lng !== null ? { lat: a.lat, lng: a.lng } : null);

function initialState(profile: CustomerProfileDTO | null): FormState {
  const saved = profile?.addresses.find((a) => a.id === profile.defaultAddressId) ?? profile?.addresses[0];
  return {
    fullName: profile ? `${profile.firstName} ${profile.lastName}`.trim() : "",
    phone: profile?.phone ? formatPhone(profile.phone) : "",
    email: "",
    addressId: saved?.id ?? null,
    point: pointOf(saved),
    area: saved?.area ?? "",
    street: saved?.street ?? "",
    building: saved?.building ?? "",
    instructions: saved?.instructions ?? "",
    saveToProfile: !!profile && !saved,
  };
}

type ErrorKey = "fullName" | "phone" | "email" | "point" | "street" | "building" | "instructions";
type Errors = Partial<Record<ErrorKey, string>>;

/** Server `fieldErrors` paths → form fields. */
const FIELD_MAP: Record<string, ErrorKey> = {
  "contact.fullName": "fullName",
  "contact.phone": "phone",
  email: "email",
  "address.lat": "point",
  "address.lng": "point",
  "address.street": "street",
  "address.building": "building",
  "address.instructions": "instructions",
};

function validate(f: FormState, guest: boolean): Errors {
  const e: Errors = {};
  if (f.fullName.trim().length < 3) e.fullName = "Indiquez votre nom et prénom.";
  if (!isValidAlgerianMobile(f.phone)) e.phone = "Numéro algérien invalide (ex. 550 12 34 56).";
  if (guest && f.email.trim() && !isValidEmail(f.email)) e.email = "Adresse email invalide.";
  if (!f.point) e.point = "Placez votre point de livraison : position actuelle, recherche ou carte.";
  if (f.street.trim().length < 3) e.street = "Indiquez la rue ou le quartier.";
  return e;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-outline-variant/60 bg-surface-container-lowest p-4 md:p-6">
      <h2 className="mb-4 text-[17px] font-bold text-on-surface">{title}</h2>
      {children}
    </section>
  );
}

function CheckoutForm({ profile }: { profile: CustomerProfileDTO | null }) {
  const t = useT();
  const { price } = useFormat();
  const router = useRouter();
  const cart = useCart();
  const { cart: items } = useAppState();
  const member = !!profile;
  const [f, setF] = useState<FormState>(() => initialState(profile));
  const [errors, setErrors] = useState<Errors>({});
  // Mobile shows a compact address card when a complete address is prefilled (checkout-mobile).
  const [editingAddress, setEditingAddress] = useState(() => {
    const init = initialState(profile);
    return !init.point || init.street.trim().length < 3;
  });
  const [submitting, setSubmitting] = useState(false);
  const [placed, setPlaced] = useState(false);
  // Leaving the page (e.g. to the confirmation) must not leave a stale pending overlay behind.
  useOnHide(() => {
    setSubmitting(false);
    setPlaced(false);
    setErrors({});
  });

  const { quote, pending, error: quoteError, refetch } = useQuote({ lines: items });
  const lineProblems = cart.lines.filter((l) => lineProblem(l, quote?.lines.find((q) => lineKey(q) === l.key)) !== null);
  const ordering = quote?.ordering;
  const closed = !!ordering && ordering.state !== "open";
  const blockedReason = closed ? (ordering?.message ?? "Le restaurant n'accepte pas de commande pour le moment.") : lineProblems.length > 0 ? "Retirez les plats épuisés pour confirmer." : null;

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => {
    setF((s) => ({ ...s, [k]: v }));
    if (k in errors) setErrors((e) => ({ ...e, [k]: undefined }));
  };
  const setAddressField = <K extends "street" | "building" | "instructions">(k: K, v: string) => {
    setF((s) => ({ ...s, [k]: v, saveToProfile: member && (s.saveToProfile || !s.addressId) }));
    if (k in errors) setErrors((e) => ({ ...e, [k]: undefined }));
  };
  const setLocation = ({ lat, lng, area, street }: PickedLocation) => {
    setF((s) => ({ ...s, point: { lat, lng }, area, street: street || s.street, saveToProfile: member && (s.saveToProfile || !s.addressId) }));
    setErrors((e) => ({ ...e, point: undefined, street: street ? undefined : e.street }));
  };
  const pickAddress = (id: string | null) => {
    const a = profile?.addresses.find((x) => x.id === id);
    setF((s) => ({
      ...s,
      addressId: id,
      point: pointOf(a),
      area: a?.area ?? "",
      street: a?.street ?? "",
      building: a?.building ?? "",
      instructions: a?.instructions ?? "",
      saveToProfile: !a && member,
    }));
    setErrors({});
    if (!pointOf(a)) setEditingAddress(true);
  };

  // After a successful order the cart empties: keep showing the pending state until navigation.
  if (cart.lines.length === 0 && !placed) {
    return (
      <div className="mx-auto w-full max-w-2xl px-4 py-10">
        <EmptyState icon="shopping_bag" title={t("Votre panier est vide")} action={<ButtonLink href="/menu" icon="restaurant_menu">{t("Voir la carte")}</ButtonLink>} />
      </div>
    );
  }

  const failFocus = () => requestAnimationFrame(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting || blockedReason) return;
    const point = f.point;
    const errs = validate(f, !member);
    setErrors(errs);
    if (Object.keys(errs).length || !point) {
      if (errs.point || errs.street) setEditingAddress(true);
      failFocus();
      toast({ title: t("Vérifiez les champs signalés."), tone: "error" });
      return;
    }
    setSubmitting(true);
    setPlaced(true);
    try {
      // A social sign-up has no phone yet: the checkout phone becomes the account's phone.
      if (profile && !profile.phone) {
        const saved = await updateProfile({ phone: f.phone });
        if (!saved.ok) {
          setSubmitting(false);
          setPlaced(false);
          setErrors({ phone: saved.fieldErrors?.phone ?? saved.message });
          setEditingAddress(true);
          failFocus();
          return;
        }
      }
      const savedAddress = profile?.addresses.find((a) => a.id === f.addressId);
      const res = await placeOrder({
        lines: items.map((i) => ({ slug: i.slug, size: i.size, quantity: i.quantity })),
        contact: { fullName: f.fullName.trim(), phone: f.phone },
        email: member ? undefined : f.email.trim(),
        address: {
          label: savedAddress?.label ?? (f.building.split(",")[0].trim() || f.area || null),
          ...point,
          area: f.area,
          street: f.street.trim(),
          building: f.building.trim(),
          instructions: f.instructions.trim(),
        },
        saveAddress: member && f.saveToProfile,
      });
      if (res.ok) {
        const query = res.data.trackingPath.split("?")[1] ?? `id=${encodeURIComponent(res.data.orderId)}`;
        const token = new URLSearchParams(query).get("t"); // present for guest orders only
        if (token) rememberGuestOrder({ orderId: res.data.orderId, token });
        clearCart();
        router.replace(`/commande/confirmation?${query}`);
        return;
      }
      // ---- failure: back to an editable form, mapped by ErrorCode
      setSubmitting(false);
      setPlaced(false);
      const next: Errors = {};
      for (const [path, message] of Object.entries(res.fieldErrors ?? {})) {
        const key = FIELD_MAP[path];
        if (key) next[key] = message;
      }
      setErrors(next);
      if (next.point || next.street) setEditingAddress(true);
      switch (res.code) {
        case "UNAUTHENTICATED":
          router.push("/connexion?next=%2Fcommande");
          break;
        case "CLOSED":
        case "UNAVAILABLE":
          refetch();
          toast({ title: t(res.code === "CLOSED" ? "Commande impossible pour le moment" : "Un plat n'est plus disponible"), description: t(res.message), tone: "error" });
          break;
        case "VALIDATION":
          toast({ title: t("Informations à corriger"), description: t(res.message), tone: "error" });
          break;
        default:
          toast({ title: t("La commande n'a pas pu être envoyée"), description: t(res.message), tone: "error" });
      }
      failFocus();
    } catch {
      setSubmitting(false);
      setPlaced(false);
      toast({ title: t("La commande n'a pas pu être envoyée"), description: t("Connexion interrompue. Vérifiez votre réseau puis réessayez."), tone: "error" });
    }
  };

  const confirmLabel = quote ? `${t("Confirmer la commande")} · ${price(quote.total)}` : t("Confirmer la commande");
  const blocked = blockedReason && (
    <p role="status" className="flex items-start gap-2 rounded-xl bg-surface-container-high px-3.5 py-2.5 text-body-sm text-on-surface">
      <Icon name={closed ? "schedule" : "info"} size={18} className="mt-px shrink-0 text-secondary" /> {t(blockedReason)}
    </p>
  );

  return (
    <form id="checkout-form" noValidate onSubmit={submit} className="mx-auto w-full max-w-2xl px-4 pb-36 pt-4 md:py-10">
      <div className="mb-5 flex items-center justify-between gap-3">
        <h1 className="hidden text-[26px] font-bold text-primary md:block">{t("Commande")}</h1>
        {!member && (
          <ButtonLink href="/connexion?next=%2Fcommande" size="sm" variant="secondary" icon="login" className="ms-auto">
            {t("Se connecter")}
          </ButtonLink>
        )}
      </div>

      <div className="flex flex-col gap-4">
        {quoteError && (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-error-container px-4 py-3 text-body-sm text-on-error-container">
            {t(quoteError)}
            <Button size="sm" variant="secondary" icon="refresh" onClick={refetch}>
              {t("Réessayer")}
            </Button>
          </div>
        )}

        <Section title={t("Vos coordonnées")}>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <TextField label={t("Nom et prénom")} autoComplete="name" required value={f.fullName} onChange={(e) => set("fullName", e.target.value)} error={errors.fullName} />
            <TextField
              label={t("Téléphone")}
              type="tel"
              inputMode="tel"
              dir="ltr"
              autoComplete="tel-national"
              required
              value={f.phone}
              onChange={(e) => set("phone", e.target.value)}
              error={errors.phone}
              placeholder="0550 12 34 56"
            />
            {!member && (
              <TextField label={t("Email (facultatif)")} type="email" inputMode="email" dir="ltr" autoComplete="email" value={f.email} onChange={(e) => set("email", e.target.value)} error={errors.email} containerClassName="md:col-span-2" />
            )}
          </div>
        </Section>

        <Section title={t("Adresse de livraison")}>
          {profile && profile.addresses.length > 0 && (
            <div className="mb-4 flex flex-wrap gap-2" role="radiogroup" aria-label={t("Adresses enregistrées")}>
              {[...profile.addresses.map((a) => ({ id: a.id as string | null, label: a.label })), { id: null, label: t("Nouvelle adresse") }].map((a) => (
                <button
                  key={a.id ?? "new"}
                  type="button"
                  role="radio"
                  aria-checked={f.addressId === a.id}
                  onClick={() => pickAddress(a.id)}
                  className={cn(
                    "flex min-h-10 items-center rounded-full border px-4 text-label-lg transition-colors",
                    f.addressId === a.id ? "border-primary bg-primary text-on-primary" : "border-outline-variant text-on-surface hover:border-outline",
                  )}
                >
                  {a.label}
                </button>
              ))}
            </div>
          )}

          {!editingAddress && (
            <div className="flex items-start justify-between gap-3 rounded-xl bg-surface-container-low p-3.5" data-testid="address-card">
              <div className="min-w-0">
                <p className="text-body-md text-on-surface">{[f.street, f.building, f.area].filter(Boolean).join(", ")}</p>
                <p className="text-body-sm text-on-surface-variant" dir="ltr">
                  {formatPhoneIntl(normalizePhone(f.phone))}
                </p>
              </div>
              <button type="button" onClick={() => setEditingAddress(true)} className="-my-2 py-2 text-label-lg text-primary">
                {t("Modifier")}
              </button>
            </div>
          )}

          <div className={cn("flex-col gap-4", editingAddress ? "flex" : "hidden")}>
            <LocationPicker value={f.point} onChange={setLocation} error={errors.point} />
            <TextField label={t("Rue ou quartier")} required value={f.street} onChange={(e) => setAddressField("street", e.target.value)} error={errors.street} autoComplete="address-line1" />
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <TextField label={t("Bâtiment, étage, porte")} value={f.building} onChange={(e) => setAddressField("building", e.target.value)} error={errors.building} autoComplete="address-line2" />
              <TextField label={t("Instructions pour le livreur")} value={f.instructions} onChange={(e) => setAddressField("instructions", e.target.value)} error={errors.instructions} />
            </div>
          </div>

          {member && (
            <label className="mt-4 flex min-h-8 cursor-pointer items-center gap-2.5 text-body-sm text-on-surface-variant">
              <input type="checkbox" checked={f.saveToProfile} onChange={(e) => set("saveToProfile", e.target.checked)} />
              {t("Enregistrer cette adresse")}
            </label>
          )}
        </Section>

        <Section title={t("Votre commande")}>
          <div className="mb-4 flex flex-col gap-2">
            {cart.lines.map((l) => (
              <CartLineRow key={l.key} line={l} quoteLine={quote?.lines.find((q) => lineKey(q) === l.key)} pending={pending} />
            ))}
          </div>
          <TotalsBlock quote={quote} pending={pending} estimate={cart.estimate} />
          <p className="mt-3 flex items-center gap-2 text-label-lg text-on-surface">
            <Icon name="payments" size={20} className="text-primary" /> {t("Paiement en espèces à la livraison")}
          </p>
        </Section>

        <div className="hidden flex-col gap-3 md:flex">
          {blocked}
          <Button type="submit" variant="solid" size="lg" loading={submitting} disabled={!!blockedReason} className="w-full">
            {confirmLabel}
          </Button>
        </div>
      </div>

      <div className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-outline-variant/30 bg-surface/95 px-4 pt-3 backdrop-blur-xl md:hidden">
        <div className="flex flex-col gap-2 pb-3">
          {blocked}
          <Button type="submit" variant="solid" size="lg" loading={submitting} disabled={!!blockedReason} className="w-full">
            {confirmLabel}
          </Button>
        </div>
      </div>

      <AnimatePresence>
        {submitting && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[90] grid place-items-center bg-surface/70 backdrop-blur-sm"
            role="status"
            aria-live="assertive"
          >
            <div className="flex flex-col items-center gap-3 rounded-3xl bg-surface-container-lowest px-8 py-6 shadow-float">
              <span className="size-10 animate-spin rounded-full border-[3px] border-primary-container border-r-transparent" />
              <p className="text-label-lg text-primary">{t("Envoi de la commande…")}</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </form>
  );
}

export function CheckoutView({ profile }: { profile: CustomerProfileDTO | null }) {
  const hydrated = useHydrated();
  if (!hydrated) return <PageSkeleton />;
  // key: re-initialise prefilled values if the account changes
  return <CheckoutForm key={profile?.id ?? "guest"} profile={profile} />;
}
