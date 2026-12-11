import { waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ALICE, BOB, FakeApi, failWith, makeBlog } from '../test/fakeApi';
import { currentPath, renderApp, screen } from '../test/renderApp';
import { server } from '../test/setup';
import { PAGE_SIZE } from './queries';

const aliceBlog = makeBlog(1, ALICE);

describe('blog list', () => {
  it('shows an empty state', async () => {
    const api = new FakeApi();
    api.blogs = [];
    renderApp('/blogs', api);

    expect(await screen.findByText('No blogs yet. Be the first to write one!')).toBeInTheDocument();
  });

  it('pages through blogs, newest first', async () => {
    const api = new FakeApi();
    api.blogs = Array.from({ length: PAGE_SIZE + 3 }, (_, i) => makeBlog(i + 1));
    const { router, user } = renderApp('/blogs', api);

    expect(await screen.findByText(`Post number ${PAGE_SIZE + 3}`)).toBeInTheDocument();
    expect(screen.getByText('Page 1 of 2')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '← Newer' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Older →' }));

    expect(await screen.findByText('Post number 1')).toBeInTheDocument();
    expect(screen.getByText('Page 2 of 2')).toBeInTheDocument();
    expect(currentPath(router)).toBe('/blogs?page=2');
  });

  it('moves a page past the end back to the last real page', async () => {
    const api = new FakeApi();
    api.blogs = [makeBlog(1), makeBlog(2), makeBlog(3)];
    const { router } = renderApp('/blogs?page=3', api);

    expect(await screen.findByText('Post number 3')).toBeInTheDocument();
    await waitFor(() => expect(currentPath(router)).toBe('/blogs'));
    expect(screen.queryByText('Nothing on this page.')).not.toBeInTheDocument();
  });
});

describe('blog details', () => {
  it('shows edit and delete only to the author', async () => {
    renderApp(`/blogs/${aliceBlog.id}`, new FakeApi().signIn(BOB));

    expect(await screen.findByRole('heading', { name: aliceBlog.title })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Alice' })).toHaveAttribute('href', `/users/${ALICE.id}`);
    expect(screen.queryByRole('button', { name: 'Delete blog' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Edit blog' })).not.toBeInTheDocument();
  });

  it('asks for confirmation before deleting, then returns to the list', async () => {
    const { api, router, user } = renderApp(`/blogs/${aliceBlog.id}`, new FakeApi().signIn(ALICE));

    await user.click(await screen.findByRole('button', { name: 'Delete blog' }));
    const dialog = screen.getByRole('dialog', { name: 'Delete this blog?' });

    // Cancelling keeps it.
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(api.blogs.some((b) => b.id === aliceBlog.id)).toBe(true);

    await user.click(screen.getByRole('button', { name: 'Delete blog' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));

    expect(await screen.findByText('Blog deleted.')).toBeInTheDocument();
    expect(currentPath(router)).toBe('/blogs');
    expect(api.blogs.some((b) => b.id === aliceBlog.id)).toBe(false);

    // Going straight back must not show the cached copy of the deleted blog.
    await router.navigate(`/blogs/${aliceBlog.id}`);
    expect(await screen.findByText("That blog doesn't exist or has been deleted.")).toBeInTheDocument();
  });

  it('shows not-found for a missing blog', async () => {
    renderApp('/blogs/10000000-0000-4000-8000-00000000dead');
    expect(await screen.findByText("That blog doesn't exist or has been deleted.")).toBeInTheDocument();
  });
});

describe('writing and editing', () => {
  it('publishes a new blog and opens it', async () => {
    const { router, user } = renderApp('/blogs/new', new FakeApi().signIn(ALICE));

    await user.type(await screen.findByLabelText('Title'), '  My new post  ');
    await user.type(screen.getByLabelText('Content'), 'Some thoughts worth sharing.');
    await user.click(screen.getByRole('button', { name: 'Publish' }));

    expect(await screen.findByRole('heading', { name: 'My new post' })).toBeInTheDocument();
    expect(screen.getByText('Blog published.')).toBeInTheDocument();
    expect(currentPath(router)).toMatch(/^\/blogs\/[0-9a-f-]{36}$/);
  });

  // Regression: the old client navigated away even when the save failed.
  it('stays on the form with the error when saving fails', async () => {
    const { router, user } = renderApp(`/blogs/${aliceBlog.id}/edit`, new FakeApi().signIn(ALICE));
    const title = await screen.findByLabelText('Title');
    server.use(failWith('patch', '/api/blogs/:id', 500, { error: 'internal server error' }));

    await user.clear(title);
    await user.type(title, 'Changed title');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('internal server error');
    expect(currentPath(router)).toBe(`/blogs/${aliceBlog.id}/edit`);
    expect(screen.getByLabelText('Title')).toHaveValue('Changed title');
  });

  it('shows server field errors under the matching input', async () => {
    const { user } = renderApp('/blogs/new', new FakeApi().signIn(ALICE));
    server.use(
      failWith('post', '/api/blogs', 422, { error: 'validation failed', fields: { content: 'must be at least 5 characters' } }),
    );

    await user.type(await screen.findByLabelText('Title'), 'Title');
    await user.type(screen.getByLabelText('Content'), 'Long enough here');
    await user.click(screen.getByRole('button', { name: 'Publish' }));

    expect(await screen.findByText('Content must be at least 5 characters')).toBeInTheDocument();
    expect(screen.getByLabelText('Content')).toHaveAttribute('aria-invalid', 'true');
  });

  it("won't let you edit someone else's blog", async () => {
    renderApp(`/blogs/${aliceBlog.id}/edit`, new FakeApi().signIn(BOB));
    expect(await screen.findByText('You can only edit blogs you wrote.')).toBeInTheDocument();
    expect(screen.queryByLabelText('Title')).not.toBeInTheDocument();
  });

  it('saves edits and shows the updated blog', async () => {
    const { router, user } = renderApp(`/blogs/${aliceBlog.id}/edit`, new FakeApi().signIn(ALICE));
    const title = await screen.findByLabelText('Title');

    await user.clear(title);
    await user.type(title, 'Edited title');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByRole('heading', { name: 'Edited title' })).toBeInTheDocument();
    await waitFor(() => expect(currentPath(router)).toBe(`/blogs/${aliceBlog.id}`));
  });
});
