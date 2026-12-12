/** Add idempotent sample data for the admin UI without changing catalogue or site content. */
import { eq } from "drizzle-orm";
import { customerAddresses, orderEvents, orderLines, orders, products, staffMembers, user } from "../schema";
import type { ProductSize } from "../schema/catalogue";
import type { OrderStatus } from "../../lib/contracts/enums";
import { connect } from "./client";
import { PLACES } from "./data/delivery";
import { seedUuid } from "./util";

const DAY = 86_400_000;
const MINUTE = 60_000;
const customers = [
  { first: "Démo Lina", last: "Bensaïd", phone: "500000101", place: "edimco" },
  { first: "Démo Samir", last: "Haddad", phone: "500000102", place: "ihaddaden" },
  { first: "Démo Inès", last: "Rahmani", phone: "500000103", place: "centre-ville" },
  { first: "Démo Youssef", last: "Mansouri", phone: "500000104", place: "sidi-ahmed" },
] as const;
const path: OrderStatus[] = ["en_attente", "confirmee", "preparation", "prete", "en_route", "livree"];
type SampleOrder = { status: OrderStatus; createdAt: Date; customerIndex: number | null };

function samples(now: number): SampleOrder[] {
  const active: OrderStatus[] = ["en_attente", "confirmee", "preparation", "prete", "en_route"];
  return [
    ...active.map((status, i) => ({ status, createdAt: new Date(now - (5 + i * 9) * MINUTE), customerIndex: i === 0 ? null : i % customers.length })),
    ...Array.from({ length: 3 }, (_, i) => ({ status: "livree" as const, createdAt: new Date(now - (120 + i * 110) * MINUTE), customerIndex: i % customers.length })),
    ...Array.from({ length: 24 }, (_, i) => ({ status: "livree" as const, createdAt: new Date(now - (1 + i) * DAY - (i % 5) * 70 * MINUTE), customerIndex: i % 6 === 0 ? null : i % customers.length })),
    { status: "refusee", createdAt: new Date(now - 2 * DAY), customerIndex: null },
    { status: "annulee", createdAt: new Date(now - 6 * DAY), customerIndex: 2 },
  ];
}

