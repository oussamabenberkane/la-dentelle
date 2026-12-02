/**
 * Expires cached reads after a spec changed data directly in the database (opening hours, pause flag,
 * catalogue, delivery zones, home content, promo showcase), through the test-only route
 * `/api/test/revalidate`. The route exists only when the server runs with `E2E_TEST_HOOKS=true`
 * (never in production) and needs `Authorization: Bearer $CRON_SECRET`.
 */
export type BustableTag = "catalogue" | "zones" | "settings" | "content:home" | "promos:showcase" | `product:${string}`;

export async function bustCaches(...tags: BustableTag[]): Promise<void> {
  const base = process.env.BETTER_AUTH_URL ?? "";
  const res = await fetch(`${base}/api/test/revalidate`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${process.env.CRON_SECRET ?? ""}` },
    body: JSON.stringify({ tags }),
  });
  if (!res.ok) throw new Error(`e2e: cache bust failed with ${res.status} (is the server running with E2E_TEST_HOOKS=true?)`);
}
