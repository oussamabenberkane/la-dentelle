"use server";

import { eq, inArray } from "drizzle-orm";
import { after } from "next/server";
import { heroSlides, homeSectionProducts, homeSections, products, promoRibbon } from "@/db/schema";
import { CACHE_TAGS } from "@/lib/contracts/cache-tags";
import {
  RibbonInputSchema,
  SaveHeroSlidesInputSchema,
  SaveHomeSectionsInputSchema,
  type RibbonDTO,
  type RibbonInput,
  type SaveHeroSlidesInput,
  type SaveHomeSectionsInput,
} from "@/lib/contracts/content";
import { fail, failValidation, ok, type ActionResult } from "@/lib/contracts/result";
import { writeAudit } from "@/lib/server/audit";
import { requireStaff } from "@/lib/server/auth/dal";
import { guard } from "@/lib/server/auth/errors";
import { invalidate } from "@/lib/server/catalogue/action-utils";
import { getDb } from "@/lib/server/db";
import { deleteOrphanedBlobs } from "@/lib/server/uploads/delete";
import { IMAGE_SRC_MESSAGE, isAllowedImageSrc } from "@/lib/server/uploads/urls";

/**
 * Home-page content mutations (`content:write`): hero slides, promo ribbon, home sections.
 * All three invalidate `content:home`. The lists REPLACE what is stored, in the given order.
 */

const INVALID = "Certains champs sont incorrects. Vérifiez-les et réessayez.";

/** Replaces the slides, in display order (max 8). A slide with a known `id` is updated, the others are created, missing ones are deleted. */
export async function saveHeroSlides(slides: SaveHeroSlidesInput): Promise<ActionResult<{ count: number }>> {
  return guard(async () => {
    const actor = await requireStaff("content:write");
    const parsed = SaveHeroSlidesInputSchema.safeParse(slides);
    if (!parsed.success) return failValidation(parsed.error);
    const list = parsed.data;

    const fieldErrors: Record<string, string> = {};
    list.forEach((s, i) => {
      if (!isAllowedImageSrc(s.image)) fieldErrors[`${i}.image`] = IMAGE_SRC_MESSAGE;
    });
    if (Object.keys(fieldErrors).length > 0) return fail("VALIDATION", IMAGE_SRC_MESSAGE, fieldErrors);

    const removed = await getDb().transaction(async (tx) => {
      const existing = await tx.select({ id: heroSlides.id, image: heroSlides.image }).from(heroSlides);
      const known = new Map(existing.map((e) => [e.id, e.image]));
      const orphaned: string[] = [];
      const kept = new Set<string>();

      for (const [i, s] of list.entries()) {
        const values = {
          image: s.image,
          alt: s.alt,
          badgeIcon: s.badge.icon ?? null,
          badgeLabel: s.badge.label,
          badgeTone: s.badge.tone,
          title: s.title,
          titleAr: s.titleAr,
          text: s.text,
          ctaLabel: s.cta.label,
          ctaLabelAr: s.ctaLabelAr,
          ctaHref: s.cta.href,
          secondaryCtaLabel: s.secondaryCta?.label ?? null,
          secondaryCtaHref: s.secondaryCta?.href ?? null,
          noteIcon: s.note?.icon ?? null,
          noteLabel: s.note?.label ?? null,
          sort: i,
          active: s.active,
        };
        if (s.id && known.has(s.id) && !kept.has(s.id)) {
          kept.add(s.id);
          const previous = known.get(s.id);
          if (previous && previous !== s.image) orphaned.push(previous);
          await tx.update(heroSlides).set(values).where(eq(heroSlides.id, s.id));
        } else {
          // Unknown or repeated id: never trust a client-chosen id, create a fresh row.
          await tx.insert(heroSlides).values(values);
        }
      }

      const gone = existing.filter((e) => !kept.has(e.id));
      if (gone.length > 0) {
        await tx.delete(heroSlides).where(inArray(heroSlides.id, gone.map((g) => g.id)));
        orphaned.push(...gone.map((g) => g.image));
      }
      await writeAudit({
        actor,
        action: "content.hero",
        entity: "hero_slides",
        diff: { count: list.length, active: list.filter((s) => s.active).length, deleted: gone.length },
        tx,
      });
      return orphaned;
    });

    invalidate([CACHE_TAGS.contentHome]);
    if (removed.length > 0) after(() => deleteOrphanedBlobs(removed));
    return ok({ count: list.length });
  });
}

