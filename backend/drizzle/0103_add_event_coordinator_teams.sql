ALTER TABLE "events" ADD COLUMN IF NOT EXISTS "team_management" text;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "event_coordinator_teams" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "event_coordinator_teams_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"event_id" integer NOT NULL,
	"team_name" text NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "event_coordinator_team_slots" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "event_coordinator_team_slots_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"team_id" integer NOT NULL,
	"slot_code" text NOT NULL,
	"registration_id" integer
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_event_coordinator_teams_event_id" ON "event_coordinator_teams" USING btree ("event_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_event_coordinator_team_slots_team_id" ON "event_coordinator_team_slots" USING btree ("team_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_event_coordinator_team_slots_registration_id" ON "event_coordinator_team_slots" USING btree ("registration_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "event_coordinator_team_slots_team_slot_unique_pg" ON "event_coordinator_team_slots" USING btree ("team_id","slot_code");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "event_coordinator_team_slots_registration_unique_pg" ON "event_coordinator_team_slots" USING btree ("registration_id");
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "event_coordinator_teams" ADD CONSTRAINT "event_coordinator_teams_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "event_coordinator_team_slots" ADD CONSTRAINT "event_coordinator_team_slots_team_id_event_coordinator_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."event_coordinator_teams"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "event_coordinator_team_slots" ADD CONSTRAINT "event_coordinator_team_slots_registration_id_event_registrations_id_fk" FOREIGN KEY ("registration_id") REFERENCES "public"."event_registrations"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
