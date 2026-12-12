/**
 * Value lists shared by the DB schema (`db/schema/*`) and the contracts.
 *
 * Dependency-free on purpose: drizzle-kit loads the schema outside Next, so this file must not
 * import anything (no `@/` alias, no zod, no server modules). Single source of truth: the
 * Postgres enums and the zod schemas are both built from these tuples.
 */

/** Cash change the customer asks the courier to bring. */
export const CHANGE_PREFERENCES = ["exact", "2000", "1000", "5000"] as const;
export type ChangePreference = (typeof CHANGE_PREFERENCES)[number];

export const ADDRESS_ICONS = ["home", "work", "villa"] as const;
export type AddressIcon = (typeof ADDRESS_ICONS)[number];

export const STAFF_ROLES = ["admin", "courier"] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

/**
 * Fixed palette for labels, hero badges and home-section kickers. The DB never stores Tailwind
 * classes: the UI maps a tone to token classes.
 */
export const TONES = ["secondary", "primary", "tint", "secondary-dim", "tertiary", "signature"] as const;
export type Tone = (typeof TONES)[number];

export const PRODUCT_AVAILABILITIES = ["available", "sold_out_today", "hidden"] as const;
export type ProductAvailability = (typeof PRODUCT_AVAILABILITIES)[number];

/**
 * How a dish's card button behaves. `auto`: sized dishes open the options pop-up, single-price
 * dishes add straight to the cart. `popup`: always open the pop-up (quantity for single-price
 * dishes). `page`: the button sends the diner to the dish page (no pop-up, no direct add).
 */
export const PRODUCT_POPUP_MODES = ["auto", "popup", "page"] as const;
export type ProductPopupMode = (typeof PRODUCT_POPUP_MODES)[number];


export const ORDER_STATUSES = [
  "en_attente",
  "confirmee",
  "preparation",
  "prete",
  "en_route",
  "livree",
  "refusee",
  "annulee",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const PAYMENT_METHODS = ["especes"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

/** Who triggered an `order_events` row. */
export const ACTOR_KINDS = ["staff", "customer", "guest", "system"] as const;
export type ActorKind = (typeof ACTOR_KINDS)[number];
