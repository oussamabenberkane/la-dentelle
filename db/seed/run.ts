/**
 * The seed itself (the CLI and its flags are in index.ts): deterministic and idempotent, it
 * loads the restaurant's real menu plus (outside production) demo accounts and orders. It inserts what is missing and never overwrites or deletes existing rows.
 *
 * Every row has a deterministic id (`seedUuid`, fixed slugs or fixed order numbers) and is inserted
 * with ON CONFLICT DO NOTHING, so running it twice changes nothing. The only exceptions: the demo
 * customer's password hash (re-hashed so the demo password always works) and the owner's staff
 * role. Everything runs in one transaction.
 *
 * Does not import `lib/data/*` (deleted in wave 4) nor `lib/server/*` (`server-only` throws in tsx).
 */
import { PRODUCT_NAMES_AR } from "./data/names-ar";
import { hashPassword } from "better-auth/crypto";
import { eq, sql } from "drizzle-orm";
import {
  account,
  categories,
  customerAddresses,
  heroSlides,
  homeSectionProducts,
  homeSections,
  labels,
  openingHours,
  productLabels,
  products,
  promoRibbon,
  settings,
  staffMembers,
  user,
} from "../schema";
import type { SeedDb, SeedTx } from "./client";
import { CATEGORIES, LABELS } from "./data/catalogue";
import { HERO_SLIDES, HOME_SECTIONS } from "./data/content";
import { DELIVERY_FEE, PLACES, RESTAURANT_POINT } from "./data/delivery";
import { AMINE, DEMO_PASSWORD, DEV_STAFF } from "./data/people";
import { PRODUCTS } from "./data/products";
import { FREE_DELIVERY_THRESHOLD, OPENING_HOURS, PROMO_RIBBON, RESTAURANT_INFO } from "./data/settings";
import { seedOrders } from "./orders";
import { seedUuid } from "./util";

export interface SeedOptions {
  /** Epoch ms "now" (live demo orders are placed relative to it). */
  now: number;
  /** Production: skip the dev staff. */
  isProd: boolean;
  /** Email of the first owner (lowercased by the seed); skipped with a warning when absent. */
  ownerEmail?: string;
  /** Key for guest tracking token hashes; guest orders get no token without it. */
  guestSecret?: string;
  /** Delete and re-create the seeded demo orders with fresh timestamps. */
  resetOrders: boolean;
  log: (msg: string) => void;
}

export async function seedCatalogue(tx: SeedTx) {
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
        nameAr: l.nameAr,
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
        nameAr: PRODUCT_NAMES_AR[p.slug] ?? "",
        shortName: p.shortName,
        categoryId: p.category,
        price: p.price,
        sizes: p.sizes,
        description: p.description,
        story: p.description,
        badge: p.badge ?? null,
        popularityBaseline: p.popularityBaseline,
        images: p.images,
        icon: p.icon,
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

export async function seedSettings(tx: SeedTx) {
  await tx
    .insert(settings)
    .values({
      id: 1,
      ...RESTAURANT_INFO,
      lat: RESTAURANT_POINT.lat,
      lng: RESTAURANT_POINT.lng,
      freeDeliveryThreshold: FREE_DELIVERY_THRESHOLD,
      deliveryFee: DELIVERY_FEE,
      orderingPaused: false,
    })
    .onConflictDoNothing();

  await tx
    .insert(openingHours)
    .values(OPENING_HOURS.map((h, i) => ({ id: seedUuid(`hours:${i}`), ...h })))
    .onConflictDoNothing();
}

export async function seedContent(tx: SeedTx) {
  await tx
    .insert(heroSlides)
    .values(
      HERO_SLIDES.map((s, i) => ({
        id: seedUuid(`hero:${i}`),
        ...s,
        secondaryCtaLabel: "secondaryCtaLabel" in s ? s.secondaryCtaLabel : null,
        secondaryCtaHref: "secondaryCtaHref" in s ? s.secondaryCtaHref : null,
        noteIcon: null,
        noteLabel: null,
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
        titleAr: s.titleAr,
        text: s.text,
        metaIcon: null,
        metaText: null,
        asideText: s.asideText,
        asideHref: s.asideHref,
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

/** Returns the staff ids by dev key (admin/courier) when they were seeded. */
async function seedStaff(tx: SeedTx, opts: SeedOptions) {
  const ids: Partial<Record<"admin" | "courier", string>> = {};

  const ownerEmail = opts.ownerEmail?.trim().toLowerCase();
  if (ownerEmail) {
    await tx
      .insert(staffMembers)
      .values({ id: seedUuid("staff:owner"), email: ownerEmail, role: "admin", displayName: "Administrateur", active: true })
      // The owner always keeps the admin role, even if the row existed already.
      .onConflictDoUpdate({ target: staffMembers.email, set: { role: "admin", active: true } });
    opts.log("owner staff row ensured for OWNER_EMAIL");
  } else {
    opts.log("WARNING: OWNER_EMAIL is not set, no owner row created. Set it in .env.local and re-run db:seed.");
  }

  if (opts.isProd) {
    opts.log("production: dev staff skipped");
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

async function seedCustomer(tx: SeedTx) {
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
        ...PLACES[a.placeId],
        street: a.street,
        building: a.building,
        instructions: a.instructions,
        icon: a.icon,
        isDefault: a.isDefault,
      })),
    )
    .onConflictDoNothing();

  return userId;
}

/** Runs the whole seed in one transaction. Returns what it did, for logging. */
export async function runSeed(db: SeedDb, opts: SeedOptions) {
  return db.transaction(async (tx) => {
    await seedCatalogue(tx);
    await seedSettings(tx);
    await seedContent(tx);
    const staff = await seedStaff(tx, opts);
    if (opts.isProd) {
      // The demo customer has a published password and the demo orders would skew the real figures.
      opts.log("production: demo customer and demo orders skipped");
      return { created: 0, guestLinks: [] as string[] };
    }
    const amineId = await seedCustomer(tx);
    if (!opts.guestSecret) opts.log("WARNING: GUEST_TOKEN_SECRET is not set: seeded guest orders get no tracking token.");
    return seedOrders(tx, { now: opts.now, staff, amineId, guestSecret: opts.guestSecret, resetOrders: opts.resetOrders });
  });
}
