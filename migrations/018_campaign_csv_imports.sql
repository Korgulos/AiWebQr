CREATE TABLE campaign_csv_imports (
    user_id integer NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    request_id uuid NOT NULL,
    request_hash text NOT NULL,
    result jsonb NOT NULL,
    PRIMARY KEY (user_id, request_id)
);
