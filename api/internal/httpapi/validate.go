package httpapi

import (
	"net/http"
	"net/mail"
	"strconv"
	"strings"
	"unicode/utf8"

	"github.com/erkjbro/verbose-octo-blog/api/internal/auth"
)

const (
	maxTitleLen   = 200
	minContentLen = 5
	maxContentLen = 100_000
	maxNameLen    = 80
	maxEmailLen   = 254
)

// fieldErrors collects per-field validation messages and becomes a 422.
type fieldErrors map[string]string

func (f fieldErrors) err() error {
	if len(f) == 0 {
		return nil
	}
	return &apiError{Status: http.StatusUnprocessableEntity, Message: "validation failed", Fields: f}
}

// Each check normalizes its input, records any problem in f, and returns the
// cleaned value.

func (f fieldErrors) title(raw string) string {
	v := strings.TrimSpace(raw)
	switch n := utf8.RuneCountInString(v); {
	case n == 0:
		f["title"] = "is required"
	case n > maxTitleLen:
		f["title"] = "must be at most " + strconv.Itoa(maxTitleLen) + " characters"
	}
	return v
}

func (f fieldErrors) content(raw string) string {
	v := strings.TrimSpace(raw)
	switch n := utf8.RuneCountInString(v); {
	case n < minContentLen:
		f["content"] = "must be at least " + strconv.Itoa(minContentLen) + " characters"
	case n > maxContentLen:
		f["content"] = "must be at most " + strconv.Itoa(maxContentLen) + " characters"
	}
	return v
}

func (f fieldErrors) name(raw string) string {
	v := strings.TrimSpace(raw)
	switch n := utf8.RuneCountInString(v); {
	case n == 0:
		f["name"] = "is required"
	case n > maxNameLen:
		f["name"] = "must be at most " + strconv.Itoa(maxNameLen) + " characters"
	}
	return v
}

func (f fieldErrors) email(raw string) string {
	v := strings.ToLower(strings.TrimSpace(raw))
	if v == "" {
		f["email"] = "is required"
		return v
	}
	addr, err := mail.ParseAddress(v)
	if err != nil || addr.Address != v || len(v) > maxEmailLen {
		f["email"] = "must be a valid email address"
	}
	return v
}

// newPassword validates a password being set. Any characters are allowed;
// the old API's alphanumeric-only rule is gone.
func (f fieldErrors) newPassword(v string) string {
	switch {
	case utf8.RuneCountInString(v) < auth.MinPasswordLen:
		f["password"] = "must be at least " + strconv.Itoa(auth.MinPasswordLen) + " characters"
	case len(v) > auth.MaxPasswordBytes:
		f["password"] = "must be at most " + strconv.Itoa(auth.MaxPasswordBytes) + " bytes"
	}
	return v
}
