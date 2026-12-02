import { cookies } from "next/headers";
import { getMyFavorites } from "@/lib/server/account/queries";
import { getViewer } from "@/lib/server/auth/dal";
import { getMyPromos } from "@/lib/server/promos/queries";
import { SessionBridge, WELCOME_COOKIE } from "./SessionBridge";

/**
 * Request-time session read for the site chrome. Render it inside <Suspense fallback={null}>: it reads
 * cookies, so it streams in after the static shell. A failure (e.g. database unreachable) degrades to
 * "signed out" for display only; every action and account page authorizes itself on the server.
 */
export async function SessionData() {
  let viewer: Awaited<ReturnType<typeof getViewer>> = null;
  let favorites: string[] = [];
  let welcomeCode: string | null = null;
  try {
    viewer = await getViewer();
    if (viewer) {
      favorites = await getMyFavorites();
      const jar = await cookies();
      if (jar.get(WELCOME_COOKIE)) {
        const promos = await getMyPromos();
        welcomeCode = promos.find((p) => p.isWelcome && p.usable)?.code ?? null;
      }
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    // While prerendering the static shell, `use cache: private` always rejects: expected, not a failure.
    if (!message.includes('"use cache: private" rejects')) console.error("[storefront] session read failed:", message);
    viewer = null;
    favorites = [];
  }
  return (
    <SessionBridge
      viewer={viewer ? { userId: viewer.userId, kind: viewer.kind, firstName: viewer.firstName } : null}
      favorites={favorites}
      welcomeCode={welcomeCode}
    />
  );
}
