// Package testdb provisions throwaway, fully migrated Postgres databases for
// integration tests.
//
// Set TEST_DATABASE_URL to a role that can CREATE DATABASE (make test does
// this inside Compose). Without it, tests that need a database are skipped.
package testdb

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"fmt"
	"os"
	"path/filepath"
	"runtime"
	"sort"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

const EnvVar = "TEST_DATABASE_URL"

// New creates an empty database, applies every migration's Up section and
// returns a pool to it. The database is dropped when the test finishes.
func New(tb testing.TB) *pgxpool.Pool {
	tb.Helper()
	adminURL := os.Getenv(EnvVar)
	if adminURL == "" {
		tb.Skipf("%s not set; skipping database test (run `make test`)", EnvVar)
	}
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	admin, err := pgx.Connect(ctx, adminURL)
	if err != nil {
		tb.Fatalf("connect admin db: %v", err)
	}
	defer admin.Close(ctx)

	name := "vob_test_" + randomSuffix()
	if _, err := admin.Exec(ctx, "CREATE DATABASE "+name); err != nil {
		tb.Fatalf("create test db: %v", err)
	}

	cfg, err := pgxpool.ParseConfig(adminURL)
	if err != nil {
		tb.Fatalf("parse %s: %v", EnvVar, err)
	}
	cfg.ConnConfig.Database = name
	pool, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		tb.Fatalf("connect test db: %v", err)
	}

	tb.Cleanup(func() {
		pool.Close()
		ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		conn, err := pgx.Connect(ctx, adminURL)
		if err != nil {
			tb.Logf("drop %s: %v", name, err)
			return
		}
		defer conn.Close(ctx)
		if _, err := conn.Exec(ctx, "DROP DATABASE IF EXISTS "+name+" WITH (FORCE)"); err != nil {
			tb.Logf("drop %s: %v", name, err)
		}
	})

	if err := migrate(ctx, pool); err != nil {
		tb.Fatalf("migrate test db: %v", err)
	}
	return pool
}

// migrate runs the "-- +goose Up" section of each migration in order.
// The schema has no Go migrations, so plain SQL execution is equivalent to goose.
func migrate(ctx context.Context, pool *pgxpool.Pool) error {
	_, thisFile, _, _ := runtime.Caller(0)
	dir := filepath.Join(filepath.Dir(thisFile), "..", "..", "db", "migrations")

	files, err := filepath.Glob(filepath.Join(dir, "*.sql"))
	if err != nil || len(files) == 0 {
		return fmt.Errorf("no migrations found in %s", dir)
	}
	sort.Strings(files)

	for _, f := range files {
		raw, err := os.ReadFile(f)
		if err != nil {
			return err
		}
		up, _, _ := strings.Cut(string(raw), "-- +goose Down")
		// Simple-protocol Exec (no args) runs multi-statement scripts as one batch.
		if _, err := pool.Exec(ctx, up); err != nil {
			return fmt.Errorf("%s: %w", filepath.Base(f), err)
		}
	}
	return nil
}

func randomSuffix() string {
	b := make([]byte, 6)
	_, _ = rand.Read(b)
	return hex.EncodeToString(b)
}
