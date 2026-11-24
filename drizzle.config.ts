import { loadEnvConfig } from "@next/env";
import { defineConfig } from "drizzle-kit";

// Same .env* loading order as Next (see the Next.js environment-variables guide).
loadEnvConfig(process.cwd(), process.env.NODE_ENV !== "production");

export default defineConfig({
  dialect: "postgresql",
  schema: "./db/schema/index.ts",
  out: "./db/migrations",
  dbCredentials: {
    // Neon recommends the direct (unpooled) string for migrations.
    url: process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL ?? "",
  },
});
