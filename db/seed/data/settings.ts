/** Restaurant info from the @la_dentelle_restaurant bio. */
export const RESTAURANT_INFO = {
  restaurantName: "La Dentelle",
  phone: "+213 (0) 784 17 54 86",
  conciergePhone: "+213 (0) 784 17 54 86",
  whatsapp: "+213 (0) 784 17 54 86",
  address: "Bd Krim Belkacem, Edimco (en face BNP Paribas), Béjaïa",
} as const;

/** 0 = no free delivery. */
export const FREE_DELIVERY_THRESHOLD = 0;

/**
 * Saturday to Thursday, 10:00 to midnight; closed on Friday.
 * `weekday`: 0 = Sunday … 6 = Saturday. A range with `closes <= opens` runs past midnight.
 */
export const OPENING_HOURS = [0, 1, 2, 3, 4, 6].map((weekday) => ({ weekday, opens: "10:00", closes: "00:00" }));

export const PROMO_RIBBON = {
  tag: "Nouveau",
  text: "Box repas pour entreprises, écoles et équipes : commandez par téléphone.",
  active: true,
} as const;
