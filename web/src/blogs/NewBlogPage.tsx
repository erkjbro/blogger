import { useNavigate } from 'react-router';

import { Page, useToast } from '../ui';
import { BlogForm } from './BlogForm';
import { useCreateBlog } from './queries';

export default function NewBlogPage() {
  const createBlog = useCreateBlog();
  const navigate = useNavigate();
  const notify = useToast();

  return (
    <Page title="Write a new blog" docTitle="New blog">
      <BlogForm
        submitLabel="Publish"
        cancelTo="/blogs"
        onSubmit={async (values) => {
          // mutateAsync throws on failure, so we only navigate after a real save.
          const blog = await createBlog.mutateAsync(values);
          notify('Blog published.');
          navigate(`/blogs/${blog.id}`);
        }}
      />
    </Page>
  );
}
