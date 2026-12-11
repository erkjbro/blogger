// Package config loads service configuration from the environment.
package config

import (
	"errors"
	"os"
)

type Config struct {
	// Port the HTTP server listens on.
	Port string
	// DatabaseURL is a libpq-style Postgres connection string.
	DatabaseURL string
}

func Load() (Config, error) {
	cfg := Config{
		Port:        getenv("PORT", "8081"),
		DatabaseURL: os.Getenv("DATABASE_URL"),
	}
	if cfg.DatabaseURL == "" {
		return cfg, errors.New("DATABASE_URL is required")
	}
	return cfg, nil
}

func getenv(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}
