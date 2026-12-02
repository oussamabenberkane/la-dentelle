/** Algerian test data and seeded accounts used across specs. */

export const DEMO_CUSTOMER = { email: "amine.benali@example.dz", password: "dentelle2025", fullName: "Amine Benali", phone: "550 48 92 11" } as const;

export const STAFF = {
  manager: "manager@dev.local",
  kitchen: "cuisine@dev.local",
  courier: "livreur@dev.local",
} as const;
export type StaffRole = keyof typeof STAFF;

/** Mobile numbers that must be accepted and normalised (05, 06, 07; with and without 0; +213; 00213; spaces and dashes). */
export const VALID_PHONES = ["0550 12 34 56", "550123456", "0661-23-45-67", "+213 770 12 34 56", "00213550123456", "0770123456"] as const;
/** Numbers that must be refused as an order contact (landline, too short, letters, wrong prefix). */
export const INVALID_PHONES = ["021 48 49 50", "0123456789", "55012", "abcdefghij", "0850123456"] as const;

export const GUEST = { fullName: "Invité Test", phone: "0550 11 22 33", email: "invite.test@example.dz", street: "12 rue Mohamed Belouizdad", building: "Bât. B, 2e étage" } as const;

/** Slugs of seeded products (see db/seed/data). */
export const SLUGS = { rechta: "rechta-imperiale", boureks: "trio-boureks", makrout: "makrout-el-louz-dziriettes" } as const;

/** Algiers bounding box accepted by POST /api/courier/position. */
export const ALGIERS_POINT = { lat: 36.7538, lng: 3.0422 } as const;

/** Storage key of the cart (slug + quantity only, never prices). */
export const CART_KEY = "ladentelle:v2";
