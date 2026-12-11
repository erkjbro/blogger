-- name: ListBlogs :many
SELECT b.id, b.title, b.content, b.created_at, b.updated_at,
       u.id AS author_id, u.name AS author_name
FROM blogs b
JOIN users u ON u.id = b.user_id
ORDER BY b.created_at DESC, b.id
LIMIT sqlc.arg(lim) OFFSET sqlc.arg(off);

-- name: CountBlogs :one
SELECT count(*) FROM blogs;

-- name: ListBlogsByUser :many
SELECT b.id, b.title, b.content, b.created_at, b.updated_at,
       u.id AS author_id, u.name AS author_name
FROM blogs b
JOIN users u ON u.id = b.user_id
WHERE b.user_id = $1
ORDER BY b.created_at DESC, b.id;

-- name: GetBlog :one
SELECT b.id, b.title, b.content, b.created_at, b.updated_at,
       u.id AS author_id, u.name AS author_name
FROM blogs b
JOIN users u ON u.id = b.user_id
WHERE b.id = $1;

-- name: CreateBlog :one
INSERT INTO blogs (user_id, title, content)
VALUES ($1, $2, $3)
RETURNING id;

-- name: UpdateBlog :exec
UPDATE blogs
SET title   = COALESCE(sqlc.narg(title), title),
    content = COALESCE(sqlc.narg(content), content)
WHERE id = sqlc.arg(id);

-- name: DeleteBlog :exec
DELETE FROM blogs WHERE id = $1;
