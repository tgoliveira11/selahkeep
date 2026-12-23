CREATE TABLE capture_recipients (
  id uuid PRIMARY KEY,
  owner_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  key_id uuid NOT NULL UNIQUE,
  iv text NOT NULL,
  wrapped text NOT NULL,
  UNIQUE (owner_id, id)
);
--> statement-breakpoint
CREATE TABLE capture_inbox (
  id uuid PRIMARY KEY,
  owner_id uuid NOT NULL,
  recipient uuid NOT NULL,
  sealed text,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (owner_id, recipient) REFERENCES capture_recipients(owner_id, id) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX capture_pending_owner ON capture_inbox(owner_id, created_at) WHERE sealed IS NOT NULL;
