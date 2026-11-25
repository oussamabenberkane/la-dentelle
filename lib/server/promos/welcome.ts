import "server-only";
import { randomInt } from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import { promoCodes, settings, user } from "@/db/schema";
import type { PromoKind } from "@/lib/contracts/enums";
import { formatDate } from "@/lib/format";
import { getDb } from "../db";
import { env } from "../env";
import { sendEmail } from "../email/client";
import { button, callout, esc, layout, p, textOf } from "../orders/emails/layout";
import { describePromo } from "./describe";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O/1/I: readable aloud and on paper

function randomSuffix(length = 4): string {
  let out = "";
  for (let i = 0; i < length; i++) out += ALPHABET[randomInt(ALPHABET.length)];
  return out;
}

const isUniqueViolation = (error: unknown): boolean => {
  let e: unknown = error;
  for (let depth = 0; depth < 4 && e; depth++) {
    const err = e as { code?: string; cause?: unknown };
    if (err.code === "23505") return true;
    e = err.cause;
  }
  return false;
};

export interface IssuedWelcomeCode {
  code: string;
  kind: PromoKind;
  value: number;
  minSubtotal: number;
  endsAt: number;
}

/**
 * Issues the customer's personal welcome code from `settings.welcome_promo_*` (idempotent: one per
 * customer, guaranteed by a partial unique index). Returns the NEW code, or null when the welcome
 * offer is off or the customer already has one.
 */
export async function issueWelcomeCode(userId: string, now = Date.now()): Promise<IssuedWelcomeCode | null> {
  const db = getDb();
  const [cfg] = await db.select().from(settings).where(eq(settings.id, 1)).limit(1);
  if (!cfg || !cfg.welcomePromoActive) return null;
  const [existing] = await db
    .select({ id: promoCodes.id })
    .from(promoCodes)
    .where(and(eq(promoCodes.ownerUserId, userId), eq(promoCodes.isWelcome, true)))
    .limit(1);
  if (existing) return null;

  const endsAt = new Date(now + cfg.welcomePromoValidDays * 86_400_000);
  for (let attempt = 0; attempt < 6; attempt++) {
    const code = `BIENVENUE-${randomSuffix()}`;
    try {
      await db.insert(promoCodes).values({
        code,
        kind: cfg.welcomePromoKind,
        value: cfg.welcomePromoKind === "free_delivery" ? 0 : cfg.welcomePromoValue,
        minSubtotal: cfg.welcomePromoMinSubtotal,
        startsAt: null,
        endsAt,
        maxRedemptions: 1,
        perCustomerLimit: 1,
        active: true,
        ownerUserId: userId,
        isWelcome: true,
      });
      return {
        code,
        kind: cfg.welcomePromoKind,
        value: cfg.welcomePromoKind === "free_delivery" ? 0 : cfg.welcomePromoValue,
        minSubtotal: cfg.welcomePromoMinSubtotal,
        endsAt: endsAt.getTime(),
      };
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      // Either the code collided (retry with another suffix) or a concurrent call already issued the
      // welcome code (the owner index): stop in that case.
      const [again] = await db
        .select({ id: promoCodes.id })
        .from(promoCodes)
        .where(and(eq(promoCodes.ownerUserId, userId), eq(promoCodes.isWelcome, true)))
        .limit(1);
      if (again) return null;
    }
  }
  return null;
}

/** French welcome email carrying the code. Never throws. */
export async function sendWelcomeCodeEmail(userId: string, issued: IssuedWelcomeCode): Promise<void> {
  try {
    const [u] = await getDb()
      .select({ email: user.email, name: user.name, firstName: user.firstName })
      .from(user)
      .where(and(eq(user.id, userId), isNull(user.deletedAt)))
      .limit(1);
    if (!u) return;
    const first = u.firstName?.trim() || u.name.trim().split(/\s+/)[0] || "";
    const label = describePromo(issued);
    const until = formatDate(issued.endsAt);
    const url = `${env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "")}/menu`;
    const html = layout({
      title: "Bienvenue chez La Dentelle",
      preheader: `Votre code de bienvenue : ${issued.code}`,
      body:
        p(`Bonjour ${esc(first)},`) +
        p("Merci d'avoir créé votre compte. Pour votre première commande, voici un petit cadeau de bienvenue :") +
        callout(`<span style="font-size:22px;font-weight:700;letter-spacing:1px">${esc(issued.code)}</span><br>${esc(label)}<br><span style="font-size:14px">Valable jusqu'au ${esc(until)}, une seule fois. Saisissez-le au moment de commander.</span>`) +
        button(url, "Découvrir la carte"),
    });
    const text = textOf([
      `Bonjour ${first},`,
      "",
      "Merci d'avoir créé votre compte. Voici votre code de bienvenue :",
      `${issued.code} : ${label}`,
      `Valable jusqu'au ${until}, une seule fois. Saisissez-le au moment de commander.`,
      "",
      url,
    ]);
    await sendEmail({ to: u.email, subject: `Votre code de bienvenue ${issued.code}`, html, text });
  } catch (err) {
    console.error("[welcome] email failed:", err instanceof Error ? err.message : "unknown");
  }
}
