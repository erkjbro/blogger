package config

import (
	"strings"
	"testing"
	"time"
)

const goodSecret = "0123456789abcdef0123456789abcdef"

func TestLoad(t *testing.T) {
	tests := []struct {
		name    string
		env     map[string]string
		wantErr string
		check   func(t *testing.T, c Config)
	}{
		{
			name: "defaults",
			env:  map[string]string{"DATABASE_URL": "postgres://x", "JWT_SECRET": goodSecret},
			check: func(t *testing.T, c Config) {
				if c.Port != "8081" || c.SessionTTL != 24*time.Hour || c.CookieSecure {
					t.Fatalf("unexpected defaults: %+v", c)
				}
			},
		},
		{
			name: "overrides",
			env: map[string]string{
				"DATABASE_URL": "postgres://x", "JWT_SECRET": goodSecret,
				"PORT": "9000", "SESSION_TTL": "90m", "COOKIE_SECURE": "true",
			},
			check: func(t *testing.T, c Config) {
				if c.Port != "9000" || c.SessionTTL != 90*time.Minute || !c.CookieSecure {
					t.Fatalf("overrides not applied: %+v", c)
				}
			},
		},
		{name: "missing everything", env: map[string]string{}, wantErr: "DATABASE_URL is required"},
		{name: "short secret", env: map[string]string{"DATABASE_URL": "x", "JWT_SECRET": "short"}, wantErr: "JWT_SECRET"},
		{name: "bad ttl", env: map[string]string{"DATABASE_URL": "x", "JWT_SECRET": goodSecret, "SESSION_TTL": "-1h"}, wantErr: "SESSION_TTL"},
		{name: "bad bool", env: map[string]string{"DATABASE_URL": "x", "JWT_SECRET": goodSecret, "COOKIE_SECURE": "yes please"}, wantErr: "COOKIE_SECURE"},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			for _, k := range []string{"PORT", "DATABASE_URL", "JWT_SECRET", "SESSION_TTL", "COOKIE_SECURE"} {
				t.Setenv(k, tt.env[k])
			}
			cfg, err := Load()
			if tt.wantErr != "" {
				if err == nil || !strings.Contains(err.Error(), tt.wantErr) {
					t.Fatalf("err = %v, want it to mention %q", err, tt.wantErr)
				}
				return
			}
			if err != nil {
				t.Fatalf("unexpected error: %v", err)
			}
			tt.check(t, cfg)
		})
	}
}
