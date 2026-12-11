ALTER TABLE "categories" ADD COLUMN "name_ar" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "labels" ADD COLUMN "name_ar" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "name_ar" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "hero_slides" ADD COLUMN "title_ar" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "hero_slides" ADD COLUMN "cta_label_ar" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "home_sections" ADD COLUMN "title_ar" text DEFAULT '' NOT NULL;