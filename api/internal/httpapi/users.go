package httpapi

import (
	"errors"
	"net/http"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/erkjbro/verbose-octo-blog/api/internal/auth"
	"github.com/erkjbro/verbose-octo-blog/api/internal/store"
)

var (
	errBadCredentials = errStatus(http.StatusUnauthorized, "invalid email or password")
	errEmailTaken     = &apiError{
		Status:  http.StatusConflict,
		Message: "an account with this email already exists",
		Fields:  map[string]string{"email": "is already registered"},
	}
)

type signupRequest struct {
	Name     string `json:"name"`
	Email    string `json:"email"`
	Password string `json:"password"`
}

func (s *Server) signup(w http.ResponseWriter, r *http.Request) error {
	var req signupRequest
	if err := decodeJSON(w, r, &req); err != nil {
		return err
	}
	f := fieldErrors{}
	name, email, password := f.name(req.Name), f.email(req.Email), f.newPassword(req.Password)
	if err := f.err(); err != nil {
		return err
	}

	hash, err := auth.HashPassword(password)
	if err != nil {
		return err
	}
	u, err := s.store.CreateUser(r.Context(), store.CreateUserParams{Name: name, Email: email, PasswordHash: hash})
	if pgCode(err) == pgUniqueViolation {
		return errEmailTaken
	}
	if err != nil {
		return err
	}

	return s.startSession(w, http.StatusCreated, newAccountView(u.ID, u.Name, u.Email, u.CreatedAt))
}

type loginRequest struct {
	Email    string `json:"email"`
	Password string `json:"password"`
}

func (s *Server) login(w http.ResponseWriter, r *http.Request) error {
	var req loginRequest
	if err := decodeJSON(w, r, &req); err != nil {
		return err
	}
	f := fieldErrors{}
	email := f.email(req.Email)
	if req.Password == "" {
		f["password"] = "is required"
	}
	if err := f.err(); err != nil {
		return err
	}

	u, err := s.store.GetUserCredentials(r.Context(), email)
	if errors.Is(err, pgx.ErrNoRows) {
		auth.SpendHashTime(req.Password)
		return errBadCredentials
	}
	if err != nil {
		return err
	}
	if !auth.CheckPassword(u.PasswordHash, req.Password) {
		return errBadCredentials
	}

	return s.startSession(w, http.StatusOK, newAccountView(u.ID, u.Name, u.Email, u.CreatedAt))
}

func (s *Server) logout(w http.ResponseWriter, _ *http.Request) error {
	s.auth.ClearCookie(w)
	w.WriteHeader(http.StatusNoContent)
	return nil
}

func (s *Server) me(w http.ResponseWriter, r *http.Request) error {
	sess, _ := auth.SessionFrom(r.Context())
	u, err := s.store.GetUser(r.Context(), sess.UserID)
	if errors.Is(err, pgx.ErrNoRows) {
		s.auth.ClearCookie(w)
		return errUnauthenticated
	}
	if err != nil {
		return err
	}
	writeJSON(w, http.StatusOK, sessionView{
		User:      newAccountView(u.ID, u.Name, u.Email, u.CreatedAt),
		ExpiresAt: sess.ExpiresAt,
	})
	return nil
}

func (s *Server) startSession(w http.ResponseWriter, status int, account accountView) error {
	token, sess, err := s.auth.Issue(account.ID)
	if err != nil {
		return err
	}
	s.auth.SetCookie(w, token, sess)
	writeJSON(w, status, sessionView{User: account, ExpiresAt: sess.ExpiresAt})
	return nil
}

func (s *Server) getUser(w http.ResponseWriter, r *http.Request) error {
	id, err := pathID(r, "id")
	if err != nil {
		return err
	}
	u, err := s.store.GetUser(r.Context(), id)
	if errors.Is(err, pgx.ErrNoRows) {
		return errNotFound("user")
	}
	if err != nil {
		return err
	}
	writeJSON(w, http.StatusOK, userView{ID: u.ID, Name: u.Name, CreatedAt: u.CreatedAt})
	return nil
}

type updateUserRequest struct {
	Name  *string `json:"name"`
	Email *string `json:"email"`
}

func (s *Server) updateUser(w http.ResponseWriter, r *http.Request) error {
	id, err := s.selfID(r)
	if err != nil {
		return err
	}
	var req updateUserRequest
	if err := decodeJSON(w, r, &req); err != nil {
		return err
	}

	f := fieldErrors{}
	params := store.UpdateUserParams{ID: id}
	if req.Name != nil {
		v := f.name(*req.Name)
		params.Name = &v
	}
	if req.Email != nil {
		v := f.email(*req.Email)
		params.Email = &v
	}
	if req.Name == nil && req.Email == nil {
		return errStatus(http.StatusUnprocessableEntity, "provide at least one of: name, email")
	}
	if err := f.err(); err != nil {
		return err
	}

	u, err := s.store.UpdateUser(r.Context(), params)
	switch {
	case pgCode(err) == pgUniqueViolation:
		return errEmailTaken
	case errors.Is(err, pgx.ErrNoRows):
		return errNotFound("user")
	case err != nil:
		return err
	}
	writeJSON(w, http.StatusOK, newAccountView(u.ID, u.Name, u.Email, u.CreatedAt))
	return nil
}

func (s *Server) deleteUser(w http.ResponseWriter, r *http.Request) error {
	id, err := s.selfID(r)
	if err != nil {
		return err
	}
	// Blogs go with the account via ON DELETE CASCADE.
	if err := s.store.DeleteUser(r.Context(), id); err != nil {
		return err
	}
	s.auth.ClearCookie(w)
	w.WriteHeader(http.StatusNoContent)
	return nil
}

// selfID returns the {id} path value, requiring it to be the session user.
func (s *Server) selfID(r *http.Request) (uuid.UUID, error) {
	id, err := pathID(r, "id")
	if err != nil {
		return uuid.Nil, err
	}
	if sess, _ := auth.SessionFrom(r.Context()); sess.UserID != id {
		return uuid.Nil, errForbidden
	}
	return id, nil
}
