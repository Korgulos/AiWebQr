CREATE TABLE paddle_checkouts (
    transaction_id text PRIMARY KEY,
    user_id integer NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    canceled_at timestamptz
);

CREATE INDEX paddle_checkouts_owner ON paddle_checkouts (user_id, created_at DESC);

CREATE TABLE paddle_subscriptions (
    subscription_id text PRIMARY KEY,
    transaction_id text NOT NULL UNIQUE REFERENCES paddle_checkouts(transaction_id) ON DELETE CASCADE,
    customer_id text NOT NULL,
    status text NOT NULL,
    eligible boolean NOT NULL,
    provider_updated_at timestamptz NOT NULL
);
