import type { BrowserContext } from "@playwright/test";
import { DEMO_CUSTOMER, SLUGS } from "../support/data";
import { asCustomer, asStaff, expect, requireDevServer } from "../support/fixtures";
import { sql } from "./_sql";
import { callAction, learnAction, placeGuest, seedCart, test, tokenOf, trackingOf, withSignInRetry, type ActionRef } from "./_helpers";

/**
 * CR-8: a GUEST tracking link (`?t=`) stops granting access 5 hours (GUEST_LINK_TTL_HOURS) after the order reached a final
 * status (livree, refusee, annulee). Customers and staff are never affected, and the link works while the order is live.
 *
 * One guest order is placed through the real UI (the guest limit is 5 per 10 minutes per IP and shared with the other suites);
 * its status and timestamps are then moved with SQL, which is the only way to travel in time. The order is left in a final
 * state at the end so it never clutters the kitchen board.
 */

test.describe.configure({ mode: "serial" });

const EXPIRED_MESSAGE = /Ce lien de suivi a expiré/;
const NOT_FOUND = { message: "Commande introuvable." };

let manager: BrowserContext;
let demo: BrowserContext;
let order = { id: "", path: "", token: "" };
let claimRef: (ActionRef & { body: string }) | null = null;

test.beforeAll(async ({ browser }) => {
  test.setTimeout(240_000);
  requireDevServer(test);
  manager = await withSignInRetry(() => asStaff(browser, "manager"));
  demo = await withSignInRetry(() => asCustomer(browser));
});

test.afterAll(async () => {
  await manager?.close();
  await demo?.close();
});

const need = () => test.skip(!order.id, "the guest order could not be placed");

/** Moves the order to a status and backdates its final timestamp by `ago` (a Postgres interval), clearing the others. */
async function setFinal(status: "livree" | "refusee" | "annulee" | "en_attente", ago: string | null) {
  await sql(
    `update orders set status = $2,
       delivered_at = case when $4::text = 'livree' then now() - $3::interval end,
       refused_at   = case when $4::text = 'refusee' then now() - $3::interval end,
       cancelled_at = case when $4::text = 'annulee' then now() - $3::interval end,
       updated_at = now()
     where id = $1`,
    [order.id, status, ago ?? "0 seconds", status],
  );
}

test("setup: a guest order is placed through the UI", async ({ page }) => {
  test.setTimeout(180_000);
  await seedCart(page, [{ slug: SLUGS.rechta, quantity: 1 }]);
  const placed = await placeGuest(page);
  order = { id: placed.orderId, path: placed.trackingPath, token: tokenOf(placed.trackingPath) ?? "" };
  expect(order.token.length).toBeGreaterThan(20);
});

test("a live order is unaffected by its age: a 30 hour old order in progress still opens with its link", async ({ page }) => {
  need();
  await sql(`update orders set created_at = now() - interval '30 hours' where id = $1`, [order.id]);
  const t = await trackingOf(page.request, order.id, order.token);
  expect(t.status).toBe(200);
  await page.goto(order.path, { waitUntil: "load" });
  await expect(page.getByText(order.id).first()).toBeVisible();
  await expect(page.getByText(EXPIRED_MESSAGE)).toHaveCount(0);
  await page.goto(`/commande/confirmation?id=${order.id}&t=${order.token}`, { waitUntil: "load" });
  await expect(page.getByText(EXPIRED_MESSAGE)).toHaveCount(0);
});

test("a signed-in visitor of a live guest link triggers the claim (learned here, replayed after expiry)", async () => {
  need();
  const page = await demo.newPage();
  try {
    claimRef = await learnAction(
      page,
      async () => {
        await page.goto(order.path, { waitUntil: "load" });
      },
      (b) => b.includes(order.id) && b.includes(order.token),
      { abort: true },
    );
  } finally {
    await page.close();
  }
  expect(JSON.parse(claimRef.body)).toEqual([{ orderId: order.id, token: order.token }]);
  const [row] = await sql<{ user_id: string | null }>(`select user_id from orders where id = $1`, [order.id]);
  expect(row.user_id, "the request was cancelled before it reached the server").toBeNull();
});

test("delivered 4 h 50 ago: the link still works (API and both pages)", async ({ page }) => {
  need();
  await setFinal("livree", "4 hours 50 minutes");
  const t = await trackingOf(page.request, order.id, order.token);
  expect(t.status).toBe(200);
  expect(t.json?.orderId).toBe(order.id);
  expect(t.headers["cache-control"]).toContain("no-store");
  await page.goto(order.path, { waitUntil: "load" });
  await expect(page.getByText(EXPIRED_MESSAGE)).toHaveCount(0);
  await expect(page.getByText(order.id).first()).toBeVisible();
  await page.goto(`/commande/confirmation?id=${order.id}&t=${order.token}`, { waitUntil: "load" });
  await expect(page.getByText(EXPIRED_MESSAGE)).toHaveCount(0);
});

test("delivered 5 h 10 ago: the API answers 404 with expired:true and a French message", async ({ page }) => {
  need();
  await setFinal("livree", "5 hours 10 minutes");
  const res = await page.request.get(`/api/orders/${order.id}/tracking?t=${encodeURIComponent(order.token)}`);
  expect(res.status()).toBe(404);
  expect(await res.json()).toEqual({ message: "Ce lien de suivi a expiré.", expired: true });
  expect(res.headers()["cache-control"]).toContain("no-store");
});

