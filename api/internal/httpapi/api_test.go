package httpapi

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/cookiejar"
	"net/http/httptest"
	"net/url"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"golang.org/x/crypto/bcrypt"

	"github.com/erkjbro/verbose-octo-blog/api/internal/auth"
	"github.com/erkjbro/verbose-octo-blog/api/internal/store"
	"github.com/erkjbro/verbose-octo-blog/api/internal/testdb"
)

// These tests run the real handler stack against a fresh Postgres database
// through an HTTP client with a cookie jar, the way the browser will use it.

func init() { auth.BcryptCost = bcrypt.MinCost }

type testAPI struct {
	t   *testing.T
	srv *httptest.Server
}

func newTestAPI(t *testing.T) *testAPI {
	t.Helper()
	pool := testdb.New(t)
	h := NewServer(Deps{
		DB:    pool,
		Store: store.New(pool),
		Auth:  auth.NewManager(strings.Repeat("k", 32), time.Hour, false),
		Log:   quietLog,
	}).Handler()
	srv := httptest.NewServer(h)
	t.Cleanup(srv.Close)
	return &testAPI{t: t, srv: srv}
}

// client is one browser: it keeps its own cookies.
type client struct {
	api  *testAPI
	http *http.Client
	user map[string]any // set after signup/login
}

func (a *testAPI) anon() *client {
	jar, _ := cookiejar.New(nil)
	return &client{api: a, http: &http.Client{Jar: jar}}
}

var emailSeq atomic.Int64

// newUser signs up a fresh account and returns a logged-in client.
func (a *testAPI) newUser(name string) *client {
	c := a.anon()
	email := fmt.Sprintf("user%d@example.test", emailSeq.Add(1))
	res := c.do("POST", "/api/auth/signup", map[string]any{"name": name, "email": email, "password": "p@ss word!"})
	res.want(http.StatusCreated)
	c.user = res.obj("user")
	return c
}

func (c *client) id() string { return c.user["id"].(string) }

type response struct {
	t      *testing.T
	status int
	header http.Header
	body   []byte
}

func (c *client) do(method, path string, body any) *response {
	c.api.t.Helper()
	var rdr io.Reader
	if body != nil {
		b, _ := json.Marshal(body)
		rdr = bytes.NewReader(b)
	}
	req, _ := http.NewRequest(method, c.api.srv.URL+path, rdr)
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	res, err := c.http.Do(req)
	if err != nil {
		c.api.t.Fatalf("%s %s: %v", method, path, err)
	}
	defer res.Body.Close()
	b, _ := io.ReadAll(res.Body)
	return &response{t: c.api.t, status: res.StatusCode, header: res.Header, body: b}
}

func (r *response) want(status int) *response {
	r.t.Helper()
	if r.status != status {
		r.t.Fatalf("status = %d, want %d; body: %s", r.status, status, r.body)
	}
	return r
}

func (r *response) json() map[string]any {
	r.t.Helper()
	var m map[string]any
	if err := json.Unmarshal(r.body, &m); err != nil {
		r.t.Fatalf("decode %s: %v", r.body, err)
	}
	return m
}

func (r *response) obj(key string) map[string]any { return r.json()[key].(map[string]any) }

func (r *response) list(key string) []any {
	r.t.Helper()
	v, ok := r.json()[key].([]any)
	if !ok {
		r.t.Fatalf("%q is not a JSON array in %s", key, r.body)
	}
	return v
}

