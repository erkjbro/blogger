-- Demo data for local environments. Applied with `goose -no-versioning`,
-- so it runs on every `make seed`; ON CONFLICT keeps it idempotent.
-- Fixed UUIDs make links and tests stable across resets.
--
-- All demo accounts use the password: demo1234
-- crypt(..., gen_salt('bf')) yields a $2a$ bcrypt hash that Go's
-- golang.org/x/crypto/bcrypt verifies directly.

-- +goose Up
INSERT INTO users (id, name, email, password_hash) VALUES
    ('00000000-0000-4000-8000-000000000001', 'Demo User',  'demo@vob.local', crypt('demo1234', gen_salt('bf', 10))),
    ('00000000-0000-4000-8000-000000000002', 'Ada Writer', 'ada@vob.local',  crypt('demo1234', gen_salt('bf', 10))),
    ('00000000-0000-4000-8000-000000000003', 'Sam Reader', 'sam@vob.local',  crypt('demo1234', gen_salt('bf', 10)))
ON CONFLICT (id) DO NOTHING;

INSERT INTO blogs (id, user_id, title, content, created_at, updated_at) VALUES
    ('10000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001',
     'Hello, VOB',
     'Welcome to Verbose-Octo-Blog. This post was created by the local seed so the app has something to show the moment it starts.',
     now() - interval '30 days', now() - interval '30 days'),
    ('10000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000001',
     'From MERN to Go + Postgres',
     'The original API was Express and MongoDB. The rewrite keeps the same endpoints but moves ownership into a foreign key, so no more multi-document transactions.',
     now() - interval '21 days', now() - interval '20 days'),
    ('10000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000001',
     'Running everything with make',
     'make up builds the images, waits for Postgres, runs migrations, seeds this data and starts the API and web client. make reset wipes it and starts fresh.',
     now() - interval '14 days', now() - interval '14 days'),
    ('10000000-0000-4000-8000-000000000004', '00000000-0000-4000-8000-000000000002',
     'Notes on writing every day',
     'Short posts, published often, beat long drafts that never ship. Keep a running list of ideas and pick the smallest one when you sit down.',
     now() - interval '12 days', now() - interval '12 days'),
    ('10000000-0000-4000-8000-000000000005', '00000000-0000-4000-8000-000000000002',
     'Why foreign keys matter',
     'When ownership is stored in two places, the two places eventually disagree. A single foreign key with ON DELETE CASCADE removes a whole class of bugs.',
     now() - interval '9 days', now() - interval '9 days'),
    ('10000000-0000-4000-8000-000000000006', '00000000-0000-4000-8000-000000000002',
     'A tiny style guide',
     'Prefer plain words. Cut the first paragraph. End when you are done, not when you run out of things to say.',
     now() - interval '6 days', now() - interval '6 days'),
    ('10000000-0000-4000-8000-000000000007', '00000000-0000-4000-8000-000000000002',
     'Draft: containers for local dev',
     'One compose file for the full stack, one override for hot reload. Nothing depends on a cloud deployment to try the app.',
     now() - interval '4 days', now() - interval '4 days'),
    ('10000000-0000-4000-8000-000000000008', '00000000-0000-4000-8000-000000000001',
     'Typed end to end',
     'The API is described in OpenAPI, and the React client generates its types from that spec, so a renamed field fails the frontend build instead of production.',
     now() - interval '2 days', now() - interval '2 days'),
    ('10000000-0000-4000-8000-000000000009', '00000000-0000-4000-8000-000000000002',
     'Weekend reading list',
     'A few long-form pieces on databases, a couple on writing, and one on why boring technology is usually the right call.',
     now() - interval '1 day', now() - interval '1 day'),
    ('10000000-0000-4000-8000-000000000010', '00000000-0000-4000-8000-000000000001',
     'What is next',
     'Port the remaining endpoints, move the frontend to Vite and TypeScript, then add CI that runs make lint and make test on every push.',
     now() - interval '3 hours', now() - interval '3 hours')
ON CONFLICT (id) DO NOTHING;

-- Sam Reader intentionally has no posts, to exercise the empty-state path.

-- +goose Down
DELETE FROM users WHERE id IN (
    '00000000-0000-4000-8000-000000000001',
    '00000000-0000-4000-8000-000000000002',
    '00000000-0000-4000-8000-000000000003'
);
