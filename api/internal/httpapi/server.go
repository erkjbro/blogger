// Package httpapi wires the HTTP routes, middleware and JSON helpers.
package httpapi

import (
	"context"
	"log/slog"
	"net/http"
	"strconv"
	"time"

	"github.com/erkjbro/verbose-octo-blog/api/internal/auth"
	"github.com/erkjbro/verbose-octo-blog/api/internal/store"
)

// Pinger is the slice of the database pool the health check needs.
type Pinger interface {
	Ping(ctx context.Context) error
}

type Deps struct {
	DB    Pinger
	Store store.Querier
	Auth  *auth.Manager
	Log   *slog.Logger
}

type Server struct {
	db    Pinger
	store store.Querier
	auth  *auth.Manager
	log   *slog.Logger
}

func NewServer(d Deps) *Server {
	return &Server{db: d.DB, store: d.Store, auth: d.Auth, log: d.Log}
}

// route is one "METHOD /path" pattern. openapi_test.go checks this table
// against openapi.yaml so the spec can't drift from the server.
type route struct {
	pattern string
	handler http.HandlerFunc
}

func (s *Server) routes() []route {
	h, authed := s.handle, s.requireAuth
	return []route{
		{"GET /api/health", s.handleHealth},

		{"POST /api/auth/signup", h(s.signup)},
		{"POST /api/auth/login", h(s.login)},
		{"POST /api/auth/logout", h(s.logout)},
		{"GET /api/auth/me", h(authed(s.me))},

		{"GET /api/blogs", h(s.listBlogs)},
		{"POST /api/blogs", h(authed(s.createBlog))},
		{"GET /api/blogs/{id}", h(s.getBlog)},
		{"PATCH /api/blogs/{id}", h(authed(s.updateBlog))},
		{"DELETE /api/blogs/{id}", h(authed(s.deleteBlog))},

		{"GET /api/users/{id}", h(s.getUser)},
		{"GET /api/users/{id}/blogs", h(s.listUserBlogs)},
		{"PATCH /api/users/{id}", h(authed(s.updateUser))},
		{"DELETE /api/users/{id}", h(authed(s.deleteUser))},
	}
}

// Handler returns the root handler with all routes and middleware applied.
func (s *Server) Handler() http.Handler {
	mux := http.NewServeMux()
	for _, rt := range s.routes() {
		mux.HandleFunc(rt.pattern, rt.handler)
	}
	return s.logRequests(s.recoverPanics(jsonFallbacks(mux)))
}

func (s *Server) handleHealth(w http.ResponseWriter, r *http.Request) {
	ctx, cancel := context.WithTimeout(r.Context(), 2*time.Second)
	defer cancel()

	if err := s.db.Ping(ctx); err != nil {
		s.log.Warn("health check: database unreachable", "err", err)
		writeJSON(w, http.StatusServiceUnavailable, map[string]string{"status": "degraded", "db": "unreachable"})
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"status": "ok", "db": "ok"})
}

// requireAuth rejects requests without a valid session and stores the
// session in the request context for the wrapped handler.
func (s *Server) requireAuth(next handlerFunc) handlerFunc {
	return func(w http.ResponseWriter, r *http.Request) error {
		sess, err := s.auth.Parse(auth.TokenFromRequest(r))
		if err != nil {
			return errUnauthenticated
		}
		return next(w, r.WithContext(auth.WithSession(r.Context(), sess)))
	}
}

// jsonFallbacks renders the mux's own 404 and 405 responses as JSON,
// keeping the Allow header the mux computes for 405s.
func jsonFallbacks(mux *http.ServeMux) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if _, pattern := mux.Handler(r); pattern != "" {
			mux.ServeHTTP(w, r)
			return
		}
		probe := &headerProbe{header: http.Header{}, status: http.StatusNotFound}
		mux.ServeHTTP(probe, r)
		if allow := probe.header.Get("Allow"); allow != "" {
			w.Header().Set("Allow", allow)
		}
		msg := "route not found"
		if probe.status == http.StatusMethodNotAllowed {
			msg = "method not allowed"
		}
		writeJSON(w, probe.status, errStatus(probe.status, msg))
	})
}

// headerProbe captures the status and headers a handler would write.
type headerProbe struct {
	header http.Header
	status int
}

func (p *headerProbe) Header() http.Header         { return p.header }
func (p *headerProbe) Write(b []byte) (int, error) { return len(b), nil }
func (p *headerProbe) WriteHeader(code int)        { p.status = code }

func (s *Server) recoverPanics(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		defer func() {
			if v := recover(); v != nil {
				if v == http.ErrAbortHandler {
					panic(v)
				}
				s.log.Error("panic", "method", r.Method, "path", r.URL.Path, "panic", v)
				writeJSON(w, http.StatusInternalServerError, errStatus(http.StatusInternalServerError, "internal server error"))
			}
		}()
		next.ServeHTTP(w, r)
	})
}

type statusRecorder struct {
	http.ResponseWriter
	status int
}

func (r *statusRecorder) WriteHeader(code int) {
	r.status = code
	r.ResponseWriter.WriteHeader(code)
}

func (s *Server) logRequests(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		rec := &statusRecorder{ResponseWriter: w, status: http.StatusOK}
		next.ServeHTTP(rec, r)
		s.log.Info("request",
			"method", r.Method,
			"path", r.URL.Path,
			"status", rec.status,
			"duration_ms", float64(time.Since(start).Microseconds())/1000,
		)
	})
}

// queryInt parses an optional integer query parameter within [min, max],
// recording a field error instead of failing outright.
func queryInt(r *http.Request, key string, def, min, max int, fields map[string]string) int {
	raw := r.URL.Query().Get(key)
	if raw == "" {
		return def
	}
	v, err := strconv.Atoi(raw)
	if err != nil || v < min || v > max {
		fields[key] = "must be an integer between " + strconv.Itoa(min) + " and " + strconv.Itoa(max)
		return def
	}
	return v
}
