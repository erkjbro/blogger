import { useEffect } from 'react';
import { useSearchParams } from 'react-router';

import { errorMessage } from '../api/client';
import { useSession } from '../auth/session';
import { Button, ErrorMessage, Loader, Page } from '../ui';
import { BlogList } from './BlogList';
import styles from './BlogsPage.module.scss';
import { PAGE_SIZE, useBlogPage } from './queries';

export default function BlogsPage() {
  const [params, setParams] = useSearchParams();
  const page = Math.max(1, Number.parseInt(params.get('page') ?? '1', 10) || 1);
  const { data, error, isPending, isPlaceholderData, refetch } = useBlogPage(page);
  const { user } = useSession();

  const totalPages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;
  const goTo = (p: number, replace = false) => setParams(p === 1 ? {} : { page: String(p) }, { replace });

  // A bookmarked page can end up past the end after deletions: move to the
  // last page that exists instead of showing an empty page with no pager.
  const pastEnd = data !== undefined && !isPlaceholderData && page > totalPages;
  useEffect(() => {
    if (pastEnd) goTo(totalPages, true);
    // goTo is recreated each render; pastEnd and totalPages are what matter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pastEnd, totalPages]);

  return (
    <Page title="Blogs" docTitle={page > 1 ? `Blogs (page ${page})` : 'Blogs'}>
      {user && <Button to="/blogs/new">Write a blog</Button>}

      {error && <ErrorMessage message={errorMessage(error)} onRetry={() => void refetch()} />}
      {isPending && <Loader />}

      {data && data.blogs.length === 0 && (
        <p className={styles.empty}>{page > 1 ? 'Nothing on this page.' : 'No blogs yet. Be the first to write one!'}</p>
      )}
      {data && data.blogs.length > 0 && (
        <div className={isPlaceholderData ? styles.stale : undefined} aria-busy={isPlaceholderData}>
          <BlogList blogs={data.blogs} />
        </div>
      )}

      {data && totalPages > 1 && (
        <nav className={styles.pager} aria-label="Pagination">
          <Button variant="inverse" onClick={() => goTo(page - 1)} disabled={page <= 1}>
            ← Newer
          </Button>
          <span>
            Page {page} of {totalPages}
          </span>
          <Button variant="inverse" onClick={() => goTo(page + 1)} disabled={page >= totalPages}>
            Older →
          </Button>
        </nav>
      )}
    </Page>
  );
}
