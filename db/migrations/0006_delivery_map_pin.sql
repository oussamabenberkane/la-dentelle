ALTER TABLE "customer_addresses" ADD COLUMN "area" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "customer_addresses" ADD COLUMN "lat" double precision;--> statement-breakpoint
ALTER TABLE "customer_addresses" ADD COLUMN "lng" double precision;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "delivery_fee" integer DEFAULT 600 NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "delivery_eta_min" integer DEFAULT 30 NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "delivery_eta_max" integer DEFAULT 45 NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD CONSTRAINT "settings_delivery_fee_check" CHECK ("settings"."delivery_fee" >= 0);--> statement-breakpoint
ALTER TABLE "settings" ADD CONSTRAINT "settings_delivery_eta_check" CHECK ("settings"."delivery_eta_min" > 0 and "settings"."delivery_eta_max" >= "settings"."delivery_eta_min");--> statement-breakpoint
-- Hand-added data step: keep the neighbourhood name of saved addresses before zones are dropped (0007).
UPDATE "customer_addresses" AS a SET "area" = split_part(z."name", ' / ', 1) FROM "delivery_zones" AS z WHERE z."id" = a."commune_id";
