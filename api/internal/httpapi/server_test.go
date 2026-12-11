package httpapi

import (
	"context"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/erkjbro/verbose-octo-blog/api/internal/auth"
)

// Tests in this file need no database: they cover routing, middleware and
// request validation that runs before any query.

type fakePinger struct{ err error }

func (f fakePinger) Ping(context.Context) error { return f.err }

var quietLog = slog.New(slog.NewTextHandler(io.Discard, nil))

func TestRoutingWithoutDB(t *testing.T) {
	tests := []struct {
		name       string
		db         Pinger
		method     string
		path       string
		body       string
		header     map[string]string
		wantStatus int
		wantBody   string
		wantAllow  string
	}{
		{name: "health ok", db: fakePinger{}, method: "GET", path: "/api/health", wantStatus: 200, wantBody: `"status":"ok"`},
		{name: "health db down", db: fakePinger{err: errors.New("boom")}, method: "GET", path: "/api/health", wantStatus: 503},
		{name: "unknown route is JSON 404", method: "GET", path: "/api/nope", wantStatus: 404, wantBody: `"error":"route not found"`},
		{name: "wrong method is JSON 405", method: "PUT", path: "/api/blogs", wantStatus: 405, wantBody: `"error":"method not allowed"`, wantAllow: "GET, HEAD, POST"},
		{name: "create blog needs auth", method: "POST", path: "/api/blogs", body: `{}`, wantStatus: 401},
		{name: "bearer garbage is 401", method: "GET", path: "/api/auth/me", header: map[string]string{"Authorization": "Bearer nope"}, wantStatus: 401},
		{name: "invalid blog id", method: "GET", path: "/api/blogs/not-a-uuid", wantStatus: 400, wantBody: "invalid id"},
		{name: "invalid user id", method: "GET", path: "/api/users/123/blogs", wantStatus: 400},
		{name: "bad page size", method: "GET", path: "/api/blogs?limit=0", wantStatus: 422, wantBody: `"limit"`},
		{name: "signup wrong content type", method: "POST", path: "/api/auth/signup", body: `{}`, header: map[string]string{"Content-Type": "text/plain"}, wantStatus: 415},
		{name: "signup malformed JSON", method: "POST", path: "/api/auth/signup", body: `{"name":`, wantStatus: 400},
		{name: "signup unknown field", method: "POST", path: "/api/auth/signup", body: `{"admin":true}`, wantStatus: 400, wantBody: "unknown field"},
		{name: "signup wrong type", method: "POST", path: "/api/auth/signup", body: `{"name":5}`, wantStatus: 422, wantBody: `"name"`},
		{name: "signup empty body", method: "POST", path: "/api/auth/signup", header: map[string]string{"Content-Type": "application/json"}, wantStatus: 400},
		{name: "signup trailing data", method: "POST", path: "/api/auth/signup", body: `{} {}`, wantStatus: 400},
		{name: "signup stray closing brace", method: "POST", path: "/api/auth/signup", body: `{}}`, wantStatus: 400, wantBody: "single JSON object"},
		{name: "signup stray closing bracket", method: "POST", path: "/api/auth/signup", body: `{}]`, wantStatus: 400, wantBody: "single JSON object"},
		{name: "signup trailing whitespace ok", method: "POST", path: "/api/auth/signup", body: "{\"name\":\" \"}\n\t ", wantStatus: 422, wantBody: `"name":"is required"`},
		{name: "signup oversized trailing whitespace", method: "POST", path: "/api/auth/signup", body: `{}` + strings.Repeat(" ", maxBodyBytes), wantStatus: 413},
		{name: "signup too large", method: "POST", path: "/api/auth/signup", body: `{"name":"` + strings.Repeat("a", maxBodyBytes) + `"}`, wantStatus: 413},
		{
			name: "signup validation", method: "POST", path: "/api/auth/signup",
			body:       `{"name":" ","email":"not-an-email","password":"short"}`,
			wantStatus: 422, wantBody: `"fields":{"email":"must be a valid email address","name":"is required","password":"must be at least 8 characters"}`,
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			db := tt.db
			if db == nil {
				db = fakePinger{}
			}
			srv := NewServer(Deps{
				DB:   db,
				Auth: auth.NewManager(strings.Repeat("k", 32), time.Hour, false),
				Log:  quietLog,
			}).Handler()

			req := httptest.NewRequest(tt.method, tt.path, strings.NewReader(tt.body))
			if tt.body != "" {
				req.Header.Set("Content-Type", "application/json")
			}
			for k, v := range tt.header {
				req.Header.Set(k, v)
			}
			rec := httptest.NewRecorder()
			srv.ServeHTTP(rec, req)

			if rec.Code != tt.wantStatus {
				t.Fatalf("status = %d, want %d (body %s)", rec.Code, tt.wantStatus, rec.Body)
			}
			if ct := rec.Header().Get("Content-Type"); ct != "application/json" {
				t.Errorf("Content-Type = %q, want application/json", ct)
			}
			if tt.wantBody != "" && !strings.Contains(rec.Body.String(), tt.wantBody) {
				t.Errorf("body %s does not contain %s", rec.Body, tt.wantBody)
			}
			if tt.wantAllow != "" && rec.Header().Get("Allow") != tt.wantAllow {
				t.Errorf("Allow = %q, want %q", rec.Header().Get("Allow"), tt.wantAllow)
			}
		})
	}
}

func TestPanicsBecome500(t *testing.T) {
	s := NewServer(Deps{Log: quietLog})
	h := s.recoverPanics(http.HandlerFunc(func(http.ResponseWriter, *http.Request) { panic("boom") }))
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest("GET", "/", nil))
	if rec.Code != 500 || !strings.Contains(rec.Body.String(), "internal server error") {
		t.Fatalf("got %d %s", rec.Code, rec.Body)
	}
}
