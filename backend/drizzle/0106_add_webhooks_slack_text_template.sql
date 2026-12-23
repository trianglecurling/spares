ALTER TABLE "webhooks" ADD COLUMN IF NOT EXISTS "slack_text_template" text;
--> statement-breakpoint
ALTER TABLE "webhooks" ALTER COLUMN "payload_format" SET DEFAULT 'json';
--> statement-breakpoint
UPDATE "webhooks" SET "payload_format" = 'json' WHERE "payload_format" = 'generic' OR "payload_format" IS NULL;
