import type { PlaceId } from "./delivery";
import { DAY } from "../util";

/**
 * Seed orders. The three history orders come from the mock `SEED_ORDERS` (same ids, lines, codes);
 * the four board orders (one per active status) are new, for the kitchen board and the courier screen.
 *
 * Timing: `created` is either an absolute date (history, deterministic) or `minutesAgo` relative
 * to the moment the seed runs (live orders, so the board looks current; re-run with
 * `--reset-orders` to refresh them). `offsets` are minutes after creation at which each status was reached.
 *
 * Amounts are computed by the seeder from the products' prices and the delivery fee, with the
 * free-delivery threshold (like the server will do).
 */

/** The mock's fixed reference instant: 20 Nov 2026, 20:02 Algiers (UTC+1). */
const SEED_NOW = Date.UTC(2026, 10, 20, 19, 2);

export type SeedStatus = "en_attente" | "confirmee" | "preparation" | "prete" | "en_route" | "livree";

export interface SeedOrder {
  id: string;
  status: SeedStatus;
  /** Demo customer, or null for a guest order. */
  customer: "amine" | null;
  contact: { fullName: string; phone: string };
  email: string | null;
  address: { label: string | null; placeId: PlaceId; street: string; building: string; instructions: string };
  changePreference: "exact" | "2000" | "1000" | "5000";
  lines: { slug: string; quantity: number }[];
  handoverCode: string;
  created: { at: number } | { minutesAgo: number };
  /** Minutes after creation when each status was reached (en_attente is the creation itself). */
  offsets: Partial<Record<Exclude<SeedStatus, "en_attente">, number>>;
  /** ETA in minutes after creation (set once confirmed). */
  etaMinutes?: number;
  /** Assigned to the dev courier (when dev staff exist). */
  courier: boolean;
}

const AMINE_PHONE = "550489211";
const PINS = {
  label: "Résidence Les Pins",
  placeId: "hydra" as const,
  street: "14, Chemin Abdelkader Gadouche",
  building: "Résidence Les Pins, 3ème étage, Apt 14",
  instructions: "Sonnette Benali, interphone à gauche",
};

export const SEED_ORDERS: SeedOrder[] = [
  // ------------------------------------------------------------ Amine: en route (the /suivi demo)
  {
    id: "LD-84920",
    status: "en_route",
    customer: "amine",
    contact: { fullName: "Amine Benali", phone: AMINE_PHONE },
    email: "amine.benali@example.dz",
    address: PINS,
    changePreference: "2000",
    lines: [
      { slug: "rechta-imperiale", quantity: 1 },
      { slug: "couscous-royal-constantinois", quantity: 1 },
      { slug: "kesra-khobz-dar", quantity: 1 },
    ],
    handoverCode: "749",
    created: { minutesAgo: 38 },
    offsets: { confirmee: 2, preparation: 4, prete: 18, en_route: 22 },
    etaMinutes: 56,
    courier: true,
  },
  // ------------------------------------------------------------ Amine: delivered history
  {
    id: "LD-79102",
    status: "livree",
    customer: "amine",
    contact: { fullName: "Amine Benali", phone: AMINE_PHONE },
    email: "amine.benali@example.dz",
    address: { ...PINS, instructions: "" },
    changePreference: "exact",
    lines: [
      { slug: "tajine-lham-lahlou", quantity: 1 },
      { slug: "trio-boureks", quantity: 1 },
      { slug: "the-menthe-timimoun", quantity: 2 },
    ],
    handoverCode: "318",
    created: { at: SEED_NOW - 37 * DAY },
    offsets: { confirmee: 3, preparation: 6, prete: 30, en_route: 34, livree: 55 },
    etaMinutes: 55,
    courier: true,
  },
  {
    id: "LD-74311",
    status: "livree",
    customer: "amine",
    contact: { fullName: "Amine Benali", phone: AMINE_PHONE },
    email: "amine.benali@example.dz",
    address: {
      label: "Bureau",
      placeId: "hydra" as const,
      street: "Rue Tripoli, Sidi Yahia",
      building: "Bâtiment Turquoise, 4ème étage",
      instructions: "",
    },
    changePreference: "1000",
    lines: [
      { slug: "makrout-el-louz-dziriettes", quantity: 1 },
      { slug: "grand-plateau-patisseries", quantity: 1 },
      { slug: "cherbet-citron-boufarik", quantity: 1 },
    ],
    handoverCode: "552",
    created: { at: SEED_NOW - 53 * DAY },
    offsets: { confirmee: 2, preparation: 5, prete: 20, en_route: 24, livree: 48 },
    etaMinutes: 50,
    courier: true,
  },
  // ------------------------------------------------------------ Board: one order per active status
  {
    id: "LD-90101",
    status: "en_attente",
    customer: null,
    contact: { fullName: "Yacine Merabet", phone: "661203344" },
    email: null,
    address: { label: null, placeId: "el-biar", street: "12, Rue Hamdani Adda", building: "2ème étage, porte gauche", instructions: "Appeler à l'arrivée" },
    changePreference: "1000",
    lines: [
      { slug: "matlouh-poulet-hmiss", quantity: 2 },
      { slug: "the-menthe-timimoun", quantity: 1 },
    ],
    handoverCode: "4821",
    created: { minutesAgo: 3 },
    offsets: {},
    courier: false,
  },
  {
    id: "LD-90102",
    status: "confirmee",
    customer: "amine",
    contact: { fullName: "Amine Benali", phone: AMINE_PHONE },
    email: "amine.benali@example.dz",
    address: PINS,
    changePreference: "2000",
    lines: [
      { slug: "tcharek-samsa-miel", quantity: 1 },
      { slug: "mhalbi-fleur-oranger", quantity: 2 },
    ],
    handoverCode: "635",
    created: { minutesAgo: 12 },
    offsets: { confirmee: 2 },
    etaMinutes: 45,
    courier: false,
  },
  {
    id: "LD-90103",
    status: "preparation",
    customer: null,
    contact: { fullName: "Nadia Cherif", phone: "770123456" },
    email: "nadia.cherif@example.dz",
    address: { label: null, placeId: "alger-centre", street: "Boulevard Didouche Mourad", building: "Immeuble 18, 5ème étage", instructions: "" },
    changePreference: "exact",
    lines: [
      { slug: "couscous-royal-constantinois", quantity: 1 },
      { slug: "cherbet-citron-boufarik", quantity: 1 },
    ],
    handoverCode: "902",
    created: { minutesAgo: 25 },
    offsets: { confirmee: 2, preparation: 6 },
    etaMinutes: 55,
    courier: true,
  },
  {
    id: "LD-90104",
    status: "prete",
    customer: null,
    contact: { fullName: "Karim Bouzid", phone: "551987654" },
    email: null,
    address: { label: null, placeId: "ben-aknoun", street: "Cité des Annasser", building: "Bâtiment C, rez-de-chaussée", instructions: "Portail vert" },
    changePreference: "5000",
    lines: [
      { slug: "trio-boureks", quantity: 1 },
      { slug: "chorba-frik-boureks", quantity: 1 },
    ],
    handoverCode: "317",
    created: { minutesAgo: 40 },
    offsets: { confirmee: 3, preparation: 8, prete: 28 },
    etaMinutes: 50,
    courier: true,
  },
];
