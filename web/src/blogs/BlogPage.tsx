import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';

import { ApiError, errorMessage } from '../api/client';
import { useSession } from '../auth/session';
import { formatDateTime, wasEdited } from '../lib/format';
import NotFoundPage from '../site/NotFoundPage';
import { Button, ConfirmDialog, ErrorMessage, Loader, Page, useToast } from '../ui';
import styles from './BlogPage.module.scss';
import { useBlog, useDeleteBlog } from './queries';

export default function BlogPage() {
  const { blogId = '' } = useParams();
  const { data: blog, error, isPending, refetch } = useBlog(blogId);
  const { user } = useSession();
  const deleteBlog = useDeleteBlog();
  const navigate = useNavigate();
  const notify = useToast();
  const [confirming, setConfirming] = useState(false);

  if (isPending) return <Loader />;
  if (error instanceof ApiError && (error.isNotFound || error.status === 400)) {
    return <NotFoundPage message="That blog doesn't exist or has been deleted." />;
  }
  if (error) {
    return (
      <Page title="Blog">
        <ErrorMessage message={errorMessage(error)} onRetry={() => void refetch()} />
      </Page>
    );
  }

  const isOwner = user?.id === blog.author.id;

  const handleDelete = () =>
    deleteBlog.mutate(blog, {
      onSuccess: () => {
        notify('Blog deleted.');
        navigate('/blogs', { replace: true });
      },
      onSettled: () => setConfirming(false),
    });

  return (
    <Page className={styles.blog} docTitle={blog.title}>
      <article>
        <header>
          <h1>{blog.title}</h1>
          <p className={styles.byline}>
            by <Link to={`/users/${blog.author.id}`}>{blog.author.name}</Link>
          </p>
          <p className={styles.dates}>
            <time dateTime={blog.createdAt}>{formatDateTime(blog.createdAt)}</time>
            {wasEdited(blog.createdAt, blog.updatedAt) && (
              <>
                {' · edited '}
                <time dateTime={blog.updatedAt}>{formatDateTime(blog.updatedAt)}</time>
              </>
            )}
          </p>
        </header>
        <div className={styles.content}>{blog.content}</div>
      </article>

      {deleteBlog.error && <ErrorMessage message={errorMessage(deleteBlog.error)} onDismiss={() => deleteBlog.reset()} />}

      {isOwner && (
        <div className={styles.controls}>
          <Button variant="inverse" to={`/blogs/${blog.id}/edit`}>
            Edit blog
          </Button>
          <Button variant="danger" onClick={() => setConfirming(true)}>
            Delete blog
          </Button>
        </div>
      )}

      <ConfirmDialog
        open={confirming}
        title="Delete this blog?"
        message={
          <p>
            “{blog.title}” will be permanently deleted. This can’t be undone.
          </p>
        }
        confirmLabel="Delete"
        pending={deleteBlog.isPending}
        onConfirm={handleDelete}
        onCancel={() => setConfirming(false)}
      />
    </Page>
  );
}
