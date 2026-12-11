package httpapi

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"mime"
	"net/http"
	"strings"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgconn"
)

// maxBodyBytes caps request bodies; blog content is the largest field.
const maxBodyBytes = 1 << 20

// apiError is an error with a client-facing status and message.
// Every error response has the shape {"error": "...", "fields": {...}?}.
type apiError struct {
	Status  int               `json:"-"`
	Message string            `json:"error"`
	Fields  map[string]string `json:"fields,omitempty"`
}

func (e *apiError) Error() string { return fmt.Sprintf("%d: %s", e.Status, e.Message) }

func errStatus(status int, msg string) *apiError { return &apiError{Status: status, Message: msg} }

var (
	errUnauthenticated = errStatus(http.StatusUnauthorized, "authentication required")
	errForbidden       = errStatus(http.StatusForbidden, "you do not have permission to do that")
	errInvalidID       = errStatus(http.StatusBadRequest, "invalid id")
)

func errNotFound(what string) *apiError {
	return errStatus(http.StatusNotFound, what+" not found")
}

// handlerFunc is an http.HandlerFunc that can return an error to be rendered.
type handlerFunc func(w http.ResponseWriter, r *http.Request) error

func (s *Server) handle(h handlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		err := h(w, r)
		if err == nil {
			return
		}
		var ae *apiError
		if errors.As(err, &ae) {
			writeJSON(w, ae.Status, ae)
			return
		}
		s.log.Error("unhandled error", "method", r.Method, "path", r.URL.Path, "err", err)
		writeJSON(w, http.StatusInternalServerError, errStatus(http.StatusInternalServerError, "internal server error"))
	}
}

func writeJSON(w http.ResponseWriter, status int, body any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(body)
}

// decodeJSON reads a single JSON object into dst, rejecting unknown fields,
// non-JSON content types and oversized bodies.
func decodeJSON(w http.ResponseWriter, r *http.Request, dst any) error {
	if mt, _, _ := mime.ParseMediaType(r.Header.Get("Content-Type")); mt != "application/json" {
		return errStatus(http.StatusUnsupportedMediaType, "Content-Type must be application/json")
	}

	dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, maxBodyBytes))
	dec.DisallowUnknownFields()
	if err := dec.Decode(dst); err != nil {
		var tooBig *http.MaxBytesError
		var typeErr *json.UnmarshalTypeError
		switch {
		case errors.As(err, &tooBig):
			return errStatus(http.StatusRequestEntityTooLarge, "request body too large")
		case errors.As(err, &typeErr):
			return &apiError{
				Status:  http.StatusUnprocessableEntity,
				Message: "validation failed",
				Fields:  map[string]string{typeErr.Field: "must be a " + typeErr.Type.String()},
			}
		case strings.HasPrefix(err.Error(), "json: unknown field "):
			return errStatus(http.StatusBadRequest, "unknown field "+strings.TrimPrefix(err.Error(), "json: unknown field "))
		case errors.Is(err, io.EOF):
			return errStatus(http.StatusBadRequest, "request body is empty")
		default:
			return errStatus(http.StatusBadRequest, "malformed JSON")
		}
	}
	// Anything after the object other than whitespace is an error. dec.More
	// isn't enough here: it reports false for a stray closing } or ].
	var extra json.RawMessage
	switch err := dec.Decode(&extra); {
	case errors.Is(err, io.EOF):
		return nil
	case errors.As(err, new(*http.MaxBytesError)):
		return errStatus(http.StatusRequestEntityTooLarge, "request body too large")
	default:
		return errStatus(http.StatusBadRequest, "request body must contain a single JSON object")
	}
}

func pathID(r *http.Request, name string) (uuid.UUID, error) {
	id, err := uuid.Parse(r.PathValue(name))
	if err != nil {
		return uuid.Nil, errInvalidID
	}
	return id, nil
}

// Postgres SQLSTATE codes we translate into client errors.
const (
	pgUniqueViolation     = "23505"
	pgForeignKeyViolation = "23503"
)

func pgCode(err error) string {
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) {
		return pgErr.Code
	}
	return ""
}