func TestAuthFlow(t *testing.T) {
	api := newTestAPI(t)
	c := api.anon()

	c.do("GET", "/api/auth/me", nil).want(http.StatusUnauthorized)

	res := c.do("POST", "/api/auth/signup", map[string]any{
		"name": "  Ada  ", "email": " Ada@Example.TEST ", "password": "symbols & spaces ok!",
	}).want(http.StatusCreated)
	user := res.obj("user")
	if user["name"] != "Ada" || user["email"] != "ada@example.test" {
		t.Fatalf("signup did not normalize input: %v", user)
	}
	if res.json()["expiresAt"] == nil {
		t.Fatal("missing expiresAt")
	}
	if _, ok := user["passwordHash"]; ok {
		t.Fatal("password hash leaked")
	}

	cookie := res.header.Get("Set-Cookie")
	for _, attr := range []string{auth.CookieName + "=", "HttpOnly", "SameSite=Lax", "Path=/api"} {
		if !strings.Contains(cookie, attr) {
			t.Errorf("Set-Cookie %q missing %q", cookie, attr)
		}
	}

	me := c.do("GET", "/api/auth/me", nil).want(http.StatusOK).obj("user")
	if me["id"] != user["id"] {
		t.Fatalf("me = %v, want %v", me, user)
	}

	// Same email in different case is a duplicate.
	api.anon().do("POST", "/api/auth/signup", map[string]any{
		"name": "Other", "email": "ADA@example.test", "password": "another pass",
	}).want(http.StatusConflict)

	c.do("POST", "/api/auth/logout", nil).want(http.StatusNoContent)
	c.do("GET", "/api/auth/me", nil).want(http.StatusUnauthorized)

	// Login: wrong password and unknown email get the same answer.
	wrong := c.do("POST", "/api/auth/login", map[string]any{"email": "ada@example.test", "password": "nope nope"}).want(http.StatusUnauthorized)
	unknown := c.do("POST", "/api/auth/login", map[string]any{"email": "ghost@example.test", "password": "nope nope"}).want(http.StatusUnauthorized)
	if !bytes.Equal(wrong.body, unknown.body) {
		t.Errorf("login errors differ: %s vs %s", wrong.body, unknown.body)
	}
	c.do("POST", "/api/auth/login", map[string]any{"email": "ada@example.test"}).want(http.StatusUnprocessableEntity)

	c.do("POST", "/api/auth/login", map[string]any{"email": "ADA@example.test", "password": "symbols & spaces ok!"}).want(http.StatusOK)
	c.do("GET", "/api/auth/me", nil).want(http.StatusOK)
}

func TestBearerTokenAccepted(t *testing.T) {
	api := newTestAPI(t)
	c := api.newUser("Bearer")

	u, _ := url.Parse(api.srv.URL + "/api")
	token := c.http.Jar.Cookies(u)[0].Value

	req, _ := http.NewRequest("GET", api.srv.URL+"/api/auth/me", nil)
	req.Header.Set("Authorization", "Bearer "+token)
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	res.Body.Close()
	if res.StatusCode != http.StatusOK {
		t.Fatalf("status = %d, want 200", res.StatusCode)
	}
}

func TestBlogLifecycle(t *testing.T) {
	api := newTestAPI(t)
	alice, bob, anon := api.newUser("Alice"), api.newUser("Bob"), api.anon()

	anon.do("POST", "/api/blogs", map[string]any{"title": "x", "content": "hello"}).want(http.StatusUnauthorized)

	created := alice.do("POST", "/api/blogs", map[string]any{"title": "  First  ", "content": "Hello, world"}).want(http.StatusCreated)
	blog := created.json()
	id := blog["id"].(string)
	if created.header.Get("Location") != "/api/blogs/"+id {
		t.Errorf("Location = %q", created.header.Get("Location"))
	}
	if blog["title"] != "First" {
		t.Errorf("title not trimmed: %q", blog["title"])
	}
	if author := blog["author"].(map[string]any); author["id"] != alice.id() || author["name"] != "Alice" {
		t.Errorf("author = %v", author)
	}

	anon.do("GET", "/api/blogs/"+id, nil).want(http.StatusOK)

	// Only the author can change or delete it — 403, not the old API's 401.
	bob.do("PATCH", "/api/blogs/"+id, map[string]any{"title": "pwned"}).want(http.StatusForbidden)
	bob.do("DELETE", "/api/blogs/"+id, nil).want(http.StatusForbidden)

	// PATCH is partial: content survives a title-only update.
	updated := alice.do("PATCH", "/api/blogs/"+id, map[string]any{"title": "Renamed"}).want(http.StatusOK).json()
	if updated["title"] != "Renamed" || updated["content"] != "Hello, world" {
		t.Fatalf("partial update wrong: %v", updated)
	}
	alice.do("PATCH", "/api/blogs/"+id, map[string]any{}).want(http.StatusUnprocessableEntity)
	alice.do("PATCH", "/api/blogs/"+id, map[string]any{"content": "abc"}).want(http.StatusUnprocessableEntity)

	alice.do("DELETE", "/api/blogs/"+id, nil).want(http.StatusNoContent)
	anon.do("GET", "/api/blogs/"+id, nil).want(http.StatusNotFound)
	alice.do("PATCH", "/api/blogs/"+id, map[string]any{"title": "gone"}).want(http.StatusNotFound)
	alice.do("DELETE", "/api/blogs/"+id, nil).want(http.StatusNotFound)
}

func TestBlogValidation(t *testing.T) {
	api := newTestAPI(t)
	c := api.newUser("Val")

	res := c.do("POST", "/api/blogs", map[string]any{"title": "   ", "content": "1234"}).want(http.StatusUnprocessableEntity).json()
	fields := res["fields"].(map[string]any)
	if fields["title"] == nil || fields["content"] == nil {
		t.Fatalf("expected title and content errors, got %v", fields)
	}
	c.do("POST", "/api/blogs", map[string]any{"title": strings.Repeat("t", maxTitleLen+1), "content": "hello"}).want(http.StatusUnprocessableEntity)
	c.do("POST", "/api/blogs", map[string]any{"title": strings.Repeat("é", maxTitleLen), "content": "hello"}).want(http.StatusCreated)
}

