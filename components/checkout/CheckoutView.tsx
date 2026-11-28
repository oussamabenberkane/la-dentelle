"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { placeOrder } from "@/app/actions/orders";
import { updateProfile } from "@/app/actions/account";
import { cn } from "@/lib/cn";
import type { ChangePreference, CustomerProfileDTO } from "@/lib/contracts/account";
import type { PromoDTO } from "@/lib/contracts/promos";
import type { QuoteDTO } from "@/lib/contracts/orders";
import type { ZoneDTO } from "@/lib/contracts/settings";
import { formatNumber, formatPhone, formatPrice, isValidAlgerianMobile, isValidEmail } from "@/lib/format";
import { clearCart } from "@/lib/store/actions";
import { useCart } from "@/lib/store/hooks";
import { useAppState, useHydrated } from "@/lib/store/store";
import { useQuote } from "@/lib/store/use-quote";
import { useOnHide } from "@/lib/use-on-hide";
import { telHref } from "@/lib/storefront/phone-links";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Field, TextField, inputClasses } from "@/components/ui/Field";
import { EmptyState, PageSkeleton } from "@/components/ui/States";
import { toast } from "@/components/ui/Toast";
import { TurnstileWidget, type TurnstileHandle } from "@/components/ui/Turnstile";
import { ProductImage } from "@/components/product/ProductImage";
import { CartLineRow, lineProblem, TotalsBlock } from "@/components/cart/CartParts";
import { useStorefront } from "@/components/providers/StorefrontProvider";
import { etaLabel } from "@/components/home/DeliveryEstimator";

const CHANGE_OPTIONS: { id: ChangePreference; label: string; hint: string }[] = [
  { id: "exact", label: "Appoint exact", hint: "Montant exact" },
  { id: "2000", label: "Billets de 2 000 DA", hint: "Le livreur rend la monnaie" },
  { id: "1000", label: "Billets de 1 000 DA", hint: "Le livreur rend la monnaie" },
  { id: "5000", label: "Billets de 5 000 DA", hint: "Le livreur rend la monnaie" },
];

interface FormState {
  fullName: string;
  phone: string;
  email: string;
  addressId: string | null; // saved address being used, null = new
  zoneId: string;
  street: string;
  building: string;
  instructions: string;
  change: ChangePreference;
  saveToProfile: boolean;
}

function initialState(profile: CustomerProfileDTO | null, zones: ZoneDTO[]): FormState {
  const saved = profile?.addresses.find((a) => a.id === profile.defaultAddressId) ?? profile?.addresses[0];
  const zoneOk = saved && zones.some((z) => z.id === saved.zoneId);
  return {
    fullName: profile ? `${profile.firstName} ${profile.lastName}`.trim() : "",
    phone: profile?.phone ? formatPhone(profile.phone) : "",
    email: "",
    addressId: saved?.id ?? null,
    zoneId: zoneOk ? saved.zoneId : "",
    street: saved?.street ?? "",
    building: saved?.building ?? "",
    instructions: saved?.instructions ?? "",
    change: profile?.changePreference ?? "exact",
    saveToProfile: !!profile && !saved,
  };
}

type ErrorKey = "fullName" | "phone" | "email" | "zoneId" | "street" | "building" | "instructions" | "promo" | "captcha";
type Errors = Partial<Record<ErrorKey, string>>;

/** Server `fieldErrors` paths → form fields. */
const FIELD_MAP: Record<string, ErrorKey> = {
  "contact.fullName": "fullName",
  "contact.phone": "phone",
  email: "email",
  "address.zoneId": "zoneId",
  "address.street": "street",
  "address.building": "building",
  "address.instructions": "instructions",
  promoCode: "promo",
  turnstileToken: "captcha",
};

function validate(f: FormState, guest: boolean): Errors {
  const e: Errors = {};
  if (f.fullName.trim().length < 3) e.fullName = "Indiquez votre nom et prénom.";
  if (!isValidAlgerianMobile(f.phone)) e.phone = "Numéro algérien invalide (ex. 550 12 34 56).";
  if (guest && f.email.trim() && !isValidEmail(f.email)) e.email = "Adresse email invalide.";
  if (!f.zoneId) e.zoneId = "Choisissez votre commune de livraison.";
  if (f.street.trim().length < 3) e.street = "Indiquez la rue ou le quartier.";
  return e;
}

