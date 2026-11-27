CREATE TABLE qr_style_presets (
    preset_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id integer NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    name varchar(60) NOT NULL CHECK (char_length(trim(name)) > 0),
    design jsonb NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX qr_style_presets_owner_name ON qr_style_presets (user_id, lower(name));
