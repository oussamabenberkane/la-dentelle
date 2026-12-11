import "server-only";
import { and, asc, eq, isNull, ne } from "drizzle-orm";
import { heroSlides, homeSectionProducts, homeSections, products, promoRibbon } from "@/db/schema";
import type { HeroSlideDTO, HomeContentDTO, HomeSectionDTO, RibbonDTO } from "@/lib/contracts/content";
import { getDb } from "../db";

/**
 * Uncached home-content builders. `scope: "storefront"` returns only what a diner should see (active
 * slides, an active ribbon, active sections, and picks that are still visible products);
 * `scope: "admin"` returns everything, including inactive items and picks of hidden/archived products
 * (so the editor can see and fix them).
 */

type SlideRow = typeof heroSlides.$inferSelect;
type SectionRow = typeof homeSections.$inferSelect;
export type ContentScope = "storefront" | "admin";

export function toHeroSlideDTO(r: SlideRow): HeroSlideDTO {
  const slide: HeroSlideDTO = {
    id: r.id,
    image: r.image,
    alt: r.alt,
    badge: r.badgeIcon ? { icon: r.badgeIcon, label: r.badgeLabel, tone: r.badgeTone } : { label: r.badgeLabel, tone: r.badgeTone },
    title: r.title,
    titleAr: r.titleAr,
    ctaLabelAr: r.ctaLabelAr,
    text: r.text,
    cta: { label: r.ctaLabel, href: r.ctaHref },
    active: r.active,
  };
  if (r.secondaryCtaLabel && r.secondaryCtaHref) slide.secondaryCta = { label: r.secondaryCtaLabel, href: r.secondaryCtaHref };
  if (r.noteLabel) slide.note = r.noteIcon ? { icon: r.noteIcon, label: r.noteLabel } : { label: r.noteLabel };
  return slide;
}

export function toSectionDTO(r: SectionRow, productSlugs: string[]): HomeSectionDTO {
  const section: HomeSectionDTO = {
    key: r.key,
    kicker: { label: r.kicker, tone: r.kickerTone },
    title: r.title,
    titleAr: r.titleAr,
    text: r.text,
    productSlugs,
    active: r.active,
  };
  if (r.metaText) section.meta = r.metaIcon ? { icon: r.metaIcon, text: r.metaText } : { text: r.metaText };
  if (r.asideText) section.aside = r.asideHref ? { text: r.asideText, href: r.asideHref } : { text: r.asideText };
  return section;
}

export async function buildHomeContent(scope: ContentScope): Promise<HomeContentDTO> {
  const db = getDb();
  const storefront = scope === "storefront";

  const [slideRows, ribbonRows, sectionRows, pickRows] = await Promise.all([
    db
      .select()
      .from(heroSlides)
      .where(storefront ? eq(heroSlides.active, true) : undefined)
      .orderBy(asc(heroSlides.sort), asc(heroSlides.createdAt)),
    db.select().from(promoRibbon).where(eq(promoRibbon.id, 1)).limit(1),
    db
      .select()
      .from(homeSections)
      .where(storefront ? eq(homeSections.active, true) : undefined)
      .orderBy(asc(homeSections.sort), asc(homeSections.key)),
    db
      .select({ sectionKey: homeSectionProducts.sectionKey, slug: products.slug })
      .from(homeSectionProducts)
      .innerJoin(products, eq(products.id, homeSectionProducts.productId))
      .where(storefront ? and(isNull(products.archivedAt), ne(products.availability, "hidden")) : undefined)
      .orderBy(asc(homeSectionProducts.sectionKey), asc(homeSectionProducts.sort)),
  ]);

  const picks = new Map<string, string[]>();
  for (const p of pickRows) {
    const list = picks.get(p.sectionKey);
    if (list) list.push(p.slug);
    else picks.set(p.sectionKey, [p.slug]);
  }

  const ribbonRow = ribbonRows[0];
  const ribbon: RibbonDTO | null =
    ribbonRow && (!storefront || ribbonRow.active) ? { tag: ribbonRow.tag, text: ribbonRow.text, active: ribbonRow.active } : null;

  return {
    heroSlides: slideRows.map(toHeroSlideDTO),
    ribbon,
    sections: sectionRows.map((s) => toSectionDTO(s, picks.get(s.key) ?? [])),
  };
}
