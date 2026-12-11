package httpapi

import (
	"errors"
	"net/http"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/erkjbro/verbose-octo-blog/api/internal/auth"
	"github.com/erkjbro/verbose-octo-blog/api/internal/store"
)

const (
	defaultPageSize = 20
	maxPageSize     = 100
)

func (s *Server) listBlogs(w http.ResponseWriter, r *http.Request) error {
	f := fieldErrors{}
	limit := queryInt(r, "limit", defaultPageSize, 1, maxPageSize, f)
	offset := queryInt(r, "offset", 0, 0, 1<<30, f)
	if err := f.err(); err != nil {
		return err
	}

	total, err := s.store.CountBlogs(r.Context())
	if err != nil {
		return err
	}
	rows, err := s.store.ListBlogs(r.Context(), store.ListBlogsParams{Lim: int32(limit), Off: int32(offset)})
	if err != nil {
		return err
	}
	writeJSON(w, http.StatusOK, blogPageView{Blogs: newBlogViews(rows), Total: total, Limit: limit, Offset: offset})
	return nil
}

func (s *Server) getBlog(w http.ResponseWriter, r *http.Request) error {
	id, err := pathID(r, "id")
	if err != nil {
		return err
	}
	blog, err := s.findBlog(r, id)
	if err != nil {
		return err
	}
	writeJSON(w, http.StatusOK, newBlogView(blog))
	return nil
}

type createBlogRequest struct {
	Title   string `json:"title"`
	Content string `json:"content"`
}

func (s *Server) createBlog(w http.ResponseWriter, r *http.Request) error {
	sess, _ := auth.SessionFrom(r.Context())

	var req createBlogRequest
	if err := decodeJSON(w, r, &req); err != nil {
		return err
	}
	f := fieldErrors{}
	title, content := f.title(req.Title), f.content(req.Content)
	if err := f.err(); err != nil {
		return err
	}

	id, err := s.store.CreateBlog(r.Context(), store.CreateBlogParams{UserID: sess.UserID, Title: title, Content: content})
	if pgCode(err) == pgForeignKeyViolation {
		// Token is valid but the account was deleted.
		return errUnauthenticated
	}
	if err != nil {
		return err
	}

	blog, err := s.findBlog(r, id)
	if err != nil {
		return err
	}
	w.Header().Set("Location", "/api/blogs/"+id.String())
	writeJSON(w, http.StatusCreated, newBlogView(blog))
	return nil
}

// updateBlogRequest fields are optional; only those present are changed.
type updateBlogRequest struct {
	Title   *string `json:"title"`
	Content *string `json:"content"`
}

func (s *Server) updateBlog(w http.ResponseWriter, r *http.Request) error {
	id, err := pathID(r, "id")
	if err != nil {
		return err
	}
	var req updateBlogRequest
	if err := decodeJSON(w, r, &req); err != nil {
		return err
	}

	f := fieldErrors{}
	params := store.UpdateBlogParams{ID: id}
	if req.Title != nil {
		v := f.title(*req.Title)
		params.Title = &v
	}
	if req.Content != nil {
		v := f.content(*req.Content)
		params.Content = &v
	}
	if req.Title == nil && req.Content == nil {
		return errStatus(http.StatusUnprocessableEntity, "provide at least one of: title, content")
	}
	if err := f.err(); err != nil {
		return err
	}

	if _, err := s.ownedBlog(r, id); err != nil {
		return err
	}
	if err := s.store.UpdateBlog(r.Context(), params); err != nil {
		return err
	}

	blog, err := s.findBlog(r, id)
	if err != nil {
		return err
	}
	writeJSON(w, http.StatusOK, newBlogView(blog))
	return nil
}

func (s *Server) deleteBlog(w http.ResponseWriter, r *http.Request) error {
	id, err := pathID(r, "id")
	if err != nil {
		return err
	}
	if _, err := s.ownedBlog(r, id); err != nil {
		return err
	}
	if err := s.store.DeleteBlog(r.Context(), id); err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}

func (s *Server) listUserBlogs(w http.ResponseWriter, r *http.Request) error {
	id, err := pathID(r, "id")
	if err != nil {
		return err
	}
	exists, err := s.store.UserExists(r.Context(), id)
	if err != nil {
		return err
	}
	if !exists {
		return errNotFound("user")
	}
	rows, err := s.store.ListBlogsByUser(r.Context(), id)
	if err != nil {
		return err
	}
	// A user with no posts gets an empty list, not a 404.
	writeJSON(w, http.StatusOK, blogListView{Blogs: newBlogViews(rows)})
	return nil
}

func (s *Server) findBlog(r *http.Request, id uuid.UUID) (store.GetBlogRow, error) {
	blog, err := s.store.GetBlog(r.Context(), id)
	if errors.Is(err, pgx.ErrNoRows) {
		return blog, errNotFound("blog")
	}
	return blog, err
}

// ownedBlog loads a blog and checks the session user wrote it:
// 404 if it doesn't exist, 403 if it belongs to someone else.
func (s *Server) ownedBlog(r *http.Request, id uuid.UUID) (store.GetBlogRow, error) {
	blog, err := s.findBlog(r, id)
	if err != nil {
		return blog, err
	}
	if sess, _ := auth.SessionFrom(r.Context()); blog.AuthorID != sess.UserID {
		return blog, errForbidden
	}
	return blog, nil
}
