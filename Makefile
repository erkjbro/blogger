# Local environment for Verbose-Octo-Blog.
# Needs only Docker (with Compose v2) and make; Go is used from a container
# when it isn't installed on the host.

COMPOSE     := docker compose
COMPOSE_DEV := $(COMPOSE) -f compose.yaml -f compose.dev.yaml
GO_IMAGE    := golang:1.27-alpine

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

.DEFAULT_GOAL := help
.PHONY: help up dev down reset migrate seed db-status logs ps psql test vet fmt clean

help: ## Show this help
	@awk 'BEGIN {FS = ":.*## "} /^[a-zA-Z_-]+:.*## / {printf "  \033[36m%-10s\033[0m %s\n", $$1, $$2}' $(MAKEFILE_LIST)

# --- Environment -------------------------------------------------------------

up: ## Build and start the full stack (migrated + seeded) in the background
	$(COMPOSE) up -d --build
	@echo ""
	@echo "  web  http://localhost:$(WEB_PORT)"
	@echo "  api  http://localhost:$(API_PORT)/api/health"
	@echo "  demo login: demo@vob.local / demo1234"

dev: ## Start the stack with hot reload (foreground; Ctrl-C to stop)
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

# --- Code --------------------------------------------------------------------

test: ## Run Go tests
	$(GO) test ./...

vet: ## Run go vet
	$(GO) vet ./...

fmt: ## Format Go code
	$(GO) fmt ./...

clean: ## Remove containers, volumes and locally built images
	$(COMPOSE) down -v --remove-orphans --rmi local
	-docker volume rm vob-gomod vob-gobuild 2>/dev/null
