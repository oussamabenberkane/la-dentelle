ALTER TABLE "staff_members" ADD COLUMN "available" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "delivery_issue" text;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "delivery_issue_at" timestamp with time zone;