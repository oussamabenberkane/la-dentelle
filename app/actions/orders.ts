"use server";

import { and, eq, isNull, sql } from "drizzle-orm";
import { updateTag } from "next/cache";
import { headers } from "next/headers";
import { after } from "next/server";
import { orders } from "@/db/schema";
import { ordersUserTag } from "@/lib/contracts/cache-tags";
import {
  ClaimGuestOrderInputSchema,
  PlaceOrderInputSchema,
  QuoteInputSchema,
  type ClaimGuestOrderInput,
  type PlaceOrderInput,
  type PlaceOrderResultDTO,
  type QuoteDTO,
  type QuoteInput,
} from "@/lib/contracts/orders";
import { fail, failValidation, ok, type ActionResult } from "@/lib/contracts/result";
import { requireCustomer } from "@/lib/server/auth/dal";
import { guard } from "@/lib/server/auth/errors";
import { getDb } from "@/lib/server/db";
import { sendOrderEmail } from "@/lib/server/orders/emails/send";
import { isGuestLinkExpiredFor } from "@/lib/server/orders/queries";
import { placeOrderCore } from "@/lib/server/orders/place";
import { buildQuote } from "@/lib/server/orders/quote";
import { hashGuestToken } from "@/lib/server/orders/tokens";
import { optionalCustomer } from "@/lib/server/orders/viewer";
import { getClientIp } from "@/lib/server/security/ip";
import { limit, rateLimitMessage } from "@/lib/server/security/ratelimit";
import { verifyTurnstile } from "@/lib/server/security/turnstile";

/**
 * Customer order actions (ORCHESTRATION §3.5). The client sends slugs, quantities, a zone id and a
 * promo code; every price, fee, discount, total, status and code is computed by the server from fresh
 * database reads. Server Actions are POST endpoints anyone can call: each one validates, rate-limits
 * and re-derives identity itself.
 */

const MSG = {
  captcha: "La vérification anti-robot a échoué. Rechargez la page et réessayez.",
  claimInvalid: "Ce lien de suivi n'est plus valable. Si la commande est déjà rattachée à un compte, retrouvez-la dans « Mes commandes ».",
} as const;

/** Server-side quote: no writes. Promo codes are applied for signed-in customers only. */
export async function quoteCart(input: QuoteInput): Promise<ActionResult<QuoteDTO>> {
  return guard(async () => {
    const parsed = QuoteInputSchema.safeParse(input);
    if (!parsed.success) return failValidation(parsed.error);
    const viewer = await optionalCustomer();
    let blocked: string | undefined;
    if (parsed.data.promoCode && viewer) {
      const rl = await limit("promo", `u:${viewer.userId}`);
      if (!rl.ok) blocked = rateLimitMessage(rl.retryAfterSec);
    }
    const quote = await buildQuote(parsed.data, viewer?.userId ?? null, Date.now(), blocked);
    return ok(quote);
  });
}

/**
 * Places the order. Order of checks: validation → rate limit (user, or IP for guests) → Turnstile
 * (guests; the token is single-use, so the UI must request a fresh one after any failure) → one
 * transaction (open/paused, prices, promo, insert). The received-email goes out after the response.
 */
export async function placeOrder(input: PlaceOrderInput): Promise<ActionResult<PlaceOrderResultDTO>> {
  return guard(async () => {
    const parsed = PlaceOrderInputSchema.safeParse(input);
    if (!parsed.success) return failValidation(parsed.error);
    const data = parsed.data;

    const viewer = await optionalCustomer();
    const ip = getClientIp(await headers());

    const rl = await limit("placeOrder", viewer ? `u:${viewer.userId}` : `ip:${ip}`);
    if (!rl.ok) return fail("RATE_LIMITED", rateLimitMessage(rl.retryAfterSec));
    if (!viewer && !(await verifyTurnstile(data.turnstileToken, ip))) return fail("CAPTCHA_FAILED", MSG.captcha);

    const res = await placeOrderCore(data, viewer, Date.now());
    if (!res.ok) return res;

    const { orderId, trackingPath, emailTo } = res.data;
    if (viewer) updateTag(ordersUserTag(viewer.userId));
    if (emailTo) after(() => sendOrderEmail(orderId, "received"));
    return ok({ orderId, trackingPath });
  });
}

/**
 * Attaches a guest order to the signed-in account (the "create an account to follow your courier"
 * flow). Verifies the guest token, then in ONE conditional update sets the owner and drops the guest
 * token hash (the link stops working; the account now has access).
 */
export async function claimGuestOrder(input: ClaimGuestOrderInput): Promise<ActionResult<{ orderId: string }>> {
  return guard(async () => {
    const viewer = await requireCustomer();
    const parsed = ClaimGuestOrderInputSchema.safeParse(input);
    if (!parsed.success) return failValidation(parsed.error);
    const { orderId, token } = parsed.data;

    // CR-8: an expired guest link can no longer be claimed.
    if (await isGuestLinkExpiredFor(orderId, token)) return fail("NOT_FOUND", MSG.claimInvalid);

    const [row] = await getDb()
      .update(orders)
      .set({ userId: viewer.userId, guestTokenHash: null, email: sql`coalesce(${orders.email}, ${viewer.email})` })
      .where(and(eq(orders.id, orderId), isNull(orders.userId), eq(orders.guestTokenHash, hashGuestToken(token))))
      .returning({ id: orders.id });
    if (!row) return fail("NOT_FOUND", MSG.claimInvalid);

    updateTag(ordersUserTag(viewer.userId));
    return ok({ orderId: row.id });
  });
}
