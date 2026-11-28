/** "Rechta au poulet" → "rechta-au-poulet" (matches `slugSchema`: lowercase, digits, single dashes). */
export function slugify(input: string): string {
  return input
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}
