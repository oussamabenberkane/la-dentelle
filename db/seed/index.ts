/**
 * `corepack pnpm db:seed` — deterministic, idempotent seed reproducing today's mock data.
 *
 *   db:seed                  insert what is missing; never overwrites or deletes existing rows
 *   db:seed -- --reset-orders   also re-create the seeded demo orders with fresh timestamps
 *   db:seed -- --force          allow running with NODE_ENV=production
 *
 * Every row has a deterministic id (`seedUuid`, fixed slugs or fixed order numbers) and is inserted
 * with ON CONFLICT DO NOTHING, so running it twice changes nothing. The only exceptions: the demo
 * customer's password hash (re-hashed so the demo password always works) and the owner's staff
 * role. Everything runs in one transaction.
 *
 * ASSUMPTIONS the owner should review (marked in db/seed/data/settings.ts): opening hours and the
 * welcome promo (500 DA off ≥ 2 000 DA, 30 days).
 *
 * Does not import `lib/data/*` (deleted in wave 4) nor `lib/server/*` (`server-only` throws in tsx).
 */
import { hashPassword } from "better-auth/crypto";
import { eq, sql } from "drizzle-orm";
import {
  account,
  categories,
  customerAddresses,
  deliveryZones,
  favorites,
  heroSlides,
  homeSectionProducts,
  homeSections,
  labels,
  openingHours,
  productLabels,
  products,
  promoCodes,
  promoRibbon,
  settings,
  staffMembers,
  user,
} from "../schema";
import { connect, type SeedTx } from "./client";
import { CATEGORIES, LABELS } from "./data/catalogue";
import { HERO_SLIDES, HOME_SECTIONS } from "./data/content";
import { DELIVERY_FEE, DELIVERY_ZONES, RESTAURANT_POINT } from "./data/delivery";
import { AMINE, AMINE_WELCOME_CODE, DEMO_PASSWORD, DEV_STAFF } from "./data/people";
import { PRODUCTS } from "./data/products";
import { FREE_DELIVERY_THRESHOLD, OPENING_HOURS, PROMO_RIBBON, RESTAURANT_INFO, WELCOME_PROMO } from "./data/settings";
import { seedOrders } from "./orders";
import { DAY, seedUuid } from "./util";

const args = new Set(process.argv.slice(2));
const FORCE = args.has("--force");
const RESET_ORDERS = args.has("--reset-orders");
const IS_PROD = process.env.NODE_ENV === "production";

const log = (msg: string) => console.log(`[seed] ${msg}`);

async function seedCatalogue(tx: SeedTx) {
  await tx
    .insert(categories)
    .values(CATEGORIES.map((c, i) => ({ ...c, sort: i })))
    .onConflictDoNothing();

  await tx
    .insert(labels)
    .values(
      LABELS.map((l, i) => ({
        id: l.id,
        name: l.name,
        tone: l.tone,
        icon: "icon" in l ? l.icon : null,
        sort: i,
      })),
    )
    .onConflictDoNothing();

  await tx
    .insert(products)
    .values(
      PRODUCTS.map((p, i) => ({
        id: seedUuid(`product:${p.slug}`),
        slug: p.slug,
        name: p.name,
        shortName: p.shortName,
        categoryId: p.category,
        price: p.price,
        subtitle: p.subtitle,
        description: p.description,
        story: p.story,
        badge: p.badge ?? null,
        origin: p.origin,
        locality: p.locality,
        pairing: p.pairing,
        unit: p.unit ?? null,
        tags: p.tags,
        prepMinutes: p.prepMinutes,
        popularityBaseline: p.popularityBaseline,
        images: p.images,
        icon: p.icon ?? null,
        ingredients: p.ingredients,
        allergens: p.allergens,
        serves: p.serves,
        availability: "available" as const,
        sort: i,
      })),
    )
    .onConflictDoNothing();

  await tx
    .insert(productLabels)
    .values(
      PRODUCTS.flatMap((p) =>
        p.labels.map((labelId, i) => ({ productId: seedUuid(`product:${p.slug}`), labelId, sort: i })),
      ),
    )
    .onConflictDoNothing();
}

