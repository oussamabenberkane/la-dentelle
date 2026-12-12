import "server-only";
/**
 * Image source rules. Pure functions, used by the admin actions and the upload route (server only).
 *
 * An image is either a local file under `/images/…` (the existing photos in `public/images`) or a
 * public Vercel Blob URL (`https://<store>.public.blob.vercel-storage.com/…`). Anything else
 * (arbitrary hotlinks, `data:` URLs, `javascript:`) is refused: `next/image` would not render it
 * (`images.remotePatterns`) and it would let an editor point the storefront at third-party content.
 */

const BLOB_HOST = /^[a-z0-9-]+\.public\.blob\.vercel-storage\.com$/i;

/** True for a public Vercel Blob URL we may display and delete. */
export function isBlobUrl(src: string): boolean {
  try {
    const url = new URL(src);
    return url.protocol === "https:" && BLOB_HOST.test(url.hostname) && url.pathname.length > 1;
  } catch {
    return false;
  }
}

/** True for a local photo path (`/images/products/x.jpg`): no traversal, no query, no `//`. */
export function isLocalImagePath(src: string): boolean {
  return (
    src.startsWith("/images/") &&
    !src.includes("..") &&
    !src.includes("//") &&
    !src.includes("\\") &&
    !src.includes("?") &&
    !src.includes("#") &&
    src.length <= 300
  );
}

export function isAllowedImageSrc(src: string): boolean {
  return isLocalImagePath(src) || isBlobUrl(src);
}

export const IMAGE_SRC_MESSAGE = "Utilisez une photo téléversée depuis l'administration ou un fichier du dossier /images.";

/**
 * Checks a list of image sources and returns `fieldErrors` keyed `${prefix}.${index}` (empty when all
 * are valid). `prefix` is the zod path of the array, e.g. `images` or `[2].image`.
 */
export function imageFieldErrors(sources: readonly string[], prefix: string): Record<string, string> {
  const out: Record<string, string> = {};
  sources.forEach((src, i) => {
    if (!isAllowedImageSrc(src)) out[`${prefix}.${i}`] = IMAGE_SRC_MESSAGE;
  });
  return out;
}
