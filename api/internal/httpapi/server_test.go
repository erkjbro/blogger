package httpapi

import (
	"context"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"testing"
)

type fakePinger struct{ err error }

func (f fakePinger) Ping(context.Context) error { return f.err }

func TestRoutes(t *testing.T) {
	quiet := slog.New(slog.NewTextHandler(io.Discard, nil))

	tests := []struct {
		name       string
		db         Pinger
		method     string
		path       string
		wantStatus int
	}{
		{"health ok", fakePinger{}, http.MethodGet, "/api/health", http.StatusOK},
		{"health db down", fakePinger{err: errors.New("boom")}, http.MethodGet, "/api/health", http.StatusServiceUnavailable},
		{"health wrong method", fakePinger{}, http.MethodPost, "/api/health", http.StatusMethodNotAllowed},
		{"unknown route", fakePinger{}, http.MethodGet, "/api/nope", http.StatusNotFound},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			h := NewServer(tt.db, quiet).Handler()
			rec := httptest.NewRecorder()
			h.ServeHTTP(rec, httptest.NewRequest(tt.method, tt.path, nil))

			if rec.Code != tt.wantStatus {
				t.Fatalf("status = %d, want %d (body %q)", rec.Code, tt.wantStatus, rec.Body.String())
			}
		})
	}
}
