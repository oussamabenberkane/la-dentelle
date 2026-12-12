ALTER TABLE "settings" ADD COLUMN "ordering_override" text;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "ordering_override_until" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "settings" ADD CONSTRAINT "settings_ordering_override_check" CHECK ("settings"."ordering_override" in ('open', 'closed') or "settings"."ordering_override" is null);