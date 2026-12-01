ALTER TABLE blog_posts ADD COLUMN path text;

UPDATE blog_posts SET path = '/news/' || slug;

ALTER TABLE blog_posts
    ALTER COLUMN path SET NOT NULL,
    ADD CONSTRAINT blog_posts_path_key UNIQUE (path),
    ADD CONSTRAINT blog_posts_path_format CHECK (
        char_length(path) <= 240 AND path ~ '^(/[a-z0-9]+([-_][a-z0-9]+)*)+$'
    );
