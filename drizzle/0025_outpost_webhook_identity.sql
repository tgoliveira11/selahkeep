ALTER TABLE "outpost_webhook_events"
  ADD COLUMN "provider_event_id" text,
  ADD COLUMN "verified_at" timestamp with time zone,
  ADD COLUMN "disposition" text;
--> statement-breakpoint
CREATE INDEX "outpost_webhook_provider_event_id_idx"
  ON "outpost_webhook_events" ("provider", "provider_event_id");
