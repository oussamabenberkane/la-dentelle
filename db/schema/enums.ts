import { pgEnum } from "drizzle-orm/pg-core";
import {
  ACTOR_KINDS,
  ADDRESS_ICONS,
  CHANGE_PREFERENCES,
  ORDER_STATUSES,
  PAYMENT_METHODS,
  PRODUCT_AVAILABILITIES,
  PROMO_KINDS,
  STAFF_ROLES,
  TONES,
} from "../../lib/contracts/enums";

export const changePreferenceEnum = pgEnum("change_preference", CHANGE_PREFERENCES);
export const addressIconEnum = pgEnum("address_icon", ADDRESS_ICONS);
export const staffRoleEnum = pgEnum("staff_role", STAFF_ROLES);
export const toneEnum = pgEnum("ui_tone", TONES);
export const availabilityEnum = pgEnum("product_availability", PRODUCT_AVAILABILITIES);
export const promoKindEnum = pgEnum("promo_kind", PROMO_KINDS);
export const orderStatusEnum = pgEnum("order_status", ORDER_STATUSES);
export const paymentMethodEnum = pgEnum("payment_method", PAYMENT_METHODS);
export const actorKindEnum = pgEnum("actor_kind", ACTOR_KINDS);
