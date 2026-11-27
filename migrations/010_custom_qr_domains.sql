CREATE TABLE custom_qr_domains (
    user_id integer PRIMARY KEY REFERENCES users(user_id) ON DELETE CASCADE,
    hostname varchar(253) NOT NULL,
    challenge varchar(64) NOT NULL,
    verified_at timestamptz
);

CREATE UNIQUE INDEX custom_qr_domains_verified_host ON custom_qr_domains (hostname)
    WHERE verified_at IS NOT NULL;
