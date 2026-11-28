import type { Tone } from "@/lib/contracts/enums";

/** Palette tones of labels, hero badges and home kickers → token classes (the DB never stores classes). */
export const TONE_STYLE: Record<Tone, { name: string; dot: string; chip: string }> = {
  secondary: { name: "Ocre", dot: "bg-secondary", chip: "bg-secondary-container text-on-secondary-fixed" },
  primary: { name: "Émeraude", dot: "bg-primary", chip: "bg-primary-fixed text-on-primary-fixed" },
  tint: { name: "Jade", dot: "bg-surface-tint", chip: "bg-primary-fixed-dim text-on-primary-fixed" },
  "secondary-dim": { name: "Sable", dot: "bg-secondary-fixed-dim", chip: "bg-secondary-fixed text-on-secondary-fixed" },
  tertiary: { name: "Terracotta", dot: "bg-tertiary-container", chip: "bg-tertiary-fixed text-tertiary" },
  signature: { name: "Signature", dot: "bg-secondary-container", chip: "bg-secondary-container text-on-secondary-fixed" },
};
