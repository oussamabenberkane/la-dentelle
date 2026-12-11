import { getViewer } from "@/lib/server/auth/dal";
import { SessionBridge } from "./SessionBridge";

/**
 * Request-time session read for the site chrome. Render it inside <Suspense fallback={null}>: it reads
 * cookies, so it streams in after the static shell. A failure (e.g. database unreachable) degrades to
 * "signed out" for display only; every action and account page authorizes itself on the server.
 */
export async function SessionData() {
  let viewer: Awaited<ReturnType<typeof getViewer>> = null;
  try {
    viewer = await getViewer();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    // While prerendering the static shell, `use cache: private` always rejects: expected, not a failure.
    if (!message.includes('"use cache: private" rejects')) console.error("[storefront] session read failed:", message);
    viewer = null;
  }
  return (
    <SessionBridge
      viewer={viewer ? { userId: viewer.userId, kind: viewer.kind, firstName: viewer.firstName } : null}
    />
  );
}
