package auth

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
	"golang.org/x/crypto/bcrypt"
)

const secret = "0123456789abcdef0123456789abcdef"

func TestIssueAndParse(t *testing.T) {
	m := NewManager(secret, time.Hour, false)
	uid := uuid.New()

	tok, sess, err := m.Issue(uid)
	if err != nil {
		t.Fatal(err)
	}
	got, err := m.Parse(tok)
	if err != nil {
		t.Fatalf("parse: %v", err)
	}
	if got.UserID != uid || !got.ExpiresAt.Equal(sess.ExpiresAt) {
		t.Fatalf("got %+v, want %+v", got, sess)
	}
}

func TestParseRejects(t *testing.T) {
	m := NewManager(secret, time.Hour, false)
	uid := uuid.New()
	valid, _, _ := m.Issue(uid)

	expired := func() string {
		old := NewManager(secret, time.Hour, false)
		old.now = func() time.Time { return time.Now().Add(-2 * time.Hour) }
		tok, _, _ := old.Issue(uid)
		return tok
	}()

	otherKey, _, _ := NewManager(strings.Repeat("x", 32), time.Hour, false).Issue(uid)

	noneAlg, _ := jwt.NewWithClaims(jwt.SigningMethodNone, jwt.RegisteredClaims{
		Issuer: issuer, Subject: uid.String(), ExpiresAt: jwt.NewNumericDate(time.Now().Add(time.Hour)),
	}).SignedString(jwt.UnsafeAllowNoneSignatureType)

	sign := func(c jwt.RegisteredClaims) string {
		s, _ := jwt.NewWithClaims(jwt.SigningMethodHS256, c).SignedString([]byte(secret))
		return s
	}
	future := jwt.NewNumericDate(time.Now().Add(time.Hour))

	cases := map[string]string{
		"empty":         "",
		"garbage":       "not.a.jwt",
		"tampered":      valid[:len(valid)-2] + "xx",
		"expired":       expired,
		"wrong key":     otherKey,
		"alg none":      noneAlg,
		"no expiry":     sign(jwt.RegisteredClaims{Issuer: issuer, Subject: uid.String()}),
		"wrong issuer":  sign(jwt.RegisteredClaims{Issuer: "someone-else", Subject: uid.String(), ExpiresAt: future}),
		"non-uuid user": sign(jwt.RegisteredClaims{Issuer: issuer, Subject: "admin", ExpiresAt: future}),
	}
	for name, tok := range cases {
		t.Run(name, func(t *testing.T) {
			if _, err := m.Parse(tok); err != ErrInvalidToken {
				t.Fatalf("err = %v, want ErrInvalidToken", err)
			}
		})
	}
}

func TestTokenFromRequest(t *testing.T) {
	r := httptest.NewRequest(http.MethodGet, "/", nil)
	if got := TokenFromRequest(r); got != "" {
		t.Fatalf("empty request: got %q", got)
	}

	r.Header.Set("Authorization", "Bearer header-token")
	if got := TokenFromRequest(r); got != "header-token" {
		t.Fatalf("bearer: got %q", got)
	}

	r.AddCookie(&http.Cookie{Name: CookieName, Value: "cookie-token"})
	if got := TokenFromRequest(r); got != "cookie-token" {
		t.Fatalf("cookie should win: got %q", got)
	}
}

func TestCookieAttributes(t *testing.T) {
	m := NewManager(secret, time.Hour, true)
	tok, sess, _ := m.Issue(uuid.New())

	rec := httptest.NewRecorder()
	m.SetCookie(rec, tok, sess)
	c := rec.Result().Cookies()[0]
	if !c.HttpOnly || !c.Secure || c.SameSite != http.SameSiteLaxMode || c.Path != "/api" || c.MaxAge <= 0 {
		t.Fatalf("unexpected cookie: %+v", c)
	}

	rec = httptest.NewRecorder()
	m.ClearCookie(rec)
	if c := rec.Result().Cookies()[0]; c.MaxAge >= 0 || c.Value != "" {
		t.Fatalf("clear cookie should expire it: %+v", c)
	}
}

func TestPasswords(t *testing.T) {
	BcryptCost = bcrypt.MinCost

	hash, err := HashPassword("correct horse!")
	if err != nil {
		t.Fatal(err)
	}
	if !CheckPassword(hash, "correct horse!") {
		t.Fatal("expected match")
	}
	if CheckPassword(hash, "wrong") {
		t.Fatal("expected mismatch")
	}
	if _, err := HashPassword(strings.Repeat("a", MaxPasswordBytes+1)); err != ErrPasswordTooLong {
		t.Fatalf("err = %v, want ErrPasswordTooLong", err)
	}
	SpendHashTime("anything") // must not panic
}
