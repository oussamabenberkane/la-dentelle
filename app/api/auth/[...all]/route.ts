import { toNextJsHandler } from "better-auth/next-js";
import { getAuth } from "@/lib/server/auth/auth";

/**
 * Better Auth endpoints (`/api/auth/*`): sign-in, sign-out, social callbacks, password reset, session.
 * The instance is built on the first request (not at import), so `next build` needs no secrets.
 * Runs on the default Node.js runtime (no `runtime` export: it is not allowed with Cache Components).
 */

export function GET(request: Request) {
  return toNextJsHandler(getAuth()).GET(request);
}

export function POST(request: Request) {
  return toNextJsHandler(getAuth()).POST(request);
}
