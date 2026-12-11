ALTER TABLE "delivery_zones" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP TABLE "delivery_zones" CASCADE;--> statement-breakpoint
ALTER TABLE "customer_addresses" DROP CONSTRAINT IF EXISTS "customer_addresses_commune_id_delivery_zones_id_fk";
--> statement-breakpoint
DROP INDEX "customer_addresses_commune_idx";--> statement-breakpoint
ALTER TABLE "customer_addresses" DROP COLUMN "commune_id";--> statement-breakpoint
ALTER TABLE "orders" DROP COLUMN "commune_id";