async function seedDelivery(tx: SeedTx) {
  await tx
    .insert(deliveryZones)
    .values(
      DELIVERY_ZONES.map((z, i) => ({
        id: z.id,
        name: z.name,
        aliases: [...z.aliases],
        fee: DELIVERY_FEE,
        etaMin: z.etaMin,
        etaMax: z.etaMax,
        lat: z.lat,
        lng: z.lng,
        active: true,
        sort: i,
      })),
    )
    .onConflictDoNothing();
}

async function seedSettings(tx: SeedTx) {
  await tx
    .insert(settings)
    .values({
      id: 1,
      ...RESTAURANT_INFO,
      lat: RESTAURANT_POINT.lat,
      lng: RESTAURANT_POINT.lng,
      freeDeliveryThreshold: FREE_DELIVERY_THRESHOLD,
      orderingPaused: false,
      welcomePromoActive: WELCOME_PROMO.active,
      welcomePromoKind: WELCOME_PROMO.kind,
      welcomePromoValue: WELCOME_PROMO.value,
      welcomePromoMinSubtotal: WELCOME_PROMO.minSubtotal,
      welcomePromoValidDays: WELCOME_PROMO.validDays,
    })
    .onConflictDoNothing();

  await tx
    .insert(openingHours)
    .values(OPENING_HOURS.map((h, i) => ({ id: seedUuid(`hours:${i}`), ...h })))
    .onConflictDoNothing();
}

async function seedContent(tx: SeedTx) {
  await tx
    .insert(heroSlides)
    .values(
      HERO_SLIDES.map((s, i) => ({
        id: seedUuid(`hero:${i}`),
        ...s,
        secondaryCtaLabel: "secondaryCtaLabel" in s ? s.secondaryCtaLabel : null,
        secondaryCtaHref: "secondaryCtaHref" in s ? s.secondaryCtaHref : null,
        noteIcon: "noteIcon" in s ? s.noteIcon : null,
        noteLabel: "noteLabel" in s ? s.noteLabel : null,
        sort: i,
        active: true,
      })),
    )
    .onConflictDoNothing();

  await tx.insert(promoRibbon).values({ id: 1, ...PROMO_RIBBON }).onConflictDoNothing();

  await tx
    .insert(homeSections)
    .values(
      HOME_SECTIONS.map((s, i) => ({
        key: s.key,
        kicker: s.kicker,
        kickerTone: s.kickerTone,
        title: s.title,
        text: s.text,
        metaIcon: "metaIcon" in s ? s.metaIcon : null,
        metaText: s.metaText,
        asideText: s.asideText,
        asideHref: "asideHref" in s ? s.asideHref : null,
        sort: i,
        active: true,
      })),
    )
    .onConflictDoNothing();

  await tx
    .insert(homeSectionProducts)
    .values(
      HOME_SECTIONS.flatMap((s) =>
        s.slugs.map((slug, i) => ({ sectionKey: s.key, productId: seedUuid(`product:${slug}`), sort: i })),
      ),
    )
    .onConflictDoNothing();
}

/** Returns the staff ids by dev key (courier/manager/kitchen) when they were seeded. */
async function seedStaff(tx: SeedTx) {
  const ids: Partial<Record<"manager" | "kitchen" | "courier", string>> = {};

  const ownerEmail = process.env.OWNER_EMAIL?.trim().toLowerCase();
  if (ownerEmail) {
    await tx
      .insert(staffMembers)
      .values({ id: seedUuid("staff:owner"), email: ownerEmail, role: "owner", displayName: "Propriétaire", active: true })
      // The owner always keeps the owner role, even if the row existed already.
      .onConflictDoUpdate({ target: staffMembers.email, set: { role: "owner", active: true } });
    log(`owner staff row ensured for OWNER_EMAIL`);
  } else {
    log(`WARNING: OWNER_EMAIL is not set, no owner row created. Set it in .env.local and re-run db:seed.`);
  }

  if (IS_PROD) {
    log("production: dev staff skipped");
    return ids;
  }
  for (const s of DEV_STAFF) {
    const id = seedUuid(`staff:${s.key}`);
    await tx
      .insert(staffMembers)
      .values({ id, email: s.email, role: s.role, displayName: s.displayName, phone: s.phone, vehicle: s.vehicle, active: true })
      .onConflictDoNothing();
    // Resolve the real id (a row with this email may pre-exist with another id).
    const [row] = await tx.select({ id: staffMembers.id }).from(staffMembers).where(eq(staffMembers.email, s.email));
    ids[s.key] = row?.id ?? id;
  }
  return ids;
}

