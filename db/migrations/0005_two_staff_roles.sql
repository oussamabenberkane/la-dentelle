ALTER TABLE "staff_members" ALTER COLUMN "role" SET DATA TYPE text;--> statement-breakpoint
-- Hand-added data step: kitchen accounts lose access (reactivate from Équipe if needed) rather than silently becoming full admins.
UPDATE "staff_members" SET "active" = false WHERE "role" = 'kitchen';--> statement-breakpoint
UPDATE "staff_members" SET "role" = 'admin' WHERE "role" IN ('owner', 'manager', 'kitchen');--> statement-breakpoint
DROP TYPE "public"."staff_role";--> statement-breakpoint
CREATE TYPE "public"."staff_role" AS ENUM('admin', 'courier');--> statement-breakpoint
ALTER TABLE "staff_members" ALTER COLUMN "role" SET DATA TYPE "public"."staff_role" USING "role"::"public"."staff_role";