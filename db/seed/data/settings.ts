import { formatPrice } from "../../../lib/format";

/** Restaurant info, copied from the mock `RESTAURANT` (lib/data/catalog.ts). */
export const RESTAURANT_INFO = {
  restaurantName: "La Dentelle",
  phone: "+213 (0) 23 54 88 90",
  conciergePhone: "+213 (0) 21 48 49 50",
  whatsapp: "+213 (0) 550 12 34 56",
  address: "14, Chemin Abdelkader Gadouche, Hydra, Alger",
} as const;

/** Free delivery from this subtotal (DA), as in the mock ribbon "Livraison offerte dès 3 000 DA". */
export const FREE_DELIVERY_THRESHOLD = 3000;

/**
 * ASSUMPTION — owner to confirm and edit in the back office: the real opening hours are not known.
 * `weekday`: 0 = Sunday … 6 = Saturday. Times are Algiers time ("HH:MM").
 * A range with `closes <= opens` runs past midnight.
 */
export const OPENING_HOURS = [
  ...[0, 1, 2, 3, 4].map((weekday) => ({ weekday, opens: "11:30", closes: "23:00" })), // Sunday–Thursday
  { weekday: 5, opens: "14:00", closes: "23:30" }, // Friday (afternoon start)
  { weekday: 6, opens: "11:30", closes: "23:30" }, // Saturday
] as const;

/**
 * ASSUMPTION — owner to confirm: welcome promo issued to every new customer.
 * 500 DA off an order of at least 2 000 DA, valid 30 days after sign-up.
 */
export const WELCOME_PROMO = {
  active: true,
  kind: "fixed",
  value: 500,
  minSubtotal: 2000,
  validDays: 30,
} as const;

/**
 * Promo ribbon. The mock cited a non-existent code "DENTELLE"; this is a neutral free-delivery
 * message (the threshold above). Editable in the back office.
 */
export const PROMO_RIBBON = {
  tag: "Offre Alger",
  text: `Livraison offerte dès ${formatPrice(FREE_DELIVERY_THRESHOLD)} d'achat à Alger.`,
  active: true,
} as const;
