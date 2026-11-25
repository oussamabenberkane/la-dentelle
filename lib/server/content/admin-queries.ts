import "server-only";
import type { HomeContentDTO } from "@/lib/contracts/content";
import { requireStaff } from "../auth/dal";
import { buildHomeContent } from "./read";

/**
 * Everything the home page can show, for the editor: inactive slides and sections, an inactive ribbon
 * (null only when the row is missing), and picks of hidden/archived products. Never cached.
 * `content:write` (throws `AuthError` otherwise).
 */
export async function getAdminHomeContent(): Promise<HomeContentDTO> {
  await requireStaff("content:write");
  return buildHomeContent("admin");
}
