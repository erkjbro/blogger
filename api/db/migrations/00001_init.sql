-- +goose Up
-- pgcrypto provides crypt()/gen_salt() for bcrypt hashing in seed data.
CREATE EXTENSION IF NOT EXISTS pgcrypto;
-- citext gives case-insensitive email uniqueness.
CREATE EXTENSION IF NOT EXISTS citext;

CREATE TABLE users (
    id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    name          text        NOT NULL CHECK (length(btrim(name)) > 0),
    email         citext      NOT NULL UNIQUE,
    password_hash text        NOT NULL,
    created_at    timestamptz NOT NULL DEFAULT now(),
    updated_at    timestamptz NOT NULL DEFAULT now()
);

-- Replaces the Mongo user.blogs[] / blog.creator double bookkeeping:
-- ownership lives only here, and deleting a user cascades to their blogs.
CREATE TABLE blogs (
    id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id    uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    title      text        NOT NULL CHECK (length(btrim(title)) > 0),
    content    text        NOT NULL CHECK (length(content) >= 5),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX blogs_created_at_idx ON blogs (created_at DESC);
CREATE INDEX blogs_user_id_created_at_idx ON blogs (user_id, created_at DESC);

-- +goose StatementBegin
CREATE FUNCTION set_updated_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$;
-- +goose StatementEnd

CREATE TRIGGER users_set_updated_at BEFORE UPDATE ON users
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER blogs_set_updated_at BEFORE UPDATE ON blogs
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- +goose Down
DROP TABLE IF EXISTS blogs;
DROP TABLE IF EXISTS users;
DROP FUNCTION IF EXISTS set_updated_at();
