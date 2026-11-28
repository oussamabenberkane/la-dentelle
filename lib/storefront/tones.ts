import type { Tone } from "@/lib/contracts/enums";

/**
 * The database stores palette names (`Tone`), never Tailwind classes. These maps turn a tone into
 * token classes. Three contexts exist because the same tone reads differently on a photo (hero),
 * on a section kicker and as a label dot.
 */

/** Small coloured dot in front of a label chip. `signature` has no dot: its label carries an icon. */
export const TONE_DOT: Record<Tone, string> = {
  secondary: "bg-secondary",
  primary: "bg-primary",
  tint: "bg-surface-tint",
  "secondary-dim": "bg-secondary-fixed-dim",
  tertiary: "bg-tertiary-container",
  signature: "bg-secondary",
};

/** Badge on top of a hero photo. */
export const TONE_HERO_BADGE: Record<Tone, string> = {
  secondary: "bg-secondary-container text-on-secondary-fixed",
  tint: "bg-primary-fixed text-on-primary-fixed",
  primary: "bg-primary-container text-on-primary",
  "secondary-dim": "bg-secondary-fixed-dim text-on-secondary-fixed",
  tertiary: "bg-tertiary-fixed text-on-tertiary-fixed-variant",
  signature: "bg-secondary-container text-on-secondary-fixed",
};

/** Kicker pill of a home section. */
export const TONE_KICKER: Record<Tone, string> = {
  secondary: "bg-secondary-container text-on-secondary-fixed",
  tint: "bg-primary/10 text-primary",
  primary: "bg-primary text-on-primary",
  "secondary-dim": "bg-secondary-fixed-dim text-on-secondary-fixed",
  tertiary: "bg-tertiary-fixed text-on-tertiary-fixed-variant",
  signature: "bg-secondary-container text-on-secondary-fixed",
};

/** Hero CTA colours per badge tone (the primary button echoes the badge). */
export const TONE_HERO_CTA: Record<Tone, string> = {
  secondary: "bg-secondary-container text-on-secondary-fixed hover:bg-secondary-fixed",
  tint: "bg-primary-fixed text-on-primary-fixed hover:bg-white",
  primary: "bg-white text-primary hover:bg-surface-container",
  "secondary-dim": "bg-secondary-fixed-dim text-on-secondary-fixed hover:bg-secondary-fixed",
  tertiary: "bg-tertiary-fixed text-on-tertiary-fixed-variant hover:bg-white",
  signature: "bg-secondary-container text-on-secondary-fixed hover:bg-secondary-fixed",
};
