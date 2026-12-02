ALTER TABLE "promo_codes" ADD COLUMN "showcase_active" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "promo_codes" ADD COLUMN "showcase_starts_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "promo_codes" ADD COLUMN "showcase_ends_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "promo_codes" ADD COLUMN "showcase_title" text;--> statement-breakpoint
ALTER TABLE "promo_codes" ADD COLUMN "showcase_message" text;