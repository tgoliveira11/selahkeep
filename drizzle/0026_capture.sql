CREATE TABLE capture_operations (
  id uuid PRIMARY KEY,
  owner_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('pair', 'save')),
  key_id uuid REFERENCES api_keys(id) ON DELETE CASCADE,
  verifier text NOT NULL UNIQUE,
  digest text,
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  CHECK (kind = 'pair' OR (digest IS NOT NULL AND key_id IS NOT NULL))
);
--> statement-breakpoint
CREATE INDEX capture_operation_expiry ON capture_operations(expires_at);
--> statement-breakpoint
CREATE INDEX capture_operation_owner ON capture_operations(owner_id, key_id);