async function seedCustomer(tx: SeedTx, now: number) {
  await tx
    .insert(user)
    .values({
      id: AMINE.id,
      name: `${AMINE.firstName} ${AMINE.lastName}`,
      email: AMINE.email,
      emailVerified: true,
      firstName: AMINE.firstName,
      lastName: AMINE.lastName,
      phone: AMINE.phone,
      changePreference: AMINE.changePreference,
      consentAt: new Date(AMINE.memberSince),
      createdAt: new Date(AMINE.memberSince),
      updatedAt: new Date(AMINE.memberSince),
    })
    .onConflictDoNothing();

  // Resolve the real id (a user with this email may pre-exist with another id).
  const [existing] = await tx.select({ id: user.id }).from(user).where(eq(user.email, AMINE.email));
  const userId = existing?.id ?? AMINE.id;

  // Credential account: hashed with Better Auth's own scrypt hasher, so sign-in accepts it.
  // Re-hashed on every run (salted) so the demo password always works.
  const password = await hashPassword(DEMO_PASSWORD);
  await tx
    .insert(account)
    .values({
      id: "seed-account-amine-credential",
      accountId: userId,
      providerId: "credential",
      userId,
      password,
      createdAt: new Date(AMINE.memberSince),
    })
    .onConflictDoUpdate({ target: account.id, set: { password, updatedAt: sql`now()` } });

  await tx
    .insert(customerAddresses)
    .values(
      AMINE.addresses.map((a) => ({
        id: seedUuid(`address:amine:${a.key}`),
        userId,
        label: a.label,
        communeId: a.zoneId,
        street: a.street,
        building: a.building,
        instructions: a.instructions,
        icon: a.icon,
        isDefault: a.isDefault,
      })),
    )
    .onConflictDoNothing();

  await tx
    .insert(favorites)
    .values(AMINE.favorites.map((slug) => ({ id: seedUuid(`favorite:amine:${slug}`), userId, productId: seedUuid(`product:${slug}`) })))
    .onConflictDoNothing();

  await tx
    .insert(promoCodes)
    .values({
      id: seedUuid("promo:welcome:amine"),
      code: AMINE_WELCOME_CODE,
      kind: WELCOME_PROMO.kind,
      value: WELCOME_PROMO.value,
      minSubtotal: WELCOME_PROMO.minSubtotal,
      endsAt: new Date(now + WELCOME_PROMO.validDays * DAY),
      maxRedemptions: 1,
      perCustomerLimit: 1,
      active: true,
      ownerUserId: userId,
      isWelcome: true,
    })
    .onConflictDoNothing();

  return userId;
}

async function main() {
  if (IS_PROD && !FORCE) {
    throw new Error("Refusing to seed with NODE_ENV=production. Re-run with --force if you really mean it.");
  }
  const now = Date.now();
  const { db, close } = connect();
  try {
    const summary = await db.transaction(async (tx) => {
      await seedCatalogue(tx);
      await seedDelivery(tx);
      await seedSettings(tx);
      await seedContent(tx);
      const staff = await seedStaff(tx);
      const amineId = await seedCustomer(tx, now);
      const guestSecret = process.env.GUEST_TOKEN_SECRET || undefined;
      if (!guestSecret) log("WARNING: GUEST_TOKEN_SECRET is not set: seeded guest orders get no tracking token.");
      return seedOrders(tx, { now, staff, amineId, guestSecret, resetOrders: RESET_ORDERS });
    });
    log(`done. ${summary.created} order(s) created${RESET_ORDERS ? " (orders reset)" : ""}.`);
    log(`demo customer: amine.benali@example.dz / ${DEMO_PASSWORD}`);
    if (!IS_PROD) log(`dev staff (ALLOW_DEV_STAFF_LOGIN=true): ${DEV_STAFF.map((s) => s.email).join(", ")}`);
    for (const link of summary.guestLinks) log(`guest tracking: ${link}`);
  } finally {
    await close();
  }
}

main().catch((err) => {
  console.error("[seed] failed:", err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
