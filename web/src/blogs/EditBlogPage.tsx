import { useNavigate, useParams } from 'react-router';

import { ApiError, errorMessage } from '../api/client';
import { useSession } from '../auth/session';
import NotFoundPage from '../site/NotFoundPage';
import { Button, ErrorMessage, Loader, Page, useToast } from '../ui';
import { BlogForm } from './BlogForm';
import { useBlog, useUpdateBlog } from './queries';

export default function EditBlogPage() {
  const { blogId = '' } = useParams();
  const { data: blog, error, isPending, refetch } = useBlog(blogId);
  const updateBlog = useUpdateBlog(blogId);
  const { user } = useSession();
  const navigate = useNavigate();
  const notify = useToast();

  if (isPending) return <Loader />;
  if (error instanceof ApiError && (error.isNotFound || error.status === 400)) {
    return <NotFoundPage message="That blog doesn't exist or has been deleted." />;
  }
  if (error) {
    return (
      <Page title="Edit blog">
        <ErrorMessage message={errorMessage(error)} onRetry={() => void refetch()} />
      </Page>
    );
  }
  if (user?.id !== blog.author.id) {
    return (
      <Page title="Edit blog" accent="secondary">
        <p>You can only edit blogs you wrote.</p>
        <Button to={`/blogs/${blog.id}`}>Back to the blog</Button>
      </Page>
    );
  }

  return (
    <Page title="Edit your blog" docTitle={`Edit: ${blog.title}`}>
      <BlogForm
        key={blog.id}
        defaultValues={{ title: blog.title, content: blog.content }}
        submitLabel="Save changes"
        cancelTo={`/blogs/${blog.id}`}
        onSubmit={async (values) => {
          await updateBlog.mutateAsync(values);
          notify('Changes saved.');
          navigate(`/blogs/${blog.id}`);
        }}
      />
    </Page>
  );
}
