import { timestamp } from "drizzle-orm/pg-core";

/** timestamptz column returning a JS Date. Always use this: never a naive `timestamp`. */
export const tstz = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });

/** `created_at` / `updated_at` on every table (builders, so no column instance is shared). */
export const timestamps = () => ({
  createdAt: tstz("created_at").notNull().defaultNow(),
  updatedAt: tstz("updated_at")
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});
