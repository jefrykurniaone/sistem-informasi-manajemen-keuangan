CREATE TABLE "complex_settings" (
	"id" smallint PRIMARY KEY NOT NULL,
	"invoice_issued_email_enabled" boolean DEFAULT true NOT NULL,
	CONSTRAINT "complex_settings_single_row_check" CHECK ("complex_settings"."id" = 1)
);
--> statement-breakpoint
INSERT INTO "complex_settings" ("id") VALUES (1);