async function main() {
  if (process.env.NODE_ENV === "production" && !process.argv.includes("--force")) {
    throw new Error("Refusing to seed with NODE_ENV=production. Pass --force to add admin sample data there.");
  }
  const { db, close } = connect();
  try {
    const result = await db.transaction(async (tx) => {
      const menu = await tx.select({ slug: products.slug, name: products.name, price: products.price, sizes: products.sizes, images: products.images }).from(products).orderBy(products.slug);
      if (menu.length < 3) throw new Error("The existing menu needs at least 3 products before adding sample orders.");
      const couriers = await tx.select({ id: staffMembers.id }).from(staffMembers).where(eq(staffMembers.role, "courier"));
      const courierId = couriers[0]?.id ?? null;
      const now = Date.now();
      let createdCustomers = 0;
      for (const [i, c] of customers.entries()) {
        const id = `admin-sample-customer-${i + 1}`;
        const createdAt = new Date(now - (28 - i * 5) * DAY);
        const inserted = await tx.insert(user).values({ id, name: `${c.first} ${c.last}`, firstName: c.first, lastName: c.last, email: `admin.sample.${i + 1}@example.invalid`, phone: c.phone, emailVerified: false, consentAt: createdAt, createdAt, updatedAt: createdAt }).onConflictDoNothing().returning({ id: user.id });
        if (inserted.length) createdCustomers++;
        await tx.insert(customerAddresses).values({ id: seedUuid(`admin-sample-address-${i}`), userId: id, label: "Adresse démo", ...PLACES[c.place], street: `${12 + i}, Rue de la Démonstration`, building: `Bâtiment ${i + 1}`, icon: "home", isDefault: true }).onConflictDoNothing();
      }
      let createdOrders = 0;
      for (const [i, sample] of samples(now).entries()) {
        const id = `LD-${String(95001 + i)}`;
        const customer = sample.customerIndex === null ? null : customers[sample.customerIndex];
        const place = PLACES[customer?.place ?? "edimco"];
        const selected = [menu[(i * 3) % menu.length], menu[(i * 3 + 1) % menu.length]];
        const lines = selected.map((p, j) => {
          const size = (p.sizes as ProductSize[])[0];
          return { id: seedUuid(`admin-sample-line-${i}-${j}`), orderId: id, productSlug: p.slug, name: size ? `${p.name} · ${size.label}` : p.name, size: size?.id ?? null, unitPrice: size?.price ?? p.price, quantity: j === 0 ? 1 + (i % 2) : 1, image: p.images[0] ?? null, position: j };
        });
        const subtotal = lines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0);
        const deliveryFee = subtotal >= 2000 ? 0 : 300;
        const t = sample.createdAt.getTime();
        const reached = sample.status === "refusee" || sample.status === "annulee" ? ["en_attente", sample.status] as OrderStatus[] : path.slice(0, path.indexOf(sample.status) + 1);
        const offsets: Partial<Record<OrderStatus, number>> = { en_attente: 0, confirmee: 3, preparation: 7, prete: 24, en_route: 29, livree: 52, refusee: 4, annulee: 9 };
        const at = (status: OrderStatus) => reached.includes(status) ? new Date(t + (offsets[status] ?? 0) * MINUTE) : null;
        const inserted = await tx.insert(orders).values({
          id, userId: customer ? `admin-sample-customer-${sample.customerIndex! + 1}` : null, status: sample.status,
          contactName: customer ? `${customer.first} ${customer.last}` : "Démo Invité", contactPhone: customer?.phone ?? `500001${String(i).padStart(3, "0")}`,
          email: customer ? `admin.sample.${sample.customerIndex! + 1}@example.invalid` : null,
          addressLabel: customer ? "Adresse démo" : null, area: place.area, street: `${12 + i}, Rue de la Démonstration`, building: `Bâtiment ${i % 5 + 1}`, instructions: i % 4 === 0 ? "Appeler à l'arrivée" : "",
          destLat: place.lat, destLng: place.lng, changePreference: i % 3 === 0 ? "1000" : "exact", subtotal, deliveryFee, total: subtotal + deliveryFee,
          handoverCode: String(100 + i), etaAt: reached.includes("confirmee") ? new Date(t + 55 * MINUTE) : null,
          courierStaffId: reached.includes("en_route") ? courierId : null,
          confirmedAt: at("confirmee"), preparationAt: at("preparation"), readyAt: at("prete"), pickedUpAt: at("en_route"), deliveredAt: at("livree"), refusedAt: at("refusee"), cancelledAt: at("annulee"),
          refusalReason: sample.status === "refusee" ? "Commande démo : rupture de stock" : null,
          cancelReason: sample.status === "annulee" ? "Commande démo : demande du client" : null,
          createdAt: sample.createdAt, updatedAt: new Date(t + (offsets[sample.status] ?? 0) * MINUTE),
        }).onConflictDoNothing().returning({ id: orders.id });
        if (!inserted.length) continue;
        createdOrders++;
        await tx.insert(orderLines).values(lines);
        await tx.insert(orderEvents).values(reached.map((status, step) => ({
          id: seedUuid(`admin-sample-event-${i}-${status}`), orderId: id, fromStatus: step ? reached[step - 1] : null, toStatus: status,
          actorKind: step === 0 ? (customer ? "customer" as const : "guest" as const) : "system" as const,
          actorUserId: step === 0 && customer ? `admin-sample-customer-${sample.customerIndex! + 1}` : null,
          reason: status === "refusee" ? "Commande démo : rupture de stock" : status === "annulee" ? "Commande démo : demande du client" : null,
          at: new Date(t + (offsets[status] ?? 0) * MINUTE),
        })));
      }
      return { createdCustomers, createdOrders };
    });
    console.log(`[admin-sample] Added ${result.createdCustomers} customers and ${result.createdOrders} orders. Existing rows and menu were untouched.`);
  } finally {
    await close();
  }
}

main().catch((error) => { console.error("[admin-sample]", error); process.exitCode = 1; });
