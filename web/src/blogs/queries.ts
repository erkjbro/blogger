import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api, unwrap, type Blog } from '../api/client';

export const PAGE_SIZE = 12;

export const blogKeys = {
  all: ['blogs'] as const,
  page: (page: number) => ['blogs', 'page', page] as const,
  detail: (id: string) => ['blogs', 'detail', id] as const,
  byUser: (userId: string) => ['blogs', 'user', userId] as const,
};

/** One page of all blogs, newest first. `page` is 1-based. */
export function useBlogPage(page: number) {
  return useQuery({
    queryKey: blogKeys.page(page),
    queryFn: () =>
      unwrap(
        api.GET('/api/blogs', {
          params: { query: { limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE } },
        }),
      ),
    placeholderData: keepPreviousData,
  });
}

export function useBlog(id: string) {
  return useQuery({
    queryKey: blogKeys.detail(id),
    queryFn: () => unwrap(api.GET('/api/blogs/{id}', { params: { path: { id } } })),
  });
}

export function useUserBlogs(userId: string) {
  return useQuery({
    queryKey: blogKeys.byUser(userId),
    queryFn: async () =>
      (await unwrap(api.GET('/api/users/{id}/blogs', { params: { path: { id: userId } } }))).blogs,
  });
}

export type BlogInput = { title: string; content: string };

export function useCreateBlog() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: BlogInput) => unwrap(api.POST('/api/blogs', { body })),
    onSuccess: (blog) => {
      qc.setQueryData(blogKeys.detail(blog.id), blog);
      return qc.invalidateQueries({ queryKey: blogKeys.all });
    },
  });
}

export function useUpdateBlog(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Partial<BlogInput>) =>
      unwrap(api.PATCH('/api/blogs/{id}', { params: { path: { id } }, body })),
    onSuccess: (blog) => {
      qc.setQueryData(blogKeys.detail(id), blog);
      return qc.invalidateQueries({ queryKey: blogKeys.all });
    },
  });
}

export function useDeleteBlog() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (blog: Pick<Blog, 'id'>) =>
      unwrap(api.DELETE('/api/blogs/{id}', { params: { path: { id: blog.id } } })),
    // Mark the deleted blog's own query stale without refetching it (that would
    // just 404 while the page navigates away), so a later visit asks the server
    // and shows the 404. Then refresh everything else.
    onSuccess: async (_data, blog) => {
      await qc.invalidateQueries({ queryKey: blogKeys.detail(blog.id), refetchType: 'none' });
      return qc.invalidateQueries({
        queryKey: blogKeys.all,
        predicate: (q) => q.queryKey[1] !== 'detail' || q.queryKey[2] !== blog.id,
      });
    },
  });
}
