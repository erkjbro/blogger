package httpapi

import (
	"time"

	"github.com/google/uuid"

	"github.com/erkjbro/verbose-octo-blog/api/internal/store"
)

// JSON response shapes. These are the API contract described in openapi.yaml.

type authorView struct {
	ID   uuid.UUID `json:"id"`
	Name string    `json:"name"`
}

type blogView struct {
	ID        uuid.UUID  `json:"id"`
	Title     string     `json:"title"`
	Content   string     `json:"content"`
	Author    authorView `json:"author"`
	CreatedAt time.Time  `json:"createdAt"`
	UpdatedAt time.Time  `json:"updatedAt"`
}

type blogPageView struct {
	Blogs  []blogView `json:"blogs"`
	Total  int64      `json:"total"`
	Limit  int        `json:"limit"`
	Offset int        `json:"offset"`
}

type blogListView struct {
	Blogs []blogView `json:"blogs"`
}

// userView is the public profile anyone can see.
type userView struct {
	ID        uuid.UUID `json:"id"`
	Name      string    `json:"name"`
	CreatedAt time.Time `json:"createdAt"`
}

// accountView adds private fields, returned only to the account owner.
type accountView struct {
	ID        uuid.UUID `json:"id"`
	Name      string    `json:"name"`
	Email     string    `json:"email"`
	CreatedAt time.Time `json:"createdAt"`
}

type sessionView struct {
	User      accountView `json:"user"`
	ExpiresAt time.Time   `json:"expiresAt"`
}

// sqlc emits one row type per query; these three share a field layout, so
// they convert to GetBlogRow directly.
func newBlogView(b store.GetBlogRow) blogView {
	return blogView{
		ID:        b.ID,
		Title:     b.Title,
		Content:   b.Content,
		Author:    authorView{ID: b.AuthorID, Name: b.AuthorName},
		CreatedAt: b.CreatedAt,
		UpdatedAt: b.UpdatedAt,
	}
}

func newBlogViews[T store.ListBlogsRow | store.ListBlogsByUserRow](rows []T) []blogView {
	out := make([]blogView, 0, len(rows))
	for _, r := range rows {
		out = append(out, newBlogView(store.GetBlogRow(r)))
	}
	return out
}

func newAccountView(id uuid.UUID, name, email string, createdAt time.Time) accountView {
	return accountView{ID: id, Name: name, Email: email, CreatedAt: createdAt}
}