test("delivered 5 h 10 ago: /suivi and /commande/confirmation show the French expiry message and no order data", async ({ page }) => {
  need();
  for (const url of [order.path, `/commande/confirmation?id=${order.id}&t=${order.token}`]) {
    await page.goto(url, { waitUntil: "load" });
    await expect(page.getByText(EXPIRED_MESSAGE).first(), url).toBeVisible();
    // A way forward is offered, and nothing about the order (name, phone, address, code) is on the page.
    await expect(page.getByRole("link", { name: /Voir le menu/ }).first()).toBeVisible();
    await expect(page.getByRole("link", { name: /Me connecter/ }).first()).toBeVisible();
    const text = (await page.locator("body").innerText()) ?? "";
    expect(text, url).not.toMatch(/Invité Test|550 11 22 33|Belouizdad|invite\.test/);
    await expect(page.getByTestId("handover-code")).toHaveCount(0);
  }
});

test("the same expiry applies to a refused and to a cancelled order", async ({ page }) => {
  need();
  for (const status of ["refusee", "annulee"] as const) {
    await setFinal(status, "4 hours 50 minutes");
    expect((await trackingOf(page.request, order.id, order.token)).status, `${status} at 4 h 50`).toBe(200);
    await setFinal(status, "5 hours 10 minutes");
    const res = await page.request.get(`/api/orders/${order.id}/tracking?t=${encodeURIComponent(order.token)}`);
    expect(res.status(), `${status} at 5 h 10`).toBe(404);
    expect(((await res.json()) as { expired?: boolean }).expired, status).toBe(true);
  }
  await setFinal("livree", "5 hours 10 minutes");
});

test("without the right token, an expired order is indistinguishable from an unknown one", async ({ page }) => {
  need();
  const unknown = await page.request.get(`/api/orders/LD-00000/tracking?t=${"a".repeat(43)}`);
  expect(unknown.status()).toBe(404);
  const reference = await unknown.text();
  expect(JSON.parse(reference)).toMatchObject(NOT_FOUND);
  for (const q of ["", `?t=${"a".repeat(43)}`, `?t=${order.token.slice(0, -1)}x`, `?t=${order.token}x`, `?t=${encodeURIComponent(order.token.toUpperCase())}`]) {
    const res = await page.request.get(`/api/orders/${order.id}/tracking${q}`);
    expect(res.status(), q).toBe(404);
    const body = await res.text();
    expect(body, `${q} must not reveal that the order exists or expired`).toBe(reference);
    expect(body).not.toMatch(/expir/i);
  }
  // The page of a wrong token is the generic "unknown order" state, never the expiry message.
  await page.goto(`/suivi?id=${order.id}&t=${"a".repeat(43)}`, { waitUntil: "load" });
  await expect(page.getByText(EXPIRED_MESSAGE)).toHaveCount(0);
  await page.goto(`/suivi?id=${order.id}`, { waitUntil: "load" });
  await expect(page.getByText(EXPIRED_MESSAGE)).toHaveCount(0);
});

test("claimGuestOrder is refused for an expired link, and nothing is attached to the account", async ({ page }) => {
  need();
  expect(claimRef, "the claim request was learned earlier").not.toBeNull();
  await setFinal("livree", "5 hours 10 minutes");
  const r = await callAction(demo.request, claimRef!, JSON.parse(claimRef!.body) as unknown[]);
  expect(r.ok).toBe(false);
  expect(r.code).toBe("NOT_FOUND");
  expect(r.message ?? "").toMatch(/\S/);
  const [row] = await sql<{ user_id: string | null; guest_token_hash: string | null }>(`select user_id, guest_token_hash from orders where id = $1`, [order.id]);
  expect(row.user_id).toBeNull();
  expect(row.guest_token_hash, "the link was not consumed").not.toBeNull();
  // Visiting the expired link while signed in does not claim it either.
  const visit = await demo.newPage();
  try {
    await visit.goto(order.path, { waitUntil: "load" });
    await expect(visit.getByText(EXPIRED_MESSAGE).first()).toBeVisible();
  } finally {
    await visit.close();
  }
  const [after] = await sql<{ user_id: string | null }>(`select user_id from orders where id = $1`, [order.id]);
  expect(after.user_id).toBeNull();
  void page;
});

test("staff are unaffected: the manager still opens the expired guest order in the back office", async () => {
  need();
  const page = await manager.newPage();
  try {
    await page.goto(`/admin/commandes/${order.id}`, { waitUntil: "load" });
    await expect(page.getByRole("heading", { name: new RegExp(order.id) }).first()).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText(/550 11 22 33/).first()).toBeVisible();
  } finally {
    await page.close();
  }
});

test("an account owner is unaffected: the customer reads a delivered order long after the 5 hours", async () => {
  const [seeded] = await sql<{ id: string; delivered_at: Date | null }>(
    `select id, delivered_at from orders where id in ('LD-79102','LD-74311') and status = 'livree' and user_id is not null order by delivered_at limit 1`,
  );
  test.skip(!seeded, "no delivered seeded order of an account in this database");
  const hoursAgo = seeded.delivered_at ? (Date.now() - seeded.delivered_at.getTime()) / 3_600_000 : 99;
  expect(hoursAgo, "the seeded order is older than the guest link window").toBeGreaterThan(5);
  const t = await trackingOf(demo.request, seeded.id);
  expect(t.status).toBe(200);
  const page = await demo.newPage();
  try {
    await page.goto(`/suivi?id=${seeded.id}`, { waitUntil: "load" });
    await expect(page.getByText(EXPIRED_MESSAGE)).toHaveCount(0);
    await expect(page.getByText(seeded.id).first()).toBeVisible();
  } finally {
    await page.close();
  }
  // Another customer's data stays private (no token fallback for an account order).
  const stranger = await trackingOf(manager.request, seeded.id);
  expect(stranger.status).toBe(404);
  void DEMO_CUSTOMER;
});
