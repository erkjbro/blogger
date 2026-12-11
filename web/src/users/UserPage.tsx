import { useParams } from 'react-router';

import { ApiError, errorMessage } from '../api/client';
import { useSession } from '../auth/session';
import { BlogList } from '../blogs/BlogList';
import { useUserBlogs } from '../blogs/queries';
import { formatDate } from '../lib/format';
import NotFoundPage from '../site/NotFoundPage';
import { Button, ErrorMessage, Loader, Page } from '../ui';
import { useUser } from './queries';

/** Public profile: name, join date and everything they've written. */
export default function UserPage() {
  const { userId = '' } = useParams();
  const userQuery = useUser(userId);
  const blogsQuery = useUserBlogs(userId);
  const { user: me } = useSession();

  if (userQuery.isPending) return <Loader />;
  if (userQuery.error instanceof ApiError && (userQuery.error.isNotFound || userQuery.error.status === 400)) {
    return <NotFoundPage message="That user doesn't exist." />;
  }
  if (userQuery.error) {
    return (
      <Page title="Profile">
        <ErrorMessage message={errorMessage(userQuery.error)} onRetry={() => void userQuery.refetch()} />
      </Page>
    );
  }

  const user = userQuery.data;
  const isMe = me?.id === user.id;

  return (
    <Page title={user.name} subtitle={`Writing here since ${formatDate(user.createdAt)}`}>
      {isMe && (
        <Button variant="inverse" to="/account">
          Manage your account
        </Button>
      )}

      {blogsQuery.isPending && <Loader label="Loading blogs…" />}
      {blogsQuery.error && (
        <ErrorMessage message={errorMessage(blogsQuery.error)} onRetry={() => void blogsQuery.refetch()} />
      )}
      {blogsQuery.data?.length === 0 && (
        <p>{isMe ? "You haven't published anything yet." : `${user.name} hasn't published anything yet.`}</p>
      )}
      {blogsQuery.data && blogsQuery.data.length > 0 && <BlogList blogs={blogsQuery.data} showAuthor={false} />}
    </Page>
  );
}