function Section({ step, icon, title, subtitle, badge, children, highlight }: { step: number; icon: string; title: string; subtitle: string; badge?: ReactNode; children: ReactNode; highlight?: boolean }) {
  return (
    <section
      aria-labelledby={`step-${step}`}
      className={cn("rounded-3xl bg-surface-container-lowest p-5 shadow-card md:rounded-xl md:p-8", highlight && "md:border-2 md:border-primary/20")}
    >
      <div className="mb-5 flex items-start justify-between gap-3 border-b border-outline-variant/20 pb-4 md:mb-6 md:pb-5">
        <div className="flex items-center gap-3">
          <span className={cn("grid size-9 shrink-0 place-items-center rounded-lg", highlight ? "bg-primary-container text-on-primary" : "bg-surface-container text-primary")}>
            <Icon name={icon} size={20} />
          </span>
          <div>
            <h2 id={`step-${step}`} className="text-label-lg font-bold text-primary md:text-headline-sm">
              <span className="hidden md:inline">Étape {step}. </span>
              {title}
            </h2>
            <p className="text-body-sm text-on-surface-variant">{subtitle}</p>
          </div>
        </div>
        {badge}
      </div>
      {children}
    </section>
  );
}

/**
 * Promo code. Members only: signed-in customers get the field (and their own codes as one-tap
 * chips); guests get one calm helper line, nothing more. The discount itself comes from the server quote.
 */
function PromoField({
  member,
  promos,
  quote,
  pending,
  applied,
  onApply,
  fieldError,
  loginHref,
}: {
  member: boolean;
  promos: PromoDTO[];
  quote: QuoteDTO | null;
  pending: boolean;
  applied: string;
  onApply: (code: string) => void;
  fieldError?: string;
  loginHref: string;
}) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  const inputId = useId();

  if (!member) {
    return (
      <p className="text-body-sm text-on-surface-variant">
        Les codes promo sont réservés aux membres.{" "}
        <Link href={loginHref} className="font-bold text-primary underline-offset-2 hover:underline">
          Créer un compte
        </Link>
      </p>
    );
  }

  const usable = promos.filter((p) => p.usable);
  const result = applied && quote?.promo?.code === applied ? quote.promo : null;
  const rejected = result?.status === "invalid" || result?.status === "account_required";

  if (!open && !applied) {
    return (
      <div className="flex flex-col gap-2">
        <button type="button" onClick={() => setOpen(true)} className="flex w-fit items-center gap-1.5 rounded-lg py-1.5 text-label-lg font-bold text-primary hover:underline">
          <Icon name="redeem" size={18} /> J&apos;ai un code promo
        </button>
        {usable.length > 0 && (
          <div className="flex flex-wrap gap-2" role="group" aria-label="Vos codes promo">
            {usable.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setValue(p.code);
                  setOpen(true);
                  onApply(p.code);
                }}
                className="inline-flex min-h-8 items-center gap-1.5 rounded-full bg-secondary-fixed/60 px-3 py-1 text-label-md font-bold text-on-secondary-fixed-variant hover:bg-secondary-fixed"
                title={p.label}
              >
                <Icon name="redeem" size={14} /> {p.code}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <form
        className="flex items-start gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          onApply(value.trim().toUpperCase());
        }}
      >
        <div className="min-w-0 flex-1">
          <label htmlFor={inputId} className="sr-only">
            Code promo
          </label>
          <input
            id={inputId}
            value={value}
            onChange={(e) => setValue(e.target.value.toUpperCase())}
            placeholder="Code promo"
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            aria-invalid={!!fieldError || rejected || undefined}
            aria-describedby={`${inputId}-msg`}
            className={cn(inputClasses, "h-11 uppercase tracking-wide")}
          />
        </div>
        <Button type="submit" variant="secondary" size="md" loading={!!applied && pending} className="shrink-0">
          Appliquer
        </Button>
      </form>
      <div id={`${inputId}-msg`} aria-live="polite" className="min-h-5 text-body-sm">
        {fieldError ? (
          <p role="alert" className="flex items-start gap-1 text-error">
            <Icon name="error" size={16} className="mt-0.5" /> {fieldError}
          </p>
        ) : result?.status === "applied" ? (
          <p className="flex flex-wrap items-center gap-x-2 text-primary-container">
            <Icon name="check_circle" fill size={16} />
            <span>
              Code <strong>{result.code}</strong> appliqué{quote && quote.discount > 0 ? ` : − ${formatPrice(quote.discount)}` : ""}.
            </span>
            <button
              type="button"
              onClick={() => {
                setValue("");
                setOpen(false);
                onApply("");
              }}
              className="font-bold text-on-surface-variant underline-offset-2 hover:text-error hover:underline"
            >
              Retirer
            </button>
          </p>
        ) : rejected ? (
          <p role="alert" className="flex items-start gap-1 text-error">
            <Icon name="error" size={16} className="mt-0.5" /> {result?.message ?? "Ce code n'est pas valide."}
          </p>
        ) : null}
      </div>
    </div>
  );
}

