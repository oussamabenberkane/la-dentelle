/**
 * Delivery zones. Names and ETAs from the mock `COMMUNES`, map points from `COMMUNE_COORDS`
 * (lib/tracking.ts), search aliases from `ALIASES` (DeliveryEstimator). Fee 600 DA everywhere.
 * "45 min" (Dely Ibrahim) becomes a 45–45 window.
 */
export const DELIVERY_ZONES = [
  {
    id: "hydra",
    name: "Hydra / Sidi Yahia",
    etaMin: 30,
    etaMax: 35,
    lat: 36.757,
    lng: 3.071,
    aliases: ["hydra", "sidi yahia", "bir mourad rais", "paradou"],
  },
  {
    id: "el-biar",
    name: "El Biar / Telemly",
    etaMin: 35,
    etaMax: 40,
    lat: 36.767,
    lng: 3.033,
    aliases: ["el biar", "telemly", "el mouradia", "mouradia"],
  },
  {
    id: "alger-centre",
    name: "Alger Centre / Didouche",
    etaMin: 40,
    etaMax: 45,
    lat: 36.773,
    lng: 3.06,
    aliases: ["alger centre", "alger", "didouche", "casbah", "bab el oued"],
  },
  {
    id: "ben-aknoun",
    name: "Ben Aknoun / Val d'Hydra",
    etaMin: 35,
    etaMax: 40,
    lat: 36.756,
    lng: 3.012,
    aliases: ["ben aknoun", "val d hydra", "val hydra"],
  },
  {
    id: "dely-ibrahim",
    name: "Dely Ibrahim / Chéraga",
    etaMin: 45,
    etaMax: 45,
    lat: 36.756,
    lng: 2.98,
    aliases: ["dely ibrahim", "cheraga", "ouled fayet"],
  },
] as const;

export const DELIVERY_FEE = 600;

/** Restaurant departure point (`ATELIER` in lib/tracking.ts). */
export const RESTAURANT_POINT = { lat: 36.731, lng: 3.016 } as const;
