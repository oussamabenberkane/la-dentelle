import "server-only";
import { and, asc, desc, eq, isNull, ne } from "drizzle-orm";
import { account, customerAddresses, deliveryZones, favorites, products, user } from "@/db/schema";
import type { AddressDTO, AuthProvider, CustomerProfileDTO } from "@/lib/contracts/account";
import { requireCustomer } from "../auth/dal";
import { AuthError } from "../auth/errors";
import { getDb } from "../db";

/**
 * The signed-in customer's own data. Read at request time (behind <Suspense>, never `use cache`):
 * personal data stays out of the shared server cache. Throws `AuthError` when signed out (pages
 * normally check `getViewer()` first and redirect to `/connexion`).
 */

const PROVIDERS: readonly AuthProvider[] = ["credential", "google", "facebook"];

/** Builds the profile DTO for a user id (no authorization: callers have already authorized). */
export async function loadCustomerProfile(userId: string): Promise<CustomerProfileDTO> {
  const db = getDb();
  const [row] = await db.select().from(user).where(and(eq(user.id, userId), isNull(user.deletedAt))).limit(1);
  if (!row) throw new AuthError("UNAUTHENTICATED");

  const [addressRows, accountRows] = await Promise.all([
    db
      .select({
        id: customerAddresses.id,
        label: customerAddresses.label,
        zoneId: customerAddresses.communeId,
        zoneName: deliveryZones.name,
        street: customerAddresses.street,
        building: customerAddresses.building,
        instructions: customerAddresses.instructions,
        icon: customerAddresses.icon,
        isDefault: customerAddresses.isDefault,
      })
      .from(customerAddresses)
      .innerJoin(deliveryZones, eq(customerAddresses.communeId, deliveryZones.id))
      .where(eq(customerAddresses.userId, userId))
      .orderBy(desc(customerAddresses.isDefault), asc(customerAddresses.createdAt)),
    db.select({ providerId: account.providerId }).from(account).where(eq(account.userId, userId)),
  ]);

  const addresses: AddressDTO[] = addressRows;
  const providers = [...new Set(accountRows.map((a) => a.providerId))].filter((p): p is AuthProvider =>
    (PROVIDERS as readonly string[]).includes(p),
  );
  const [firstFromName = "", ...restFromName] = row.name.trim().split(/\s+/);

  return {
    id: row.id,
    firstName: row.firstName?.trim() || firstFromName,
    lastName: row.lastName?.trim() || restFromName.join(" "),
    email: row.email,
    phone: row.phone,
    changePreference: row.changePreference,
    memberSince: row.createdAt.getTime(),
    providers,
    addresses,
    defaultAddressId: addresses.find((a) => a.isDefault)?.id ?? null,
  };
}

export async function getMyProfile(): Promise<CustomerProfileDTO> {
  const viewer = await requireCustomer();
  return loadCustomerProfile(viewer.userId);
}

/** Slugs of the viewer's favourites that are still on the menu (archived and hidden products are skipped). */
export async function loadFavoriteSlugs(userId: string): Promise<string[]> {
  const rows = await getDb()
    .select({ slug: products.slug })
    .from(favorites)
    .innerJoin(products, eq(favorites.productId, products.id))
    .where(and(eq(favorites.userId, userId), isNull(products.archivedAt), ne(products.availability, "hidden")))
    .orderBy(desc(favorites.createdAt));
  return rows.map((r) => r.slug);
}

export async function getMyFavorites(): Promise<string[]> {
  const viewer = await requireCustomer();
  return loadFavoriteSlugs(viewer.userId);
}
