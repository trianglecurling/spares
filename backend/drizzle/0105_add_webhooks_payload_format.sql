ALTER TABLE "webhooks" ADD COLUMN IF NOT EXISTS "payload_format" text DEFAULT 'generic' NOT NULL;
