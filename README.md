# Verbose-Octo-Blog: VOB

A blogging app. Starting with a simple monolithic MERN structure and then iterating with improvements. The main purpose of this app is to make a straightforward design and then build upon it.

## Local environment

> The app has been rebuilt as a Go API + Postgres + Vite/React/TypeScript client (`api/`, `web/`).
> The original MERN `backend/` and `frontend/` remain for reference until they're removed.

Requires Docker (Compose v2) and `make`. No cloud services, and no local Go or Node install needed.

```sh
make up      # build, migrate, seed, and start everything
make dev     # same, with hot reload for the API (air) and web client (Vite HMR)
make reset   # wipe the database and reseed
make test    # Go + web test suites
make lint    # go vet, ESLint, TypeScript, API-types-match-spec check
make e2e     # real-browser smoke test against `make up`
make help    # list every target
```

| Service | URL |
|---|---|
| Web | http://localhost:8080 |
| API | http://localhost:8081/api/health |
| Postgres | `localhost:5432` (user/pass/db: `vob`) |

Demo accounts (password `demo1234`): `demo@vob.local`, `ada@vob.local`, `sam@vob.local` (no posts).
Ports and credentials can be overridden by copying `.env.example` to `.env`.

### API

The contract is [api/openapi.yaml](api/openapi.yaml) (`make lint-spec`; a test fails if it drifts from the router).
Sessions are an httpOnly `vob_session` cookie set by signup/login; `Authorization: Bearer <token>` also works.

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

`make test-api` runs the Go suite against throwaway Postgres databases. After changing `api/db/queries` or `api/openapi.yaml`, run `make gen` to regenerate the sqlc code and the web client's TypeScript types (`make lint` fails if the types are stale).

### Web client

[web/](web/) is React 19 + TypeScript, built with Vite and served by nginx, which also forwards `/api` to the Go service (same origin, so no CORS and the session cookie just works).

- **Routing:** React Router (data mode) with a lazily loaded chunk per page; `/blogs/new`, `/blogs/:id/edit` and `/account` require login and redirect back afterwards.
- **Data:** TanStack Query over a typed `openapi-fetch` client generated from the OpenAPI spec. Failed requests always throw, so a failed save never navigates away.
- **Forms:** react-hook-form + zod schemas that mirror the API's rules; server field errors (422/409) appear under the matching input.
- **UI kit:** the original Button/Card/Modal/Notification/Loader components in TypeScript with SCSS modules; modals use native `<dialog>`. `/sandbox` shows them all.
- **Tests:** Vitest + Testing Library render the real route tree against an in-memory fake of the API (MSW). `make e2e` drives a real Chromium through login, publish, delete and logout, and fails on any console error or CSP violation.

Without Docker, `cd web && npm install && npm run dev` serves the client on :5173 and proxies `/api` to `localhost:8081`.

## VOB Roadmap
> This is a living roadmap and not yet completed.

### v0.1.0
- Build the MERN App - Basic Starting Version
  * Web Client - React
    - Public & protected areas
    - SCSS styling & start UIKit
    - Decent UI just to interact with backend
  * API - Node.js + Express
    - CRUD for blogs
    - CRUD for users
    - auth with jwts
  * Database Connection - MongoDB (Atlas)

- Build out the client UIKit
  * Form Elements
    - Button
    - Input
    - TextArea
  * Card
    - FormCard ?
  * Backdrop
  * Notification
  * Modal
  * Component Variants (square, primary, secondary, etc.)
  * Some Responsive Updates

- Testing
  * Create unit tests for frontend and backend

- Configure AWS Architecture
  * eb cli deployment
  * amplify frontend

### Feature Backlog
- Form Updates
  * Formik Conversion
  * Validation

- Auth Improvements
  * Confirm password for signup
  * Email user to verify account after successful signup
  * Password recovery & changing
  * MFA
  * Captcha
    - h?
    - re?
  * IAM / Federation?
  * Passport.js?

- Image/File Handling
  * Configure S3 storage for assets/images
  * Generate pdfs.
    - Allow users to request a copy of their data.
    - Perhaps email users with the pdf attached.
    - Store pdfs in S3 bucket? Prefer to delete them.

- User Model Improvements
  * Make user profiles more realistic and comparable to other apps.
    - User Bio
    - Picture / Avatar
    - Social Links
    - Alternate Email
    - ...rest

- Blog Model Improvements
  * Content should probably be an array of data. Allow users to add
  multiple paragraphs and images between. Like a real blog.
  * Improve blog create / edit page.

- Enhance app for prod deployment
  * Compression
  * Security Headers
  * ...rest

- Dockerize app

- Implement caching strategy using Redis
  * Redis docker container for dev
  * Redis ElastiCache for prod

- Improve Testing
  * unit & integration?
  * e2e?

- Create alternate client built around Redux

- Create mobile client with React Native

- Convert api to TypeScript

- Convert client(s) to TypeScript

- Make alternate GraphQL version of app?

- Decouple app and create a microservice architecture
  * SAM? Deploy containers to lambdas? Probably going serverless.

# Get started
 * Clone the project.
 * `yarn install`: Install all dependencies. Be sure to do this in the project root and also the `backend` and `frontend`.
 * `yarn start`: Start the project for development

# Project structure & architecture

 **Dependencies:**

  - [x] concurrently

 **Project Structure:**

VOB is being developed with a monolithic structure for the sake of simplicity. The *React* web client is stored in the `frontend`
directory, and the *Node.js* rest api is in the `backend` directory. There will be more details about the structure of each
component within their respective directories.

# Development Workflow
> Feature Branch Workflow, Git Workflow, or another Workflow Strategy? `main`, `develop`, `feature`, `release`, `hotfix`, or `bug` Branches? Branch naming conventions? Add notes about you & your team's workflow methodology.

> Notes on the project's convention for features, hotfixes, release, etc.

## Pull Request Guidelines
   * Fetch the latest main: `git pull origin main` or `git fetch origin main` (Don't forget to stay on `main` branch)
   * Create a new branch: `git checkout -b new-branch`.
   * Make your changes and commit often.
   * Were commits pushed to `origin`? If so, you should rebase your branch. Fetch with `git fetch origin main` and run
   `git rebase main`.
   * Resolve conflicts on each commit. Do it with `kdiff3` or anything that suits you. Add these modification and run `git rebase --continue` until you've cleared all conflicts.
   * Test your code.
   * Push your code.
      - If the branch is new, you just use `git push origin new-branch`.
      - If you had to rebase, you'll need to force the push with `git push origin new-branch -f`.
   * Create the PR and point to the [`main` / `develop`] Branch.

# DevOps Info
> Development, Staging, and Production Info?

Nothing setup yet. Planning to use AWS Amplify for the frontend and AWS EB for the backend.

# Collaborators

| Name | Role | Contact | Timezone |
| --- | --- | --- | --- |
| Erik J Brown | Everything | erkjbro@erikjbrown.tech | USA (GMT-5) |
