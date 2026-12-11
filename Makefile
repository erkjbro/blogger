# Local environment for Verbose-Octo-Blog.
# Needs only Docker (with Compose v2) and make. Go and Node are used from
# containers when they aren't installed on the host.

COMPOSE       := docker compose
COMPOSE_DEV   := $(COMPOSE) -f compose.yaml -f compose.dev.yaml
GO_IMAGE      := golang:1.27-alpine
NODE_IMAGE    := node:24-alpine
SQLC_IMAGE    := sqlc/sqlc:1.31.1
REDOCLY_IMAGE := redocly/cli:2.90.0
PLAYWRIGHT_IMAGE := mcr.microsoft.com/playwright:v1.66.0-noble

# Pick up port overrides from .env (Compose reads it on its own).
-include .env
WEB_PORT ?= 8080
API_PORT ?= 8081

ifneq ($(shell command -v go 2>/dev/null),)
  GO := cd api && go
else
  GO := docker run --rm -e CGO_ENABLED=0 \
          -v "$(CURDIR)/api:/src" -w /src \
          -v vob-gomod:/go/pkg/mod -v vob-gobuild:/root/.cache/go-build \
          $(GO_IMAGE) go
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
        test test-api test-api-unit test-web e2e lint vet fmt gen lint-spec clean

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
	docker run --rm --add-host=host.docker.internal:host-gateway \
	  -e BASE_URL=http://host.docker.internal:$(WEB_PORT) \
	  -v "$(CURDIR)/e2e:/e2e" -w /e2e -v vob-e2e-modules:/e2e/node_modules \
	  $(PLAYWRIGHT_IMAGE) sh -c "npm ci --no-audit --no-fund --silent && node smoke.mjs"

lint: web/node_modules ## go vet, ESLint, TypeScript, and a check that API types match the spec
	$(GO) vet ./...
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
	-docker volume rm vob-gomod vob-gobuild vob-e2e-modules 2>/dev/null
