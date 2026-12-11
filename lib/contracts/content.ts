import { z } from "zod";
import { TONES, type Tone } from "./enums";
import { hrefSchema, iconNameSchema, imageSrcSchema, looseText, nullableText, slugSchema, text, uuidSchema } from "./primitives";

// ------------------------------------------------------------------ DTOs

export interface HeroSlideDTO {
  id: string;
  image: string;
  alt: string;
  /** Badge and CTA styling come from `badge.tone` (palette tone, never CSS classes). */
  badge: { icon?: string; label: string; tone: Tone };
  title: string;
  titleAr: string;
  ctaLabelAr: string;
  text: string;
  cta: { label: string; href: string };
  secondaryCta?: { label: string; href: string };
  note?: { icon?: string; label: string };
  active: boolean;
}

export interface RibbonDTO {
  /** Small pill ("Offre Alger"). */
  tag: string;
  text: string;
  active: boolean;
}

export interface HomeSectionDTO {
  /** Anchor key and section id ("sandwiches", "plats-signatures"). */
  key: string;
  kicker: { label: string; tone: Tone };
  meta?: { icon?: string; text: string };
  title: string;
  titleAr: string;
  text: string;
  aside?: { text: string; href?: string };
  /** Slugs of the picked products, in display order. */
  productSlugs: string[];
  active: boolean;
}

export interface HomeContentDTO {
  /** Active slides only on the storefront; all of them in the back office. */
  heroSlides: HeroSlideDTO[];
  ribbon: RibbonDTO | null;
  sections: HomeSectionDTO[];
}

// ------------------------------------------------------------------ Inputs (admin)

const linkSchema = z.object({ label: text("Libellé", 40), href: hrefSchema });

export const HeroSlideInputSchema = z.object({
  id: uuidSchema.optional(),
  image: imageSrcSchema,
  alt: text("Texte alternatif", 160),
  badge: z.object({
    icon: iconNameSchema.optional(),
    label: text("Badge", 40),
    tone: z.enum(TONES),
  }),
  title: text("Titre", 120, 3),
  titleAr: looseText("Titre en arabe", 120),
  ctaLabelAr: looseText("Bouton en arabe", 40),
  text: text("Texte", 300),
  cta: linkSchema,
  secondaryCta: linkSchema.optional(),
  note: z.object({ icon: iconNameSchema.optional(), label: text("Note", 60) }).optional(),
  active: z.boolean().default(true),
});

/** Replaces the slides, in display order (max 8). */
export const SaveHeroSlidesInputSchema = z.array(HeroSlideInputSchema).max(8, "8 diapositives maximum.");
export type SaveHeroSlidesInput = z.input<typeof SaveHeroSlidesInputSchema>;

export const RibbonInputSchema = z.object({
  tag: nullableText("Étiquette", 30).transform((v) => v ?? ""),
  text: text("Texte", 200),
  active: z.boolean(),
});
export type RibbonInput = z.input<typeof RibbonInputSchema>;

export const HomeSectionInputSchema = z.object({
  key: slugSchema,
  kicker: z.object({ label: text("Surtitre", 50), tone: z.enum(TONES) }),
  meta: z.object({ icon: iconNameSchema.optional(), text: text("Information", 60) }).optional(),
  title: text("Titre", 120, 3),
  titleAr: looseText("Titre en arabe", 120),
  text: looseText("Texte", 300),
  aside: z.object({ text: text("Texte", 60), href: hrefSchema.optional() }).optional(),
  productSlugs: z.array(slugSchema).max(12, "12 produits maximum."),
  active: z.boolean().default(true),
});

/** Replaces the sections, in display order (max 6). */
export const SaveHomeSectionsInputSchema = z.array(HomeSectionInputSchema).max(6, "6 sections maximum.");
export type SaveHomeSectionsInput = z.input<typeof SaveHomeSectionsInputSchema>;
