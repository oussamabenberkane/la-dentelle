import "server-only";
import { del } from "@vercel/blob";
import { heroSlides, products } from "@/db/schema";
import { getDb } from "../db";
import { env } from "../env";
import { isBlobUrl } from "./urls";

/**
 * Removes Vercel Blob files that an edit just orphaned (an image replaced or dropped).
 *
 * Safety rules:
 *  - only public Blob URLs are ever deleted; local `/images/...` files and any other URL are ignored;
 *  - a file still referenced by any product or hero slide is kept (the same photo may be reused);
 *  - best effort: it never throws (a failed delete only leaves an orphan file, which costs nothing
 *    but storage), and it is a no-op when no Blob token is configured (local development).
 *
 * Call it AFTER the database write has committed, ideally inside `after()`:
 *   after(() => deleteOrphanedBlobs(removedImages));
 */
export async function deleteOrphanedBlobs(candidates: readonly string[]): Promise<{ deleted: number }> {
  try {
    const token = env.BLOB_READ_WRITE_TOKEN;
    if (!token) return { deleted: 0 };

    const urls = [...new Set(candidates.filter(isBlobUrl))];
    if (urls.length === 0) return { deleted: 0 };

    const db = getDb();
    const [productRows, slideRows] = await Promise.all([
      db.select({ images: products.images }).from(products),
      db.select({ image: heroSlides.image }).from(heroSlides),
    ]);
    const inUse = new Set<string>([...productRows.flatMap((r) => r.images), ...slideRows.map((r) => r.image)]);

    const orphans = urls.filter((u) => !inUse.has(u));
    if (orphans.length === 0) return { deleted: 0 };

    await del(orphans, { token });
    return { deleted: orphans.length };
  } catch (error) {
    // Never log URLs or tokens: the message is enough to diagnose.
    console.error("[uploads] orphan cleanup failed:", error instanceof Error ? error.message : "unknown");
    return { deleted: 0 };
  }
}

/** Images present in `before` and absent from `after` (what an edit removed). */
export function removedImages(before: readonly string[], after: readonly string[]): string[] {
  const keep = new Set(after);
  return before.filter((src) => !keep.has(src));
}
