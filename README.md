# Verbose-Octo-Blog: VOB

[![CI](https://github.com/erkjbro/blogger/actions/workflows/ci.yml/badge.svg)](https://github.com/erkjbro/blogger/actions/workflows/ci.yml)

A blogging app. It started as a simple monolithic MERN app and is iterated on as a way to try out and review web development ideas: start with a straightforward design, then build on it.

The current version is a **Go API on Postgres** with a **React 19 + TypeScript** client built with Vite, all running locally in containers with one command.

```
browser ──▶ web (nginx) ──┬── static SPA (Vite build)
                          └── /api/* ──▶ api (Go) ──▶ db (Postgres 18)
                                                     ▲
                                  migrate (goose, runs once: schema + demo data)
```

| Path | What |
|---|---|
| [api/](api/) | Go 1.27 service: stdlib routing, pgx + [sqlc](https://sqlc.dev) queries, JWT cookie sessions. Contract in [api/openapi.yaml](api/openapi.yaml). |
| [api/db/](api/db/) | goose migrations, idempotent demo seed, sqlc query files |
| [web/](web/) | React 19 + TypeScript + Vite client, served by nginx |
| [e2e/](e2e/) | Playwright smoke test against the running stack |
| [compose.yaml](compose.yaml), [Makefile](Makefile) | The local environment |

## Quick start

Requires Docker (Compose v2) and `make`. No cloud services, and no local Go or Node install needed.

```sh
make up      # build, migrate, seed, and start everything
make dev     # same, with hot reload for the API (air) and web client (Vite HMR)
make reset   # wipe the database and reseed
make test    # Go + web test suites
make lint    # gofmt, go vet, ESLint, tsc, and checks that generated code is current
make e2e     # real-browser smoke test against `make up`
make help    # list every target
```

| Service | URL |
|---|---|
| Web | http://localhost:8080 |
| API | http://localhost:8081/api/health |
| Postgres | `localhost:5432` (user/pass/db: `vob`) — or `make psql` |

Demo accounts (password `demo1234`): `demo@vob.local`, `ada@vob.local`, `sam@vob.local` (no posts).
Ports, credentials and the session secret can be overridden by copying `.env.example` to `.env`. The built-in `JWT_SECRET` default is for local use only. Ports are bound to `127.0.0.1`, so other machines can't reach the stack; set `BIND_ADDR=0.0.0.0` only if you mean to share it (and set real credentials and a secret first).

## API

The contract is [api/openapi.yaml](api/openapi.yaml) (`make lint-spec`; a test fails if it drifts from the router).
Sessions are an httpOnly `vob_session` cookie set by signup/login; `Authorization: Bearer <token>` also works.
Errors are always `{"error": "...", "fields": {...}}`, with `fields` present for validation failures (422) and conflicts (409).

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/api/health` | | API + DB status |
| POST | `/api/auth/signup` | | 201, sets session cookie |
| POST | `/api/auth/login` | | sets session cookie |
| POST | `/api/auth/logout` | | clears cookie |
| GET | `/api/auth/me` | ✓ | current account + expiry |
| GET | `/api/blogs?limit&offset` | | newest first, paginated |
| POST | `/api/blogs` | ✓ | |
| GET | `/api/blogs/{id}` | | |
| PATCH | `/api/blogs/{id}` | owner | partial update |
| DELETE | `/api/blogs/{id}` | owner | |
| GET | `/api/users/{id}` | | public profile (no email) |
| GET | `/api/users/{id}/blogs` | | empty list if none |
| PATCH | `/api/users/{id}` | self | partial update |
| DELETE | `/api/users/{id}` | self | cascades to their blogs |

```sh
# try it
curl -c /tmp/vob.jar -H 'Content-Type: application/json' \
  -d '{"email":"demo@vob.local","password":"demo1234"}' localhost:8080/api/auth/login
curl -b /tmp/vob.jar localhost:8080/api/auth/me
```

`make test-api` runs the Go suite against throwaway Postgres databases. After changing `api/db/queries` or `api/openapi.yaml`, run `make gen` to regenerate the sqlc code and the web client's TypeScript types (`make lint` fails if the types are stale). Schema changes go in a new file under `api/db/migrations/`.

## Web client

[web/](web/) is React 19 + TypeScript, built with Vite and served by nginx, which also forwards `/api` to the Go service (same origin, so no CORS and the session cookie just works).

- **Routing:** React Router (data mode) with a lazily loaded chunk per page; `/blogs/new`, `/blogs/:id/edit` and `/account` require login and redirect back afterwards.
- **Data:** TanStack Query over a typed `openapi-fetch` client generated from the OpenAPI spec. Failed requests always throw, so a failed save never navigates away.
- **Forms:** react-hook-form + zod schemas that mirror the API's rules; server field errors (422/409) appear under the matching input.
- **UI kit:** the original Button/Card/Modal/Notification/Loader components in TypeScript with SCSS modules; modals use native `<dialog>`. `/sandbox` shows them all.
- **Security:** nginx sends a strict CSP (no inline scripts, eval or third-party origins; fonts are self-hosted) plus the usual hardening headers.
- **Tests:** Vitest + Testing Library render the real route tree against an in-memory fake of the API (MSW). `make e2e` drives a real Chromium through login, publish, delete and logout, and fails on any console error or CSP violation.

Without Docker, `cd web && npm install && npm run dev` serves the client on :5173 and proxies `/api` to `localhost:8081`.

## Roadmap

> This is a living roadmap.

### v0.1.0 — MERN (2021)
The original version: React (CRA) + Express + MongoDB Atlas, with JWT auth, CRUD for blogs and users, and the first UIKit. Its API design is in [diagrams/](diagrams/); the code lives in git history before the modernization.

### v0.2.0 — Modernization
- [x] Go API with Postgres, sqlc and goose; foreign keys replace Mongo's double bookkeeping
- [x] Cookie-based sessions; correct 401/403/422/409 semantics; partial updates
- [x] OpenAPI contract with a drift test; client types generated from it
- [x] React 19 + TypeScript + Vite client; TanStack Query; React Router
- [x] Form validation (react-hook-form + zod, replacing the planned Formik conversion)
- [x] Dockerized: one-command local stack with seeded data, hot-reload dev mode
- [x] Security headers, CSP, gzip
- [x] Unit, integration (real Postgres) and e2e (real browser) tests
- [x] CI: lint, race-enabled tests against Postgres, image builds and the browser smoke test; Dependabot for every ecosystem

### Feature backlog
- Auth improvements
  * Confirm password for signup
  * Email verification after signup
  * Password recovery & changing
  * MFA
  * Captcha
  * Login rate limiting
- Image/file handling
  * Object storage for assets/images
  * Let users export a copy of their data (PDF?), ideally without storing it long-term
- User model improvements
  * Bio, picture/avatar, social links, alternate email
- Blog model improvements
  * Richer content: multiple paragraphs and images, like a real blog (Markdown?)
  * Better create/edit page (preview, unsaved-changes warning)
- Caching strategy (e.g. Redis), with a container for local dev
- Deployment: the containers are host-agnostic; pick a target and add HTTPS (`COOKIE_SECURE=true`)
- Alternate clients
  * React Native mobile client
  * GraphQL version of the API?
- Decouple into services if the app ever outgrows the monolith

# Continuous integration

[.github/workflows/ci.yml](.github/workflows/ci.yml) runs on every pull request and push to `main`, using the same make targets as local development:

| Job | Runs |
|---|---|
| API (Go) | `make lint-api` (gofmt, go vet, sqlc drift), `make lint-spec`, `go test -race` against a Postgres service |
| Web (TypeScript) | `make lint-web` (ESLint, tsc, API types match the spec), `make test-web`, production build |
| Containers + browser | after both pass: `make up` (builds every image, migrates, seeds), then `make e2e` in Chromium |

[Dependabot](.github/dependabot.yml) proposes weekly updates for Go modules, npm (web and e2e), Docker images and GitHub Actions; CI gates each one.

# Development workflow

## Pull request guidelines
* Fetch the latest main: `git pull origin main` or `git fetch origin main` (don't forget to stay on the `main` branch).
* Create a new branch: `git checkout -b new-branch`.
* Make your changes and commit often.
* Were commits pushed to `origin`? If so, rebase your branch: `git fetch origin main` then `git rebase main`.
* Resolve conflicts on each commit, then `git rebase --continue` until you've cleared them all.
* Test your code: `make lint test`, and `make up && make e2e` for anything user-facing.
* Push your code.
   - New branch: `git push origin new-branch`.
   - After a rebase: `git push origin new-branch --force-with-lease`.
* Create the PR against `main`.

# Collaborators

| Name | Role | Contact | Timezone |
| --- | --- | --- | --- |
| Erik J Brown | Everything | erkjbro@erikjbrown.tech | USA (GMT-5) |
