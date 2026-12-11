ALTER TABLE "promo_codes" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "promo_redemptions" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP TABLE "promo_codes" CASCADE;--> statement-breakpoint
DROP TABLE "promo_redemptions" CASCADE;--> statement-breakpoint
ALTER TABLE "orders" DROP CONSTRAINT IF EXISTS "orders_promo_code_id_promo_codes_id_fk";
--> statement-breakpoint
DROP INDEX "orders_promo_idx";--> statement-breakpoint
ALTER TABLE "settings" DROP COLUMN "welcome_promo_active";--> statement-breakpoint
ALTER TABLE "settings" DROP COLUMN "welcome_promo_kind";--> statement-breakpoint
ALTER TABLE "settings" DROP COLUMN "welcome_promo_value";--> statement-breakpoint
ALTER TABLE "settings" DROP COLUMN "welcome_promo_min_subtotal";--> statement-breakpoint
ALTER TABLE "settings" DROP COLUMN "welcome_promo_valid_days";--> statement-breakpoint
ALTER TABLE "orders" DROP COLUMN "promo_code_id";--> statement-breakpoint
DROP TYPE "public"."promo_kind";