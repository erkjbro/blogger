# Local environment for Verbose-Octo-Blog.
# Needs only Docker (with Compose v2) and make. Go and Node are used from
# containers when they aren't installed on the host.

COMPOSE       := docker compose
COMPOSE_DEV   := $(COMPOSE) -f compose.yaml -f compose.dev.yaml
GO_IMAGE      := golang:1.27-alpine
NODE_IMAGE    := node:24-alpine
SQLC_IMAGE    := sqlc/sqlc:1.31.1
REDOCLY_IMAGE := redocly/cli:2.90.0
# The browser image must match the playwright npm version, so read it from
# e2e/package.json (bumped by Dependabot) rather than repeating it here.
PLAYWRIGHT_VERSION := $(shell sed -n 's/.*"playwright": *"\([0-9.]*\)".*/\1/p' e2e/package.json)
PLAYWRIGHT_IMAGE   := mcr.microsoft.com/playwright:v$(PLAYWRIGHT_VERSION)-noble

# Pick up port overrides from .env (Compose reads it on its own).
-include .env
WEB_PORT ?= 8080
API_PORT ?= 8081

ifneq ($(shell command -v go 2>/dev/null),)
  GO    := cd api && go
  GOFMT := cd api && gofmt
else
  GO_RUN := docker run --rm -e CGO_ENABLED=0 \
              -v "$(CURDIR)/api:/src" -w /src \
              -v vob-gomod:/go/pkg/mod -v vob-gobuild:/root/.cache/go-build \
              $(GO_IMAGE)
  GO    := $(GO_RUN) go
  GOFMT := $(GO_RUN) gofmt
endif

ifneq ($(shell command -v npm 2>/dev/null),)
  NPM := cd web && npm
else
  # Mount the repo root so `gen:api` can read ../api/openapi.yaml.
  NPM := docker run --rm -u "$$(id -u):$$(id -g)" -e HOME=/tmp -e npm_config_cache=/tmp/.npm \
           -v "$(CURDIR):/src" -w /src/web $(NODE_IMAGE) npm
endif

.DEFAULT_GOAL := help
.PHONY: help up dev down reset migrate seed db-status logs ps psql \
        test test-api test-api-unit test-web e2e lint lint-api lint-web lint-spec \
        vet fmt gen clean

help: ## Show this help
	@awk 'BEGIN {FS = ":.*## "} /^[a-zA-Z_-]+:.*## / {printf "  \033[36m%-14s\033[0m %s\n", $$1, $$2}' $(MAKEFILE_LIST)

# --- Environment -------------------------------------------------------------

up: ## Build and start the full stack (migrated + seeded) in the background
	$(COMPOSE) up -d --build
	@echo ""
	@echo "  web  http://localhost:$(WEB_PORT)"
	@echo "  api  http://localhost:$(API_PORT)/api/health"
	@echo "  demo login: demo@vob.local / demo1234"

dev: ## Start the stack with hot reload for API and web (foreground; Ctrl-C to stop)
	$(COMPOSE_DEV) up --build

down: ## Stop containers (keeps database data)
	$(COMPOSE) down --remove-orphans

reset: ## Wipe the database volume and start fresh with seed data
	$(COMPOSE) down -v --remove-orphans
	$(MAKE) up

# --- Database ----------------------------------------------------------------

migrate: ## Apply pending schema migrations
	$(COMPOSE) run --rm --build migrate migrate

seed: ## Re-apply demo seed data (idempotent)
	$(COMPOSE) run --rm --build migrate seed

db-status: ## Show migration status
	$(COMPOSE) run --rm --build migrate status

psql: ## Open a psql shell in the database container
	$(COMPOSE) exec db sh -c 'psql -U "$$POSTGRES_USER" -d "$$POSTGRES_DB"'

# --- Observability -----------------------------------------------------------

logs: ## Follow logs for all services
	$(COMPOSE) logs -f --tail=100

ps: ## List running services and their health
	$(COMPOSE) ps

# --- Quality -----------------------------------------------------------------

test: test-api test-web ## Run every test suite

test-api: ## Go tests, including database tests (starts Postgres if needed)
	$(COMPOSE) run --rm --build test

test-api-unit: ## Go tests that don't need a database
	$(GO) test -count=1 ./...

test-web: web/node_modules ## Web client tests (Vitest)
	$(NPM) test

e2e: ## Real-browser smoke test against the running stack (run `make up` first)
	@# Join the web container's network namespace and browse http://localhost,
	@# as a user would. (A Compose hostname like http://web gets upgraded to
	@# https by Chromium; localhost is exempt.) Ports stay loopback-only.
	docker run --rm --network container:$$(docker compose ps -q web) -e BASE_URL=http://localhost \
	  -v "$(CURDIR)/e2e:/e2e" -w /e2e -v vob-e2e-modules:/e2e/node_modules \
	  $(PLAYWRIGHT_IMAGE) sh -c "npm ci --no-audit --no-fund --silent && node smoke.mjs"

lint: lint-api lint-web ## All static checks (what CI runs)

lint-api: ## gofmt, go vet, and a check that sqlc code matches db/queries
	@unformatted="$$($(GOFMT) -l .)"; \
	  if [ -n "$$unformatted" ]; then echo "gofmt needed (run make fmt):"; echo "$$unformatted"; exit 1; fi
	$(GO) vet ./...
	docker run --rm -v "$(CURDIR)/api:/src" -w /src $(SQLC_IMAGE) diff

lint-web: web/node_modules ## ESLint, TypeScript, and a check that API types match openapi.yaml
	$(NPM) run lint
	$(NPM) run typecheck
	$(NPM) run check:api

lint-spec: ## Validate api/openapi.yaml
	docker run --rm -v "$(CURDIR)/api:/spec" -w /spec $(REDOCLY_IMAGE) lint openapi.yaml

fmt: ## Format Go code
	$(GO) fmt ./...

gen: web/node_modules ## Regenerate sqlc query code and the web client's API types
	docker run --rm -u "$$(id -u):$$(id -g)" -v "$(CURDIR)/api:/src" -w /src $(SQLC_IMAGE) generate
	$(NPM) run gen:api

web/node_modules: web/package-lock.json
	$(NPM) ci --no-audit --no-fund
	@touch $@

clean: ## Remove containers, volumes and locally built images
	$(COMPOSE) down -v --remove-orphans --rmi local
	-docker volume rm vob-gomod vob-gobuild vob-e2e-modules 2>/dev/null; true
