CREATE TABLE "customer_contacts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"channel" text NOT NULL,
	"note" text,
	"contacted_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "customer_contacts_channel_check" CHECK ("customer_contacts"."channel" in ('call','whatsapp','email')),
	CONSTRAINT "customer_contacts_note_check" CHECK ("customer_contacts"."note" is null or char_length("customer_contacts"."note") <= 200)
);
--> statement-breakpoint
ALTER TABLE "customer_contacts" ADD CONSTRAINT "customer_contacts_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "customer_contacts" ADD CONSTRAINT "customer_contacts_contacted_by_staff_members_id_fk" FOREIGN KEY ("contacted_by") REFERENCES "public"."staff_members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "customer_contacts_user_created_idx" ON "customer_contacts" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "customer_contacts_by_idx" ON "customer_contacts" USING btree ("contacted_by");