function CheckoutForm({ zones, profile, promos }: { zones: ZoneDTO[]; profile: CustomerProfileDTO | null; promos: PromoDTO[] }) {
  const router = useRouter();
  const cart = useCart();
  const { cart: items } = useAppState();
  const { restaurant } = useStorefront();
  const member = !!profile;
  const [f, setF] = useState<FormState>(() => initialState(profile, zones));
  const [errors, setErrors] = useState<Errors>({});
  // Mobile shows a compact address card when a complete address is prefilled (checkout-mobile).
  const [editingAddress, setEditingAddress] = useState(() => {
    const init = initialState(profile, zones);
    return !init.zoneId || init.street.trim().length < 3;
  });
  const [submitting, setSubmitting] = useState(false);
  const [placed, setPlaced] = useState(false);
  const [promoCode, setPromoCode] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const turnstile = useRef<TurnstileHandle>(null);
  // Leaving the page (e.g. to the confirmation) must not leave a stale pending overlay behind.
  useOnHide(() => {
    setSubmitting(false);
    setPlaced(false);
    setErrors({});
    setToken(null);
  });

  const { quote, pending, error: quoteError, refetch } = useQuote({ lines: items, zoneId: f.zoneId || null, promoCode: member ? promoCode : "" });
  const zone = zones.find((z) => z.id === f.zoneId);
  const lineProblems = cart.lines.filter((l) => lineProblem(l, quote?.lines.find((q) => q.slug === l.product.slug)) !== null);
  const ordering = quote?.ordering;
  const closed = !!ordering && ordering.state !== "open";
  const blockedReason = closed ? (ordering?.message ?? "Le restaurant n'accepte pas de commande pour le moment.") : lineProblems.length > 0 ? "Retirez les plats épuisés pour confirmer." : null;
  const loginHref = "/connexion?mode=inscription&next=%2Fcommande";

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => {
    setF((s) => ({ ...s, [k]: v }));
    if (k in errors) setErrors((e) => ({ ...e, [k]: undefined }));
  };
  const setAddressField = <K extends "zoneId" | "street" | "building" | "instructions">(k: K, v: string) => {
    setF((s) => ({ ...s, [k]: v, saveToProfile: member && (s.saveToProfile || !s.addressId) }));
    if (k in errors) setErrors((e) => ({ ...e, [k]: undefined }));
  };
  const pickAddress = (id: string | null) => {
    const a = profile?.addresses.find((x) => x.id === id);
    const zoneOk = a && zones.some((z) => z.id === a.zoneId);
    setF((s) => ({
      ...s,
      addressId: id,
      zoneId: zoneOk ? a.zoneId : "",
      street: a?.street ?? "",
      building: a?.building ?? "",
      instructions: a?.instructions ?? "",
      saveToProfile: !a && member,
    }));
    setErrors({});
    if (!a || !zoneOk) setEditingAddress(true);
  };

  // After a successful order the cart empties: keep showing the pending state until navigation.
  if (cart.lines.length === 0 && !placed) {
    return (
      <div className="mx-auto w-full max-w-[1280px] px-4 py-10 md:px-6">
        <EmptyState
          icon="shopping_bag"
          title="Votre panier est vide"
          description="Ajoutez des plats avant de finaliser votre commande."
          action={<ButtonLink href="/menu" icon="restaurant_menu">Voir la carte</ButtonLink>}
        />
      </div>
    );
  }

  const failFocus = () => requestAnimationFrame(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());

  const resetCaptcha = () => {
    if (!member) turnstile.current?.reset();
    setToken(null);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting || blockedReason) return;
    const errs = validate(f, !member);
    if (!member && !token) errs.captcha = "Vérification anti-robot en cours : patientez un instant puis réessayez.";
    setErrors(errs);
    if (Object.keys(errs).length) {
      if (errs.zoneId || errs.street) setEditingAddress(true);
      failFocus();
      toast({ title: "Informations incomplètes", description: "Vérifiez les champs signalés.", tone: "error" });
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
        lines: items.map((i) => ({ slug: i.slug, quantity: i.quantity })),
        contact: { fullName: f.fullName.trim(), phone: f.phone },
        email: member ? undefined : f.email.trim(),
        address: {
          label: savedAddress?.label ?? (f.building.split(",")[0].trim() || zone?.name.split(" / ")[0] || null),
          zoneId: f.zoneId,
          street: f.street.trim(),
          building: f.building.trim(),
          instructions: f.instructions.trim(),
        },
        changePreference: f.change,
        promoCode: member && promoCode ? promoCode : undefined,
        saveAddress: member && f.saveToProfile,
        turnstileToken: member ? undefined : (token ?? undefined),
      });
      if (res.ok) {
        const query = res.data.trackingPath.split("?")[1] ?? `id=${encodeURIComponent(res.data.orderId)}`;
        clearCart();
        router.replace(`/commande/confirmation?${query}`);
        return;
      }
      // ---- failure: back to an editable form, mapped by ErrorCode
      setSubmitting(false);
      setPlaced(false);
      resetCaptcha();
      const next: Errors = {};
      for (const [path, message] of Object.entries(res.fieldErrors ?? {})) {
        const key = FIELD_MAP[path];
        if (key) next[key] = message;
      }
      if (res.code === "PROMO_INVALID") next.promo = res.message;
      if (res.code === "CAPTCHA_FAILED") next.captcha = res.message;
      setErrors(next);
      if (next.zoneId || next.street) setEditingAddress(true);
      switch (res.code) {
        case "UNAUTHENTICATED":
          router.push("/connexion?next=%2Fcommande");
          break;
        case "CLOSED":
        case "UNAVAILABLE":
          refetch();
          toast({ title: res.code === "CLOSED" ? "Commande impossible pour le moment" : "Un plat n'est plus disponible", description: res.message, tone: "error" });
          break;
        case "PROMO_INVALID":
          setPromoCode("");
          break;
        case "VALIDATION":
          toast({ title: "Informations à corriger", description: res.message, tone: "error" });
          break;
        default:
          toast({ title: "La commande n'a pas pu être envoyée", description: res.message, tone: "error" });
      }
      failFocus();
    } catch {
      setSubmitting(false);
      setPlaced(false);
      resetCaptcha();
      toast({ title: "La commande n'a pas pu être envoyée", description: "Connexion interrompue. Vérifiez votre réseau puis réessayez : rien n'a été débité.", tone: "error" });
    }
  };

  const showTotal = quote && quote.deliveryFee !== null;
  const confirmLabel = (
    <>
      <span>Confirmer la Commande</span>
      {showTotal && (
        <>
          <span className="opacity-60">•</span>
          <span className="whitespace-nowrap">{formatNumber(quote.total)} DA</span>
        </>
      )}
    </>
  );

  const promoBlock = (
    <PromoField member={member} promos={promos} quote={quote} pending={pending} applied={promoCode} onApply={setPromoCode} fieldError={errors.promo} loginHref={loginHref} />
  );
  const totals = <TotalsBlock quote={quote} pending={pending} count={cart.count} estimate={cart.estimate} feeHint="Choisissez votre commune" />;

  return (
    <form id="checkout-form" noValidate onSubmit={submit} className="mx-auto w-full max-w-[1280px] px-4 pb-40 pt-4 xs:px-margin md:px-6 md:py-12">
      {/* Heading */}
      <div className="mb-6 flex flex-col justify-between gap-6 md:mb-10 lg:flex-row lg:items-center">
        <div className="text-center md:text-left">
          <div className="mb-2 hidden items-center gap-2 md:flex">
            <span className="rounded-full bg-secondary-fixed px-2.5 py-0.5 text-label-sm uppercase tracking-wider text-on-secondary-fixed">Commande rapide &amp; directe</span>
            <span className="text-outline-variant">•</span>
            <span className="text-label-md text-on-surface-variant">Alger &amp; Environs</span>
          </div>
          <span className="mx-auto mb-3 grid size-12 place-items-center rounded-full bg-surface-container text-primary md:hidden">
            <Icon name="verified" />
          </span>
          <h1 className="text-headline-lg-mobile font-semibold text-on-surface md:text-headline-lg md:font-bold md:text-primary">Finalisation de Commande</h1>
          <p className="mt-1 text-body-sm text-on-surface-variant md:hidden">Paiement sécurisé en espèces à la livraison (DZD)</p>
        </div>
        <ol className="hidden items-center gap-3 md:flex" aria-label="Étapes">
          {["Coordonnées", "Livraison", "Paiement Espèces"].map((s, i) => (
            <li key={s} className="flex items-center gap-3">
              {i > 0 && <span className="h-[2px] w-8 bg-primary" aria-hidden />}
              <span className="flex items-center gap-2">
                <span className="grid size-7 place-items-center rounded-full bg-primary text-label-sm text-on-primary">{i + 1}</span>
                <span className="text-label-md font-bold text-primary">{s}</span>
              </span>
            </li>
          ))}
        </ol>
      </div>

      {!member && (
        <div className="mb-6 flex flex-col gap-3 rounded-2xl border border-secondary/30 bg-secondary-fixed/40 p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-start gap-2 text-body-sm text-on-secondary-fixed-variant">
            <Icon name="info" size={20} className="shrink-0" />
            Déjà client ? Connectez-vous pour préremplir vos coordonnées. Vous pouvez aussi commander sans compte.
          </p>
          <ButtonLink href="/connexion?next=%2Fcommande" size="sm" variant="solid" icon="login" className="w-fit">
            Se connecter
          </ButtonLink>
        </div>
      )}

      {quoteError && (
        <div role="alert" className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-error-container px-4 py-3 text-body-sm text-on-error-container">
          <span className="flex items-start gap-2">
            <Icon name="error" size={18} className="mt-px" /> {quoteError}
          </span>
          <Button size="sm" variant="secondary" icon="refresh" onClick={refetch}>
            Réessayer
          </Button>
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-5 md:gap-8 lg:grid-cols-12">
        <div className="flex flex-col gap-5 md:gap-8 lg:col-span-7">
          {/* Mobile: editable items (checkout-mobile) */}
          <div className="flex flex-col gap-3 md:hidden">
            {cart.lines.map((l) => (
              <CartLineRow key={l.product.slug} line={l} quoteLine={quote?.lines.find((q) => q.slug === l.product.slug)} pending={pending} compact />
            ))}
          </div>

          <Section
            step={1}
            icon="person"
            title="Vos Coordonnées"
            subtitle="Uniquement les informations essentielles pour vous joindre"
            badge={
              <span className="hidden items-center gap-1.5 rounded-full bg-primary-fixed/50 px-2.5 py-1 text-label-sm text-on-primary-fixed sm:inline-flex">
                <Icon name="check_circle" size={14} /> Rapide
              </span>
            }
          >
            <div className="grid gap-4 md:grid-cols-2">
              <TextField label="Nom et Prénom *" icon="badge" autoComplete="name" value={f.fullName} onChange={(e) => set("fullName", e.target.value)} error={errors.fullName} placeholder="Ex : Amine Benali" />
              <TextField
                label="Numéro de mobile (+213) *"
                icon="call"
                type="tel"
                inputMode="tel"
                autoComplete="tel-national"
                value={f.phone}
                onChange={(e) => set("phone", e.target.value)}
                error={errors.phone}
                hint={profile && !profile.phone ? "Il sera aussi enregistré sur votre compte." : undefined}
                placeholder="550 12 34 56"
              />
              {!member && (
                <TextField
                  label="Email (facultatif)"
                  icon="alternate_email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  value={f.email}
                  onChange={(e) => set("email", e.target.value)}
                  error={errors.email}
                  hint="Pour recevoir le suivi de votre commande"
                  placeholder="vous@exemple.dz"
                  containerClassName="md:col-span-2"
                />
              )}
            </div>
            {!member && (
              <div className="mt-4">
                <TurnstileWidget ref={turnstile} onToken={setToken} />
                {errors.captcha && (
                  <p role="alert" className="mt-2 flex items-start gap-1 text-body-sm text-error">
                    <Icon name="error" size={16} className="mt-0.5" /> {errors.captcha}
                  </p>
                )}
              </div>
            )}
          </Section>

          <Section
            step={2}
            icon="location_on"
            title="Adresse de Livraison à Alger"
            subtitle="Livraison directe à votre domicile ou bureau"
            badge={
              <span className="hidden items-center gap-1.5 rounded-full bg-secondary-container px-2.5 py-1 text-label-sm text-on-secondary-fixed sm:inline-flex">
                <span className="size-1.5 rounded-full bg-secondary" /> Grand Alger
              </span>
            }
          >
            {profile && profile.addresses.length > 0 && (
              <div className="mb-5 flex flex-wrap gap-2" role="radiogroup" aria-label="Adresses enregistrées">
                {profile.addresses.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    role="radio"
                    aria-checked={f.addressId === a.id}
                    onClick={() => pickAddress(a.id)}
                    className={cn(
                      "flex min-h-9 items-center gap-1.5 rounded-full px-3.5 py-2 text-label-md transition-colors",
                      f.addressId === a.id ? "bg-primary text-on-primary" : "bg-surface-container-low text-on-surface-variant hover:bg-surface-container",
                    )}
                  >
                    <Icon name={a.icon === "work" ? "apartment" : a.icon === "villa" ? "villa" : "home"} size={16} />
                    {a.label}
                  </button>
                ))}
                <button
                  type="button"
                  role="radio"
                  aria-checked={f.addressId === null}
                  onClick={() => pickAddress(null)}
                  className={cn(
                    "flex min-h-9 items-center gap-1.5 rounded-full px-3.5 py-2 text-label-md transition-colors",
                    f.addressId === null ? "bg-primary text-on-primary" : "border border-dashed border-outline-variant text-on-surface-variant hover:bg-surface-container-low",
                  )}
                >
                  <Icon name="add" size={16} /> Nouvelle adresse
                </button>
              </div>
            )}

            {/* Mobile collapsed card when a valid address is prefilled */}
            {!editingAddress && (
              <div className="mb-4 flex items-start gap-3 rounded-xl bg-surface-container-low p-3.5 md:hidden" data-testid="address-card">
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-surface-container-lowest text-primary">
                  <Icon name="home" size={18} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-label-lg text-on-surface">{f.building || zone?.name.split(" / ")[0]}</p>
                  <p className="text-body-sm text-on-surface-variant">
                    {f.street}, {zone?.name}
                  </p>
                  <p className="text-[11px] tracking-wide text-on-surface-variant">+213 {f.phone}</p>
                </div>
                <button type="button" onClick={() => setEditingAddress(true)} className="-my-2 py-2 text-label-md font-bold text-secondary">
                  Modifier
                </button>
              </div>
            )}

            <div className={cn("flex-col gap-4", editingAddress ? "flex" : "hidden md:flex")}>
              <div className="grid gap-4 md:grid-cols-2">
                <Field label="Commune *" error={errors.zoneId}>
                  {({ id, describedBy, invalid }) => (
                    <select
                      id={id}
                      value={f.zoneId}
                      onChange={(e) => setAddressField("zoneId", e.target.value)}
                      aria-invalid={invalid || undefined}
                      aria-describedby={describedBy}
                      className={cn(inputClasses, "cursor-pointer")}
                    >
                      <option value="">Choisir une commune…</option>
                      {zones.map((z) => (
                        <option key={z.id} value={z.id}>
                          {z.name}
                        </option>
                      ))}
                    </select>
                  )}
                </Field>
                <TextField label="Rue / Voie / Quartier *" value={f.street} onChange={(e) => setAddressField("street", e.target.value)} error={errors.street} placeholder="Rue ou boulevard" autoComplete="address-line1" />
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                <TextField label="Bâtiment, Étage & Porte" value={f.building} onChange={(e) => setAddressField("building", e.target.value)} error={errors.building} placeholder="Ex : Résidence Les Pins, 3ème ét., Apt 14" autoComplete="address-line2" />
                <TextField label="Instructions pour le livreur" value={f.instructions} onChange={(e) => setAddressField("instructions", e.target.value)} error={errors.instructions} placeholder="Ex : Sonnette Benali, portail noir…" />
              </div>
            </div>

            {member && (
              <label className="mt-4 flex min-h-8 cursor-pointer items-center gap-2.5 text-body-sm text-on-surface-variant">
                <input
                  type="checkbox"
                  checked={f.saveToProfile}
                  onChange={(e) => set("saveToProfile", e.target.checked)}
                  className="size-4 cursor-pointer accent-primary-container"
                />
                Enregistrer cette adresse dans mon compte
              </label>
            )}

            <div className="mt-5">
              <p className="mb-2.5 text-label-md font-bold text-on-surface">Délai estimé</p>
              <div className="flex items-center gap-3 rounded-xl border border-outline-variant/30 bg-surface-container-low p-3.5">
                <Icon name="schedule" size={22} className="text-primary" />
                <div className="flex-1">
                  <span className="text-label-md font-bold text-primary">{zone ? `Livraison Express Alger (${etaLabel(zone)})` : "Livraison Express Alger"}</span>
                  <p className="text-body-sm text-on-surface-variant">
                    {zone ? "Préparation immédiate en cuisine et départ direct de notre atelier d'Hydra." : "Choisissez votre commune pour connaître le délai et les frais de livraison."}
                  </p>
                </div>
              </div>
            </div>
          </Section>

          <Section
            step={3}
            icon="payments"
            title="Mode de Règlement"
            subtitle="Simple, sécurisé et 100% sans paiement en ligne"
            highlight
            badge={
              <span className="hidden items-center gap-1.5 rounded-full bg-secondary-container px-2.5 py-1 text-label-sm text-on-secondary-fixed sm:inline-flex">
                <Icon name="verified" size={14} /> Paiement garanti
              </span>
            }
          >
            <div className="rounded-xl border-2 border-primary/20 bg-surface-container-low/60 p-4 md:p-6">
              <div className="flex items-start gap-3">
                <Icon name="check_circle" fill size={24} className="text-primary" />
                <div>
                  <p className="text-label-lg font-bold text-primary md:text-headline-sm">Paiement en espèces à la réception</p>
                  <p className="mt-1 text-body-sm text-on-surface-variant md:text-body-md">
                    Vous réglez directement le montant exact ou avec appoint auprès du livreur lors de la remise en main propre. Un reçu vous sera remis.
                  </p>
                </div>
              </div>
              <fieldset className="mt-5 border-t border-outline-variant/30 pt-5">
                <legend className="mb-3 text-label-md font-bold text-on-surface">Précisez votre monnaie pour faciliter l&apos;appoint :</legend>
                <div className="grid grid-cols-2 gap-2.5">
                  {CHANGE_OPTIONS.map((o) => {
                    const active = f.change === o.id;
                    return (
                      <label
                        key={o.id}
                        className={cn(
                          "flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3.5 py-3 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary-container",
                          active ? "border-primary bg-primary text-on-primary" : "border-outline-variant/50 bg-surface-container-lowest text-on-surface hover:border-primary/50",
                        )}
                      >
                        <span className="flex flex-col">
                          <span className="text-label-md font-bold">{o.label}</span>
                          <span className={cn("hidden text-[11px] sm:block", active ? "text-white/75" : "text-on-surface-variant")}>{o.hint}</span>
                        </span>
                        <input type="radio" name="change" value={o.id} checked={active} onChange={() => set("change", o.id)} className="sr-only" />
                        <Icon name={active ? "check_circle" : "circle"} size={20} className={active ? "text-secondary-container" : "text-outline-variant"} />
                      </label>
                    );
                  })}
                </div>
                <p className="mt-3 text-body-sm text-on-surface-variant">Le coursier disposera de la monnaie nécessaire selon votre sélection.</p>
              </fieldset>
            </div>
          </Section>

          {/* Mobile promo + totals (checkout-mobile) */}
          <div className="flex flex-col gap-4 md:hidden">
            <div className="rounded-2xl bg-surface-container-lowest p-4 shadow-card">{promoBlock}</div>
            <div>{totals}</div>
          </div>
        </div>

        {/* Desktop summary (checkout-desktop right column) */}
        <aside className="hidden flex-col gap-5 md:flex lg:sticky lg:top-28 lg:col-span-5">
          <div className="rounded-xl bg-surface-container-lowest p-6 shadow-card">
            <div className="mb-5 flex items-center justify-between border-b border-outline-variant/20 pb-4">
              <h2 className="flex items-center gap-2 text-headline-sm font-semibold text-primary">
                <Icon name="restaurant" /> Détail de la Commande
              </h2>
              <Link href="/panier" className="text-label-md font-bold text-secondary hover:underline">
                {cart.count} plat{cart.count > 1 ? "s" : ""} · Modifier
              </Link>
            </div>
            <ul className="mb-5 flex max-h-[320px] flex-col gap-3 overflow-y-auto pr-1">
              {cart.lines.map((l) => {
                const q = quote?.lines.find((x) => x.slug === l.product.slug);
                const problem = lineProblem(l, q);
                return (
                  <li key={l.product.slug} className="flex items-center gap-3 rounded-xl bg-surface-container-low p-3">
                    <span className="relative size-14 shrink-0 overflow-hidden rounded-lg">
                      <ProductImage product={l.product} sizes="56px" imgClassName={problem ? "grayscale-[0.6]" : undefined} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-label-lg text-on-surface">{l.product.name}</span>
                      {problem ? (
                        <span className="flex items-center gap-1 text-body-sm font-bold text-tertiary">
                          <Icon name="block" size={14} /> {problem}
                        </span>
                      ) : (
                        <span className="block text-body-sm text-on-surface-variant">
                          Qté : {l.quantity} · {l.product.pairing}
                        </span>
                      )}
                    </span>
                    {q ? <span className="whitespace-nowrap text-label-md font-bold text-primary">{formatPrice(q.lineTotal)}</span> : <span aria-hidden className="h-4 w-14 animate-pulse rounded bg-surface-container-high" />}
                  </li>
                );
              })}
            </ul>
            <div className="mb-4">{promoBlock}</div>
            {totals}
            {blockedReason && (
              <p role="status" className="mt-4 flex items-start gap-2 rounded-xl bg-surface-container-high px-3.5 py-3 text-body-sm text-on-surface">
                <Icon name={closed ? "schedule" : "info"} size={18} className="mt-px shrink-0 text-secondary" /> {blockedReason}
              </p>
            )}
            <Button type="submit" variant="solid" loading={submitting} disabled={!!blockedReason} className="mt-5 h-auto w-full flex-col gap-0.5 rounded-xl py-4 text-headline-sm shadow-lg">
              <span className="flex items-center gap-2">
                Confirmer la Commande <Icon name="arrow_forward" />
              </span>
              <span className="text-label-sm uppercase tracking-wider text-primary-fixed">Paiement à la livraison en espèces</span>
            </Button>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <span className="flex items-center gap-2 rounded-lg border border-outline-variant/30 bg-surface-container-low p-3 text-label-md text-on-surface">
                <Icon name="local_shipping" size={20} className="text-primary" /> Livraison rapide · {zone ? etaLabel(zone) : "35–50 min"}
              </span>
              <span className="flex items-center gap-2 rounded-lg border border-outline-variant/30 bg-surface-container-low p-3 text-label-md text-on-surface">
                <Icon name="receipt_long" size={20} className="text-primary" /> Reçu officiel délivré sur place
              </span>
            </div>
          </div>
          {restaurant && (
            <div className="flex items-start gap-3 rounded-xl bg-surface-container p-5">
              <Icon name="headset_mic" className="text-secondary" />
              <p className="text-body-sm text-on-surface-variant">
                <strong className="block text-label-md text-primary">Besoin d&apos;aide ou demande spéciale ?</strong>
                Appelez notre maître d&apos;hôtel au{" "}
                <a href={telHref(restaurant.conciergePhone ?? restaurant.phone)} className="font-bold text-primary hover:underline">
                  {restaurant.conciergePhone ?? restaurant.phone}
                </a>
              </p>
            </div>
          )}
        </aside>
      </div>

      {/* Mobile sticky confirm (checkout-mobile) */}
      <div className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-outline-variant/30 bg-surface/95 px-4 pt-3 backdrop-blur-xl md:hidden">
        {blockedReason && (
          <p role="status" className="mb-2 flex items-start gap-1.5 text-[12px] leading-snug text-on-surface">
            <Icon name={closed ? "schedule" : "info"} size={15} className="mt-px shrink-0 text-secondary" /> {blockedReason}
          </p>
        )}
        <button
          type="submit"
          disabled={submitting || !!blockedReason}
          aria-busy={submitting || undefined}
          className="flex h-14 w-full items-center justify-center gap-2 whitespace-nowrap rounded-full bg-on-surface px-5 text-[15px] font-bold text-surface-container-lowest shadow-lg active:scale-[0.98] disabled:bg-surface-container-high disabled:text-on-surface-variant disabled:shadow-none"
        >
          {submitting ? <span className="size-5 animate-spin rounded-full border-2 border-current border-r-transparent" /> : confirmLabel}
          {!submitting && !blockedReason && <Icon name="arrow_forward" size={22} />}
        </button>
        <p className="flex items-center justify-center gap-1.5 py-2 text-[11px] tracking-wide text-on-surface">
          <Icon name="lock" size={14} /> Paiement comptant en dinars algériens à la réception
        </p>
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
              <p className="text-label-lg text-primary">Transmission à la cuisine…</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </form>
  );
}

export function CheckoutView({ zones, profile, promos }: { zones: ZoneDTO[]; profile: CustomerProfileDTO | null; promos: PromoDTO[] }) {
  const hydrated = useHydrated();
  if (!hydrated) return <PageSkeleton />;
  // key: re-initialise prefilled values if the account changes
  return <CheckoutForm key={profile?.id ?? "guest"} zones={zones} profile={profile} promos={promos} />;
}
