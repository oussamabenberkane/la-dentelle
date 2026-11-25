import { connection, NextResponse, type NextRequest } from "next/server";
import { ExportQuerySchema } from "@/lib/contracts/reports";
import { algiersDateKey } from "@/lib/contracts/opening-hours";
import { writeAudit } from "@/lib/server/audit";
import { requireStaff } from "@/lib/server/auth/dal";
import { isAuthError } from "@/lib/server/auth/errors";
import { buildCustomersCsv, buildOrdersCsv } from "@/lib/server/reports/exports";
import { limit, rateLimitMessage } from "@/lib/server/security/ratelimit";

/**
 * GET /api/admin/exports/orders.csv?from=YYYY-MM-DD&to=YYYY-MM-DD and /customers.csv (`exports:read`).
 * UTF-8 with BOM and `;` separators so Excel (FR) opens them correctly. Rate-limited and audited
 * (the files hold customers' personal data).
 */
const NO_STORE = { "Cache-Control": "no-store" } as const;

export async function GET(request: NextRequest, ctx: { params: Promise<{ kind: string }> }) {
  await connection();
  try {
    const staff = await requireStaff("exports:read");
    const { kind: rawKind } = await ctx.params;
    const sp = request.nextUrl.searchParams;
    const parsed = ExportQuerySchema.safeParse({
      kind: rawKind.replace(/\.csv$/i, ""),
      from: sp.get("from") ?? undefined,
      to: sp.get("to") ?? undefined,
    });
    if (!parsed.success) return NextResponse.json({ message: "Export inconnu ou dates invalides." }, { status: 404, headers: NO_STORE });
    const { kind, from, to } = parsed.data;
    if (from && to && from > to) {
      return NextResponse.json({ message: "La date de début doit précéder la date de fin." }, { status: 400, headers: NO_STORE });
    }

    const rl = await limit("export", `admin:${staff.staff.id}`);
    if (!rl.ok) {
      return NextResponse.json(
        { message: rateLimitMessage(rl.retryAfterSec) },
        { status: 429, headers: { ...NO_STORE, "Retry-After": String(rl.retryAfterSec) } },
      );
    }

    const csv = kind === "orders" ? await buildOrdersCsv({ from, to }) : await buildCustomersCsv();
    await writeAudit({ actor: staff, action: `export.${kind}`, entity: "export", diff: { from: from ?? null, to: to ?? null } });
    const name = kind === "orders" ? "commandes" : "clients";
    return new NextResponse(csv, {
      status: 200,
      headers: {
        ...NO_STORE,
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="la-dentelle-${name}-${algiersDateKey(Date.now())}.csv"`,
      },
    });
  } catch (error) {
    if (isAuthError(error)) {
      return NextResponse.json({ message: error.message }, { status: error.code === "UNAUTHENTICATED" ? 401 : 403, headers: NO_STORE });
    }
    console.error("[admin/exports] failed:", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ message: "Une erreur est survenue. Réessayez." }, { status: 500, headers: NO_STORE });
  }
}