/** The thin ribbon above the hero (singleton). `active: false` hides it. */
export async function saveRibbon(input: RibbonInput): Promise<ActionResult<RibbonDTO>> {
  return guard(async () => {
    const actor = await requireStaff("content:write");
    const parsed = RibbonInputSchema.safeParse(input);
    if (!parsed.success) return failValidation(parsed.error);
    const data = parsed.data;

    const row = await getDb().transaction(async (tx) => {
      const [saved] = await tx
        .insert(promoRibbon)
        .values({ id: 1, tag: data.tag, text: data.text, active: data.active })
        .onConflictDoUpdate({
          target: promoRibbon.id,
          set: { tag: data.tag, text: data.text, active: data.active, updatedAt: new Date() },
        })
        .returning();
      await writeAudit({ actor, action: "content.ribbon", entity: "promo_ribbon", diff: { text: saved.text, active: saved.active }, tx });
      return saved;
    });

    invalidate([CACHE_TAGS.contentHome]);
    return ok({ tag: row.tag, text: row.text, active: row.active });
  });
}

/** Replaces the home sections (max 6), in order. Every picked product must exist and not be archived. */
export async function saveHomeSections(sections: SaveHomeSectionsInput): Promise<ActionResult<{ count: number }>> {
  return guard(async () => {
    const actor = await requireStaff("content:write");
    const parsed = SaveHomeSectionsInputSchema.safeParse(sections);
    if (!parsed.success) return failValidation(parsed.error);
    const list = parsed.data;

    const fieldErrors: Record<string, string> = {};
    const seenKeys = new Set<string>();
    list.forEach((s, i) => {
      if (seenKeys.has(s.key)) fieldErrors[`${i}.key`] = "Cet identifiant de section est déjà utilisé.";
      seenKeys.add(s.key);
      if (new Set(s.productSlugs).size !== s.productSlugs.length) fieldErrors[`${i}.productSlugs`] = "Un produit est choisi deux fois dans cette section.";
    });
    if (Object.keys(fieldErrors).length > 0) return fail("VALIDATION", INVALID, fieldErrors);

    const outcome = await getDb().transaction(async (tx) => {
      const wanted = [...new Set(list.flatMap((s) => s.productSlugs))];
      const found = wanted.length
        ? await tx
            .select({ id: products.id, slug: products.slug, archivedAt: products.archivedAt })
            .from(products)
            .where(inArray(products.slug, wanted))
        : [];
      const bySlug = new Map(found.map((p) => [p.slug, p]));

      const pickErrors: Record<string, string> = {};
      list.forEach((s, i) => {
        const missing = s.productSlugs.filter((slug) => !bySlug.has(slug));
        const archived = s.productSlugs.filter((slug) => bySlug.get(slug)?.archivedAt);
        if (missing.length > 0) pickErrors[`${i}.productSlugs`] = `Produit introuvable : ${missing.join(", ")}.`;
        else if (archived.length > 0) pickErrors[`${i}.productSlugs`] = `Produit archivé : ${archived.join(", ")}. Retirez-le de la section.`;
      });
      if (Object.keys(pickErrors).length > 0) return { failure: fail("VALIDATION", INVALID, pickErrors) };

      // Replace everything: section keys may change, so rows are rebuilt (picks cascade with their section).
      await tx.delete(homeSections);
      for (const [i, s] of list.entries()) {
        await tx.insert(homeSections).values({
          key: s.key,
          kicker: s.kicker.label,
          kickerTone: s.kicker.tone,
          title: s.title,
          titleAr: s.titleAr,
          text: s.text,
          metaIcon: s.meta?.icon ?? null,
          metaText: s.meta?.text ?? null,
          asideText: s.aside?.text ?? null,
          asideHref: s.aside?.href ?? null,
          sort: i,
          active: s.active,
        });
        if (s.productSlugs.length > 0) {
          await tx.insert(homeSectionProducts).values(
            s.productSlugs.map((slug, j) => ({ sectionKey: s.key, productId: bySlug.get(slug)!.id, sort: j })),
          );
        }
      }
      await writeAudit({
        actor,
        action: "content.sections",
        entity: "home_sections",
        diff: { sections: list.map((s) => ({ key: s.key, active: s.active, products: s.productSlugs })) },
        tx,
      });
      return { failure: null };
    });
    if (outcome.failure) return outcome.failure;

    invalidate([CACHE_TAGS.contentHome]);
    return ok({ count: list.length });
  });
}
