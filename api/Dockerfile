# syntax=docker/dockerfile:1

ARG GO_VERSION=1.27

# ---- base: toolchain + module cache -----------------------------------------
FROM golang:${GO_VERSION}-alpine AS base
WORKDIR /app
ENV CGO_ENABLED=0
COPY go.mod go.sum ./
RUN --mount=type=cache,target=/go/pkg/mod go mod download

# ---- dev: hot reload with air (used by compose.dev.yaml) ---------------------
FROM base AS dev
RUN --mount=type=cache,target=/go/pkg/mod \
    go install github.com/air-verse/air@v1.67.5
CMD ["air", "-c", ".air.toml"]

# ---- build: static api binary ------------------------------------------------
FROM base AS build
COPY . .
RUN --mount=type=cache,target=/go/pkg/mod \
    --mount=type=cache,target=/root/.cache/go-build \
    go build -trimpath -ldflags="-s -w" -o /out/api ./cmd/api

# ---- goose: migration tool, Postgres driver only -----------------------------
FROM base AS goose
RUN --mount=type=cache,target=/go/pkg/mod \
    --mount=type=cache,target=/root/.cache/go-build \
    go install -trimpath -ldflags="-s -w" \
      -tags='no_clickhouse no_libsql no_mssql no_mysql no_sqlite3 no_vertica no_ydb' \
      github.com/pressly/goose/v3/cmd/goose@v3.30.2

# ---- migrate: one-shot job that applies migrations and seed data -------------
FROM alpine:3 AS migrate
COPY --from=goose /go/bin/goose /usr/local/bin/goose
COPY db /db
COPY scripts/migrate.sh /usr/local/bin/migrate
RUN chmod +x /usr/local/bin/migrate
USER nobody
ENTRYPOINT ["migrate"]
CMD ["all"]

# ---- runtime: final image (default target) -----------------------------------
FROM gcr.io/distroless/static-debian12:nonroot AS runtime
COPY --from=build /out/api /api
EXPOSE 8081
HEALTHCHECK --interval=10s --timeout=3s --start-period=5s --retries=3 \
    CMD ["/api", "-healthcheck"]
ENTRYPOINT ["/api"]
