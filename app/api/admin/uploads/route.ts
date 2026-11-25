import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { NextResponse } from "next/server";
import type { Permission } from "@/lib/contracts/permissions";
import { requireStaff } from "@/lib/server/auth/dal";
import { isAuthError } from "@/lib/server/auth/errors";
import { env } from "@/lib/server/env";

/**
 * Vercel Blob CLIENT uploads: the browser sends the photo straight to Blob (so it bypasses the 1 MB
 * Server Action body limit); this route only hands out a short-lived upload token. Flow:
 *
 *   browser: upload(pathname, file, { access: "public", handleUploadUrl: "/api/admin/uploads",
 *                                      clientPayload?: string })   // from "@vercel/blob/client"
 *     -> POST /api/admin/uploads  { type: "blob.generate-client-token", payload: { pathname, ... } }
 *        (cookie session) -> authorized HERE, token restricted to image types / size / path
 *     -> the browser uploads to Blob with that token and gets `{ url, pathname, ... }`
 *     -> the admin form stores `url` in `images` / the hero slide `image` via the Server Actions.
 *
 * Rules enforced inside the token callback (a signed-out or wrong-role caller gets 401/403 and no token):
 *  - `products/<file>`  needs `catalogue:write`;  `hero/<file>`  needs `content:write`;
 *  - the file name is a plain `[a-z0-9._-]` name with an image extension (jpg/jpeg/png/webp/avif);
 *  - content type is restricted to jpeg/png/webp/avif and the size to 6 MB;
 *  - a random suffix is always added and existing blobs are never overwritten.
 * The "upload completed" webhook from Blob (signature-checked by the SDK) needs no session and is not
 * used: nothing is stored until the form is saved, so there is nothing to do when it fires.
 */

const MAX_UPLOAD_BYTES = 6 * 1024 * 1024;
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"];
const PATHNAME = /^(products|hero)\/[a-z0-9][a-z0-9._-]{0,100}\.(?:jpe?g|png|webp|avif)$/i;
const PERMISSION_BY_PREFIX: Record<string, Permission> = { products: "catalogue:write", hero: "content:write" };

class UploadRefused extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UploadRefused";
  }
}

/** Same-origin check for the cookie-authenticated browser call (the webhook has no Origin header). */
function crossSite(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    return new URL(origin).host !== new URL(request.url).host;
  } catch {
    return true;
  }
}

function json(status: number, message: string) {
  return NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  if (crossSite(request)) return json(403, "Requête refusée.");

  let body: HandleUploadBody;
  try {
    body = (await request.json()) as HandleUploadBody;
  } catch {
    return json(400, "Requête invalide.");
  }
  if (!body || typeof body !== "object" || typeof (body as { type?: unknown }).type !== "string") {
    return json(400, "Requête invalide.");
  }

  try {
    const token = env.BLOB_READ_WRITE_TOKEN;
    if (!token) return json(503, "Le stockage des photos n'est pas configuré sur ce serveur.");

    const result = await handleUpload({
      token,
      request,
      body,
      onBeforeGenerateToken: async (pathname) => {
        const match = PATHNAME.exec(pathname);
        if (!match || pathname.includes("..")) {
          throw new UploadRefused("Nom de fichier refusé : utilisez une image jpg, png, webp ou avif (lettres, chiffres, - et _).");
        }
        // Authorize against the folder the file is going to, before any token exists.
        await requireStaff(PERMISSION_BY_PREFIX[match[1].toLowerCase()]);
        return {
          allowedContentTypes: ALLOWED_TYPES,
          maximumSizeInBytes: MAX_UPLOAD_BYTES,
          addRandomSuffix: true,
          allowOverwrite: false,
        };
      },
    });
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (isAuthError(error)) return json(error.code === "UNAUTHENTICATED" ? 401 : 403, error.message);
    if (error instanceof UploadRefused) return json(400, error.message);
    console.error("[uploads] token request failed:", error instanceof Error ? error.message : "unknown");
    return json(400, "Le téléversement a été refusé. Réessayez avec une autre image.");
  }
}