func TestListingAndPagination(t *testing.T) {
	api := newTestAPI(t)
	alice, quiet := api.newUser("Alice"), api.newUser("Quiet")

	for i := range 5 {
		alice.do("POST", "/api/blogs", map[string]any{"title": fmt.Sprintf("Post %d", i), "content": "content here"}).want(http.StatusCreated)
	}

	page := alice.do("GET", "/api/blogs?limit=2&offset=1", nil).want(http.StatusOK).json()
	if page["total"] != float64(5) || page["limit"] != float64(2) || page["offset"] != float64(1) {
		t.Fatalf("page meta = %v", page)
	}
	blogs := page["blogs"].([]any)
	if len(blogs) != 2 || blogs[0].(map[string]any)["title"] != "Post 3" {
		t.Fatalf("expected newest-first second page, got %v", blogs)
	}

	if got := len(alice.do("GET", "/api/users/"+alice.id()+"/blogs", nil).want(http.StatusOK).list("blogs")); got != 5 {
		t.Fatalf("alice has %d blogs, want 5", got)
	}
	// No posts is an empty array (not null, not 404).
	if got := quiet.do("GET", "/api/users/"+quiet.id()+"/blogs", nil).want(http.StatusOK).list("blogs"); len(got) != 0 {
		t.Fatalf("quiet has %d blogs", len(got))
	}
	api.anon().do("GET", "/api/users/00000000-0000-4000-8000-00000000dead/blogs", nil).want(http.StatusNotFound)
}

func TestUserProfileAndAccount(t *testing.T) {
	api := newTestAPI(t)
	alice, bob := api.newUser("Alice"), api.newUser("Bob")

	// Public profile never includes the email.
	profile := api.anon().do("GET", "/api/users/"+alice.id(), nil).want(http.StatusOK).json()
	if profile["name"] != "Alice" || profile["email"] != nil {
		t.Fatalf("public profile = %v", profile)
	}
	api.anon().do("GET", "/api/users/00000000-0000-4000-8000-00000000dead", nil).want(http.StatusNotFound)

	bob.do("PATCH", "/api/users/"+alice.id(), map[string]any{"name": "Mallory"}).want(http.StatusForbidden)
	bob.do("DELETE", "/api/users/"+alice.id(), nil).want(http.StatusForbidden)

	alice.do("PATCH", "/api/users/"+alice.id(), map[string]any{"email": bob.user["email"]}).want(http.StatusConflict)
	alice.do("PATCH", "/api/users/"+alice.id(), map[string]any{"email": "bad"}).want(http.StatusUnprocessableEntity)
	alice.do("PATCH", "/api/users/"+alice.id(), map[string]any{}).want(http.StatusUnprocessableEntity)

	acct := alice.do("PATCH", "/api/users/"+alice.id(), map[string]any{"name": "Alice B."}).want(http.StatusOK).json()
	if acct["name"] != "Alice B." || acct["email"] != alice.user["email"] {
		t.Fatalf("partial update wrong: %v", acct)
	}
}

func TestDeleteAccountCascades(t *testing.T) {
	api := newTestAPI(t)
	alice := api.newUser("Alice")
	id := alice.do("POST", "/api/blogs", map[string]any{"title": "Mine", "content": "soon gone"}).want(http.StatusCreated).json()["id"].(string)

	// Keep a copy of the token to prove it's useless afterwards.
	u, _ := url.Parse(api.srv.URL + "/api")
	stale := api.anon()
	stale.http.Jar.SetCookies(u, alice.http.Jar.Cookies(u))

	alice.do("DELETE", "/api/users/"+alice.id(), nil).want(http.StatusNoContent)
	alice.do("GET", "/api/auth/me", nil).want(http.StatusUnauthorized) // cookie cleared

	api.anon().do("GET", "/api/blogs/"+id, nil).want(http.StatusNotFound)
	api.anon().do("GET", "/api/users/"+alice.id()+"/blogs", nil).want(http.StatusNotFound)

	// A still-unexpired token for a deleted account can't do anything.
	stale.do("GET", "/api/auth/me", nil).want(http.StatusUnauthorized)
	stale.do("POST", "/api/blogs", map[string]any{"title": "ghost", "content": "boo boo"}).want(http.StatusUnauthorized)
	stale.do("PATCH", "/api/users/"+alice.id(), map[string]any{"name": "ghost"}).want(http.StatusNotFound)
}
