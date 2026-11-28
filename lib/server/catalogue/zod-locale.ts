import "server-only";
import { z } from "zod";

/**
 * French default messages for zod issues that carry no explicit message (array/number bounds, enum
 * mismatch, …), so `fieldErrors` returned by the admin actions are French everywhere. Messages written
 * in `lib/contracts/*` (`text("Nom", 80)`, `slugSchema`, …) are unaffected.
 *
 * Imported for its side effect by `action-utils.ts`. zod's config is process-wide, so this also helps
 * any other module parsed in the same process; the proper home for it is `lib/contracts/primitives.ts`
 * (change request in ORCHESTRATION §8), after which this file can be deleted.
 */
z.config(z.locales.fr());
