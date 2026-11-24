/**
 * Demo customer and dev staff. Customer data comes from the mock `lib/data/seed.ts` (SEED_USER).
 * Loyalty points and the OTP flow are gone (removed in v1).
 */

export const DEMO_PASSWORD = "dentelle2025";

export const AMINE = {
  id: "seed-user-amine",
  firstName: "Amine",
  lastName: "Benali",
  email: "amine.benali@example.dz",
  /** 9 national digits. */
  phone: "550489211",
  changePreference: "2000",
  /** Member since 14 March 2022. */
  memberSince: Date.UTC(2022, 2, 14),
  addresses: [
    {
      key: "pins",
      label: "Résidence Les Pins",
      zoneId: "hydra",
      street: "14, Chemin Abdelkader Gadouche",
      building: "Résidence Les Pins, 3ème étage, Apt 14",
      instructions: "Sonnette Benali, interphone à gauche",
      icon: "home",
      isDefault: true,
    },
    {
      key: "bureau",
      label: "Bureau",
      zoneId: "hydra",
      street: "Rue Tripoli, Sidi Yahia",
      building: "Bâtiment Turquoise, 4ème étage",
      instructions: "Accueil au rez-de-chaussée",
      icon: "work",
      isDefault: false,
    },
    {
      key: "villa",
      label: "Villa Familiale",
      zoneId: "alger-centre",
      street: "Boulevard Mohamed V",
      building: "Villa Numidia",
      instructions: "",
      icon: "villa",
      isDefault: false,
    },
  ],
  /** Favourites for the demo account. */
  favorites: ["rechta-imperiale", "makrout-el-louz-dziriettes", "matlouh-agneau-confit"],
} as const;

/** Personal welcome code of the demo customer (500 DA off ≥ 2 000 DA, 30 days: see the assumption in settings). */
export const AMINE_WELCOME_CODE = "BIENVENUE-AMINE";

/** Dev-only staff (never seeded in production). Sign in with ALLOW_DEV_STAFF_LOGIN=true. */
export const DEV_STAFF = [
  { key: "manager", email: "manager@dev.local", role: "manager", displayName: "Gérant (dev)", phone: null, vehicle: null },
  { key: "kitchen", email: "cuisine@dev.local", role: "kitchen", displayName: "Cuisine (dev)", phone: null, vehicle: null },
  {
    key: "courier",
    email: "livreur@dev.local",
    role: "courier",
    displayName: "Mehdi K.",
    phone: "+213 (0) 550 77 31 04",
    vehicle: "Scooter Électrique #04",
  },
] as const;
