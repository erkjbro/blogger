// Package config loads service configuration from the environment.
package config

import (
	"errors"
	"fmt"
	"os"
	"strconv"
	"time"
)

// MinJWTSecretLen is the minimum HS256 key length we accept (256 bits).
const MinJWTSecretLen = 32

type Config struct {
	// Port the HTTP server listens on.
	Port string
	// DatabaseURL is a libpq-style Postgres connection string.
	DatabaseURL string
	// JWTSecret signs session tokens (HS256).
	JWTSecret string
	// SessionTTL is how long a login lasts.
	SessionTTL time.Duration
	// CookieSecure marks the session cookie Secure; enable behind HTTPS.
	CookieSecure bool
}

func Load() (Config, error) {
	cfg := Config{
		Port:        getenv("PORT", "8081"),
		DatabaseURL: os.Getenv("DATABASE_URL"),
		JWTSecret:   os.Getenv("JWT_SECRET"),
	}

	var errs []error
	if cfg.DatabaseURL == "" {
		errs = append(errs, errors.New("DATABASE_URL is required"))
	}
	if len(cfg.JWTSecret) < MinJWTSecretLen {
		errs = append(errs, fmt.Errorf("JWT_SECRET must be at least %d characters", MinJWTSecretLen))
	}

	ttl, err := time.ParseDuration(getenv("SESSION_TTL", "24h"))
	if err != nil || ttl <= 0 {
		errs = append(errs, fmt.Errorf("SESSION_TTL must be a positive duration like 24h"))
	}
	cfg.SessionTTL = ttl

	secure, err := strconv.ParseBool(getenv("COOKIE_SECURE", "false"))
	if err != nil {
		errs = append(errs, fmt.Errorf("COOKIE_SECURE must be true or false"))
	}
	cfg.CookieSecure = secure

	return cfg, errors.Join(errs...)
}

func getenv(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}
