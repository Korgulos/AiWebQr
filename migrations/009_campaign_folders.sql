CREATE TABLE campaign_folders (
    folder_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id integer NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    name varchar(60) NOT NULL CHECK (char_length(trim(name)) > 0),
    UNIQUE (user_id, folder_id)
);

CREATE UNIQUE INDEX campaign_folders_owner_name ON campaign_folders (user_id, lower(name));

ALTER TABLE campaigns ADD COLUMN folder_id uuid;
ALTER TABLE campaigns ADD CONSTRAINT campaigns_owned_folder
    FOREIGN KEY (user_id, folder_id) REFERENCES campaign_folders (user_id, folder_id)
    ON DELETE SET NULL (folder_id);

CREATE INDEX campaigns_owner_folder ON campaigns (user_id, folder_id)
    WHERE folder_id IS NOT NULL;
