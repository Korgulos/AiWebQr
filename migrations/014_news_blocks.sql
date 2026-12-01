ALTER TABLE blog_posts
    DROP CONSTRAINT blog_posts_slug_check,
    ADD CONSTRAINT blog_posts_slug_check CHECK (
        char_length(slug) <= 100 AND slug ~ '^[a-z0-9]+([-_][a-z0-9]+)*$'
    ),
    ALTER COLUMN body DROP NOT NULL,
    ADD COLUMN blocks jsonb,
    ADD CONSTRAINT blog_posts_content_check CHECK (
        (blocks IS NULL AND body IS NOT NULL)
        OR (blocks IS NOT NULL AND body IS NULL AND jsonb_typeof(blocks) = 'array')
    );
