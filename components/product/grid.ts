/**
 * Phones (< 640 px): compact cards, always at least 2 per row.
 * Tablets (640-1023 px): framed cards in as many columns as fit (never narrower than 11.5 rem), which keeps every
 *   card between about 185 and 260 px, below the desktop width; the photo keeps the same 4:3 ratio.
 * Desktop (1024 px and up): the original 4-up grid, 24 px gaps, in a `max-w-7xl` container (cards ~286 px).
 */
export const PRODUCT_GRID =
  "grid grid-cols-[repeat(auto-fill,minmax(min(9.5rem,45%),1fr))] gap-3 sm:grid-cols-[repeat(auto-fill,minmax(11.5rem,1fr))] sm:gap-5 lg:grid-cols-4 lg:gap-6";

/** Page container shared by the home sections and the menu, so cards have the same width on both. */
export const PRODUCT_CONTAINER = "mx-auto w-full max-w-7xl px-4 md:px-6 lg:px-8";
