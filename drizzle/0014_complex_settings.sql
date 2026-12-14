CREATE TABLE "complex_settings" (
	"key" text PRIMARY KEY NOT NULL,
	"value" jsonb NOT NULL
);
--> statement-breakpoint
INSERT INTO "complex_settings" ("key", "value") VALUES ('invoice_issued_email_enabled', 'true'::jsonb);
