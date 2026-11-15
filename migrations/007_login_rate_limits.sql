CREATE TABLE login_rate_limits (
	key text PRIMARY KEY,
	attempts integer NOT NULL CHECK (attempts > 0),
	expires_at timestamptz NOT NULL
);

CREATE INDEX login_rate_limits_expiry ON login_rate_limits (expires_at);
